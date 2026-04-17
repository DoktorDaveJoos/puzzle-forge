import fs from 'node:fs';
import path from 'node:path';
import { formatCastSilhouettes, type StoryBible } from '../schemas/story-bible.js';
import { getInteriorLineArtBlock } from '../brand/brand.js';
import { generateImage } from './image-client.js';
import { binarizeForPrint, runInPool, validateThemeSlug } from './image-utils.js';

export interface ColoringGeneratorOptions {
  bible: StoryBible;
  count: number;
  force: boolean;
  themesDir?: string;
}

const IMAGE_CONCURRENCY = 4;

const FULL_PAGE_LAYOUT_RULES = `Layout — IMPORTANT: this is a FULL-PAGE illustration. The scene should fill \
the composition from top to bottom and side to side, leaving only small breathing room near the \
edges so nothing gets clipped. Draw the characters and scene at LARGE, generous sizes — the kid \
colors in the whole page. Aim for 5–10 distinct shapes on the page, well-spaced so each region \
is easy to color inside without crossing lines. Every enclosed region must have CLOSED outlines \
so a child can color inside without leaks.`;

function buildColoringPrompt(bible: StoryBible, sceneIdx: number): string {
  // Rotate through beat scenes for variety; each coloring page draws the
  // scene as a full composition (as opposed to the border-frame variant).
  const scene = bible.beats[sceneIdx % bible.beats.length]?.scene ?? bible.cover.scene;
  return `${getInteriorLineArtBlock(bible.age_range)}

${FULL_PAGE_LAYOUT_RULES}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this coloring page (full page, large shapes, no text): ${scene}`;
}

async function renderColoring(
  bible: StoryBible,
  dir: string,
  pageIdx: number,
  total: number,
): Promise<string | null> {
  const idx = String(pageIdx + 1).padStart(2, '0');
  const filename = `${idx}.png`;
  const filepath = path.join(dir, filename);

  console.log(`\ud83c\udfa8 [${pageIdx + 1}/${total}] coloring page`);

  try {
    const raw = await generateImage(buildColoringPrompt(bible, pageIdx));
    const processed = await binarizeForPrint(raw);
    fs.writeFileSync(filepath, processed);
    console.log(`\u2705 [${pageIdx + 1}/${total}] saved ${filename}`);
    return filename;
  } catch (err) {
    console.error(`\u274c [${pageIdx + 1}/${total}] ${(err as Error).message}`);
    return null;
  }
}

export async function generateColoringPages(options: ColoringGeneratorOptions): Promise<string> {
  const { bible, count, force } = options;
  const slug = bible.theme;
  const themesDir = options.themesDir ?? path.join(process.cwd(), 'themes');

  validateThemeSlug(slug);
  if (count <= 0) throw new Error('Coloring count must be positive');

  const dir = path.join(themesDir, slug, 'coloring');
  const hasExisting = fs.existsSync(dir);
  if (hasExisting && !force) {
    throw new Error(`Coloring pages already exist: ${dir}. Use --force to overwrite.`);
  }

  if (hasExisting) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  console.log(`\ud83c\udfa8 Generating ${count} coloring pages for theme "${slug}" (concurrency ${IMAGE_CONCURRENCY})`);

  const indices = Array.from({ length: count }, (_, i) => i);
  const results = await runInPool(indices, IMAGE_CONCURRENCY, (_, i) =>
    renderColoring(bible, dir, i, count),
  );

  const successful = results.filter((f): f is string => f !== null);
  if (successful.length === 0) {
    fs.rmSync(dir, { recursive: true });
    throw new Error('No coloring pages were generated successfully');
  }

  const failures = count - successful.length;
  if (failures > 0) {
    console.log(
      `\u26a0\ufe0f  Coloring pack complete: ${successful.length}/${count} images, ${failures} failed`,
    );
  } else {
    console.log(`\u2705 Coloring pack complete: ${successful.length} images in ${dir}`);
  }

  return dir;
}

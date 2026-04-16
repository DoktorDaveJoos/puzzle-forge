import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { formatCastSilhouettes, type StoryBible } from '../schemas/story-bible.js';
import { generateImage } from './image-client.js';

export interface ColoringGeneratorOptions {
  bible: StoryBible;
  count: number;
  force: boolean;
  themesDir?: string;
}

const IMAGE_CONCURRENCY = 4;

const COLORING_PROMPT_PREAMBLE = `Children's coloring book page — single full-page illustration. \
Black ink line art on pure white paper. Bold, clean, smooth outlines, thick outlines, high contrast. \
No shading, no gradients, no color, no gray fills. No text, no letters, no numbers.

Layout — IMPORTANT: Unlike border pages, this is a FULL-PAGE illustration. The scene should fill \
the composition from top to bottom and side to side, leaving only small breathing room near the \
edges so nothing gets clipped. Draw the characters and scene at LARGE, generous sizes — the kid \
colors in the whole page. Aim for 5–10 distinct shapes on the page, well-spaced so each region \
is easy to color inside without crossing lines.`;

const COLORING_PROMPT_SUFFIX = `Professional coloring book quality with clear, closed outlines \
around every fillable region. Big expressive eyes, rounded friendly shapes, fun props. \
Kid-friendly, joyful, never scary.`;

const COLORING_FINAL = `FINAL CONSTRAINT: Every character, prop, and background element is a \
HOLLOW BLACK OUTLINE on PURE WHITE. NEVER fill any interior with black or gray. NO silhouettes. \
Every enclosed region is WHITE INTERIOR ready for a child to color in. Ignore any color words \
elsewhere in this prompt — output is strictly black ink line art on white paper.`;

function validateSlug(slug: string): void {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error('Theme slug must be lowercase alphanumeric with hyphens only');
  }
}

function buildColoringPrompt(bible: StoryBible, sceneIdx: number): string {
  // Rotate through beat scenes for variety; each coloring page draws the
  // scene as a full composition (as opposed to the border-frame variant).
  const scene = bible.beats[sceneIdx % bible.beats.length]?.scene ?? bible.cover.scene;
  return `${COLORING_PROMPT_PREAMBLE}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Art direction: ${bible.style.art_direction}

Scene for this coloring page (full page, large shapes, no text): ${scene}

${COLORING_PROMPT_SUFFIX}

${COLORING_FINAL}`;
}

async function postProcess(imageBuffer: Buffer): Promise<Buffer> {
  return sharp(imageBuffer)
    .resize(2550, 3300, { kernel: 'lanczos3', fit: 'fill' })
    .grayscale()
    .threshold(230)
    .png({ compressionLevel: 9 })
    .toBuffer();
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
    const processed = await postProcess(raw);
    fs.writeFileSync(filepath, processed);
    console.log(`\u2705 [${pageIdx + 1}/${total}] saved ${filename}`);
    return filename;
  } catch (err) {
    console.error(`\u274c [${pageIdx + 1}/${total}] ${(err as Error).message}`);
    return null;
  }
}

async function renderInPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i]!, i);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function generateColoringPages(options: ColoringGeneratorOptions): Promise<string> {
  const { bible, count, force } = options;
  const slug = bible.theme;
  const themesDir = options.themesDir ?? path.join(process.cwd(), 'themes');

  validateSlug(slug);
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
  const results = await renderInPool(indices, IMAGE_CONCURRENCY, (_, i) =>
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

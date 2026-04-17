import fs from 'node:fs';
import path from 'node:path';
import { humanizeSlug } from '../utils/strings.js';
import { formatCastSilhouettes, type StoryBible } from '../schemas/story-bible.js';
import { getInteriorLineArtBlock, getBorderLayoutRules } from '../brand/brand.js';
import { generateImage } from './image-client.js';
import { binarizeForPrint, runInPool, validateThemeSlug } from './image-utils.js';

export interface ThemeGeneratorOptions {
  bible: StoryBible;
  force: boolean;
  themesDir?: string;
}

const IMAGE_CONCURRENCY = 4;

function buildImagePrompt(bible: StoryBible, scene: string): string {
  return `${getInteriorLineArtBlock(bible.age_range)}

${getBorderLayoutRules(bible.age_range)}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this page (place every character inside the narrow 12–15% outer border strip; the central 75% × 80% must stay pure white): ${scene}`;
}

function writeManifest(themeDir: string, slug: string, files: string[]): void {
  const name = humanizeSlug(slug);
  const filesList = files.map(f => `    - ${f}`).join('\n');

  const manifest = `name: ${name}
slug: ${slug}
assets: {}
backgrounds:
  cutout:
    x: 20
    y: 15
    width: 60
    height: 60
  files:
${filesList}
`;

  fs.writeFileSync(path.join(themeDir, 'manifest.yaml'), manifest);
}

async function renderBeat(
  bible: StoryBible,
  bgDir: string,
  beat: StoryBible['beats'][number],
  total: number,
): Promise<string | null> {
  const idx = String(beat.index).padStart(2, '0');
  const filename = `${idx}.png`;
  const filepath = path.join(bgDir, filename);

  console.log(
    `\ud83d\uddbc\ufe0f  [${beat.index}/${total}] ${beat.scene.slice(0, 60)}...`,
  );

  try {
    const raw = await generateImage(buildImagePrompt(bible, beat.scene));
    const processed = await binarizeForPrint(raw);
    fs.writeFileSync(filepath, processed);
    console.log(`\u2705 [${beat.index}/${total}] saved`);
    return `backgrounds/${filename}`;
  } catch (err) {
    console.error(`\u274c [${beat.index}/${total}] ${(err as Error).message}`);
    return null;
  }
}

export async function generateTheme(options: ThemeGeneratorOptions): Promise<string> {
  const { bible, force } = options;
  const slug = bible.theme;
  const themesDir = options.themesDir ?? path.join(process.cwd(), 'themes');

  validateThemeSlug(slug);

  const themeDir = path.join(themesDir, slug);
  const bgDir = path.join(themeDir, 'backgrounds');

  const hasExistingBackgrounds = fs.existsSync(bgDir);
  if (hasExistingBackgrounds && !force) {
    throw new Error(`Theme backgrounds already exist: ${bgDir}. Use --force to overwrite.`);
  }

  console.log(`\ud83c\udfa8 Theme: ${slug} (${bible.beats.length} beats, concurrency ${IMAGE_CONCURRENCY})`);

  if (hasExistingBackgrounds) {
    fs.rmSync(bgDir, { recursive: true, force: true });
  }
  fs.mkdirSync(bgDir, { recursive: true });

  const total = bible.beats.length;
  const results = await runInPool(bible.beats, IMAGE_CONCURRENCY, beat =>
    renderBeat(bible, bgDir, beat, total),
  );

  const successfulFiles = results
    .filter((f): f is string => f !== null)
    .sort();
  const failures = total - successfulFiles.length;

  if (successfulFiles.length === 0) {
    fs.rmSync(bgDir, { recursive: true });
    throw new Error('No images were generated successfully');
  }

  console.log(`\ud83d\udcdd Writing manifest.yaml`);
  writeManifest(themeDir, slug, successfulFiles);

  if (failures > 0) {
    console.log(
      `\u26a0\ufe0f  Theme pack complete: themes/${slug}/ (${successfulFiles.length}/${total} images, ${failures} failed)`,
    );
  } else {
    console.log(`\u2705 Theme pack complete: themes/${slug}/ (${successfulFiles.length} images)`);
  }

  return themeDir;
}

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { humanizeSlug } from '../utils/strings.js';
import { formatCastSilhouettes, type StoryBible } from '../schemas/story-bible.js';
import { generateImage } from './image-client.js';

export interface ThemeGeneratorOptions {
  bible: StoryBible;
  force: boolean;
  themesDir?: string;
}

const IMAGE_CONCURRENCY = 4;

const IMAGE_PROMPT_PREAMBLE = `Children's coloring book page — decorative border frame illustration. \
Black ink line art on white paper. Bold, clean, smooth outlines, high contrast, thick outlines. \
No shading, no gradients, no color, no gray. No text, no letters, no numbers.

Layout — IMPORTANT: This image is a frame for a maze puzzle. After you draw it, an OPAQUE puzzle \
illustration 75% wide by 80% tall will be PASTED OVER THE CENTER of your image. Anything you draw \
inside that center zone will be COMPLETELY HIDDEN in the final book.
  • Keep a generous PURE WHITE safety zone covering the central 75% × 80% of the page — no lines, \
no elements, no decoration anywhere inside it.
  • EVERY character, prop, and decoration must live in a NARROW 12–15% border strip along the top, \
bottom, left, right, and the four corners.
  • Draw characters SMALL AND DELICATE: each character or prop should be no larger than ~15% of \
the page height. Many small, finely drawn elements at the borders look better than a few large \
ones that overflow toward the center.
  • DO NOT draw large characters that sprawl into the middle half of the page — they will be \
hidden by the puzzle. If a scene implies a big creature, draw just its head peeking in from a corner.
  • The border is the only visible canvas. Make it rich with small, fine details that frame the \
empty center; do not let any single element dominate.`;

const IMAGE_PROMPT_SUFFIX = `Professional coloring book quality with clear lines easy to color in. \
Big expressive eyes, rounded shapes, fun details, kid-friendly.`;

const FINAL_CONSTRAINT = `FINAL CONSTRAINT: All characters and elements must be drawn as HOLLOW BLACK \
OUTLINES on PURE WHITE. NEVER fill character bodies with black or gray. NO silhouettes. Each character \
has a WHITE INTERIOR ready for a child to color in. Ignore any color words elsewhere in this prompt — \
interior is strictly black ink line art on white paper.`;

function validateSlug(slug: string): void {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error('Theme slug must be lowercase alphanumeric with hyphens only');
  }
}

function buildImagePrompt(bible: StoryBible, scene: string): string {
  return `${IMAGE_PROMPT_PREAMBLE}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Art direction: ${bible.style.art_direction}

Scene for this page (place every character small and delicate inside the narrow 12–15% outer border strip; the central 75% × 80% must stay pure white): ${scene}

${IMAGE_PROMPT_SUFFIX}

${FINAL_CONSTRAINT}`;
}

async function postProcess(imageBuffer: Buffer): Promise<Buffer> {
  // 8.5×11" at 300 DPI; resize first so threshold cuts a smooth lanczos grayscale
  return sharp(imageBuffer)
    .resize(2550, 3300, { kernel: 'lanczos3', fit: 'fill' })
    .grayscale()
    .threshold(230)
    .png({ compressionLevel: 9 })
    .toBuffer();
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
    const processed = await postProcess(raw);
    fs.writeFileSync(filepath, processed);
    console.log(`\u2705 [${beat.index}/${total}] saved`);
    return `backgrounds/${filename}`;
  } catch (err) {
    console.error(`\u274c [${beat.index}/${total}] ${(err as Error).message}`);
    return null;
  }
}

async function renderInPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function generateTheme(options: ThemeGeneratorOptions): Promise<string> {
  const { bible, force } = options;
  const slug = bible.theme;
  const themesDir = options.themesDir ?? path.join(process.cwd(), 'themes');

  validateSlug(slug);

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
  const results = await renderInPool(bible.beats, IMAGE_CONCURRENCY, beat =>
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

import fs from 'node:fs';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';
import { humanizeSlug } from '../utils/strings.js';
import { formatCast, type StoryBible } from '../schemas/story-bible.js';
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

Layout: BORDER FRAME — all illustrations arranged around the outer edges of the page. \
The large center area is COMPLETELY EMPTY white space. \
CRITICAL: The center rectangle must contain absolutely nothing — no lines, no elements, pure white.`;

const IMAGE_PROMPT_SUFFIX = `Professional coloring book quality with clear lines easy to color in. \
Big expressive eyes, rounded shapes, fun details, kid-friendly.`;

function validateSlug(slug: string): void {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error('Theme slug must be lowercase alphanumeric with hyphens only');
  }
}

function buildImagePrompt(bible: StoryBible, scene: string): string {
  return `${IMAGE_PROMPT_PREAMBLE}

Recurring characters (must appear visually consistent across every page):
${formatCast(bible)}

Art direction: ${bible.style.art_direction}
Mood: ${bible.style.mood}

Scene for this page (border only, center empty): ${scene}

${IMAGE_PROMPT_SUFFIX}`;
}

async function postProcess(imageBuffer: Buffer): Promise<Buffer> {
  return sharp(imageBuffer)
    .grayscale()
    .threshold(230)
    .png()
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
  ai: GoogleGenAI,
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
    const raw = await generateImage(ai, buildImagePrompt(bible, beat.scene));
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

export async function generateTheme(ai: GoogleGenAI, options: ThemeGeneratorOptions): Promise<string> {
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
    renderBeat(ai, bible, bgDir, beat, total),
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

import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';

// ─── CLI Parsing ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function printUsage(): void {
  console.log('Usage: npx tsx scripts/generate-theme.ts <theme-slug> [--count N] [--force]');
  console.log('');
  console.log('Options:');
  console.log('  --count N   Number of background images to generate (default: 10)');
  console.log('  --force     Overwrite existing theme directory');
  process.exit(1);
}

function parseArgs(): { slug: string; count: number; force: boolean } {
  const positional: string[] = [];
  let count = 10;
  let force = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--count') {
      const val = parseInt(args[++i], 10);
      if (isNaN(val) || val < 1) {
        console.error('❌ --count must be a positive integer');
        process.exit(1);
      }
      count = val;
    } else if (args[i] === '--force') {
      force = true;
    } else if (args[i].startsWith('-')) {
      console.error(`❌ Unknown flag: ${args[i]}`);
      printUsage();
    } else {
      positional.push(args[i]);
    }
  }

  if (positional.length !== 1) {
    printUsage();
  }

  return { slug: positional[0], count, force };
}

// ─── Validation ──────────────────────────────────────────────────────────────

function validate(slug: string, force: boolean): string {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    console.error('❌ Slug must be lowercase alphanumeric with hyphens only');
    process.exit(1);
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.error('❌ GOOGLE_API_KEY environment variable is required');
    console.error('   Get one at https://aistudio.google.com/apikey');
    process.exit(1);
  }

  const themeDir = path.join(process.cwd(), 'themes', slug);
  if (fs.existsSync(themeDir) && !force) {
    console.error(`❌ Theme directory already exists: ${themeDir}`);
    console.error('   Use --force to overwrite');
    process.exit(1);
  }

  return themeDir;
}

// ─── Story Generation ────────────────────────────────────────────────────────

const STORY_PROMPT = `You are a beloved children's book author. Create a joyful, playful, \
kid-safe story about "{theme}" for children ages 4-8. The story should \
have positive vibes, friendly characters, and a happy tone throughout.

Break the story into exactly {count} scenes.

For each scene, write a one-sentence visual description that an illustrator \
could draw. Focus on cute, friendly characters doing fun activities in \
cheerful settings. No scary elements, no danger, no sadness.
No text or words should appear in the illustrations.

IMPORTANT composition rule: The center of each illustration will be covered \
by a puzzle, so all characters, animals, objects, and action must be placed \
around the edges and borders of the scene — top, bottom, left, right, and \
corners. The center area should be open sky, grass, water, or empty space.

Output ONLY a JSON array of strings, one per scene. No other text.`;

async function generateStory(ai: GoogleGenAI, theme: string, count: number): Promise<string[]> {
  const prompt = STORY_PROMPT
    .replace('{theme}', theme)
    .replace('{count}', String(count));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Story generation returned empty response');
  }

  // Extract JSON array from response (may have markdown fences)
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error(`Story generation did not return a JSON array. Got: ${text.slice(0, 200)}`);
  }

  const scenes: unknown = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(scenes) || scenes.length === 0) {
    throw new Error('Story generation returned empty or non-array JSON');
  }

  return scenes.map(String);
}

// ─── Image Generation ────────────────────────────────────────────────────────

const IMAGE_PROMPT_PREFIX = `Black and white line art coloring book page for children. \
Pure black outlines on pure white background. Absolutely no color, no gray, no shading, \
no gradients, no fills. Bold clean outlines only. No text, no letters, no numbers. \
Cheerful, playful, friendly style with rounded shapes and happy expressions.

COMPOSITION: All characters, objects, and scenery must be placed along the top, bottom, \
left, and right EDGES of the page, framing a large empty center area. The center \
rectangle (approximately 60% width and 60% height) must be completely blank white — \
no lines, no shapes, nothing. Think of it as a decorative border around an empty middle.

Scene: `;

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateImage(ai: GoogleGenAI, sceneDescription: string): Promise<Buffer | null> {
  const prompt = IMAGE_PROMPT_PREFIX + sceneDescription;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await ai.models.generateImages({
        model: 'imagen-4.0-fast-generate-001',
        prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: '3:4',
        },
      });

      const imageBytes = response.generatedImages?.[0]?.image?.imageBytes;
      if (!imageBytes) {
        throw new Error('No image data in response');
      }

      return Buffer.from(imageBytes, 'base64');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < MAX_RETRIES) {
        console.log(`⚠️  Attempt ${attempt}/${MAX_RETRIES} failed: ${msg}. Retrying...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        console.error(`❌ Failed after ${MAX_RETRIES} attempts: ${msg}`);
        return null;
      }
    }
  }

  return null;
}

// ─── Post-Processing ─────────────────────────────────────────────────────────

const CUTOUT = { x: 20, y: 15, width: 60, height: 60 };

async function postProcess(imageBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(imageBuffer).metadata();
  const imgWidth = metadata.width!;
  const imgHeight = metadata.height!;

  const cutoutLeft = Math.round(imgWidth * CUTOUT.x / 100);
  const cutoutTop = Math.round(imgHeight * CUTOUT.y / 100);
  const cutoutWidth = Math.round(imgWidth * CUTOUT.width / 100);
  const cutoutHeight = Math.round(imgHeight * CUTOUT.height / 100);

  const whiteCutout = await sharp({
    create: { width: cutoutWidth, height: cutoutHeight, channels: 3, background: { r: 255, g: 255, b: 255 } },
  }).png().toBuffer();

  return sharp(imageBuffer)
    .grayscale()
    .threshold(128)
    .composite([{ input: whiteCutout, left: cutoutLeft, top: cutoutTop }])
    .png()
    .toBuffer();
}

// ─── Manifest Writing ────────────────────────────────────────────────────────

function writeManifest(themeDir: string, slug: string, files: string[]): void {
  const name = slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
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

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { slug, count, force } = parseArgs();
  const themeDir = validate(slug, force);

  console.log(`🎨 Theme: ${slug} (${count} images)`);
  console.log(`🔑 Using Google AI API`);

  const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });

  // Step 1: Generate story
  console.log(`📖 Generating story with ${count} scenes...`);
  const scenes = await generateStory(ai, slug, count);
  console.log(`✅ Story generated!`);

  for (let i = 0; i < scenes.length; i++) {
    console.log(`   ${i + 1}. ${scenes[i].slice(0, 80)}${scenes[i].length > 80 ? '...' : ''}`);
  }

  // Step 2: Generate images
  const bgDir = path.join(themeDir, 'backgrounds');
  if (force) {
    fs.rmSync(themeDir, { recursive: true, force: true });
  }
  fs.mkdirSync(bgDir, { recursive: true });

  const successfulFiles: string[] = [];
  let failures = 0;

  for (let i = 0; i < scenes.length; i++) {
    const idx = String(i + 1).padStart(2, '0');
    const filename = `${idx}.png`;
    const filepath = path.join(bgDir, filename);

    console.log(`🖼️  Generating image ${i + 1}/${scenes.length}: ${scenes[i].slice(0, 60)}...`);

    const rawBuffer = await generateImage(ai, scenes[i]);
    if (rawBuffer) {
      const processed = await postProcess(rawBuffer);
      fs.writeFileSync(filepath, processed);
      successfulFiles.push(`backgrounds/${filename}`);
      console.log(`✅ Image ${i + 1}/${scenes.length} saved`);
    } else {
      failures++;
    }
  }

  if (successfulFiles.length === 0) {
    console.error('❌ No images were generated successfully. Aborting.');
    fs.rmSync(themeDir, { recursive: true });
    process.exit(1);
  }

  // Step 3: Write manifest
  console.log(`📝 Writing manifest.yaml`);
  writeManifest(themeDir, slug, successfulFiles);

  if (failures > 0) {
    console.log(`⚠️  Theme pack complete: themes/${slug}/ (${successfulFiles.length}/${scenes.length} images, ${failures} failed)`);
  } else {
    console.log(`✅ Theme pack complete: themes/${slug}/ (${successfulFiles.length} images)`);
  }
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('❌ Fatal error:', msg);
  process.exit(1);
});

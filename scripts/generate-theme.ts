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

const STORY_PROMPT = `You are a beloved children's book illustrator designing decorative page \
borders about "{theme}" for a children's activity book (ages 4-8). \
The story should have positive vibes, friendly characters, and a happy tone.

Create exactly {count} scene descriptions for decorative BORDER illustrations. \
Each border frames a large empty rectangle in the center of the page (where a puzzle will go).

For each scene, describe what characters and elements appear AROUND THE EDGES of the page: \
top border, bottom border, left side, right side, and corners. The center must stay empty. \
Think of it like a picture frame made of cute characters and scenery.

Example format: "Top: two friendly dinosaurs peeking down from behind clouds. \
Bottom: flowers and small dinosaurs playing in grass. Left: tall palm tree with a bird. \
Right: volcano with butterflies. The center is completely empty."

No scary elements, no text in the illustrations.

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

const IMAGE_PROMPT_PREFIX = `A decorative border illustration for a children's coloring book page. \
Black and white line art only. Bold, clean, smooth outlines on pure white background. \
No shading, no gradients, no color, no gray. No text, no letters, no numbers.

This is a FRAME design: all characters, animals, plants, and objects are arranged around \
the EDGES of the page (top, bottom, left, right, corners) creating a decorative border. \
The CENTER of the page is completely empty white space — nothing there at all. \
Like a picture frame made of cute cartoon illustrations.

Style: professional children's coloring book, cute rounded friendly cartoon characters, \
clean well-defined lines, easy to color in.

Border scene: `;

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
        model: 'imagen-4.0-ultra-generate-001',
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

async function postProcess(imageBuffer: Buffer): Promise<Buffer> {
  return sharp(imageBuffer)
    .grayscale()
    .threshold(200)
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

# Theme Pack Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone script that generates themed PNG background packs for Puzzle Forge using Google AI (Gemini Flash for story, Imagen 4 Fast for images).

**Architecture:** A single TypeScript script at `scripts/generate-theme.ts` that parses CLI args, calls Gemini Flash to generate a kid-safe story with N scenes, then calls Imagen 4 Fast for each scene to produce a line-art PNG. Outputs a complete theme directory with manifest.yaml and backgrounds/.

**Tech Stack:** TypeScript, `@google/genai` SDK, Node.js fs/path

---

## File Structure

**New files:**
| File | Responsibility |
|------|---------------|
| `scripts/generate-theme.ts` | Self-contained theme pack generator script |

**Modified files:**
| File | Change |
|------|--------|
| `package.json` | Add `@google/genai` as dev dependency |

---

### Task 1: Install Dependency and Script Scaffold

**Files:**
- Modify: `package.json`
- Create: `scripts/generate-theme.ts`

- [ ] **Step 1: Install @google/genai**

```bash
cd /Users/david/Workspace/puzzle-forge && pnpm add -D @google/genai
```

- [ ] **Step 2: Create script with CLI arg parsing and validation**

Create `scripts/generate-theme.ts`:

```typescript
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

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

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { slug, count, force } = parseArgs();
  const themeDir = validate(slug, force);

  console.log(`🎨 Theme: ${slug} (${count} images)`);
  console.log(`🔑 Using Google AI API`);

  // TODO: Steps 2-4 will fill in generateStory, generateImages, writeManifest
}

main().catch((err) => {
  console.error('❌ Fatal error:', err.message);
  process.exit(1);
});
```

- [ ] **Step 3: Verify the script runs and parses args**

```bash
cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-theme.ts
# Expected: prints usage and exits

cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-theme.ts dinosaurs --count 5
# Expected: prints "❌ GOOGLE_API_KEY environment variable is required" (no key set)
```

- [ ] **Step 4: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add scripts/generate-theme.ts package.json pnpm-lock.yaml && git commit -m "feat: scaffold theme generator script with CLI parsing"
```

---

### Task 2: Story Generation via Gemini Flash

**Files:**
- Modify: `scripts/generate-theme.ts`

- [ ] **Step 1: Add the story generation function**

Add above `main()` in `scripts/generate-theme.ts`:

```typescript
// ─── Story Generation ────────────────────────────────────────────────────────

const STORY_PROMPT = `You are a beloved children's book author. Create a joyful, playful, \
kid-safe story about "{theme}" for children ages 4-8. The story should \
have positive vibes, friendly characters, and a happy tone throughout.

Break the story into exactly {count} scenes.

For each scene, write a one-sentence visual description that an illustrator \
could draw. Focus on cute, friendly characters doing fun activities in \
cheerful settings. No scary elements, no danger, no sadness.
No text or words should appear in the illustrations.

Output ONLY a JSON array of strings, one per scene. No other text.`;

async function generateStory(ai: GoogleGenAI, theme: string, count: number): Promise<string[]> {
  const prompt = STORY_PROMPT
    .replace('{theme}', theme)
    .replace('{count}', String(count));

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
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
```

- [ ] **Step 2: Wire story generation into main()**

Update `main()` to initialize the AI client and call `generateStory`:

```typescript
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

  // TODO: Steps 3-4 will add image generation and manifest writing
}
```

- [ ] **Step 3: Smoke test story generation (requires GOOGLE_API_KEY)**

```bash
cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=<your-key> npx tsx scripts/generate-theme.ts dinosaurs --count 3
```

Expected output:
```
🎨 Theme: dinosaurs (3 images)
🔑 Using Google AI API
📖 Generating story with 3 scenes...
✅ Story generated!
   1. A baby T-Rex hatching from a colorful egg in a cozy nest surrounded by...
   2. The baby T-Rex happily splashing in a puddle while butterflies fly aro...
   3. Both dinosaur friends watching a beautiful rainbow appear over the val...
```

- [ ] **Step 4: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add scripts/generate-theme.ts && git commit -m "feat: add story generation via Gemini Flash"
```

---

### Task 3: Image Generation via Imagen 4 Fast with Retry

**Files:**
- Modify: `scripts/generate-theme.ts`

- [ ] **Step 1: Add the image generation function with retry logic**

Add above `main()` in `scripts/generate-theme.ts`:

```typescript
// ─── Image Generation ────────────────────────────────────────────────────────

const IMAGE_PROMPT_PREFIX = `Black and white line art coloring book page for children. Bold clean outlines, \
no shading, no gray fills, no text, no letters, no numbers. Cheerful, playful, \
friendly style with rounded shapes and happy expressions. The illustration \
fills the full page EXCEPT for a blank white rectangular area in the center \
(approximately 60% width and 60% height of the page) which must be left \
completely empty — no lines, no shapes, nothing in that center rectangle.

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
```

- [ ] **Step 2: Add image generation loop to main()**

Add after the story generation block in `main()`:

```typescript
  // Step 2: Generate images
  const bgDir = path.join(themeDir, 'backgrounds');
  if (force && fs.existsSync(themeDir)) {
    fs.rmSync(themeDir, { recursive: true });
  }
  fs.mkdirSync(bgDir, { recursive: true });

  const successfulFiles: string[] = [];
  let failures = 0;

  for (let i = 0; i < scenes.length; i++) {
    const idx = String(i + 1).padStart(2, '0');
    const filename = `${idx}.png`;
    const filepath = path.join(bgDir, filename);

    console.log(`🖼️  Generating image ${i + 1}/${scenes.length}: ${scenes[i].slice(0, 60)}...`);

    const imageBuffer = await generateImage(ai, scenes[i]);
    if (imageBuffer) {
      fs.writeFileSync(filepath, imageBuffer);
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

  // TODO: Step 4 will add manifest writing
```

- [ ] **Step 3: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add scripts/generate-theme.ts && git commit -m "feat: add image generation via Imagen 4 Fast with retry"
```

---

### Task 4: Manifest Writing and Final Wiring

**Files:**
- Modify: `scripts/generate-theme.ts`

- [ ] **Step 1: Add the manifest writing function**

Add above `main()` in `scripts/generate-theme.ts`:

```typescript
// ─── Manifest Writing ────────────────────────────────────────────────────────

function writeManifest(themeDir: string, slug: string, files: string[]): void {
  const name = slug.charAt(0).toUpperCase() + slug.slice(1);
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
```

- [ ] **Step 2: Wire manifest writing into main() and add completion logging**

Add after the image generation loop in `main()`:

```typescript
  // Step 3: Write manifest
  console.log(`📝 Writing manifest.yaml`);
  writeManifest(themeDir, slug, successfulFiles);

  if (failures > 0) {
    console.log(`⚠️  Theme pack complete: themes/${slug}/ (${successfulFiles.length}/${scenes.length} images, ${failures} failed)`);
  } else {
    console.log(`✅ Theme pack complete: themes/${slug}/ (${successfulFiles.length} images)`);
  }
```

- [ ] **Step 3: Remove TODO comments**

Clean up any remaining TODO comments in the script. The `main()` function should now flow cleanly:
1. Parse args + validate
2. Generate story
3. Generate images (with retry)
4. Write manifest
5. Log completion

- [ ] **Step 4: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add scripts/generate-theme.ts && git commit -m "feat: add manifest writing, complete theme generator pipeline"
```

---

### Task 5: End-to-End Smoke Test

**Files:**
- No new files

- [ ] **Step 1: Run full pipeline with a small count**

```bash
cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=<your-key> npx tsx scripts/generate-theme.ts test-dinos --count 3
```

Expected:
```
🎨 Theme: test-dinos (3 images)
🔑 Using Google AI API
📖 Generating story with 3 scenes...
✅ Story generated!
   1. ...
   2. ...
   3. ...
🖼️  Generating image 1/3: ...
✅ Image 1/3 saved
🖼️  Generating image 2/3: ...
✅ Image 2/3 saved
🖼️  Generating image 3/3: ...
✅ Image 3/3 saved
📝 Writing manifest.yaml
✅ Theme pack complete: themes/test-dinos/ (3 images)
```

- [ ] **Step 2: Verify output files**

```bash
ls -la themes/test-dinos/
ls -la themes/test-dinos/backgrounds/
cat themes/test-dinos/manifest.yaml
```

Expected: manifest.yaml with correct structure, 3 PNG files in backgrounds/

- [ ] **Step 3: Verify the generated theme works with the CLI**

```bash
# Create a test book config referencing the generated theme
# Then build it
cd /Users/david/Workspace/puzzle-forge && npx tsx src/cli.ts build books/mazes-kids-4-6.yaml
```

Modify `books/mazes-kids-4-6.yaml` temporarily to use `theme: test-dinos`, then build. Verify the PDF has background images on puzzle pages.

- [ ] **Step 4: Test --force flag**

```bash
cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=<your-key> npx tsx scripts/generate-theme.ts test-dinos --count 2 --force
```

Expected: overwrites existing `themes/test-dinos/` with 2 new images.

- [ ] **Step 5: Test error case — existing directory without --force**

```bash
cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-theme.ts test-dinos --count 1
```

Expected: `❌ Theme directory already exists: .../themes/test-dinos/`

- [ ] **Step 6: Clean up test theme and commit**

```bash
cd /Users/david/Workspace/puzzle-forge && rm -rf themes/test-dinos
cd /Users/david/Workspace/puzzle-forge && git add scripts/generate-theme.ts && git commit -m "feat: theme generator complete and verified"
```

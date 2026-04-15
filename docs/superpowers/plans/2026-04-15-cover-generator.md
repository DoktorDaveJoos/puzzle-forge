# KDP Cover Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone script that generates a KDP-compliant cover PDF (back + spine + front) with AI-generated full-color front cover art.

**Architecture:** A single script at `scripts/generate-cover.ts` reads the book YAML, counts pages for spine width, calls Gemini Flash for a scene description + back color, calls Imagen 4 Ultra for full-color cover art, then composites everything into a flat cover PDF via Puppeteer using the same temp-file + `page.goto` approach as the existing renderer.

**Tech Stack:** TypeScript, `@google/genai`, Puppeteer, `yaml`, `zod` — all already installed.

---

## File Structure

**New files:**
| File | Responsibility |
|------|---------------|
| `scripts/generate-cover.ts` | Self-contained cover generator script |

**No files modified.** Reuses `src/schemas/book-config.ts` and `src/pdf/kdp-specs.ts` by importing them.

---

### Task 1: Script Scaffold — CLI Parsing, Config Loading, Page Counting

**Files:**
- Create: `scripts/generate-cover.ts`

- [ ] **Step 1: Create the script with CLI parsing, config loading, and page counting**

```typescript
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parse } from 'yaml';
import { GoogleGenAI } from '@google/genai';
import puppeteer from 'puppeteer';
import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import { BookConfigSchema, type BookConfig } from '../src/schemas/book-config.js';
import { KDP_TRIM_SIZES, BLEED } from '../src/pdf/kdp-specs.js';

// ─── CLI Parsing ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function printUsage(): void {
  console.log('Usage: npx tsx scripts/generate-cover.ts <book.yaml> [--force]');
  console.log('');
  console.log('Options:');
  console.log('  --force   Overwrite existing cover PDF');
  process.exit(1);
}

function parseArgs(): { yamlPath: string; force: boolean } {
  const positional: string[] = [];
  let force = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--force') {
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

  return { yamlPath: positional[0], force };
}

// ─── Config & Page Count ─────────────────────────────────────────────────────

function loadConfig(yamlPath: string): BookConfig {
  const raw = fs.readFileSync(yamlPath, 'utf-8');
  const parsed = parse(raw) as unknown;
  return BookConfigSchema.parse(parsed);
}

const SOLUTIONS_PER_PAGE = 4;

function countPages(config: BookConfig): number {
  let totalPuzzles = 0;
  let pageCount = 0;

  for (const item of config.content) {
    if (item.type === 'title-page') pageCount += 1;
    else if (item.type === 'instructions') pageCount += 1;
    else if (item.type === 'puzzle-section') {
      pageCount += item.count;
      totalPuzzles += item.count;
    } else if (item.type === 'solutions') {
      pageCount += Math.ceil(totalPuzzles / SOLUTIONS_PER_PAGE);
    }
  }

  // Add notes page if odd (for double-sided printing)
  if (pageCount % 2 !== 0) pageCount += 1;

  return pageCount;
}

// ─── Cover Dimensions ────────────────────────────────────────────────────────

const PAPER_THICKNESS = { white: 0.002252, cream: 0.0025 } as const;
const COVER_ALLOWANCE = 0.06;

interface CoverDimensions {
  totalWidth: number;
  totalHeight: number;
  spineWidth: number;
  frontWidth: number;
  backWidth: number;
  bleed: number;
}

function getCoverDimensions(config: BookConfig, pageCount: number): CoverDimensions {
  const trim = KDP_TRIM_SIZES[config.format.trim_size];
  const thickness = PAPER_THICKNESS[config.format.paper_color];
  const spineWidth = (pageCount * thickness) + COVER_ALLOWANCE;
  const bleed = BLEED;

  return {
    totalWidth: bleed + trim.width + spineWidth + trim.width + bleed,
    totalHeight: bleed + trim.height + bleed,
    spineWidth,
    frontWidth: trim.width,
    backWidth: trim.width,
    bleed,
  };
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { yamlPath, force } = parseArgs();

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.error('❌ GOOGLE_API_KEY environment variable is required');
    process.exit(1);
  }

  console.log(`📖 Loading config: ${yamlPath}`);
  const config = loadConfig(yamlPath);
  const pageCount = countPages(config);
  const dims = getCoverDimensions(config, pageCount);

  const baseName = path.basename(yamlPath).replace(/\.ya?ml$/i, '');
  const outputPath = path.join('output', `${baseName}-cover.pdf`);

  if (fs.existsSync(outputPath) && !force) {
    console.error(`❌ Cover already exists: ${outputPath}`);
    console.error('   Use --force to overwrite');
    process.exit(1);
  }

  console.log(`📐 Cover dimensions: ${dims.totalWidth.toFixed(2)}" x ${dims.totalHeight.toFixed(2)}" (spine: ${dims.spineWidth.toFixed(2)}")`);
  console.log(`📄 Page count: ${pageCount}`);

  // TODO: Steps 2-4 will add AI generation and PDF composition
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('❌ Fatal error:', msg);
  process.exit(1);
});
```

- [ ] **Step 2: Verify the script compiles and parses args**

```bash
cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-cover.ts
# Expected: prints usage

cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml
# Expected: prints "❌ GOOGLE_API_KEY environment variable is required"

cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=test npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml
# Expected: prints dimensions and page count, then fails at TODO
```

- [ ] **Step 3: Commit**

```bash
git add scripts/generate-cover.ts && git commit -m "feat: scaffold cover generator with CLI, config loading, and KDP dimensions"
```

---

### Task 2: AI Generation — Scene Description + Cover Art

**Files:**
- Modify: `scripts/generate-cover.ts`

- [ ] **Step 1: Add the scene generation function**

Add above `main()`:

```typescript
// ─── Scene Generation ────────────────────────────────────────────────────────

interface CoverScene {
  scene: string;
  backColor: string;
}

const SCENE_PROMPT = `You are designing a children's book cover for a puzzle activity book about "{theme}" \
for ages {age_range}. The book is titled "{title}".

Generate:
1. A vivid, detailed scene description for the front cover illustration. \
It should be colorful, cheerful, eye-catching, and appeal to children and parents. \
Feature cute {theme} characters in a fun, dynamic scene. \
Leave space in the upper portion for the title text overlay.
2. A background color hex code for the back cover that matches the theme \
(soft, pleasant, not too dark — the text on the back must be readable).

Output ONLY valid JSON: {"scene": "...", "backColor": "#..."}`;

async function generateScene(ai: GoogleGenAI, config: BookConfig): Promise<CoverScene> {
  const prompt = SCENE_PROMPT
    .replaceAll('{theme}', config.theme)
    .replaceAll('{age_range}', config.meta.age_range)
    .replaceAll('{title}', config.meta.title);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
  });

  const text = response.text?.trim();
  if (!text) throw new Error('Scene generation returned empty response');

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Scene generation did not return JSON. Got: ${text.slice(0, 200)}`);

  const parsed = JSON.parse(jsonMatch[0]) as CoverScene;
  if (!parsed.scene || !parsed.backColor) {
    throw new Error('Scene generation returned incomplete JSON');
  }

  return parsed;
}
```

- [ ] **Step 2: Add the cover art generation function**

Add below the scene generation:

```typescript
// ─── Cover Art Generation ────────────────────────────────────────────────────

const IMAGE_PROMPT_PREFIX = `Vibrant, colorful children's book cover illustration. Professional quality, \
eye-catching and appealing. Bright cheerful colors, cute cartoon style. \
No text, no letters, no numbers, no words anywhere in the image. \
Leave the upper 25% of the image with a lighter or simpler area for title text overlay.

Scene: `;

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateCoverArt(ai: GoogleGenAI, sceneDescription: string): Promise<Buffer> {
  const prompt = IMAGE_PROMPT_PREFIX + sceneDescription;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await ai.models.generateImages({
        model: 'imagen-4.0-ultra-generate-001',
        prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: '3:4',
          imageSize: '2K',
        },
      });

      const imageBytes = response.generatedImages?.[0]?.image?.imageBytes;
      if (!imageBytes) throw new Error('No image data in response');

      return Buffer.from(imageBytes, 'base64');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < MAX_RETRIES) {
        console.log(`⚠️  Attempt ${attempt}/${MAX_RETRIES} failed: ${msg}. Retrying...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        throw new Error(`Cover art generation failed after ${MAX_RETRIES} attempts: ${msg}`);
      }
    }
  }

  throw new Error('Unreachable');
}
```

- [ ] **Step 3: Wire AI generation into main()**

Update `main()` — replace the TODO comment with:

```typescript
  const ai = new GoogleGenAI({ apiKey });

  // Step 1: Generate scene description + back color
  console.log(`🎨 Generating cover scene...`);
  const { scene, backColor } = await generateScene(ai, config);
  console.log(`✅ Scene: ${scene.slice(0, 80)}...`);
  console.log(`🎨 Back cover color: ${backColor}`);

  // Step 2: Generate front cover art
  console.log(`🖼️  Generating front cover art...`);
  const coverArt = await generateCoverArt(ai, scene);
  const coverArtPath = path.join(os.tmpdir(), `puzzle-forge-cover-${Date.now()}.png`);
  fs.writeFileSync(coverArtPath, coverArt);
  console.log(`✅ Cover art generated`);

  // TODO: Step 3 will compose the PDF
```

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-cover.ts && git commit -m "feat: add AI scene + cover art generation to cover script"
```

---

### Task 3: PDF Composition — HTML Layout + Puppeteer Render

**Files:**
- Modify: `scripts/generate-cover.ts`

- [ ] **Step 1: Add the font helper (reuse pattern from page-template.ts)**

Add above `main()`:

```typescript
// ─── Fonts ───────────────────────────────────────────────────────────────────

const require = createRequire(import.meta.url);

function getFontPath(pkg: string, filename: string): string {
  const pkgJson = require.resolve(`@fontsource/${pkg}/package.json`);
  return resolve(dirname(pkgJson), 'files', filename);
}

function fontFace(family: string, pkg: string, filename: string, weight: number = 400): string {
  const p = getFontPath(pkg, filename);
  return `@font-face { font-family: '${family}'; src: url('file://${p}') format('woff2'); font-weight: ${weight}; }`;
}
```

- [ ] **Step 2: Add the cover HTML builder**

Add below fonts:

```typescript
// ─── Cover HTML ──────────────────────────────────────────────────────────────

function buildCoverHtml(
  dims: CoverDimensions,
  config: BookConfig,
  coverArtPath: string,
  backColor: string,
): string {
  const fonts = [
    fontFace('Fredoka One', 'fredoka-one', 'fredoka-one-latin-400-normal.woff2'),
    fontFace('Nunito', 'nunito', 'nunito-latin-400-normal.woff2'),
    fontFace('Nunito', 'nunito', 'nunito-latin-700-normal.woff2', 700),
  ].join('\n');

  const { title, subtitle, author } = config.meta;
  const hasSpineText = dims.spineWidth >= 0.20;

  // Positions (in inches from left edge of the full cover)
  const backLeft = dims.bleed;
  const spineLeft = dims.bleed + dims.backWidth;
  const frontLeft = dims.bleed + dims.backWidth + dims.spineWidth;

  // Barcode area: 2"x1.2", bottom-right of back cover
  const barcodeRight = backLeft + dims.backWidth - 0.25;
  const barcodeBottom = dims.bleed + 0.25;
  const barcodeWidth = 2;
  const barcodeHeight = 1.2;

  return `<!DOCTYPE html>
<html>
<head>
<style>
${fonts}
@page {
  size: ${dims.totalWidth}in ${dims.totalHeight}in;
  margin: 0;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { margin: 0; padding: 0; width: ${dims.totalWidth}in; height: ${dims.totalHeight}in; position: relative; overflow: hidden; }

.back-cover {
  position: absolute;
  left: ${backLeft}in;
  top: ${dims.bleed}in;
  width: ${dims.backWidth}in;
  height: ${dims.totalHeight - 2 * dims.bleed}in;
  background: ${backColor};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.5in;
}

.back-blurb {
  font-family: 'Nunito', sans-serif;
  font-size: 16pt;
  color: #333;
  text-align: center;
  max-width: 6in;
  line-height: 1.5;
}

.barcode-area {
  position: absolute;
  right: ${dims.totalWidth - barcodeRight}in;
  bottom: ${barcodeBottom}in;
  width: ${barcodeWidth}in;
  height: ${barcodeHeight}in;
  background: white;
}

.spine {
  position: absolute;
  left: ${spineLeft}in;
  top: ${dims.bleed}in;
  width: ${dims.spineWidth}in;
  height: ${dims.totalHeight - 2 * dims.bleed}in;
  background: ${backColor};
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.spine-text {
  font-family: 'Nunito', sans-serif;
  font-size: ${Math.min(dims.spineWidth * 72 * 0.6, 10)}pt;
  color: #333;
  white-space: nowrap;
  writing-mode: vertical-rl;
  text-orientation: mixed;
  transform: rotate(180deg);
}

.front-cover {
  position: absolute;
  left: ${frontLeft}in;
  top: ${dims.bleed}in;
  width: ${dims.frontWidth}in;
  height: ${dims.totalHeight - 2 * dims.bleed}in;
  background-image: url('file://${coverArtPath}');
  background-size: cover;
  background-position: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 0.6in 0.4in;
}

.front-title {
  font-family: 'Fredoka One', cursive;
  font-size: 48pt;
  color: white;
  text-align: center;
  text-shadow: 3px 3px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
  line-height: 1.2;
}

.front-subtitle {
  font-family: 'Nunito', sans-serif;
  font-size: 20pt;
  font-weight: 700;
  color: white;
  text-align: center;
  text-shadow: 2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
  margin-top: 8pt;
}

.front-author {
  font-family: 'Nunito', sans-serif;
  font-size: 18pt;
  font-weight: 700;
  color: white;
  text-align: center;
  text-shadow: 2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
}
</style>
</head>
<body>
  <div class="back-cover">
    <div class="back-blurb">${subtitle || title}</div>
  </div>
  <div class="barcode-area"></div>
  ${hasSpineText ? `<div class="spine"><div class="spine-text">${title} | ${author}</div></div>` : `<div class="spine"></div>`}
  <div class="front-cover">
    <div>
      <div class="front-title">${title}</div>
      ${subtitle ? `<div class="front-subtitle">${subtitle}</div>` : ''}
    </div>
    <div class="front-author">${author}</div>
  </div>
</body>
</html>`;
}
```

- [ ] **Step 3: Add the PDF rendering function**

Add below the HTML builder:

```typescript
// ─── PDF Render ──────────────────────────────────────────────────────────────

async function renderCoverPdf(html: string, dims: CoverDimensions, outputPath: string): Promise<void> {
  const tmpHtml = path.join(os.tmpdir(), `puzzle-forge-cover-html-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html);

  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(`file://${tmpHtml}`, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: outputPath,
      width: `${dims.totalWidth}in`,
      height: `${dims.totalHeight}in`,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
    fs.unlinkSync(tmpHtml);
  }
}
```

- [ ] **Step 4: Wire PDF composition into main()**

Replace the `// TODO: Step 3` comment with:

```typescript
  // Step 3: Compose cover PDF
  console.log(`📄 Composing cover PDF...`);
  fs.mkdirSync('output', { recursive: true });
  const html = buildCoverHtml(dims, config, coverArtPath, backColor);
  await renderCoverPdf(html, dims, outputPath);

  // Clean up temp cover art
  fs.unlinkSync(coverArtPath);

  console.log(`✅ Cover saved to: ${outputPath}`);
```

- [ ] **Step 5: Commit**

```bash
git add scripts/generate-cover.ts && git commit -m "feat: add cover PDF composition with Puppeteer"
```

---

### Task 4: End-to-End Smoke Test

**Files:**
- No new files

- [ ] **Step 1: Run the full cover generation pipeline**

```bash
cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=<key> npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml
```

Expected:
```
📖 Loading config: books/mazes-kids-4-6.yaml
📐 Cover dimensions: 17.55" x 11.25" (spine: 0.30")
📄 Page count: 108
🎨 Generating cover scene...
✅ Scene: ...
🎨 Back cover color: #...
🖼️  Generating front cover art...
✅ Cover art generated
📄 Composing cover PDF...
✅ Cover saved to: output/mazes-kids-4-6-cover.pdf
```

- [ ] **Step 2: Open and verify the cover PDF**

```bash
open output/mazes-kids-4-6-cover.pdf
```

Verify:
- Three sections visible: back (colored), spine (narrow, colored), front (illustrated)
- Front has title, subtitle, author text readable over the art
- Back has blurb text and white barcode area in bottom-right
- Spine has vertical title | author text
- Total dimensions match KDP specs

- [ ] **Step 3: Test --force flag**

```bash
cd /Users/david/Workspace/puzzle-forge && npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml
# Expected: ❌ Cover already exists

cd /Users/david/Workspace/puzzle-forge && GOOGLE_API_KEY=<key> npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml --force
# Expected: regenerates and overwrites
```

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-cover.ts && git commit -m "feat: cover generator complete and verified"
```

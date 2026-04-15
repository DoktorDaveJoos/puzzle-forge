import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { GoogleGenAI } from '@google/genai';
import puppeteer from 'puppeteer';
import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import type { BookConfig } from '../schemas/book-config.js';
import { formatCastFull, type StoryBible } from '../schemas/story-bible.js';
import { KDP_TRIM_SIZES, BLEED } from '../pdf/kdp-specs.js';
import { generateImage } from './image-client.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CoverGeneratorOptions {
  config: BookConfig;
  bible: StoryBible;
  outputPath: string;
  force: boolean;
}

interface CoverDimensions {
  totalWidth: number;
  totalHeight: number;
  spineWidth: number;
  frontWidth: number;
  backWidth: number;
  bleed: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const PAPER_THICKNESS = { white: 0.002252, cream: 0.0025 } as const;
const COVER_ALLOWANCE = 0.06;
const SOLUTIONS_PER_PAGE = 4;

const IMAGE_PROMPT_PREAMBLE = `Vibrant, colorful children's book cover illustration designed for children ages 4-8. \
Professional quality, eye-catching and appealing. Bright cheerful colors, cute cartoon style, digital illustration. \
No text, no letters, no numbers, no words anywhere in the image. \
Leave the upper 25% of the image with a lighter or simpler area for title text overlay.`;

// ─── Page Count ─────────────────────────────────────────────────────────────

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

  if (pageCount % 2 !== 0) pageCount += 1;
  return pageCount;
}

// ─── Cover Dimensions ───────────────────────────────────────────────────────

function getCoverDimensions(config: BookConfig, pageCount: number): CoverDimensions {
  const trim = KDP_TRIM_SIZES[config.format.trim_size];
  const thickness = PAPER_THICKNESS[config.format.paper_color];
  const spineWidth = (pageCount * thickness) + COVER_ALLOWANCE;

  return {
    totalWidth: BLEED + trim.width + spineWidth + trim.width + BLEED,
    totalHeight: BLEED + trim.height + BLEED,
    spineWidth,
    frontWidth: trim.width,
    backWidth: trim.width,
    bleed: BLEED,
  };
}

// ─── Prompt Building ────────────────────────────────────────────────────────

function buildCoverPrompt(bible: StoryBible): string {
  return `${IMAGE_PROMPT_PREAMBLE}

Recurring characters (must match the interior book illustrations in form, with these colors on the cover):
${formatCastFull(bible)}

Art direction: ${bible.style.art_direction}
Color palette: ${bible.style.palette.join(', ')}
Mood: ${bible.style.mood}

Scene: ${bible.cover.scene}`;
}

// ─── Fonts ──────────────────────────────────────────────────────────────────

const require = createRequire(import.meta.url);

function getFontPath(pkg: string, filename: string): string {
  const pkgJson = require.resolve(`@fontsource/${pkg}/package.json`);
  return resolve(dirname(pkgJson), 'files', filename);
}

function fontFace(family: string, pkg: string, filename: string, weight: number = 400): string {
  const p = getFontPath(pkg, filename);
  return `@font-face { font-family: '${family}'; src: url('file://${p}') format('woff2'); font-weight: ${weight}; }`;
}

// ─── Cover HTML ─────────────────────────────────────────────────────────────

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

  const backLeft = dims.bleed;
  const spineLeft = dims.bleed + dims.backWidth;
  const frontLeft = dims.bleed + dims.backWidth + dims.spineWidth;

  const barcodeRight = backLeft + dims.backWidth - 0.25;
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
  bottom: ${dims.bleed + 0.25}in;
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

// ─── PDF Render ─────────────────────────────────────────────────────────────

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

// ─── Main Export ────────────────────────────────────────────────────────────

export async function generateCover(ai: GoogleGenAI, options: CoverGeneratorOptions): Promise<string> {
  const { config, bible, outputPath, force } = options;

  if (fs.existsSync(outputPath) && !force) {
    throw new Error(`Cover already exists: ${outputPath}. Use --force to overwrite.`);
  }

  const pageCount = countPages(config);
  const dims = getCoverDimensions(config, pageCount);
  const { backColor } = bible.cover;

  console.log(`\ud83d\udcd0 Cover dimensions: ${dims.totalWidth.toFixed(2)}" x ${dims.totalHeight.toFixed(2)}" (spine: ${dims.spineWidth.toFixed(2)}")`);
  console.log(`\ud83d\udcc4 Page count: ${pageCount}`);
  console.log(`\u2705 Scene: ${bible.cover.scene.slice(0, 80)}...`);
  console.log(`\ud83c\udfa8 Back cover color: ${backColor}`);

  console.log(`\ud83d\uddbc\ufe0f  Generating front cover art...`);
  const coverArt = await generateImage(ai, buildCoverPrompt(bible));
  const coverArtPath = path.join(os.tmpdir(), `puzzle-forge-cover-${Date.now()}.png`);
  fs.writeFileSync(coverArtPath, coverArt);
  console.log(`\u2705 Cover art generated`);

  console.log(`\ud83d\udcc4 Composing cover PDF...`);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const html = buildCoverHtml(dims, config, coverArtPath, backColor);
  await renderCoverPdf(html, dims, outputPath);

  // Clean up temp cover art
  fs.unlinkSync(coverArtPath);

  console.log(`\u2705 Cover saved to: ${outputPath}`);
  return outputPath;
}

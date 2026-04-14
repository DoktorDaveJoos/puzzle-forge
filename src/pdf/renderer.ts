import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import puppeteer from 'puppeteer';
import { getPageDimensions, type TrimSize } from './kdp-specs.js';

export interface RenderOptions {
  trimSize: TrimSize;
  hasBleed: boolean;
  html: string;
  outputPath: string;
}

export async function renderPdf(options: RenderOptions): Promise<void> {
  const dims = getPageDimensions(options.trimSize, options.hasBleed);

  const tmpHtml = path.join(os.tmpdir(), `puzzle-forge-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, options.html);

  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(`file://${tmpHtml}`, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: options.outputPath,
      width: `${dims.pageWidth}in`,
      height: `${dims.pageHeight}in`,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
    fs.unlinkSync(tmpHtml);
  }
}

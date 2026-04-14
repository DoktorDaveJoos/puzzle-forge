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
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--allow-file-access-from-files'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(options.html, { waitUntil: 'networkidle0' });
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
  }
}

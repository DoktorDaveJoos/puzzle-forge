import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import { getPageDimensions, type TrimSize } from './kdp-specs.js';

const require = createRequire(import.meta.url);

function getFontFilePath(pkg: string, filename: string): string {
  const pkgJson = require.resolve(`@fontsource/${pkg}/package.json`);
  return resolve(dirname(pkgJson), 'files', filename);
}

function fontFaceRule(family: string, pkg: string, filename: string, weight: number = 400): string {
  const path = getFontFilePath(pkg, filename);
  return `@font-face { font-family: '${family}'; src: url('file://${path}') format('woff2'); font-weight: ${weight}; }`;
}

export function buildHtmlDocument(
  trimSize: TrimSize,
  hasBleed: boolean,
  pages: string[],
): string {
  const dims = getPageDimensions(trimSize, hasBleed);

  const fontFaces = [
    fontFaceRule('Fredoka One', 'fredoka-one', 'fredoka-one-latin-400-normal.woff2'),
    fontFaceRule('Nunito', 'nunito', 'nunito-latin-400-normal.woff2'),
    fontFaceRule('Nunito', 'nunito', 'nunito-latin-700-normal.woff2', 700),
    fontFaceRule('JetBrains Mono', 'jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2'),
  ].join('\n');

  return `<!DOCTYPE html>
<html>
<head>
<style>
${fontFaces}
@page {
  size: ${dims.pageWidth}in ${dims.pageHeight}in;
  margin: 0;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { margin: 0; padding: 0; }
.page {
  page-break-after: always;
  overflow: hidden;
}
.page:last-child {
  page-break-after: auto;
}
svg {
  max-width: 100%;
  max-height: 100%;
}
</style>
</head>
<body>
${pages.join('\n')}
</body>
</html>`;
}

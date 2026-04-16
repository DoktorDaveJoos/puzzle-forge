import { getPageDimensions, type TrimSize } from '../pdf/kdp-specs.js';
import { getContentArea } from './layout.js';
import { getString } from '../i18n/strings.js';
import type { Language } from '../schemas/book-config.js';
import type { Cutout } from '../schemas/theme-manifest.js';

export interface BackgroundInfo {
  imagePath: string;
  cutout: Cutout;
}

interface BasePageParams {
  trimSize: TrimSize;
  hasBleed: boolean;
  totalPageCount: number;
  language: Language;
  pageNumber: number;
  background?: BackgroundInfo;
}

export interface PuzzlePageParams extends BasePageParams {
  puzzleSvg: string;
  heading: string;
  puzzleIndex: number;
}

export interface TitlePageParams extends BasePageParams {
  title: string;
  subtitle?: string;
  author?: string;
}

export interface InstructionsPageParams extends BasePageParams {
  text: string;
}

export interface NotesPageParams extends BasePageParams {}

export interface SolutionGridPageParams extends BasePageParams {
  cols: number;
  rows: number;
  cells: Array<{ puzzleNumber: number; solutionSvg: string }>;
}

export interface ColoringPageParams extends BasePageParams {
  puzzleSvg: string;
}

function pageStyle(trimSize: TrimSize, hasBleed: boolean): string {
  const dims = getPageDimensions(trimSize, hasBleed);
  return [
    `width: ${dims.pageWidth}in`,
    `height: ${dims.pageHeight}in`,
    `position: relative`,
    `page-break-after: always`,
    `overflow: hidden`,
    `box-sizing: border-box`,
  ].join('; ');
}

function contentAreaStyle(trimSize: TrimSize, hasBleed: boolean, totalPageCount: number, pageNumber: number): string {
  const area = getContentArea(trimSize, hasBleed, totalPageCount, pageNumber);
  return [
    `position: absolute`,
    `left: ${area.left}in`,
    `top: ${area.top}in`,
    `width: ${area.width}in`,
    `height: ${area.height}in`,
  ].join('; ');
}

function backgroundLayers(bg: BackgroundInfo): string {
  return `<div style="position:absolute;top:0;left:0;width:100%;height:100%;background-image:url('file://${bg.imagePath}');background-size:100% 100%;background-repeat:no-repeat;"></div>`;
}

function cutoutContentStyle(cutout: BackgroundInfo['cutout']): string {
  return [
    `position: absolute`,
    `top: ${cutout.y}%`,
    `left: ${cutout.x}%`,
    `width: ${cutout.width}%`,
    `height: ${cutout.height}%`,
  ].join('; ');
}

function resolvePageShell(params: BasePageParams): { outerStyle: string; bgHtml: string; innerStyle: string } {
  const { trimSize, hasBleed, totalPageCount, pageNumber, background } = params;
  const outerStyle = pageStyle(trimSize, hasBleed);
  const bgHtml = background ? backgroundLayers(background) : '';
  const innerStyle = background
    ? cutoutContentStyle(background.cutout)
    : contentAreaStyle(trimSize, hasBleed, totalPageCount, pageNumber);
  return { outerStyle, bgHtml, innerStyle };
}

export function composePuzzlePage(params: PuzzlePageParams): string {
  const { puzzleSvg, heading, puzzleIndex, pageNumber } = params;
  const { outerStyle, bgHtml, innerStyle } = resolvePageShell(params);

  return `<div class="page" style="${outerStyle}">
  ${bgHtml}<div style="${innerStyle}; display: flex; flex-direction: column; align-items: center; justify-content: center;">
    <div style="font-family: 'Fredoka One', cursive; font-size: 24pt; text-align: center; background: white; padding: 2pt 8pt; border-radius: 4pt;">${heading} #${puzzleIndex}</div>
    <div style="display: flex; align-items: center; justify-content: center; width: 100%; background: white;">${puzzleSvg}</div>
    <div style="font-family: 'Nunito', sans-serif; font-size: 10pt; text-align: center; background: white; padding: 1pt 6pt; border-radius: 3pt;">${pageNumber}</div>
  </div>
</div>`;
}

export function composeTitlePage(params: TitlePageParams): string {
  const { title, subtitle, author } = params;
  const { outerStyle, bgHtml, innerStyle } = resolvePageShell(params);

  const subtitleHtml = subtitle
    ? `\n    <div style="font-family: 'Nunito', sans-serif; font-size: 18pt; text-align: center; margin-top: 16pt;">${subtitle}</div>`
    : '';
  const authorHtml = author
    ? `\n    <div style="font-family: 'Nunito', sans-serif; font-size: 14pt; text-align: center; margin-top: 12pt;">${author}</div>`
    : '';

  return `<div class="page" style="${outerStyle}">
  ${bgHtml}<div style="${innerStyle}; display: flex; flex-direction: column; align-items: center; justify-content: center;">
    <div style="font-family: 'Fredoka One', cursive; font-size: 36pt; text-align: center;">${title}</div>${subtitleHtml}${authorHtml}
  </div>
</div>`;
}

// Coloring pages replace the border-frame + puzzle composition with a single
// edge-to-edge line-art image. No heading, no background frame — the image
// fills the whole bleed area so the line art reaches the trim edge.
export function composeColoringPage(params: ColoringPageParams): string {
  const { puzzleSvg, pageNumber, trimSize, hasBleed } = params;
  const outerStyle = pageStyle(trimSize, hasBleed);

  return `<div class="page" style="${outerStyle}">
  <div style="position:absolute;top:0;left:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;">${puzzleSvg}</div>
  <div style="position:absolute;bottom:0.25in;left:0;right:0;font-family:'Nunito',sans-serif;font-size:9pt;text-align:center;opacity:0.6;">${pageNumber}</div>
</div>`;
}

export function composeInstructionsPage(params: InstructionsPageParams): string {
  const { text } = params;
  const { outerStyle, bgHtml, innerStyle } = resolvePageShell(params);

  return `<div class="page" style="${outerStyle}">
  ${bgHtml}<div style="${innerStyle}; display: flex; flex-direction: column; align-items: center; justify-content: center;">
    <div style="font-family: 'Nunito', sans-serif; font-size: 16pt; text-align: center; white-space: pre-wrap;">${text}</div>
  </div>
</div>`;
}

export function composeNotesPage(params: NotesPageParams): string {
  const { trimSize, hasBleed, totalPageCount, pageNumber, language } = params;

  const outerStyle = pageStyle(trimSize, hasBleed);
  const innerStyle = contentAreaStyle(trimSize, hasBleed, totalPageCount, pageNumber);
  const notesHeading = getString(language, 'notes');

  const lines = Array.from({ length: 25 }, () =>
    `<div style="border-bottom: 1px solid #ccc; height: 1.4em; width: 100%;"></div>`
  ).join('\n    ');

  return `<div class="page" style="${outerStyle}">
  <div style="${innerStyle}; display: flex; flex-direction: column; align-items: center; justify-content: space-between;">
    <div style="font-family: 'Fredoka One', cursive; font-size: 24pt; text-align: center; width: 100%;">${notesHeading}</div>
    <div style="flex: 1; width: 100%; display: flex; flex-direction: column; justify-content: space-around; margin-top: 12pt;">
    ${lines}
    </div>
    <div style="font-family: 'Nunito', sans-serif; font-size: 10pt; text-align: center;">${pageNumber}</div>
  </div>
</div>`;
}

export function composeSolutionGridPage(params: SolutionGridPageParams): string {
  const { trimSize, hasBleed, totalPageCount, pageNumber, cols, rows, cells, language } = params;

  const outerStyle = pageStyle(trimSize, hasBleed);
  const innerStyle = contentAreaStyle(trimSize, hasBleed, totalPageCount, pageNumber);
  const solutionsHeading = getString(language, 'solutions');
  const puzzleLabel = getString(language, 'puzzleNumber');

  const cellsHtml = cells.map(({ puzzleNumber, solutionSvg }) =>
    `<div style="display: flex; flex-direction: column; align-items: center; justify-content: center;">
      <div style="font-family: 'Nunito', sans-serif; font-size: 8pt; text-align: center;">${puzzleLabel} ${puzzleNumber}</div>
      <div>${solutionSvg}</div>
    </div>`
  ).join('\n');

  return `<div class="page" style="${outerStyle}">
  <div style="${innerStyle}; display: flex; flex-direction: column; align-items: center; justify-content: space-between;">
    <div style="font-family: 'Fredoka One', cursive; font-size: 24pt; text-align: center; width: 100%;">${solutionsHeading}</div>
    <div style="flex: 1; width: 100%; display: grid; grid-template-columns: repeat(${cols}, 1fr); grid-template-rows: repeat(${rows}, 1fr); gap: 8pt;">
    ${cellsHtml}
    </div>
    <div style="font-family: 'Nunito', sans-serif; font-size: 10pt; text-align: center;">${pageNumber}</div>
  </div>
</div>`;
}

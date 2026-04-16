import { readFileSync } from 'node:fs';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import { registerEngine } from './registry.js';

// Coloring pages are intentionally low-ceremony: the heavy lifting happens in
// the theme-generator pipeline which produces full-page line-art PNGs via
// OpenAI. The engine's job is to pick the next image for this section and
// wrap it in an SVG that the full-art page composer will blow up edge to edge.

const VIEWBOX_W = 850; // 8.5in * 100 — matches the 8.5x11 trim at 100 dpi
const VIEWBOX_H = 1100;

function embedPngAsDataUrl(imagePath: string): string {
  const buf = readFileSync(imagePath);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

export const coloringEngine: PuzzleEngine = {
  type: 'coloring',

  getDefaults(): Record<string, unknown> {
    return {};
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, themeContext, puzzleIndex = 0 } = config;
    const images = themeContext?.coloringImages ?? [];
    if (images.length === 0) {
      throw new Error(
        `coloring engine requires the theme to contain themes/<slug>/coloring/*.png; none found`,
      );
    }

    const imagePath = images[puzzleIndex % images.length]!;
    const dataUrl = embedPngAsDataUrl(imagePath);

    const puzzleSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_W} ${VIEWBOX_H}" preserveAspectRatio="xMidYMid meet">` +
      `<image href="${dataUrl}" x="0" y="0" width="${VIEWBOX_W}" height="${VIEWBOX_H}" preserveAspectRatio="xMidYMid meet"/>` +
      `</svg>`;

    return {
      type: 'coloring',
      puzzleSvg,
      solutionSvg: '',
      metadata: {
        ageRange,
        seed: 0,
        imagePath,
        pageStyle: 'full-art',
      },
    };
  },
};

registerEngine(coloringEngine);

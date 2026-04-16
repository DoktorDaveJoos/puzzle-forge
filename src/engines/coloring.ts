import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import { registerEngine } from './registry.js';

const VIEWBOX_W = 850;
const VIEWBOX_H = 1100;

export const coloringEngine: PuzzleEngine = {
  type: 'coloring',

  getDefaults(): Record<string, unknown> {
    return {};
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, themeContext, sectionPuzzleIndex = 0 } = config;
    const images = themeContext?.coloringImages ?? [];
    if (images.length === 0) {
      throw new Error(
        `coloring engine requires the theme to contain themes/<slug>/coloring/*.png; none found`,
      );
    }

    const imagePath = images[sectionPuzzleIndex % images.length]!;
    const href = `file://${imagePath}`;

    const puzzleSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX_W} ${VIEWBOX_H}" preserveAspectRatio="xMidYMid meet">` +
      `<image href="${href}" x="0" y="0" width="${VIEWBOX_W}" height="${VIEWBOX_H}" preserveAspectRatio="xMidYMid meet"/>` +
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

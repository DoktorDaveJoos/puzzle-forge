import type { AgeRange, Language } from '../schemas/book-config.js';
import type { SeededRNG } from '../utils/random.js';
import type { SolutionLayout } from '../solutions/solution-page.js';

export interface ThemeContext {
  language: Language;
  words?: string[];
}

export interface PuzzleConfig {
  ageRange: AgeRange;
  rng: SeededRNG;
  options?: Record<string, unknown>;
  themeContext?: ThemeContext;
}

export interface GeneratedPuzzle {
  type: string;
  puzzleSvg: string;
  solutionSvg: string;
  metadata: {
    ageRange: AgeRange;
    seed: number;
    solutionLayout?: SolutionLayout;
    [key: string]: unknown;
  };
}

export interface PuzzleEngine {
  readonly type: string;
  getDefaults(ageRange: AgeRange): Record<string, unknown>;
  generate(config: PuzzleConfig): GeneratedPuzzle;
}

export interface SolutionLayout {
  cols: number;
  rows: number;
}

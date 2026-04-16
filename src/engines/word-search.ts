import { z } from 'zod';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import type { AgeRange, Language } from '../schemas/book-config.js';
import { SeededRNG } from '../utils/random.js';
import { svgRect, svgText, svgDoc } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';
import { parseEngineOptions } from './engine-options.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Placement {
  word: string;
  x: number;
  y: number;
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
}

interface AgeConfig {
  size: number;
  wordCount: number;
  maxWordLength: number;
  directions: ReadonlyArray<{ dx: -1 | 0 | 1; dy: -1 | 0 | 1 }>;
}

// ─── Direction sets (scale with age) ──────────────────────────────────────────

const DIR_FORWARD = [
  { dx: 1, dy: 0 }, // right
  { dx: 0, dy: 1 }, // down
] as const;

const DIR_WITH_DIAGONAL = [
  ...DIR_FORWARD,
  { dx: 1, dy: 1 }, // diagonal down-right
] as const;

const DIR_ALL_EIGHT = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: 1 },
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
] as const;

const AGE_CONFIG: Record<AgeRange, AgeConfig> = {
  '4-6': { size: 8, wordCount: 5, maxWordLength: 5, directions: DIR_FORWARD },
  '6-8': { size: 10, wordCount: 8, maxWordLength: 8, directions: DIR_WITH_DIAGONAL },
  '8-12': { size: 14, wordCount: 12, maxWordLength: 10, directions: DIR_ALL_EIGHT },
};

// ─── Options schema ───────────────────────────────────────────────────────────

const WordSearchOptionsSchema = z.object({
  words: z.array(z.string().min(1)).optional(),
  size: z.number().int().min(5).max(20).optional(),
  wordCount: z.number().int().positive().optional(),
  maxWordLength: z.number().int().positive().optional(),
});

// ─── Normalization (umlaut policy + uppercase) ────────────────────────────────

function applyUmlautExpansion(word: string): string {
  return word
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss');
}

function applyEszettExpansion(word: string): string {
  return word.replace(/ß/g, 'SS');
}

function stripNonLetters(word: string): string {
  return word.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
}

// For each (language, age) combination returns the uppercase, letter-only
// form of the word that belongs in the grid. For ages 4-6 and 6-8 German
// umlauts and ß are expanded to ae/oe/ue/ss so young learners aren't
// fighting an expanded alphabet. At 8-12 we keep native umlauts but still
// expand ß to SS since no kid is writing ẞ in capitals.
export function normalizeWordForAge(word: string, language: Language, ageRange: AgeRange): string {
  const stripped = stripNonLetters(word);
  if (language === 'de' && (ageRange === '4-6' || ageRange === '6-8')) {
    return applyUmlautExpansion(stripped).toUpperCase();
  }
  if (language === 'de') {
    return applyEszettExpansion(stripped).toUpperCase();
  }
  return stripped.toUpperCase();
}

// ─── Word picker ──────────────────────────────────────────────────────────────

export function pickWords(
  words: readonly string[],
  language: Language,
  ageRange: AgeRange,
  count: number,
  rng: SeededRNG,
): string[] {
  const normalized = words
    .map(w => normalizeWordForAge(w, language, ageRange))
    .filter(w => w.length >= 3 && w.length <= AGE_CONFIG[ageRange].maxWordLength);

  const unique = Array.from(new Set(normalized));
  return rng.shuffle(unique).slice(0, count);
}

// ─── Placement ────────────────────────────────────────────────────────────────

type Grid = Array<Array<string | null>>;

function fits(
  grid: Grid,
  word: string,
  x: number,
  y: number,
  dx: number,
  dy: number,
  size: number,
): boolean {
  for (let i = 0; i < word.length; i++) {
    const cx = x + dx * i;
    const cy = y + dy * i;
    if (cx < 0 || cy < 0 || cx >= size || cy >= size) return false;
    const existing = grid[cy]![cx];
    if (existing !== null && existing !== word[i]) return false;
  }
  return true;
}

function apply(grid: Grid, word: string, x: number, y: number, dx: number, dy: number): void {
  for (let i = 0; i < word.length; i++) {
    grid[y + dy * i]![x + dx * i] = word[i]!;
  }
}

function tryPlaceWord(
  grid: Grid,
  word: string,
  ageConfig: AgeConfig,
  rng: SeededRNG,
): Placement | null {
  const { size, directions } = ageConfig;
  const candidates: Placement[] = [];
  const shuffledDirs = rng.shuffle(directions);
  for (const { dx, dy } of shuffledDirs) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (fits(grid, word, x, y, dx, dy, size)) {
          candidates.push({ word, x, y, dx, dy });
        }
      }
    }
    if (candidates.length > 0) break; // bias toward earlier direction
  }
  if (candidates.length === 0) return null;
  const choice = rng.shuffle(candidates)[0]!;
  apply(grid, choice.word, choice.x, choice.y, choice.dx, choice.dy);
  return choice;
}

function fillBlanks(grid: Grid, alphabet: string, rng: SeededRNG): void {
  const size = grid.length;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y]![x] === null) {
        grid[y]![x] = alphabet[rng.nextInt(0, alphabet.length - 1)]!;
      }
    }
  }
}

function alphabetFor(language: Language, ageRange: AgeRange): string {
  if (language === 'de' && ageRange === '8-12') {
    return 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';
  }
  return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
}

// ─── Renderer ─────────────────────────────────────────────────────────────────

const CELL_SIZE = 28;
const LEGEND_PAD = 12;

function renderGrid(
  grid: Grid,
  size: number,
  showHighlights: ReadonlyArray<Placement> | null,
): string {
  const gridPx = size * CELL_SIZE;
  const elements: string[] = [];
  elements.push(svgRect(0, 0, gridPx, gridPx, { fill: 'white', stroke: 'black', strokeWidth: 2 }));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x * CELL_SIZE + CELL_SIZE / 2;
      const cy = y * CELL_SIZE + CELL_SIZE / 2;
      elements.push(
        svgText(cx, cy, grid[y]![x] ?? '', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: CELL_SIZE * 0.55,
          fill: 'black',
          textAnchor: 'middle',
          dominantBaseline: 'central',
        }),
      );
    }
  }

  if (showHighlights) {
    for (const p of showHighlights) {
      const startX = p.x * CELL_SIZE + CELL_SIZE / 2;
      const startY = p.y * CELL_SIZE + CELL_SIZE / 2;
      const endX = (p.x + p.dx * (p.word.length - 1)) * CELL_SIZE + CELL_SIZE / 2;
      const endY = (p.y + p.dy * (p.word.length - 1)) * CELL_SIZE + CELL_SIZE / 2;
      elements.push(
        `<line x1="${startX}" y1="${startY}" x2="${endX}" y2="${endY}" stroke="black" stroke-width="3" stroke-linecap="round" opacity="0.5"/>`,
      );
    }
  }

  for (let i = 1; i < size; i++) {
    elements.push(
      svgRect(i * CELL_SIZE - 0.5, 0, 1, gridPx, { fill: '#ccc' }),
    );
    elements.push(
      svgRect(0, i * CELL_SIZE - 0.5, gridPx, 1, { fill: '#ccc' }),
    );
  }

  return elements.join('');
}

function renderLegend(words: readonly string[], gridPx: number): string {
  const cols = 2;
  const rows = Math.ceil(words.length / cols);
  const colWidth = gridPx / cols;
  const lineHeight = 14;
  const elements: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * colWidth + 6;
    const y = gridPx + LEGEND_PAD + row * lineHeight + lineHeight / 2;
    elements.push(
      svgText(x, y, words[i]!, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: 12,
        fill: 'black',
        dominantBaseline: 'central',
      }),
    );
  }
  const legendHeight = rows * lineHeight + LEGEND_PAD;
  return `<g transform="translate(0, 0)">${elements.join('')}</g>|${legendHeight}`;
}

function composeWordSearchSvg(
  grid: Grid,
  size: number,
  words: readonly string[],
  highlights: ReadonlyArray<Placement> | null,
): string {
  const gridPx = size * CELL_SIZE;
  const gridSvg = renderGrid(grid, size, highlights);
  const [legendSvg, legendHeightStr] = renderLegend(words, gridPx).split('|');
  const legendHeight = parseInt(legendHeightStr!, 10);
  const totalHeight = gridPx + legendHeight;
  return svgDoc(gridPx, totalHeight, `${gridSvg}<g transform="translate(0, 0)">${legendSvg}</g>`);
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export const wordSearchEngine: PuzzleEngine = {
  type: 'word-search',

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { ...AGE_CONFIG[ageRange] };
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, rng, themeContext } = config;
    const options = parseEngineOptions('word-search', WordSearchOptionsSchema, config.options);

    const ageConfig = AGE_CONFIG[ageRange];
    const size = options.size ?? ageConfig.size;
    const wordCount = options.wordCount ?? ageConfig.wordCount;
    const maxWordLength = options.maxWordLength ?? ageConfig.maxWordLength;
    const resolvedAgeConfig: AgeConfig = { ...ageConfig, size, wordCount, maxWordLength };

    const language: Language = themeContext?.language ?? 'en';

    let sourceWords: string[] | undefined = options.words;
    if (!sourceWords) {
      if (!themeContext?.words || themeContext.words.length === 0) {
        throw new Error(
          `word-search requires a non-empty word list via options.words or themeContext.words`,
        );
      }
      sourceWords = themeContext.words;
    }

    const candidates = pickWords(sourceWords, language, ageRange, wordCount, rng);
    if (candidates.length === 0) {
      throw new Error(
        `word-search could not find any words of length 3-${maxWordLength} after normalization`,
      );
    }

    const grid: Grid = Array.from({ length: size }, () => Array<string | null>(size).fill(null));
    const placements: Placement[] = [];
    const placedWords: string[] = [];

    for (const word of candidates) {
      const placement = tryPlaceWord(grid, word, resolvedAgeConfig, rng);
      if (placement) {
        placements.push(placement);
        placedWords.push(word);
      }
    }

    if (placements.length === 0) {
      throw new Error(`word-search failed to place any word on a ${size}x${size} grid`);
    }

    fillBlanks(grid, alphabetFor(language, ageRange), rng);

    const finalGrid = grid as string[][];

    return {
      type: 'word-search',
      puzzleSvg: composeWordSearchSvg(grid, size, placedWords, null),
      solutionSvg: composeWordSearchSvg(grid, size, placedWords, placements),
      metadata: {
        ageRange,
        seed: 0,
        size,
        grid: finalGrid,
        words: placedWords,
        placements,
      },
    };
  },
};

registerEngine(wordSearchEngine);

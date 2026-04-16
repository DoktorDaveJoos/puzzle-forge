import { z } from 'zod';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import type { AgeRange } from '../schemas/book-config.js';
import { SeededRNG } from '../utils/random.js';
import { svgRect, svgText, svgDoc } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';
import { parseEngineOptions } from './engine-options.js';
import type { SolutionLayout } from '../solutions/solution-page.js';

// ─── Types ────────────────────────────────────────────────────────────────────

type Bitmap = number[][];
type Clues = { rows: number[][]; cols: number[][] };

// ─── Constants ────────────────────────────────────────────────────────────────

const AGE_SIZE: Record<AgeRange, number> = {
  '4-6': 5,
  '6-8': 8,
  '8-12': 10,
};

const AGE_SOLUTION_LAYOUT: Record<AgeRange, SolutionLayout | undefined> = {
  '4-6': undefined,
  '6-8': undefined,
  '8-12': 'full-page',
};

const MAX_GENERATION_ATTEMPTS = 50;

// ─── Options schema ───────────────────────────────────────────────────────────

const PicrossOptionsSchema = z.object({
  size: z.number().int().min(3).max(15).optional(),
});

// ─── Clue math ────────────────────────────────────────────────────────────────

function runsOf(line: number[]): number[] {
  const runs: number[] = [];
  let current = 0;
  for (const cell of line) {
    if (cell === 1) current += 1;
    else if (current > 0) {
      runs.push(current);
      current = 0;
    }
  }
  if (current > 0) runs.push(current);
  return runs;
}

export function computeClues(grid: Bitmap): Clues {
  const rows = grid.map(row => runsOf(row));
  const width = grid[0]?.length ?? 0;
  const cols: number[][] = [];
  for (let c = 0; c < width; c++) {
    cols.push(runsOf(grid.map(r => r[c]!)));
  }
  return { rows, cols };
}

// ─── Line solver: enumerate patterns for a single line ──────────────────────

const MAX_LINE_PATTERNS = 100_000;

function enumerateLinePatterns(clue: number[], size: number): number[][] {
  if (clue.length === 0) return [Array(size).fill(0)];

  const results: number[][] = [];

  function place(clueIdx: number, startPos: number, pattern: number[]): void {
    if (results.length > MAX_LINE_PATTERNS) return;
    if (clueIdx === clue.length) {
      results.push(pattern.slice());
      return;
    }
    const runLen = clue[clueIdx]!;
    const remaining = clue.slice(clueIdx + 1);
    const minRemainingSpace = remaining.reduce((a, b) => a + b + 1, 0);
    const maxStart = size - runLen - minRemainingSpace;
    for (let s = startPos; s <= maxStart; s++) {
      const next = pattern.slice();
      for (let i = 0; i < runLen; i++) next[s + i] = 1;
      place(clueIdx + 1, s + runLen + 1, next);
    }
  }

  place(0, 0, Array(size).fill(0));
  if (results.length > MAX_LINE_PATTERNS) {
    throw new Error(
      `picross line pattern count exceeds ${MAX_LINE_PATTERNS}; clues too loose for size ${size}`,
    );
  }
  return results;
}

function prefixMatches(pattern: number[], prefix: number[]): boolean {
  for (let i = 0; i < prefix.length; i++) {
    if (pattern[i] !== prefix[i]) return false;
  }
  return true;
}

// ─── Grid solver + solution counter ─────────────────────────────────────────

export function countPicrossSolutions(
  rowClues: number[][],
  colClues: number[][],
  limit: number,
): number {
  const rows = rowClues.length;
  const cols = colClues.length;

  const rowPatterns = rowClues.map(c => enumerateLinePatterns(c, cols));
  const colPatterns = colClues.map(c => enumerateLinePatterns(c, rows));

  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  let count = 0;

  function columnsStillPossible(depth: number): boolean {
    for (let c = 0; c < cols; c++) {
      const prefix: number[] = [];
      for (let r = 0; r < depth; r++) prefix.push(grid[r]![c]!);
      if (!colPatterns[c]!.some(p => prefixMatches(p, prefix))) return false;
    }
    return true;
  }

  function backtrack(rowIdx: number): void {
    if (count >= limit) return;
    if (rowIdx === rows) {
      count += 1;
      return;
    }
    for (const pattern of rowPatterns[rowIdx]!) {
      if (count >= limit) return;
      grid[rowIdx] = pattern.slice();
      if (columnsStillPossible(rowIdx + 1)) {
        backtrack(rowIdx + 1);
      }
    }
    grid[rowIdx] = Array(cols).fill(0);
  }

  backtrack(0);
  return count;
}

export function solvePicross(rowClues: number[][], colClues: number[][]): Bitmap | null {
  const rows = rowClues.length;
  const cols = colClues.length;

  const rowPatterns = rowClues.map(c => enumerateLinePatterns(c, cols));
  const colPatterns = colClues.map(c => enumerateLinePatterns(c, rows));

  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));

  function columnsStillPossible(depth: number): boolean {
    for (let c = 0; c < cols; c++) {
      const prefix: number[] = [];
      for (let r = 0; r < depth; r++) prefix.push(grid[r]![c]!);
      if (!colPatterns[c]!.some(p => prefixMatches(p, prefix))) return false;
    }
    return true;
  }

  function backtrack(rowIdx: number): boolean {
    if (rowIdx === rows) return true;
    for (const pattern of rowPatterns[rowIdx]!) {
      grid[rowIdx] = pattern.slice();
      if (columnsStillPossible(rowIdx + 1) && backtrack(rowIdx + 1)) return true;
    }
    grid[rowIdx] = Array(cols).fill(0);
    return false;
  }

  return backtrack(0) ? grid : null;
}

// ─── Bitmap generator ─────────────────────────────────────────────────────────

function hasFillInEveryLine(grid: Bitmap): boolean {
  const size = grid.length;
  for (let r = 0; r < size; r++) {
    if (!grid[r]!.some(v => v === 1)) return false;
  }
  for (let c = 0; c < size; c++) {
    if (!grid.map(r => r[c]!).some(v => v === 1)) return false;
  }
  return true;
}

function generateCandidateBitmap(size: number, rng: SeededRNG): Bitmap {
  const grid: Bitmap = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => (rng.nextFloat() < 0.55 ? 1 : 0)),
  );
  return grid;
}

function generateUniquePicross(size: number, rng: SeededRNG): { bitmap: Bitmap; clues: Clues } {
  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const bitmap = generateCandidateBitmap(size, rng);
    if (!hasFillInEveryLine(bitmap)) continue;
    const clues = computeClues(bitmap);
    const count = countPicrossSolutions(clues.rows, clues.cols, 2);
    if (count === 1) return { bitmap, clues };
  }
  throw new Error(`Failed to generate a unique picross puzzle of size ${size} after ${MAX_GENERATION_ATTEMPTS} attempts`);
}

// ─── Renderer ─────────────────────────────────────────────────────────────────

function renderPicross(size: number, clues: Clues, filled: Bitmap | null): string {
  const cellSize = 32;
  const clueFontSize = cellSize * 0.4;
  const maxRowClue = Math.max(1, ...clues.rows.map(r => r.length));
  const maxColClue = Math.max(1, ...clues.cols.map(c => c.length));
  const clueAreaRow = maxRowClue * (clueFontSize + 2) + 8;
  const clueAreaCol = maxColClue * (clueFontSize + 2) + 8;

  const total = size * cellSize;
  const svgWidth = clueAreaRow + total + 6;
  const svgHeight = clueAreaCol + total + 6;

  const elements: string[] = [];
  elements.push(svgRect(0, 0, svgWidth, svgHeight, { fill: 'white' }));

  // Row clues (right-aligned against the grid's left edge)
  for (let r = 0; r < size; r++) {
    const clue = clues.rows[r]!;
    for (let i = 0; i < clue.length; i++) {
      const x = clueAreaRow - (clue.length - i) * (clueFontSize + 4);
      const y = clueAreaCol + r * cellSize + cellSize / 2;
      elements.push(
        svgText(x, y, String(clue[i]!), {
          fontFamily: 'Nunito, sans-serif',
          fontSize: clueFontSize,
          fill: 'black',
          textAnchor: 'start',
          dominantBaseline: 'central',
        }),
      );
    }
  }

  // Column clues (bottom-aligned against the grid's top edge)
  for (let c = 0; c < size; c++) {
    const clue = clues.cols[c]!;
    for (let i = 0; i < clue.length; i++) {
      const x = clueAreaRow + c * cellSize + cellSize / 2;
      const y = clueAreaCol - (clue.length - i) * (clueFontSize + 2);
      elements.push(
        svgText(x, y, String(clue[i]!), {
          fontFamily: 'Nunito, sans-serif',
          fontSize: clueFontSize,
          fill: 'black',
          textAnchor: 'middle',
          dominantBaseline: 'central',
        }),
      );
    }
  }

  // Filled cells (solution only)
  if (filled) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (filled[r]![c] === 1) {
          elements.push(
            svgRect(clueAreaRow + c * cellSize, clueAreaCol + r * cellSize, cellSize, cellSize, {
              fill: 'black',
            }),
          );
        }
      }
    }
  }

  // Grid lines
  const thickEvery = size === 10 ? 5 : size === 8 ? 4 : size;
  for (let i = 0; i <= size; i++) {
    const thick = i % thickEvery === 0 ? 2 : 1;
    elements.push(
      svgRect(clueAreaRow + i * cellSize - thick / 2, clueAreaCol, thick, total, { fill: 'black' }),
    );
    elements.push(
      svgRect(clueAreaRow, clueAreaCol + i * cellSize - thick / 2, total, thick, { fill: 'black' }),
    );
  }

  return svgDoc(svgWidth, svgHeight, elements.join(''));
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export const picrossEngine: PuzzleEngine = {
  type: 'picross',

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { size: AGE_SIZE[ageRange] };
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, rng } = config;
    const options = parseEngineOptions('picross', PicrossOptionsSchema, config.options);
    const size = options.size ?? AGE_SIZE[ageRange];

    const { bitmap, clues } = generateUniquePicross(size, rng);
    const solutionLayout = AGE_SOLUTION_LAYOUT[ageRange];

    return {
      type: 'picross',
      puzzleSvg: renderPicross(size, clues, null),
      solutionSvg: renderPicross(size, clues, bitmap),
      metadata: {
        ageRange,
        seed: 0,
        size,
        rowClues: clues.rows,
        colClues: clues.cols,
        ...(solutionLayout !== undefined ? { solutionLayout } : {}),
      },
    };
  },
};

registerEngine(picrossEngine);

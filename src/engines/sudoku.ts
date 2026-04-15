import { z } from 'zod';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import type { AgeRange } from '../schemas/book-config.js';
import { SeededRNG } from '../utils/random.js';
import { svgRect, svgText, svgDoc } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';
import { parseEngineOptions } from './engine-options.js';

// ─── Types ────────────────────────────────────────────────────────────────────

export type SudokuGrid = number[][];

export interface SudokuVariant {
  size: 4 | 6 | 9;
  boxRows: number;
  boxCols: number;
  givens: number;
}

export const SUDOKU_VARIANTS: Record<number, SudokuVariant> = {
  4: { size: 4, boxRows: 2, boxCols: 2, givens: 8 },
  6: { size: 6, boxRows: 2, boxCols: 3, givens: 16 },
  9: { size: 9, boxRows: 3, boxCols: 3, givens: 36 },
};

const AGE_VARIANT: Record<AgeRange, SudokuVariant> = {
  '4-6': SUDOKU_VARIANTS[4]!,
  '6-8': SUDOKU_VARIANTS[6]!,
  '8-12': SUDOKU_VARIANTS[9]!,
};

// ─── Options schema ───────────────────────────────────────────────────────────

const SudokuOptionsSchema = z.object({
  size: z.union([z.literal(4), z.literal(6), z.literal(9)]).optional(),
  givens: z.number().int().positive().optional(),
});

// ─── Solver ───────────────────────────────────────────────────────────────────

function cloneGrid(grid: SudokuGrid): SudokuGrid {
  return grid.map(row => [...row]);
}

function isPlacementValid(
  grid: SudokuGrid,
  y: number,
  x: number,
  value: number,
  variant: SudokuVariant,
): boolean {
  const { size, boxRows, boxCols } = variant;
  for (let i = 0; i < size; i++) {
    if (grid[y]![i] === value) return false;
    if (grid[i]![x] === value) return false;
  }
  const by = Math.floor(y / boxRows) * boxRows;
  const bx = Math.floor(x / boxCols) * boxCols;
  for (let dy = 0; dy < boxRows; dy++) {
    for (let dx = 0; dx < boxCols; dx++) {
      if (grid[by + dy]![bx + dx] === value) return false;
    }
  }
  return true;
}

function findEmpty(grid: SudokuGrid, size: number): { y: number; x: number } | null {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y]![x] === 0) return { y, x };
    }
  }
  return null;
}

export function solveSudoku(grid: SudokuGrid, variant: SudokuVariant): SudokuGrid | null {
  const work = cloneGrid(grid);
  if (solveInPlace(work, variant)) return work;
  return null;
}

function solveInPlace(grid: SudokuGrid, variant: SudokuVariant): boolean {
  const empty = findEmpty(grid, variant.size);
  if (!empty) return true;
  const { y, x } = empty;
  for (let value = 1; value <= variant.size; value++) {
    if (isPlacementValid(grid, y, x, value, variant)) {
      grid[y]![x] = value;
      if (solveInPlace(grid, variant)) return true;
      grid[y]![x] = 0;
    }
  }
  return false;
}

export function countSudokuSolutions(
  grid: SudokuGrid,
  variant: SudokuVariant,
  limit: number,
): number {
  const work = cloneGrid(grid);
  let count = 0;
  function recurse(): void {
    if (count >= limit) return;
    const empty = findEmpty(work, variant.size);
    if (!empty) {
      count += 1;
      return;
    }
    const { y, x } = empty;
    for (let value = 1; value <= variant.size; value++) {
      if (count >= limit) return;
      if (isPlacementValid(work, y, x, value, variant)) {
        work[y]![x] = value;
        recurse();
        work[y]![x] = 0;
      }
    }
  }
  recurse();
  return count;
}

// ─── Generator ────────────────────────────────────────────────────────────────

export function generateFullSudoku(variant: SudokuVariant, rng: SeededRNG): SudokuGrid {
  const { size } = variant;
  const grid: SudokuGrid = Array.from({ length: size }, () => Array(size).fill(0));
  const digits = Array.from({ length: size }, (_, i) => i + 1);

  function fill(): boolean {
    const empty = findEmpty(grid, size);
    if (!empty) return true;
    const { y, x } = empty;
    for (const value of rng.shuffle(digits)) {
      if (isPlacementValid(grid, y, x, value, variant)) {
        grid[y]![x] = value;
        if (fill()) return true;
        grid[y]![x] = 0;
      }
    }
    return false;
  }

  fill();
  return grid;
}

function removeCellsToTarget(
  solution: SudokuGrid,
  variant: SudokuVariant,
  rng: SeededRNG,
): SudokuGrid {
  const puzzle = cloneGrid(solution);
  const targetRemovals = variant.size * variant.size - variant.givens;

  const positions: Array<{ y: number; x: number }> = [];
  for (let y = 0; y < variant.size; y++) {
    for (let x = 0; x < variant.size; x++) {
      positions.push({ y, x });
    }
  }
  const shuffled = rng.shuffle(positions);

  let removed = 0;
  for (const { y, x } of shuffled) {
    if (removed >= targetRemovals) break;
    const saved = puzzle[y]![x]!;
    puzzle[y]![x] = 0;
    if (countSudokuSolutions(puzzle, variant, 2) === 1) {
      removed += 1;
    } else {
      puzzle[y]![x] = saved;
    }
  }

  return puzzle;
}

// ─── Renderer ─────────────────────────────────────────────────────────────────

const CELL_SIZES: Record<number, number> = { 4: 60, 6: 50, 9: 40 };
const THIN = 1;
const THICK = 3;

function renderSudokuSvg(grid: SudokuGrid, variant: SudokuVariant): string {
  const { size, boxRows, boxCols } = variant;
  const cellSize = CELL_SIZES[size]!;
  const total = size * cellSize;
  const pad = THICK;
  const svgSize = total + pad * 2;

  const elements: string[] = [];
  elements.push(svgRect(0, 0, svgSize, svgSize, { fill: 'white' }));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = grid[y]![x]!;
      if (value !== 0) {
        const cx = pad + x * cellSize + cellSize / 2;
        const cy = pad + y * cellSize + cellSize / 2;
        elements.push(
          svgText(cx, cy, String(value), {
            fontFamily: 'Fredoka One, cursive',
            fontSize: cellSize * 0.55,
            fill: 'black',
            textAnchor: 'middle',
            dominantBaseline: 'central',
          }),
        );
      }
    }
  }

  for (let i = 0; i <= size; i++) {
    const isBoxV = i % boxCols === 0;
    const isBoxH = i % boxRows === 0;
    const strokeV = isBoxV ? THICK : THIN;
    const strokeH = isBoxH ? THICK : THIN;
    elements.push(
      svgRect(pad + i * cellSize - strokeV / 2, pad, strokeV, total, { fill: 'black' }),
    );
    elements.push(
      svgRect(pad, pad + i * cellSize - strokeH / 2, total, strokeH, { fill: 'black' }),
    );
  }

  return svgDoc(svgSize, svgSize, elements.join(''));
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export const sudokuEngine: PuzzleEngine = {
  type: 'sudoku',

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { size: AGE_VARIANT[ageRange].size };
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, rng } = config;
    const options = parseEngineOptions('sudoku', SudokuOptionsSchema, config.options);
    const size = options.size ?? AGE_VARIANT[ageRange].size;
    const baseVariant = SUDOKU_VARIANTS[size]!;
    const variant: SudokuVariant = {
      ...baseVariant,
      givens: options.givens ?? baseVariant.givens,
    };

    const solution = generateFullSudoku(variant, rng);
    const puzzleGrid = removeCellsToTarget(solution, variant, rng);

    return {
      type: 'sudoku',
      puzzleSvg: renderSudokuSvg(puzzleGrid, variant),
      solutionSvg: renderSudokuSvg(solution, variant),
      metadata: {
        ageRange,
        seed: 0,
        size,
        puzzleGrid,
        solutionGrid: solution,
      },
    };
  },
};

registerEngine(sudokuEngine);

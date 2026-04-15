import { describe, it, expect } from 'vitest';
import {
  sudokuEngine,
  solveSudoku,
  countSudokuSolutions,
  generateFullSudoku,
  SUDOKU_VARIANTS,
  type SudokuGrid,
} from '../../src/engines/sudoku.js';
import { SeededRNG } from '../../src/utils/random.js';

function emptyGrid(n: number): SudokuGrid {
  return Array.from({ length: n }, () => Array(n).fill(0));
}

function gridsEqual(a: SudokuGrid, b: SudokuGrid): boolean {
  if (a.length !== b.length) return false;
  for (let y = 0; y < a.length; y++) {
    for (let x = 0; x < a.length; x++) {
      if (a[y]![x] !== b[y]![x]) return false;
    }
  }
  return true;
}

function isValidSolution(grid: SudokuGrid, size: number, boxRows: number, boxCols: number): boolean {
  const expected = Array.from({ length: size }, (_, i) => i + 1).sort();

  for (let y = 0; y < size; y++) {
    const row = [...grid[y]!].sort();
    if (JSON.stringify(row) !== JSON.stringify(expected)) return false;
  }
  for (let x = 0; x < size; x++) {
    const col = grid.map(r => r[x]!).sort();
    if (JSON.stringify(col) !== JSON.stringify(expected)) return false;
  }
  for (let by = 0; by < size; by += boxRows) {
    for (let bx = 0; bx < size; bx += boxCols) {
      const box: number[] = [];
      for (let dy = 0; dy < boxRows; dy++) {
        for (let dx = 0; dx < boxCols; dx++) {
          box.push(grid[by + dy]![bx + dx]!);
        }
      }
      if (JSON.stringify(box.sort()) !== JSON.stringify(expected)) return false;
    }
  }
  return true;
}

describe('sudoku solver', () => {
  it('finds the unique solution of a near-complete 4x4', () => {
    const grid: SudokuGrid = [
      [1, 2, 3, 4],
      [3, 4, 1, 2],
      [2, 1, 4, 3],
      [4, 3, 2, 0],
    ];
    const solved = solveSudoku(grid, SUDOKU_VARIANTS[4]!);
    expect(solved).not.toBeNull();
    expect(solved![3]![3]).toBe(1);
  });

  it('returns null for unsolvable grids', () => {
    const grid: SudokuGrid = [
      [1, 2, 3, 4],
      [1, 0, 0, 0], // duplicate 1 in column
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const solved = solveSudoku(grid, SUDOKU_VARIANTS[4]!);
    expect(solved).toBeNull();
  });

  it('counts multiple solutions with short-circuit at 2', () => {
    const grid = emptyGrid(4);
    const count = countSudokuSolutions(grid, SUDOKU_VARIANTS[4]!, 2);
    expect(count).toBeGreaterThanOrEqual(2);
  });
});

describe('generateFullSudoku', () => {
  it('produces a valid 9x9 solution', () => {
    const grid = generateFullSudoku(SUDOKU_VARIANTS[9]!, new SeededRNG(42));
    expect(isValidSolution(grid, 9, 3, 3)).toBe(true);
  });

  it('produces a valid 6x6 solution', () => {
    const grid = generateFullSudoku(SUDOKU_VARIANTS[6]!, new SeededRNG(42));
    expect(isValidSolution(grid, 6, 2, 3)).toBe(true);
  });

  it('is deterministic for the same seed', () => {
    const a = generateFullSudoku(SUDOKU_VARIANTS[9]!, new SeededRNG(42));
    const b = generateFullSudoku(SUDOKU_VARIANTS[9]!, new SeededRNG(42));
    expect(gridsEqual(a, b)).toBe(true);
  });

  it('produces different grids for different seeds', () => {
    const a = generateFullSudoku(SUDOKU_VARIANTS[4]!, new SeededRNG(1));
    const b = generateFullSudoku(SUDOKU_VARIANTS[4]!, new SeededRNG(99));
    expect(gridsEqual(a, b)).toBe(false);
  });
});

describe('sudokuEngine', () => {
  it('generates a 4x4 puzzle for age 4-6', () => {
    const puzzle = sudokuEngine.generate({ ageRange: '4-6', rng: new SeededRNG(1) });
    expect(puzzle.type).toBe('sudoku');
    expect(puzzle.metadata.size).toBe(4);
    expect(puzzle.puzzleSvg).toContain('<svg');
    expect(puzzle.solutionSvg).toContain('<svg');
  });

  it('generates a 6x6 puzzle for age 6-8', () => {
    const puzzle = sudokuEngine.generate({ ageRange: '6-8', rng: new SeededRNG(1) });
    expect(puzzle.metadata.size).toBe(6);
  });

  it('generates a 9x9 puzzle for age 8-12', () => {
    const puzzle = sudokuEngine.generate({ ageRange: '8-12', rng: new SeededRNG(1) });
    expect(puzzle.metadata.size).toBe(9);
  });

  it('produced puzzles have a unique solution', () => {
    for (const age of ['4-6', '6-8', '8-12'] as const) {
      const puzzle = sudokuEngine.generate({ ageRange: age, rng: new SeededRNG(42) });
      const puzzleGrid = puzzle.metadata.puzzleGrid as SudokuGrid;
      const variantSize = puzzle.metadata.size as 4 | 6 | 9;
      const count = countSudokuSolutions(puzzleGrid, SUDOKU_VARIANTS[variantSize]!, 2);
      expect(count).toBe(1);
    }
  });

  it('is deterministic for the same seed', () => {
    const a = sudokuEngine.generate({ ageRange: '4-6', rng: new SeededRNG(7) });
    const b = sudokuEngine.generate({ ageRange: '4-6', rng: new SeededRNG(7) });
    expect(a.puzzleSvg).toBe(b.puzzleSvg);
    expect(a.solutionSvg).toBe(b.solutionSvg);
  });

  it('rejects invalid size option', () => {
    expect(() =>
      sudokuEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        options: { size: 5 },
      }),
    ).toThrow();
  });

  it('accepts explicit size override', () => {
    const puzzle = sudokuEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      options: { size: 9 },
    });
    expect(puzzle.metadata.size).toBe(9);
  });
});

import { describe, it, expect } from 'vitest';
import {
  picrossEngine,
  computeClues,
  solvePicross,
  countPicrossSolutions,
} from '../../src/engines/picross.js';
import { SeededRNG } from '../../src/utils/random.js';

describe('computeClues', () => {
  it('returns empty clues for an empty grid', () => {
    const grid = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const { rows, cols } = computeClues(grid);
    expect(rows).toEqual([[], [], []]);
    expect(cols).toEqual([[], [], []]);
  });

  it('computes runs of consecutive filled cells', () => {
    const grid = [
      [1, 1, 0, 1, 0],
      [0, 0, 0, 0, 0],
      [1, 0, 1, 0, 1],
    ];
    const { rows, cols } = computeClues(grid);
    expect(rows[0]).toEqual([2, 1]);
    expect(rows[1]).toEqual([]);
    expect(rows[2]).toEqual([1, 1, 1]);
    expect(cols[0]).toEqual([1, 1]);
    expect(cols[4]).toEqual([1]);
  });
});

describe('solvePicross + countPicrossSolutions', () => {
  it('solves a unique 3x3', () => {
    const rows = [[1, 1], [1], [1, 1]];
    const cols = [[1, 1], [1], [1, 1]];
    const solution = solvePicross(rows, cols);
    expect(solution).not.toBeNull();
    expect(solution![0]).toEqual([1, 0, 1]);
    expect(solution![1]).toEqual([0, 1, 0]);
    expect(solution![2]).toEqual([1, 0, 1]);
  });

  it('counts exactly one solution for unambiguous clues', () => {
    const rows = [[1, 1], [1], [1, 1]];
    const cols = [[1, 1], [1], [1, 1]];
    const count = countPicrossSolutions(rows, cols, 2);
    expect(count).toBe(1);
  });

  it('counts multiple solutions for ambiguous clues', () => {
    const rows = [[1], [1]];
    const cols = [[1], [1]];
    expect(countPicrossSolutions(rows, cols, 2)).toBe(2);
  });
});

describe('picrossEngine', () => {
  it('generates a 5x5 puzzle for age 4-6', () => {
    const puzzle = picrossEngine.generate({ ageRange: '4-6', rng: new SeededRNG(1) });
    expect(puzzle.type).toBe('picross');
    expect(puzzle.metadata.size).toBe(5);
    expect(puzzle.puzzleSvg).toContain('<svg');
    expect(puzzle.solutionSvg).toContain('<svg');
  });

  it('generates an 8x8 puzzle for age 6-8', () => {
    const puzzle = picrossEngine.generate({ ageRange: '6-8', rng: new SeededRNG(1) });
    expect(puzzle.metadata.size).toBe(8);
  });

  it('generates a 10x10 puzzle for age 8-12 with full-page solution', () => {
    const puzzle = picrossEngine.generate({ ageRange: '8-12', rng: new SeededRNG(1) });
    expect(puzzle.metadata.size).toBe(10);
    expect(puzzle.metadata.solutionLayout).toBe('full-page');
  });

  it('every produced puzzle has a unique solution', () => {
    for (const age of ['4-6', '6-8', '8-12'] as const) {
      const puzzle = picrossEngine.generate({ ageRange: age, rng: new SeededRNG(42) });
      const rows = puzzle.metadata.rowClues as number[][];
      const cols = puzzle.metadata.colClues as number[][];
      expect(countPicrossSolutions(rows, cols, 2)).toBe(1);
    }
  });

  it('is deterministic for the same seed', () => {
    const a = picrossEngine.generate({ ageRange: '4-6', rng: new SeededRNG(9) });
    const b = picrossEngine.generate({ ageRange: '4-6', rng: new SeededRNG(9) });
    expect(a.puzzleSvg).toBe(b.puzzleSvg);
    expect(a.solutionSvg).toBe(b.solutionSvg);
  });

  it('rejects invalid size option', () => {
    expect(() =>
      picrossEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        options: { size: -1 },
      }),
    ).toThrow();
  });
});

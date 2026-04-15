import { describe, it, expect } from 'vitest';
import { buildSolutionPages } from '../../src/solutions/solution-page.js';

describe('Solution page generator', () => {
  it('packs solutions into pages based on grid size', () => {
    const solutions = Array.from({ length: 10 }, (_, i) => ({
      svg: `<svg id="sol-${i}"/>`,
      puzzleNumber: i + 1,
    }));
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(3);
    expect(pages[0]!.entries.length).toBe(4);
    expect(pages[0]!.cols).toBe(2);
    expect(pages[0]!.rows).toBe(2);
    expect(pages[1]!.entries.length).toBe(4);
    expect(pages[2]!.entries.length).toBe(2);
  });

  it('handles exact multiples', () => {
    const solutions = Array.from({ length: 8 }, (_, i) => ({
      svg: '<svg/>',
      puzzleNumber: i + 1,
    }));
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(2);
    expect(pages[0]!.entries.length).toBe(4);
    expect(pages[1]!.entries.length).toBe(4);
  });

  it('gives full-page solutions their own page', () => {
    const solutions = [
      { svg: '<a/>', puzzleNumber: 1 },
      { svg: '<b/>', puzzleNumber: 2, layout: 'full-page' as const },
      { svg: '<c/>', puzzleNumber: 3 },
    ];
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(3);
    expect(pages[0]!.entries).toEqual([solutions[0]]);
    expect(pages[1]!.entries).toEqual([solutions[1]]);
    expect(pages[1]!.cols).toBe(1);
    expect(pages[1]!.rows).toBe(1);
    expect(pages[2]!.entries).toEqual([solutions[2]]);
  });

  it('groups consecutive solutions with matching grid hints together', () => {
    const solutions = [
      { svg: '<a/>', puzzleNumber: 1, layout: { cols: 3, rows: 3 } },
      { svg: '<b/>', puzzleNumber: 2, layout: { cols: 3, rows: 3 } },
      { svg: '<c/>', puzzleNumber: 3 },
    ];
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(2);
    expect(pages[0]!.entries.length).toBe(2);
    expect(pages[0]!.cols).toBe(3);
    expect(pages[0]!.rows).toBe(3);
    expect(pages[1]!.entries.length).toBe(1);
    expect(pages[1]!.cols).toBe(2);
  });
});

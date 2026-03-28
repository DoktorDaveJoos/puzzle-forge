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
    expect(pages[0]!.length).toBe(4);
    expect(pages[1]!.length).toBe(4);
    expect(pages[2]!.length).toBe(2);
  });

  it('handles exact multiples', () => {
    const solutions = Array.from({ length: 8 }, (_, i) => ({
      svg: '<svg/>',
      puzzleNumber: i + 1,
    }));
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(2);
    expect(pages[0]!.length).toBe(4);
    expect(pages[1]!.length).toBe(4);
  });
});

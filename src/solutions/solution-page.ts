export type SolutionLayout = { cols: number; rows: number } | 'full-page';

export interface SolutionEntry {
  svg: string;
  puzzleNumber: number;
  layout?: SolutionLayout;
}

export interface SolutionGrid {
  cols: number;
  rows: number;
}

export interface SolutionPage {
  entries: SolutionEntry[];
  cols: number;
  rows: number;
}

function resolveGrid(layout: SolutionLayout | undefined, fallback: SolutionGrid): SolutionGrid {
  if (layout === undefined) return fallback;
  if (layout === 'full-page') return { cols: 1, rows: 1 };
  return layout;
}

function sameGrid(a: SolutionGrid, b: SolutionGrid): boolean {
  return a.cols === b.cols && a.rows === b.rows;
}

// Groups consecutive solutions with matching layout hints onto the same page.
// A `layout` of 'full-page' always produces a single-entry page. When `layout`
// is omitted the `defaultGrid` (2x2 today) is used.
export function buildSolutionPages(
  solutions: SolutionEntry[],
  defaultGrid: SolutionGrid,
): SolutionPage[] {
  const pages: SolutionPage[] = [];
  let current: SolutionPage | null = null;
  let currentGrid: SolutionGrid | null = null;
  let currentIsFullPage = false;

  for (const entry of solutions) {
    const isFullPage = entry.layout === 'full-page';
    const grid = resolveGrid(entry.layout, defaultGrid);
    const perPage = grid.cols * grid.rows;

    const mustStartNewPage =
      current === null ||
      currentGrid === null ||
      currentIsFullPage ||
      isFullPage ||
      !sameGrid(currentGrid, grid) ||
      current.entries.length >= perPage;

    if (mustStartNewPage) {
      current = { entries: [], cols: grid.cols, rows: grid.rows };
      currentGrid = grid;
      currentIsFullPage = isFullPage;
      pages.push(current);
    }

    current!.entries.push(entry);
  }

  return pages;
}

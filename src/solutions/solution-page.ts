export interface SolutionEntry {
  svg: string;
  puzzleNumber: number;
}

export interface SolutionGrid {
  cols: number;
  rows: number;
}

export function buildSolutionPages(
  solutions: SolutionEntry[],
  grid: SolutionGrid,
): SolutionEntry[][] {
  const perPage = grid.cols * grid.rows;
  const pages: SolutionEntry[][] = [];
  for (let i = 0; i < solutions.length; i += perPage) {
    pages.push(solutions.slice(i, i + perPage));
  }
  return pages;
}

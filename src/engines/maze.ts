import { z } from 'zod';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import type { AgeRange } from '../schemas/book-config.js';
import type { SeededRNG } from '../utils/random.js';
import { svgLine, svgCircle, svgStar, svgDoc } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';
import { parseEngineOptions } from './engine-options.js';

// ─── Options schema ───────────────────────────────────────────────────────────

const MazeOptionsSchema = z.object({
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  maxDeadEndDepth: z.number().int().positive().nullable().optional(),
});

type MazeOptions = z.infer<typeof MazeOptionsSchema>;

// ─── Constants ────────────────────────────────────────────────────────────────

const CELL_SIZE = 30;
const WALL_THICKNESS = 2;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MazeCell {
  x: number;
  y: number;
  walls: {
    top: boolean;
    right: boolean;
    bottom: boolean;
    left: boolean;
  };
}

interface Point {
  x: number;
  y: number;
}

// ─── Generation ───────────────────────────────────────────────────────────────

/**
 * Generates a perfect maze using iterative recursive backtracking.
 * All cells are reachable from any other cell (spanning tree).
 */
export function generateMazeGrid(width: number, height: number, rng: SeededRNG): MazeCell[][] {
  // Initialize grid with all walls up
  const cells: MazeCell[][] = [];
  for (let y = 0; y < height; y++) {
    cells[y] = [];
    for (let x = 0; x < width; x++) {
      cells[y]![x] = {
        x,
        y,
        walls: { top: true, right: true, bottom: true, left: true },
      };
    }
  }

  const visited = new Set<string>();
  const stack: Point[] = [];

  const startX = 0;
  const startY = 0;
  visited.add(`${startX},${startY}`);
  stack.push({ x: startX, y: startY });

  const directions: Array<{ dx: number; dy: number; wall: 'top' | 'right' | 'bottom' | 'left'; opposite: 'top' | 'right' | 'bottom' | 'left' }> = [
    { dx: 0, dy: -1, wall: 'top', opposite: 'bottom' },
    { dx: 1, dy: 0, wall: 'right', opposite: 'left' },
    { dx: 0, dy: 1, wall: 'bottom', opposite: 'top' },
    { dx: -1, dy: 0, wall: 'left', opposite: 'right' },
  ];

  while (stack.length > 0) {
    const current = stack[stack.length - 1]!;
    const { x, y } = current;

    // Find unvisited neighbors
    const unvisited = directions
      .map(d => ({ ...d, nx: x + d.dx, ny: y + d.dy }))
      .filter(d =>
        d.nx >= 0 && d.nx < width &&
        d.ny >= 0 && d.ny < height &&
        !visited.has(`${d.nx},${d.ny}`)
      );

    if (unvisited.length === 0) {
      // Backtrack
      stack.pop();
    } else {
      // Pick a random unvisited neighbor
      const shuffled = rng.shuffle(unvisited);
      const chosen = shuffled[0]!;

      // Remove walls between current and chosen
      cells[y]![x]!.walls[chosen.wall] = false;
      cells[chosen.ny]![chosen.nx]!.walls[chosen.opposite] = false;

      visited.add(`${chosen.nx},${chosen.ny}`);
      stack.push({ x: chosen.nx, y: chosen.ny });
    }
  }

  return cells;
}

// ─── Solver ───────────────────────────────────────────────────────────────────

/**
 * BFS solver — returns the shortest path from start to end, or null if unreachable.
 */
export function solveMaze(cells: MazeCell[][], start: Point, end: Point): Point[] | null {
  const height = cells.length;
  const width = cells[0]!.length;

  const visited = new Set<string>();
  const queue: Array<{ point: Point; path: Point[] }> = [];

  const startKey = `${start.x},${start.y}`;
  visited.add(startKey);
  queue.push({ point: start, path: [start] });

  const directions: Array<{ dx: number; dy: number; wall: 'top' | 'right' | 'bottom' | 'left' }> = [
    { dx: 0, dy: -1, wall: 'top' },
    { dx: 1, dy: 0, wall: 'right' },
    { dx: 0, dy: 1, wall: 'bottom' },
    { dx: -1, dy: 0, wall: 'left' },
  ];

  while (queue.length > 0) {
    const { point, path } = queue.shift()!;
    const { x, y } = point;

    if (x === end.x && y === end.y) {
      return path;
    }

    const cell = cells[y]![x]!;

    for (const d of directions) {
      const nx = x + d.dx;
      const ny = y + d.dy;

      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      if (cell.walls[d.wall]) continue;

      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;

      visited.add(key);
      queue.push({ point: { x: nx, y: ny }, path: [...path, { x: nx, y: ny }] });
    }
  }

  return null;
}

// ─── Dead-end shortening ──────────────────────────────────────────────────────

/**
 * Shortens dead-end branches to at most maxDepth cells.
 * Finds dead ends (cells with only 1 opening), traces their depth,
 * and if too deep, opens a wall somewhere along the branch where
 * a non-branch neighbor is reachable through a closed wall.
 */
export function shortenDeadEnds(
  cells: MazeCell[][],
  width: number,
  height: number,
  maxDepth: number,
  rng: SeededRNG,
): void {
  const directions: Array<{ dx: number; dy: number; wall: 'top' | 'right' | 'bottom' | 'left'; opposite: 'top' | 'right' | 'bottom' | 'left' }> = [
    { dx: 0, dy: -1, wall: 'top', opposite: 'bottom' },
    { dx: 1, dy: 0, wall: 'right', opposite: 'left' },
    { dx: 0, dy: 1, wall: 'bottom', opposite: 'top' },
    { dx: -1, dy: 0, wall: 'left', opposite: 'right' },
  ];

  function countOpenings(x: number, y: number): number {
    const cell = cells[y]![x]!;
    return directions.filter(d => !cell.walls[d.wall]).length;
  }

  let changed = true;
  while (changed) {
    changed = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (countOpenings(x, y) !== 1) continue;

        // Trace the dead-end branch from this tip, collecting all branch cells in order
        let depth = 0;
        let cx = x;
        let cy = y;
        const branchCells: Array<{ bx: number; by: number }> = [];
        const visited = new Set<string>();
        visited.add(`${cx},${cy}`);
        branchCells.push({ bx: cx, by: cy });

        // Walk along the corridor until we hit a junction or true dead end (0 unvisited neighbors)
        while (true) {
          depth++;
          const c = cells[cy]![cx]!;
          const unvisitedNeighbors = directions.filter(d => {
            if (c.walls[d.wall]) return false;
            const nx = cx + d.dx;
            const ny = cy + d.dy;
            return !visited.has(`${nx},${ny}`);
          });

          if (unvisitedNeighbors.length !== 1) break;

          const n = unvisitedNeighbors[0]!;
          cx += n.dx;
          cy += n.dy;
          visited.add(`${cx},${cy}`);
          branchCells.push({ bx: cx, by: cy });
        }

        if (depth <= maxDepth) continue;

        // Find a cell in the branch that has a walled neighbor outside the branch.
        // Search from the tip toward the junction to find the best cut point.
        // We want to open a wall such that the resulting dead-end depth ≤ maxDepth.
        // The cell at branch index (maxDepth - 1) from the tip is the ideal cut point
        // (depth from tip to that cell = maxDepth, and opening a wall there makes
        //  the branch a loop so the tip is no longer a dead end).
        let cutMade = false;
        for (let i = 0; i < branchCells.length && !cutMade; i++) {
          const { bx, by } = branchCells[i]!;
          const branchCell = cells[by]![bx]!;

          const candidateWalls = directions.filter(d => {
            if (!branchCell.walls[d.wall]) return false; // already open
            const nx = bx + d.dx;
            const ny = by + d.dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) return false;
            return !visited.has(`${nx},${ny}`); // must be outside the branch
          });

          if (candidateWalls.length === 0) continue;

          const shuffled = rng.shuffle(candidateWalls);
          const chosen = shuffled[0]!;
          const nx = bx + chosen.dx;
          const ny = by + chosen.dy;

          // Open the wall in both cells
          branchCell.walls[chosen.wall] = false;
          cells[ny]![nx]!.walls[chosen.opposite] = false;

          cutMade = true;
          changed = true;
        }
      }
    }
  }
}

// ─── SVG Rendering ────────────────────────────────────────────────────────────

function renderMazeSvgString(
  cells: MazeCell[][],
  width: number,
  height: number,
  solutionPath: Point[] | null,
): string {
  const svgWidth = width * CELL_SIZE + WALL_THICKNESS;
  const svgHeight = height * CELL_SIZE + WALL_THICKNESS;
  const elements: string[] = [];

  // Background
  elements.push(`<rect width="${svgWidth}" height="${svgHeight}" fill="white"/>`);

  const half = WALL_THICKNESS / 2;

  // Draw walls
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = cells[y]![x]!;
      const x1 = x * CELL_SIZE + half;
      const y1 = y * CELL_SIZE + half;
      const x2 = x1 + CELL_SIZE;
      const y2 = y1 + CELL_SIZE;

      const wallAttrs = { stroke: 'black', strokeWidth: WALL_THICKNESS, strokeLinecap: 'square' };

      // Top wall: only for row 0 (outer boundary)
      if (y === 0 && cell.walls.top) {
        elements.push(svgLine(x1, y1, x2, y1, wallAttrs));
      }

      // Left wall: only for col 0 (outer boundary)
      if (x === 0 && cell.walls.left) {
        elements.push(svgLine(x1, y1, x1, y2, wallAttrs));
      }

      // Right wall (shared with neighbor's left)
      if (cell.walls.right) {
        elements.push(svgLine(x2, y1, x2, y2, wallAttrs));
      }

      // Bottom wall (shared with neighbor's top)
      if (cell.walls.bottom) {
        elements.push(svgLine(x1, y2, x2, y2, wallAttrs));
      }
    }
  }

  // Solution path (polyline through cell centers)
  if (solutionPath && solutionPath.length > 1) {
    const points = solutionPath
      .map(p => `${p.x * CELL_SIZE + CELL_SIZE / 2 + half},${p.y * CELL_SIZE + CELL_SIZE / 2 + half}`)
      .join(' ');
    elements.push(`<polyline points="${points}" fill="none" stroke="#aaa" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`);
  }

  // Start marker: filled black circle at (0, 0) center
  const startCx = 0 * CELL_SIZE + CELL_SIZE / 2 + half;
  const startCy = 0 * CELL_SIZE + CELL_SIZE / 2 + half;
  elements.push(svgCircle(startCx, startCy, CELL_SIZE / 5, { fill: 'black' }));

  // End marker: black star at (width-1, height-1) center
  const endCx = (width - 1) * CELL_SIZE + CELL_SIZE / 2 + half;
  const endCy = (height - 1) * CELL_SIZE + CELL_SIZE / 2 + half;
  const starOuter = CELL_SIZE / 4;
  const starInner = CELL_SIZE / 9;
  elements.push(svgStar(endCx, endCy, starOuter, starInner, { fill: 'black' }));

  return svgDoc(svgWidth, svgHeight, elements.join(''));
}

// ─── Age defaults ─────────────────────────────────────────────────────────────

interface MazeDefaults {
  width: number;
  height: number;
  maxDeadEndDepth: number | null;
}

const AGE_DEFAULTS: Record<AgeRange, MazeDefaults> = {
  '4-6': { width: 8, height: 8, maxDeadEndDepth: 3 },
  '6-8': { width: 14, height: 14, maxDeadEndDepth: null },
  '8-12': { width: 22, height: 22, maxDeadEndDepth: null },
};

// ─── Engine class ─────────────────────────────────────────────────────────────

export const mazeEngine: PuzzleEngine = {
  type: 'maze',

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { ...AGE_DEFAULTS[ageRange] };
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, rng } = config;
    const defaults = AGE_DEFAULTS[ageRange];
    const options: MazeOptions = parseEngineOptions('maze', MazeOptionsSchema, config.options);

    const width = options.width ?? defaults.width;
    const height = options.height ?? defaults.height;
    const maxDeadEndDepth =
      options.maxDeadEndDepth !== undefined ? options.maxDeadEndDepth : defaults.maxDeadEndDepth;

    let cells: MazeCell[][] | null = null;
    let solutionPath: Point[] | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const grid = generateMazeGrid(width, height, rng);

      if (maxDeadEndDepth !== null) {
        shortenDeadEnds(grid, width, height, maxDeadEndDepth, rng);
      }

      const path = solveMaze(grid, { x: 0, y: 0 }, { x: width - 1, y: height - 1 });
      if (path !== null) {
        cells = grid;
        solutionPath = path;
        break;
      }
    }

    if (!cells || !solutionPath) {
      throw new Error(`Failed to generate a solvable maze after 10 attempts`);
    }

    const puzzleSvg = renderMazeSvgString(cells, width, height, null);
    const solutionSvg = renderMazeSvgString(cells, width, height, solutionPath);

    return {
      type: 'maze',
      puzzleSvg,
      solutionSvg,
      metadata: {
        ageRange,
        seed: 0, // seed is managed externally via rng
        width,
        height,
        solutionLength: solutionPath.length,
      },
    };
  },
};

registerEngine(mazeEngine);

export { type Point };

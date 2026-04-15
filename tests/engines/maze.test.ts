import { describe, it, expect } from 'vitest';
import { generateMazeGrid, solveMaze, shortenDeadEnds, mazeEngine } from '../../src/engines/maze.js';
import { SeededRNG } from '../../src/utils/random.js';

describe('Maze grid generation', () => {
  it('generates a grid of the correct dimensions', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    expect(cells.length).toBe(8);
    expect(cells[0]!.length).toBe(8);
  });

  it('generates a perfect maze (all cells reachable)', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(10, 10, rng);
    const visited = new Set<string>();
    const queue = [{ x: 0, y: 0 }];
    visited.add('0,0');
    while (queue.length > 0) {
      const { x, y } = queue.shift()!;
      const cell = cells[y]![x]!;
      const moves = [
        { dx: 0, dy: -1, wall: 'top' as const },
        { dx: 1, dy: 0, wall: 'right' as const },
        { dx: 0, dy: 1, wall: 'bottom' as const },
        { dx: -1, dy: 0, wall: 'left' as const },
      ];
      for (const m of moves) {
        if (!cell.walls[m.wall]) {
          const key = `${x + m.dx},${y + m.dy}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ x: x + m.dx, y: y + m.dy });
          }
        }
      }
    }
    expect(visited.size).toBe(100);
  });

  it('is deterministic for the same seed', () => {
    const cells1 = generateMazeGrid(8, 8, new SeededRNG(42));
    const cells2 = generateMazeGrid(8, 8, new SeededRNG(42));
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        expect(cells1[y]![x]!.walls).toEqual(cells2[y]![x]!.walls);
      }
    }
  });

  it('produces different mazes for different seeds', () => {
    const cells1 = generateMazeGrid(8, 8, new SeededRNG(42));
    const cells2 = generateMazeGrid(8, 8, new SeededRNG(99));
    let hasDiff = false;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (JSON.stringify(cells1[y]![x]!.walls) !== JSON.stringify(cells2[y]![x]!.walls)) {
          hasDiff = true;
        }
      }
    }
    expect(hasDiff).toBe(true);
  });
});

describe('Maze solver', () => {
  it('finds a solution path from start to end', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    const path = solveMaze(cells, { x: 0, y: 0 }, { x: 7, y: 7 });
    expect(path).not.toBeNull();
    expect(path![0]).toEqual({ x: 0, y: 0 });
    expect(path![path!.length - 1]).toEqual({ x: 7, y: 7 });
  });

  it('returns a path where each consecutive pair is adjacent', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    const path = solveMaze(cells, { x: 0, y: 0 }, { x: 7, y: 7 })!;
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1]!;
      const curr = path[i]!;
      expect(Math.abs(curr.x - prev.x) + Math.abs(curr.y - prev.y)).toBe(1);
    }
  });
});

describe('Dead-end shortening', () => {
  it('reduces maximum dead-end depth to the specified limit', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    shortenDeadEnds(cells, 8, 8, 3, rng);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const cell = cells[y]![x]!;
        const openings = (['top', 'right', 'bottom', 'left'] as const).filter(w => !cell.walls[w]).length;
        if (openings === 1) {
          let depth = 0;
          let cx = x, cy = y;
          const visited = new Set<string>();
          visited.add(`${cx},${cy}`);
          while (true) {
            depth++;
            const c = cells[cy]![cx]!;
            const neighbors = [
              { dx: 0, dy: -1, wall: 'top' as const },
              { dx: 1, dy: 0, wall: 'right' as const },
              { dx: 0, dy: 1, wall: 'bottom' as const },
              { dx: -1, dy: 0, wall: 'left' as const },
            ].filter(m => !c.walls[m.wall] && !visited.has(`${cx + m.dx},${cy + m.dy}`));
            if (neighbors.length !== 1) break;
            const n = neighbors[0]!;
            cx += n.dx;
            cy += n.dy;
            visited.add(`${cx},${cy}`);
          }
          expect(depth).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it('preserves solvability after shortening', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    shortenDeadEnds(cells, 8, 8, 3, new SeededRNG(42));
    const path = solveMaze(cells, { x: 0, y: 0 }, { x: 7, y: 7 });
    expect(path).not.toBeNull();
  });
});

describe('mazeEngine option validation', () => {
  it('throws a clear error when options is malformed', () => {
    const rng = new SeededRNG(1);
    expect(() =>
      mazeEngine.generate({
        ageRange: '4-6',
        rng,
        options: { width: 'huge' as unknown as number },
      }),
    ).toThrow(/width/i);
  });

  it('throws when width or height is not positive', () => {
    const rng = new SeededRNG(1);
    expect(() =>
      mazeEngine.generate({ ageRange: '4-6', rng, options: { width: 0 } }),
    ).toThrow();
    expect(() =>
      mazeEngine.generate({ ageRange: '4-6', rng, options: { height: -3 } }),
    ).toThrow();
  });

  it('accepts undefined options and falls back to defaults', () => {
    const rng = new SeededRNG(1);
    const puzzle = mazeEngine.generate({ ageRange: '4-6', rng });
    expect(puzzle.metadata.width).toBe(8);
    expect(puzzle.metadata.height).toBe(8);
  });

  it('accepts a valid explicit width and height', () => {
    const rng = new SeededRNG(1);
    const puzzle = mazeEngine.generate({
      ageRange: '6-8',
      rng,
      options: { width: 12, height: 12 },
    });
    expect(puzzle.metadata.width).toBe(12);
    expect(puzzle.metadata.height).toBe(12);
  });
});

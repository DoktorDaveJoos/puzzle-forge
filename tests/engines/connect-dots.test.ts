import { describe, it, expect } from 'vitest';
import {
  connectDotsEngine,
  generateSilhouette,
} from '../../src/engines/connect-dots.js';
import { SeededRNG } from '../../src/utils/random.js';

describe('generateSilhouette', () => {
  it('produces the requested number of points', () => {
    for (const n of [10, 20, 30]) {
      const pts = generateSilhouette(n, new SeededRNG(42));
      expect(pts.length).toBe(n);
    }
  });

  it('is deterministic for the same seed', () => {
    const a = generateSilhouette(15, new SeededRNG(7));
    const b = generateSilhouette(15, new SeededRNG(7));
    expect(a).toEqual(b);
  });

  it('produces different shapes for different seeds', () => {
    const a = generateSilhouette(15, new SeededRNG(1));
    const b = generateSilhouette(15, new SeededRNG(2));
    expect(a).not.toEqual(b);
  });

  it('all points lie within a sensible viewport', () => {
    const pts = generateSilhouette(30, new SeededRNG(3));
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(200);
      expect(p.y).toBeLessThanOrEqual(200);
    }
  });
});

describe('connectDotsEngine', () => {
  it('generates fewer dots for younger ages', () => {
    const young = connectDotsEngine.generate({ ageRange: '4-6', rng: new SeededRNG(1) });
    const old = connectDotsEngine.generate({ ageRange: '8-12', rng: new SeededRNG(1) });
    expect(young.metadata.dotCount as number).toBeLessThan(old.metadata.dotCount as number);
  });

  it('puzzle SVG contains numbered dots from 1 to N', () => {
    const puzzle = connectDotsEngine.generate({ ageRange: '4-6', rng: new SeededRNG(5) });
    const n = puzzle.metadata.dotCount as number;
    expect(puzzle.puzzleSvg).toContain('>1<');
    expect(puzzle.puzzleSvg).toContain(`>${n}<`);
    expect(puzzle.puzzleSvg).toContain('<circle');
  });

  it('solution SVG contains a connected polyline', () => {
    const puzzle = connectDotsEngine.generate({ ageRange: '6-8', rng: new SeededRNG(5) });
    expect(puzzle.solutionSvg).toContain('<polygon');
  });

  it('is deterministic for the same seed', () => {
    const a = connectDotsEngine.generate({ ageRange: '4-6', rng: new SeededRNG(9) });
    const b = connectDotsEngine.generate({ ageRange: '4-6', rng: new SeededRNG(9) });
    expect(a.puzzleSvg).toBe(b.puzzleSvg);
  });

  it('rejects invalid dotCount option', () => {
    expect(() =>
      connectDotsEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        options: { dotCount: -5 },
      }),
    ).toThrow();
  });

  it('honors an explicit dotCount option', () => {
    const puzzle = connectDotsEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      options: { dotCount: 25 },
    });
    expect(puzzle.metadata.dotCount).toBe(25);
  });
});

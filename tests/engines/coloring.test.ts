import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coloringEngine } from '../../src/engines/coloring.js';
import { SeededRNG } from '../../src/utils/random.js';

const TINY_PNG = Buffer.from(
  '89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D4944415478DA63' +
    'F80FFFFF3F0300050001000A2A009FBB0000000049454E44AE426082',
  'hex',
);

describe('coloringEngine', () => {
  let dir: string;
  let imgA: string;
  let imgB: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'pf-coloring-eng-'));
    imgA = join(dir, 'a.png');
    imgB = join(dir, 'b.png');
    writeFileSync(imgA, TINY_PNG);
    writeFileSync(imgB, TINY_PNG);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('references the image via a file:// URL inside the puzzle SVG', () => {
    const puzzle = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      sectionPuzzleIndex: 0,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    expect(puzzle.type).toBe('coloring');
    expect(puzzle.puzzleSvg).toContain(`file://${imgA}`);
    expect(puzzle.puzzleSvg).toContain('<image');
    expect(puzzle.puzzleSvg).toContain('<svg');
  });

  it('cycles images round-robin by puzzleIndex', () => {
    const a = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      sectionPuzzleIndex: 0,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    const b = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      sectionPuzzleIndex: 1,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    const c = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      sectionPuzzleIndex: 2,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    expect(a.metadata.imagePath).toBe(imgA);
    expect(b.metadata.imagePath).toBe(imgB);
    expect(c.metadata.imagePath).toBe(imgA);
  });

  it('emits full-art page style and no solution', () => {
    const puzzle = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      sectionPuzzleIndex: 0,
      themeContext: { language: 'de', coloringImages: [imgA] },
    });
    expect(puzzle.metadata.pageStyle).toBe('full-art');
    expect(puzzle.solutionSvg).toBe('');
  });

  it('throws with a clear message when the theme has no coloring images', () => {
    expect(() =>
      coloringEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        sectionPuzzleIndex: 0,
        themeContext: { language: 'de', coloringImages: [] },
      }),
    ).toThrow(/coloring/i);

    expect(() =>
      coloringEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        sectionPuzzleIndex: 0,
        themeContext: { language: 'de' },
      }),
    ).toThrow(/coloring/i);
  });

  it('is deterministic for the same inputs', () => {
    const a = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(9),
      sectionPuzzleIndex: 0,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    const b = coloringEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(9),
      sectionPuzzleIndex: 0,
      themeContext: { language: 'de', coloringImages: [imgA, imgB] },
    });
    expect(a.puzzleSvg).toBe(b.puzzleSvg);
  });
});

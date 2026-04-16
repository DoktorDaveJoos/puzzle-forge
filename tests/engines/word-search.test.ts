import { describe, it, expect } from 'vitest';
import {
  wordSearchEngine,
  normalizeWordForAge,
  pickWords,
  type Placement,
} from '../../src/engines/word-search.js';
import { SeededRNG } from '../../src/utils/random.js';

const DINOS_DE = [
  'Tyrannosaurus',
  'Stegosaurus',
  'Triceratops',
  'Fossil',
  'Urzeit',
  'Knochen',
  'Klaue',
  'Schwanz',
  'Ei',
  'Jäger',
  'Flügel',
  'Vulkan',
];

const DINOS_EN = [
  'Tyrannosaurus',
  'Stegosaurus',
  'Triceratops',
  'Fossil',
  'Bone',
  'Claw',
  'Tail',
  'Egg',
  'Hunter',
  'Wing',
  'Volcano',
  'Jaw',
];

describe('normalizeWordForAge', () => {
  it('uppercases and strips non-letter characters', () => {
    expect(normalizeWordForAge('T-Rex', 'en', '8-12')).toBe('TREX');
  });

  it('expands German umlauts for ages 4-6 and 6-8', () => {
    expect(normalizeWordForAge('Jäger', 'de', '4-6')).toBe('JAEGER');
    expect(normalizeWordForAge('Schöpfer', 'de', '6-8')).toBe('SCHOEPFER');
    expect(normalizeWordForAge('Größe', 'de', '6-8')).toBe('GROESSE');
  });

  it('keeps native German umlauts at age 8-12', () => {
    expect(normalizeWordForAge('Jäger', 'de', '8-12')).toBe('JÄGER');
    expect(normalizeWordForAge('Größe', 'de', '8-12')).toBe('GRÖSSE');
  });

  it('leaves English words unchanged regardless of age', () => {
    expect(normalizeWordForAge('Tyrannosaurus', 'en', '4-6')).toBe('TYRANNOSAURUS');
  });
});

describe('pickWords', () => {
  it('filters out words longer than the per-age cap', () => {
    const picked = pickWords(DINOS_DE, 'de', '4-6', 5, new SeededRNG(1));
    for (const w of picked) {
      expect(w.length).toBeLessThanOrEqual(5);
    }
  });

  it('picks at most the requested count', () => {
    const picked = pickWords(DINOS_DE, 'de', '8-12', 6, new SeededRNG(1));
    expect(picked.length).toBeLessThanOrEqual(6);
  });

  it('is deterministic for the same seed', () => {
    const a = pickWords(DINOS_EN, 'en', '6-8', 6, new SeededRNG(7));
    const b = pickWords(DINOS_EN, 'en', '6-8', 6, new SeededRNG(7));
    expect(a).toEqual(b);
  });
});

describe('wordSearchEngine', () => {
  it('produces the expected grid size per age', () => {
    const young = wordSearchEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    const mid = wordSearchEngine.generate({
      ageRange: '6-8',
      rng: new SeededRNG(1),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    const old = wordSearchEngine.generate({
      ageRange: '8-12',
      rng: new SeededRNG(1),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    expect(young.metadata.size).toBe(8);
    expect(mid.metadata.size).toBe(10);
    expect(old.metadata.size).toBe(14);
  });

  it('places every chosen word on the grid', () => {
    const puzzle = wordSearchEngine.generate({
      ageRange: '8-12',
      rng: new SeededRNG(42),
      themeContext: { language: 'en', words: DINOS_EN },
    });
    const grid = puzzle.metadata.grid as string[][];
    const placements = puzzle.metadata.placements as Placement[];
    expect(placements.length).toBeGreaterThan(0);
    for (const placement of placements) {
      let read = '';
      for (let i = 0; i < placement.word.length; i++) {
        const y = placement.y + placement.dy * i;
        const x = placement.x + placement.dx * i;
        read += grid[y]![x]!;
      }
      expect(read).toBe(placement.word);
    }
  });

  it('fills empty cells with letters so the grid has no gaps', () => {
    const puzzle = wordSearchEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(3),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    const grid = puzzle.metadata.grid as string[][];
    for (const row of grid) {
      for (const cell of row) {
        expect(typeof cell).toBe('string');
        expect(cell.length).toBeGreaterThan(0);
      }
    }
  });

  it('puzzle SVG contains every used word in the legend', () => {
    const puzzle = wordSearchEngine.generate({
      ageRange: '6-8',
      rng: new SeededRNG(5),
      themeContext: { language: 'en', words: DINOS_EN },
    });
    const placements = puzzle.metadata.placements as Placement[];
    for (const p of placements) {
      expect(puzzle.puzzleSvg).toContain(p.word);
    }
  });

  it('throws when themeContext has no words', () => {
    expect(() =>
      wordSearchEngine.generate({
        ageRange: '4-6',
        rng: new SeededRNG(1),
        themeContext: { language: 'de' },
      }),
    ).toThrow(/words/i);
  });

  it('throws when themeContext is missing entirely', () => {
    expect(() =>
      wordSearchEngine.generate({ ageRange: '4-6', rng: new SeededRNG(1) }),
    ).toThrow();
  });

  it('accepts explicit words in options, overriding themeContext', () => {
    const puzzle = wordSearchEngine.generate({
      ageRange: '4-6',
      rng: new SeededRNG(1),
      themeContext: { language: 'en', words: DINOS_EN },
      options: { words: ['CAT', 'DOG', 'OWL'] },
    });
    const placements = puzzle.metadata.placements as Placement[];
    const used = new Set(placements.map(p => p.word));
    for (const w of used) {
      expect(['CAT', 'DOG', 'OWL']).toContain(w);
    }
  });

  it('is deterministic for the same seed', () => {
    const a = wordSearchEngine.generate({
      ageRange: '6-8',
      rng: new SeededRNG(9),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    const b = wordSearchEngine.generate({
      ageRange: '6-8',
      rng: new SeededRNG(9),
      themeContext: { language: 'de', words: DINOS_DE },
    });
    expect(a.puzzleSvg).toBe(b.puzzleSvg);
  });
});

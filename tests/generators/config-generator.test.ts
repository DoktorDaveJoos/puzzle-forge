import { describe, it, expect } from 'vitest';
import { generateBookConfig } from '../../src/generators/config-generator.js';
import type { StoryBible } from '../../src/schemas/story-bible.js';

const bibleDe: StoryBible = {
  theme: 'dinos',
  age_range: '4-6',
  title: 'Dino-Rätsel',
  subtitle: 'Für Kinder ab 4',
  premise: 'Eine Reise mit Urzeit-Freunden.',
  cast: [{ name: 'Rex', silhouette: 'kleiner T-Rex', color: 'grüngelb' }],
  style: { art_direction: 'einfach', palette: ['grün', 'gelb'], mood: 'freundlich' },
  beats: Array.from({ length: 4 }, (_, i) => ({ index: i + 1, scene: `Szene ${i + 1}` })),
  cover: { scene: 'Rex winkt', backColor: '#ffeedd' },
};

const bibleEn: StoryBible = {
  ...bibleDe,
  title: 'Dino Puzzles',
  subtitle: 'For kids ages 4+',
  premise: 'A journey with prehistoric friends.',
};

describe('generateBookConfig', () => {
  it('defaults to German when no language is provided', () => {
    const config = generateBookConfig({ bible: bibleDe, puzzleCount: 10, seed: 1 });
    expect(config.meta.language).toBe('de');
    const instructions = config.content.find(c => c.type === 'instructions');
    expect(instructions?.type).toBe('instructions');
    if (instructions?.type === 'instructions') {
      expect(instructions.text).toMatch(/Finde den Weg/);
    }
    const puzzleSection = config.content.find(c => c.type === 'puzzle-section');
    if (puzzleSection?.type === 'puzzle-section') {
      expect(puzzleSection.heading).toBe('Labyrinth');
    }
    const solutions = config.content.find(c => c.type === 'solutions');
    if (solutions?.type === 'solutions') {
      expect(solutions.heading).toBe('Lösungen');
    }
  });

  it('emits English strings when language is en', () => {
    const config = generateBookConfig({ bible: bibleEn, puzzleCount: 10, seed: 1, language: 'en' });
    expect(config.meta.language).toBe('en');
    const instructions = config.content.find(c => c.type === 'instructions');
    if (instructions?.type === 'instructions') {
      expect(instructions.text).toMatch(/Find the path/i);
    }
    const puzzleSection = config.content.find(c => c.type === 'puzzle-section');
    if (puzzleSection?.type === 'puzzle-section') {
      expect(puzzleSection.heading).toBe('Maze');
    }
    const solutions = config.content.find(c => c.type === 'solutions');
    if (solutions?.type === 'solutions') {
      expect(solutions.heading).toBe('Solutions');
    }
  });

  it('omits a coloring section when coloringCount is zero or unset', () => {
    const config = generateBookConfig({ bible: bibleDe, puzzleCount: 10, seed: 1 });
    const coloring = config.content.find(
      c => c.type === 'puzzle-section' && c.engine === 'coloring',
    );
    expect(coloring).toBeUndefined();
  });

  it('inserts a coloring section before solutions when coloringCount > 0', () => {
    const config = generateBookConfig({
      bible: bibleDe,
      puzzleCount: 5,
      seed: 1,
      coloringCount: 3,
      language: 'de',
    });
    const indices = config.content.map(c => c.type + ('engine' in c ? `:${c.engine}` : ''));
    const coloringIdx = indices.findIndex(s => s === 'puzzle-section:coloring');
    const solutionsIdx = indices.findIndex(s => s === 'solutions');
    expect(coloringIdx).toBeGreaterThan(-1);
    expect(solutionsIdx).toBeGreaterThan(coloringIdx);
    const coloring = config.content[coloringIdx];
    if (coloring?.type === 'puzzle-section') {
      expect(coloring.count).toBe(3);
      expect(coloring.heading).toBe('Ausmalen');
    }
  });

  it('uses an English coloring heading when language is en', () => {
    const config = generateBookConfig({
      bible: bibleEn,
      puzzleCount: 5,
      seed: 1,
      coloringCount: 2,
      language: 'en',
    });
    const coloring = config.content.find(
      c => c.type === 'puzzle-section' && c.engine === 'coloring',
    );
    if (coloring?.type === 'puzzle-section') {
      expect(coloring.heading).toBe('Coloring');
    }
  });
});

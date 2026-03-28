import { describe, it, expect } from 'vitest';
import { composePuzzlePage, composeTitlePage, composeInstructionsPage, composeNotesPage } from '../../src/composer/svg-composer.js';

describe('SVG Composer', () => {
  const baseParams = {
    trimSize: '8.5x11' as const,
    hasBleed: true,
    totalPageCount: 100,
    language: 'de',
  };

  it('composePuzzlePage wraps puzzle SVG with heading and page number', () => {
    const html = composePuzzlePage({
      ...baseParams,
      pageNumber: 3,
      puzzleSvg: '<svg><rect/></svg>',
      heading: 'Labyrinthe',
      puzzleIndex: 1,
    });
    expect(html).toContain('Labyrinthe');
    expect(html).toContain('<svg><rect/></svg>');
    expect(html).toContain('3');
  });

  it('composeTitlePage includes title and subtitle', () => {
    const html = composeTitlePage({
      ...baseParams,
      pageNumber: 1,
      title: 'Mein Rätselbuch',
      subtitle: 'Für Kinder',
      author: 'David',
    });
    expect(html).toContain('Mein Rätselbuch');
    expect(html).toContain('Für Kinder');
    expect(html).toContain('David');
  });

  it('composeInstructionsPage includes text', () => {
    const html = composeInstructionsPage({
      ...baseParams,
      pageNumber: 2,
      text: 'Finde den Weg!',
    });
    expect(html).toContain('Finde den Weg!');
  });

  it('composeNotesPage includes notes heading', () => {
    const html = composeNotesPage({
      ...baseParams,
      pageNumber: 100,
    });
    expect(html).toContain('Notizen');
  });
});

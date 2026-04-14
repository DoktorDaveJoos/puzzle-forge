import { describe, it, expect } from 'vitest';
import { composePuzzlePage, composeTitlePage, composeInstructionsPage, composeNotesPage, type BackgroundInfo } from '../../src/composer/svg-composer.js';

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

  describe('background compositing', () => {
    const bgBaseParams = {
      trimSize: '8.5x11' as const,
      hasBleed: true,
      totalPageCount: 100,
      language: 'de',
    };

    const background: BackgroundInfo = {
      imagePath: '/absolute/path/to/backgrounds/01.png',
      cutout: { x: 20, y: 15, width: 60, height: 60 },
    };

    it('composePuzzlePage includes background image layer', () => {
      const html = composePuzzlePage({
        ...bgBaseParams,
        pageNumber: 3,
        puzzleSvg: '<svg></svg>',
        heading: 'Labyrinth',
        puzzleIndex: 0,
        background,
      });
      expect(html).toContain('background-image');
      expect(html).toContain('01.png');
    });

    it('composePuzzlePage includes white cutout', () => {
      const html = composePuzzlePage({
        ...bgBaseParams,
        pageNumber: 3,
        puzzleSvg: '<svg></svg>',
        heading: 'Labyrinth',
        puzzleIndex: 0,
        background,
      });
      expect(html).toContain('left:20%');
      expect(html).toContain('top:15%');
      expect(html).toContain('width:60%');
      expect(html).toContain('height:60%');
    });

    it('composePuzzlePage without background has no background-image', () => {
      const html = composePuzzlePage({
        ...bgBaseParams,
        pageNumber: 3,
        puzzleSvg: '<svg></svg>',
        heading: 'Labyrinth',
        puzzleIndex: 0,
      });
      expect(html).not.toContain('background-image');
    });

    it('composeTitlePage includes background when provided', () => {
      const html = composeTitlePage({
        ...bgBaseParams,
        pageNumber: 1,
        title: 'Test Book',
        subtitle: 'Subtitle',
        author: 'Author',
        background,
      });
      expect(html).toContain('background-image');
      expect(html).toContain('01.png');
    });

    it('composeInstructionsPage includes background when provided', () => {
      const html = composeInstructionsPage({
        ...bgBaseParams,
        pageNumber: 2,
        text: 'Find the way!',
        background,
      });
      expect(html).toContain('background-image');
      expect(html).toContain('01.png');
    });
  });
});

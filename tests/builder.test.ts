import { describe, it, expect } from 'vitest';
import { assemblePages } from '../src/builder.js';
import type { BookConfig } from '../src/schemas/book-config.js';

// Import maze engine to register it
import '../src/engines/maze.js';

describe('Builder - assemblePages', () => {
  const config: BookConfig = {
    meta: {
      title: 'Test Mazes',
      subtitle: 'Subtitle',
      author: 'Tester',
      language: 'de',
      isbn: '',
      age_range: '4-6',
    },
    format: {
      trim_size: '8.5x11',
      bleed: true,
      paper_color: 'white',
      ink_type: 'bw',
    },
    theme: 'minimal',
    seed: 42,
    content: [
      { type: 'title-page' },
      { type: 'instructions', text: 'Find the path!' },
      { type: 'puzzle-section', engine: 'maze', count: 3, heading: 'Mazes' },
      { type: 'solutions', layout: 'grid', heading: 'Solutions' },
    ],
  };

  it('assembles the correct number of pages', () => {
    const pages = assemblePages(config);
    // title(1) + instructions(1) + puzzles(3) + solutions(ceil(3/4)=1) = 6
    // 6 is even, no padding needed
    expect(pages.length).toBe(6);
  });

  it('adds a notes page if total page count is odd', () => {
    const oddConfig = structuredClone(config);
    const section = oddConfig.content.find(c => c.type === 'puzzle-section');
    if (section && section.type === 'puzzle-section') {
      section.count = 2;
    }
    const pages = assemblePages(oddConfig);
    // title(1) + instructions(1) + puzzles(2) + solutions(ceil(2/4)=1) = 5 (odd)
    // Add notes page → 6 (even)
    expect(pages.length).toBe(6);
  });

  it('each page is a non-empty HTML string', () => {
    const pages = assemblePages(config);
    for (const page of pages) {
      expect(page.length).toBeGreaterThan(0);
      expect(page).toContain('class="page"');
    }
  });
});

import { describe, it, expect, vi } from 'vitest';
import { assemblePages } from '../src/builder.js';
import type { BookConfig } from '../src/schemas/book-config.js';

// Import maze engine to register it
import '../src/engines/maze.js';

// Mock the theme loader — delegates to real impl for 'minimal', returns mock for 'test-themed'
vi.mock('../src/themes/loader.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/themes/loader.js')>();
  return {
    ...original,
    loadThemeManifest: vi.fn().mockImplementation(async (slug: string) => {
      if (slug === 'test-themed') {
        return {
          name: 'Test Themed',
          slug: 'test-themed',
          assets: {},
          backgrounds: {
            cutout: { x: 20, y: 15, width: 60, height: 60 },
            files: ['/mock/bg1.png', '/mock/bg2.png'],
          },
        };
      }
      // Fall through to real implementation for 'minimal'
      return original.loadThemeManifest(slug);
    }),
  };
});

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

describe('Builder - assemblePages', () => {
  it('assembles the correct number of pages', async () => {
    const pages = await assemblePages(config);
    // title(1) + instructions(1) + puzzles(3) + solutions(ceil(3/4)=1) = 6
    // 6 is even, no padding needed
    expect(pages.length).toBe(6);
  });

  it('adds a notes page if total page count is odd', async () => {
    const oddConfig = structuredClone(config);
    const section = oddConfig.content.find(c => c.type === 'puzzle-section');
    if (section && section.type === 'puzzle-section') {
      section.count = 2;
    }
    const pages = await assemblePages(oddConfig);
    // title(1) + instructions(1) + puzzles(2) + solutions(ceil(2/4)=1) = 5 (odd)
    // Add notes page → 6 (even)
    expect(pages.length).toBe(6);
  });

  it('each page is a non-empty HTML string', async () => {
    const pages = await assemblePages(config);
    for (const page of pages) {
      expect(page.length).toBeGreaterThan(0);
      expect(page).toContain('class="page"');
    }
  });
});

describe('themed page assembly', () => {
  it('assigns background images round-robin to themed pages', async () => {
    const themedConfig: BookConfig = {
      ...config,
      theme: 'test-themed',
    };

    const pages = await assemblePages(themedConfig);

    // title(1) + instructions(1) + puzzles(3) = 5 themed pages
    // Round-robin: bg1, bg2, bg1, bg2, bg1
    const themedPages = pages.filter(p => p.includes('background-image'));
    expect(themedPages).toHaveLength(5);
    expect(themedPages[0]).toContain('bg1.png'); // title
    expect(themedPages[1]).toContain('bg2.png'); // instructions
    expect(themedPages[2]).toContain('bg1.png'); // puzzle 1
    expect(themedPages[3]).toContain('bg2.png'); // puzzle 2
    expect(themedPages[4]).toContain('bg1.png'); // puzzle 3
  });

  it('solution and notes pages have no background', async () => {
    const themedConfig: BookConfig = {
      ...config,
      theme: 'test-themed',
    };

    const pages = await assemblePages(themedConfig);
    const unthemedPages = pages.filter(p => !p.includes('background-image'));

    // title(1) + instructions(1) + puzzles(3) = 5 themed, solutions(1) = 1 unthemed
    expect(unthemedPages).toHaveLength(1);
  });

  it('minimal theme produces no background-image', async () => {
    const pages = await assemblePages(config); // uses theme: 'minimal'

    for (const page of pages) {
      expect(page).not.toContain('background-image');
    }
  });
});

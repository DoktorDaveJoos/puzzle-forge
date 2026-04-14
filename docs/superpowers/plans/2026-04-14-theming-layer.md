# Theming Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add PNG background compositing to puzzle pages, title pages, and instructions pages so themed books display full-page line-art illustrations with a white cutout for the puzzle.

**Architecture:** Theme directories gain an optional `backgrounds/` folder with PNGs and a `backgrounds` section in `manifest.yaml`. A new theme loader reads and validates the manifest. The composer wraps page content with background image + white cutout layers. The builder does round-robin image assignment for pages that receive backgrounds.

**Tech Stack:** TypeScript, Zod (schema validation), Puppeteer (PDF rendering via file:// image URIs), Vitest (testing)

---

## File Structure

**New files:**
| File | Responsibility |
|------|---------------|
| `src/schemas/theme-manifest.ts` | Zod schema for `manifest.yaml` including optional `backgrounds` section |
| `src/themes/loader.ts` | Reads theme manifest from disk, validates, resolves PNG paths to absolute |
| `tests/schemas/theme-manifest.test.ts` | Schema validation tests |
| `tests/themes/loader.test.ts` | Theme loading tests |
| `tests/fixtures/themes/test-dinos/manifest.yaml` | Test fixture: themed manifest |
| `tests/fixtures/themes/test-dinos/backgrounds/01.png` | Test fixture: 1x1 white PNG |

**Modified files:**
| File | Change |
|------|--------|
| `src/composer/svg-composer.ts` | Add `BackgroundInfo` type, add `background?` to `BasePageParams`, wrap page content with background layers when present |
| `src/builder.ts` | Load theme manifest, compute round-robin background assignment, pass `BackgroundInfo` to composer |
| `tests/composer/svg-composer.test.ts` | Add tests for pages with backgrounds |
| `tests/builder.test.ts` | Add test for themed page assembly |

---

### Task 1: Theme Manifest Schema

**Files:**
- Create: `src/schemas/theme-manifest.ts`
- Create: `tests/schemas/theme-manifest.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/schemas/theme-manifest.test.ts
import { describe, it, expect } from 'vitest';
import { ThemeManifestSchema } from '../../src/schemas/theme-manifest';

describe('ThemeManifestSchema', () => {
  it('validates minimal theme (no backgrounds)', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Minimal',
      slug: 'minimal',
      assets: {},
    });
    expect(result.success).toBe(true);
    expect(result.data?.backgrounds).toBeUndefined();
  });

  it('validates theme with backgrounds', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Dinosaurs',
      slug: 'dinosaurs',
      assets: {},
      backgrounds: {
        cutout: { x: 20, y: 15, width: 60, height: 60 },
        files: ['backgrounds/01.png', 'backgrounds/02.png'],
      },
    });
    expect(result.success).toBe(true);
    expect(result.data?.backgrounds?.files).toHaveLength(2);
  });

  it('rejects backgrounds with missing cutout', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        files: ['backgrounds/01.png'],
      },
    });
    expect(result.success).toBe(false);
  });

  it('rejects backgrounds with empty files list', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        cutout: { x: 20, y: 15, width: 60, height: 60 },
        files: [],
      },
    });
    expect(result.success).toBe(false);
  });

  it('rejects cutout values outside 0-100 range', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        cutout: { x: -5, y: 15, width: 60, height: 60 },
        files: ['backgrounds/01.png'],
      },
    });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/schemas/theme-manifest.test.ts`
Expected: FAIL — module `../../src/schemas/theme-manifest` not found

- [ ] **Step 3: Implement the schema**

```typescript
// src/schemas/theme-manifest.ts
import { z } from 'zod';

const CutoutSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(0).max(100),
  height: z.number().min(0).max(100),
});

const BackgroundsSchema = z.object({
  cutout: CutoutSchema,
  files: z.array(z.string()).min(1),
});

export const ThemeManifestSchema = z.object({
  name: z.string(),
  slug: z.string(),
  assets: z.record(z.unknown()).default({}),
  backgrounds: BackgroundsSchema.optional(),
});

export type ThemeManifest = z.infer<typeof ThemeManifestSchema>;
export type Cutout = z.infer<typeof CutoutSchema>;
export type Backgrounds = z.infer<typeof BackgroundsSchema>;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/schemas/theme-manifest.test.ts`
Expected: All 5 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add src/schemas/theme-manifest.ts tests/schemas/theme-manifest.test.ts && git commit -m "feat: add theme manifest Zod schema with optional backgrounds"
```

---

### Task 2: Theme Loader

**Files:**
- Create: `src/themes/loader.ts`
- Create: `tests/themes/loader.test.ts`
- Create: `tests/fixtures/themes/test-dinos/manifest.yaml`
- Create: `tests/fixtures/themes/test-dinos/backgrounds/01.png`

- [ ] **Step 1: Create test fixtures**

Create `tests/fixtures/themes/test-dinos/manifest.yaml`:
```yaml
name: Test Dinos
slug: test-dinos
assets: {}
backgrounds:
  cutout:
    x: 20
    y: 15
    width: 60
    height: 60
  files:
    - backgrounds/01.png
```

Create `tests/fixtures/themes/test-dinos/backgrounds/01.png`: a minimal 1x1 white PNG (generate programmatically in test setup or commit a tiny file).

- [ ] **Step 2: Write the failing tests**

```typescript
// tests/themes/loader.test.ts
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { loadThemeManifest } from '../../src/themes/loader';

const FIXTURES_DIR = path.join(__dirname, '..', 'fixtures', 'themes');
const THEMES_DIR = path.join(__dirname, '..', '..', 'themes');

describe('loadThemeManifest', () => {
  it('loads minimal theme with no backgrounds', async () => {
    const manifest = await loadThemeManifest('minimal', THEMES_DIR);
    expect(manifest.slug).toBe('minimal');
    expect(manifest.backgrounds).toBeUndefined();
  });

  it('loads themed manifest with resolved absolute paths', async () => {
    const manifest = await loadThemeManifest('test-dinos', FIXTURES_DIR);
    expect(manifest.slug).toBe('test-dinos');
    expect(manifest.backgrounds).toBeDefined();
    expect(manifest.backgrounds!.files).toHaveLength(1);
    expect(path.isAbsolute(manifest.backgrounds!.files[0])).toBe(true);
    expect(manifest.backgrounds!.files[0]).toContain('backgrounds/01.png');
  });

  it('throws on missing theme directory', async () => {
    await expect(
      loadThemeManifest('nonexistent', THEMES_DIR)
    ).rejects.toThrow();
  });

  it('throws on missing background file', async () => {
    // Create a temp manifest referencing a file that doesn't exist
    // We test this by pointing to a fixture with a bad file reference
    await expect(
      loadThemeManifest('test-dinos-bad', FIXTURES_DIR)
    ).rejects.toThrow();
  });
});
```

Also create `tests/fixtures/themes/test-dinos-bad/manifest.yaml`:
```yaml
name: Bad Dinos
slug: test-dinos-bad
assets: {}
backgrounds:
  cutout:
    x: 20
    y: 15
    width: 60
    height: 60
  files:
    - backgrounds/missing.png
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/themes/loader.test.ts`
Expected: FAIL — module `../../src/themes/loader` not found

- [ ] **Step 4: Implement the loader**

```typescript
// src/themes/loader.ts
import fs from 'node:fs/promises';
import path from 'node:path';
import yaml from 'yaml';
import { ThemeManifestSchema, type ThemeManifest } from '../schemas/theme-manifest';

const DEFAULT_THEMES_DIR = path.join(process.cwd(), 'themes');

export async function loadThemeManifest(
  themeSlug: string,
  themesDir: string = DEFAULT_THEMES_DIR,
): Promise<ThemeManifest> {
  const themeDir = path.join(themesDir, themeSlug);
  const manifestPath = path.join(themeDir, 'manifest.yaml');

  const raw = await fs.readFile(manifestPath, 'utf-8');
  const parsed = yaml.parse(raw);
  const manifest = ThemeManifestSchema.parse(parsed);

  if (manifest.backgrounds) {
    const resolvedFiles: string[] = [];
    for (const file of manifest.backgrounds.files) {
      const absPath = path.join(themeDir, file);
      try {
        await fs.access(absPath);
      } catch {
        throw new Error(`❌ Background file not found: ${absPath}`);
      }
      resolvedFiles.push(absPath);
    }
    manifest.backgrounds.files = resolvedFiles;
  }

  return manifest;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/themes/loader.test.ts`
Expected: All 4 tests PASS

- [ ] **Step 6: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add src/themes/loader.ts tests/themes/loader.test.ts tests/fixtures/themes/ && git commit -m "feat: add theme manifest loader with path resolution and validation"
```

---

### Task 3: Composer Background Support

**Files:**
- Modify: `src/composer/svg-composer.ts`
- Modify: `tests/composer/svg-composer.test.ts`

- [ ] **Step 1: Write the failing tests**

Add these tests to `tests/composer/svg-composer.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import {
  composePuzzlePage,
  composeTitlePage,
  composeInstructionsPage,
  composeNotesPage,
  composeSolutionGridPage,
} from '../../src/composer/svg-composer';

// ... existing tests stay unchanged ...

describe('background compositing', () => {
  const baseParams = {
    trimSize: '8.5x11' as const,
    hasBleed: true,
    totalPageCount: 100,
    language: 'de',
  };

  const background = {
    imagePath: '/absolute/path/to/backgrounds/01.png',
    cutout: { x: 20, y: 15, width: 60, height: 60 },
  };

  it('composePuzzlePage includes background image layer', () => {
    const html = composePuzzlePage({
      ...baseParams,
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
      ...baseParams,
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
      ...baseParams,
      pageNumber: 3,
      puzzleSvg: '<svg></svg>',
      heading: 'Labyrinth',
      puzzleIndex: 0,
    });
    expect(html).not.toContain('background-image');
  });

  it('composeTitlePage includes background when provided', () => {
    const html = composeTitlePage({
      ...baseParams,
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
      ...baseParams,
      pageNumber: 2,
      text: 'Find the way!',
      background,
    });
    expect(html).toContain('background-image');
    expect(html).toContain('01.png');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/composer/svg-composer.test.ts`
Expected: FAIL — new tests fail because `background` param is not recognized / no background HTML generated

- [ ] **Step 3: Add BackgroundInfo type and helper to svg-composer.ts**

Add to `src/composer/svg-composer.ts`:

```typescript
export interface BackgroundInfo {
  imagePath: string;
  cutout: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}
```

Add `background?: BackgroundInfo` to `BasePageParams`:

```typescript
interface BasePageParams {
  trimSize: TrimSize;
  hasBleed: boolean;
  totalPageCount: number;
  language: string;
  pageNumber: number;
  background?: BackgroundInfo;
}
```

Add a helper function that wraps content with background layers:

```typescript
function wrapWithBackground(
  pageHtml: string,
  background: BackgroundInfo,
): string {
  const { imagePath, cutout } = background;
  const bgLayer = `<div style="position:absolute;top:0;left:0;width:100%;height:100%;background-image:url('file://${imagePath}');background-size:100% 100%;background-repeat:no-repeat;"></div>`;
  const cutoutLayer = `<div style="position:absolute;top:${cutout.y}%;left:${cutout.x}%;width:${cutout.width}%;height:${cutout.height}%;background:white;"></div>`;

  // Insert layers after the opening page div tag
  // The page div is: <div class="page" style="...">
  // We add position:relative to the page div and insert layers before existing content
  return pageHtml
    .replace(
      /(<div class="page" style=")/,
      '$1position:relative;',
    )
    .replace(
      /(<div class="page" style="[^"]*">)/,
      `$1${bgLayer}${cutoutLayer}`,
    );
}
```

- [ ] **Step 4: Update compose functions to use background**

In each of `composePuzzlePage`, `composeTitlePage`, and `composeInstructionsPage`, add at the end before returning:

```typescript
// At the end of composePuzzlePage, composeTitlePage, composeInstructionsPage:
if (params.background) {
  return wrapWithBackground(html, params.background);
}
return html;
```

When background is present, also change the content div to use cutout-based positioning instead of margin-based positioning. Replace the content area style with cutout-relative positioning:

```typescript
function contentInCutoutStyle(cutout: BackgroundInfo['cutout']): string {
  return `position:absolute;top:${cutout.y}%;left:${cutout.x}%;width:${cutout.width}%;height:${cutout.height}%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0.3in;`;
}
```

Use this instead of `contentAreaStyle()` when background is present.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/composer/svg-composer.test.ts`
Expected: All tests PASS (both old and new)

- [ ] **Step 6: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add src/composer/svg-composer.ts tests/composer/svg-composer.test.ts && git commit -m "feat: add background compositing support to page composer"
```

---

### Task 4: Builder Integration — Theme Loading and Round-Robin

**Files:**
- Modify: `src/builder.ts`
- Modify: `tests/builder.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/builder.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import path from 'node:path';

// ... existing imports and tests ...

describe('themed page assembly', () => {
  it('assigns background images round-robin to themed pages', async () => {
    // Mock loadThemeManifest to return a themed manifest
    const { loadThemeManifest } = await import('../src/themes/loader');
    vi.mock('../src/themes/loader', () => ({
      loadThemeManifest: vi.fn().mockResolvedValue({
        name: 'Test',
        slug: 'test',
        assets: {},
        backgrounds: {
          cutout: { x: 20, y: 15, width: 60, height: 60 },
          files: ['/abs/path/bg1.png', '/abs/path/bg2.png'],
        },
      }),
    }));

    // Use a config with theme set to something other than minimal
    const config = {
      meta: {
        title: 'Test',
        author: 'Author',
        language: 'de',
        age_range: '4-6' as const,
      },
      format: {
        trim_size: '8.5x11' as const,
        bleed: true,
        paper_color: 'white' as const,
        ink_type: 'bw' as const,
      },
      theme: 'test',
      content: [
        { type: 'title-page' as const },
        { type: 'instructions' as const, text: 'Go!' },
        { type: 'puzzle-section' as const, engine: 'maze', count: 3, options: {} },
        { type: 'solutions' as const, layout: 'grid' as const },
      ],
    };

    const { assemblePages } = await import('../src/builder');
    const pages = await assemblePages(config);

    // title(1) + instructions(1) + puzzles(3) = 5 themed pages
    // backgrounds: bg1, bg2, bg1, bg2, bg1 (round-robin)
    // solution pages should NOT have background-image
    const themedPages = pages.filter((p: string) => p.includes('background-image'));
    const unthemedPages = pages.filter((p: string) => !p.includes('background-image'));

    expect(themedPages).toHaveLength(5);
    expect(themedPages[0]).toContain('bg1.png'); // title
    expect(themedPages[1]).toContain('bg2.png'); // instructions
    expect(themedPages[2]).toContain('bg1.png'); // puzzle 1
    expect(themedPages[3]).toContain('bg2.png'); // puzzle 2
    expect(themedPages[4]).toContain('bg1.png'); // puzzle 3

    // Solution + notes pages have no background
    for (const page of unthemedPages) {
      expect(page).not.toContain('background-image');
    }

    vi.restoreAllMocks();
  });

  it('minimal theme produces no background-image in any page', async () => {
    vi.mock('../src/themes/loader', () => ({
      loadThemeManifest: vi.fn().mockResolvedValue({
        name: 'Minimal',
        slug: 'minimal',
        assets: {},
      }),
    }));

    const config = {
      meta: {
        title: 'Test',
        author: 'Author',
        language: 'de',
        age_range: '4-6' as const,
      },
      format: {
        trim_size: '8.5x11' as const,
        bleed: true,
        paper_color: 'white' as const,
        ink_type: 'bw' as const,
      },
      theme: 'minimal',
      content: [
        { type: 'title-page' as const },
        { type: 'puzzle-section' as const, engine: 'maze', count: 2, options: {} },
        { type: 'solutions' as const, layout: 'grid' as const },
      ],
    };

    const { assemblePages } = await import('../src/builder');
    const pages = await assemblePages(config);

    for (const page of pages) {
      expect(page).not.toContain('background-image');
    }

    vi.restoreAllMocks();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/builder.test.ts`
Expected: FAIL — `assemblePages` doesn't load themes or pass backgrounds

- [ ] **Step 3: Update builder.ts**

Import the theme loader at the top of `src/builder.ts`:

```typescript
import { loadThemeManifest } from './themes/loader';
import type { BackgroundInfo } from './composer/svg-composer';
```

Modify `assemblePages` to:
1. Accept the theme slug and load the manifest
2. Track a `bgPageIndex` counter for round-robin
3. Build a `BackgroundInfo | undefined` for each page that receives a background
4. Pass it to `composePuzzlePage`, `composeTitlePage`, `composeInstructionsPage`

```typescript
export async function assemblePages(config: BookConfig): Promise<string[]> {
  const manifest = await loadThemeManifest(config.theme);
  const bgFiles = manifest.backgrounds?.files;
  const cutout = manifest.backgrounds?.cutout;
  let bgPageIndex = 0;

  function nextBackground(): BackgroundInfo | undefined {
    if (!bgFiles || !cutout) return undefined;
    const bg: BackgroundInfo = {
      imagePath: bgFiles[bgPageIndex % bgFiles.length],
      cutout,
    };
    bgPageIndex++;
    return bg;
  }

  // ... existing page assembly logic, but pass nextBackground() to:
  // - composeTitlePage: params.background = nextBackground()
  // - composeInstructionsPage: params.background = nextBackground()
  // - composePuzzlePage: params.background = nextBackground()
  // Do NOT pass background to:
  // - composeSolutionGridPage
  // - composeNotesPage
}
```

Note: If `assemblePages` is currently synchronous, it must become `async` since `loadThemeManifest` is async. Update the call site in `buildBook` accordingly (it likely already `await`s it or the change is trivial).

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run tests/builder.test.ts`
Expected: All tests PASS (both old and new)

- [ ] **Step 5: Run full test suite**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run`
Expected: All tests PASS

- [ ] **Step 6: Commit**

```bash
cd /Users/david/Workspace/puzzle-forge && git add src/builder.ts tests/builder.test.ts && git commit -m "feat: wire theme loading and round-robin background assignment into builder"
```

---

### Task 5: End-to-End Verification

**Files:**
- No new files — manual verification using existing CLI

- [ ] **Step 1: Verify minimal theme still works unchanged**

Run: `cd /Users/david/Workspace/puzzle-forge && npx tsx src/cli.ts build books/mazes-kids-4-6.yaml`
Expected: PDF generates successfully. Open and verify — no background images, same output as before.

- [ ] **Step 2: Create a test themed book config**

Create `books/mazes-kids-4-6-dinos.yaml` (temporary, for manual testing):
```yaml
meta:
  title: "50 Labyrinthe für kleine Entdecker"
  subtitle: "Rätselspaß für Kinder ab 4 Jahren"
  author: "David"
  language: de
  isbn: ""
  age_range: "4-6"

format:
  trim_size: "8.5x11"
  bleed: true
  paper_color: white
  ink_type: bw

theme: test-dinos
seed: 42

content:
  - type: title-page
  - type: instructions
    text: |
      Finde den Weg vom Start (●) zum Ziel (★)!
      Viel Spaß beim Rätseln!
  - type: puzzle-section
    engine: maze
    count: 5
    heading: "Labyrinth"
  - type: solutions
    layout: grid
    heading: "Lösungen"
```

Note: This requires a `themes/test-dinos/` directory with actual PNG backgrounds to produce a visible result. For a quick smoke test, copy `tests/fixtures/themes/test-dinos/` to `themes/test-dinos/`.

- [ ] **Step 3: Build with themed config**

Run: `cd /Users/david/Workspace/puzzle-forge && cp -r tests/fixtures/themes/test-dinos themes/test-dinos && npx tsx src/cli.ts build books/mazes-kids-4-6-dinos.yaml`
Expected: PDF generates successfully. Open and verify:
- Title page, instructions page, and puzzle pages have background image layer
- Solution pages have no background
- Maze is visible inside the white cutout area

- [ ] **Step 4: Clean up test artifacts**

```bash
cd /Users/david/Workspace/puzzle-forge && rm -rf themes/test-dinos books/mazes-kids-4-6-dinos.yaml
```

- [ ] **Step 5: Final commit — all tests green**

Run: `cd /Users/david/Workspace/puzzle-forge && npx vitest run`
Expected: All tests PASS

```bash
cd /Users/david/Workspace/puzzle-forge && git add -A && git commit -m "feat: theming layer complete — PNG background compositing"
```

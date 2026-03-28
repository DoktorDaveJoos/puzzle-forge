# Puzzle Forge v1 (Maze-Only) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a TypeScript CLI that generates a print-ready KDP-compliant PDF of 50 mazes from a YAML config file.

**Architecture:** YAML book config → Zod validation → Maze engine generates puzzles (seeded) → Minimal composer wraps each puzzle in page frame → Puppeteer renders all pages as a single PDF with KDP-compliant trim/bleed/margins.

**Tech Stack:** TypeScript (strict), Node.js 20+, Commander.js, Zod, Puppeteer, seedrandom, yaml, tsup, vitest

---

## File Structure

```
puzzle-forge/
├── src/
│   ├── cli.ts                       # CLI entry point (Commander.js)
│   ├── builder.ts                   # Orchestrator: YAML → engines → composer → PDF
│   ├── i18n/
│   │   └── strings.ts              # Flat i18n string map (de only for now)
│   ├── pdf/
│   │   ├── renderer.ts             # Puppeteer PDF renderer
│   │   ├── page-template.ts        # HTML/CSS page builder with @font-face, @page
│   │   └── kdp-specs.ts            # KDP trim sizes, margins, bleed constants
│   ├── engines/
│   │   ├── engine.interface.ts     # PuzzleEngine interface + types
│   │   ├── maze.ts                 # Maze generator + validator + SVG renderer
│   │   └── registry.ts            # Engine name → instance registry
│   ├── composer/
│   │   ├── svg-composer.ts         # Builds full page: puzzle + heading + page number
│   │   └── layout.ts              # Content area calculation from KDP specs
│   ├── solutions/
│   │   └── solution-page.ts       # Mini-solution grid pages (2x2 for mazes)
│   ├── utils/
│   │   ├── random.ts              # Seeded PRNG wrapper around seedrandom
│   │   └── svg-helpers.ts         # SVG primitives: line, rect, circle, text, star, group
│   └── schemas/
│       └── book-config.ts         # Zod schema for YAML book configs
├── themes/
│   └── minimal/
│       └── manifest.yaml          # Empty/minimal theme manifest
├── books/
│   └── mazes-kids-4-6.yaml        # First book: 50 mazes for ages 4-6
├── output/                         # Generated PDFs (gitignored)
├── tests/
│   ├── utils/
│   │   ├── random.test.ts
│   │   └── svg-helpers.test.ts
│   ├── engines/
│   │   └── maze.test.ts
│   ├── pdf/
│   │   └── kdp-specs.test.ts
│   ├── schemas/
│   │   └── book-config.test.ts
│   ├── composer/
│   │   └── layout.test.ts
│   ├── solutions/
│   │   └── solution-page.test.ts
│   └── builder.test.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .gitignore
├── AGENTS.md
└── PRD.md
```

## Parallelism Notes

After Task 1 (scaffolding), the following tasks are independent and can run in parallel:
- **Parallel group A:** Task 2 (PRNG), Task 3 (SVG helpers), Task 4 (KDP + Layout), Task 5 (i18n), Task 6 (Schema), Task 7 (Engine interface)
- **Sequential after A:** Task 8 (Maze engine — needs 2, 7), Task 9 (Maze SVG — needs 3, 8)
- **Parallel group B:** Task 10 (Composer — needs 3, 4, 5), Task 11 (Solutions — needs 3, 4)
- **Sequential after B:** Task 12 (Renderer — needs 10, 11), Task 13 (Builder — needs 6, 8, 9, 10, 11, 12), Task 14 (CLI — needs 13)

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `AGENTS.md`
- Create: `PRD.md`
- Create: `themes/minimal/manifest.yaml`

- [ ] **Step 1: Initialize project**

```bash
cd /Users/david/Workspace/puzzle-forge
pnpm init
```

- [ ] **Step 2: Install dependencies**

```bash
pnpm add commander yaml zod puppeteer seedrandom
pnpm add -D typescript tsup @types/node vitest @fontsource/fredoka-one @fontsource/nunito @fontsource/jetbrains-mono
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "sourceMap": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "noUncheckedIndexedAccess": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 4: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 5: Add scripts to package.json**

Add these fields to `package.json`:

```json
{
  "type": "module",
  "bin": {
    "puzzle-forge": "./dist/cli.js"
  },
  "scripts": {
    "build": "tsup src/cli.ts --format esm --dts --clean",
    "dev": "tsx src/cli.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 6: Create .gitignore**

```
node_modules/
dist/
output/
*.pdf
.DS_Store
```

- [ ] **Step 7: Create themes/minimal/manifest.yaml**

```yaml
name: "Minimal"
slug: minimal
assets: {}
```

- [ ] **Step 8: Copy AGENTS.md and PRD.md into the project root**

Copy from `/tmp/grill-files/PRD.md` and `/tmp/grill-files/AGENTS.md` to the project root.

- [ ] **Step 9: Create output/ and books/ directories**

```bash
mkdir -p output books
```

- [ ] **Step 10: Initialize git and commit**

```bash
git init
git add .
git commit -m "chore: initial project scaffolding"
```

- [ ] **Step 11: Verify setup**

Run: `pnpm test`
Expected: vitest runs, 0 tests found, exits cleanly.

---

### Task 2: Seeded PRNG

**Files:**
- Create: `src/utils/random.ts`
- Test: `tests/utils/random.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/utils/random.test.ts
import { describe, it, expect } from 'vitest';
import { SeededRNG } from '../../src/utils/random.js';

describe('SeededRNG', () => {
  it('produces deterministic floats for the same seed', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(42);
    const values1 = Array.from({ length: 10 }, () => rng1.nextFloat());
    const values2 = Array.from({ length: 10 }, () => rng2.nextFloat());
    expect(values1).toEqual(values2);
  });

  it('produces different values for different seeds', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(99);
    const v1 = rng1.nextFloat();
    const v2 = rng2.nextFloat();
    expect(v1).not.toEqual(v2);
  });

  it('nextInt returns integers within range (inclusive)', () => {
    const rng = new SeededRNG(42);
    for (let i = 0; i < 100; i++) {
      const val = rng.nextInt(3, 7);
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThanOrEqual(7);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it('shuffle produces deterministic result', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(42);
    const arr1 = [1, 2, 3, 4, 5];
    const arr2 = [1, 2, 3, 4, 5];
    expect(rng1.shuffle(arr1)).toEqual(rng2.shuffle(arr2));
  });

  it('shuffle does not mutate the original array', () => {
    const rng = new SeededRNG(42);
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];
    rng.shuffle(original);
    expect(original).toEqual(copy);
  });

  it('derive creates a child RNG with deterministic output', () => {
    const parent1 = new SeededRNG(42);
    const parent2 = new SeededRNG(42);
    const child1 = parent1.derive(7);
    const child2 = parent2.derive(7);
    expect(child1.nextFloat()).toEqual(child2.nextFloat());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/utils/random.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/random.ts
import seedrandom from 'seedrandom';

export class SeededRNG {
  private rng: seedrandom.PRNG;

  constructor(seed: number) {
    this.rng = seedrandom(String(seed));
  }

  /** Returns a float in [0, 1) */
  nextFloat(): number {
    return this.rng();
  }

  /** Returns an integer in [min, max] (inclusive) */
  nextInt(min: number, max: number): number {
    return Math.floor(this.rng() * (max - min + 1)) + min;
  }

  /** Returns a new array with elements in random order. Does not mutate input. */
  shuffle<T>(array: readonly T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [result[i], result[j]] = [result[j]!, result[i]!];
    }
    return result;
  }

  /** Creates a child RNG derived from this seed + an index. */
  derive(index: number): SeededRNG {
    const derivedSeed = Math.floor(this.rng() * 2147483647) + index;
    return new SeededRNG(derivedSeed);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/utils/random.test.ts`
Expected: All 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/random.ts tests/utils/random.test.ts
git commit -m "feat: add seeded PRNG utility"
```

---

### Task 3: SVG Helper Utilities

**Files:**
- Create: `src/utils/svg-helpers.ts`
- Test: `tests/utils/svg-helpers.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/utils/svg-helpers.test.ts
import { describe, it, expect } from 'vitest';
import { svgLine, svgRect, svgCircle, svgText, svgStar, svgGroup, svgDoc } from '../../src/utils/svg-helpers.js';

describe('SVG helpers', () => {
  it('svgLine renders a line element', () => {
    const result = svgLine(0, 0, 100, 100, { stroke: 'black', strokeWidth: 2 });
    expect(result).toContain('<line');
    expect(result).toContain('x1="0"');
    expect(result).toContain('y1="0"');
    expect(result).toContain('x2="100"');
    expect(result).toContain('y2="100"');
    expect(result).toContain('stroke="black"');
    expect(result).toContain('stroke-width="2"');
  });

  it('svgRect renders a rect element', () => {
    const result = svgRect(10, 20, 100, 50, { fill: 'white', stroke: 'black' });
    expect(result).toContain('<rect');
    expect(result).toContain('x="10"');
    expect(result).toContain('width="100"');
  });

  it('svgCircle renders a circle element', () => {
    const result = svgCircle(50, 50, 10, { fill: 'black' });
    expect(result).toContain('<circle');
    expect(result).toContain('cx="50"');
    expect(result).toContain('r="10"');
  });

  it('svgText renders a text element with font-family', () => {
    const result = svgText(10, 20, 'Hello', { fontFamily: 'Nunito', fontSize: 14, fill: 'black' });
    expect(result).toContain('<text');
    expect(result).toContain('font-family="Nunito"');
    expect(result).toContain('>Hello</text>');
  });

  it('svgStar renders a 5-pointed star polygon', () => {
    const result = svgStar(50, 50, 20, 8, { fill: 'black' });
    expect(result).toContain('<polygon');
    expect(result).toContain('points="');
  });

  it('svgGroup wraps children in a g element', () => {
    const result = svgGroup([svgCircle(0, 0, 5, {}), svgCircle(10, 10, 5, {})]);
    expect(result).toContain('<g>');
    expect(result).toContain('</g>');
    expect(result.match(/<circle/g)?.length).toBe(2);
  });

  it('svgDoc wraps content in a full SVG document', () => {
    const result = svgDoc(200, 300, '<rect/>');
    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(result).toContain('viewBox="0 0 200 300"');
    expect(result).toContain('<rect/>');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/utils/svg-helpers.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/utils/svg-helpers.ts

interface LineAttrs {
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: string;
}

interface RectAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
}

interface CircleAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

interface TextAttrs {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fill?: string;
  textAnchor?: string;
  dominantBaseline?: string;
}

interface StarAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export function svgLine(x1: number, y1: number, x2: number, y2: number, attrs: LineAttrs): string {
  const a = [
    `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
    attrs.strokeLinecap ? `stroke-linecap="${attrs.strokeLinecap}"` : '',
  ].filter(Boolean).join(' ');
  return `<line ${a}/>`;
}

export function svgRect(x: number, y: number, width: number, height: number, attrs: RectAttrs): string {
  const a = [
    `x="${x}" y="${y}" width="${width}" height="${height}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
    attrs.rx ? `rx="${attrs.rx}"` : '',
  ].filter(Boolean).join(' ');
  return `<rect ${a}/>`;
}

export function svgCircle(cx: number, cy: number, r: number, attrs: CircleAttrs): string {
  const a = [
    `cx="${cx}" cy="${cy}" r="${r}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
  ].filter(Boolean).join(' ');
  return `<circle ${a}/>`;
}

export function svgText(x: number, y: number, content: string, attrs: TextAttrs): string {
  const a = [
    `x="${x}" y="${y}"`,
    attrs.fontFamily ? `font-family="${attrs.fontFamily}"` : '',
    attrs.fontSize ? `font-size="${attrs.fontSize}"` : '',
    attrs.fontWeight ? `font-weight="${attrs.fontWeight}"` : '',
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.textAnchor ? `text-anchor="${attrs.textAnchor}"` : '',
    attrs.dominantBaseline ? `dominant-baseline="${attrs.dominantBaseline}"` : '',
  ].filter(Boolean).join(' ');
  return `<text ${a}>${content}</text>`;
}

export function svgStar(cx: number, cy: number, outerR: number, innerR: number, attrs: StarAttrs): string {
  const points: string[] = [];
  for (let i = 0; i < 5; i++) {
    const outerAngle = (i * 72 - 90) * Math.PI / 180;
    const innerAngle = ((i * 72 + 36) - 90) * Math.PI / 180;
    points.push(`${cx + outerR * Math.cos(outerAngle)},${cy + outerR * Math.sin(outerAngle)}`);
    points.push(`${cx + innerR * Math.cos(innerAngle)},${cy + innerR * Math.sin(innerAngle)}`);
  }
  const a = [
    `points="${points.join(' ')}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
  ].filter(Boolean).join(' ');
  return `<polygon ${a}/>`;
}

export function svgGroup(children: string[], attrs?: { transform?: string }): string {
  const a = attrs?.transform ? ` transform="${attrs.transform}"` : '';
  return `<g${a}>${children.join('')}</g>`;
}

export function svgDoc(width: number, height: number, content: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${content}</svg>`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/utils/svg-helpers.test.ts`
Expected: All 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/svg-helpers.ts tests/utils/svg-helpers.test.ts
git commit -m "feat: add SVG helper utilities"
```

---

### Task 4: KDP Specs + Page Layout

**Files:**
- Create: `src/pdf/kdp-specs.ts`
- Create: `src/composer/layout.ts`
- Test: `tests/pdf/kdp-specs.test.ts`
- Test: `tests/composer/layout.test.ts`

- [ ] **Step 1: Write the KDP specs tests**

```typescript
// tests/pdf/kdp-specs.test.ts
import { describe, it, expect } from 'vitest';
import { KDP_TRIM_SIZES, getInsideMargin, getPageDimensions } from '../../src/pdf/kdp-specs.js';

describe('KDP specs', () => {
  it('has valid trim sizes', () => {
    expect(KDP_TRIM_SIZES['8.5x11']).toEqual({ width: 8.5, height: 11 });
    expect(KDP_TRIM_SIZES['6x9']).toEqual({ width: 6, height: 9 });
  });

  it('returns correct inside margin for page count', () => {
    expect(getInsideMargin(80)).toBe(0.375);
    expect(getInsideMargin(150)).toBe(0.375);
    expect(getInsideMargin(151)).toBe(0.5);
    expect(getInsideMargin(300)).toBe(0.5);
    expect(getInsideMargin(301)).toBe(0.625);
  });

  it('calculates full page dimensions with bleed', () => {
    const dims = getPageDimensions('8.5x11', true);
    expect(dims.pageWidth).toBeCloseTo(8.75);
    expect(dims.pageHeight).toBeCloseTo(11.25);
    expect(dims.bleed).toBe(0.125);
  });

  it('calculates page dimensions without bleed', () => {
    const dims = getPageDimensions('8.5x11', false);
    expect(dims.pageWidth).toBe(8.5);
    expect(dims.pageHeight).toBe(11);
    expect(dims.bleed).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/pdf/kdp-specs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write KDP specs implementation**

```typescript
// src/pdf/kdp-specs.ts

export const BLEED = 0.125; // inches

export const KDP_TRIM_SIZES = {
  '5x8':    { width: 5,    height: 8 },
  '5.25x8': { width: 5.25, height: 8 },
  '5.5x8.5':{ width: 5.5,  height: 8.5 },
  '6x9':    { width: 6,    height: 9 },
  '7x10':   { width: 7,    height: 10 },
  '8x10':   { width: 8,    height: 10 },
  '8.5x11': { width: 8.5,  height: 11 },
} as const;

export type TrimSize = keyof typeof KDP_TRIM_SIZES;

export const MARGINS = {
  outside: 0.25,
  top: 0.25,
  bottom: 0.25,
} as const;

/** Returns the inside (spine-side) margin in inches based on total page count. */
export function getInsideMargin(pageCount: number): number {
  if (pageCount <= 150) return 0.375;
  if (pageCount <= 300) return 0.5;
  if (pageCount <= 500) return 0.625;
  if (pageCount <= 600) return 0.75;
  return 0.875;
}

export interface PageDimensions {
  trimWidth: number;
  trimHeight: number;
  pageWidth: number;   // trim + 2*bleed
  pageHeight: number;  // trim + 2*bleed
  bleed: number;
}

export function getPageDimensions(trimSize: TrimSize, hasBleed: boolean): PageDimensions {
  const trim = KDP_TRIM_SIZES[trimSize];
  const bleed = hasBleed ? BLEED : 0;
  return {
    trimWidth: trim.width,
    trimHeight: trim.height,
    pageWidth: trim.width + 2 * bleed,
    pageHeight: trim.height + 2 * bleed,
    bleed,
  };
}
```

- [ ] **Step 4: Run KDP specs test to verify it passes**

Run: `pnpm test -- tests/pdf/kdp-specs.test.ts`
Expected: All 4 tests PASS.

- [ ] **Step 5: Write the layout tests**

```typescript
// tests/composer/layout.test.ts
import { describe, it, expect } from 'vitest';
import { getContentArea } from '../../src/composer/layout.js';

describe('Page layout', () => {
  it('calculates content area for a right page (odd page number)', () => {
    // 8.5x11 with bleed, <150 pages
    const area = getContentArea('8.5x11', true, 100, 1);
    // Right page: inside margin is on the LEFT (spine side)
    // Left = bleed(0.125) + inside(0.375) = 0.5
    // Right = bleed(0.125) + outside(0.25) = 0.375
    // Top = bleed(0.125) + top(0.25) = 0.375
    // Bottom = bleed(0.125) + bottom(0.25) = 0.375
    expect(area.left).toBeCloseTo(0.5);
    expect(area.right).toBeCloseTo(0.375);
    expect(area.top).toBeCloseTo(0.375);
    expect(area.bottom).toBeCloseTo(0.375);
    expect(area.width).toBeCloseTo(8.75 - 0.5 - 0.375);  // 7.875
    expect(area.height).toBeCloseTo(11.25 - 0.375 - 0.375); // 10.5
  });

  it('calculates content area for a left page (even page number)', () => {
    const area = getContentArea('8.5x11', true, 100, 2);
    // Left page: inside margin is on the RIGHT (spine side)
    // Left = bleed(0.125) + outside(0.25) = 0.375
    // Right = bleed(0.125) + inside(0.375) = 0.5
    expect(area.left).toBeCloseTo(0.375);
    expect(area.right).toBeCloseTo(0.5);
  });

  it('uses larger inside margin for books with >150 pages', () => {
    const area = getContentArea('8.5x11', true, 200, 1);
    // inside = 0.5 for 151-300 pages
    // Left = bleed(0.125) + inside(0.5) = 0.625
    expect(area.left).toBeCloseTo(0.625);
  });
});
```

- [ ] **Step 6: Run layout test to verify it fails**

Run: `pnpm test -- tests/composer/layout.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 7: Write layout implementation**

```typescript
// src/composer/layout.ts
import { getPageDimensions, getInsideMargin, MARGINS, type TrimSize } from '../pdf/kdp-specs.js';

export interface ContentArea {
  left: number;     // inches from page edge (including bleed)
  right: number;    // inches from page edge (including bleed)
  top: number;
  bottom: number;
  width: number;    // usable content width
  height: number;   // usable content height
}

/**
 * Calculate the safe content area for a given page.
 * Odd pages are right-side pages (inside margin on left / spine side).
 * Even pages are left-side pages (inside margin on right / spine side).
 */
export function getContentArea(
  trimSize: TrimSize,
  hasBleed: boolean,
  totalPageCount: number,
  pageNumber: number,
): ContentArea {
  const dims = getPageDimensions(trimSize, hasBleed);
  const insideMargin = getInsideMargin(totalPageCount);
  const isRightPage = pageNumber % 2 === 1;

  const left = dims.bleed + (isRightPage ? insideMargin : MARGINS.outside);
  const right = dims.bleed + (isRightPage ? MARGINS.outside : insideMargin);
  const top = dims.bleed + MARGINS.top;
  const bottom = dims.bleed + MARGINS.bottom;

  return {
    left,
    right,
    top,
    bottom,
    width: dims.pageWidth - left - right,
    height: dims.pageHeight - top - bottom,
  };
}
```

- [ ] **Step 8: Run layout test to verify it passes**

Run: `pnpm test -- tests/composer/layout.test.ts`
Expected: All 3 tests PASS.

- [ ] **Step 9: Commit**

```bash
git add src/pdf/kdp-specs.ts src/composer/layout.ts tests/pdf/kdp-specs.test.ts tests/composer/layout.test.ts
git commit -m "feat: add KDP specifications and page layout calculator"
```

---

### Task 5: i18n Strings

**Files:**
- Create: `src/i18n/strings.ts`
- Test: `tests/i18n/strings.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/i18n/strings.test.ts
import { describe, it, expect } from 'vitest';
import { getString, type Language } from '../../src/i18n/strings.js';

describe('i18n strings', () => {
  it('returns German strings by default', () => {
    expect(getString('de', 'solutions')).toBe('Lösungen');
    expect(getString('de', 'page')).toBe('Seite');
    expect(getString('de', 'notes')).toBe('Notizen');
  });

  it('returns the string key for unsupported languages as fallback', () => {
    expect(getString('en' as Language, 'solutions')).toBe('solutions');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/i18n/strings.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/i18n/strings.ts

export type Language = 'de';

export type StringKey =
  | 'solutions'
  | 'page'
  | 'notes'
  | 'puzzleNumber'
  | 'start'
  | 'finish';

const strings: Record<Language, Record<StringKey, string>> = {
  de: {
    solutions: 'Lösungen',
    page: 'Seite',
    notes: 'Notizen',
    puzzleNumber: 'Rätsel',
    start: 'Start',
    finish: 'Ziel',
  },
};

export function getString(lang: string, key: StringKey): string {
  const langStrings = strings[lang as Language];
  if (!langStrings) return key;
  return langStrings[key];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/i18n/strings.test.ts`
Expected: All 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/i18n/strings.ts tests/i18n/strings.test.ts
git commit -m "feat: add i18n string map with German translations"
```

---

### Task 6: Book Config Zod Schema

**Files:**
- Create: `src/schemas/book-config.ts`
- Test: `tests/schemas/book-config.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/schemas/book-config.test.ts
import { describe, it, expect } from 'vitest';
import { BookConfigSchema, type BookConfig } from '../../src/schemas/book-config.js';

describe('BookConfig schema', () => {
  const validConfig: BookConfig = {
    meta: {
      title: '50 Labyrinthe für kleine Dino-Fans',
      subtitle: 'Rätselspaß für Kinder ab 4 Jahren',
      author: 'David',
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
      { type: 'instructions', text: 'Finde den Weg!' },
      {
        type: 'puzzle-section',
        engine: 'maze',
        count: 10,
        heading: 'Labyrinthe',
      },
      { type: 'solutions', layout: 'grid', heading: 'Lösungen' },
    ],
  };

  it('accepts a valid book config', () => {
    const result = BookConfigSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
  });

  it('rejects config without title', () => {
    const invalid = structuredClone(validConfig);
    (invalid.meta as Record<string, unknown>).title = undefined;
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects invalid trim size', () => {
    const invalid = structuredClone(validConfig);
    (invalid.format as Record<string, unknown>).trim_size = '3x3';
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects config with no puzzle-section in content', () => {
    const invalid = structuredClone(validConfig);
    invalid.content = [{ type: 'title-page' }];
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('accepts config without seed (optional)', () => {
    const noSeed = structuredClone(validConfig);
    delete (noSeed as Record<string, unknown>).seed;
    const result = BookConfigSchema.safeParse(noSeed);
    expect(result.success).toBe(true);
  });

  it('rejects invalid age_range', () => {
    const invalid = structuredClone(validConfig);
    (invalid.meta as Record<string, unknown>).age_range = '3-4';
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('accepts puzzle-section with explicit options', () => {
    const config = structuredClone(validConfig);
    const section = config.content.find(c => c.type === 'puzzle-section');
    if (section && section.type === 'puzzle-section') {
      section.options = { width: 10, height: 10 };
    }
    const result = BookConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/schemas/book-config.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/schemas/book-config.ts
import { z } from 'zod';

const AgeRangeSchema = z.enum(['4-6', '6-8', '8-12']);
export type AgeRange = z.infer<typeof AgeRangeSchema>;

const TrimSizeSchema = z.enum(['5x8', '5.25x8', '5.5x8.5', '6x9', '7x10', '8x10', '8.5x11']);

const MetaSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional().default(''),
  author: z.string().min(1),
  language: z.string().default('de'),
  isbn: z.string().optional().default(''),
  age_range: AgeRangeSchema,
});

const FormatSchema = z.object({
  trim_size: TrimSizeSchema,
  bleed: z.boolean().default(true),
  paper_color: z.enum(['white', 'cream']).default('white'),
  ink_type: z.enum(['bw']).default('bw'),
});

const TitlePageSchema = z.object({ type: z.literal('title-page') });

const InstructionsSchema = z.object({
  type: z.literal('instructions'),
  text: z.string().min(1),
});

const PuzzleSectionSchema = z.object({
  type: z.literal('puzzle-section'),
  engine: z.string().min(1),
  count: z.number().int().positive().default(10),
  heading: z.string().optional(),
  options: z.record(z.unknown()).optional(),
});

const SolutionsSchema = z.object({
  type: z.literal('solutions'),
  layout: z.enum(['grid']).default('grid'),
  heading: z.string().optional(),
});

const ContentItemSchema = z.discriminatedUnion('type', [
  TitlePageSchema,
  InstructionsSchema,
  PuzzleSectionSchema,
  SolutionsSchema,
]);

export const BookConfigSchema = z.object({
  meta: MetaSchema,
  format: FormatSchema,
  theme: z.string().default('minimal'),
  seed: z.number().int().optional(),
  content: z.array(ContentItemSchema)
    .refine(
      items => items.some(item => item.type === 'puzzle-section'),
      { message: 'Book must contain at least one puzzle-section' },
    ),
});

export type BookConfig = z.infer<typeof BookConfigSchema>;
export type ContentItem = z.infer<typeof ContentItemSchema>;
export type PuzzleSection = z.infer<typeof PuzzleSectionSchema>;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- tests/schemas/book-config.test.ts`
Expected: All 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/schemas/book-config.ts tests/schemas/book-config.test.ts
git commit -m "feat: add Zod schema for book config validation"
```

---

### Task 7: Engine Interface

**Files:**
- Create: `src/engines/engine.interface.ts`
- Create: `src/engines/registry.ts`

- [ ] **Step 1: Create the engine interface**

```typescript
// src/engines/engine.interface.ts
import type { AgeRange } from '../schemas/book-config.js';
import type { SeededRNG } from '../utils/random.js';

export interface PuzzleConfig {
  ageRange: AgeRange;
  rng: SeededRNG;
  options?: Record<string, unknown>;
}

export interface GeneratedPuzzle {
  type: string;
  puzzleSvg: string;
  solutionSvg: string;
  metadata: {
    ageRange: AgeRange;
    seed: number;
    [key: string]: unknown;
  };
}

export interface PuzzleEngine {
  readonly type: string;

  /** Returns default engine options for a given age range. */
  getDefaults(ageRange: AgeRange): Record<string, unknown>;

  /** Generates a puzzle. The engine MUST validate before returning. */
  generate(config: PuzzleConfig): GeneratedPuzzle;
}

/** Solution grid layout: how many mini-solutions fit per row/column on a solution page. */
export interface SolutionLayout {
  cols: number;
  rows: number;
}
```

- [ ] **Step 2: Create the engine registry**

```typescript
// src/engines/registry.ts
import type { PuzzleEngine } from './engine.interface.js';

const engines = new Map<string, PuzzleEngine>();

export function registerEngine(engine: PuzzleEngine): void {
  engines.set(engine.type, engine);
}

export function getEngine(type: string): PuzzleEngine {
  const engine = engines.get(type);
  if (!engine) {
    throw new Error(`Unknown engine: "${type}". Available: ${[...engines.keys()].join(', ')}`);
  }
  return engine;
}

export function getAvailableEngines(): string[] {
  return [...engines.keys()];
}
```

- [ ] **Step 3: Commit**

```bash
git add src/engines/engine.interface.ts src/engines/registry.ts
git commit -m "feat: add puzzle engine interface and registry"
```

---

### Task 8: Maze Engine — Generation + Validation

**Files:**
- Create: `src/engines/maze.ts`
- Test: `tests/engines/maze.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/engines/maze.test.ts
import { describe, it, expect } from 'vitest';
import { generateMazeGrid, solveMaze, shortenDeadEnds, type MazeCell } from '../../src/engines/maze.js';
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
    // BFS from (0,0) should visit all 100 cells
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
    // At least one cell should differ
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
    const start = { x: 0, y: 0 };
    const end = { x: 7, y: 7 };
    const path = solveMaze(cells, start, end);
    expect(path).not.toBeNull();
    expect(path![0]).toEqual(start);
    expect(path![path!.length - 1]).toEqual(end);
  });

  it('returns a path where each consecutive pair is adjacent and connected', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    const path = solveMaze(cells, { x: 0, y: 0 }, { x: 7, y: 7 })!;
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1]!;
      const curr = path[i]!;
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      // Must be exactly one step in cardinal direction
      expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
    }
  });
});

describe('Dead-end shortening', () => {
  it('reduces maximum dead-end depth to the specified limit', () => {
    const rng = new SeededRNG(42);
    const cells = generateMazeGrid(8, 8, rng);
    const maxDepth = 3;
    shortenDeadEnds(cells, 8, 8, maxDepth, rng);

    // Verify: find all dead ends and check their depth
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const cell = cells[y]![x]!;
        const openings = (['top', 'right', 'bottom', 'left'] as const)
          .filter(w => !cell.walls[w]).length;
        if (openings === 1) {
          // This is a dead end — trace its depth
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
            if (neighbors.length !== 1) break; // junction or dead end
            const n = neighbors[0]!;
            cx += n.dx;
            cy += n.dy;
            visited.add(`${cx},${cy}`);
          }
          expect(depth).toBeLessThanOrEqual(maxDepth);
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/engines/maze.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the maze engine implementation**

```typescript
// src/engines/maze.ts
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle, SolutionLayout } from './engine.interface.js';
import type { AgeRange } from '../schemas/book-config.js';
import type { SeededRNG } from '../utils/random.js';
import { svgLine, svgCircle, svgStar, svgDoc, svgGroup } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';

// --- Types ---

export interface MazeCell {
  x: number;
  y: number;
  walls: { top: boolean; right: boolean; bottom: boolean; left: boolean };
}

interface Point {
  x: number;
  y: number;
}

interface MazeOptions {
  width: number;
  height: number;
  maxDeadEndDepth?: number;
}

// --- Grid Generation (Recursive Backtracking) ---

export function generateMazeGrid(width: number, height: number, rng: SeededRNG): MazeCell[][] {
  const cells: MazeCell[][] = [];
  for (let y = 0; y < height; y++) {
    cells[y] = [];
    for (let x = 0; x < width; x++) {
      cells[y]![x] = { x, y, walls: { top: true, right: true, bottom: true, left: true } };
    }
  }

  const visited: boolean[][] = Array.from({ length: height }, () => Array(width).fill(false) as boolean[]);
  const stack: Point[] = [];
  let current: Point = { x: 0, y: 0 };
  visited[0]![0] = true;
  let visitedCount = 1;
  const totalCells = width * height;

  const directions = [
    { dx: 0, dy: -1, wall: 'top', opposite: 'bottom' },
    { dx: 1, dy: 0, wall: 'right', opposite: 'left' },
    { dx: 0, dy: 1, wall: 'bottom', opposite: 'top' },
    { dx: -1, dy: 0, wall: 'left', opposite: 'right' },
  ] as const;

  while (visitedCount < totalCells) {
    const neighbors = directions
      .filter(d => {
        const nx = current.x + d.dx;
        const ny = current.y + d.dy;
        return nx >= 0 && nx < width && ny >= 0 && ny < height && !visited[ny]![nx];
      });

    if (neighbors.length > 0) {
      const dir = neighbors[rng.nextInt(0, neighbors.length - 1)]!;
      stack.push(current);

      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      cells[current.y]![current.x]!.walls[dir.wall] = false;
      cells[ny]![nx]!.walls[dir.opposite] = false;

      visited[ny]![nx] = true;
      visitedCount++;
      current = { x: nx, y: ny };
    } else if (stack.length > 0) {
      current = stack.pop()!;
    }
  }

  return cells;
}

// --- Solver (BFS) ---

export function solveMaze(cells: MazeCell[][], start: Point, end: Point): Point[] | null {
  const height = cells.length;
  const width = cells[0]!.length;
  const queue: { pos: Point; path: Point[] }[] = [{ pos: start, path: [start] }];
  const visited = new Set<string>();
  visited.add(`${start.x},${start.y}`);

  const moves = [
    { dx: 0, dy: -1, wall: 'top' as const },
    { dx: 1, dy: 0, wall: 'right' as const },
    { dx: 0, dy: 1, wall: 'bottom' as const },
    { dx: -1, dy: 0, wall: 'left' as const },
  ];

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;
    if (pos.x === end.x && pos.y === end.y) return path;

    const cell = cells[pos.y]![pos.x]!;
    for (const m of moves) {
      if (!cell.walls[m.wall]) {
        const nx = pos.x + m.dx;
        const ny = pos.y + m.dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const key = `${nx},${ny}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ pos: { x: nx, y: ny }, path: [...path, { x: nx, y: ny }] });
          }
        }
      }
    }
  }

  return null;
}

// --- Dead-End Shortening ---

function countOpenings(cell: MazeCell): number {
  return (['top', 'right', 'bottom', 'left'] as const).filter(w => !cell.walls[w]).length;
}

export function shortenDeadEnds(
  cells: MazeCell[][],
  width: number,
  height: number,
  maxDepth: number,
  rng: SeededRNG,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cell = cells[y]![x]!;
        if (countOpenings(cell) !== 1) continue;

        // Trace the dead-end branch
        const branch: Point[] = [];
        let cx = x, cy = y;
        const visited = new Set<string>();
        visited.add(`${cx},${cy}`);
        branch.push({ x: cx, y: cy });

        while (true) {
          const c = cells[cy]![cx]!;
          const openNeighbors = ([
            { dx: 0, dy: -1, wall: 'top' as const },
            { dx: 1, dy: 0, wall: 'right' as const },
            { dx: 0, dy: 1, wall: 'bottom' as const },
            { dx: -1, dy: 0, wall: 'left' as const },
          ]).filter(m => !c.walls[m.wall] && !visited.has(`${cx + m.dx},${cy + m.dy}`));

          if (openNeighbors.length !== 1) break;
          const n = openNeighbors[0]!;
          cx += n.dx;
          cy += n.dy;
          visited.add(`${cx},${cy}`);
          branch.push({ x: cx, y: cy });
        }

        if (branch.length <= maxDepth) continue;

        // Open a wall on the dead-end tip cell to a non-branch neighbor
        const tip = branch[0]!;
        const tipCell = cells[tip.y]![tip.x]!;
        const branchSet = new Set(branch.map(p => `${p.x},${p.y}`));
        const wallDirs = [
          { dx: 0, dy: -1, wall: 'top' as const, opposite: 'bottom' as const },
          { dx: 1, dy: 0, wall: 'right' as const, opposite: 'left' as const },
          { dx: 0, dy: 1, wall: 'bottom' as const, opposite: 'top' as const },
          { dx: -1, dy: 0, wall: 'left' as const, opposite: 'right' as const },
        ];

        const candidates = wallDirs.filter(d => {
          const nx = tip.x + d.dx;
          const ny = tip.y + d.dy;
          return nx >= 0 && nx < width && ny >= 0 && ny < height
            && tipCell.walls[d.wall]
            && !branchSet.has(`${nx},${ny}`);
        });

        if (candidates.length > 0) {
          const chosen = candidates[rng.nextInt(0, candidates.length - 1)]!;
          tipCell.walls[chosen.wall] = false;
          cells[tip.y + chosen.dy]![tip.x + chosen.dx]!.walls[chosen.opposite] = false;
          changed = true;
        }
      }
    }
  }
}

// --- SVG Rendering ---

const CELL_SIZE = 30; // px per cell for full-size puzzle
const WALL_THICKNESS = 2;

function renderMazeSvgString(
  cells: MazeCell[][],
  width: number,
  height: number,
  start: Point,
  end: Point,
  solution: Point[] | null,
  cellSize: number,
): string {
  const svgW = width * cellSize;
  const svgH = height * cellSize;
  const lines: string[] = [];

  // Draw walls
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = cells[y]![x]!;
      const px = x * cellSize;
      const py = y * cellSize;
      const attrs = { stroke: 'black', strokeWidth: WALL_THICKNESS, strokeLinecap: 'round' };

      if (y === 0 && cell.walls.top) {
        lines.push(svgLine(px, py, px + cellSize, py, attrs));
      }
      if (x === 0 && cell.walls.left) {
        lines.push(svgLine(px, py, px, py + cellSize, attrs));
      }
      if (cell.walls.right) {
        lines.push(svgLine(px + cellSize, py, px + cellSize, py + cellSize, attrs));
      }
      if (cell.walls.bottom) {
        lines.push(svgLine(px, py + cellSize, px + cellSize, py + cellSize, attrs));
      }
    }
  }

  // Start marker (filled circle)
  const startCx = start.x * cellSize + cellSize / 2;
  const startCy = start.y * cellSize + cellSize / 2;
  lines.push(svgCircle(startCx, startCy, cellSize * 0.25, { fill: 'black' }));

  // End marker (star)
  const endCx = end.x * cellSize + cellSize / 2;
  const endCy = end.y * cellSize + cellSize / 2;
  lines.push(svgStar(endCx, endCy, cellSize * 0.3, cellSize * 0.12, { fill: 'black' }));

  // Solution path
  if (solution && solution.length >= 2) {
    const halfCell = cellSize / 2;
    const points = solution.map(p => `${p.x * cellSize + halfCell},${p.y * cellSize + halfCell}`).join(' ');
    lines.push(`<polyline points="${points}" fill="none" stroke="#888" stroke-width="${cellSize * 0.2}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  return svgDoc(svgW, svgH, lines.join('\n'));
}

// --- Age-Range Defaults ---

const AGE_DEFAULTS: Record<AgeRange, MazeOptions> = {
  '4-6': { width: 8, height: 8, maxDeadEndDepth: 3 },
  '6-8': { width: 14, height: 14 },
  '8-12': { width: 22, height: 22 },
};

// --- Engine Implementation ---

const MAX_RETRIES = 10;

class MazeEngine implements PuzzleEngine {
  readonly type = 'maze';

  readonly solutionLayout: SolutionLayout = { cols: 2, rows: 2 };

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { ...AGE_DEFAULTS[ageRange] };
  }

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const defaults = AGE_DEFAULTS[config.ageRange];
    const opts: MazeOptions = {
      width: (config.options?.width as number) ?? defaults.width,
      height: (config.options?.height as number) ?? defaults.height,
      maxDeadEndDepth: (config.options?.maxDeadEndDepth as number) ?? defaults.maxDeadEndDepth,
    };

    const start: Point = { x: 0, y: 0 };
    const end: Point = { x: opts.width - 1, y: opts.height - 1 };

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const rng = attempt === 0 ? config.rng : config.rng.derive(attempt);
      const cells = generateMazeGrid(opts.width, opts.height, rng);

      if (opts.maxDeadEndDepth !== undefined) {
        shortenDeadEnds(cells, opts.width, opts.height, opts.maxDeadEndDepth, rng);
      }

      const solution = solveMaze(cells, start, end);
      if (!solution) continue;

      const puzzleSvg = renderMazeSvgString(cells, opts.width, opts.height, start, end, null, CELL_SIZE);
      const solutionSvg = renderMazeSvgString(cells, opts.width, opts.height, start, end, solution, CELL_SIZE);

      return {
        type: 'maze',
        puzzleSvg,
        solutionSvg,
        metadata: {
          ageRange: config.ageRange,
          seed: 0, // seed is managed externally
          width: opts.width,
          height: opts.height,
          solutionLength: solution.length,
        },
      };
    }

    throw new Error(`Maze engine failed to generate a valid puzzle after ${MAX_RETRIES} attempts`);
  }
}

export const mazeEngine = new MazeEngine();
registerEngine(mazeEngine);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/engines/maze.test.ts`
Expected: All 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/engines/maze.ts tests/engines/maze.test.ts
git commit -m "feat: add maze engine with generation, BFS solver, and dead-end shortening"
```

---

### Task 9: SVG Composer (Minimal Theme)

**Files:**
- Create: `src/composer/svg-composer.ts`
- Test: `tests/composer/svg-composer.test.ts`

The composer builds complete page HTML for different page types: title page, instructions page, puzzle page, and notes page. Each page is a full-bleed HTML div.

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/composer/svg-composer.test.ts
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
    expect(html).toContain('3'); // page number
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
    expect(html).not.toContain('Seite'); // no page number on title page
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/composer/svg-composer.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/composer/svg-composer.ts
import { getPageDimensions, type TrimSize } from '../pdf/kdp-specs.js';
import { getContentArea } from './layout.js';
import { getString } from '../i18n/strings.js';

interface BasePageParams {
  trimSize: TrimSize;
  hasBleed: boolean;
  totalPageCount: number;
  pageNumber: number;
  language: string;
}

interface PuzzlePageParams extends BasePageParams {
  puzzleSvg: string;
  heading?: string;
  puzzleIndex: number;
}

interface TitlePageParams extends BasePageParams {
  title: string;
  subtitle: string;
  author: string;
}

interface InstructionsPageParams extends BasePageParams {
  text: string;
}

function pageDiv(
  trimSize: TrimSize,
  hasBleed: boolean,
  content: string,
): string {
  const dims = getPageDimensions(trimSize, hasBleed);
  return `<div class="page" style="width:${dims.pageWidth}in;height:${dims.pageHeight}in;position:relative;overflow:hidden;page-break-after:always;">${content}</div>`;
}

function contentDiv(area: ReturnType<typeof getContentArea>, content: string): string {
  return `<div style="position:absolute;top:${area.top}in;left:${area.left}in;width:${area.width}in;height:${area.height}in;display:flex;flex-direction:column;align-items:center;">${content}</div>`;
}

export function composePuzzlePage(params: PuzzlePageParams): string {
  const area = getContentArea(params.trimSize, params.hasBleed, params.totalPageCount, params.pageNumber);

  const heading = params.heading
    ? `<div style="font-family:'Fredoka One',sans-serif;font-size:18pt;text-align:center;margin-bottom:12pt;">${params.heading} #${params.puzzleIndex}</div>`
    : '';

  const puzzle = `<div style="flex:1;display:flex;align-items:center;justify-content:center;">${params.puzzleSvg}</div>`;

  const pageNum = `<div style="font-family:'Nunito',sans-serif;font-size:10pt;text-align:center;margin-top:auto;padding-top:8pt;">${params.pageNumber}</div>`;

  return pageDiv(params.trimSize, params.hasBleed, contentDiv(area, heading + puzzle + pageNum));
}

export function composeTitlePage(params: TitlePageParams): string {
  const area = getContentArea(params.trimSize, params.hasBleed, params.totalPageCount, params.pageNumber);

  const content = `
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
      <div style="font-family:'Fredoka One',sans-serif;font-size:36pt;margin-bottom:16pt;">${params.title}</div>
      <div style="font-family:'Nunito',sans-serif;font-size:18pt;margin-bottom:32pt;">${params.subtitle}</div>
      <div style="font-family:'Nunito',sans-serif;font-size:14pt;">${params.author}</div>
    </div>
  `;

  return pageDiv(params.trimSize, params.hasBleed, contentDiv(area, content));
}

export function composeInstructionsPage(params: InstructionsPageParams): string {
  const area = getContentArea(params.trimSize, params.hasBleed, params.totalPageCount, params.pageNumber);

  const content = `
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <div style="font-family:'Nunito',sans-serif;font-size:16pt;text-align:center;line-height:1.6;white-space:pre-wrap;">${params.text}</div>
    </div>
  `;

  return pageDiv(params.trimSize, params.hasBleed, contentDiv(area, content));
}

export function composeNotesPage(params: BasePageParams): string {
  const area = getContentArea(params.trimSize, params.hasBleed, params.totalPageCount, params.pageNumber);
  const notesLabel = getString(params.language, 'notes');

  // Ruled lines
  const lineCount = 25;
  const lines = Array.from({ length: lineCount }, (_, i) => {
    const yPct = 15 + (i * (75 / lineCount));
    return `<div style="position:absolute;top:${yPct}%;left:5%;right:5%;border-bottom:1px solid #ccc;"></div>`;
  }).join('');

  const content = `
    <div style="font-family:'Fredoka One',sans-serif;font-size:18pt;text-align:center;margin-bottom:16pt;">${notesLabel}</div>
    <div style="flex:1;position:relative;width:100%;">${lines}</div>
    <div style="font-family:'Nunito',sans-serif;font-size:10pt;text-align:center;margin-top:auto;padding-top:8pt;">${params.pageNumber}</div>
  `;

  return pageDiv(params.trimSize, params.hasBleed, contentDiv(area, content));
}

export function composeSolutionGridPage(params: BasePageParams & {
  heading: string;
  solutionSvgs: string[];
  cols: number;
  rows: number;
}): string {
  const area = getContentArea(params.trimSize, params.hasBleed, params.totalPageCount, params.pageNumber);
  const { cols, rows, solutionSvgs, heading } = params;

  const gridItems = solutionSvgs.map((svg, i) =>
    `<div style="display:flex;align-items:center;justify-content:center;padding:4pt;"><div style="font-family:'Nunito',sans-serif;font-size:8pt;text-align:center;margin-bottom:2pt;">${i + 1}</div>${svg}</div>`
  ).join('');

  const content = `
    <div style="font-family:'Fredoka One',sans-serif;font-size:14pt;text-align:center;margin-bottom:8pt;">${heading}</div>
    <div style="flex:1;display:grid;grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr);gap:8pt;">${gridItems}</div>
    <div style="font-family:'Nunito',sans-serif;font-size:10pt;text-align:center;margin-top:auto;padding-top:8pt;">${params.pageNumber}</div>
  `;

  return pageDiv(params.trimSize, params.hasBleed, contentDiv(area, content));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/composer/svg-composer.test.ts`
Expected: All 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/composer/svg-composer.ts tests/composer/svg-composer.test.ts
git commit -m "feat: add SVG composer for page assembly"
```

---

### Task 10: Solution Page Generator

**Files:**
- Create: `src/solutions/solution-page.ts`
- Test: `tests/solutions/solution-page.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/solutions/solution-page.test.ts
import { describe, it, expect } from 'vitest';
import { buildSolutionPages } from '../../src/solutions/solution-page.js';

describe('Solution page generator', () => {
  it('packs solutions into pages based on grid size', () => {
    const solutions = Array.from({ length: 10 }, (_, i) => ({
      svg: `<svg id="sol-${i}"/>`,
      puzzleNumber: i + 1,
    }));
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    // 10 solutions at 4 per page = 3 pages (4 + 4 + 2)
    expect(pages.length).toBe(3);
    expect(pages[0]!.length).toBe(4);
    expect(pages[1]!.length).toBe(4);
    expect(pages[2]!.length).toBe(2);
  });

  it('handles exact multiples', () => {
    const solutions = Array.from({ length: 8 }, (_, i) => ({
      svg: `<svg/>`,
      puzzleNumber: i + 1,
    }));
    const pages = buildSolutionPages(solutions, { cols: 2, rows: 2 });
    expect(pages.length).toBe(2);
    expect(pages[0]!.length).toBe(4);
    expect(pages[1]!.length).toBe(4);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- tests/solutions/solution-page.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/solutions/solution-page.ts

export interface SolutionEntry {
  svg: string;
  puzzleNumber: number;
}

export interface SolutionGrid {
  cols: number;
  rows: number;
}

/**
 * Groups solution entries into pages. Each page holds up to cols*rows solutions.
 * Returns an array of pages, each page being an array of SolutionEntry.
 */
export function buildSolutionPages(
  solutions: SolutionEntry[],
  grid: SolutionGrid,
): SolutionEntry[][] {
  const perPage = grid.cols * grid.rows;
  const pages: SolutionEntry[][] = [];

  for (let i = 0; i < solutions.length; i += perPage) {
    pages.push(solutions.slice(i, i + perPage));
  }

  return pages;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/solutions/solution-page.test.ts`
Expected: All 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/solutions/solution-page.ts tests/solutions/solution-page.test.ts
git commit -m "feat: add solution page grid packer"
```

---

### Task 11: Page Template + Puppeteer Renderer

**Files:**
- Create: `src/pdf/page-template.ts`
- Create: `src/pdf/renderer.ts`

- [ ] **Step 1: Write the page template**

```typescript
// src/pdf/page-template.ts
import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import { getPageDimensions, type TrimSize } from './kdp-specs.js';

const require = createRequire(import.meta.url);

function getFontFilePath(pkg: string, filename: string): string {
  const pkgJson = require.resolve(`@fontsource/${pkg}/package.json`);
  return resolve(dirname(pkgJson), 'files', filename);
}

function fontFaceRule(family: string, pkg: string, filename: string, weight: number = 400): string {
  const path = getFontFilePath(pkg, filename);
  return `@font-face { font-family: '${family}'; src: url('file://${path}') format('woff2'); font-weight: ${weight}; }`;
}

export function buildHtmlDocument(
  trimSize: TrimSize,
  hasBleed: boolean,
  pages: string[],
): string {
  const dims = getPageDimensions(trimSize, hasBleed);

  const fontFaces = [
    fontFaceRule('Fredoka One', 'fredoka-one', 'fredoka-one-latin-400-normal.woff2'),
    fontFaceRule('Nunito', 'nunito', 'nunito-latin-400-normal.woff2'),
    fontFaceRule('Nunito', 'nunito', 'nunito-latin-700-normal.woff2', 700),
    fontFaceRule('JetBrains Mono', 'jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2'),
  ].join('\n');

  return `<!DOCTYPE html>
<html>
<head>
<style>
${fontFaces}
@page {
  size: ${dims.pageWidth}in ${dims.pageHeight}in;
  margin: 0;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { margin: 0; padding: 0; }
.page {
  page-break-after: always;
  overflow: hidden;
}
.page:last-child {
  page-break-after: auto;
}
svg {
  max-width: 100%;
  max-height: 100%;
}
</style>
</head>
<body>
${pages.join('\n')}
</body>
</html>`;
}
```

- [ ] **Step 2: Write the renderer**

```typescript
// src/pdf/renderer.ts
import puppeteer from 'puppeteer';
import { getPageDimensions, type TrimSize } from './kdp-specs.js';

export interface RenderOptions {
  trimSize: TrimSize;
  hasBleed: boolean;
  html: string;
  outputPath: string;
}

export async function renderPdf(options: RenderOptions): Promise<void> {
  const dims = getPageDimensions(options.trimSize, options.hasBleed);

  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(options.html, { waitUntil: 'networkidle0' });

    await page.pdf({
      path: options.outputPath,
      width: `${dims.pageWidth}in`,
      height: `${dims.pageHeight}in`,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add src/pdf/page-template.ts src/pdf/renderer.ts
git commit -m "feat: add HTML page template and Puppeteer PDF renderer"
```

---

### Task 12: Builder Orchestrator

**Files:**
- Create: `src/builder.ts`
- Test: `tests/builder.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/builder.test.ts
import { describe, it, expect, vi } from 'vitest';
import { assemblePages } from '../../src/builder.js';
import type { BookConfig } from '../../src/schemas/book-config.js';

// Import maze engine to register it
import '../../src/engines/maze.js';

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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- tests/builder.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```typescript
// src/builder.ts
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { BookConfigSchema, type BookConfig, type PuzzleSection } from './schemas/book-config.js';
import { SeededRNG } from './utils/random.js';
import { getEngine } from './engines/registry.js';
import type { GeneratedPuzzle, SolutionLayout } from './engines/engine.interface.js';
import {
  composePuzzlePage,
  composeTitlePage,
  composeInstructionsPage,
  composeNotesPage,
  composeSolutionGridPage,
} from './composer/svg-composer.js';
import { buildSolutionPages, type SolutionEntry } from './solutions/solution-page.js';
import { buildHtmlDocument } from './pdf/page-template.js';
import { renderPdf } from './pdf/renderer.js';
import { getString } from './i18n/strings.js';

// Import engines to register them
import './engines/maze.js';

export function loadConfig(yamlPath: string): BookConfig {
  const raw = readFileSync(yamlPath, 'utf-8');
  const parsed = parse(raw);
  return BookConfigSchema.parse(parsed);
}

export function assemblePages(config: BookConfig): string[] {
  const seed = config.seed ?? Math.floor(Math.random() * 2147483647);
  if (!config.seed) {
    console.log(`🎲 Using seed: ${seed}`);
  }

  const rng = new SeededRNG(seed);
  const allPuzzles: { puzzle: GeneratedPuzzle; sectionHeading?: string }[] = [];
  const pages: string[] = [];

  // First pass: generate all puzzles to know total page count
  const puzzleSections: { section: PuzzleSection; puzzles: GeneratedPuzzle[] }[] = [];

  for (const item of config.content) {
    if (item.type === 'puzzle-section') {
      const engine = getEngine(item.engine);
      const puzzles: GeneratedPuzzle[] = [];
      for (let i = 0; i < item.count; i++) {
        const puzzleRng = rng.derive(allPuzzles.length + i);
        console.log(`🧩 Generating ${item.engine} puzzle ${i + 1}/${item.count}`);
        const puzzle = engine.generate({
          ageRange: config.meta.age_range,
          rng: puzzleRng,
          options: item.options,
        });
        puzzles.push(puzzle);
        allPuzzles.push({ puzzle, sectionHeading: item.heading });
      }
      puzzleSections.push({ section: item, puzzles });
    }
  }

  // Calculate total page count
  let pageCount = 0;
  for (const item of config.content) {
    if (item.type === 'title-page') pageCount++;
    if (item.type === 'instructions') pageCount++;
    if (item.type === 'puzzle-section') {
      pageCount += puzzleSections.find(ps => ps.section === item)!.puzzles.length;
    }
    if (item.type === 'solutions') {
      // Default solution layout for maze: 2x2
      const perPage = 4;
      pageCount += Math.ceil(allPuzzles.length / perPage);
    }
  }
  // Add notes page if odd
  if (pageCount % 2 !== 0) pageCount++;

  const totalPageCount = pageCount;

  if (totalPageCount < 80 || totalPageCount > 120) {
    console.log(`⚠️  Total page count: ${totalPageCount} (outside 80-120 sweet spot)`);
  }

  // Second pass: compose pages
  let currentPage = 0;
  let puzzleGlobalIndex = 0;

  const baseParams = {
    trimSize: config.format.trim_size,
    hasBleed: config.format.bleed,
    totalPageCount,
    language: config.meta.language,
  };

  for (const item of config.content) {
    if (item.type === 'title-page') {
      currentPage++;
      pages.push(composeTitlePage({
        ...baseParams,
        pageNumber: currentPage,
        title: config.meta.title,
        subtitle: config.meta.subtitle ?? '',
        author: config.meta.author,
      }));
    }

    if (item.type === 'instructions') {
      currentPage++;
      pages.push(composeInstructionsPage({
        ...baseParams,
        pageNumber: currentPage,
        text: item.text,
      }));
    }

    if (item.type === 'puzzle-section') {
      const { puzzles } = puzzleSections.find(ps => ps.section === item)!;
      for (let i = 0; i < puzzles.length; i++) {
        currentPage++;
        puzzleGlobalIndex++;
        pages.push(composePuzzlePage({
          ...baseParams,
          pageNumber: currentPage,
          puzzleSvg: puzzles[i]!.puzzleSvg,
          heading: item.heading,
          puzzleIndex: puzzleGlobalIndex,
        }));
      }
    }

    if (item.type === 'solutions') {
      const solutionEntries: SolutionEntry[] = allPuzzles.map((p, idx) => ({
        svg: p.puzzle.solutionSvg,
        puzzleNumber: idx + 1,
      }));
      const solutionLayout = { cols: 2, rows: 2 };
      const solutionPages = buildSolutionPages(solutionEntries, solutionLayout);
      const heading = item.heading ?? getString(config.meta.language, 'solutions');

      for (const pageSolutions of solutionPages) {
        currentPage++;
        pages.push(composeSolutionGridPage({
          ...baseParams,
          pageNumber: currentPage,
          heading,
          solutionSvgs: pageSolutions.map(s => s.svg),
          cols: solutionLayout.cols,
          rows: solutionLayout.rows,
        }));
      }
    }
  }

  // Pad to even page count with notes page
  if (pages.length % 2 !== 0) {
    currentPage++;
    pages.push(composeNotesPage({
      ...baseParams,
      pageNumber: currentPage,
    }));
  }

  return pages;
}

export async function buildBook(yamlPath: string, outputDir: string): Promise<string> {
  const config = loadConfig(yamlPath);
  const seed = config.seed ?? Math.floor(Math.random() * 2147483647);
  const yamlName = yamlPath.split('/').pop()!.replace(/\.ya?ml$/, '');
  const outputPath = `${outputDir}/${yamlName}-s${seed}.pdf`;

  console.log(`📄 Building: ${config.meta.title}`);
  const pages = assemblePages(config);
  const html = buildHtmlDocument(config.format.trim_size, config.format.bleed, pages);

  console.log(`📄 Rendering ${pages.length} pages to PDF...`);
  await renderPdf({
    trimSize: config.format.trim_size,
    hasBleed: config.format.bleed,
    html,
    outputPath,
  });

  console.log(`✅ Built: ${config.meta.title} — ${pages.length} pages — ${outputPath}`);
  return outputPath;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- tests/builder.test.ts`
Expected: All 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/builder.ts tests/builder.test.ts
git commit -m "feat: add builder orchestrator for end-to-end book assembly"
```

---

### Task 13: CLI Commands

**Files:**
- Create: `src/cli.ts`

- [ ] **Step 1: Write the CLI**

```typescript
// src/cli.ts
import { Command } from 'commander';
import { buildBook, loadConfig } from './builder.js';
import { getAvailableEngines, getEngine } from './engines/registry.js';
import { existsSync, mkdirSync, readdirSync } from 'fs';
import { resolve } from 'path';

// Register engines
import './engines/maze.js';

const program = new Command();

program
  .name('puzzle-forge')
  .description('Generate print-ready puzzle book PDFs for Amazon KDP')
  .version('0.1.0');

program
  .command('build')
  .description('Build a PDF from a book config YAML file')
  .argument('<config>', 'Path to YAML config file')
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (configPath: string, opts: { output: string }) => {
    try {
      const absConfig = resolve(configPath);
      const absOutput = resolve(opts.output);
      if (!existsSync(absOutput)) mkdirSync(absOutput, { recursive: true });
      await buildBook(absConfig, absOutput);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('build-all')
  .description('Build PDFs for all YAML configs in a directory')
  .argument('<dir>', 'Directory containing YAML config files')
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (dir: string, opts: { output: string }) => {
    try {
      const absDir = resolve(dir);
      const absOutput = resolve(opts.output);
      if (!existsSync(absOutput)) mkdirSync(absOutput, { recursive: true });
      const files = readdirSync(absDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
      if (files.length === 0) {
        console.log('⚠️  No YAML files found in directory');
        return;
      }
      for (const file of files) {
        await buildBook(resolve(absDir, file), absOutput);
      }
      console.log(`✅ Built ${files.length} books`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
      process.exit(2);
    }
  });

program
  .command('validate')
  .description('Validate a book config without building')
  .argument('<config>', 'Path to YAML config file')
  .action((configPath: string) => {
    try {
      const config = loadConfig(resolve(configPath));
      // Semantic checks
      for (const item of config.content) {
        if (item.type === 'puzzle-section') {
          getEngine(item.engine); // throws if unknown
        }
      }
      console.log(`✅ Config is valid: ${config.meta.title}`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('preview')
  .description('Generate a single puzzle and open the SVG')
  .argument('<engine>', 'Engine type (e.g., maze)')
  .option('--age <range>', 'Age range', '4-6')
  .action(async (engineType: string, opts: { age: string }) => {
    try {
      const { SeededRNG } = await import('./utils/random.js');
      const engine = getEngine(engineType);
      const seed = Math.floor(Math.random() * 2147483647);
      const rng = new SeededRNG(seed);
      console.log(`🎲 Using seed: ${seed}`);
      const puzzle = engine.generate({
        ageRange: opts.age as '4-6' | '6-8' | '8-12',
        rng,
      });
      const tmpPath = `/tmp/puzzle-forge-preview-${Date.now()}.svg`;
      const { writeFileSync } = await import('fs');
      writeFileSync(tmpPath, puzzle.puzzleSvg);
      console.log(`🧩 Preview saved to: ${tmpPath}`);
      const { exec } = await import('child_process');
      exec(`open "${tmpPath}"`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('engines')
  .description('List available puzzle engines')
  .action(() => {
    const engines = getAvailableEngines();
    console.log('Available engines:');
    for (const name of engines) {
      console.log(`  - ${name}`);
    }
  });

program.parse();
```

- [ ] **Step 2: Verify CLI runs**

Run: `pnpm dev -- engines`
Expected: Output shows `- maze`.

- [ ] **Step 3: Commit**

```bash
git add src/cli.ts
git commit -m "feat: add CLI with build, validate, preview, and engines commands"
```

---

### Task 14: First Book Config + End-to-End Test

**Files:**
- Create: `books/mazes-kids-4-6.yaml`

- [ ] **Step 1: Create the first book config**

```yaml
# books/mazes-kids-4-6.yaml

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

theme: minimal

seed: 42

content:
  - type: title-page

  - type: instructions
    text: |
      Finde den Weg vom Start (●) zum Ziel (★)!
      Viel Spaß beim Rätseln!

  - type: puzzle-section
    engine: maze
    count: 50
    heading: "Labyrinth"

  - type: solutions
    layout: grid
    heading: "Lösungen"
```

- [ ] **Step 2: Validate the config**

Run: `pnpm dev -- validate books/mazes-kids-4-6.yaml`
Expected: `✅ Config is valid: 50 Labyrinthe für kleine Entdecker`

- [ ] **Step 3: Build the book**

Run: `pnpm dev -- build books/mazes-kids-4-6.yaml`
Expected:
```
📄 Building: 50 Labyrinthe für kleine Entdecker
🧩 Generating maze puzzle 1/50
🧩 Generating maze puzzle 2/50
...
🧩 Generating maze puzzle 50/50
📄 Rendering 66 pages to PDF...
✅ Built: 50 Labyrinthe für kleine Entdecker — 66 pages — output/mazes-kids-4-6-s42.pdf
```

Page count breakdown: title(1) + instructions(1) + puzzles(50) + solutions(ceil(50/4)=13) = 65 → odd → +1 notes = 66 pages.

- [ ] **Step 4: Open the PDF and visually verify**

```bash
open output/mazes-kids-4-6-s42.pdf
```

Check:
- Title page renders with correct fonts and text
- Instructions page displays properly
- Each maze page has heading, maze SVG, and page number
- Mazes are appropriately sized for 4-6 age bracket (8x8)
- Solution pages show 4 mini-mazes with highlighted paths per page
- Notes page has ruled lines at the end
- Total page count is even

- [ ] **Step 5: Test reproducibility — build twice with same seed, compare**

```bash
pnpm dev -- build books/mazes-kids-4-6.yaml -o output/run1
pnpm dev -- build books/mazes-kids-4-6.yaml -o output/run2
diff output/run1/mazes-kids-4-6-s42.pdf output/run2/mazes-kids-4-6-s42.pdf
```

Expected: Files are identical (Puppeteer output should be deterministic with same input).

- [ ] **Step 6: Preview a single maze**

Run: `pnpm dev -- preview maze --age 4-6`
Expected: SVG opens in browser showing an 8x8 maze.

- [ ] **Step 7: Commit**

```bash
git add books/mazes-kids-4-6.yaml
git commit -m "feat: add first book config — 50 mazes for ages 4-6"
```

---

## Post-Implementation Notes

- After the first book PDF is built successfully, open it in a PDF viewer and check KDP compliance: page size, margins, fonts embedded
- Upload a test PDF to KDP's previewer tool to verify before publishing
- If Puppeteer PDF output has unexpected behavior with font rendering, check that the `@fontsource` woff2 paths resolve correctly — debug by printing the resolved path
- The `output/` directory is gitignored — generated PDFs are not committed

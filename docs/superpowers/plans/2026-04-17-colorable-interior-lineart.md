# Colorable Interior Line-Art Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make AI-generated interior line-art (border frames + full-page coloring pages) actually colorable by children, tier-gated so 4–6 gets full playful colorability, 6–8 gets colorability without the playful extras, and 8–12 is unchanged.

**Architecture:** Add `getInteriorLineArtBlock(ageRange)` and `getBorderLayoutRules(ageRange)` to `src/brand/brand.ts`. Both are tier-gated. Swap the existing `getBrandBlock` calls and the module-level `BORDER_LAYOUT_RULES` const in `theme-generator.ts` and `coloring-generator.ts` for the new helpers. Cover generator is untouched.

**Tech Stack:** TypeScript, vitest, pnpm.

**Spec:** `docs/superpowers/specs/2026-04-17-colorable-interior-lineart-design.md`

---

## File Structure

| File | Role |
|------|------|
| `src/brand/brand.ts` | Add `getInteriorLineArtBlock()` and `getBorderLayoutRules()`, plus the two module-level string constants `CORE_COLORABILITY_RULES` and `PLAYFUL_EXTRAS` used internally. |
| `tests/brand/brand.test.ts` | Add parallel `describe` blocks for the two new functions. Follows the existing pattern in this file. |
| `src/generators/theme-generator.ts` | Remove the module-level `BORDER_LAYOUT_RULES` const. Swap `getBrandBlock` → `getInteriorLineArtBlock` and add `getBorderLayoutRules(bible.age_range)` in `buildImagePrompt`. |
| `src/generators/coloring-generator.ts` | Swap `getBrandBlock` → `getInteriorLineArtBlock` in `buildColoringPrompt`. `FULL_PAGE_LAYOUT_RULES` stays as-is (not tier-gated). |
| `src/generators/cover-generator.ts` | **No changes.** |

---

## Task 1: Add `getInteriorLineArtBlock()` to brand.ts

**Files:**
- Modify: `src/brand/brand.ts` — add module-level `CORE_COLORABILITY_RULES` and `PLAYFUL_EXTRAS` constants and the `getInteriorLineArtBlock` export at the bottom of the file (after `getCoverTitleColor`).
- Test: `tests/brand/brand.test.ts` — add a new `describe('getInteriorLineArtBlock', ...)` block.

- [ ] **Step 1: Write the failing tests**

Append this block to the end of `tests/brand/brand.test.ts` (just before the closing of the file, i.e., after the `describe('overlays', ...)` block):

```typescript
describe('getInteriorLineArtBlock', () => {
  it('embeds the full brand block for 4-6 and appends CORE + PLAYFUL rules', () => {
    const block = getInteriorLineArtBlock('4-6');
    expect(block).toContain(getBrandBlock('4-6'));
    expect(block).toContain('COLORABILITY RULES');
    expect(block).toMatch(/HOLLOW OUTLINES ON EVERYTHING/);
    expect(block).toContain('PLAYFUL RULES');
    expect(block).toMatch(/15[–-]25/);
  });

  it('embeds the full brand block for 6-8 and appends CORE rules only (no PLAYFUL)', () => {
    const block = getInteriorLineArtBlock('6-8');
    expect(block).toContain(getBrandBlock('6-8'));
    expect(block).toContain('COLORABILITY RULES');
    expect(block).toMatch(/HOLLOW OUTLINES ON EVERYTHING/);
    expect(block).not.toContain('PLAYFUL RULES');
  });

  it('is a pass-through of getBrandBlock for 8-12', () => {
    expect(getInteriorLineArtBlock('8-12')).toBe(getBrandBlock('8-12'));
    expect(getInteriorLineArtBlock('8-12')).not.toContain('COLORABILITY RULES');
    expect(getInteriorLineArtBlock('8-12')).not.toContain('PLAYFUL RULES');
  });

  it('preserves the per-tier stroke weight from the base brand block', () => {
    expect(getInteriorLineArtBlock('4-6')).toMatch(/felt-tip/);
    expect(getInteriorLineArtBlock('6-8')).toMatch(/fine-liner/);
    expect(getInteriorLineArtBlock('8-12')).toMatch(/technical pen/);
  });
});
```

Also add `getInteriorLineArtBlock` to the import list at the top of the test file. The existing import block currently reads:

```typescript
import {
  BRAND_PALETTE,
  getPaletteSubset,
  getPaletteHexList,
  getTierCues,
  getBrandBlock,
  getCoverBrandBlock,
  getCoverTitleColor,
} from '../../src/brand/brand.js';
```

Change it to:

```typescript
import {
  BRAND_PALETTE,
  getPaletteSubset,
  getPaletteHexList,
  getTierCues,
  getBrandBlock,
  getInteriorLineArtBlock,
  getCoverBrandBlock,
  getCoverTitleColor,
} from '../../src/brand/brand.js';
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm test -- tests/brand/brand.test.ts`

Expected: 4 new failing tests under `getInteriorLineArtBlock`, all with "getInteriorLineArtBlock is not defined" (or similar TypeScript-import error).

- [ ] **Step 3: Implement `getInteriorLineArtBlock` in brand.ts**

Append the following to the end of `src/brand/brand.ts` (after the existing `getCoverTitleColor` function):

```typescript
// Appended to the brand block for tiers where kids still color the page.
const CORE_COLORABILITY_RULES = `COLORABILITY RULES — this page will be colored by a child:

  • HOLLOW OUTLINES ON EVERYTHING. Every decorative motif (triangles, flowers, leaves, plants, hats, hearts, stars, scallops, mountains, berries, chest patterns) is drawn as a LINE OUTLINE ONLY. No solid black shapes anywhere.
  • Solid ink is PERMITTED ONLY for: eye pupils (small filled circles) and a single small nose dot on characters. Nothing else is filled.
  • Every enclosed region must be wide enough for a child's crayon to fill without precision. Do not draw shapes, stripes, or gaps narrower than a child's fingernail on the printed page.
  • Dashed lines and small dots (as folk accents) are allowed, but the dots must read as small outlined circles, not filled blobs.`;

// Appended only for the youngest tier on top of the core rules.
const PLAYFUL_EXTRAS = `PLAYFUL RULES (youngest tier only):

  • Element count: aim for roughly 15–25 distinct motifs on this page, well spaced with clear white between them. Do not crowd the page with many tiny fillers; each motif should feel intentional and colorable.
  • Keep shapes big and generous so small hands can fill them.`;

// Brand block + age-appropriate colorability rules for interior B&W line-art
// (border frames + full-page coloring pages). The cover generator does NOT
// use this — covers are already colored and use getCoverBrandBlock instead.
export function getInteriorLineArtBlock(ageRange: AgeRange): string {
  const base = getBrandBlock(ageRange);
  if (ageRange === '4-6') {
    return `${base}\n\n${CORE_COLORABILITY_RULES}\n\n${PLAYFUL_EXTRAS}`;
  }
  if (ageRange === '6-8') {
    return `${base}\n\n${CORE_COLORABILITY_RULES}`;
  }
  return base;
}
```

- [ ] **Step 4: Run the tests and verify they pass**

Run: `pnpm test -- tests/brand/brand.test.ts`

Expected: all tests under `getInteriorLineArtBlock` pass, plus all existing brand tests still pass.

- [ ] **Step 5: Commit**

```bash
git add src/brand/brand.ts tests/brand/brand.test.ts
git commit -m "$(cat <<'EOF'
feat(brand): getInteriorLineArtBlock for colorable interior line-art

Tier-gated: 4-6 gets base + CORE colorability + PLAYFUL extras;
6-8 gets base + CORE colorability; 8-12 is a pass-through of the
base brand block. Consumed by theme-generator and coloring-generator
in follow-up commits.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: Add `getBorderLayoutRules()` to brand.ts

**Files:**
- Modify: `src/brand/brand.ts` — add `getBorderLayoutRules` export at the end of the file.
- Test: `tests/brand/brand.test.ts` — add a new `describe('getBorderLayoutRules', ...)` block.

- [ ] **Step 1: Write the failing tests**

Append this block to the end of `tests/brand/brand.test.ts`:

```typescript
describe('getBorderLayoutRules', () => {
  it('uses 18–22% character size for 4-6 (large enough for small hands to color)', () => {
    const rules = getBorderLayoutRules('4-6');
    expect(rules).toMatch(/18[–-]22%/);
    expect(rules).toMatch(/LARGE ENOUGH TO COLOR/);
  });

  it('keeps the existing ~15% small-and-delicate rule for 6-8', () => {
    const rules = getBorderLayoutRules('6-8');
    expect(rules).toMatch(/~15%/);
    expect(rules).toMatch(/SMALL AND DELICATE/);
    expect(rules).not.toMatch(/18[–-]22%/);
  });

  it('keeps the existing ~15% small-and-delicate rule for 8-12', () => {
    const rules = getBorderLayoutRules('8-12');
    expect(rules).toMatch(/~15%/);
    expect(rules).toMatch(/SMALL AND DELICATE/);
    expect(rules).not.toMatch(/18[–-]22%/);
  });

  it('always enforces the central 75% × 80% safety zone across tiers', () => {
    for (const tier of ['4-6', '6-8', '8-12'] as const) {
      expect(getBorderLayoutRules(tier)).toMatch(/75% × 80%/);
    }
  });
});
```

Update the test-file import to include `getBorderLayoutRules`:

```typescript
import {
  BRAND_PALETTE,
  getPaletteSubset,
  getPaletteHexList,
  getTierCues,
  getBrandBlock,
  getInteriorLineArtBlock,
  getBorderLayoutRules,
  getCoverBrandBlock,
  getCoverTitleColor,
} from '../../src/brand/brand.js';
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm test -- tests/brand/brand.test.ts`

Expected: 4 new failing tests under `getBorderLayoutRules` with "getBorderLayoutRules is not defined".

- [ ] **Step 3: Implement `getBorderLayoutRules` in brand.ts**

Append the following to the end of `src/brand/brand.ts` (after `getInteriorLineArtBlock`):

```typescript
// Layout guidance for puzzle-border-frame prompts. Tier-gated so the youngest
// tier gets characters large enough for small hands to color comfortably.
export function getBorderLayoutRules(ageRange: AgeRange): string {
  const intro = `Layout — IMPORTANT: This image is a frame for a puzzle. After you draw it, an OPAQUE puzzle illustration 75% wide by 80% tall will be PASTED OVER THE CENTER of your image. Anything you draw inside that center zone will be COMPLETELY HIDDEN in the final book.
  • Keep a generous PURE WHITE safety zone covering the central 75% × 80% of the page — no lines, no elements, no decoration anywhere inside it.
  • EVERY character, prop, and decoration must live in a NARROW 12–15% border strip along the top, bottom, left, right, and the four corners.`;

  const tail = `  • DO NOT draw large characters that sprawl into the middle half of the page — they will be hidden by the puzzle. If a scene implies a big creature, draw just its head peeking in from a corner.`;

  if (ageRange === '4-6') {
    return `${intro}
  • Draw characters LARGE ENOUGH TO COLOR: each character or prop should be roughly 18–22% of the page height — readable as a colorable character, not lost as a tiny decoration.
${tail}
  • The border is the only visible canvas. Make it warm and inviting with a handful of generous colorable shapes rather than packed with tiny fillers.`;
  }

  return `${intro}
  • Draw characters SMALL AND DELICATE: each character or prop should be no larger than ~15% of the page height. Many small, finely drawn elements at the borders look better than a few large ones that overflow toward the center.
${tail}
  • The border is the only visible canvas. Make it rich with small, fine details that frame the empty center; do not let any single element dominate.`;
}
```

- [ ] **Step 4: Run the tests and verify they pass**

Run: `pnpm test -- tests/brand/brand.test.ts`

Expected: all tests under `getBorderLayoutRules` pass, plus all existing brand tests still pass.

- [ ] **Step 5: Commit**

```bash
git add src/brand/brand.ts tests/brand/brand.test.ts
git commit -m "$(cat <<'EOF'
feat(brand): tier-gated getBorderLayoutRules

4-6 gets a "LARGE ENOUGH TO COLOR" variant (18-22% page height
characters, fewer generous shapes); 6-8 and 8-12 keep the existing
"SMALL AND DELICATE" rules. Consumed by theme-generator next.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: Wire `theme-generator.ts` to use the new helpers

**Files:**
- Modify: `src/generators/theme-generator.ts` — swap imports, remove the module-level `BORDER_LAYOUT_RULES` const, and switch `buildImagePrompt` to call the tier-gated helpers.

No new tests here: `theme-generator.ts` has no unit tests today, and the new behavior is covered by the tests on the brand.ts helpers. Visual validation is covered in Task 5.

- [ ] **Step 1: Update the brand import**

In `src/generators/theme-generator.ts`, change the existing import line:

```typescript
import { getBrandBlock } from '../brand/brand.js';
```

to:

```typescript
import { getInteriorLineArtBlock, getBorderLayoutRules } from '../brand/brand.js';
```

- [ ] **Step 2: Remove the module-level `BORDER_LAYOUT_RULES` const**

Delete the entire `const BORDER_LAYOUT_RULES = ...;` block (currently lines 17–30 of `theme-generator.ts`). It looks like:

```typescript
const BORDER_LAYOUT_RULES = `Layout — IMPORTANT: This image is a frame for a puzzle. After you draw it, an OPAQUE puzzle \
illustration 75% wide by 80% tall will be PASTED OVER THE CENTER of your image. Anything you draw \
inside that center zone will be COMPLETELY HIDDEN in the final book.
  • Keep a generous PURE WHITE safety zone covering the central 75% × 80% of the page — no lines, \
no elements, no decoration anywhere inside it.
  • EVERY character, prop, and decoration must live in a NARROW 12–15% border strip along the top, \
bottom, left, right, and the four corners.
  • Draw characters SMALL AND DELICATE: each character or prop should be no larger than ~15% of \
the page height. Many small, finely drawn elements at the borders look better than a few large \
ones that overflow toward the center.
  • DO NOT draw large characters that sprawl into the middle half of the page — they will be \
hidden by the puzzle. If a scene implies a big creature, draw just its head peeking in from a corner.
  • The border is the only visible canvas. Make it rich with small, fine details that frame the \
empty center; do not let any single element dominate.`;
```

(Remove it entirely — the equivalent content now lives inside `getBorderLayoutRules` in `brand.ts`.)

- [ ] **Step 3: Update `buildImagePrompt` to use the new helpers**

Replace the existing `buildImagePrompt` function body. The current function reads:

```typescript
function buildImagePrompt(bible: StoryBible, scene: string): string {
  return `${getBrandBlock(bible.age_range)}

${BORDER_LAYOUT_RULES}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this page (place every character small and delicate inside the narrow 12–15% outer border strip; the central 75% × 80% must stay pure white): ${scene}`;
}
```

Change to:

```typescript
function buildImagePrompt(bible: StoryBible, scene: string): string {
  return `${getInteriorLineArtBlock(bible.age_range)}

${getBorderLayoutRules(bible.age_range)}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this page (place every character inside the narrow 12–15% outer border strip; the central 75% × 80% must stay pure white): ${scene}`;
}
```

Note: the word "small and delicate" is removed from the scene instruction line because it now contradicts the 4–6 tier's "LARGE ENOUGH TO COLOR" guidance from `getBorderLayoutRules`. The per-tier size rule inside the layout rules block is now the single source of truth.

- [ ] **Step 4: Run the full test suite**

Run: `pnpm test`

Expected: all 238+ tests pass. The test count is up because Task 1 and Task 2 added new tests.

- [ ] **Step 5: Verify the file type-checks and builds**

Run: `pnpm build`

Expected: clean build, no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add src/generators/theme-generator.ts
git commit -m "$(cat <<'EOF'
feat(theme-generator): colorable border frames via tier-gated helpers

Drop the module-level BORDER_LAYOUT_RULES in favor of
getBorderLayoutRules(ageRange) and swap getBrandBlock for
getInteriorLineArtBlock so the 4-6 and 6-8 tiers get colorability
rules and 4-6 gets the larger colorable character size.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: Wire `coloring-generator.ts` to use `getInteriorLineArtBlock`

**Files:**
- Modify: `src/generators/coloring-generator.ts` — swap the single `getBrandBlock` call for `getInteriorLineArtBlock`.

No layout change here: `FULL_PAGE_LAYOUT_RULES` stays as-is (not tier-gated — full-page coloring pages are always "fill the page"). No new tests.

- [ ] **Step 1: Update the brand import**

In `src/generators/coloring-generator.ts`, change:

```typescript
import { getBrandBlock } from '../brand/brand.js';
```

to:

```typescript
import { getInteriorLineArtBlock } from '../brand/brand.js';
```

- [ ] **Step 2: Update `buildColoringPrompt` to call the new helper**

The current `buildColoringPrompt` reads:

```typescript
function buildColoringPrompt(bible: StoryBible, sceneIdx: number): string {
  const scene = bible.beats[sceneIdx % bible.beats.length]?.scene ?? bible.cover.scene;
  return `${getBrandBlock(bible.age_range)}

${FULL_PAGE_LAYOUT_RULES}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this coloring page (full page, large shapes, no text): ${scene}`;
}
```

Change to:

```typescript
function buildColoringPrompt(bible: StoryBible, sceneIdx: number): string {
  const scene = bible.beats[sceneIdx % bible.beats.length]?.scene ?? bible.cover.scene;
  return `${getInteriorLineArtBlock(bible.age_range)}

${FULL_PAGE_LAYOUT_RULES}

Recurring characters (form only, drawn as hollow outlines):
${formatCastSilhouettes(bible)}

Scene for this coloring page (full page, large shapes, no text): ${scene}`;
}
```

- [ ] **Step 3: Run the full test suite**

Run: `pnpm test`

Expected: all tests pass.

- [ ] **Step 4: Verify the file type-checks and builds**

Run: `pnpm build`

Expected: clean build, no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/generators/coloring-generator.ts
git commit -m "$(cat <<'EOF'
feat(coloring-generator): colorable full-page line-art via tier-gated block

Swap getBrandBlock for getInteriorLineArtBlock so 4-6 coloring pages
get CORE + PLAYFUL rules and 6-8 coloring pages get CORE colorability.
8-12 is a pass-through, matching the spec.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: Manual visual validation

**Files:** None modified. This task generates fresh images and confirms acceptance criteria by eyeballing them.

**Cost note:** This task calls the image API (OpenAI). Expect a handful of dollars in API spend for a full regeneration (the `cats` theme typically has ~50 background beats). Skip this task if the user only wants the code change; it is intended as the proof that the prompt actually produces colorable output.

The CLI has no standalone `theme` or `coloring` subcommand — generation happens through `create`, which regenerates whatever is missing (or, with `--force`, everything). For each validation below, `--force` is required to overwrite the existing cached assets. A full `create` run also builds the PDF and cover; that's extra work but unavoidable with the current CLI.

- [ ] **Step 1: Regenerate `cats` backgrounds + 3 coloring pages (4–6 tier)**

Run:

```bash
pnpm dev create --theme cats --coloring-count 3 --force
```

This regenerates `themes/cats/backgrounds/*.png`, `themes/cats/coloring/*.png`, and also rebuilds the book PDF and cover (a necessary side effect of the `create` command). The output PDFs can be ignored for this task.

Expected: fresh PNGs in `themes/cats/backgrounds/` (count matches `--count`'s default +2 = 52) and in `themes/cats/coloring/` (3 files).

- [ ] **Step 2: Inspect 4–6 output against the spec's acceptance criteria**

Open `themes/cats/backgrounds/*.png` and `themes/cats/coloring/*.png` in a viewer. For each page, confirm:

1. No solid-black decorative shapes (triangles, plants, hats, ears, stripes). Solid ink only on eye pupils and one small nose dot.
2. Every enclosed region is wide enough for a crayon to fill (no hairline stripes or ink-filled slivers).
3. Each border frame has roughly 15–25 distinct elements, not 40+.
4. Corner characters read as small colorable characters (~18–22% page height).
5. Whimsical Folk feel is preserved — recognizable brand.

If any criterion fails across a majority of pages, report which criterion and on which PNG. Stop here and flag for a follow-up prompt iteration; do not modify the prompt silently.

- [ ] **Step 3: Regenerate a 6–8 theme and sanity-check**

Find any existing theme whose `themes/<slug>/story.yaml` has `age_range: 6-8`. Run:

```bash
pnpm dev create --theme <that-slug> --force
```

Inspect the new backgrounds. Confirm they are visibly more refined than 4–6 (fine-liner stroke, balanced character proportions, MEDIUM density per the existing `TIER_CUES`) while still being fully colorable (no solid decorative fills, no ink-filled slivers).

If no 6–8 theme exists in the repo, skip this step. The 6–8 branch is covered by the brand.ts unit tests added in Tasks 1–2; a visual check is nice-to-have, not required.

- [ ] **Step 4: Regenerate an 8–12 theme (regression check)**

Find any existing theme whose `story.yaml` has `age_range: 8-12`. Run the same `create --force` command on it and confirm the output looks visually equivalent to the pre-change version — thin strokes, low density, sparse decoration, same Whimsical Folk feel as before. This is the regression check that the pass-through branch did not accidentally change 8–12 output.

If no 8–12 theme exists, skip this step.

- [ ] **Step 5: Confirm the `cats` cover looks unchanged in style**

The cover was regenerated by Step 1 (it's part of the `create` pipeline). Open the resulting cover PDF (in the `output/` dir) and confirm the cover art looks equivalent in style to the pre-change version — still colored, still filled, still Whimsical Folk. This confirms the cover path did not accidentally pick up interior colorability rules.

- [ ] **Step 6: Commit regenerated images (optional)**

If the regenerated images are acceptable and the user wants to check them into git, stage and commit them:

```bash
git add themes/cats/backgrounds themes/cats/coloring
git commit -m "$(cat <<'EOF'
chore(themes): regenerate cats assets with new colorable prompt

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

Otherwise, leave the regenerated PNGs unstaged — the user may want to iterate on the prompt before committing assets.

---

## Verification checklist

After all tasks are complete:

- [ ] `pnpm test` passes (existing 238 + ~8 new tests).
- [ ] `pnpm build` passes.
- [ ] `src/generators/cover-generator.ts` is unchanged (`git diff` shows no modifications).
- [ ] `src/brand/brand.ts` exports `getInteriorLineArtBlock` and `getBorderLayoutRules`.
- [ ] The module-level `BORDER_LAYOUT_RULES` constant no longer exists in `theme-generator.ts`.
- [ ] Task 5 visual validation produced colorable output for the `cats` theme, or was explicitly skipped.

# Colorable Interior Line-Art

**Date:** 2026-04-17
**Status:** Draft (pending user review)
**Scope:** Tighten AI prompts for interior B&W line-art so every generated frame and full-page coloring scene is actually colorable by a child, without changing brand identity or cover output.

## 1. Problem

The current `getBrandBlock()` brand identity (Whimsical Folk — Carson Ellis / folk European) produces illustrations that are *beautiful but not colorable*. In the rendered `themes/cats/backgrounds/01.png` frame:

- Tiny decorative motifs (triangles, leaf silhouettes, berry dots, hat fills, ear-inners) are drawn as **solid black fills** — a child cannot color inside a region that is already ink.
- Density is high enough (~40+ motifs on a border frame) that much of the frame reads as a pattern rather than a set of fillable shapes.
- Some enclosed regions (e.g., thin stripes on a cat's head, the inside of a small hat) are too narrow for a crayon to fill cleanly.

The brand block today says *"NEVER fill character bodies with black or gray"* but only forbids filling **character bodies**. It is silent on decorative motifs, so the model fills them by default.

The brand spec itself is fine — the fix is in prompt enforcement, scoped to the B&W interior.

## 2. Goal

Every interior line-art page produced by `theme-generator.ts` (border frames) and `coloring-generator.ts` (full-page coloring pages) must:

1. Preserve the Whimsical Folk DNA defined in `docs/superpowers/specs/2026-04-16-brand-design-and-prompt-strategy.md`.
2. Be fully colorable by a child — every visible shape is a hollow outline, every enclosed region is large enough for a crayon, solid ink is reserved for a few named exceptions only.
3. Leave the cover generator's prompt and output unchanged. Covers are *already colored* at generation time; coloring-book rules do not apply.

## 3. Approach — `getInteriorLineArtBlock()`

Introduce a second brand-block variant in `src/brand/brand.ts`, layered on top of `getBrandBlock()`:

```
getBrandBlock(ageRange)                → base Whimsical Folk identity (unchanged)
getInteriorLineArtBlock(ageRange)      → base + colorability rules     (NEW)
getCoverBrandBlock(ageRange)           → base + color palette + cover composition (unchanged)
```

Why a new function instead of tightening the base:

- `getCoverBrandBlock()` composes `getBrandBlock()`. Tightening the base would bleed colorability constraints into cover prompts where they are meaningless and potentially counter-productive ("no solid fills" on a cover that *is* colored).
- Clean separation means a future cover prompt adjustment never risks breaking interior-art colorability, and vice versa.
- The base `getBrandBlock()` stays a pure style statement. `getInteriorLineArtBlock()` is explicit about its purpose ("the child colors this page").

### 3.1 Call sites

| File | Current call | New call |
|------|--------------|----------|
| `src/generators/theme-generator.ts` — `buildImagePrompt()` | `getBrandBlock(bible.age_range)` | `getInteriorLineArtBlock(bible.age_range)` |
| `src/generators/coloring-generator.ts` — `buildColoringPrompt()` | `getBrandBlock(bible.age_range)` | `getInteriorLineArtBlock(bible.age_range)` |
| `src/generators/cover-generator.ts` — `buildCoverPrompt()` | `getCoverBrandBlock(bible.age_range)` | (unchanged) |

Both interior call sites continue to prepend their existing layout blocks (`BORDER_LAYOUT_RULES`, `FULL_PAGE_LAYOUT_RULES`) and cast/scene lines as today. Only the style/identity block swaps.

### 3.2 The colorability rules appended to the brand block

`getInteriorLineArtBlock()` returns `getBrandBlock(ageRange)` plus this appended section:

```
COLORABILITY RULES — this page will be colored by a child:

  • HOLLOW OUTLINES ON EVERYTHING. Every decorative motif (triangles, flowers,
    leaves, plants, hats, hearts, stars, scallops, mountains, berries, chest
    patterns) is drawn as a LINE OUTLINE ONLY. No solid black shapes anywhere.
  • Solid ink is PERMITTED ONLY for: eye pupils (small filled circles) and a
    single small nose dot on characters. Nothing else is filled.
  • Every enclosed region must be wide enough for a child's crayon to fill
    without precision. Do not draw shapes, stripes, or gaps narrower than a
    child's fingernail on the printed page.
  • Element count: aim for roughly 15–25 distinct motifs on this page, well
    spaced with clear white between them. Do not crowd the page with many tiny
    fillers; each motif should feel intentional and colorable.
  • Dashed lines and small dots (as folk accents) are allowed, but the dots
    must read as small outlined circles, not filled blobs.
```

These rules intentionally override the general "small dots allowed" language in the base brand block: for interior line-art, dots are outlined circles. The base block's "NEVER fill character bodies with black or gray" is kept and extended to "NEVER fill anything except eye pupils and one nose dot."

### 3.3 Border-frame specific nudge

`theme-generator.ts`'s `BORDER_LAYOUT_RULES` already specifies a 12–15% border strip and small characters. To make characters read as *colorable characters* rather than *decoration*, adjust the character-size guidance in that block:

- Current: *"each character or prop should be no larger than ~15% of the page height"*
- New: *"each character or prop should be roughly 18–22% of the page height — large enough to be colored as a character, not so large it crosses the central safety zone."*

No other changes to `BORDER_LAYOUT_RULES` or `FULL_PAGE_LAYOUT_RULES`.

## 4. What stays the same

- `getBrandBlock()` body and signature — other callers (covers, any future usage) are unaffected.
- `getCoverBrandBlock()` — covers continue to get colored, filled output.
- Palette, tier cues, decoration-density tier rules in `TIER_CUES`.
- Brand spec document (`2026-04-16-brand-design-and-prompt-strategy.md`) — this change operationalizes it, does not amend it.
- Image post-processing pipeline (`binarizeForPrint`, resizing, threshold).
- Manifest structure, cutout geometry, theme directory layout.

## 5. Validation

The change is a prompt tweak; success is visual. After implementation:

1. Regenerate `cats` backgrounds (`theme-generator` with `--force`) and inspect `themes/cats/backgrounds/*.png` against the acceptance criteria below.
2. Generate a small `cats` coloring pack (e.g., 3 pages) via `coloring-generator` and inspect the same way.
3. Regenerate the `cats` cover and confirm it is visually unchanged in style (sanity check that the cover path didn't accidentally pick up colorability rules).

**Acceptance criteria per interior page:**

- No solid-black decorative shapes (motifs, plants, hats, ears, stripes). Solid ink only on eye pupils / nose dot.
- Every visible enclosed region is wide enough for a crayon to fill (no hairline stripes or ink-filled slivers).
- Frame has roughly 15–25 distinct elements, not 40+ tiny ones.
- Characters in corners of border frames read as small colorable characters (~20% page height), not as part of the pattern.
- Whimsical Folk feel preserved — recognizably the same brand, not a different style.

Visual acceptance is manual (eyeball the output). The only automated coverage is the small brand-block unit test described in §6.

## 6. Unit-test updates

The existing tests for `brand.ts` assert the shape of `getBrandBlock()` / `getCoverBrandBlock()`. We add a parallel test for `getInteriorLineArtBlock()`:

- Returns a string containing every `getBrandBlock()` line (i.e., properly composed on top).
- Contains the string `COLORABILITY RULES`.
- Varies by age tier in the same way `getBrandBlock()` does (stroke weight appears in the output).

No test changes for theme-generator / coloring-generator beyond swapping the mocked brand-block output where applicable.

## 7. Out of scope

- Any change to cover generation, palette, or cover composition.
- Changes to the story-bible schema or `story-generator.ts`.
- Changes to `svg-composer.ts`, page template, or PDF composition.
- New puzzle engines, new themes, new age tiers.
- Post-processing (e.g., auto-hollowing filled shapes in sharp) — relying on the prompt is sufficient.
- Prompt A/B testing or per-theme prompt overrides.

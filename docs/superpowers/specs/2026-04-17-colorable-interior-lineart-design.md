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

Coloring is most playful for the youngest kids and tapers as they grow. By the 8–12 tier they are focused on solving the puzzle, not coloring the frame around it. The brand spec already reflects this with thinner strokes and lower decoration density per tier. This design layers that with age-appropriate colorability:

- **4–6:** fully colorable and playful — big hollow shapes, chunky characters, low element count, generous white space.
- **6–8:** still colorable but more refined — the same hollow-outline discipline, but no forced element-count cap or character-size bump. The brand's MEDIUM density + fine-liner stroke already provides the "less playful" look.
- **8–12:** no coloring rules. The frame is decorative around the puzzle; the kid is solving it, not coloring it. Current behavior.

Every interior line-art page produced by `theme-generator.ts` (border frames) and `coloring-generator.ts` (full-page coloring pages) must:

1. Preserve the Whimsical Folk DNA defined in `docs/superpowers/specs/2026-04-16-brand-design-and-prompt-strategy.md`.
2. **For the 4–6 and 6–8 tiers:** be colorable by a child — every visible shape is a hollow outline, every enclosed region is large enough for a crayon, solid ink is reserved for a few named exceptions only.
3. **For the 4–6 tier only:** additionally follow playful rules — low element count and larger corner characters.
4. **For the 8–12 tier:** behave exactly as today.
5. Leave the cover generator's prompt and output unchanged. Covers are *already colored* at generation time; coloring-book rules do not apply.

## 3. Approach — `getInteriorLineArtBlock()`

Introduce a second brand-block variant in `src/brand/brand.ts`, layered on top of `getBrandBlock()`:

```
getBrandBlock(ageRange)                → base Whimsical Folk identity (unchanged)
getInteriorLineArtBlock(ageRange)      → tier-gated: base + core colorability + playful extras (4–6) / base + core colorability (6–8) / pass-through (8–12) (NEW)
getCoverBrandBlock(ageRange)           → base + color palette + cover composition (unchanged)
```

Pseudocode:

```
getInteriorLineArtBlock(ageRange) =
  switch (ageRange) {
    case '4-6':  return getBrandBlock('4-6')  + CORE_COLORABILITY_RULES + PLAYFUL_EXTRAS
    case '6-8':  return getBrandBlock('6-8')  + CORE_COLORABILITY_RULES
    case '8-12': return getBrandBlock('8-12')                                             // pass-through
  }
```

Why a new function instead of tightening the base:

- `getCoverBrandBlock()` composes `getBrandBlock()`. Tightening the base would bleed colorability constraints into cover prompts where they are meaningless and potentially counter-productive ("no solid fills" on a cover that *is* colored).
- Clean separation means a future cover prompt adjustment never risks breaking interior-art colorability, and vice versa.
- The base `getBrandBlock()` stays a pure style statement. `getInteriorLineArtBlock()` is explicit about its purpose ("interior line-art a child will color, calibrated to the age tier").
- Gating lives inside the function so callers (`theme-generator`, `coloring-generator`) never branch on age. They call one function; it resolves the right rules by tier.

### 3.1 Call sites

| File | Current call | New call |
|------|--------------|----------|
| `src/generators/theme-generator.ts` — `buildImagePrompt()` | `getBrandBlock(bible.age_range)` | `getInteriorLineArtBlock(bible.age_range)` |
| `src/generators/coloring-generator.ts` — `buildColoringPrompt()` | `getBrandBlock(bible.age_range)` | `getInteriorLineArtBlock(bible.age_range)` |
| `src/generators/cover-generator.ts` — `buildCoverPrompt()` | `getCoverBrandBlock(bible.age_range)` | (unchanged) |

Both interior call sites continue to prepend their existing layout blocks (`BORDER_LAYOUT_RULES`, `FULL_PAGE_LAYOUT_RULES`) and cast/scene lines as today. Only the style/identity block swaps.

### 3.2 Colorability rules

Two blocks, composed by tier as shown in the pseudocode above.

**CORE_COLORABILITY_RULES** — appended for 4–6 and 6–8:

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
  • Dashed lines and small dots (as folk accents) are allowed, but the dots
    must read as small outlined circles, not filled blobs.
```

**PLAYFUL_EXTRAS** — appended only for 4–6, after the core rules:

```
PLAYFUL RULES (youngest tier only):

  • Element count: aim for roughly 15–25 distinct motifs on this page, well
    spaced with clear white between them. Do not crowd the page with many tiny
    fillers; each motif should feel intentional and colorable.
  • Keep shapes big and generous so small hands can fill them.
```

For tiers that get the core rules, "small dots allowed" in the base brand block is intentionally overridden: dots become outlined circles. The base block's "NEVER fill character bodies with black or gray" is kept and extended to "NEVER fill anything except eye pupils and one nose dot." The 8–12 tier retains the base language as-is.

### 3.3 Border-frame character size (4–6 only)

`theme-generator.ts`'s `BORDER_LAYOUT_RULES` currently specifies *"each character or prop should be no larger than ~15% of the page height"* regardless of tier. For 4–6 frames we want characters that read as colorable characters, not tiny decorations. For 6–8 the ~15% guidance already matches the "refined, balanced" brand feel — 6–8 kids can still color characters at that size, it's just more crayon-tip precision than fist-fill. For 8–12 the current guidance is fine.

Implementation: turn `BORDER_LAYOUT_RULES` into a tiny helper `getBorderLayoutRules(ageRange)` that returns:

- **4–6:** *"each character or prop should be roughly 18–22% of the page height — large enough to be colored as a character, not so large it crosses the central safety zone."*
- **6–8 and 8–12:** current rules, unchanged.

No other changes to the layout blocks or to `FULL_PAGE_LAYOUT_RULES`.

## 4. What stays the same

- `getBrandBlock()` body and signature — other callers (covers, any future usage) are unaffected.
- `getCoverBrandBlock()` — covers continue to get colored, filled output.
- Palette, tier cues, decoration-density tier rules in `TIER_CUES`.
- Brand spec document (`2026-04-16-brand-design-and-prompt-strategy.md`) — this change operationalizes it, does not amend it.
- Image post-processing pipeline (`binarizeForPrint`, resizing, threshold).
- Manifest structure, cutout geometry, theme directory layout.

## 5. Validation

The change is a prompt tweak; success is visual. After implementation:

1. Regenerate `cats` backgrounds (4–6 tier, `theme-generator` with `--force`) and a 3-page coloring pack; inspect against the 4–6 acceptance criteria below.
2. Generate a 6–8 theme (e.g., a new test theme or an existing one retargeted) and inspect against the 6–8 acceptance criteria — the frame should be less playful but still fully colorable.
3. Regenerate an 8–12 theme's backgrounds and confirm the output is visually unchanged from today — this is the regression check that the oldest tier is not affected.
4. Regenerate the `cats` cover and confirm it is visually unchanged in style (sanity check that the cover path didn't accidentally pick up colorability rules).

**Acceptance criteria for a 4–6 interior page:**

- No solid-black decorative shapes (motifs, plants, hats, ears, stripes). Solid ink only on eye pupils / nose dot.
- Every visible enclosed region is wide enough for a crayon to fill (no hairline stripes or ink-filled slivers).
- Frame has roughly 15–25 distinct elements, not 40+ tiny ones.
- Characters in corners of border frames read as small colorable characters (~20% page height), not as part of the pattern.
- Whimsical Folk feel preserved — recognizably the same brand, not a different style.

**Acceptance criteria for a 6–8 interior page:**

- No solid-black decorative shapes. Solid ink only on eye pupils / nose dot. (Same hollow-outline rule as 4–6.)
- Every enclosed region is wide enough for a crayon to fill.
- Feel is visibly more refined than 4–6: fine-liner stroke, balanced character proportions, MEDIUM decoration density per the existing tier cues. Not as playful as 4–6, but still colorable.
- No element-count cap and no character-size bump (those are 4–6 playful extras).

**Acceptance criteria for an 8–12 interior page:**

- Visually indistinguishable from pre-change output for the same tier. (Regression check only — no new behavior here.)

Visual acceptance is manual (eyeball the output). The only automated coverage is the small brand-block unit test described in §6.

## 6. Unit-test updates

The existing tests for `brand.ts` assert the shape of `getBrandBlock()` / `getCoverBrandBlock()`. We add parallel tests for `getInteriorLineArtBlock()`:

- Tier `4-6`: contains every `getBrandBlock('4-6')` line, contains `COLORABILITY RULES`, **and** contains `PLAYFUL RULES`.
- Tier `6-8`: contains every `getBrandBlock('6-8')` line, contains `COLORABILITY RULES`, but does **not** contain `PLAYFUL RULES`.
- Tier `8-12`: equal to `getBrandBlock('8-12')` exactly (pass-through); contains neither `COLORABILITY RULES` nor `PLAYFUL RULES`.
- Stroke-weight phrase for the given tier appears in the output (same invariant as `getBrandBlock`).

Similarly for `getBorderLayoutRules(ageRange)`:

- Tier `4-6`: mentions `18` and `22` (the new character-size range).
- Tiers `6-8` and `8-12`: mention `15` (the current character-size cap), not `18–22`.

No test changes for theme-generator / coloring-generator beyond swapping the mocked brand-block output where applicable.

## 7. Out of scope

- Any change to cover generation, palette, or cover composition.
- Changes to the story-bible schema or `story-generator.ts`.
- Changes to `svg-composer.ts`, page template, or PDF composition.
- New puzzle engines, new themes, new age tiers.
- Post-processing (e.g., auto-hollowing filled shapes in sharp) — relying on the prompt is sufficient.
- Prompt A/B testing or per-theme prompt overrides.

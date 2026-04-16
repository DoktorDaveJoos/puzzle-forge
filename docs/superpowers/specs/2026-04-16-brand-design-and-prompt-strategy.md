# Brand Design & Prompt Strategy

**Date:** 2026-04-16
**Status:** Approved (pending user review of spec)
**Author:** David Joos (with Claude)

## 1. Goal

Define a single recognizable brand identity that:

- Holds across every Puzzle Forge book regardless of theme (dinos, princesses, space, sudoku, word-search…)
- Reads as **warm, cute, and pleasing** to children
- Adapts gracefully across three age tiers (4–6, 6–8, 8–12) — younger gets cuddlier, older gets more "decent" / refined
- Survives AI-generation drift, by combining AI-generated themed art with deterministic SVG brand anchors

The brand must also be **enforceable in prompts**, not just aspirational. Every existing AI prompt is restructured around a shared "brand block" so that what comes out of the image model is recognizably ours, not just generically "kid-friendly."

## 2. Brand Identity

### 2.1 Style Direction — Whimsical Folk

Decorative, slightly retro Scandinavian feel. Mix of geometric and organic shapes. Doodle-rich borders. Stylized animals with simple geometric body construction. Detailed enough that older kids feel respected; warm enough that younger kids feel hugged.

**Anchors:** Carson Ellis · Klaus Haapaniemi · Blexbolex · vintage European folk children's books.

### 2.2 Three-Tier Warmth System

The same brand DNA, dialed across a single warmth axis:

| Tier  | Calibration       | Character anatomy                          | Line weight | Decoration density | Babyish cues                                     |
|-------|-------------------|--------------------------------------------|-------------|--------------------|--------------------------------------------------|
| 4–6   | **C1 Cuddly Warm**| chubby, big round head, big black-dot eyes | ~3.0 px     | high               | rosy cheek dots · belly hearts · scallop borders |
| 6–8   | **C2 Friendly Folk**| balanced, slightly geometric, medium eyes| ~2.4 px     | medium             | none of the above; chest patterns + folk motifs |
| 8–12  | **C3 Refined Folk**| lean, angular, minimal facial features     | ~1.8 px     | sparse, minimalist | none; single dot/line accents only              |

**The shared DNA across all three tiers:**

- Folk-style stylized animals (not realistic, not pure cartoon)
- Black ink line-art interior on cream-white paper
- The P1 palette (see 2.3)
- The 3 signature elements (see 2.4) — these are tier-invariant
- Decorative motifs drawn from the same vocabulary (dots, dashes, triangles, scallops, geometric chest patterns)

### 2.3 Palette — P1 "Hearth & Honey"

Six locked colors. Within a single book, only 3–4 are used. Age tier determines the subset.

| Token   | Hex      | Role                                                |
|---------|----------|-----------------------------------------------------|
| CREAM   | `#f3ebd9`| Cover background. Always present.                  |
| HONEY   | `#e8b34c`| Warm secondary. Present in 4–6 and 6–8.            |
| PEACH   | `#e8a07a`| Soft accent. Present in 4–6 only (cheek dots etc). |
| TERRA   | `#c64b3c`| **Brand red.** Always present. Tri-dot, byline, monogram. |
| SAGE    | `#7a9d6e`| Nature accent. Present in all tiers.               |
| SLATE   | `#3d4a52`| Cool dark. Present in 6–8 and 8–12. Title text in older tiers. |

**Per-tier subset rules:**

- **4–6:** CREAM + HONEY + PEACH + TERRA + SAGE  *(no SLATE — keeps it warm)*
- **6–8:** CREAM + HONEY + TERRA + SAGE + SLATE  *(drops PEACH — less babyish)*
- **8–12:** CREAM + TERRA + SAGE + SLATE  *(drops HONEY — denser, more dramatic)*

TERRA and CREAM appear in every book regardless of tier — this is the chromatic recognition anchor.

### 2.4 The Three Signature Recognition Elements

These are **tier-invariant** and **never AI-generated**. They are SVG composited at PDF render time so they are 100% identical on every book.

#### 1. Tri-dot motif (`▪ ▪ ▪`)

- Three small filled squares or dots, evenly spaced
- Always TERRA color on cover/back, pure black on B&W interior
- Appears: cover top (above title), back cover top, top-right of every interior puzzle page, between section dividers

#### 2. DJ monogram

- "DJ" in a TERRA filled circle (~36 px on cover, ~24 px on title page)
- Letters in CREAM, serif (matches title font)
- Appears: bottom-left of every back cover, optionally on the interior title page
- This is the personal author colophon — the recognition anchor that survives even if a cover gets visually adventurous

#### 3. Corner brackets

- Minimalist L-shaped corner marks framing every puzzle on every interior page
- Pure black ink, ~3 px stroke, ~18 px arm length
- Frames the puzzle area independently of any AI-generated themed border

### 2.5 Typography

All free, KDP-safe Google Fonts:

| Role                              | Font                | Notes                                                  |
|-----------------------------------|---------------------|--------------------------------------------------------|
| Cover title, interior section heads, page numbers | **Fraunces** (or Recoleta) | Warm slab-y serif with personality                     |
| Byline, age tag, instructions, UI labels | **Inter** (or Work Sans) | Clean geometric sans for small all-caps and labels     |
| Body / blurb                      | **Fraunces** smaller weight | Same serif as title, keeps consistency                 |

Cover title in TERRA for younger tiers, SLATE for older — small but real signal of growing up.

### 2.6 Cover Layout (locked structure)

Every front cover, in order top → bottom:

1. **Optional tagline** — small all-caps Inter, TERRA, language-matched ("Mit Liebe gemacht" / "Made with love")
2. **Tri-dot motif** — TERRA, centered
3. **Title** — Fraunces serif, 2–3 lines, centered. Color = TERRA (4–6) or SLATE (6–8, 8–12)
4. **Age tag** — small all-caps Inter, SAGE ("AGES 4–6")
5. **Themed art** — fills the lower 50–60% of cover. AI-generated. Uses the tier's palette subset.
6. **Byline** — "DAVID JOOS" all-caps Inter, TERRA

Every back cover:

- Tri-dot top-left
- Blurb in Fraunces serif
- Optional features box, TERRA-bordered
- DJ monogram bottom-left + tiny meta line bottom-right

### 2.7 Interior Page (locked structure)

Every puzzle page:

- Page header: section name + puzzle index (TERRA equivalent → black) on the left, tri-dot top-right
- AI-generated themed border in the outer 12–15% strip (existing prompt handles this)
- Corner brackets framing the puzzle area (SVG overlay, black)
- Centered page number in Fraunces, "— 14 —" style

## 3. The "Brand Block" — How Prompts Enforce the Brand

### 3.1 The core idea

Today, each AI prompt re-states style guidance from scratch and lets Gemini's per-book story bible drift the visual direction. Going forward:

- **One single source of truth** — a `BRAND_BLOCK` string built from a typed config — is injected at the *top* of every image-generation prompt
- The book's age tier deterministically picks the C1/C2/C3 sub-block
- The story bible is told to *respect* the brand, not invent it; it gets less creative latitude on visual direction and more on narrative
- The 3 signature elements are stripped out of prompts entirely and added at SVG composite time

### 3.2 The brand-block structure

```
BRAND IDENTITY — must be respected in every illustration:

Style: Whimsical Folk — stylized animals, slightly geometric body construction,
decorative folk motifs (dots, dashes, triangles, scallops, geometric chest patterns).
Echoes Carson Ellis and vintage European folk children's books.

Line quality: HOLLOW BLACK OUTLINES on PURE WHITE. Smooth, confident strokes.
Stroke weight: {tier_stroke_weight}. NEVER fill character bodies with black or gray.

Character anatomy: {tier_character_rules}

Decoration density: {tier_decoration_density}

Allowed decorative motifs: small dots, dashed lines, triangles, scallops, simple
geometric chest/border patterns, small flowers (3–5 petals max), small mountains.
NEVER use: hearts (4–6 only), realistic textures, crosshatching, shading, gradients.

NO TEXT. NO LETTERS. NO NUMBERS.
```

Three slots vary by tier:

| Slot                    | 4–6 (C1)                                                                                  | 6–8 (C2)                                                                | 8–12 (C3)                                                       |
|-------------------------|-------------------------------------------------------------------------------------------|-------------------------------------------------------------------------|-----------------------------------------------------------------|
| `tier_stroke_weight`    | thick, chunky and confident (think felt-tip marker)                                      | medium, balanced (think fine-liner pen)                                 | thin, fine and elegant (think technical pen)                     |
| `tier_character_rules`  | chubby, big round heads, oversized round eyes, rosy-cheek dots, occasional belly hearts | balanced proportions, medium eyes, no rosy cheeks, no hearts            | lean angular bodies, minimal facial features (line eyes), no babyish cues |
| `tier_decoration_density`| HIGH — many small motifs scattered, scalloped borders, dotted lines, small flowers      | MEDIUM — folk patterns, dashed lines, triangle motifs, occasional flowers | LOW — single-dot or thin-line accents only, lots of empty space  |

### 3.3 Cover-prompt brand block extension

Cover prompts get the brand block PLUS color rules:

```
Color palette — use ONLY these named colors, no others:
{tier_palette_list}    # e.g. for 4–6: "cream #f3ebd9, honey #e8b34c, peach #e8a07a, terra #c64b3c, sage #7a9d6e"
Background of the illustration must be CREAM #f3ebd9.
Use TERRA #c64b3c as the dominant character color.
Composition: leave the upper 35% as a calmer area where the cover title will be placed —
the AI does NOT draw the title; the PDF compositor will overlay it.
```

### 3.4 Story-bible prompt — narrowed scope

The Gemini story-bible prompt currently invents `art_direction`, `palette`, and `mood`. Going forward those three fields are removed from its output schema — they come from the brand spec, not from the AI. The story bible only generates:

- `title`, `subtitle`, `premise` (narrative)
- `cast` (silhouette + color, as today)
- `beats` (per-page scene descriptions)
- `cover.scene` (only the scene description, not the visual style)

This collapses the major source of inter-book drift.

## 4. Mapping to Existing Files

| File                                      | Change                                                                                              |
|-------------------------------------------|----------------------------------------------------------------------------------------------------|
| `src/generators/story-generator.ts`       | Drop `style.art_direction` / `style.palette` / `style.mood` from the generated schema. Keep narrative + cast. |
| `src/generators/theme-generator.ts`       | Replace the inline style language with the BRAND_BLOCK. Tier resolved from book age range.           |
| `src/generators/coloring-generator.ts`    | Same — replace inline style language with BRAND_BLOCK. Use the full-page-layout variant of the block. |
| `src/generators/cover-generator.ts`       | Replace the hardcoded "ages 4-8" preamble with the tier-resolved BRAND_BLOCK + palette rules. Tell the AI to leave the upper 35% calm for title overlay. |
| `src/generators/config-generator.ts`      | Unchanged for instruction text. May add tagline strings ("Mit Liebe gemacht" / "Made with love").    |
| **NEW** `src/brand/brand.ts`              | Single source of truth: typed `BrandConfig`, `getBrandBlock(ageRange)`, `getPaletteSubset(ageRange)`, hex constants, motif vocabulary. |
| **NEW** `src/brand/overlays.ts`           | SVG snippets for tri-dot, DJ monogram, corner brackets, ready to composite into PDF pages.          |
| `src/composer/svg-composer.ts`            | Inject corner brackets around every puzzle. Inject tri-dot in page header. (Title page gets monogram.) |
| `src/pdf/page-template.ts` (or equivalent cover renderer) | Render the locked cover layout (tagline → tri-dot → title → age → art → byline) using P1 palette + Fraunces/Inter. Render back cover with monogram. |

## 5. What This Enforces vs What's Left to AI

| Element                | Source                          |
|------------------------|---------------------------------|
| Style direction        | BRAND_BLOCK (deterministic)     |
| Line weight per tier   | BRAND_BLOCK (deterministic)     |
| Palette                | BRAND_BLOCK (deterministic)     |
| Character anatomy rules| BRAND_BLOCK (deterministic)     |
| Decoration vocabulary  | BRAND_BLOCK (deterministic)     |
| Tri-dot, monogram, brackets | SVG overlay (100% deterministic, never AI) |
| Cover layout, typography | Renderer (deterministic)      |
| Themed scene content   | AI-generated, scoped by story bible |
| Cast (form + color)    | AI-generated, constrained format |
| Per-page beat narrative| AI-generated                    |

The deterministic columns are what make every book recognizable. The AI columns are what make every book different.

## 6. Out of Scope

- The actual prompt-rewrite implementation (lives in the next plan)
- Adding new puzzle engines or themes
- Building a real font-licensing solution if Fraunces/Inter aren't viable for KDP — fallback is Georgia + Helvetica which is in the mocks
- A printed-spine layout (KDP wraps automatically; not a brand-spec concern)
- A web/marketing brand (this spec is print-only; web brand can derive from it later)

## 7. Open Questions (deliberately deferred)

- Do we need a different age-tier color subset for German vs English markets? (Default: no, palette is language-agnostic.)
- Tagline: always present, optional, or per-book? (Default: optional, off unless the book config sets one.)
- Should the title page interior also carry the DJ monogram? (Default: yes, small, top-center under the title.)

These can be answered during implementation without changing the brand spec.

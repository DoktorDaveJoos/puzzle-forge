# Theming Layer — PNG Background Compositing

**Date:** 2026-04-14
**Status:** Approved
**Scope:** Add themed background illustrations to Puzzle Forge puzzle books

## Overview

Puzzle pages, title pages, and instructions pages get full-page black-and-white line-art background illustrations (coloring-book style). A fixed white cutout area reserves space for the puzzle. Images are pre-generated outside the CLI and stored as PNG asset packs in the theme directory.

## Theme Directory Structure

```
themes/<slug>/
├── manifest.yaml
└── backgrounds/
    ├── 01.png
    ├── 02.png
    └── ...
```

### Manifest Schema

```yaml
name: Dinosaurs
slug: dinosaurs
assets: {}
backgrounds:
  cutout:
    x: 20           # Left offset of cutout (% of page width)
    y: 15           # Top offset of cutout (% of page height)
    width: 60       # Cutout width (% of page width)
    height: 60      # Cutout height (% of page height)
  files:
    - backgrounds/01.png
    - backgrounds/02.png
    - backgrounds/03.png
```

- `backgrounds` section is optional and additive to existing manifest fields (`name`, `slug`, `assets`, etc.). If absent, theme has no background images (backwards compatible with `minimal`).
- `cutout` values are numbers representing percentages (e.g., 20 = 20% of page dimension).
- `files` is an ordered list of PNG paths relative to the theme directory.

## Image Spec

All background PNGs in a theme pack must conform to:

| Property | Requirement |
|----------|-------------|
| Resolution | Match trim size at 300 DPI (e.g., 8.5x11 = 2550x3300 px) |
| Style | Black line art on white background, coloring-book style, bold outlines |
| Cutout area | Center area matching the cutout percentages must be blank white |
| Text | None — the CLI adds headings and page numbers |
| Fills | No gray fills — pure black lines on white only |

Image generation (e.g., via Gemini) is a manual or scripted workflow outside the CLI. The CLI only consumes the resulting PNGs.

## Page Composition — Layer Stack

Pages are composited bottom-to-top:

| Layer | Content | Notes |
|-------|---------|-------|
| 3 | Maze SVG (+ heading, page number) | Placed inside the cutout area. Never modified by theming. |
| 2 | White cutout rectangle | Solid white div at the fixed cutout position. Guarantees puzzle readability. |
| 1 | Background PNG | Full-page line-art illustration via CSS `background-image`. |
| 0 | White page | KDP paper base. |

## Page Type Behavior

| Page Type | Gets Background? |
|-----------|-----------------|
| Title page | Yes |
| Instructions page | Yes |
| Puzzle pages | Yes |
| Solution pages | No — stay plain white |
| Notes/padding pages | No — stay plain white |

For title and instructions pages, the cutout area contains the title/subtitle/author or instruction text instead of a puzzle.

## Image Assignment

Round-robin from the `files` list:

```
backgroundImage = files[pageIndex % files.length]
```

Where `pageIndex` is the 0-based index among pages that receive backgrounds (title, instructions, puzzles — excluding solution and padding pages).

This is consistent with the existing distribution syntax (`array[index % array.length]`).

## Implementation Changes

### Files Modified

1. **`src/composer/svg-composer.ts`** — Read theme manifest. For pages with backgrounds: embed PNG, place white cutout, position puzzle SVG inside cutout.
2. **`src/pdf/page-template.ts`** — Add CSS rules for full-page background image and white cutout div positioning.
3. **`src/schemas/book-config.ts`** — Extend Zod schema to validate the `backgrounds` section of `manifest.yaml` (cutout percentages, file list).

### Files Unchanged

- All engine files (`src/engines/*`) — engines output raw SVG, know nothing about themes.
- Solution page composer — continues to render plain white grid pages.
- CLI interface — no new commands or flags needed.

### Backwards Compatibility

The `minimal` theme has no `backgrounds` section in its manifest. When `backgrounds` is absent, the composer behaves exactly as it does today — no background image, no cutout, puzzle SVG placed directly on white page.

## Minimal Theme Remains Unchanged

```yaml
# themes/minimal/manifest.yaml
name: Minimal
slug: minimal
assets: {}
```

No `backgrounds` key = no background images. Zero behavior change.

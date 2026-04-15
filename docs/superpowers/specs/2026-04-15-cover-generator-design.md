# KDP Cover Generator

**Date:** 2026-04-15
**Status:** Approved
**Scope:** Standalone script that generates a KDP-compliant cover PDF for Puzzle Forge books

## Overview

A standalone TypeScript script that reads a book YAML config, generates a full-color front cover illustration via Imagen 4 Ultra, and composites a flat cover PDF (back + spine + front) at exact KDP dimensions using Puppeteer.

## Usage

```bash
npx tsx scripts/generate-cover.ts books/mazes-kids-4-6.yaml [--force]
```

- Reads the book YAML for title, subtitle, author, page count, trim size, theme
- Generates full-color cover art via Imagen 4 Ultra
- Outputs `output/<yaml-basename>-cover.pdf`
- `--force` overwrites existing cover PDF

## Authentication

`GOOGLE_API_KEY` from environment (same as theme generator).

## KDP Cover Specifications

A KDP cover is a single flat PDF: back (left) + spine (center) + front (right).

### Dimensions

- **Bleed:** 0.125" on all four edges
- **Spine width:** `(page_count x paper_thickness) + 0.06"`
  - White paper: `paper_thickness = 0.002252`
  - Cream paper: `paper_thickness = 0.0025`
- **Total width:** bleed + back_width + spine_width + front_width + bleed
  - Where back_width = front_width = trim_width
- **Total height:** bleed + trim_height + bleed

Example for 8.5x11, 108 pages, white paper:
- Spine: `(108 x 0.002252) + 0.06 = 0.303"`
- Total width: `0.125 + 8.5 + 0.303 + 8.5 + 0.125 = 17.553"`
- Total height: `0.125 + 11 + 0.125 = 11.25"`

### Page Count Calculation

The script must count pages the same way the builder does:
- title-page: 1
- instructions: 1
- puzzle-section: count per section
- solutions: ceil(total_puzzles / 4)
- notes padding page if odd total

### Barcode Area

KDP places a barcode on the back cover. Reserve a white rectangle: 2" wide x 1.2" tall, positioned in the bottom-right of the back cover (0.25" from right edge, 0.25" from bottom edge, inside bleed).

## Cover Generation Pipeline

### Step 1: Read Book Config

Parse the YAML, count pages (same logic as builder), extract metadata (title, subtitle, author, theme, trim_size, paper_color).

### Step 2: Generate Cover Scene (Gemini Flash)

Single call to Gemini 2.5 Flash to generate:
1. A cover scene description for the front cover illustration
2. A theme-appropriate background color hex code for the back cover

**Prompt:**
```
You are designing a children's book cover for a puzzle activity book about "{theme}" 
for ages {age_range}. The book is titled "{title}".

Generate:
1. A vivid, detailed scene description for the front cover illustration. 
   It should be colorful, cheerful, eye-catching, and appeal to children and parents. 
   Feature cute {theme} characters in a fun, dynamic scene. 
   Leave space in the upper portion for the title text overlay.
2. A background color hex code for the back cover that matches the theme 
   (soft, pleasant, not too dark — the text must be readable).

Output ONLY valid JSON: {"scene": "...", "backColor": "#..."}
```

### Step 3: Generate Front Cover Art (Imagen 4 Ultra)

Single Imagen call with the scene description. **Full color** — no B&W threshold.

**Prompt:**
```
Vibrant, colorful children's book cover illustration. Professional quality, 
eye-catching and appealing. Bright cheerful colors, cute cartoon style.
No text, no letters, no numbers, no words anywhere in the image.
Leave the upper 25% of the image with a lighter/simpler area for title text overlay.

Scene: {scene_description}
```

**Settings:**
- Model: `imagen-4.0-ultra-generate-001`
- Aspect ratio: `3:4` (portrait, matches front cover proportions)
- Image size: `2K`

### Step 4: Compose Cover PDF (Puppeteer)

Build an HTML page at the exact cover dimensions and render to PDF.

**Layout:**

```
┌──────────────────┬────────┬──────────────────┐
│                  │        │                  │
│   BACK COVER     │ SPINE  │  FRONT COVER     │
│                  │        │                  │
│  {backColor} bg  │ title  │  AI art bg-image │
│                  │ (vert) │                  │
│  Blurb text      │ author │  Title overlay   │
│  (subtitle)      │ (vert) │  Subtitle        │
│                  │        │  Author (bottom) │
│  ┌────────────┐  │        │                  │
│  │ barcode    │  │        │                  │
│  │ area       │  │        │                  │
│  └────────────┘  │        │                  │
│                  │        │                  │
└──────────────────┴────────┴──────────────────┘
```

**Front cover text:**
- Title: Fredoka One, large (48-60pt), white with black text-shadow, centered horizontally, upper third
- Subtitle: Nunito, medium (20-24pt), white with black text-shadow, below title
- Author: Nunito, medium (16-18pt), white with black text-shadow, bottom center

**Spine:**
- Background: same `backColor` as back cover for visual continuity
- Text: Title + " | " + author, Nunito, small (fits spine width), dark text, rotated 90deg (reads top-to-bottom)
- Only rendered if spine width >= 0.20" (KDP requires 79+ pages for spine text)

**Back cover:**
- Solid background color from Gemini
- Blurb text: subtitle or generated tagline, Nunito, 16pt, centered, dark text
- Barcode area: white rectangle 2"x1.2", bottom-right

## Output

```
output/<yaml-basename>-cover.pdf
```

Example: `output/mazes-kids-4-6-cover.pdf`

## Error Handling

| Scenario | Behavior |
|----------|----------|
| `GOOGLE_API_KEY` missing | Fail fast |
| Scene generation fails | Fail fast |
| Image generation fails | Retry 3x with 2s delay, then fail |
| Output file exists | Abort unless `--force` |

## Progress Logging

```
📖 Loading config: books/mazes-kids-4-6.yaml
📐 Cover dimensions: 17.55" x 11.25" (spine: 0.30")
🎨 Generating cover scene...
✅ Scene generated!
🖼️  Generating front cover art...
✅ Cover art saved
📄 Composing cover PDF...
✅ Cover saved to: output/mazes-kids-4-6-cover.pdf
```

## File Structure

```
scripts/
├── generate-theme.ts    # Existing theme generator
└── generate-cover.ts    # New cover generator
```

No new files in `src/`. Uses existing KDP specs from `src/pdf/kdp-specs.ts` for trim sizes and bleed constants.

## Dependencies

No new dependencies. Uses existing: `@google/genai`, `sharp`, `puppeteer`, `yaml`, `zod`.

## Scope Boundaries

**In scope:**
- Full-color front cover art via Imagen
- Back cover with solid color, blurb, barcode area
- Spine with vertical title/author
- Exact KDP cover dimensions with bleed
- Spine width calculation from page count

**Out of scope:**
- Cover art style variations or A/B testing
- Back cover illustration
- Hardcover format (paperback only)
- Interactive cover preview

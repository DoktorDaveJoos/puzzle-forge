# Theme Pack Generator — Imagen 4 Fast + Gemini Flash

**Date:** 2026-04-14
**Status:** Approved
**Scope:** Standalone script that generates themed PNG background packs for Puzzle Forge using Google AI

## Overview

A standalone TypeScript script that generates complete theme packs (manifest + PNG backgrounds) for Puzzle Forge. It uses Gemini Flash to create a kid-safe sequential story, then Imagen 4 Fast to generate one coloring-book-style line-art PNG per story scene. The output is a ready-to-use theme directory.

## Usage

```bash
npx tsx scripts/generate-theme.ts <theme-slug> [--count N]
```

- `<theme-slug>` — theme name used as directory name (e.g., `dinosaurs`, `space`, `ocean`)
- `--count N` — number of background images to generate (default: 10)
- `--force` — overwrite existing theme directory if it exists

Examples:
```bash
npx tsx scripts/generate-theme.ts dinosaurs --count 50
npx tsx scripts/generate-theme.ts space
npx tsx scripts/generate-theme.ts ocean --count 20 --force
```

## Authentication

Reads `GOOGLE_API_KEY` from environment. Fails fast with a clear error message if missing.

Works with Google AI Studio free tier for testing (~15 requests/minute).

## Two-Step Pipeline

### Step 1: Story Generation (Gemini 2.0 Flash)

A single call to Gemini 2.0 Flash (`gemini-2.0-flash`) generates a kid-safe story broken into exactly N scene descriptions.

**Prompt template:**

```
You are a beloved children's book author. Create a joyful, playful, 
kid-safe story about "{theme}" for children ages 4-8. The story should 
have positive vibes, friendly characters, and a happy tone throughout.

Break the story into exactly {count} scenes.

For each scene, write a one-sentence visual description that an illustrator 
could draw. Focus on cute, friendly characters doing fun activities in 
cheerful settings. No scary elements, no danger, no sadness.
No text or words should appear in the illustrations.

Output ONLY a JSON array of strings, one per scene. No other text.
```

**Expected output:**
```json
[
  "A baby T-Rex hatching from a colorful egg in a cozy nest surrounded by flowers",
  "The baby T-Rex happily splashing in a puddle while butterflies fly around",
  ...
]
```

### Step 2: Image Generation (Imagen 4 Fast)

Each scene description is wrapped in a line-art prompt and sent to Imagen 4 Fast.

**Prompt template:**

```
Black and white line art coloring book page for children. Bold clean outlines, 
no shading, no gray fills, no text, no letters, no numbers. Cheerful, playful, 
friendly style with rounded shapes and happy expressions. The illustration 
fills the full page EXCEPT for a blank white rectangular area in the center 
(approximately 60% width and 60% height of the page) which must be left 
completely empty — no lines, no shapes, nothing in that center rectangle.

Scene: {scene_description}
```

**Imagen 4 Fast settings:**
- Model: `imagen-4.0-generate-001`
- Aspect ratio: `3:4` (portrait, fits standard KDP trim sizes like 8.5x11)
- Output format: PNG

## Output

The script generates a complete theme directory:

```
themes/<slug>/
├── manifest.yaml
└── backgrounds/
    ├── 01.png
    ├── 02.png
    └── ... (N files)
```

### Generated manifest.yaml

```yaml
name: <Slug capitalized>
slug: <slug>
assets: {}
backgrounds:
  cutout:
    x: 20
    y: 15
    width: 60
    height: 60
  files:
    - backgrounds/01.png
    - backgrounds/02.png
    - ... (all successfully generated files)
```

## Error Handling

| Scenario | Behavior |
|----------|----------|
| `GOOGLE_API_KEY` missing | Fail fast with clear error message |
| Story generation fails | Fail fast — no point generating images without scenes |
| Image generation fails | Retry up to 3 times with 2-second delay |
| Image fails after 3 retries | Skip, continue with remaining images |
| Some images failed | Generate manifest with only successful images, warn user (e.g., "Generated 47/50 images, 3 failed") |
| Theme directory already exists | Abort with message suggesting `--force` |
| `--force` with existing directory | Delete existing directory and regenerate |

## Progress Logging

```
🎨 Theme: dinosaurs (50 images)
🔑 Using Google AI API
📖 Generating story with 50 scenes...
✅ Story generated!
🖼️  Generating image 1/50: A baby T-Rex hatching from a colorful egg...
✅ Image 1/50 saved
🖼️  Generating image 2/50: The baby T-Rex happily splashing...
⚠️  Image 2/50 failed (attempt 1/3), retrying...
✅ Image 2/50 saved
...
📝 Writing manifest.yaml
✅ Theme pack complete: themes/dinosaurs/ (48/50 images)
```

## Dependencies

**New dev dependency:**
- `@google/genai` — Google AI SDK for Gemini Flash + Imagen 4

Installed as a dev dependency. The main CLI (`src/`) does not import it.

## File Structure

```
scripts/
└── generate-theme.ts    # Self-contained script
```

No new files in `src/`. The script writes directly to `themes/<slug>/` in the format expected by the existing theme manifest schema.

## Scope Boundaries

**In scope:**
- Story generation via Gemini Flash
- Image generation via Imagen 4 Fast
- Writing manifest.yaml and PNG files
- Retry logic and progress logging
- `--force` flag for overwriting

**Out of scope:**
- Image post-processing (resizing, DPI adjustment, cropping)
- Interactive prompt editing
- Multiple art styles (only coloring-book line art)
- Integration into the main CLI command structure

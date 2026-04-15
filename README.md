# Puzzle Forge

> One command, one YAML file → one print-ready KDP puzzle book.

Puzzle Forge is a TypeScript CLI that algorithmically generates print-ready puzzle book PDFs for Amazon KDP. Every puzzle is procedurally generated and validated as solvable — no AI in the puzzle pipeline, no manual drawing, infinite unique outputs from a single config.

AI powers the surrounding artwork via a split pipeline:

- **Google Gemini 2.5 Flash** — writes a "story bible" per theme: title, subtitle, 1–3 named protagonists (with form + color descriptions separated), shared art direction, and N sequential story beats that unfold across the book.
- **OpenAI gpt-image-1** — renders the cover (full color, cast present) and every interior border page (B&W line art, coloring-book style, scaled so characters live in a 12–15% border strip and never overlap the puzzle).

One bible drives every image prompt, so cover and interior feel like the same universe.

## Features

- **Deterministic generation** — same config + same seed produces a byte-identical PDF
- **Solvability guaranteed** — every puzzle is algorithmically verified before inclusion
- **Pluggable engines** — drop-in puzzle types via a shared `PuzzleEngine` interface
- **Swappable themes** — artwork lives in `themes/<slug>/`, puzzle SVGs are never modified
- **KDP-compliant** — trim sizes, bleed, inner margins, and even page counts follow KDP spec
- **End-to-end creation** — `create` command generates theme artwork, book config, interior PDF, and cover in one step

## Requirements

- Node.js 20+
- pnpm 10+
- For the `create` command (AI-driven generation):
  - `GOOGLE_API_KEY` — text generation via Gemini 2.5 Flash. Get one at https://aistudio.google.com/apikey
  - `OPENAI_API_KEY` — image generation via gpt-image-1. Get one at https://platform.openai.com/api-keys. Your OpenAI organization must be verified to use gpt-image-1 (one-time step at https://platform.openai.com/settings/organization/general).

The `build` command needs neither key — it only renders YAML configs and existing theme artwork into PDFs.

## Install

```bash
pnpm install
```

## Quick Start

Build the example book:

```bash
pnpm dev build books/mazes-kids-4-6.yaml
```

The output PDF lands in `output/`.

Or generate a complete themed book from scratch (story bible + theme art + config + interior + cover):

```bash
export GOOGLE_API_KEY=...
export OPENAI_API_KEY=...
pnpm dev create --theme dinosaurs --age 4-6 --count 50
```

A `--count 50` book runs ~52 gpt-image-1 calls at ~$0.19 each, so roughly **$10 per book**. A short 10-puzzle test is ~$2.50 and takes ~2–3 minutes wall clock.

## CLI

All commands run via `pnpm dev <cmd>` during development, or via the built `puzzle-forge` binary after `pnpm build`.

| Command | Purpose |
|---|---|
| `build <config.yaml>` | Build a single book PDF from a YAML config |
| `build-all <dir>` | Build every YAML config in a directory |
| `validate <config.yaml>` | Validate a config without rendering |
| `preview <engine>` | Generate one puzzle and open the SVG |
| `engines` | List available puzzle engines |
| `create --theme <slug>` | End-to-end: AI theme art + config + interior PDF + cover |

Common flags:

- `-o, --output <dir>` — output directory (default `output`)
- `--seed <n>` — override the master seed
- `--age <range>` — `4-6` \| `6-8` \| `8-12`
- `--count <n>` — number of puzzles (for `create`; default 50)
- `--background-count <n>` — number of story beats/background images (for `create`; defaults to `--count + 2` so title page, instructions, and every puzzle page get a unique beat)
- `--as <vN>` — pin a specific output version (e.g. `v3`) instead of auto-incrementing (for `build` and `create`)
- `--force` — overwrite existing story bible, theme artwork, config, and any pinned `--as` version

## Project Layout

```
puzzle-forge/
├── src/
│   ├── cli.ts                # Commander.js entry
│   ├── builder.ts            # Orchestrator: YAML → engines → composer → PDF
│   ├── engines/              # Puzzle generators (maze, …)
│   ├── composer/             # SVG layer compositing (puzzle + theme)
│   ├── pdf/                  # Puppeteer renderer + KDP specs
│   ├── themes/               # Theme manifest loader
│   ├── generators/           # AI-driven theme / config / cover generators
│   ├── schemas/              # Zod schemas for YAML validation
│   ├── solutions/            # Solution page layout
│   ├── i18n/                 # Localized strings
│   └── utils/                # Seeded PRNG, SVG helpers
├── themes/                   # Theme asset folders (manifest.yaml + artwork)
├── books/                    # Book definition YAML files
├── scripts/                  # Standalone generators (theme, cover)
├── output/                   # Generated books (gitignored)
└── tests/
```

## Output Layout

Each build lands in an **edition folder** named after the book's identifying dimensions, with versioned subfolders inside so you can iterate without overwriting earlier runs:

```
output/
└── dinosaurs_age4-6_50maze/       # edition = theme_age_counts
    ├── latest -> v2               # symlink to newest version
    ├── v1/
    │   ├── interior.pdf
    │   ├── cover.pdf
    │   └── run.json               # seed, git SHA, createdAt, config snapshot
    └── v2/
        ├── interior.pdf
        ├── cover.pdf
        └── run.json
```

- Edition slug = `<theme>_age<range>_<counts>`. Multi-engine books join sections with `+` (e.g. `space_age6-8_30maze+20wordsearch`).
- `build` and `create` auto-increment to the next free `vN` on each run. Use `--as v3` to pin a specific version; add `--force` to overwrite it.
- `run.json` captures the seed, commit SHA, and full config so any version is reproducible by re-running with the same inputs.

## How It Works

The `create` command runs a five-step pipeline:

```
1. Pre-flight story bible   (Gemini 2.5 Flash → themes/<slug>/story.yaml)
     title, subtitle, premise, cast (silhouette + color), art direction,
     N ordered beats (one per page in the story arc), cover scene + backColor

2. Theme artwork            (OpenAI gpt-image-1 → themes/<slug>/backgrounds/*.png)
     N border-frame illustrations, one per beat, resized to 2550×3300
     (300 DPI for 8.5×11") and binarized to pure B&W line art.

3. Book config              (from bible → books/<slug>.yaml)
     title/subtitle/author + content list; validated via Zod.

4. Interior PDF             (Puppeteer)
     For each puzzle section: engine.generate() → engine.validate() →
     composer.compose(puzzleSvg, themeBackground) → themed page SVG.
     Pages are cycled through beats in order, so the child walks through
     the adventure as they turn pages.

5. Cover PDF                (OpenAI gpt-image-1 → output/<edition>/<vN>/cover.pdf)
     Full-color front with the bible's cast in their color story, spine,
     back cover with bible.cover.backColor.
```

Caching: each step checks if its artifact already exists on disk and skips if so. Pass `--force` to regenerate from scratch.

The puzzle SVG layer is sacred — themes add borders, corners, and background art around it, never over it. All randomness flows from the master `seed` in the config through a seeded PRNG (`src/utils/random.ts`); `Math.random()` is banned.

## Book Config

A minimal config (`books/mazes-kids-4-6.yaml`):

```yaml
meta:
  title: "50 Labyrinthe für kleine Entdecker"
  author: "David"
  language: de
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
    text: "Finde den Weg vom Start (●) zum Ziel (★)!"
  - type: puzzle-section
    engine: maze
    count: 50
    heading: "Labyrinth"
  - type: solutions
    layout: grid
    heading: "Lösungen"
```

See `PRD.md` for the full schema including difficulty distributions, multi-engine books, and per-engine options.

## Engines

The maze engine is implemented today (Recursive Backtracking, BFS validator). The `PuzzleEngine` interface in `src/engines/engine.interface.ts` is the contract for adding more: Sudoku, Word Search, Dot-to-Dot, Math Pyramid, Number Search, Pattern Recognition, Symmetry — each documented in `PRD.md §5`.

To add an engine:

1. Implement `PuzzleEngine` in `src/engines/<name>.ts`
2. Register it in `src/engines/registry.ts`
3. Import it in `src/cli.ts` so the registration runs

Engines must call their own `validate()` before returning a puzzle, and regenerate with a new seed on failure.

## Themes

Each theme is a folder under `themes/<slug>/`:

- `story.yaml` — the pre-flight story bible (title, cast, style, beats, cover scene). Gemini-generated; hand-editable before re-running `create` without `--force` if you want to tweak character descriptions.
- `manifest.yaml` — cutout geometry and ordered list of background PNGs.
- `backgrounds/NN.png` — one image per beat, in story order.

The `minimal` theme is the fallback with no decoration; themed packs are generated on-demand via `puzzle-forge create --theme <slug>`.

## KDP Compliance

Handled in `src/pdf/kdp-specs.ts`:

- Valid trim sizes: 5×8, 5.25×8, 5.5×8.5, 6×9, 7×10, 8×10, 8.5×11 (inches)
- 0.125 in bleed on all sides when `bleed: true`
- Inner margin scales with page count (0.375 in → 0.875 in)
- Even page count enforced (blank page appended if odd)
- Fonts embedded by Puppeteer; no transparency; PDF 1.4

## Development

```bash
pnpm dev <cmd>       # Run CLI via tsx
pnpm build           # Bundle to dist/ via tsup
pnpm test            # Run Vitest suite
pnpm test:watch
```

Code style: strict TypeScript (no `any`), pure functions in engines, SVGs as template-literal strings, Zod for all external data. See `AGENTS.md` for the full house rules.

## Documentation

- `PRD.md` — full product specification and engine designs
- `AGENTS.md` — coding conventions and critical rules
- `docs/` — design notes and implementation plans

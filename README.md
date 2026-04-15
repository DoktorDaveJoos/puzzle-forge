# Puzzle Forge

> One command, one YAML file → one print-ready KDP puzzle book.

Puzzle Forge is a TypeScript CLI that algorithmically generates print-ready puzzle book PDFs for Amazon KDP. Every puzzle is procedurally generated and validated as solvable — no AI in the puzzle pipeline, no manual drawing, infinite unique outputs from a single config.

AI (Google Gemini) is used only for the surrounding artwork: generating themed background illustrations, book metadata, and covers.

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
- `GOOGLE_API_KEY` environment variable (only needed for the `create` command and AI-driven generators) — get one at https://aistudio.google.com/apikey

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

Or generate a complete themed book from scratch (theme art + config + interior + cover):

```bash
export GOOGLE_API_KEY=...
pnpm dev create --theme dinosaurs --age 4-6 --count 50
```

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
├── output/                   # Generated PDFs (gitignored)
└── tests/
```

## How It Works

```
YAML book config
  → Zod validation
  → For each puzzle section:
      engine.generate() → engine.validate() → retry-on-failure
      composer.compose(puzzleSvg, theme) → themed page SVG
  → HTML document with @page CSS for trim/bleed
  → Puppeteer page.pdf() → KDP-ready PDF
```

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

Each theme is a folder under `themes/<slug>/` with a `manifest.yaml` describing assets (borders, corners, decorations, background images, colors, fonts, word lists). The `minimal` theme is the fallback with no decoration; `dinosaurs` ships with 20 AI-generated background illustrations.

Generate new theme artwork via `puzzle-forge create --theme <slug>` or `scripts/generate-theme.ts`.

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

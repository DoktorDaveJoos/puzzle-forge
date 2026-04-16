import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { BookConfigSchema, type BookConfig, type PuzzleSection } from './schemas/book-config.js';
import { SeededRNG } from './utils/random.js';
import { getEngine } from './engines/registry.js';
import type { GeneratedPuzzle } from './engines/engine.interface.js';
import {
  composePuzzlePage,
  composeTitlePage,
  composeInstructionsPage,
  composeNotesPage,
  composeSolutionGridPage,
  composeColoringPage,
  type BackgroundInfo,
} from './composer/svg-composer.js';
import { buildSolutionPages, type SolutionEntry } from './solutions/solution-page.js';
import { buildHtmlDocument } from './pdf/page-template.js';
import { renderPdf } from './pdf/renderer.js';
import { getString } from './i18n/strings.js';
import { loadThemeManifest } from './themes/loader.js';
import { loadThemeWords } from './themes/theme-words.js';
import { loadThemeColoringImages } from './themes/coloring-images.js';
import './engines/maze.js'; // Register maze engine

// ─── loadConfig ───────────────────────────────────────────────────────────────

export function loadConfig(yamlPath: string): BookConfig {
  const raw = readFileSync(yamlPath, 'utf-8');
  const parsed = parse(raw) as unknown;
  return BookConfigSchema.parse(parsed);
}

// ─── assemblePages ────────────────────────────────────────────────────────────

export async function assemblePages(config: BookConfig): Promise<string[]> {
  const { meta, format, content, seed: configSeed } = config;

  // 1. Determine seed
  const seed = configSeed ?? Math.floor(Math.random() * 2147483647);
  console.log(`🌱 Using seed: ${seed}`);

  const masterRng = new SeededRNG(seed);

  // files[] is in beat order; cycle so the arc loops if pages exceed beats.
  const [manifest, themeWords, coloringImages] = await Promise.all([
    loadThemeManifest(config.theme),
    loadThemeWords(config.theme, meta.language),
    loadThemeColoringImages(config.theme),
  ]);
  const bgFiles = manifest.backgrounds?.files;
  const cutout = manifest.backgrounds?.cutout;
  let bgPageIndex = 0;

  if (bgFiles) {
    const bgPagesNeeded = content.reduce((n, item) => {
      if (item.type === 'title-page') return n + 1;
      if (item.type === 'instructions') return n + 1;
      if (item.type === 'puzzle-section') return n + item.count;
      return n;
    }, 0);
    if (bgFiles.length < bgPagesNeeded) {
      console.warn(
        `\u26a0\ufe0f  Theme has ${bgFiles.length} backgrounds but ${bgPagesNeeded} pages need one — beats will repeat.`,
      );
    }
  }

  function nextBackground(): BackgroundInfo | undefined {
    if (!bgFiles || !cutout) return undefined;
    const bg: BackgroundInfo = {
      imagePath: bgFiles[bgPageIndex % bgFiles.length],
      cutout,
    };
    bgPageIndex++;
    return bg;
  }

  // 2. First pass: generate all puzzles for all puzzle-sections
  interface SectionPuzzles {
    section: PuzzleSection;
    puzzles: GeneratedPuzzle[];
  }

  const sectionPuzzles: SectionPuzzles[] = [];
  let totalPuzzles = 0;

  for (const item of content) {
    if (item.type === 'puzzle-section') {
      const engine = getEngine(item.engine);
      const puzzles: GeneratedPuzzle[] = [];

      for (let i = 0; i < item.count; i++) {
        const rng = masterRng.derive(totalPuzzles + i);
        const puzzle = engine.generate({
          ageRange: meta.age_range,
          rng,
          options: item.options,
          sectionPuzzleIndex: i,
          themeContext: {
            language: meta.language,
            ...(themeWords !== undefined ? { words: themeWords } : {}),
            ...(coloringImages !== undefined ? { coloringImages } : {}),
          },
        });
        puzzles.push(puzzle);
      }

      sectionPuzzles.push({ section: item, puzzles });
      totalPuzzles += item.count;
    }
  }

  // 3. Count pages
  // - title-page: 1 page each
  // - instructions: 1 page each
  // - puzzle-section: 1 page per puzzle
  // - solutions: ceil(solvablePuzzles / 4) pages (2x2 grid)
  //   full-art puzzles (coloring pages) don't produce solutions, so they're
  //   excluded from the solutions-page count.
  const SOLUTIONS_PER_PAGE = 4;
  const SOLUTION_COLS = 2;
  const SOLUTION_ROWS = 2;

  const solvablePuzzles = sectionPuzzles.reduce(
    (n, sp) => n + sp.puzzles.filter(p => p.metadata.pageStyle !== 'full-art').length,
    0,
  );

  let pageCount = 0;
  for (const item of content) {
    if (item.type === 'title-page') pageCount += 1;
    else if (item.type === 'instructions') pageCount += 1;
    else if (item.type === 'puzzle-section') {
      pageCount += item.count;
    } else if (item.type === 'solutions') {
      pageCount += Math.ceil(solvablePuzzles / SOLUTIONS_PER_PAGE);
    }
  }

  // 4. If odd, add 1 for notes page
  const needsNotesPage = pageCount % 2 !== 0;
  const totalPageCount = needsNotesPage ? pageCount + 1 : pageCount;

  // 5. Second pass: compose all pages
  const pages: string[] = [];
  let pageNumber = 0;

  // Build a flat list of all solution entries across all sections
  const allSolutions: SolutionEntry[] = [];
  let globalPuzzleIndex = 1;

  // We need to track section index as we encounter puzzle-sections
  let sectionIdx = 0;

  for (const item of content) {
    if (item.type === 'title-page') {
      pageNumber += 1;
      pages.push(
        composeTitlePage({
          trimSize: format.trim_size,
          hasBleed: format.bleed,
          totalPageCount,
          language: meta.language,
          pageNumber,
          title: meta.title,
          subtitle: meta.subtitle,
          author: meta.author,
          background: nextBackground(),
        }),
      );
    } else if (item.type === 'instructions') {
      pageNumber += 1;
      pages.push(
        composeInstructionsPage({
          trimSize: format.trim_size,
          hasBleed: format.bleed,
          totalPageCount,
          language: meta.language,
          pageNumber,
          text: item.text,
          background: nextBackground(),
        }),
      );
    } else if (item.type === 'puzzle-section') {
      const { puzzles } = sectionPuzzles[sectionIdx]!;
      const heading = item.heading ?? getString(meta.language, 'puzzleNumber');

      for (const puzzle of puzzles) {
        pageNumber += 1;
        const isFullArt = puzzle.metadata.pageStyle === 'full-art';

        if (isFullArt) {
          pages.push(
            composeColoringPage({
              trimSize: format.trim_size,
              hasBleed: format.bleed,
              totalPageCount,
              language: meta.language,
              pageNumber,
              puzzleSvg: puzzle.puzzleSvg,
            }),
          );
        } else {
          pages.push(
            composePuzzlePage({
              trimSize: format.trim_size,
              hasBleed: format.bleed,
              totalPageCount,
              language: meta.language,
              pageNumber,
              puzzleSvg: puzzle.puzzleSvg,
              heading,
              puzzleIndex: globalPuzzleIndex,
              background: nextBackground(),
            }),
          );
        }

        if (!isFullArt) {
          allSolutions.push({
            svg: puzzle.solutionSvg,
            puzzleNumber: globalPuzzleIndex,
            layout: puzzle.metadata.solutionLayout,
          });
        }
        globalPuzzleIndex += 1;
      }

      sectionIdx += 1;
    } else if (item.type === 'solutions') {
      const solutionBatches = buildSolutionPages(allSolutions, {
        cols: SOLUTION_COLS,
        rows: SOLUTION_ROWS,
      });

      for (const batch of solutionBatches) {
        pageNumber += 1;
        pages.push(
          composeSolutionGridPage({
            trimSize: format.trim_size,
            hasBleed: format.bleed,
            totalPageCount,
            language: meta.language,
            pageNumber,
            cols: batch.cols,
            rows: batch.rows,
            cells: batch.entries.map(entry => ({
              puzzleNumber: entry.puzzleNumber,
              solutionSvg: entry.svg,
            })),
          }),
        );
      }
    }
  }

  // 6. If odd pages, append notes page
  if (needsNotesPage) {
    pageNumber += 1;
    pages.push(
      composeNotesPage({
        trimSize: format.trim_size,
        hasBleed: format.bleed,
        totalPageCount,
        language: meta.language,
        pageNumber,
      }),
    );
  }

  return pages;
}

// ─── buildBook ────────────────────────────────────────────────────────────────

export interface BuildBookResult {
  seed: number;
  config: BookConfig;
}

// Builds the interior PDF at the exact path the caller specifies. Resolving
// the destination (edition folder, version subfolder, etc.) is the caller's
// responsibility — this function just renders.
export async function buildBook(yamlPath: string, outputPdfPath: string): Promise<BuildBookResult> {
  console.log(`📖 Loading config from: ${yamlPath}`);
  const config = loadConfig(yamlPath);

  const seed = config.seed ?? Math.floor(Math.random() * 2147483647);
  const resolvedConfig = { ...config, seed };

  console.log(`🧩 Assembling pages...`);
  const pages = await assemblePages(resolvedConfig);

  console.log(`📄 Building HTML document...`);
  const html = buildHtmlDocument(config.format.trim_size, config.format.bleed, pages);

  console.log(`🖨️  Rendering PDF to: ${outputPdfPath}`);
  await renderPdf({
    trimSize: config.format.trim_size,
    hasBleed: config.format.bleed,
    html,
    outputPath: outputPdfPath,
  });

  console.log(`✅ Done! PDF saved to: ${outputPdfPath}`);
  return { seed, config: resolvedConfig };
}

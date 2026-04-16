import { Command } from 'commander';
import { buildBook, loadConfig } from './builder.js';
import { getAvailableEngines, getEngine } from './engines/registry.js';
import { AgeRangeSchema, LanguageSchema, type BookConfig } from './schemas/book-config.js';
import {
  editionSlug,
  resolveVersion,
  buildRunJson,
  updateLatestSymlink,
} from './output-paths.js';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'fs';
import { resolve } from 'path';

// Register engines
import './engines/maze.js';
import './engines/sudoku.js';
import './engines/connect-dots.js';
import './engines/picross.js';
import './engines/word-search.js';
import './engines/coloring.js';

const program = new Command();

program
  .name('puzzle-forge')
  .description('Generate print-ready puzzle book PDFs for Amazon KDP')
  .version('0.1.0');

interface EditionPaths {
  edition: string;
  version: string;
  editionDir: string;
  versionDir: string;
  interiorPath: string;
  coverPath: string;
  runJsonPath: string;
}

function prepareEdition(
  config: BookConfig,
  outputRoot: string,
  opts: { version?: string; force: boolean },
): EditionPaths {
  const edition = editionSlug(config);
  const editionDir = resolve(outputRoot, edition);
  const version = resolveVersion(editionDir, { requested: opts.version, force: opts.force });
  const versionDir = resolve(editionDir, version);
  mkdirSync(versionDir, { recursive: true });
  return {
    edition,
    version,
    editionDir,
    versionDir,
    interiorPath: resolve(versionDir, 'interior.pdf'),
    coverPath: resolve(versionDir, 'cover.pdf'),
    runJsonPath: resolve(versionDir, 'run.json'),
  };
}

function writeRunJson(path: string, config: BookConfig, seed: number, version: string): void {
  writeFileSync(path, JSON.stringify(buildRunJson({ version, seed, config }), null, 2));
}

program
  .command('build')
  .description('Build a PDF from a book config YAML file')
  .argument('<config>', 'Path to YAML config file')
  .option('-o, --output <dir>', 'Output directory', 'output')
  .option('--as <vN>', 'Pin a specific version (e.g. v2) instead of auto-incrementing')
  .option('--force', 'Allow overwriting an existing pinned version', false)
  .action(async (configPath: string, opts: { output: string; as?: string; force: boolean }) => {
    try {
      const absConfig = resolve(configPath);
      const absOutput = resolve(opts.output);
      mkdirSync(absOutput, { recursive: true });

      const config = loadConfig(absConfig);
      const paths = prepareEdition(config, absOutput, { version: opts.as, force: opts.force });

      console.log(`\ud83d\udcc1 Edition: ${paths.edition} (${paths.version})`);
      const { seed, config: resolvedConfig } = await buildBook(absConfig, paths.interiorPath);
      writeRunJson(paths.runJsonPath, resolvedConfig, seed, paths.version);
      updateLatestSymlink(paths.editionDir, paths.version);

      console.log(`\u2705 Output: ${paths.versionDir}`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('build-all')
  .description('Build PDFs for all YAML configs in a directory')
  .argument('<dir>', 'Directory containing YAML config files')
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (dir: string, opts: { output: string }) => {
    try {
      const absDir = resolve(dir);
      const absOutput = resolve(opts.output);
      mkdirSync(absOutput, { recursive: true });
      const files = readdirSync(absDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
      if (files.length === 0) {
        console.log('\u26a0\ufe0f  No YAML files found in directory');
        return;
      }
      for (const file of files) {
        const absConfig = resolve(absDir, file);
        const config = loadConfig(absConfig);
        const paths = prepareEdition(config, absOutput, { force: false });
        console.log(`\ud83d\udcc1 Edition: ${paths.edition} (${paths.version})`);
        const { seed, config: resolvedConfig } = await buildBook(absConfig, paths.interiorPath);
        writeRunJson(paths.runJsonPath, resolvedConfig, seed, paths.version);
        updateLatestSymlink(paths.editionDir, paths.version);
      }
      console.log(`\u2705 Built ${files.length} books`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(2);
    }
  });

program
  .command('validate')
  .description('Validate a book config without building')
  .argument('<config>', 'Path to YAML config file')
  .action((configPath: string) => {
    try {
      const config = loadConfig(resolve(configPath));
      for (const item of config.content) {
        if (item.type === 'puzzle-section') {
          getEngine(item.engine);
        }
      }
      console.log(`\u2705 Config is valid: ${config.meta.title}`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('preview')
  .description('Generate a single puzzle and open the SVG')
  .argument('<engine>', 'Engine type (e.g., maze)')
  .option('--age <range>', 'Age range', '4-6')
  .action(async (engineType: string, opts: { age: string }) => {
    try {
      const { SeededRNG } = await import('./utils/random.js');
      const engine = getEngine(engineType);
      const seed = Math.floor(Math.random() * 2147483647);
      const rng = new SeededRNG(seed);
      console.log(`\ud83c\udfb2 Using seed: ${seed}`);
      const puzzle = engine.generate({
        ageRange: AgeRangeSchema.parse(opts.age),
        rng,
      });
      const tmpPath = `/tmp/puzzle-forge-preview-${Date.now()}.svg`;
      const { writeFileSync: wfs } = await import('fs');
      wfs(tmpPath, puzzle.puzzleSvg);
      console.log(`\ud83e\udde9 Preview saved to: ${tmpPath}`);
      const { exec } = await import('child_process');
      exec(`open "${tmpPath}"`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('engines')
  .description('List available puzzle engines')
  .action(() => {
    const engines = getAvailableEngines();
    console.log('Available engines:');
    for (const name of engines) {
      console.log(`  - ${name}`);
    }
  });

program
  .command('create')
  .description('Create a complete puzzle book: story bible + theme + config + PDF + cover')
  .requiredOption('--theme <slug>', 'Theme slug (e.g., dinos, space, ocean)')
  .option('--age <range>', 'Target age range', '4-6')
  .option('--language <lang>', 'Book language: de | en', 'de')
  .option('--count <n>', 'Number of puzzles', '50')
  .option('--coloring-count <n>', 'Number of full-page coloring pages (0 skips them)', '0')
  .option('--seed <n>', 'Master seed (random if omitted)')
  .option(
    '--background-count <n>',
    'Number of theme background images (defaults to --count + 2 so the title page, instructions page, and every puzzle page each get a unique beat)',
  )
  .option('--as <vN>', 'Pin an output version (e.g. v2) instead of auto-incrementing')
  .option('--force', 'Overwrite existing story/theme/config and the pinned --as version', false)
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (opts: {
    theme: string;
    age: string;
    language: string;
    count: string;
    coloringCount: string;
    seed?: string;
    backgroundCount?: string;
    as?: string;
    force: boolean;
    output: string;
  }) => {
    try {
      const { createAIClient } = await import('./generators/ai-client.js');
      const { generateStoryBible, writeStoryBible, loadStoryBible } = await import(
        './generators/story-generator.js'
      );
      const { generateTheme } = await import('./generators/theme-generator.js');
      const { generateColoringPages } = await import('./generators/coloring-generator.js');
      const { generateBookConfig, writeBookConfig } = await import('./generators/config-generator.js');
      const { generateCover } = await import('./generators/cover-generator.js');

      const slug = opts.theme;
      const ageRange = AgeRangeSchema.parse(opts.age);
      const language = LanguageSchema.parse(opts.language);
      const puzzleCount = parseInt(opts.count, 10);
      const coloringCount = parseInt(opts.coloringCount, 10);
      const seed = opts.seed ? parseInt(opts.seed, 10) : Math.floor(Math.random() * 2147483647);
      const absOutput = resolve(opts.output);

      console.log(`\n\ud83d\udcd6 Creating complete book with theme "${slug}"\n`);

      const ai = createAIClient();

      const themeDir = resolve('themes', slug);
      const storyPath = resolve(themeDir, 'story.yaml');
      let bible;
      if (existsSync(storyPath) && !opts.force) {
        console.log(`\ud83d\udcd6 Story bible "${storyPath}" already exists, loading`);
        bible = loadStoryBible(storyPath);
      } else {
        const beatCount = opts.backgroundCount ? parseInt(opts.backgroundCount, 10) : puzzleCount + 2;
        console.log(`\ud83d\udcd6 Generating story bible (${beatCount} beats)...`);
        bible = await generateStoryBible(ai, { slug, ageRange, beatCount, language });
        mkdirSync(themeDir, { recursive: true });
        writeStoryBible(bible, storyPath);
        console.log(`\u2705 Story bible saved to: ${storyPath}`);
        console.log(`   Title: ${bible.title}`);
        console.log(`   Cast: ${bible.cast.map(c => c.name).join(', ')}`);
      }

      const themeManifest = resolve(themeDir, 'manifest.yaml');
      if (existsSync(themeManifest) && !opts.force) {
        console.log(`\ud83c\udfa8 Theme "${slug}" backgrounds already exist, skipping generation`);
      } else {
        await generateTheme({ bible, force: opts.force });
      }

      if (coloringCount > 0) {
        const coloringDir = resolve(themeDir, 'coloring');
        if (existsSync(coloringDir) && !opts.force) {
          console.log(`\ud83c\udfa8 Coloring pages for "${slug}" already exist, skipping generation`);
        } else {
          await generateColoringPages({ bible, count: coloringCount, force: opts.force });
        }
      }

      const booksDir = resolve('books');
      mkdirSync(booksDir, { recursive: true });
      const configPath = resolve(booksDir, `${slug}.yaml`);
      let config;

      if (existsSync(configPath) && !opts.force) {
        console.log(`\ud83d\udcc4 Config "${configPath}" already exists, loading`);
        config = loadConfig(configPath);
      } else {
        config = generateBookConfig({ bible, puzzleCount, seed, language, coloringCount });
        writeBookConfig(config, configPath);
      }

      mkdirSync(absOutput, { recursive: true });
      const paths = prepareEdition(config, absOutput, { version: opts.as, force: opts.force });

      console.log(`\n\ud83d\udcc1 Edition: ${paths.edition} (${paths.version})`);
      console.log(`\n\ud83d\udcd6 Building puzzle book...\n`);
      const { seed: builtSeed, config: resolvedConfig } = await buildBook(configPath, paths.interiorPath);

      console.log(`\n\ud83c\udfa8 Generating cover...\n`);
      await generateCover({
        config: resolvedConfig,
        bible,
        outputPath: paths.coverPath,
        force: true, // safe: the version folder is freshly prepared
      });

      writeRunJson(paths.runJsonPath, resolvedConfig, builtSeed, paths.version);
      updateLatestSymlink(paths.editionDir, paths.version);

      console.log(`\n${'='.repeat(60)}`);
      console.log(`\u2705 Book creation complete!`);
      console.log(`${'='.repeat(60)}`);
      console.log(`\ud83d\udcc1 Edition:   ${paths.edition} (${paths.version})`);
      console.log(`\ud83d\udcd6 Book PDF:  ${paths.interiorPath}`);
      console.log(`\ud83c\udfa8 Cover PDF: ${paths.coverPath}`);
      console.log(`\ud83d\udcdd Run info:  ${paths.runJsonPath}`);
      console.log(`\ud83d\udcc4 Config:    ${configPath}`);
      console.log(`\ud83d\udcd6 Story:     ${storyPath}`);
      console.log(`\ud83c\udfad Theme:     themes/${slug}/`);
      console.log(`${'='.repeat(60)}`);
      console.log(`\nTo view: open "${paths.interiorPath}" "${paths.coverPath}"`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(1);
    }
  });

program.parse();

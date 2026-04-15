import { Command } from 'commander';
import { buildBook, loadConfig } from './builder.js';
import { getAvailableEngines, getEngine } from './engines/registry.js';
import { existsSync, mkdirSync, readdirSync } from 'fs';
import { resolve } from 'path';

// Register engines
import './engines/maze.js';

const program = new Command();

program
  .name('puzzle-forge')
  .description('Generate print-ready puzzle book PDFs for Amazon KDP')
  .version('0.1.0');

program
  .command('build')
  .description('Build a PDF from a book config YAML file')
  .argument('<config>', 'Path to YAML config file')
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (configPath: string, opts: { output: string }) => {
    try {
      const absConfig = resolve(configPath);
      const absOutput = resolve(opts.output);
      if (!existsSync(absOutput)) mkdirSync(absOutput, { recursive: true });
      await buildBook(absConfig, absOutput);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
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
      if (!existsSync(absOutput)) mkdirSync(absOutput, { recursive: true });
      const files = readdirSync(absDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
      if (files.length === 0) {
        console.log('⚠️  No YAML files found in directory');
        return;
      }
      for (const file of files) {
        await buildBook(resolve(absDir, file), absOutput);
      }
      console.log(`✅ Built ${files.length} books`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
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
      console.log(`✅ Config is valid: ${config.meta.title}`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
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
      console.log(`🎲 Using seed: ${seed}`);
      const puzzle = engine.generate({
        ageRange: opts.age as '4-6' | '6-8' | '8-12',
        rng,
      });
      const tmpPath = `/tmp/puzzle-forge-preview-${Date.now()}.svg`;
      const { writeFileSync } = await import('fs');
      writeFileSync(tmpPath, puzzle.puzzleSvg);
      console.log(`🧩 Preview saved to: ${tmpPath}`);
      const { exec } = await import('child_process');
      exec(`open "${tmpPath}"`);
    } catch (err) {
      console.error(`❌ ${(err as Error).message}`);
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
  .description('Create a complete puzzle book: theme + config + PDF + cover')
  .requiredOption('--theme <slug>', 'Theme slug (e.g., dinos, space, ocean)')
  .option('--age <range>', 'Target age range', '4-6')
  .option('--count <n>', 'Number of puzzles', '50')
  .option('--seed <n>', 'Master seed (random if omitted)')
  .option('--background-count <n>', 'Number of theme background images', '20')
  .option('--force', 'Overwrite existing theme/config/output', false)
  .option('-o, --output <dir>', 'Output directory', 'output')
  .action(async (opts: {
    theme: string;
    age: string;
    count: string;
    seed?: string;
    backgroundCount: string;
    force: boolean;
    output: string;
  }) => {
    try {
      const { createAIClient } = await import('./generators/ai-client.js');
      const { generateTheme } = await import('./generators/theme-generator.js');
      const { generateBookConfig, writeBookConfig } = await import('./generators/config-generator.js');
      const { generateCover } = await import('./generators/cover-generator.js');

      const slug = opts.theme;
      const ageRange = opts.age as '4-6' | '6-8' | '8-12';
      const puzzleCount = parseInt(opts.count, 10);
      const seed = opts.seed ? parseInt(opts.seed, 10) : Math.floor(Math.random() * 2147483647);
      const backgroundCount = parseInt(opts.backgroundCount, 10);
      const absOutput = resolve(opts.output);

      console.log(`\n\ud83d\udcd6 Creating complete book with theme "${slug}"\n`);

      // Step 0: Create AI client
      const ai = createAIClient();

      // Step 1: Generate theme (if needed)
      const themesDir = resolve('themes');
      const themeManifest = resolve(themesDir, slug, 'manifest.yaml');
      if (existsSync(themeManifest) && !opts.force) {
        console.log(`\ud83c\udfa8 Theme "${slug}" already exists, skipping generation`);
      } else {
        await generateTheme(ai, { slug, count: backgroundCount, force: opts.force });
      }

      // Step 2: Generate book config (if needed)
      const booksDir = resolve('books');
      if (!existsSync(booksDir)) mkdirSync(booksDir, { recursive: true });
      const configPath = resolve(booksDir, `${slug}.yaml`);
      let config;

      if (existsSync(configPath) && !opts.force) {
        console.log(`\ud83d\udcc4 Config "${configPath}" already exists, loading`);
        config = loadConfig(configPath);
      } else {
        config = await generateBookConfig(ai, { slug, ageRange, puzzleCount, seed });
        writeBookConfig(config, configPath);
      }

      // Step 3: Build puzzle book PDF
      console.log(`\n\ud83d\udcd6 Building puzzle book...\n`);
      if (!existsSync(absOutput)) mkdirSync(absOutput, { recursive: true });
      await buildBook(configPath, absOutput);

      // Step 4: Generate cover PDF
      console.log(`\n\ud83c\udfa8 Generating cover...\n`);
      const coverPath = resolve(absOutput, `${slug}-cover.pdf`);
      await generateCover(ai, { config, theme: slug, outputPath: coverPath, force: opts.force });

      // Step 5: Summary
      const bookPdf = resolve(absOutput, `${slug}-s${config.seed ?? seed}.pdf`);
      console.log(`\n${'='.repeat(60)}`);
      console.log(`\u2705 Book creation complete!`);
      console.log(`${'='.repeat(60)}`);
      console.log(`\ud83d\udcd6 Book PDF:  ${bookPdf}`);
      console.log(`\ud83c\udfa8 Cover PDF: ${coverPath}`);
      console.log(`\ud83d\udcc4 Config:    ${configPath}`);
      console.log(`\ud83c\udfad Theme:     themes/${slug}/`);
      console.log(`${'='.repeat(60)}`);
      console.log(`\nTo view: open "${bookPdf}" "${coverPath}"`);
    } catch (err) {
      console.error(`\u274c ${(err as Error).message}`);
      process.exit(1);
    }
  });

program.parse();

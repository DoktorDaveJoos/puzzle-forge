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

program.parse();

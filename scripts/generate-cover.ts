import { resolve } from 'path';
import path from 'node:path';
import { createAIClient } from '../src/generators/ai-client.js';
import { generateCover } from '../src/generators/cover-generator.js';
import { loadConfig } from '../src/builder.js';

// ─── CLI Parsing ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function printUsage(): void {
  console.log('Usage: npx tsx scripts/generate-cover.ts <book.yaml> --theme <topic> [--force]');
  console.log('');
  console.log('Options:');
  console.log('  --theme <topic>   Theme/topic for the cover art (e.g., dinosaurs, space, ocean)');
  console.log('  --force           Overwrite existing cover PDF');
  process.exit(1);
}

function parseArgs(): { yamlPath: string; theme: string; force: boolean } {
  const positional: string[] = [];
  let force = false;
  let theme = '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--force') {
      force = true;
    } else if (args[i] === '--theme') {
      theme = args[++i] || '';
    } else if (args[i].startsWith('-')) {
      console.error(`❌ Unknown flag: ${args[i]}`);
      printUsage();
    } else {
      positional.push(args[i]);
    }
  }

  if (positional.length !== 1 || !theme) {
    printUsage();
  }

  return { yamlPath: positional[0], theme, force };
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { yamlPath, theme, force } = parseArgs();

  console.log(`📖 Loading config: ${yamlPath}`);
  const config = loadConfig(resolve(yamlPath));

  const baseName = path.basename(yamlPath).replace(/\.ya?ml$/i, '');
  const outputPath = path.join('output', `${baseName}-cover.pdf`);

  const ai = createAIClient();
  await generateCover(ai, { config, theme, outputPath, force });
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('❌ Fatal error:', msg);
  process.exit(1);
});

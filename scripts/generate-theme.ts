import { createAIClient } from '../src/generators/ai-client.js';
import { generateTheme } from '../src/generators/theme-generator.js';

// ─── CLI Parsing ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function printUsage(): void {
  console.log('Usage: npx tsx scripts/generate-theme.ts <theme-slug> [--count N] [--force]');
  console.log('');
  console.log('Options:');
  console.log('  --count N   Number of background images to generate (default: 10)');
  console.log('  --force     Overwrite existing theme directory');
  process.exit(1);
}

function parseArgs(): { slug: string; count: number; force: boolean } {
  const positional: string[] = [];
  let count = 10;
  let force = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--count') {
      const val = parseInt(args[++i], 10);
      if (isNaN(val) || val < 1) {
        console.error('❌ --count must be a positive integer');
        process.exit(1);
      }
      count = val;
    } else if (args[i] === '--force') {
      force = true;
    } else if (args[i].startsWith('-')) {
      console.error(`❌ Unknown flag: ${args[i]}`);
      printUsage();
    } else {
      positional.push(args[i]);
    }
  }

  if (positional.length !== 1) {
    printUsage();
  }

  return { slug: positional[0], count, force };
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { slug, count, force } = parseArgs();
  const ai = createAIClient();
  await generateTheme(ai, { slug, count, force });
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('❌ Fatal error:', msg);
  process.exit(1);
});

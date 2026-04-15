import fs from 'node:fs';
import { stringify } from 'yaml';
import { BookConfigSchema, type BookConfig } from '../schemas/book-config.js';
import type { StoryBible } from '../schemas/story-bible.js';

export interface ConfigGeneratorOptions {
  bible: StoryBible;
  puzzleCount: number;
  seed: number;
  author?: string;
}

const INSTRUCTIONS: Record<string, string> = {
  '4-6': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
  '6-8': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
  '8-12': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim Knobeln!',
};

export function generateBookConfig(options: ConfigGeneratorOptions): BookConfig {
  const { bible, puzzleCount, seed, author = 'David' } = options;

  console.log(`\ud83d\udcdd Building book config from story bible...`);
  console.log(`\u2705 Title: ${bible.title}`);
  console.log(`   Subtitle: ${bible.subtitle}`);

  const raw = {
    meta: {
      title: bible.title,
      subtitle: bible.subtitle,
      author,
      language: 'de',
      isbn: '',
      age_range: bible.age_range,
    },
    format: {
      trim_size: '8.5x11',
      bleed: true,
      paper_color: 'white',
      ink_type: 'bw',
    },
    theme: bible.theme,
    seed,
    content: [
      { type: 'title-page' },
      {
        type: 'instructions',
        text: INSTRUCTIONS[bible.age_range] ?? INSTRUCTIONS['4-6'],
      },
      {
        type: 'puzzle-section',
        engine: 'maze',
        count: puzzleCount,
        heading: 'Labyrinth',
      },
      {
        type: 'solutions',
        layout: 'grid',
        heading: 'L\u00f6sungen',
      },
    ],
  };

  return BookConfigSchema.parse(raw);
}

export function writeBookConfig(config: BookConfig, outputPath: string): void {
  const yaml = stringify(config);
  fs.writeFileSync(outputPath, yaml);
  console.log(`\u2705 Book config saved to: ${outputPath}`);
}

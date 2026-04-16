import fs from 'node:fs';
import { stringify } from 'yaml';
import { BookConfigSchema, type BookConfig, type Language, type AgeRange } from '../schemas/book-config.js';
import type { StoryBible } from '../schemas/story-bible.js';

export interface ConfigGeneratorOptions {
  bible: StoryBible;
  puzzleCount: number;
  seed: number;
  author?: string;
  language?: Language;
  coloringCount?: number;
}

const INSTRUCTIONS: Record<Language, Record<AgeRange, string>> = {
  de: {
    '4-6': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
    '6-8': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
    '8-12': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim Knobeln!',
  },
  en: {
    '4-6': 'Find the path from Start (\u25cf) to Finish (\u2605)!\nHave fun solving!',
    '6-8': 'Find the path from Start (\u25cf) to Finish (\u2605)!\nHave fun solving!',
    '8-12': 'Find the path from Start (\u25cf) to Finish (\u2605)!\nHave fun puzzling!',
  },
};

const MAZE_HEADING: Record<Language, string> = {
  de: 'Labyrinth',
  en: 'Maze',
};

const SOLUTIONS_HEADING: Record<Language, string> = {
  de: 'L\u00f6sungen',
  en: 'Solutions',
};

const COLORING_HEADING: Record<Language, string> = {
  de: 'Ausmalen',
  en: 'Coloring',
};

export function generateBookConfig(options: ConfigGeneratorOptions): BookConfig {
  const { bible, puzzleCount, seed, author = 'David', language = 'de', coloringCount = 0 } = options;

  console.log(`\ud83d\udcdd Building book config from story bible...`);
  console.log(`\u2705 Title: ${bible.title}`);
  console.log(`   Subtitle: ${bible.subtitle}`);

  const content: Array<Record<string, unknown>> = [
    { type: 'title-page' },
    {
      type: 'instructions',
      text: INSTRUCTIONS[language][bible.age_range],
    },
    {
      type: 'puzzle-section',
      engine: 'maze',
      count: puzzleCount,
      heading: MAZE_HEADING[language],
    },
  ];

  if (coloringCount > 0) {
    content.push({
      type: 'puzzle-section',
      engine: 'coloring',
      count: coloringCount,
      heading: COLORING_HEADING[language],
    });
  }

  content.push({
    type: 'solutions',
    layout: 'grid',
    heading: SOLUTIONS_HEADING[language],
  });

  const raw = {
    meta: {
      title: bible.title,
      subtitle: bible.subtitle,
      author,
      language,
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
    content,
  };

  return BookConfigSchema.parse(raw);
}

export function writeBookConfig(config: BookConfig, outputPath: string): void {
  const yaml = stringify(config);
  fs.writeFileSync(outputPath, yaml);
  console.log(`\u2705 Book config saved to: ${outputPath}`);
}

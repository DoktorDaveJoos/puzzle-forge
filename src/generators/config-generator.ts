import fs from 'node:fs';
import type { GoogleGenAI } from '@google/genai';
import { stringify } from 'yaml';
import { BookConfigSchema, type BookConfig } from '../schemas/book-config.js';
import { humanizeSlug } from '../utils/strings.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ConfigGeneratorOptions {
  slug: string;
  ageRange: '4-6' | '6-8' | '8-12';
  puzzleCount: number;
  seed: number;
  author?: string;
}

// ─── Title Generation ───────────────────────────────────────────────────────

const TITLE_PROMPT = `You are naming a German-language children's puzzle activity book about "{theme}" \
for ages {age_range}. The book contains {count} maze puzzles (Labyrinthe).

Generate a catchy, appealing German title and subtitle for this book.
The title should mention the puzzle type (Labyrinthe) and the theme. Keep the title under 60 characters.
The subtitle should mention it's for children of the target age range. Keep the subtitle under 80 characters.

Examples of good titles: "Dino-Labyrinthe: Knifflige Irrgärten für kleine Entdecker", \
"Weltraum-Labyrinthe: Spannende Rätsel für Kinder".

Return JSON: {"title": "...", "subtitle": "..."}`;

async function generateTitleAndSubtitle(
  ai: GoogleGenAI,
  slug: string,
  ageRange: string,
  puzzleCount: number,
): Promise<{ title: string; subtitle: string }> {
  const prompt = TITLE_PROMPT
    .replaceAll('{theme}', humanizeSlug(slug))
    .replaceAll('{age_range}', ageRange)
    .replaceAll('{count}', String(puzzleCount));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      temperature: 0.5,
      responseMimeType: 'application/json',
    },
  });

  const text = response.text?.trim();
  if (!text) throw new Error('Title generation returned empty response');

  const parsed = JSON.parse(text) as { title: string; subtitle: string };
  if (!parsed.title || !parsed.subtitle) {
    throw new Error('Title generation returned incomplete JSON');
  }

  return parsed;
}

// ─── Instruction Text ───────────────────────────────────────────────────────

const INSTRUCTIONS: Record<string, string> = {
  '4-6': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
  '6-8': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim R\u00e4tseln!',
  '8-12': 'Finde den Weg vom Start (\u25cf) zum Ziel (\u2605)!\nViel Spa\u00df beim Knobeln!',
};

// ─── Config Generation ──────────────────────────────────────────────────────

export async function generateBookConfig(
  ai: GoogleGenAI,
  options: ConfigGeneratorOptions,
): Promise<BookConfig> {
  const { slug, ageRange, puzzleCount, seed, author = 'David' } = options;

  console.log(`\ud83d\udcdd Generating book config for theme "${slug}"...`);
  const { title, subtitle } = await generateTitleAndSubtitle(ai, slug, ageRange, puzzleCount);
  console.log(`\u2705 Title: ${title}`);
  console.log(`   Subtitle: ${subtitle}`);

  const raw = {
    meta: {
      title,
      subtitle,
      author,
      language: 'de',
      isbn: '',
      age_range: ageRange,
    },
    format: {
      trim_size: '8.5x11',
      bleed: true,
      paper_color: 'white',
      ink_type: 'bw',
    },
    theme: slug,
    seed,
    content: [
      { type: 'title-page' },
      {
        type: 'instructions',
        text: INSTRUCTIONS[ageRange] ?? INSTRUCTIONS['4-6'],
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

// ─── YAML Writing ───────────────────────────────────────────────────────────

export function writeBookConfig(config: BookConfig, outputPath: string): void {
  const yaml = stringify(config);
  fs.writeFileSync(outputPath, yaml);
  console.log(`\u2705 Book config saved to: ${outputPath}`);
}

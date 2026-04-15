import fs from 'node:fs';
import { parse, stringify } from 'yaml';
import type { GoogleGenAI } from '@google/genai';
import { StoryBibleSchema, type StoryBible } from '../schemas/story-bible.js';
import type { AgeRange } from '../schemas/book-config.js';
import { humanizeSlug } from '../utils/strings.js';

export interface StoryBibleOptions {
  slug: string;
  ageRange: AgeRange;
  beatCount: number;
}

const BIBLE_PROMPT = `You are the creative director for a German-language children's puzzle activity book \
about "{theme}" for ages {age_range}. The book has {count} puzzle pages, each decorated with a \
border-frame illustration that leaves a large empty center for the puzzle.

Design the complete vision for this book as a single cohesive story bible. Produce:

1. "title" (German, under 60 chars): catchy book title mentioning Labyrinthe and the theme.
2. "subtitle" (German, under 80 chars): mentions the target age range.
3. "premise" (German, 1-2 sentences): the kid-friendly adventure arc in a nutshell.
4. "cast": 1-3 named protagonists who appear throughout the whole book. For each: a "name" and a \
"description" detailing species/type, distinctive physical traits (color, shape, size, accessories) \
and personality. Descriptions must be specific enough that an illustrator draws them the same every time.
5. "style": shared visual direction — "art_direction" (one sentence: shapes, line quality, character design), \
"palette" (3-6 color words), "mood" (1-3 words).
6. "beats": EXACTLY {count} beats, indexed 1..{count}. Each beat is ONE scene description for a \
BORDER illustration on that page. Beats form a single continuous adventure (beginning → journey → \
climax → home) — page N+1 must feel like the next moment after page N. The same cast from step 4 \
appears throughout. Each "scene" describes what goes around the edges (top, bottom, left, right, \
corners); the center must remain completely empty for the puzzle. No scary elements. No text inside \
illustrations.
7. "cover": a front-cover "scene" showing the cast ready for the adventure (eye-catching, leaves \
upper 25% cleaner for title text overlay), plus a "backColor" — a pastel hex color (lightness > 70%) \
that complements the palette, for the back cover background behind dark text.

Return strict JSON matching exactly this shape:
{
  "title": string,
  "subtitle": string,
  "premise": string,
  "cast": [{"name": string, "description": string}],
  "style": {"art_direction": string, "palette": [string], "mood": string},
  "beats": [{"index": number, "scene": string}],
  "cover": {"scene": string, "backColor": "#rrggbb"}
}

No additional fields, no prose outside the JSON.`;

export async function generateStoryBible(
  ai: GoogleGenAI,
  options: StoryBibleOptions,
): Promise<StoryBible> {
  const { slug, ageRange, beatCount } = options;

  const prompt = BIBLE_PROMPT
    .replaceAll('{theme}', humanizeSlug(slug))
    .replaceAll('{age_range}', ageRange)
    .replaceAll('{count}', String(beatCount));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      temperature: 1.0,
      responseMimeType: 'application/json',
    },
  });

  const text = response.text?.trim();
  if (!text) throw new Error('Story bible generation returned empty response');

  const raw = JSON.parse(text) as unknown;
  const withEnvelope = { theme: slug, age_range: ageRange, ...(raw as object) };

  const bible = StoryBibleSchema.parse(withEnvelope);

  if (bible.beats.length !== beatCount) {
    throw new Error(
      `Story bible returned ${bible.beats.length} beats, expected ${beatCount}`,
    );
  }

  return bible;
}

export function writeStoryBible(bible: StoryBible, path: string): void {
  fs.writeFileSync(path, stringify(bible));
}

export function loadStoryBible(path: string): StoryBible {
  const raw = fs.readFileSync(path, 'utf-8');
  const parsed = parse(raw) as unknown;
  return StoryBibleSchema.parse(parsed);
}

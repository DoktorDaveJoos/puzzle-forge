import fs from 'node:fs';
import { parse, stringify } from 'yaml';
import type { GoogleGenAI } from '@google/genai';
import { StoryBibleSchema, type StoryBible } from '../schemas/story-bible.js';
import type { AgeRange, Language } from '../schemas/book-config.js';
import { humanizeSlug, sleep } from '../utils/strings.js';

export interface StoryBibleOptions {
  slug: string;
  ageRange: AgeRange;
  beatCount: number;
  language?: Language;
}

const MAX_BIBLE_ATTEMPTS = 3;
const BIBLE_RETRY_DELAY_MS = 1500;

const LANGUAGE_LABELS: Record<Language, { adjective: string; mazeWord: string }> = {
  de: { adjective: 'German', mazeWord: 'Labyrinthe' },
  en: { adjective: 'English', mazeWord: 'Mazes' },
};

const BIBLE_PROMPT = `You are the creative director for a {lang_adjective}-language children's puzzle activity book \
about "{theme}" for ages {age_range}. The book has {count} puzzle pages, each decorated with a \
border-frame illustration that leaves a large empty center for the puzzle.

Design the complete vision for this book as a single cohesive story bible. Produce:

1. "title" ({lang_adjective}, under 60 chars): catchy book title mentioning {maze_word} and the theme.
2. "subtitle" ({lang_adjective}, under 80 chars): mentions the target age range.
3. "premise" ({lang_adjective}, 1-2 sentences): the kid-friendly adventure arc in a nutshell.
4. "cast": 1-3 named protagonists who appear throughout the whole book. For each: a "name", a \
"silhouette" describing ONLY form (species, body shape, anatomy, distinctive accessories like hats \
or glasses) — NEVER mention colors here, not even color words like "dark", "pale", or "bright" — \
and a separate "color" describing the character's color story (used only for the cover). \
Splitting form from color is critical: the interior is a black-ink coloring book and any color word \
in "silhouette" will cause the illustrator to render the character as a solid black blob.
5. "style": shared visual direction — "art_direction" (one sentence: shapes, line quality, character design), \
"palette" (3-6 color words), "mood" (1-3 words).
6. "beats": EXACTLY {count} beats, indexed 1..{count}. Each beat is ONE scene description for a \
BORDER illustration on that page. Beats form a single continuous adventure (beginning → journey → \
climax → home) — page N+1 must feel like the next moment after page N. The same cast from step 4 \
appears throughout. Each "scene" describes what appears in a NARROW 12–15% border strip along the \
outer edges (top, bottom, left, right, and the four corners) — never the central 75% × 80% of the \
page, which will be covered by the puzzle. Describe characters as SMALL AND DELICATE: a peeking \
head from a corner, a crouched dino at the bottom-left, a flying Ptero near a top corner — not \
large creatures sprawling across the page. Each beat MUST place at least one named cast member \
visibly in the border strip (not just decorative foliage). No scary elements. No text inside \
illustrations.
7. "cover": a front-cover "scene" showing the cast ready for the adventure (eye-catching, leaves \
upper 25% cleaner for title text overlay), plus a "backColor" — a pastel hex color (lightness > 70%) \
that complements the palette, for the back cover background behind dark text.

Return strict JSON matching exactly this shape:
{
  "title": string,
  "subtitle": string,
  "premise": string,
  "cast": [{"name": string, "silhouette": string, "color": string}],
  "style": {"art_direction": string, "palette": [string], "mood": string},
  "beats": [{"index": number, "scene": string}],
  "cover": {"scene": string, "backColor": "#rrggbb"}
}

No additional fields, no prose outside the JSON.`;

export async function generateStoryBible(
  ai: GoogleGenAI,
  options: StoryBibleOptions,
): Promise<StoryBible> {
  const { slug, ageRange, beatCount, language = 'de' } = options;
  const labels = LANGUAGE_LABELS[language];

  const prompt = BIBLE_PROMPT
    .replaceAll('{theme}', humanizeSlug(slug))
    .replaceAll('{age_range}', ageRange)
    .replaceAll('{count}', String(beatCount))
    .replaceAll('{lang_adjective}', labels.adjective)
    .replaceAll('{maze_word}', labels.mazeWord);

  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_BIBLE_ATTEMPTS; attempt++) {
    try {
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
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_BIBLE_ATTEMPTS) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(
          `\u26a0\ufe0f  Bible attempt ${attempt}/${MAX_BIBLE_ATTEMPTS} failed: ${msg.slice(0, 80)}. Retrying...`,
        );
        await sleep(BIBLE_RETRY_DELAY_MS);
      }
    }
  }

  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`Story bible generation failed after ${MAX_BIBLE_ATTEMPTS} attempts: ${msg}`);
}

export function writeStoryBible(bible: StoryBible, path: string): void {
  fs.writeFileSync(path, stringify(bible));
}

export function loadStoryBible(path: string): StoryBible {
  const raw = fs.readFileSync(path, 'utf-8');
  const parsed = parse(raw) as unknown;
  return StoryBibleSchema.parse(parsed);
}

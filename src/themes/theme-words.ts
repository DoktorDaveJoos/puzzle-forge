import fs from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import type { Language } from '../schemas/book-config.js';

const DEFAULT_THEMES_DIR = path.join(process.cwd(), 'themes');

const WordListSchema = z.array(z.string().min(1));

// Returns the theme's word list for the given language, or undefined if the
// theme has no file for that language. Throws on malformed YAML so a broken
// file surfaces at book-build time, not silently mid-puzzle-generation.
export async function loadThemeWords(
  slug: string,
  language: Language,
  themesDir: string = DEFAULT_THEMES_DIR,
): Promise<string[] | undefined> {
  const filePath = path.join(themesDir, slug, `words.${language}.yaml`);
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf-8');
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const parsed = parse(raw) as unknown;
  const result = WordListSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      `Invalid word list at ${filePath}: expected an array of non-empty strings`,
    );
  }
  return result.data;
}

import type { Language } from '../schemas/book-config.js';

export type { Language };

export type StringKey =
  | 'solutions'
  | 'page'
  | 'notes'
  | 'puzzleNumber'
  | 'start'
  | 'finish';

const strings: Record<Language, Record<StringKey, string>> = {
  de: {
    solutions: 'Lösungen',
    page: 'Seite',
    notes: 'Notizen',
    puzzleNumber: 'Rätsel',
    start: 'Start',
    finish: 'Ziel',
  },
  en: {
    solutions: 'Solutions',
    page: 'Page',
    notes: 'Notes',
    puzzleNumber: 'Puzzle',
    start: 'Start',
    finish: 'Finish',
  },
};

const FALLBACK_LANGUAGE: Language = 'en';

export function getString(lang: string, key: StringKey): string {
  const primary = strings[lang as Language];
  if (primary && key in primary) return primary[key];
  const fallback = strings[FALLBACK_LANGUAGE];
  if (key in fallback) return fallback[key];
  return key;
}

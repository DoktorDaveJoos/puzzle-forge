export type Language = 'de';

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
};

export function getString(lang: string, key: StringKey): string {
  const langStrings = strings[lang as Language];
  if (!langStrings) return key;
  return langStrings[key];
}

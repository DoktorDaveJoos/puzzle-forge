import { describe, it, expect } from 'vitest';
import { getString, type Language, type StringKey } from '../../src/i18n/strings.js';

describe('i18n strings', () => {
  it('returns German strings when language is de', () => {
    expect(getString('de', 'solutions')).toBe('Lösungen');
    expect(getString('de', 'page')).toBe('Seite');
    expect(getString('de', 'notes')).toBe('Notizen');
    expect(getString('de', 'puzzleNumber')).toBe('Rätsel');
    expect(getString('de', 'start')).toBe('Start');
    expect(getString('de', 'finish')).toBe('Ziel');
  });

  it('returns English strings when language is en', () => {
    expect(getString('en', 'solutions')).toBe('Solutions');
    expect(getString('en', 'page')).toBe('Page');
    expect(getString('en', 'notes')).toBe('Notes');
    expect(getString('en', 'puzzleNumber')).toBe('Puzzle');
    expect(getString('en', 'start')).toBe('Start');
    expect(getString('en', 'finish')).toBe('Finish');
  });

  it('falls back to English when the language is unknown', () => {
    expect(getString('fr', 'solutions')).toBe('Solutions');
    expect(getString('es' as Language, 'notes')).toBe('Notes');
  });

  it('returns the raw key if it is missing from every locale', () => {
    expect(getString('de', 'nonexistent' as StringKey)).toBe('nonexistent');
    expect(getString('en', 'nonexistent' as StringKey)).toBe('nonexistent');
  });
});

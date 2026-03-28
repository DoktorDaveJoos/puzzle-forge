import { describe, it, expect } from 'vitest';
import { getString, type Language } from '../../src/i18n/strings.js';

describe('i18n strings', () => {
  it('returns German strings by default', () => {
    expect(getString('de', 'solutions')).toBe('Lösungen');
    expect(getString('de', 'page')).toBe('Seite');
    expect(getString('de', 'notes')).toBe('Notizen');
  });

  it('returns the string key for unsupported languages as fallback', () => {
    expect(getString('en' as Language, 'solutions')).toBe('solutions');
  });
});

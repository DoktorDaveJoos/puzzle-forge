import { describe, it, expect } from 'vitest';
import { BookConfigSchema, type BookConfig } from '../../src/schemas/book-config.js';

describe('BookConfig schema', () => {
  const validConfig: BookConfig = {
    meta: {
      title: '50 Labyrinthe für kleine Dino-Fans',
      subtitle: 'Rätselspaß für Kinder ab 4 Jahren',
      author: 'David',
      language: 'de',
      isbn: '',
      age_range: '4-6',
    },
    format: {
      trim_size: '8.5x11',
      bleed: true,
      paper_color: 'white',
      ink_type: 'bw',
    },
    theme: 'minimal',
    seed: 42,
    content: [
      { type: 'title-page' },
      { type: 'instructions', text: 'Finde den Weg!' },
      { type: 'puzzle-section', engine: 'maze', count: 10, heading: 'Labyrinthe' },
      { type: 'solutions', layout: 'grid', heading: 'Lösungen' },
    ],
  };

  it('accepts a valid book config', () => {
    const result = BookConfigSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
  });

  it('rejects config without title', () => {
    const invalid = structuredClone(validConfig);
    (invalid.meta as Record<string, unknown>).title = undefined;
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects invalid trim size', () => {
    const invalid = structuredClone(validConfig);
    (invalid.format as Record<string, unknown>).trim_size = '3x3';
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects config with no puzzle-section in content', () => {
    const invalid = structuredClone(validConfig);
    invalid.content = [{ type: 'title-page' }];
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('accepts config without seed (optional)', () => {
    const noSeed = structuredClone(validConfig);
    delete (noSeed as Record<string, unknown>).seed;
    const result = BookConfigSchema.safeParse(noSeed);
    expect(result.success).toBe(true);
  });

  it('rejects invalid age_range', () => {
    const invalid = structuredClone(validConfig);
    (invalid.meta as Record<string, unknown>).age_range = '3-4';
    const result = BookConfigSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('accepts both de and en as language', () => {
    const de = structuredClone(validConfig);
    (de.meta as Record<string, unknown>).language = 'de';
    expect(BookConfigSchema.safeParse(de).success).toBe(true);

    const en = structuredClone(validConfig);
    (en.meta as Record<string, unknown>).language = 'en';
    expect(BookConfigSchema.safeParse(en).success).toBe(true);
  });

  it('rejects unsupported languages', () => {
    const invalid = structuredClone(validConfig);
    (invalid.meta as Record<string, unknown>).language = 'fr';
    expect(BookConfigSchema.safeParse(invalid).success).toBe(false);
  });

  it('defaults language to de when omitted', () => {
    const noLang = structuredClone(validConfig);
    delete (noLang.meta as Record<string, unknown>).language;
    const result = BookConfigSchema.safeParse(noLang);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.meta.language).toBe('de');
  });

  it('accepts puzzle-section with explicit options', () => {
    const config = structuredClone(validConfig);
    const section = config.content.find(c => c.type === 'puzzle-section');
    if (section && section.type === 'puzzle-section') {
      section.options = { width: 10, height: 10 };
    }
    const result = BookConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
  });
});

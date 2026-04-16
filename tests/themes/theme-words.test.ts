import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadThemeWords } from '../../src/themes/theme-words.js';

describe('loadThemeWords', () => {
  let themesDir: string;

  beforeEach(() => {
    themesDir = mkdtempSync(join(tmpdir(), 'pf-words-'));
    mkdirSync(join(themesDir, 'dinos'), { recursive: true });
  });

  afterEach(() => {
    rmSync(themesDir, { recursive: true, force: true });
  });

  it('loads a YAML array of words for the requested language', async () => {
    writeFileSync(
      join(themesDir, 'dinos', 'words.de.yaml'),
      '- Tyrannosaurus\n- Stegosaurus\n- Fossil\n',
    );
    const words = await loadThemeWords('dinos', 'de', themesDir);
    expect(words).toEqual(['Tyrannosaurus', 'Stegosaurus', 'Fossil']);
  });

  it('returns undefined when the language file is absent', async () => {
    writeFileSync(join(themesDir, 'dinos', 'words.de.yaml'), '- T-Rex\n');
    const words = await loadThemeWords('dinos', 'en', themesDir);
    expect(words).toBeUndefined();
  });

  it('returns undefined when the theme has no word files at all', async () => {
    const words = await loadThemeWords('dinos', 'de', themesDir);
    expect(words).toBeUndefined();
  });

  it('rejects non-array YAML payloads', async () => {
    writeFileSync(join(themesDir, 'dinos', 'words.de.yaml'), 'not-an-array: true\n');
    await expect(loadThemeWords('dinos', 'de', themesDir)).rejects.toThrow();
  });

  it('rejects arrays containing non-strings', async () => {
    writeFileSync(
      join(themesDir, 'dinos', 'words.de.yaml'),
      '- Fossil\n- 42\n',
    );
    await expect(loadThemeWords('dinos', 'de', themesDir)).rejects.toThrow();
  });
});

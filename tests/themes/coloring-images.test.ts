import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadThemeColoringImages } from '../../src/themes/coloring-images.js';

describe('loadThemeColoringImages', () => {
  let themesDir: string;

  beforeEach(() => {
    themesDir = mkdtempSync(join(tmpdir(), 'pf-coloring-'));
    mkdirSync(join(themesDir, 'dinos'), { recursive: true });
  });

  afterEach(() => {
    rmSync(themesDir, { recursive: true, force: true });
  });

  it('returns sorted absolute PNG paths from the coloring folder', async () => {
    const dir = join(themesDir, 'dinos', 'coloring');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '03.png'), Buffer.from([0]));
    writeFileSync(join(dir, '01.png'), Buffer.from([0]));
    writeFileSync(join(dir, '02.png'), Buffer.from([0]));
    writeFileSync(join(dir, 'notes.txt'), 'ignore me');

    const paths = await loadThemeColoringImages('dinos', themesDir);
    expect(paths).toEqual([
      join(dir, '01.png'),
      join(dir, '02.png'),
      join(dir, '03.png'),
    ]);
  });

  it('returns undefined when the coloring folder does not exist', async () => {
    const paths = await loadThemeColoringImages('dinos', themesDir);
    expect(paths).toBeUndefined();
  });

  it('returns undefined when the coloring folder exists but is empty', async () => {
    mkdirSync(join(themesDir, 'dinos', 'coloring'), { recursive: true });
    const paths = await loadThemeColoringImages('dinos', themesDir);
    expect(paths).toBeUndefined();
  });
});

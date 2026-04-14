import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadThemeManifest } from '../../src/themes/loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIXTURES_DIR = path.join(__dirname, '..', 'fixtures', 'themes');
const THEMES_DIR = path.join(__dirname, '..', '..', 'themes');

describe('loadThemeManifest', () => {
  it('loads minimal theme with no backgrounds', async () => {
    const manifest = await loadThemeManifest('minimal', THEMES_DIR);
    expect(manifest.slug).toBe('minimal');
    expect(manifest.backgrounds).toBeUndefined();
  });

  it('loads themed manifest with resolved absolute paths', async () => {
    const manifest = await loadThemeManifest('test-dinos', FIXTURES_DIR);
    expect(manifest.slug).toBe('test-dinos');
    expect(manifest.backgrounds).toBeDefined();
    expect(manifest.backgrounds!.files).toHaveLength(1);
    expect(path.isAbsolute(manifest.backgrounds!.files[0])).toBe(true);
    expect(manifest.backgrounds!.files[0]).toContain('backgrounds/01.png');
  });

  it('throws on missing theme directory', async () => {
    await expect(
      loadThemeManifest('nonexistent', THEMES_DIR)
    ).rejects.toThrow();
  });

  it('throws on missing background file', async () => {
    await expect(
      loadThemeManifest('test-dinos-bad', FIXTURES_DIR)
    ).rejects.toThrow();
  });
});

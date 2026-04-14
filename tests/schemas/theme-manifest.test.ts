import { describe, it, expect } from 'vitest';
import { ThemeManifestSchema } from '../../src/schemas/theme-manifest.js';

describe('ThemeManifestSchema', () => {
  it('validates minimal theme (no backgrounds)', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Minimal',
      slug: 'minimal',
      assets: {},
    });
    expect(result.success).toBe(true);
    expect(result.data?.backgrounds).toBeUndefined();
  });

  it('validates theme with backgrounds', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Dinosaurs',
      slug: 'dinosaurs',
      assets: {},
      backgrounds: {
        cutout: { x: 20, y: 15, width: 60, height: 60 },
        files: ['backgrounds/01.png', 'backgrounds/02.png'],
      },
    });
    expect(result.success).toBe(true);
    expect(result.data?.backgrounds?.files).toHaveLength(2);
  });

  it('rejects backgrounds with missing cutout', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        files: ['backgrounds/01.png'],
      },
    });
    expect(result.success).toBe(false);
  });

  it('rejects backgrounds with empty files list', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        cutout: { x: 20, y: 15, width: 60, height: 60 },
        files: [],
      },
    });
    expect(result.success).toBe(false);
  });

  it('rejects cutout values outside 0-100 range', () => {
    const result = ThemeManifestSchema.safeParse({
      name: 'Bad',
      slug: 'bad',
      assets: {},
      backgrounds: {
        cutout: { x: -5, y: 15, width: 60, height: 60 },
        files: ['backgrounds/01.png'],
      },
    });
    expect(result.success).toBe(false);
  });
});

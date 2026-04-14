import fs from 'node:fs/promises';
import path from 'node:path';
import yaml from 'yaml';
import { ThemeManifestSchema, type ThemeManifest } from '../schemas/theme-manifest.js';

const DEFAULT_THEMES_DIR = path.join(process.cwd(), 'themes');

export async function loadThemeManifest(
  themeSlug: string,
  themesDir: string = DEFAULT_THEMES_DIR,
): Promise<ThemeManifest> {
  const themeDir = path.join(themesDir, themeSlug);
  const manifestPath = path.join(themeDir, 'manifest.yaml');

  const raw = await fs.readFile(manifestPath, 'utf-8');
  const parsed = yaml.parse(raw);
  const manifest = ThemeManifestSchema.parse(parsed);

  if (manifest.backgrounds) {
    const resolvedFiles: string[] = [];
    for (const file of manifest.backgrounds.files) {
      const absPath = path.join(themeDir, file);
      try {
        await fs.access(absPath);
      } catch {
        throw new Error(`Background file not found: ${absPath}`);
      }
      resolvedFiles.push(absPath);
    }
    return {
      ...manifest,
      backgrounds: {
        ...manifest.backgrounds,
        files: resolvedFiles,
      },
    };
  }

  return manifest;
}

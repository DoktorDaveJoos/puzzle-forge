import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_THEMES_DIR = path.join(process.cwd(), 'themes');

// Returns the theme's full-page coloring PNGs as absolute paths, sorted so
// books render coloring pages in a stable order. Returns undefined when the
// theme has no coloring folder or the folder is empty — the coloring engine
// then fails with a clear message at book-assembly time.
export async function loadThemeColoringImages(
  slug: string,
  themesDir: string = DEFAULT_THEMES_DIR,
): Promise<string[] | undefined> {
  const dir = path.join(themesDir, slug, 'coloring');
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const pngs = entries
    .filter(f => f.toLowerCase().endsWith('.png'))
    .sort()
    .map(f => path.join(dir, f));
  return pngs.length > 0 ? pngs : undefined;
}

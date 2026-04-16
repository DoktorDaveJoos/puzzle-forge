import sharp from 'sharp';

export function validateThemeSlug(slug: string): void {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error('Theme slug must be lowercase alphanumeric with hyphens only');
  }
}

// 8.5x11" @ 300 DPI; resize first so threshold cuts a smooth lanczos grayscale.
export async function binarizeForPrint(imageBuffer: Buffer): Promise<Buffer> {
  return sharp(imageBuffer)
    .resize(2550, 3300, { kernel: 'lanczos3', fit: 'fill' })
    .grayscale()
    .threshold(230)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

// Runs `worker` across `items` with at most `limit` in flight. Preserves input
// order in the returned array; the worker receives the item and its index.
export async function runInPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i]!, i);
    }
  });
  await Promise.all(runners);
  return results;
}

import type { GoogleGenAI } from '@google/genai';
import { sleep } from '../utils/strings.js';

const MAX_RETRIES = 5;
const RATE_LIMIT_PER_MINUTE = 5;
const RETRY_AFTER_CAP_MS = 75_000;

class RateLimiter {
  private timestamps: number[] = [];
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly limit: number, private readonly windowMs: number) {}

  acquire(): Promise<void> {
    const next = this.chain.then(() => this.acquireImpl());
    this.chain = next.catch(() => {});
    return next;
  }

  private async acquireImpl(): Promise<void> {
    const now = Date.now();
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);
    if (this.timestamps.length < this.limit) {
      this.timestamps.push(now);
      return;
    }
    const waitMs = this.windowMs - (now - this.timestamps[0]) + 100;
    await sleep(waitMs);
    return this.acquireImpl();
  }
}

const limiter = new RateLimiter(RATE_LIMIT_PER_MINUTE, 60_000);

function parseRetryAfterMs(message: string): number | null {
  const match = message.match(/retry in ([\d.]+)s/i);
  if (!match) return null;
  const seconds = parseFloat(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(seconds * 1000 + 500, RETRY_AFTER_CAP_MS);
}

function isDailyQuotaExceeded(message: string): boolean {
  return /per_day/i.test(message) || /daily/i.test(message);
}

export async function generateImage(ai: GoogleGenAI, prompt: string): Promise<Buffer> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    await limiter.acquire();
    try {
      const response = await ai.models.generateImages({
        model: 'imagen-4.0-ultra-generate-001',
        prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: '3:4',
          imageSize: '2K',
        },
      });

      const imageBytes = response.generatedImages?.[0]?.image?.imageBytes;
      if (!imageBytes) throw new Error('No image data in response');

      return Buffer.from(imageBytes, 'base64');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isDailyQuotaExceeded(msg)) {
        throw new Error(
          `Daily Imagen quota exhausted (resets at midnight Pacific). ${msg.slice(0, 200)}`,
        );
      }
      if (attempt >= MAX_RETRIES) {
        throw new Error(`Image generation failed after ${MAX_RETRIES} attempts: ${msg}`);
      }
      const waitMs = parseRetryAfterMs(msg) ?? 2000;
      console.log(
        `\u26a0\ufe0f  Attempt ${attempt}/${MAX_RETRIES} failed (${msg.slice(0, 60)}...). Waiting ${(waitMs / 1000).toFixed(1)}s.`,
      );
      await sleep(waitMs);
    }
  }

  throw new Error('Unreachable');
}

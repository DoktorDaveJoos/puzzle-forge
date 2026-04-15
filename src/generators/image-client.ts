import OpenAI from 'openai';
import { sleep } from '../utils/strings.js';

const MAX_RETRIES = 4;
const RETRY_AFTER_CAP_MS = 75_000;
const MODEL = 'gpt-image-1';
const SIZE = '1024x1536';
const QUALITY = 'high';

const client = new OpenAI();

function parseRetryAfterMs(message: string): number | null {
  const match = message.match(/(?:retry in|Please try again in) ([\d.]+)s/i);
  if (!match) return null;
  const seconds = parseFloat(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(seconds * 1000 + 500, RETRY_AFTER_CAP_MS);
}

function isDailyQuotaExceeded(message: string): boolean {
  return /per_day/i.test(message) || /insufficient[_ ]quota/i.test(message);
}

export async function generateImage(prompt: string): Promise<Buffer> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await client.images.generate({
        model: MODEL,
        prompt,
        size: SIZE,
        quality: QUALITY,
        n: 1,
      });

      const b64 = response.data?.[0]?.b64_json;
      if (!b64) throw new Error('No image data in response');

      return Buffer.from(b64, 'base64');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isDailyQuotaExceeded(msg)) {
        throw new Error(`OpenAI quota exhausted. ${msg.slice(0, 200)}`);
      }
      if (attempt >= MAX_RETRIES) {
        throw new Error(`Image generation failed after ${MAX_RETRIES} attempts: ${msg}`);
      }
      const waitMs = parseRetryAfterMs(msg) ?? 2_000 * 2 ** (attempt - 1);
      console.log(
        `\u26a0\ufe0f  Attempt ${attempt}/${MAX_RETRIES} failed (${msg.slice(0, 80)}...). Waiting ${(waitMs / 1000).toFixed(1)}s.`,
      );
      await sleep(waitMs);
    }
  }

  throw new Error('Unreachable');
}

import type { GoogleGenAI } from '@google/genai';
import { sleep } from '../utils/strings.js';

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

export async function generateImage(ai: GoogleGenAI, prompt: string): Promise<Buffer> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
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
      if (attempt < MAX_RETRIES) {
        console.log(`\u26a0\ufe0f  Attempt ${attempt}/${MAX_RETRIES} failed: ${msg}. Retrying...`);
        await sleep(RETRY_DELAY_MS);
      } else {
        throw new Error(`Image generation failed after ${MAX_RETRIES} attempts: ${msg}`);
      }
    }
  }

  throw new Error('Unreachable');
}

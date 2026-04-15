import { GoogleGenAI } from '@google/genai';

export function validateApiKey(): string {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GOOGLE_API_KEY environment variable is required. Get one at https://aistudio.google.com/apikey',
    );
  }
  return apiKey;
}

export function createAIClient(): GoogleGenAI {
  const apiKey = validateApiKey();
  return new GoogleGenAI({ apiKey });
}

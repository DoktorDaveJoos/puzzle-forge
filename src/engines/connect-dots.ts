import { z } from 'zod';
import type { PuzzleEngine, PuzzleConfig, GeneratedPuzzle } from './engine.interface.js';
import type { AgeRange } from '../schemas/book-config.js';
import { SeededRNG } from '../utils/random.js';
import { svgCircle, svgText, svgDoc } from '../utils/svg-helpers.js';
import { registerEngine } from './registry.js';
import { parseEngineOptions } from './engine-options.js';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Point {
  x: number;
  y: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const VIEWPORT = 200;
const CENTER = VIEWPORT / 2;
const BASE_RADIUS = 70;

const AGE_DOT_COUNT: Record<AgeRange, number> = {
  '4-6': 12,
  '6-8': 22,
  '8-12': 32,
};

// ─── Options schema ───────────────────────────────────────────────────────────

const ConnectDotsOptionsSchema = z.object({
  dotCount: z.number().int().min(6).max(60).optional(),
});

// ─── Silhouette generator ────────────────────────────────────────────────────

// Produces an organic-looking closed curve by summing a handful of sinusoidal
// harmonics over an offset polar angle. Seeded so the same rng replays the
// same shape. Later revisions will replace this with theme-native silhouettes
// pulled from theme assets.
export function generateSilhouette(n: number, rng: SeededRNG): Point[] {
  const harmonics = Array.from({ length: 4 }, () => ({
    k: rng.nextInt(2, 5),
    amp: rng.nextFloat() * 6 + 3,
    phase: rng.nextFloat() * Math.PI * 2,
  }));

  const minR = 30;
  const maxR = CENTER - 10;

  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2;
    let r = BASE_RADIUS;
    for (const h of harmonics) r += h.amp * Math.sin(h.k * theta + h.phase);
    r = Math.max(minR, Math.min(maxR, r));
    points.push({
      x: CENTER + r * Math.cos(theta),
      y: CENTER + r * Math.sin(theta),
    });
  }
  return points;
}

// ─── Renderer ─────────────────────────────────────────────────────────────────

function renderPuzzleSvg(points: Point[]): string {
  const elements: string[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    elements.push(svgCircle(p.x, p.y, 1.5, { fill: 'black' }));
    elements.push(
      svgText(p.x + 4, p.y - 4, String(i + 1), {
        fontFamily: 'Nunito, sans-serif',
        fontSize: 7,
        fill: 'black',
      }),
    );
  }
  return svgDoc(VIEWPORT, VIEWPORT, elements.join(''));
}

function renderSolutionSvg(points: Point[]): string {
  const polygonPoints = points.map(p => `${p.x},${p.y}`).join(' ');
  const polygon = `<polygon points="${polygonPoints}" fill="none" stroke="black" stroke-width="2" stroke-linejoin="round"/>`;
  return svgDoc(VIEWPORT, VIEWPORT, polygon);
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export const connectDotsEngine: PuzzleEngine = {
  type: 'connect-dots',

  getDefaults(ageRange: AgeRange): Record<string, unknown> {
    return { dotCount: AGE_DOT_COUNT[ageRange] };
  },

  generate(config: PuzzleConfig): GeneratedPuzzle {
    const { ageRange, rng } = config;
    const options = parseEngineOptions('connect-dots', ConnectDotsOptionsSchema, config.options);
    const dotCount = options.dotCount ?? AGE_DOT_COUNT[ageRange];

    const points = generateSilhouette(dotCount, rng);

    return {
      type: 'connect-dots',
      puzzleSvg: renderPuzzleSvg(points),
      solutionSvg: renderSolutionSvg(points),
      metadata: {
        ageRange,
        seed: 0,
        dotCount,
      },
    };
  },
};

registerEngine(connectDotsEngine);

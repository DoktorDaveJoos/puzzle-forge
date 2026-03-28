import type { PuzzleEngine } from './engine.interface.js';

const engines = new Map<string, PuzzleEngine>();

export function registerEngine(engine: PuzzleEngine): void {
  engines.set(engine.type, engine);
}

export function getEngine(type: string): PuzzleEngine {
  const engine = engines.get(type);
  if (!engine) {
    throw new Error(`Unknown engine: "${type}". Available: ${[...engines.keys()].join(', ')}`);
  }
  return engine;
}

export function getAvailableEngines(): string[] {
  return [...engines.keys()];
}

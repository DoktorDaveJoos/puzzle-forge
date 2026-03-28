import { describe, it, expect } from 'vitest';
import { SeededRNG } from '../../src/utils/random.js';

describe('SeededRNG', () => {
  it('produces deterministic floats for the same seed', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(42);
    const values1 = Array.from({ length: 10 }, () => rng1.nextFloat());
    const values2 = Array.from({ length: 10 }, () => rng2.nextFloat());
    expect(values1).toEqual(values2);
  });

  it('produces different values for different seeds', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(99);
    expect(rng1.nextFloat()).not.toEqual(rng2.nextFloat());
  });

  it('nextInt returns integers within range (inclusive)', () => {
    const rng = new SeededRNG(42);
    for (let i = 0; i < 100; i++) {
      const val = rng.nextInt(3, 7);
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThanOrEqual(7);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it('shuffle produces deterministic result', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(42);
    expect(rng1.shuffle([1, 2, 3, 4, 5])).toEqual(rng2.shuffle([1, 2, 3, 4, 5]));
  });

  it('shuffle does not mutate the original array', () => {
    const rng = new SeededRNG(42);
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];
    rng.shuffle(original);
    expect(original).toEqual(copy);
  });

  it('derive creates a child RNG with deterministic output', () => {
    const parent1 = new SeededRNG(42);
    const parent2 = new SeededRNG(42);
    const child1 = parent1.derive(7);
    const child2 = parent2.derive(7);
    expect(child1.nextFloat()).toEqual(child2.nextFloat());
  });
});

import seedrandom from 'seedrandom';

export class SeededRNG {
  private rng: () => number;

  constructor(seed: number) {
    this.rng = seedrandom(String(seed));
  }

  nextFloat(): number {
    return this.rng();
  }

  nextInt(min: number, max: number): number {
    return Math.floor(this.rng() * (max - min + 1)) + min;
  }

  shuffle<T>(array: readonly T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [result[i], result[j]] = [result[j]!, result[i]!];
    }
    return result;
  }

  derive(index: number): SeededRNG {
    const derivedSeed = Math.floor(this.rng() * 2147483647) + index;
    return new SeededRNG(derivedSeed);
  }
}

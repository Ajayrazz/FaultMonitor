// A simple seeded random number generator (Mulberry32)
// Returns a function that produces a number between 0 and 1.
export function createRNG(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Random {
  private rng: () => number;

  constructor(seed: number) {
    this.rng = createRNG(seed);
  }

  // Float between min and max (inclusive of min, exclusive of max)
  float(min: number, max: number): number {
    return this.rng() * (max - min) + min;
  }

  // Integer between min and max (inclusive of min, exclusive of max)
  int(min: number, max: number): number {
    return Math.floor(this.float(min, max));
  }

  // Random item from an array
  choice<T>(array: T[]): T {
    if (array.length === 0) throw new Error('Cannot pick from empty array');
    return array[this.int(0, array.length)];
  }

  // Returns true with given probability [0, 1]
  chance(probability: number): boolean {
    return this.rng() < probability;
  }
}

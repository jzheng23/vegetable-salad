/**
 * Small deterministic PRNG used for board generation, shuffles, and replays.
 * The state is stored on the instance so a game position can be cloned for
 * simulation without sharing future randomness.
 */
export function hashSeed(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value >>> 0;
  const text = String(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export class RNG {
  constructor(seed = 1) {
    this.state = hashSeed(seed);
  }

  /** Uniform value in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform integer in [0, max). */
  int(max) {
    return Math.floor(this.next() * max);
  }

  pick(items) {
    return items[this.int(items.length)];
  }

  shuffle(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const other = this.int(index + 1);
      [items[index], items[other]] = [items[other], items[index]];
    }
    return items;
  }

  clone() {
    const copy = new RNG(0);
    copy.state = this.state;
    return copy;
  }
}

export function rngFrom(seedOrRng) {
  if (seedOrRng instanceof RNG) return seedOrRng.clone();
  if (
    seedOrRng &&
    typeof seedOrRng.next === "function" &&
    typeof seedOrRng.clone === "function"
  ) {
    return seedOrRng.clone();
  }
  return new RNG(seedOrRng ?? 1);
}

// Seeded randomness and smooth value noise: the isle is generated from one integer seed, so a
// link with ?seed=N always grows the same island. No Math.random is used by generation.

/** mulberry32: a small, fast, deterministic 32-bit PRNG. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 0..1 hash of three integers, used for block tint and shader-free detail. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** Smooth 2D value noise in 0..1. */
export function noise2(seed, x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const a = hash3(xi, yi, seed);
  const b = hash3(xi + 1, yi, seed);
  const c = hash3(xi, yi + 1, seed);
  const d = hash3(xi + 1, yi + 1, seed);
  return mix(mix(a, b, u), mix(c, d, u), v);
}

/** Fractal value noise in 0..1: four octaves, each half the size and half the weight. */
export function fbm2(seed, x, y, octaves = 4) {
  let total = 0;
  let weight = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i += 1) {
    total += noise2(seed + i * 1013, x * frequency, y * frequency) * amplitude;
    weight += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return total / weight;
}

/** Pick one entry of an array with the given weights. */
export function weightedPick(random, entries, weights) {
  // Only positive weights are draws: a zero (or negative) table has no distribution to sample, and
  // falls back to the first entry rather than a nonsensical pick.
  let total = 0;
  for (const w of weights) if (w > 0) total += w;
  if (!(total > 0)) return entries[0];
  let roll = random() * total;
  for (let i = 0; i < entries.length; i += 1) {
    roll -= Math.max(0, weights[i]);
    if (roll <= 0) return entries[i];
  }
  return entries[entries.length - 1];
}

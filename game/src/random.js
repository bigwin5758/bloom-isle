// A seeded random source and the two small noises world generation needs.
// Same seed, same island: the screenshots and the tests depend on it.

/** mulberry32: a small, fast, seeded generator returning [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [lo, hi]. */
export function intBetween(random, lo, hi) {
  return lo + Math.floor(random() * (hi - lo + 1));
}

/** Pick one element of `list`. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length) % list.length];
}

/** Hash a lattice point to [0, 1). */
function hash2(x, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smoothed value noise in [0, 1) over the plane, for shorelines and hills. */
export function noise2(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  const top = a + (b - a) * u;
  const bottom = c + (d - c) * u;
  return top + (bottom - top) * v;
}

/** Two octaves of noise2, still in [0, 1). */
export function fbm2(x, z, seed) {
  return noise2(x, z, seed) * 0.65 + noise2(x * 2.1, z * 2.1, seed ^ 0x9e37) * 0.35;
}

// The mesher: walks a chunk's blocks and emits only the faces that meet open sky,
// coloured by the block's own palette, shaded by which way the face looks, and jittered a
// little block by block so a meadow or a slate wall never looks like one flat sheet.
import { AIR, BLOCKS, CHUNK, WORLD } from './config.js';

const { w: W, h: H, d: D } = WORLD;

/** One quad's four corners per face, seen from outside, in cube-local 0..1. */
const FACES = [
  { n: [1, 0, 0], light: 0.88, part: 'side', corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], light: 0.76, part: 'side', corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], light: 1.0, part: 'top', corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], light: 0.48, part: 'bottom', corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], light: 0.94, part: 'side', corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], light: 0.7, part: 'side', corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

/** Parse '#rrggbb' once per block part. */
const PALETTE = BLOCKS.map((block) => ({
  ...block,
  top: hexToRgb(block.top),
  side: hexToRgb(block.side),
  bottom: hexToRgb(block.bottom),
}));

function hexToRgb(hex) {
  if (!hex) return [1, 0, 1];
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** A stable 0..1 hash of a block position, for its own slight shade of the colour. */
function jitter(x, y, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  h = Math.imul(h ^ (h >>> 11), 2654435761);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/**
 * Build one chunk's geometry as interleaved (x, y, z, r, g, b) floats.
 * Faces are emitted where the neighbour is air or outside the world.
 */
export function buildChunk(world, cx, cy, cz, out = []) {
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(W, x0 + CHUNK);
  const y1 = Math.min(H, y0 + CHUNK);
  const z1 = Math.min(D, z0 + CHUNK);
  const blocks = world.blocks;

  for (let y = y0; y < y1; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const kind = blocks[(y * D + z) * W + x];
        if (kind === AIR) continue;
        const def = PALETTE[kind];
        const tint = def.glow ? 1.06 : 0.92 + jitter(x, y, z) * 0.16;
        for (let f = 0; f < 6; f += 1) {
          const face = FACES[f];
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && nz >= 0 && nz < D) {
            if (blocks[(ny * D + nz) * W + nx] !== AIR) continue;
          }
          const rgb = def[face.part] ?? def.side;
          const light = def.glow ? Math.max(face.light, 0.9) : face.light;
          const r = Math.min(1, rgb[0] * tint * light);
          const g = Math.min(1, rgb[1] * tint * light);
          const b = Math.min(1, rgb[2] * tint * light);
          const c = face.corners;
          pushVertex(out, x + c[0][0], y + c[0][1], z + c[0][2], r, g, b);
          pushVertex(out, x + c[1][0], y + c[1][1], z + c[1][2], r, g, b);
          pushVertex(out, x + c[2][0], y + c[2][1], z + c[2][2], r, g, b);
          pushVertex(out, x + c[0][0], y + c[0][1], z + c[0][2], r, g, b);
          pushVertex(out, x + c[2][0], y + c[2][1], z + c[2][2], r, g, b);
          pushVertex(out, x + c[3][0], y + c[3][1], z + c[3][2], r, g, b);
        }
      }
    }
  }
  return out;
}

function pushVertex(out, x, y, z, r, g, b) {
  out.push(x, y, z, r, g, b);
}

/**
 * A soft cloud bank: flat white slabs far below and around the island, so the fall has a
 * bottom to the eye and the horizon reads as sky.
 */
export function buildClouds(random) {
  const out = [];
  for (let i = 0; i < 26; i += 1) {
    const cx = Math.round(-30 + random() * 125);
    const cz = Math.round(-30 + random() * 125);
    const cy = Math.round(-9 + random() * 14 - (random() < 0.5 ? 4 : 0));
    const w = 6 + Math.floor(random() * 10);
    const dd = 5 + Math.floor(random() * 8);
    const h = 1 + Math.floor(random() * 2);
    // A little occupancy grid per bank, so only the outer faces of the bank are drawn.
    const cells = new Set();
    for (let x = 0; x < w; x += 1) {
      for (let z = 0; z < dd; z += 1) {
        const border = x === 0 || z === 0 || x === w - 1 || z === dd - 1;
        if (border && random() < 0.3) continue;
        const tall = random() < 0.14;
        for (let y = 0; y < (tall ? h + 1 : h); y += 1) cells.add(`${x},${y},${z}`);
      }
    }
    const shade = 0.9 + random() * 0.1;
    for (const key of cells) {
      const [x, y, z] = key.split(',').map(Number);
      for (const face of FACES) {
        if (cells.has(`${x + face.n[0]},${y + face.n[1]},${z + face.n[2]}`)) continue;
        const c = face.corners;
        const light = face.light * 0.55 + 0.46;
        const r = Math.min(1, 0.99 * shade * light);
        const g = Math.min(1, 0.99 * shade * light);
        const b = Math.min(1, 1.0 * shade * light);
        for (const [i0, i1, i2] of [[0, 1, 2], [0, 2, 3]]) {
          for (const k of [i0, i1, i2]) {
            pushVertex(out, cx + x + c[k][0], cy + y + c[k][1], cz + z + c[k][2], r, g, b);
          }
        }
      }
    }
  }
  return new Float32Array(out);
}

/** A simple cube mesh (0..1) used for a growing sprout in the world. */
export function buildSproutFace(out, x, y, z, size, r, g, b, lift = 0) {
  const s = size;
  const ox = x + (1 - s) / 2;
  const oy = y + lift;
  const oz = z + (1 - s) / 2;
  for (const face of FACES) {
    const light = face.light;
    const cr = Math.min(1, r * light);
    const cg = Math.min(1, g * light);
    const cb = Math.min(1, b * light);
    const c = face.corners;
    for (const [i0, i1, i2] of [[0, 1, 2], [0, 2, 3]]) {
      for (const k of [i0, i1, i2]) {
        pushVertex(out, ox + c[k][0] * s, oy + c[k][1] * s * 1.6, oz + c[k][2] * s, cr, cg, cb);
      }
    }
  }
  return out;
}

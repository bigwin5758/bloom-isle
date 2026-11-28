// Turns the voxel grid into triangles. Faces that touch a solid block are dropped, the rest get a
// flat colour with a per-block tint, baked ambient occlusion in the corners and a little sun
// shading. Bloom blocks are drawn as two crossed quads instead of a cube, so a flower drift reads
// as plants rather than a wall of boxes.
import { AIR, BLOOM, BLOCKS, WATER } from './config.js';
import { hash3 } from './random.js';
import { CHUNK, getBlock } from './world.js';

/** Floats per vertex: position, colour, uv, block type, glow. */
export const STRIDE = 10;
/** Six vertices per quad, as two triangles that share the 0-2 diagonal. */
const QUAD_ORDER = [0, 1, 2, 0, 2, 3];

// Each face: its normal, its four corners (counter-clockwise from outside), and the two in-face
// axes used to find the three neighbours that shadow a corner.
const FACES = [
  { n: [1, 0, 0], o: [1, 0, 1], u: [0, 0, -1], v: [0, 1, 0], shade: 0.86 },
  { n: [-1, 0, 0], o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.78 },
  { n: [0, 1, 0], o: [0, 1, 1], u: [1, 0, 0], v: [0, 0, -1], shade: 1.0 },
  { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.62 },
  { n: [0, 0, 1], o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.94 },
  { n: [0, 0, -1], o: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0], shade: 0.74 },
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AO = [0.55, 0.72, 0.88, 1.0];
const BLOCK_COLORS = BLOCKS.map((block) => block.colors.map(parseColor));

function parseColor(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function faceColor(id, face) {
  const colors = BLOCK_COLORS[id];
  if (face === 2) return colors[0];
  if (face === 3) return colors[2];
  return colors[1];
}

class Builder {
  constructor() {
    this.values = [];
  }

  pushVertex(vertex) {
    for (let i = 0; i < vertex.length; i += 1) this.values.push(vertex[i]);
  }

  /** Four corners in winding order become six vertices. */
  quad(corners) {
    for (const index of QUAD_ORDER) this.pushVertex(corners[index]);
  }

  get result() {
    return { data: new Float32Array(this.values), vertices: this.values.length / STRIDE };
  }
}

function opaqueAt(world, x, y, z) {
  const id = getBlock(world, x, y, z);
  return id !== AIR && id !== WATER && BLOCKS[id].solid;
}

/** Build one chunk's opaque and water triangles. */
export function buildChunk(world, chunkX, chunkZ) {
  const solid = new Builder();
  const water = new Builder();
  const x0 = chunkX * CHUNK;
  const z0 = chunkZ * CHUNK;
  const x1 = Math.min(x0 + CHUNK, world.sizeX);
  const z1 = Math.min(z0 + CHUNK, world.sizeZ);

  for (let x = x0; x < x1; x += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let y = 0; y < world.sizeY; y += 1) {
        const id = getBlock(world, x, y, z);
        if (id === AIR) continue;

        if (id === BLOOM) {
          addBloom(solid, x, y, z);
          continue;
        }
        if (id === WATER) {
          addWater(water, world, x, y, z);
          continue;
        }

        const tint = 0.94 + hash3(x, y, z) * 0.12;
        for (let f = 0; f < 6; f += 1) {
          const face = FACES[f];
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (opaqueAt(world, nx, ny, nz)) continue;

          const color = faceColor(id, f);
          const shade = face.shade * tint;
          const glow = BLOCKS[id].glow;
          const corners = [];

          for (let c = 0; c < 4; c += 1) {
            const [s, t] = CORNERS[c];
            const px = x + face.o[0] + face.u[0] * s + face.v[0] * t;
            const py = y + face.o[1] + face.u[1] * s + face.v[1] * t;
            const pz = z + face.o[2] + face.u[2] * s + face.v[2] * t;

            const du = s === 1 ? face.u : [-face.u[0], -face.u[1], -face.u[2]];
            const dv = t === 1 ? face.v : [-face.v[0], -face.v[1], -face.v[2]];
            const s1 = opaqueAt(world, nx + du[0], ny + du[1], nz + du[2]) ? 1 : 0;
            const s2 = opaqueAt(world, nx + dv[0], ny + dv[1], nz + dv[2]) ? 1 : 0;
            const corner = opaqueAt(world, nx + du[0] + dv[0], ny + du[1] + dv[1], nz + du[2] + dv[2]) ? 1 : 0;
            const level = s1 && s2 ? 0 : 3 - (s1 + s2 + corner);
            const ao = AO[level];

            corners.push([px, py, pz, color[0] * shade * ao, color[1] * shade * ao, color[2] * shade * ao, s, 1 - t, id, glow]);
          }
          solid.quad(corners);
        }
      }
    }
  }

  return { opaque: solid.result, water: water.result };
}

function addWater(builder, world, x, y, z) {
  for (let f = 0; f < 6; f += 1) {
    if (f === 3) continue;
    const face = FACES[f];
    const neighbor = getBlock(world, x + face.n[0], y + face.n[1], z + face.n[2]);
    if (neighbor !== AIR && neighbor !== WATER) continue;
    const color = faceColor(WATER, f);
    const shade = face.shade * 1.04;
    const corners = [];
    for (let c = 0; c < 4; c += 1) {
      const [s, t] = CORNERS[c];
      const px = x + face.o[0] + face.u[0] * s + face.v[0] * t;
      const py = y + face.o[1] + face.u[1] * s + face.v[1] * t;
      const pz = z + face.o[2] + face.u[2] * s + face.v[2] * t;
      corners.push([px, py, pz, color[0] * shade, color[1] * shade, color[2] * shade, s, 1 - t, WATER, 0]);
    }
    builder.quad(corners);
  }
}

/** Two crossed quads, both sides, plus a short stem, for a flower block. */
function addBloom(builder, x, y, z) {
  const color = faceColor(BLOOM, 2);
  const glow = BLOCKS[BLOOM].glow;
  const inset = 0.16;
  const planes = [
    [[x + inset, z + inset], [x + 1 - inset, z + 1 - inset]],
    [[x + 1 - inset, z + inset], [x + inset, z + 1 - inset]],
  ];
  for (const [a, b] of planes) {
    for (const flip of [false, true]) {
      const base = flip ? [b, a] : [a, b];
      const corners = [
        [base[0][0], y, base[0][1], color[0], color[1], color[2], 0, 0, BLOOM, glow],
        [base[1][0], y, base[1][1], color[0], color[1], color[2], 1, 0, BLOOM, glow],
        [base[1][0], y + 1, base[1][1], color[0], color[1], color[2], 1, 1, BLOOM, glow],
        [base[0][0], y + 1, base[0][1], color[0], color[1], color[2], 0, 1, BLOOM, glow],
      ];
      builder.quad(corners);
    }
  }
  const stemColor = [0.25, 0.52, 0.28];
  // The stem is a thin sheaf of quads, so it needs both windings: one winding per face is culled
  // from every angle behind it, and the stem would wink out as you walk around a drift.
  const lean = (hash3(x, y, z) - 0.5) * 0.08;
  for (const face of [FACES[0], FACES[1], FACES[4], FACES[5]]) {
    const fx = x + 0.5;
    const fz = z + 0.5;
    const corners = [];
    for (let c = 0; c < 4; c += 1) {
      const [s, t] = CORNERS[c];
      const px = fx + face.u[0] * 0.06 * s + face.n[0] * 0.05 + lean * t;
      const py = y + t * 0.42;
      const pz = fz + face.u[2] * 0.06 * s + face.n[2] * 0.05;
      corners.push([px, py, pz, stemColor[0], stemColor[1], stemColor[2], s, t, 5, 0]);
    }
    builder.quad(corners);
    builder.quad(corners.slice().reverse());
  }
}

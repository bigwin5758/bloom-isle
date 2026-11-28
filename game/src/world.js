// The island itself: a voxel grid, its blocks, and the seeded generation that carves the
// meadow, the pond, the timber, the crystal outcrops, the seed pods and the sky islets.
import {
  AIR, BLOOM, CRYSTAL, DIRT, GRASS, GROUND, LEAF, POD, POD_LOOT, SAND, STONE, WATER, WOOD, WORLD,
} from './config.js';
import { createRandom, fbm2, intBetween, noise2 } from './random.js';

const { w: W, h: H, d: D } = WORLD;

/** Chunk coordinates of a block, so only the touched chunks are re-meshed. */
export function chunkOf(x, y, z, size) {
  return [Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)];
}

export class World {
  constructor() {
    this.blocks = new Uint8Array(W * H * D);
    this.dirty = new Set();
    /** Cells the player planted and waited for: only these give a seed back. */
    this.grownCells = new Set();
    this.seed = 0;
    this.pods = [];
    this.islets = [];
    this.spawn = { x: 32.5, y: GROUND + 1, z: 32.5 };
    this.pond = null;
  }

  index(x, y, z) {
    return (y * D + z) * W + x;
  }

  inside(x, y, z) {
    return x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.blocks[this.index(x, y, z)];
  }

  /** Write a block and mark the chunks around it for re-meshing. */
  set(x, y, z, kind, size = 16) {
    if (!this.inside(x, y, z)) return false;
    const i = this.index(x, y, z);
    if (this.blocks[i] === kind) return false;
    this.blocks[i] = kind;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const cx = Math.floor((x + dx) / size);
          const cy = Math.floor((y + dy) / size);
          const cz = Math.floor((z + dz) / size);
          this.dirty.add(`${cx},${cy},${cz}`);
        }
      }
    }
    return true;
  }

  /** The y of the first air cell above the ground at (x, z), or -1 for open sky. */
  surfaceAt(x, z) {
    for (let y = H - 2; y >= 1; y -= 1) {
      if (this.get(x, y, z) !== AIR) return y + 1;
    }
    return -1;
  }

  generate(seed) {
    this.seed = seed;
    this.blocks.fill(AIR);
    this.dirty.clear();
    this.grownCells.clear();
    this.pods = [];
    const random = createRandom(seed);
    const cx = W / 2;
    const cz = D / 2;
    this.pond = { x: Math.round(cx + 9), z: Math.round(cz - 7), r: 5.4 };
    const shore = (x, z) => 18.5 + fbm2(x * 0.085, z * 0.085, seed) * 3 - 1.5;

    // The island: a bowl of slate under soil under meadow, thinning toward its rim.
    for (let x = 0; x < W; x += 1) {
      for (let z = 0; z < D; z += 1) {
        const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
        const rim = shore(x, z);
        if (dist > rim) continue;
        const edge = Math.min(1, (rim - dist) / 4);
        const hill = (noise2(x * 0.12, z * 0.12, seed ^ 0x51ed) - 0.5) * 5;
        const surface = Math.round(GROUND + hill * (0.35 + edge * 0.65));
        const depth = Math.round(3 + edge * 11 + noise2(x * 0.2, z * 0.2, seed ^ 0x77) * 2);
        for (let y = surface - depth; y <= surface; y += 1) {
          if (y < 1) continue;
          let kind = STONE;
          if (y > surface - 3) kind = DIRT;
          if (y === surface) kind = GRASS;
          this.blocks[this.index(x, y, z)] = kind;
        }
      }
    }

    // The pond: one cell of springwater in a dune bottom, with a dune ring for a shore.
    const { x: px, z: pz, r: pr } = this.pond;
    for (let x = Math.floor(px - pr - 2); x <= px + pr + 2; x += 1) {
      for (let z = Math.floor(pz - pr - 2); z <= pz + pr + 2; z += 1) {
        const dist = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
        const top = this.surfaceAt(x, z) - 1;
        if (top < 2) continue;
        if (dist <= pr - 1) {
          // One block down from the meadow: air above, water in the hollow, dune bottom.
          this.blocks[this.index(x, top, z)] = AIR;
          this.blocks[this.index(x, top - 1, z)] = WATER;
          this.blocks[this.index(x, top - 2, z)] = SAND;
        } else if (dist <= pr) {
          // The shore: dune where the meadow meets the water.
          this.blocks[this.index(x, top, z)] = SAND;
          this.blocks[this.index(x, top - 1, z)] = SAND;
        }
      }
    }

    // Wild bloom patches across the meadow.
    const inPond = (x, z) => Math.hypot(x - px, z - pz) < pr + 1.5;
    for (let i = 0; i < 140; i += 1) {
      const x = intBetween(random, 4, W - 5);
      const z = intBetween(random, 4, D - 5);
      if (inPond(x, z)) continue;
      const y = this.surfaceAt(x, z);
      if (y < 2 || this.get(x, y - 1, z) !== GRASS || this.get(x, y, z) !== AIR) continue;
      if (random() < 0.55) this.blocks[this.index(x, y, z)] = BLOOM;
    }

    // Timber: a handful of trunks with lumpy canopies, kept off the pond and the rim.
    const trees = [];
    for (let attempt = 0; attempt < 400 && trees.length < 7; attempt += 1) {
      const x = intBetween(random, 8, W - 9);
      const z = intBetween(random, 8, D - 9);
      const dist = Math.hypot(x - cx, z - cz);
      if (dist > shore(x, z) - 5 || inPond(x, z)) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 6)) continue;
      const y = this.surfaceAt(x, z);
      if (y < 2 || this.get(x, y - 1, z) !== GRASS) continue;
      trees.push({ x, y, z });
      this.growTree(x, y, z, random);
    }

    // Crystal outcrops: glowing spires pushing up at the island's rim.
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + random() * 0.7;
      const rad = 12 + random() * 5;
      const x = Math.round(cx + Math.cos(angle) * rad);
      const z = Math.round(cz + Math.sin(angle) * rad);
      if (inPond(x, z)) continue;
      const y = this.surfaceAt(x, z);
      if (y < 2) continue;
      const height = intBetween(random, 2, 4);
      for (let k = 0; k < height; k += 1) this.blocks[this.index(x, y + k, z)] = CRYSTAL;
      this.blocks[this.index(x + 1, y, z)] = CRYSTAL;
      if (random() < 0.5) this.blocks[this.index(x, y + 1, z + 1)] = CRYSTAL;
    }

    // The sky islets, each holding a seed pod. A grown bridge of slate reaches them.
    const islets = [];
    this.islets = islets;
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + 0.55;
      const rad = 29;
      const ix = Math.round(cx + Math.cos(angle) * rad);
      const iz = Math.round(cz + Math.sin(angle) * rad);
      const top = Math.round(GROUND - 1 + (i % 2 === 0 ? 1 : -2));
      islets.push({ x: ix, z: iz, y: top });
      this.carveIslet(ix, top, iz, 2.6, random);
    }

    // Seed pods: two on the meadow, one on every islet.
    const podSpots = [
      { x: Math.round(cx - 11), z: Math.round(cz + 8) },
      { x: Math.round(cx + 6), z: Math.round(cz + 12) },
      ...islets.map((i) => ({ x: i.x, z: i.z })),
    ];
    podSpots.forEach((spot, i) => {
      const y = this.surfaceAt(spot.x, spot.z);
      if (y < 1) return;
      const loot = POD_LOOT[i % POD_LOOT.length];
      this.blocks[this.index(spot.x, y, spot.z)] = POD;
      this.pods.push({ x: spot.x, y, z: spot.z, loot });
      // A lily ring of bloom around each pod, so it reads from a distance.
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const by = this.surfaceAt(spot.x + dx, spot.z + dz);
        if (by > 0 && this.get(spot.x + dx, by, spot.z + dz) === AIR && random() < 0.6) {
          this.blocks[this.index(spot.x + dx, by, spot.z + dz)] = BLOOM;
        }
      }
    });

    const spawnY = this.surfaceAt(Math.round(cx), Math.round(cz));
    this.spawn = { x: cx, y: spawnY > 0 ? spawnY + 0.2 : GROUND + 1, z: cz };
    this.dirty.clear();
    return this;
  }

  carveIslet(ix, top, iz, radius, random) {
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx += 1) {
      for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz += 1) {
        const dist = Math.hypot(dx, dz);
        if (dist > radius) continue;
        const x = ix + dx;
        const z = iz + dz;
        if (!this.inside(x, top, z)) continue;
        const thick = Math.max(1, Math.round((radius - dist) * 1.6 + 1));
        for (let y = top - thick; y <= top; y += 1) {
          if (y < 1) continue;
          let kind = STONE;
          if (y >= top - 1) kind = GRASS;
          else if (y >= top - thick + 1) kind = DIRT;
          this.blocks[this.index(x, y, z)] = kind;
        }
        if (random() < 0.18 && dist < radius - 0.8) {
          this.blocks[this.index(x, top + 1, z)] = BLOOM;
        }
      }
    }
  }

  growTree(x, y, z, random) {
    const height = intBetween(random, 4, 6);
    for (let k = 0; k < height; k += 1) this.blocks[this.index(x, y + k, z)] = WOOD;
    const crown = y + height;
    for (let dy = -1; dy <= 2; dy += 1) {
      const radius = dy <= 0 ? 2 : dy === 1 ? 1.6 : 1;
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (Math.hypot(dx, dz) > radius + random() * 0.5) continue;
          const bx = x + dx;
          const by = crown + dy;
          const bz = z + dz;
          if (!this.inside(bx, by, bz)) continue;
          if (this.get(bx, by, bz) !== AIR) continue;
          this.blocks[this.index(bx, by, bz)] = LEAF;
        }
      }
    }
  }

  /** True when the player would be stopped by the block at this cell. */
  solidAt(x, y, z) {
    const kind = this.get(Math.floor(x), Math.floor(y), Math.floor(z));
    return BLOCKS_SOLID[kind] === true;
  }
}

/** Which kinds stop the player; kept as a flat table for the physics loop. */
export const BLOCKS_SOLID = [false, true, true, true, true, true, true, true, true, true, true];

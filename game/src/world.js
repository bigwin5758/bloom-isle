// The island's voxel store and its one generator. A single island floats in the sky: a rounded
// plate of turf, loam and slate with a pond, trees, flower drifts and crystal outcrops, ringed by
// three much smaller islets. Seed pods are tucked into the island and onto the islets.
import {
  AIR, BLOOM, BLOCKS, CENTER, CRYSTAL, DIRT, GRASS, ISLE, ISLETS, LEAF, POD, SAND, STONE, WATER, WOOD, WORLD,
} from './config.js';
import { createRandom, fbm2 } from './random.js';

export const CHUNK = 16;
export const CHUNKS_X = Math.ceil(WORLD.sx / CHUNK);
export const CHUNKS_Z = Math.ceil(WORLD.sz / CHUNK);

/** A world is a flat Uint8Array of block ids plus the bookkeeping the mesher and rules need. */
export function createWorld(seed) {
  const world = {
    seed,
    sizeX: WORLD.sx,
    sizeY: WORLD.sy,
    sizeZ: WORLD.sz,
    data: new Uint8Array(WORLD.sx * WORLD.sy * WORLD.sz),
    pods: [],
    trees: [],
    dirty: new Set(),
    revision: 0,
    spawn: { x: CENTER.x + 0.5, y: ISLE.top + 2, z: CENTER.z + 0.5 },
  };
  generate(world, seed);
  return world;
}

export function index(world, x, y, z) {
  return (y * world.sizeZ + z) * world.sizeX + x;
}

export function inBounds(world, x, y, z) {
  return x >= 0 && y >= 0 && z >= 0 && x < world.sizeX && y < world.sizeY && z < world.sizeZ;
}

export function getBlock(world, x, y, z) {
  if (!inBounds(world, x, y, z)) return AIR;
  return world.data[index(world, x, y, z)];
}

export function setBlock(world, x, y, z, id) {
  if (!inBounds(world, x, y, z)) return;
  const i = index(world, x, y, z);
  if (world.data[i] === id) return;
  world.data[i] = id;
  world.revision += 1;
  markChunk(world, x, z);
  // A block on a chunk seam changes the neighbour's visible faces too.
  if (x % CHUNK === 0) markChunk(world, x - 1, z);
  if (x % CHUNK === CHUNK - 1) markChunk(world, x + 1, z);
  if (z % CHUNK === 0) markChunk(world, x, z - 1);
  if (z % CHUNK === CHUNK - 1) markChunk(world, x, z + 1);
}

export function markChunk(world, x, z) {
  if (x < 0 || z < 0 || x >= world.sizeX || z >= world.sizeZ) return;
  world.dirty.add(`${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`);
}

export function isSolid(world, x, y, z) {
  return BLOCKS[getBlock(world, x, y, z)].solid;
}

/** A ray can hit it and a seed can be planted against it. */
export function isTargetable(world, x, y, z) {
  const block = BLOCKS[getBlock(world, x, y, z)];
  return block.target && getBlock(world, x, y, z) !== WATER;
}

/** The height of the highest solid or plant block in a column, or -1. */
export function surfaceY(world, x, z) {
  for (let y = world.sizeY - 1; y >= 0; y -= 1) {
    const id = getBlock(world, x, y, z);
    if (id !== AIR && id !== WATER && BLOCKS[id].solid) return y;
  }
  return -1;
}

function put(world, x, y, z, id) {
  if (!inBounds(world, x, y, z)) return;
  world.data[index(world, x, y, z)] = id;
}

function fillColumn(world, x, z, top, bottom, topId, midId, deepId) {
  for (let y = bottom; y <= top; y += 1) {
    let id = deepId;
    if (y === top) id = topId;
    else if (y >= top - 3) id = midId;
    put(world, x, y, z, id);
  }
}

function generate(world, seed) {
  const random = createRandom(seed * 2654435761 + 17);
  const { x: cx, z: cz } = CENTER;
  const pondX = cx + ISLE.pondAt.x;
  const pondZ = cz + ISLE.pondAt.z;

  // The main isle: a noisy disc whose edge sinks and whose underside tapers to a point.
  for (let x = 0; x < world.sizeX; x += 1) {
    for (let z = 0; z < world.sizeZ; z += 1) {
      const dx = x - cx;
      const dz = z - cz;
      const dist = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);
      const edge = ISLE.radius + (fbm2(seed + 3, Math.cos(angle) * 2.1 + 8, Math.sin(angle) * 2.1 + 8) - 0.5) * 6.5;
      if (dist > edge) continue;

      const rise = (fbm2(seed + 11, x * 0.075, z * 0.075) - 0.5) * 4.4;
      const top = Math.round(ISLE.top + rise * (1 - Math.pow(dist / edge, 2)) - 2.4 * Math.pow(dist / edge, 2));
      const thickness = 3 + 9 * Math.sqrt(Math.max(0, 1 - Math.pow(dist / edge, 2))) + fbm2(seed + 23, x * 0.2, z * 0.2) * 3;
      const bottom = Math.max(3, Math.round(top - thickness));
      const beach = Math.abs(dist - edge) < 1.5 ? SAND : GRASS;
      fillColumn(world, x, z, top, bottom, beach, DIRT, STONE);

      // A few slate knobs break the turf, so stone is mineable without digging far.
      if (fbm2(seed + 41, x * 0.16, z * 0.16) > 0.68 && top > ISLE.top - 4) put(world, x, top, z, STONE);
    }
  }

  // The pond: sand-rimmed, two blocks of water over a sand floor.
  for (let x = 0; x < world.sizeX; x += 1) {
    for (let z = 0; z < world.sizeZ; z += 1) {
      const d = Math.hypot(x - pondX, z - pondZ);
      if (d > ISLE.pondRadius + 1.6) continue;
      const top = surfaceY(world, x, z);
      if (top < 0) continue;
      if (d <= ISLE.pondRadius) {
        put(world, x, top - 2, z, SAND);
        put(world, x, top - 1, z, WATER);
        put(world, x, top, z, WATER);
        for (let y = top + 1; y < top + 4; y += 1) put(world, x, y, z, AIR);
      } else {
        put(world, x, top, z, SAND);
      }
    }
  }

  // Trees: a straight trunk with a leafy crown, kept off the pond.
  let planted = 0;
  for (let tries = 0; tries < 400 && planted < 5; tries += 1) {
    const a = random() * Math.PI * 2;
    const r = 4 + random() * (ISLE.radius - 7);
    const x = Math.round(cx + Math.cos(a) * r);
    const z = Math.round(cz + Math.sin(a) * r);
    if (Math.hypot(x - pondX, z - pondZ) < ISLE.pondRadius + 3) continue;
    if (world.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
    const top = surfaceY(world, x, z);
    if (top < 0 || getBlock(world, x, top, z) !== GRASS) continue;

    const height = 3 + Math.floor(random() * 3);
    for (let i = 1; i <= height; i += 1) put(world, x, top + i, z, WOOD);
    const crownY = top + height;
    for (let ox = -2; ox <= 2; ox += 1) {
      for (let oz = -2; oz <= 2; oz += 1) {
        for (let oy = -1; oy <= 1; oy += 1) {
          const d = Math.abs(ox) + Math.abs(oz) + Math.abs(oy) * 1.4;
          if (d > 3.2 || (ox === 0 && oz === 0 && oy === -1)) continue;
          if (getBlock(world, x + ox, crownY + oy, z + oz) === AIR) put(world, x + ox, crownY + oy, z + oz, LEAF);
        }
      }
    }
    put(world, x, crownY + 2, z, LEAF);
    world.trees.push({ x, y: crownY, z });
    planted += 1;
  }

  // Crystal outcrops: bright shelves of it on the turf, the isle's landmark from a distance.
  const outcrops = [
    { x: cx - 11, z: cz - 7 },
    { x: cx + 10, z: cz + 9 },
  ];
  for (const spot of outcrops) {
    for (let i = 0; i < 7; i += 1) {
      const ox = Math.round((random() - 0.5) * 5);
      const oz = Math.round((random() - 0.5) * 5);
      const x = spot.x + ox;
      const z = spot.z + oz;
      const top = surfaceY(world, x, z);
      if (top < 0) continue;
      if (Math.hypot(x - pondX, z - pondZ) < ISLE.pondRadius + 1) continue;
      const height = 1 + Math.floor(random() * 3);
      for (let h = 1; h <= height; h += 1) put(world, x, top + h, z, CRYSTAL);
    }
  }

  // Flower drifts: the bloom blocks the player will learn to grow.
  for (let i = 0; i < 46; i += 1) {
    const a = random() * Math.PI * 2;
    const r = random() * (ISLE.radius - 2);
    const x = Math.round(cx + Math.cos(a) * r);
    const z = Math.round(cz + Math.sin(a) * r);
    if (Math.hypot(x - pondX, z - pondZ) < ISLE.pondRadius + 2.5) continue;
    const top = surfaceY(world, x, z);
    if (top < 0 || getBlock(world, x, top, z) !== GRASS) continue;
    if (getBlock(world, x, top + 1, z) !== AIR) continue;
    put(world, x, top + 1, z, BLOOM);
  }

  // Three seed pods on the main isle, partly buried so they read as finds, not decoration.
  const podSpots = [
    { a: 0.9, r: 13.5 },
    { a: 3.5, r: 11.5 },
    { a: 5.6, r: 14.2 },
  ];
  for (const spot of podSpots) {
    const x = Math.round(cx + Math.cos(spot.a) * spot.r);
    const z = Math.round(cz + Math.sin(spot.a) * spot.r);
    const top = surfaceY(world, x, z);
    if (top < 0) continue;
    put(world, x, top, z, POD);
    world.pods.push({ x, y: top, z });
  }

  // The three islets: each a small garden with one pod and a crystal vein.
  const isletSpots = [];
  for (const islet of ISLETS) {
    const ix = Math.round(cx + Math.cos(islet.angle) * islet.dist);
    const iz = Math.round(cz + Math.sin(islet.angle) * islet.dist);
    isletSpots.push({ x: ix, z: iz, top: islet.top });
    for (let x = ix - 8; x <= ix + 8; x += 1) {
      for (let z = iz - 8; z <= iz + 8; z += 1) {
        const d = Math.hypot(x - ix, z - iz);
        const edge = islet.radius + (fbm2(seed + 61 + islet.angle, x * 0.3, z * 0.3) - 0.5) * 2.4;
        if (d > edge) continue;
        const top = Math.round(islet.top + (fbm2(seed + 71, x * 0.25, z * 0.25) - 0.5) * 2 - 2.5 * Math.pow(d / edge, 2));
        const thickness = 2 + 4.5 * Math.sqrt(Math.max(0, 1 - Math.pow(d / edge, 2)));
        fillColumn(world, x, z, top, Math.round(top - thickness), GRASS, DIRT, STONE);
      }
    }
    const top = surfaceY(world, ix, iz);
    if (top > 0) {
      put(world, ix, top, iz, POD);
      world.pods.push({ x: ix, y: top, z: iz, rare: true });
      put(world, ix + 2, top, iz - 1, CRYSTAL);
      put(world, ix + 2, top + 1, iz - 1, CRYSTAL);
      put(world, ix - 2, top + 1, iz + 2, BLOOM);
      put(world, ix + 1, top + 1, iz + 2, BLOOM);
    }
  }

  // Spawn on the turf at the middle, looking toward the pond. Whatever grew on that column (a tree
  // trunk, a flower, a crystal) is cleared first, so the walker never starts inside a block.
  const spawnTop = surfaceY(world, cx, cz + 2);
  const spawnY = spawnTop < 0 ? ISLE.top : spawnTop;
  for (let y = spawnY + 1; y <= spawnY + 4; y += 1) put(world, cx, y, cz + 2, AIR);
  world.spawn = { x: cx + 0.5, y: spawnY + 1.02, z: cz + 2.5 };
  world.spawnYaw = Math.PI;
  world.pond = { x: pondX, z: pondZ };
  world.islets = isletSpots;
  world.dirty.clear();
  for (let chx = 0; chx < CHUNKS_X; chx += 1) for (let chz = 0; chz < CHUNKS_Z; chz += 1) world.dirty.add(`${chx},${chz}`);
  world.revision += 1;
}

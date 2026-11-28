// Bloom Isle: every tuning number and definition in one place.
// A block is a 1-unit cube; the island is a floating slab in a small voxel sea of sky.
// Colours are the game's own: soft pastel foliage, warm soil, glowing bloom and crystal.

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The floating island's voxel grid: x is east, y is up, z is south. */
export const WORLD = { w: 64, h: 40, d: 64 };
/** The y the grass sits at on the flat middle of the island. */
export const GROUND = 22;
/** Chunks the world is meshed in, so one grown block rebuilds only its own chunk. */
export const CHUNK = 16;

/** Block kinds. Keep them few and legible. */
export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAF = 5;
export const BLOOM = 6;
export const CRYSTAL = 7;
export const SAND = 8;
export const WATER = 9;
export const POD = 10;

/**
 * Each block kind: its name, the colour of its top, its sides and its underside,
 * whether the player is stopped by it, and whether it lights its own faces.
 */
export const BLOCKS = [
  { name: 'Air', top: null, side: null, bottom: null, solid: false, glow: false },
  { name: 'Meadow', top: '#7fd06a', side: '#8a6a4a', bottom: '#6f533a', solid: true, glow: false },
  { name: 'Soil', top: '#8a6a4a', side: '#7d5f43', bottom: '#6f533a', solid: true, glow: false },
  { name: 'Slate', top: '#a3adb8', side: '#8f99a4', bottom: '#7d868f', solid: true, glow: false },
  { name: 'Timber', top: '#c39a6b', side: '#a87c52', bottom: '#8f6845', solid: true, glow: false },
  { name: 'Canopy', top: '#5cbb74', side: '#4da364', bottom: '#438f57', solid: true, glow: false },
  { name: 'Bloom', top: '#ff8ec8', side: '#e06aa8', bottom: '#c8578f', solid: true, glow: true },
  { name: 'Crystal', top: '#9cf0ff', side: '#6fd8f0', bottom: '#5cc0d8', solid: true, glow: true },
  { name: 'Dune', top: '#f2dfae', side: '#e3cd98', bottom: '#cfb883', solid: true, glow: false },
  { name: 'Spring', top: '#a6e6f2', side: '#7fd2e4', bottom: '#6cbccd', solid: true, glow: false },
  { name: 'Seedpod', top: '#c99af5', side: '#a97ce0', bottom: '#8f66c4', solid: true, glow: true },
];

/**
 * The six seed kinds the Bloom Index counts. Each one grows into its own block.
 * `grow` is how many seconds a sprout takes to become a full block.
 */
export const SEEDS = [
  { name: 'Bloomseed', block: BLOOM, grow: 7, tint: '#ff9ad1' },
  { name: 'Grassseed', block: GRASS, grow: 5, tint: '#8ee07a' },
  { name: 'Stoneseed', block: STONE, grow: 9, tint: '#b8c2cc' },
  { name: 'Woodseed', block: WOOD, grow: 8, tint: '#d3a878' },
  { name: 'Crystalseed', block: CRYSTAL, grow: 11, tint: '#a9f1ff' },
  { name: 'Sandseed', block: SAND, grow: 6, tint: '#f6e6bb' },
];

/** Which seed a broken block yields: the block's own seed, or -1 for nothing. */
export const BLOCK_SEED = { 1: 1, 3: 2, 4: 3, 6: 0, 7: 4, 8: 5 };
/** Blocks that only grow from a seed: harvesting these is what feeds the loop. */
export const CULTIVATED = { 1: true, 3: true, 4: true, 6: true, 7: true, 8: true };

/** How many sprouts may stand at once, and how big a sprout is at each stage. */
export const SPROUT_SCALE = [0.36, 0.6, 0.84];

export const PLAYER = {
  width: 0.62,
  height: 1.78,
  eye: 1.62,
  speed: 4.6,
  sprint: 7.2,
  jump: 8.4,
  gravity: 26,
  reach: 6.5,
  climbStep: 0.6,
};

export const LIVES = 3;
/** Falling below this height means the player left the island and is falling. */
export const VOID_Y = 0;

/** Starting seeds: two kinds are known, four more hide in seed pods around the isle. */
export const START_SEEDS = { 0: 3, 1: 6 };
/** What each seed pod hands over when it is opened. */
export const POD_LOOT = [
  { seed: 2, count: 3 },
  { seed: 3, count: 3 },
  { seed: 5, count: 3 },
  { seed: 4, count: 2 },
  { seed: 2, count: 2 },
  { seed: 0, count: 4 },
];

export const SCORE = { grow: 15, pod: 60, discover: 25, harvestRare: 10 };

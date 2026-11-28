// Every tuning number of Bloom Isle in one place: the floating isle's size and generation,
// the block kinds, the six seed species, the player's body, and the screen modes.
// Blocks are the unit of length; seconds are the unit of time.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The floating isle's bounding box, in blocks. */
export const WORLD = { sx: 88, sy: 48, sz: 88 };
/** The isle's middle column: all generation is measured from here. */
export const CENTER = { x: 44, z: 44 };

/** How many seed species the Bloom Index asks for. */
export const SPECIES_COUNT = 6;
/** How many falls the player survives. */
export const LIVES = 3;
/** Blocks are broken within this reach, in blocks. */
export const REACH = 6;
/** Fall below this height and the isle has lost you. */
export const VOID_Y = -24;

/** Screen modes. */
export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_OVER = 'over';
export const MODE_WON = 'won';

// Block ids. Everything above 0 is targetable, but only `solid` blocks stop the player.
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
 * Each block kind: its name, whether it stops the player, whether a ray can hit it, how long it
 * takes to break, its face colours, and how much it glows (0 to 1). The mesher shades the top,
 * sides and underside differently, which is what makes a cube read as a cube without textures.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, target: false, hardness: 0, colors: ['#000000', '#000000', '#000000'], glow: 0 },
  { name: 'Turf', solid: true, target: true, hardness: 0.34, colors: ['#7cc957', '#6cae4a', '#8a5a36'], glow: 0 },
  { name: 'Loam', solid: true, target: true, hardness: 0.3, colors: ['#8a5a36', '#83553a', '#6f462e'], glow: 0 },
  { name: 'Slate', solid: true, target: true, hardness: 0.72, colors: ['#939aa4', '#878e98', '#767c86'], glow: 0 },
  { name: 'Timber', solid: true, target: true, hardness: 0.55, colors: ['#c49a62', '#8f6236', '#c49a62'], glow: 0 },
  { name: 'Frond', solid: true, target: true, hardness: 0.18, colors: ['#4aa85f', '#3f9a55', '#357f47'], glow: 0 },
  { name: 'Bloom', solid: false, target: true, hardness: 0.16, colors: ['#f275b4', '#e46aa8', '#c95b93'], glow: 0.22 },
  { name: 'Crystal', solid: true, target: true, hardness: 1.05, colors: ['#9ff0ff', '#8fe8ff', '#7bd4ef'], glow: 1 },
  { name: 'Sand', solid: true, target: true, hardness: 0.28, colors: ['#e6d296', '#ddc88b', '#cbb67c'], glow: 0 },
  { name: 'Water', solid: false, target: false, hardness: 0, colors: ['#5ec2e6', '#4fb4da', '#47a6cf'], glow: 0 },
  { name: 'Seed Pod', solid: true, target: true, hardness: 0.5, colors: ['#a582e0', '#9873d4', '#8562bf'], glow: 0.6 },
];

/** True for the block ids a seed can grow into. */
export const GROWABLE = { [GRASS]: true, [STONE]: true, [WOOD]: true, [LEAF]: true, [BLOOM]: true, [CRYSTAL]: true, [SAND]: true };

/**
 * The six seed species, in hotbar order (keys 1 to 6). `seconds` is how long a planted seed takes
 * to become a full block; `rarity` only colours the HUD.
 */
export const SEEDS = [
  { id: 'bloom', name: 'Bloomseed', block: BLOOM, color: '#f275b4', deep: '#b8497f', seconds: 5.0, score: 14, note: 'a flower block' },
  { id: 'stone', name: 'StoneSeed', block: STONE, color: '#a7aeb8', deep: '#6d747e', seconds: 6.0, score: 12, note: 'a slate block' },
  { id: 'leaf', name: 'LeafSeed', block: LEAF, color: '#5fbe6d', deep: '#357f47', seconds: 4.0, score: 10, note: 'a frond block' },
  { id: 'wood', name: 'WoodSeed', block: WOOD, color: '#c08a4e', deep: '#7d532c', seconds: 7.0, score: 13, note: 'a timber block' },
  { id: 'sand', name: 'SandSeed', block: SAND, color: '#e6d296', deep: '#a89a6a', seconds: 4.5, score: 11, note: 'a sand block' },
  { id: 'crystal', name: 'CrystalSeed', block: CRYSTAL, color: '#9ff0ff', deep: '#3f9fc0', seconds: 9.0, score: 26, note: 'a glowing crystal' },
];

/** The player's body and walking numbers. */
export const PLAYER = {
  width: 0.6,
  height: 1.75,
  eye: 1.62,
  speed: 5.2,
  sprint: 8.0,
  jump: 8.7,
  gravity: 26,
  swimGravity: 6,
  swimUp: 4.5,
  // How far a blocked walk lifts the body to step onto a ledge: just over a block, so a one-block
  // rise is walked up smoothly and a two-block wall still stops the player.
  stepUp: 1.02,
};

/** How the world is generated: the main isle's radius and the three islets' places. */
export const ISLE = { radius: 17.5, top: 27, pondRadius: 4.6, pondAt: { x: -7, z: 5 } };
export const ISLETS = [
  { angle: 0.55, dist: 28.5, radius: 4.2, top: 25 },
  { angle: 2.5, dist: 31, radius: 3.6, top: 26 },
  { angle: 4.35, dist: 29.5, radius: 4.8, top: 24 },
];

/** The first inventory; crystal is missing on purpose: it is the isle's rarest seed. */
export const START_SEEDS = { bloom: 10, stone: 14, leaf: 5, wood: 0, sand: 0, crystal: 0 };

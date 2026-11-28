// The scenes behind ?shot=start|play|bloom|end. Each one is the real game: the same world
// generator, the same block meshes and the same HUD, arranged so a single frame reads clearly.
// They only write state (blocks, sprouts, score, camera); nothing is drawn twice or faked.
import { BLOOM, CRYSTAL, GRASS, MODE_PLAY, MODE_TITLE, MODE_WON, STONE } from './config.js';
import { getBlock, surfaceY } from './world.js';
import { eyePosition } from './player.js';

const CX = 44;
const CZ = 44;
let angleSeed = 0;

function standAt(game, x, z, yaw, pitch = -0.1) {
  const top = surfaceY(game.world, Math.floor(x), Math.floor(z));
  const y = top < 0 ? 30 : top + 1.02;
  Object.assign(game.player, { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch, onGround: true });
}

function faceToward(fromX, fromZ, toX, toZ) {
  return Math.atan2(toX - fromX, toZ - fromZ);
}

function scatterBlooms(game, x, z, radius) {
  const world = game.world;
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      if (Math.hypot(dx, dz) > radius) continue;
      if ((dx * 7 + dz * 13 + angleSeed) % 3 !== 0) continue;
      const bx = Math.floor(x) + dx;
      const bz = Math.floor(z) + dz;
      const top = surfaceY(world, bx, bz);
      if (top < 0 || getBlock(world, bx, top, bz) !== GRASS) continue;
      if (getBlock(world, bx, top + 1, bz) !== 0) continue;
      game.debug.cell(bx, top + 1, bz, BLOOM);
    }
  }
}

/** Set a run up as if the player had been tending the isle for a while. */
function dress(game) {
  Object.assign(game.run, {
    score: 1240,
    time: 96,
    lives: 3,
    selected: 1,
    comboTimer: 0,
    combo: 0,
    message: '',
    messageTimer: 0,
    winDelay: -1,
    // A staged scene is a fresh moment, so no half-mined block may leave its bar on screen.
    breakKey: null,
    breakProgress: 0,
  });
  game.run.discovered = new Set(['bloom', 'stone', 'leaf', 'wood', 'sand']);
  game.run.bloomed = new Set(['bloom', 'stone', 'leaf', 'wood']);
  Object.assign(game.run.inventory, { bloom: 7, stone: 5, leaf: 3, wood: 2, sand: 4, crystal: 0 });
  game.run.grown = 31;
}

function buildBridge(game) {
  const world = game.world;
  const islet = world.islets[0];
  const dx = islet.x - CX;
  const dz = islet.z - CZ;
  const length = Math.hypot(dx, dz) || 1;
  const dirX = dx / length;
  const dirZ = dz / length;
  // Find the isle's real rim along this line: the last column with ground under it. Sampling at a
  // fixed radius can land a cell short of the rim or past it, which leaves the bridge floating.
  let rim = 0;
  for (let i = 1; i < 40; i += 1) {
    const x = Math.round(CX + dirX * i);
    const z = Math.round(CZ + dirZ * i);
    if (surfaceY(world, x, z) < 0) break;
    rim = i;
  }
  const edgeX = CX + dirX * rim;
  const edgeZ = CZ + dirZ * rim;
  const level = surfaceY(world, Math.floor(edgeX), Math.floor(edgeZ));

  // Carve the approach clear: a crystal outcrop or a tree at the isle's edge can sit right where the
  // bridge leaves, and the shot has to show the walkway, not the inside of a crystal.
  for (let i = -2; i <= 11; i += 1) {
    game.debug.removeAbove(
      Math.round(edgeX + dirX * i),
      level + 1,
      Math.round(edgeZ + dirZ * i),
      1,
    );
  }

  // One course, so the walkway reads as a path to the islet instead of a wall in front of it.
  for (let i = 1; i <= 7; i += 1) {
    const x = Math.round(edgeX + dirX * i);
    const z = Math.round(edgeZ + dirZ * i);
    game.debug.cell(x, level, z, STONE);
  }
  const tipX = Math.round(edgeX + dirX * 7);
  const tipZ = Math.round(edgeZ + dirZ * 7);
  const support = { x: tipX, y: level, z: tipZ };
  game.debug.addGrowth(Math.round(edgeX + dirX * 8), level, Math.round(edgeZ + dirZ * 8), 'stone', 3.4, support);
  game.debug.addGrowth(Math.round(edgeX + dirX * 9), level, Math.round(edgeZ + dirZ * 9), 'stone', 1.1, support);

  // A little quarrying behind the player, and flowers in front of it.
  const px = edgeX - dirX * 4;
  const pz = edgeZ - dirZ * 4;
  const top = surfaceY(world, Math.floor(px), Math.floor(pz));
  for (let i = 0; i < 3; i += 1) {
    const x = Math.floor(px + dirX * (i * 1.5)) + 2;
    const z = Math.floor(pz + dirZ * (i * 1.5)) + 1;
    const height = surfaceY(world, x, z);
    if (height > 0) game.debug.cell(x, height, z, 0);
  }
  scatterBlooms(game, px + 3, pz + 3, 4);

  // Stand just inside the rim, looking out along the walkway to the islet it is growing toward. The
  // approach is cleared, so nothing sits between the camera and the bridge.
  const standX = edgeX - dirX * 3;
  const standZ = edgeZ - dirZ * 3;
  standAt(game, standX, standZ, faceToward(standX, standZ, islet.x, islet.z), -0.2);
  game.aim = { block: { x: Math.round(edgeX + dirX * 4), y: level, z: Math.round(edgeZ + dirZ * 4), nx: 0, ny: 1, nz: 0 }, sprout: null };
  game.run.message = 'Stone bridge growing — plant on a side face to reach the islet';
  game.run.messageTimer = 999;
  return { islet, level };
}

export function stageShot(name, game) {
  angleSeed = game.seed & 7;
  game.cameraOverride = null;

  if (name === 'start' || name === 'title') {
    game.mode = MODE_TITLE;
    const angle = 2.25;
    const eye = [CX + Math.cos(angle) * 30, 27.2, CZ + Math.sin(angle) * 30];
    // Aim left of the island so it sits to the right of the title card.
    const rightX = Math.sin(angle);
    const rightZ = -Math.cos(angle);
    game.cameraOverride = { eye, target: [CX - rightX * 7, 24.6, CZ - rightZ * 7] };
    return;
  }

  game.mode = MODE_PLAY;

  if (name === 'bloom') {
    dress(game);
    Object.assign(game.run, { score: 1980, time: 168, selected: 5 });
    game.run.discovered = new Set(['bloom', 'stone', 'leaf', 'crystal', 'sand']);
    game.run.bloomed = new Set(['bloom', 'stone', 'leaf', 'sand']);
    Object.assign(game.run.inventory, { bloom: 3, stone: 6, leaf: 1, wood: 0, sand: 2, crystal: 2 });

    const spotX = 33;
    const spotZ = 37;
    const px = spotX - 3.5;
    const pz = spotZ - 3;
    standAt(game, px, pz, faceToward(px, pz, spotX, spotZ), -0.24);
    const top = surfaceY(game.world, spotX, spotZ);
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) > 3) continue;
        if (getBlock(game.world, spotX + dx, top - 1, spotZ + dz) !== 0) {
          game.debug.cell(spotX + dx, top - 1, spotZ + dz, CRYSTAL);
        }
      }
    }
    game.debug.cell(spotX, top, spotZ, CRYSTAL);
    game.debug.cell(spotX, top + 1, spotZ, CRYSTAL);
    scatterBlooms(game, px + 2, pz + 2, 6);
    // Sprouts at three ages, in front of the camera, and a crystal mid-growth.
    const feet = Math.floor(game.player.y);
    game.debug.addGrowth(Math.floor(px + 1.4), feet, Math.floor(pz + 2.2), 'bloom', 2.2, { x: Math.floor(px + 1), y: feet - 1, z: Math.floor(pz + 2) });
    game.debug.addGrowth(Math.floor(px + 2.2), feet, Math.floor(pz + 2.6), 'crystal', 5.6, { x: Math.floor(px + 2), y: feet - 1, z: Math.floor(pz + 2) });
    game.debug.addGrowth(Math.floor(px + 3.1), feet, Math.floor(pz + 1.8), 'bloom', 4.1, { x: Math.floor(px + 3), y: feet - 1, z: Math.floor(pz + 2) });
    game.aim = { block: { x: spotX, y: top + 1, z: spotZ, nx: 0, ny: 1, nz: 0 }, sprout: null };
    game.run.message = 'CrystalSeed — one species left in the Bloom Index';
    game.run.messageTimer = 999;
    return;
  }

  if (name === 'end' || name === 'won') {
    dress(game);
    Object.assign(game.run, { score: 2640, time: 214, lives: 2, selected: 5, winDelay: -1 });
    game.run.discovered = new Set(['bloom', 'stone', 'leaf', 'wood', 'sand', 'crystal']);
    game.run.bloomed = new Set(['bloom', 'stone', 'leaf', 'wood', 'sand', 'crystal']);
    game.run.grown = 58;
    game.mode = MODE_WON;
    const a = 3.55;
    game.cameraOverride = {
      eye: [CX + Math.cos(a) * 30, 30.5, CZ + Math.sin(a) * 30],
      target: [CX + 2, 23.4, CZ],
    };
    return;
  }

  // Default: gameplay on the bridge.
  dress(game);
  buildBridge(game);
  game.player.yaw += 0.02;
}

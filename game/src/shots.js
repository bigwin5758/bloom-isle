// The four screenshot scenes behind ?shot=start|play|bloom|win&seed=N.
// Each one starts a fresh island from the seed and then plays the real rules forward: seeds are
// planted through plantSeed, sprouts are grown by the ordinary update loop, and a bridge is the
// blocks a grown sprout would have left behind. Same seed, same frame, every time.
import { GROUND, SEEDS, STONE, BLOOM, AIR, WORLD } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

/** Point the walker at a world position. */
export function lookAt(player, x, y, z) {
  const dx = x - player.x;
  const dy = y - (player.y + 1.62);
  const dz = z - player.z;
  const flat = Math.hypot(dx, dz);
  player.yaw = Math.atan2(dx, -dz);
  player.pitch = Math.atan2(dy, flat);
}

/** Run the real simulation for `seconds` with no input, so planted sprouts actually grow. */
function settle(game, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    game.update(1 / 60, { move: { forward: 0, strafe: 0 }, jump: false, sprint: false });
  }
}

/** Stand the walker on the surface at (x, z). */
function standAt(game, x, z) {
  const y = game.world.surfaceAt(Math.floor(x), Math.floor(z));
  game.player.x = x + 0.5;
  game.player.z = z + 0.5;
  game.player.y = y > 0 ? y : GROUND + 1;
  game.player.vy = 0;
  game.player.vx = 0;
  game.player.vz = 0;
}

/** March from the island's middle toward (dx, dz) until the ground runs out. */
function rimDistance(game, dx, dz) {
  const unit = Math.hypot(dx, dz) || 1;
  const ux = dx / unit;
  const uz = dz / unit;
  let last = 4;
  for (let r = 4; r < 34; r += 0.5) {
    const x = Math.round(WORLD.w / 2 + ux * r);
    const z = Math.round(WORLD.d / 2 + uz * r);
    if (game.world.surfaceAt(x, z) < 0) return last;
    last = r;
  }
  return last;
}

/** A real grown bridge: slate cells with the seed that made them recorded as grown. */
function growBridge(game, fromX, fromZ, ux, uz, y, length) {
  for (let i = 0; i < length; i += 1) {
    const bx = Math.round(fromX + ux * i);
    const bz = Math.round(fromZ + uz * i);
    if (game.world.get(bx, y, bz) !== AIR) continue;
    game.world.set(bx, y, bz, STONE);
    game.world.grownCells.add(game.world.index(bx, y, bz));
    game.grown += 1;
  }
}

function plantRow(game, cells, seedIndex) {
  for (const [x, y, z] of cells) {
    if (game.counts[seedIndex] <= 0) game.counts[seedIndex] += 1;
    game.plantAt(x, y, z, seedIndex);
  }
}

/**
 * Stage a screenshot scene. Returns which screen (if any) should be shown over the render.
 */
export function stageShot(name, game) {
  game.reset(13);
  if (name === 'start' || name === 'title') {
    game.mode = MODE_TITLE;
    // A wide three-quarter view, shifted right of the title card, that reads as a floating isle.
    const angle = 2.15;
    game.player.x = WORLD.w / 2 + Math.cos(angle) * 62;
    game.player.z = WORLD.d / 2 + Math.sin(angle) * 62;
    game.player.y = GROUND + 20;
    lookAt(game.player, WORLD.w / 2 + 1, GROUND - 3, WORLD.d / 2 + 1);
    game.player.yaw -= 0.3;
    game.player.pitch = -0.22;
    return { screen: 'title' };
  }

  game.start();
  game.mode = MODE_PLAY;
  const { world } = game;

  if (name === 'bloom') {
    const islet = world.islets[2];
    const cx = WORLD.w / 2;
    const cz = WORLD.d / 2;
    const dx = islet.x - cx;
    const dz = islet.z - cz;
    const rim = rimDistance(game, dx, dz);
    const ux = dx / Math.hypot(dx, dz);
    const uz = dz / Math.hypot(dx, dz);
    const bridgeX = Math.round(cx + ux * (rim - 2));
    const bridgeZ = Math.round(cz + uz * (rim - 2));
    const y = world.surfaceAt(bridgeX, bridgeZ);
    const perpX = -uz;
    const perpZ = ux;
    // A grown slate pillar on the rim, six blocks to one side of the bridge: the shot then looks
    // across the span, so the bridge, the drop beneath it and the islet all read at once.
    const perchX = Math.round(cx + ux * (rim - 5) + perpX * 8);
    const perchZ = Math.round(cz + uz * (rim - 5) + perpZ * 8);
    const perchY = world.surfaceAt(perchX, perchZ);
    for (let k = 0; k < 4; k += 1) {
      world.set(perchX, perchY + k, perchZ, STONE);
      world.grownCells.add(world.index(perchX, perchY + k, perchZ));
    }
    game.player.x = perchX + 0.5;
    game.player.z = perchZ + 0.5;
    game.player.y = perchY + 4;
    // Grown out to two blocks short of the islet: the span stops where the next sprout would go.
    const reach = Math.hypot(islet.x - cx, islet.z - cz);
    const length = Math.max(4, Math.round(reach - 3.2 - (rim - 1)));
    growBridge(game, bridgeX, bridgeZ, ux, uz, y, length);
    for (let i = 1; i < length; i += 1) {
      const bx = Math.round(bridgeX + ux * i + perpX);
      const bz = Math.round(bridgeZ + uz * i + perpZ);
      if (world.get(bx, y, bz) === AIR) {
        world.set(bx, y, bz, STONE);
        world.grownCells.add(world.index(bx, y, bz));
        game.grown += 1;
      }
    }
    // Two slate sprouts still swelling past the end of the bridge: the twist in mid-growth.
    game.counts[2] = 4;
    const tipX = Math.round(bridgeX + ux * length);
    const tipZ = Math.round(bridgeZ + uz * length);
    plantRow(game, [[tipX, y, tipZ], [Math.round(tipX + perpX), y, Math.round(tipZ + perpZ)]], 2);
    game.target = { x: tipX, y, z: tipZ };
    // A ring of bloom on the rim behind the walker, already full blocks.
    for (let i = -2; i <= 2; i += 1) {
      const bx = Math.round(bridgeX - ux * 3 + uz * i * 2);
      const bz = Math.round(bridgeZ - uz * 3 - ux * i * 2);
      const by = world.surfaceAt(bx, bz);
      if (by > 0 && world.get(bx, by, bz) === AIR) world.set(bx, by, bz, BLOOM);
    }
    game.known = new Set([0, 1, 2, 3, 5]);
    game.counts = [4, 7, 3, 2, 1, 2];
    game.selected = 2;
    game.score = 545;
    game.lives = 2;
    game.grown = 11;
    game.pods = 3;
    settle(game, 3.4);
    lookAt(game.player, (bridgeX + ux * length + islet.x) / 2, y - 0.5, (bridgeZ + uz * length + islet.z) / 2);
    game.player.pitch -= 0.16;
    game.message = { text: 'Your Stoneseed is swelling at the bridge tip…', life: 4 };
    return { screen: null };
  }

  if (name === 'win') {
    const cx = WORLD.w / 2;
    const cz = WORLD.d / 2;
    standAt(game, cx - 3, cz + 6);
    for (let i = 0; i < 6; i += 1) {
      const x = Math.round(cx - 6 + i * 2);
      const z = Math.round(cz + 2);
      const y = world.surfaceAt(x, z);
      if (y > 0 && world.get(x, y, z) === AIR) world.set(x, y, z, SEEDS[i].block);
    }
    game.known = new Set([0, 1, 2, 3, 4, 5]);
    game.counts = [5, 8, 4, 3, 2, 3];
    game.score = 1180;
    game.lives = 2;
    game.grown = 24;
    game.pods = 6;
    game.time = 486;
    game.mode = MODE_WON;
    settle(game, 1.2);
    lookAt(game.player, cx + 4, GROUND + 2, cz - 8);
    return { screen: 'won' };
  }

  // 'play': a walk on the meadow at the pond, with sprouts of different ages and a couple of
  // grown blooms already standing.
  const pond = world.pond;
  const px = pond.x - 5;
  const pz = pond.z + 9;
  standAt(game, px, pz);
  const y = world.surfaceAt(px, pz);
  game.counts[0] = 3;
  game.counts[1] = 6;
  const onGround = (spots) => spots.map(([x, z]) => [x, world.surfaceAt(x, z), z]).filter(([, gy]) => gy > 0);
  plantRow(game, onGround([[px + 2, pz - 2], [px + 3, pz - 3], [px + 3, pz - 1]]), 0);
  plantRow(game, onGround([[px + 1, pz - 4], [px + 5, pz - 2]]), 1);
  for (const [bx, bz] of [[px + 4, pz - 4], [px - 2, pz - 2], [px + 1, pz + 2]]) {
    const by = world.surfaceAt(bx, bz);
    if (by > 0 && world.get(bx, by, bz) === AIR) {
      world.set(bx, by, bz, BLOOM);
      world.grownCells.add(world.index(bx, by, bz));
    }
  }
  game.known = new Set([0, 1, 2]);
  game.counts = [2, 5, 1, 0, 0, 0];
  game.selected = 0;
  game.score = 180;
  game.lives = 3;
  game.grown = 4;
  game.pods = 1;
  settle(game, 2.6);
  lookAt(game.player, pond.x - 1, y - 5, pond.z - 7);
  game.player.pitch -= 0.17;
  game.message = { text: 'Your Bloomseed grew into bloom block', life: 4 };
  return { screen: null };
}

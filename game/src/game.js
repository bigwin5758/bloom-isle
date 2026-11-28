// Bloom Isle's rules: a seed is planted on a face, a sprout rises from the cell and swells,
// and it becomes a real block when its time is up. Nothing is placed directly; every block you
// build is something you waited for. Break a grown block and its seed comes back.
import {
  AIR, BLOCKS, CULTIVATED, BLOCK_SEED, LIVES, POD, POD_LOOT, SCORE, SEEDS, SPROUT_SCALE,
  START_SEEDS, VOID_Y,
} from './config.js';
import { aim } from './aim.js';
import { bodyHits, createPlayer, eyeOf, spawnPlayer, stepPlayer } from './player.js';
import { World } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_FELL = 'fell';
export const MODE_OVER = 'over';
export const MODE_WON = 'won';

export function createGame() {
  const world = new World();
  const player = createPlayer();
  const game = {
    world,
    player,
    mode: MODE_TITLE,
    seed: 1,
    time: 0,
    lives: LIVES,
    score: 0,
    grown: 0,
    pods: 0,
    counts: SEEDS.map(() => 0),
    known: new Set(),
    sprouts: [],
    selected: 0,
    slot: 0,
    target: null,
    message: null,
    fellTimer: 0,
    wonTimer: 0,
    seedValue: 1,
  };
  game.reset = (seed = game.seedValue) => reset(game, seed);
  game.start = () => {
    reset(game, game.seedValue);
    game.mode = MODE_PLAY;
    say(game, 'Plant a seed with right-click. Wait for it to bloom.', 4.5);
  };
  game.update = (dt, controls) => update(game, dt, controls);
  game.breakAt = (x, y, z) => breakBlock(game, x, y, z);
  game.plantAt = (x, y, z, seed) => plantSeed(game, x, y, z, seed);
  game.aimAt = () => aim(world, eyeOf(player), player.yaw, player.pitch);
  return game;
}

/** A fresh island, a fresh walker, three lives and the two seeds every islander starts with. */
export function reset(game, seed) {
  game.seedValue = seed >>> 0;
  game.world.generate(game.seedValue);
  spawnPlayer(game.player, game.world.spawn);
  game.mode = MODE_TITLE;
  game.time = 0;
  game.lives = LIVES;
  game.score = 0;
  game.grown = 0;
  game.pods = 0;
  game.counts = SEEDS.map(() => 0);
  for (const [index, count] of Object.entries(START_SEEDS)) game.counts[Number(index)] = count;
  game.known = new Set(Object.keys(START_SEEDS).map(Number));
  game.sprouts = [];
  game.selected = 0;
  game.slot = 0;
  game.target = null;
  game.message = null;
  game.fellTimer = 0;
  game.wonTimer = 0;
  game.indexFull = false;
}

function say(game, text, seconds = 3) {
  game.message = { text, life: seconds };
}

/** Advance time, growth, the walker, and the fate of the run. */
export function update(game, dt, controls) {
  if (game.message) {
    game.message.life -= dt;
    if (game.message.life <= 0) game.message = null;
  }
  if (game.mode === MODE_FELL) {
    game.fellTimer -= dt;
    if (game.fellTimer <= 0) {
      if (game.lives <= 0) {
        game.mode = MODE_OVER;
      } else {
        spawnPlayer(game.player, game.world.spawn);
        game.mode = MODE_PLAY;
        say(game, `${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left. The isle waits.`, 3);
      }
    }
    return;
  }
  if (game.mode !== MODE_PLAY) return;

  game.time += dt;
  growSprouts(game, dt);
  if (game.mode !== MODE_PLAY) return;
  stepPlayer(game.world, game.player, dt, controls.move, controls.jump, controls.sprint);
  game.target = game.aimAt();

  if (game.player.y < VOID_Y) fall(game);
}

/** Every sprout that has stood long enough becomes a solid block. */
function growSprouts(game, dt) {
  const { world, player } = game;
  for (let i = game.sprouts.length - 1; i >= 0; i -= 1) {
    const sprout = game.sprouts[i];
    const seed = SEEDS[sprout.seed];
    sprout.t += dt;
    const progress = Math.min(1, sprout.t / seed.grow);
    sprout.size = SPROUT_SCALE[0] + (SPROUT_SCALE[2] - SPROUT_SCALE[0]) * progress;
    sprout.stage = progress < 0.4 ? 0 : progress < 0.8 ? 1 : 2;
    sprout.scale = 0.3 + 0.66 * progress;
    if (progress < 1) continue;
    if (spawnWouldCrush(player, sprout.x, sprout.y, sprout.z)) continue;
    game.sprouts.splice(i, 1);
    world.set(sprout.x, sprout.y, sprout.z, seed.block);
    world.grownCells.add(world.index(sprout.x, sprout.y, sprout.z));
    game.grown += 1;
    game.score += SCORE.grow;
    say(game, `Your ${seed.name} grew into ${BLOCKS[seed.block].name.toLowerCase()} block`, 2.4);
    if (game.known.size >= SEEDS.length) win(game);
  }
}

function spawnWouldCrush(player, x, y, z) {
  const half = 0.31;
  return (
    x + 1 > player.x - half && x < player.x + half
    && z + 1 > player.z - half && z < player.z + half
    && y + 1 > player.y && y < player.y + 1.78
  );
}

/** Right-click: a seed goes into the empty cell on the face under the crosshair. */
export function plantSeed(game, x, y, z, seedIndex) {
  if (game.mode !== MODE_PLAY) return { ok: false, reason: 'not playing' };
  const seed = SEEDS[seedIndex];
  if (!seed) return { ok: false, reason: 'no seed' };
  if (game.counts[seedIndex] <= 0) {
    say(game, `No ${seed.name} left — harvest a grown block or open a pod`, 2.5);
    return { ok: false, reason: 'empty' };
  }
  if (game.world.get(x, y, z) !== AIR) return { ok: false, reason: 'occupied' };
  if (game.sprouts.some((s) => s.x === x && s.y === y && s.z === z)) return { ok: false, reason: 'sprout' };
  const supported = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    .some(([dx, dy, dz]) => game.world.get(x + dx, y + dy, z + dz) !== AIR);
  if (!supported) {
    say(game, 'A seed needs a block to cling to', 2);
    return { ok: false, reason: 'floating' };
  }
  if (bodyHits(game.world, x + 0.5, y, z + 0.5) || spawnWouldCrush(game.player, x, y, z)) {
    say(game, 'You are standing there', 1.6);
    return { ok: false, reason: 'player' };
  }
  game.counts[seedIndex] -= 1;
  game.sprouts.push({ x, y, z, seed: seedIndex, t: 0, size: SPROUT_SCALE[0], stage: 0, scale: 0.3, lift: 0 });
  return { ok: true };
}

/** Left-click: break the aimed block, open a pod, or knock a sprout back into its seed. */
export function breakBlock(game, x, y, z) {
  if (game.mode !== MODE_PLAY) return { ok: false };
  const { world } = game;
  const kind = world.get(x, y, z);
  if (kind === AIR) return { ok: false };

  const sproutAt = game.sprouts.findIndex((s) => s.x === x && s.y === y && s.z === z);
  if (sproutAt >= 0) {
    const sprout = game.sprouts[sproutAt];
    game.sprouts.splice(sproutAt, 1);
    game.counts[sprout.seed] += 1;
    say(game, `${SEEDS[sprout.seed].name} lifted back out of the soil`, 2);
    return { ok: true, kind: 'sprout' };
  }

  if (kind === POD) {
    const pod = world.pods.find((p) => p.x === x && p.y === y && p.z === z);
    world.set(x, y, z, AIR);
    game.pods += 1;
    let gained = '';
    if (pod) {
      const loot = pod.loot ?? POD_LOOT[0];
      game.counts[loot.seed] += loot.count;
      gained = `${loot.count} ${SEEDS[loot.seed].name}`;
      if (!game.known.has(loot.seed)) {
        game.known.add(loot.seed);
        game.score += SCORE.discover;
        say(game, `New seed found: ${SEEDS[loot.seed].name}! Bloom Index ${game.known.size} of 6`, 4);
      } else {
        say(game, `Pod opened: ${gained}`, 3);
      }
    }
    game.score += SCORE.pod;
    if (game.known.size >= SEEDS.length) win(game);
    return { ok: true, kind: 'pod', gained };
  }

  const cell = world.index(x, y, z);
  const wasGrown = world.grownCells.delete(cell);
  world.set(x, y, z, AIR);

  if (wasGrown) {
    const seedIndex = BLOCK_SEED[kind];
    if (seedIndex !== undefined && seedIndex >= 0) {
      const yieldCount = Math.random() < 0.5 ? 2 : 1;
      game.counts[seedIndex] += yieldCount;
      game.score += SCORE.harvestRare;
      say(game, `Harvested ${yieldCount} ${SEEDS[seedIndex].name} — plant it again`, 2.6);
      return { ok: true, kind: 'harvest', seedIndex, yieldCount };
    }
  }
  if (CULTIVATED[kind] && kind !== POD) {
    say(game, 'Only blocks you grew give their seed back', 2.2);
  }
  return { ok: true, kind: 'break' };
}

function fall(game) {
  game.lives -= 1;
  game.player.vy = 0;
  if (game.lives <= 0) {
    game.mode = MODE_FELL;
    game.fellTimer = 0.9;
    say(game, 'The clouds take you. No lives left.', 3);
    return;
  }
  game.mode = MODE_FELL;
  game.fellTimer = 0.9;
  say(game, `You fell off the isle! ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left`, 3);
}

function win(game) {
  if (game.mode !== MODE_PLAY) return;
  game.mode = MODE_WON;
  game.indexFull = true;
  game.score += game.lives * 150;
  game.wonTimer = 0.1;
  say(game, 'The Bloom Index is complete. The isle is in bloom.', 5);
}

/** The sprouts as the renderer wants them, with their current swell. */
export function sproutGeometry(game) {
  return game.sprouts.map((s) => ({
    x: s.x,
    y: s.y,
    z: s.z,
    seed: s.seed,
    size: s.scale,
    stage: s.stage,
    lift: s.stage === 2 ? Math.sin(game.time * 4 + s.x) * 0.02 : 0,
  }));
}

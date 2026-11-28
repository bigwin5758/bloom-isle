// Bloom Isle's rules. One island, six seed species, and one bent rule: you cannot place a block,
// only plant a seed against a block's face and wait for it to grow into that block. Seeds planted
// on a side face grow straight out, which is how bridges to the islets are made. Five of the six
// species are easy; crystal only comes from the seed pods, so it lives across the gap.
import {
  AIR, BLOCKS, BLOOM, CRYSTAL, DIRT, GRASS, LIVES, LEAF, MODE_OVER, MODE_PLAY, MODE_TITLE, MODE_WON, PLAYER,
  POD, REACH, SAND, SEEDS, SPECIES_COUNT, START_SEEDS, STONE, VOID_Y, WATER, WOOD, WORLD,
} from './config.js';
import { boxBlocked, createPlayer, eyePosition, pickBlock, pickGrowth, stepPlayer } from './player.js';
import { createRandom, weightedPick } from './random.js';
import { createWorld, getBlock, inBounds, isTargetable, setBlock } from './world.js';

const BEST_KEY = 'bloom-isle-best';
const SEED_BY_ID = Object.fromEntries(SEEDS.map((seed) => [seed.id, seed]));
const SEED_BY_BLOCK = Object.fromEntries(SEEDS.map((seed) => [seed.block, seed]));
const BLOCK_RGB = BLOCKS.map((block) => hexToRgb(block.colors[0]));

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function freshRun() {
  const inventory = { ...START_SEEDS };
  return {
    score: 0,
    lives: LIVES,
    discovered: new Set(Object.keys(inventory).filter((id) => inventory[id] > 0)),
    bloomed: new Set(),
    inventory,
    selected: 0,
    time: 0,
    combo: 0,
    comboTimer: 0,
    breakKey: null,
    breakProgress: 0,
    message: '',
    messageTimer: 0,
    messageTone: 'info',
    winDelay: -1,
    falls: 0,
    grown: 0,
  };
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    if (score > readBest()) window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage can be disabled; the best simply lasts this visit.
  }
}

/** Create the whole game: the island, the walker, and every rule that ties them together. */
export function createGame(seed, audio, effects = {}) {
  const game = {
    seed,
    audio,
    world: null,
    player: null,
    growth: [],
    mode: MODE_TITLE,
    run: freshRun(),
    time: 0,
    aim: null,
    flash: 0,
    comboPop: 0,
    best: readBest(),
    accent: 0,
  };

  function reset(worldSeed = game.seed) {
    game.seed = worldSeed;
    game.world = createWorld(worldSeed);
    game.player = createPlayer(game.world.spawn, game.world.spawnYaw ?? 0);
    game.growth = [];
    game.run = freshRun();
    game.mode = MODE_TITLE;
    game.aim = null;
    game.flash = 0;
    game.time = 0;
  }

  function start() {
    game.mode = MODE_PLAY;
    game.run = freshRun();
    game.player = createPlayer(game.world.spawn, game.world.spawnYaw ?? 0);
    game.growth = [];
    game.aim = null;
    game.run.message = 'Plant a seed on the turf — right-click';
    game.run.messageTimer = 5;
    game.audio?.start();
  }

  function restart() {
    reset(Date.now() & 0x7fffffff);
    start();
  }

  function selectSeed(index) {
    const wrapped = ((index % SEEDS.length) + SEEDS.length) % SEEDS.length;
    if (wrapped === game.run.selected) return;
    game.run.selected = wrapped;
    game.audio?.select();
  }

  function toast(text, tone = 'info', seconds = 4) {
    game.run.message = text;
    game.run.messageTone = tone;
    game.run.messageTimer = seconds;
  }

  function addScore(points, withCombo = true) {
    const run = game.run;
    let multiplier = 1;
    if (withCombo) {
      run.combo = run.comboTimer > 0 ? Math.min(9, run.combo + 1) : 1;
      run.comboTimer = 4.2;
      multiplier = 1 + Math.min(6, run.combo - 1) * 0.2;
      if (multiplier > 1.01) game.comboPop = 1;
    }
    run.score += Math.round(points * multiplier);
  }

  function giveSeed(id, amount = 1) {
    const run = game.run;
    if (!(id in run.inventory)) return;
    run.inventory[id] += amount;
    if (!run.discovered.has(id)) {
      run.discovered.add(id);
      const seed = SEED_BY_ID[id];
      toast(`${seed.name} found — Bloom Index ${run.discovered.size} / ${SPECIES_COUNT}`, 'good', 5);
      addScore(45, false);
      game.audio?.discover();
      checkWin();
    }
  }

  function markBloomed(id) {
    if (game.run.bloomed.has(id)) return;
    game.run.bloomed.add(id);
  }

  function checkWin() {
    const run = game.run;
    if (run.discovered.size >= SPECIES_COUNT && run.winDelay < 0 && game.mode === MODE_PLAY) {
      run.winDelay = 1.8;
      game.audio?.win();
      toast('Every seed species found. The isle is in full bloom!', 'good', 6);
    }
  }

  function loseLife() {
    const run = game.run;
    run.lives -= 1;
    run.falls += 1;
    game.flash = 1;
    game.audio?.fall();
    if (run.lives <= 0) {
      game.mode = MODE_OVER;
      saveBest(run.score);
      game.best = Math.max(game.best, run.score);
      return;
    }
    const spawn = game.world.spawn;
    game.player = createPlayer(spawn, game.world.spawnYaw ?? 0);
    game.player.pitch = -0.05;
    toast(run.lives === 1 ? 'Caught by the clouds — one life left.' : `Caught by the clouds — ${run.lives} lives left.`, 'bad', 4.5);
  }

  function canPlantAt(cell) {
    if (!inBounds(game.world, cell.x, cell.y, cell.z)) return 'The void has no room to plant.';
    if (getBlock(game.world, cell.x, cell.y, cell.z) !== AIR) return 'Something already grows there.';
    if (cell.y >= WORLD.sy - 1) return 'Too high for roots.';
    const p = game.player;
    const half = PLAYER.width / 2;
    if (
      cell.x + 1 > p.x - half && cell.x < p.x + half
      && cell.z + 1 > p.z - half && cell.z < p.z + half
      && cell.y + 1 > p.y && cell.y < p.y + PLAYER.height
    ) return 'You are standing there.';
    return null;
  }

  function plantSeed(hit, seedIndex = game.run.selected) {
    const run = game.run;
    const seed = SEEDS[seedIndex];
    const cell = { x: hit.x + hit.nx, y: hit.y + hit.ny, z: hit.z + hit.nz };
    const problem = canPlantAt(cell);
    if (problem) {
      toast(problem, 'warn', 2.5);
      return false;
    }
    if (run.inventory[seed.id] <= 0) {
      toast(`No ${seed.name}s left — break a grown block or a seed pod.`, 'warn', 3);
      return false;
    }
    run.inventory[seed.id] -= 1;
    game.growth.push({
      x: cell.x,
      y: cell.y,
      z: cell.z,
      seedId: seed.id,
      block: seed.block,
      color: hexToRgb(seed.color),
      glow: seed.id === 'crystal' ? 1 : 0.35,
      t: 0,
      duration: seed.seconds,
      support: { x: hit.x, y: hit.y, z: hit.z },
    });
    game.audio?.plant();
    game.aim = null;
    if (run.inventory[seed.id] === 0) toast(`${seed.name}s are spent — harvest a grown one for more.`, 'warn', 3.5);
    return true;
  }

  function dropFor(id, pod) {
    if (id === POD) {
      const pool = ['bloom', 'stone', 'leaf', 'wood', 'sand'];
      const weights = [2, 2, 2, 3, 3];
      const drops = [];
      if (pod?.rare) drops.push('crystal');
      const count = 2 + (Math.random() < 0.55 ? 1 : 0);
      while (drops.length < count) drops.push(weightedPick(Math.random, pool, weights));
      return drops;
    }
    if (id === CRYSTAL) return [];
    if (id === GRASS) return Math.random() < 0.4 ? ['leaf'] : [];
    if (id === DIRT) return [];
    const seed = SEED_BY_BLOCK[id];
    return seed ? [seed.id] : [];
  }

  function breakBlock(x, y, z, pod) {
    const world = game.world;
    const id = getBlock(world, x, y, z);
    if (!id) return;
    setBlock(world, x, y, z, AIR);
    // A pod is a one-off find: drop its record with it, or a block later planted on that cell would
    // inherit its rare drop.
    const podAt = pod ? world.pods.indexOf(pod) : -1;
    if (podAt >= 0) world.pods.splice(podAt, 1);
    const rgb = BLOCK_RGB[id];
    game.audio?.breakBlock();
    game.aim = null;
    game.run.breakKey = null;
    game.run.breakProgress = 0;
    const drops = dropFor(id, pod);
    for (const seedId of drops) giveSeed(seedId, 1);
    if (id === POD) {
      game.audio?.pod();
      for (let i = 0; i < 6; i += 1) effects.spark?.(x + 0.5, y + 0.6, z + 0.5, 0.72, 0.55, 0.98);
      if (!pod?.rare) toast('A seed pod splits open — seeds scatter.', 'good', 3.5);
      addScore(8, false);
    } else if (id === CRYSTAL) {
      toast('Wild crystal sings, but its seed is still asleep in a pod.', 'info', 4);
      addScore(4, false);
    } else {
      addScore(2);
    }
    // A block that was holding a seed up takes the sprout with it.
    for (let i = game.growth.length - 1; i >= 0; i -= 1) {
      const plant = game.growth[i];
      if (plant.support.x === x && plant.support.y === y && plant.support.z === z) {
        game.growth.splice(i, 1);
        giveSeed(plant.seedId, 1);
        effects.spark?.(plant.x + 0.5, plant.y + 0.5, plant.z + 0.5, 0.8, 0.9, 0.6);
      }
    }
    for (let i = 0; i < 7; i += 1) effects.spark?.(x + 0.5, y + 0.55, z + 0.5, rgb[0], rgb[1], rgb[2]);
    effects.burst?.(x + 0.5, y + 0.5, z + 0.5, rgb, 12);
  }

  function updateGrowth(dt) {
    const world = game.world;
    for (let i = game.growth.length - 1; i >= 0; i -= 1) {
      const plant = game.growth[i];
      if (!isTargetable(world, plant.support.x, plant.support.y, plant.support.z)) {
        game.growth.splice(i, 1);
        giveSeed(plant.seedId, 1);
        toast('A sprout lost its footing and came back as a seed.', 'warn', 2.5);
        continue;
      }
      plant.t += dt;
      if (plant.t < plant.duration) {
        if (Math.random() < dt * 2.2) {
          const seed = SEED_BY_ID[plant.seedId];
          effects.spark?.(plant.x + 0.5 + (Math.random() - 0.5) * 0.5, plant.y + 0.4 + Math.random() * 0.5, plant.z + 0.5 + (Math.random() - 0.5) * 0.5, ...hexToRgb(seed.color));
        }
        continue;
      }
      game.growth.splice(i, 1);
      if (getBlock(world, plant.x, plant.y, plant.z) === AIR) {
        setBlock(world, plant.x, plant.y, plant.z, plant.block);
        const seed = SEED_BY_ID[plant.seedId];
        addScore(seed.score);
        markBloomed(plant.seedId);
        game.run.grown += 1;
        game.audio?.grow();
        effects.burst?.(plant.x + 0.5, plant.y + 0.5, plant.z + 0.5, hexToRgb(seed.color), 14);
        if (plant.seedId === 'crystal') toast('A crystal block hums into being.', 'good', 3);
      } else {
        giveSeed(plant.seedId, 1);
      }
    }
  }

  function removeGrowth(plant) {
    const index = game.growth.indexOf(plant);
    if (index < 0) return;
    game.growth.splice(index, 1);
    giveSeed(plant.seedId, 1);
    game.audio?.plant();
    effects.burst?.(plant.x + 0.5, plant.y + 0.4, plant.z + 0.5, plant.color, 8);
  }

  /** Resolve the crosshair into a block or a growing sprout, at most REACH away. */
  function findAim() {
    const [ox, oy, oz] = eyePosition(game.player);
    const cos = Math.cos(game.player.pitch);
    const direction = [
      Math.sin(game.player.yaw) * cos,
      Math.sin(game.player.pitch),
      Math.cos(game.player.yaw) * cos,
    ];
    const block = pickBlock(game.world, [ox, oy, oz], direction);
    const sprout = pickGrowth(game.growth, [ox, oy, oz], direction, block ? block.distance : REACH);
    game.aim = { block, sprout, origin: [ox, oy, oz], direction };
    return game.aim;
  }

  function handleMining(dt, pressed, held) {
    const aim = game.aim;
    if (pressed && aim?.sprout) {
      removeGrowth(aim.sprout.plant);
      return;
    }
    if (!held || !aim?.block) {
      game.run.breakKey = null;
      game.run.breakProgress = 0;
      return;
    }
    const target = aim.block;
    const id = getBlock(game.world, target.x, target.y, target.z);
    if (!id) return;
    const key = `${target.x},${target.y},${target.z}`;
    if (key !== game.run.breakKey) {
      game.run.breakKey = key;
      game.run.breakProgress = 0;
    }
    const hardness = BLOCKS[id].hardness;
    game.run.breakProgress += dt / Math.max(0.12, hardness);
    if (game.run.breakProgress < 1) return;
    const pod = game.world.pods.find((p) => p.x === target.x && p.y === target.y && p.z === target.z);
    breakBlock(target.x, target.y, target.z, pod);
  }

  function update(dt, controls) {
    game.time += dt;
    if (game.run.messageTimer > 0) game.run.messageTimer -= dt;
    if (game.run.comboTimer > 0) {
      game.run.comboTimer -= dt;
      if (game.run.comboTimer <= 0) game.run.combo = 0;
    }
    game.flash = Math.max(0, game.flash - dt * 1.6);
    game.comboPop = Math.max(0, game.comboPop - dt * 3);

    if (game.mode !== MODE_PLAY) {
      if (game.mode === MODE_TITLE) game.player.yaw += dt * 0.045;
      return;
    }

    const run = game.run;
    run.time += dt;
    const player = game.player;

    player.yaw += controls.look.x * 0.0022;
    player.pitch -= controls.look.y * 0.0022;
    player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch));

    if (controls.select >= 0) selectSeed(controls.select);
    if (controls.slotDelta) selectSeed(run.selected + controls.slotDelta);

    const forward = { x: Math.sin(player.yaw), z: Math.cos(player.yaw) };
    const right = { x: -Math.cos(player.yaw), z: Math.sin(player.yaw) };
    const input = controls.move;
    const move = {
      x: forward.x * input.z + right.x * input.x,
      z: forward.z * input.z + right.z * input.x,
    };
    const magnitude = Math.hypot(move.x, move.z);
    if (magnitude > 1) {
      move.x /= magnitude;
      move.z /= magnitude;
    }
    stepPlayer(game.world, player, dt, move, controls.jump, controls.sprint);

    if (player.y < VOID_Y) {
      loseLife();
      if (game.mode !== MODE_PLAY) return;
    }

    findAim();
    if (controls.plant) {
      if (game.aim?.block) plantSeed(game.aim.block);
      else if (game.aim?.sprout) toast('A sprout is growing here — left-click to take it back.', 'warn', 2.5);
    }
    handleMining(dt, controls.breakPressed, controls.breakHeld);
    updateGrowth(dt);

    if (run.winDelay >= 0) {
      run.winDelay -= dt;
      if (run.winDelay <= 0) {
        game.mode = MODE_WON;
        saveBest(run.score);
        game.best = Math.max(game.best, run.score);
      }
    }
  }

  /** The HUD reads the game through these numbers, so no screen has its own copy of the rules. */
  function hud() {
    const run = game.run;
    return {
      score: run.score,
      best: Math.max(game.best, run.score),
      lives: run.lives,
      discovered: run.discovered.size,
      bloomed: run.bloomed.size,
      seconds: run.time,
      combo: run.comboTimer > 0 ? 1 + Math.min(6, run.combo - 1) * 0.2 : 1,
      comboCount: run.comboTimer > 0 ? run.combo : 0,
      selected: run.selected,
      inventory: run.inventory,
      message: run.messageTimer > 0 ? run.message : '',
      tone: run.messageTone,
      progress: run.breakProgress,
      growing: game.growth.length,
      species: SEEDS.map((seed, index) => ({
        ...seed,
        count: run.inventory[seed.id],
        found: run.discovered.has(seed.id),
        bloomed: run.bloomed.has(seed.id),
        active: index === run.selected,
      })),
    };
  }

  reset(seed);

  // Read-only helpers for the screenshot scenes; they go through the same world and rules.
  game.debug = {
    cell: (x, y, z, id) => setBlock(game.world, x, y, z, id),
    give: (id, n = 1) => giveSeed(id, n),
    plant: (hit, seedIndex) => plantSeed(hit, seedIndex),
    addGrowth: (x, y, z, seedId, age, support) => {
      const seed = SEED_BY_ID[seedId];
      game.growth.push({
        x, y, z, seedId, block: seed.block, color: hexToRgb(seed.color), glow: seedId === 'crystal' ? 1 : 0.35,
        t: age, duration: seed.seconds, support,
      });
    },
    growInstantly: (x, y, z, seedId) => {
      const seed = SEED_BY_ID[seedId];
      setBlock(game.world, x, y, z, seed.block);
      markBloomed(seedId);
      game.run.bloomed.add(seedId);
    },
    discover: (id) => { game.run.discovered.add(id); },
    score: (n) => { game.run.score = n; },
    set: (values) => Object.assign(game.run, values),
    aim: (block) => { game.aim = { block, sprout: null }; },
    removeAbove: (x, y, z, radius = 3) => {
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          for (let dy = 0; dy <= 12; dy += 1) setBlock(game.world, x + dx, y + dy, z + dz, AIR);
        }
      }
    },
  };

  return {
    ...game,
    reset,
    start,
    restart,
    update,
    hud,
    findAim,
    selectSeed,
    get world() { return game.world; },
    get player() { return game.player; },
    get growth() { return game.growth; },
    get run() { return game.run; },
    get mode() { return game.mode; },
    set mode(value) { game.mode = value; },
    get seed() { return game.seed; },
    get aim() { return game.aim; },
    set aim(value) { game.aim = value; },
    get flash() { return game.flash; },
    get best() { return game.best; },
    get comboPop() { return game.comboPop; },
    set best(value) { game.best = value; },
    debug: game.debug,
  };
}

// Boot and the one loop. The title drifts around the isle; Play drops you onto it. Input is read
// every frame, the game advances in fixed 1/60 s steps, and the HUD follows the state.
// ?shot=start|play|bloom|win&seed=N stages a screenshot scene and sets window.__shotReady.
import { GROUND, SEEDS, STEP } from './config.js';
import { createGame, MODE_FELL, MODE_OVER, MODE_PLAY, MODE_TITLE, MODE_WON, sproutGeometry } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { lookAt, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 13;
const MAX_FRAME = 0.2;

const game = createGame();
const hud = createHud();
const renderer = createRenderer(canvas);
const input = createInput(canvas, SEEDS.length);
const camera = { x: 32, y: 30, z: 60, yaw: 0, pitch: -0.2, fov: 72 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let time = 0;
let screenShown = null;

/** The title backdrop: a slow orbit so the whole isle, underside and all, is on show. */
function orbitTitle(dt) {
  time += dt;
  const angle = time * 0.09 + 2.15;
  game.player.x = 32 + Math.cos(angle) * 44;
  game.player.z = 32 + Math.sin(angle) * 44;
  game.player.y = GROUND + 12;
  lookAt(game.player, 32, GROUND - 1, 32);
  // Shift the isle right of frame, clear of the title card.
  game.player.yaw -= 0.44;
  game.player.pitch = -0.16;
}

function applyScreen() {
  const mode = game.mode;
  if (mode !== MODE_OVER && mode !== MODE_WON) return;
  if (screenShown === mode) return;
  screenShown = mode;
  hud.setVisible(mode === MODE_PLAY || mode === MODE_FELL);
  if (mode === MODE_OVER) {
    document.getElementById('overScore').textContent = String(Math.round(game.score));
    document.getElementById('overIndex').textContent = `${game.known.size} / ${SEEDS.length}`;
    document.getElementById('overGrown').textContent = String(game.grown);
    hud.showScreen('over');
    document.exitPointerLock?.();
  } else if (mode === MODE_WON) {
    document.getElementById('wonScore').textContent = String(Math.round(game.score));
    document.getElementById('wonGrown').textContent = String(game.grown);
    document.getElementById('wonLives').textContent = String(game.lives);
    hud.showScreen('won');
    document.exitPointerLock?.();
  }
}

function paint(dt) {
  renderer.sync(game.world, game.seedValue);
  camera.x = game.player.x;
  camera.y = game.player.y + 1.62;
  camera.z = game.player.z;
  camera.yaw = game.player.yaw;
  camera.pitch = game.player.pitch;
  renderer.draw({
    camera,
    aspect: canvas.width / Math.max(1, canvas.height),
    sprouts: sproutGeometry(game),
    target: game.target,
    time,
  });
  hud.update(game, dt);
}

// ---------- screenshot staging ----------
function runShot(name) {
  const staged = stageShot(name, game);
  hud.build();
  hud.showScreen(staged.screen);
  hud.setVisible(staged.screen !== 'title' && staged.screen !== 'won' && staged.screen !== 'over');
  document.getElementById('title').classList.toggle('on', staged.screen === 'title');
  paint(1 / 60);
  if (staged.screen === 'won') applyScreen();
  let frames = 0;
  const tick = () => {
    frames += 1;
    if (frames < 3) {
      requestAnimationFrame(tick);
      return;
    }
    const dt = 1 / 60;
    paint(dt);
    window.__shotReady = true;
  };
  requestAnimationFrame(tick);
}

// ---------- the playable loop ----------
function startRun() {
  hud.showScreen(null);
  hud.setVisible(true);
  screenShown = null;
  game.start();
  game.target = game.aimAt();
  input.requestLock();
}

document.getElementById('play').addEventListener('click', startRun);
document.getElementById('restart').addEventListener('click', () => {
  hud.showScreen(null);
  startRun();
});
document.getElementById('again').addEventListener('click', () => {
  hud.showScreen(null);
  startRun();
});
document.getElementById('resume').addEventListener('click', () => {
  hud.showScreen(null);
  input.requestLock();
});
canvas.addEventListener('click', () => {
  if (game.mode === MODE_PLAY && !input.locked()) input.requestLock();
});

let last = performance.now();
let accumulator = 0;
let wasPlaying = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;

  if (game.mode === MODE_TITLE) {
    orbitTitle(dt);
    accumulator = 0;
    paint(dt);
    return;
  }

  const playing = game.mode === MODE_PLAY;
  if (playing && !input.locked()) {
    // The mouse is free (Esc, or a browser that refused the lock): hold the world still.
    if (wasPlaying) hud.showScreen('pause');
    paint(dt);
    wasPlaying = false;
    return;
  }
  if (playing) {
    hud.showScreen(null);
    wasPlaying = true;
    const look = input.takeLook();
    game.player.yaw += look.dx * 0.0024;
    game.player.pitch -= look.dy * 0.0024;
    const limit = Math.PI / 2 - 0.02;
    game.player.pitch = Math.max(-limit, Math.min(limit, game.player.pitch));

    const slot = input.takeSlotInput();
    if (slot !== null) {
      game.selected = slot < 0
        ? (game.selected + slot + SEEDS.length) % SEEDS.length
        : slot;
    }

    for (const click of input.takeClicks()) {
      if (click.button === 'break' && game.target) game.breakAt(game.target.x, game.target.y, game.target.z);
      if (click.button === 'plant' && game.target) {
        game.plantAt(game.target.px, game.target.py, game.target.pz, game.selected);
      }
      if (click.button === 'escape') hud.showScreen('pause');
    }
  } else {
    input.takeClicks();
  }

  accumulator += dt;
  let guard = 0;
  while (accumulator >= STEP && guard < 8) {
    const before = game.mode;
    if (game.mode === MODE_PLAY && input.locked()) {
      game.update(STEP, { move: input.move(), jump: input.jump(), sprint: input.sprint() });
    } else if (game.mode === MODE_FELL) {
      game.update(STEP, { move: { forward: 0, strafe: 0 }, jump: false, sprint: false });
    }
    if (before === MODE_PLAY && game.mode !== MODE_PLAY) applyScreen();
    accumulator -= STEP;
    guard += 1;
  }
  if (accumulator > STEP * 8) accumulator = 0;
  if (game.mode === MODE_OVER || game.mode === MODE_WON) applyScreen();

  time += dt;
  paint(dt);
}

// ---------- one point of entry for both jobs ----------
game.reset(seed);
renderer.reset(game.world, seed);
hud.build();

if (shotName) runShot(shotName);
else requestAnimationFrame(frame);

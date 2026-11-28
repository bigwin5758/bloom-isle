// Boot and the one loop. The page loads this module; it builds the island, the renderer, the HUD
// and the input, then advances the rules in fixed 1/60 s steps and paints what is there.
//
// ?seed=N fixes the world. ?shot=start|play|bloom|end stages one scene for a screenshot, paints it
// a few times and sets window.__shotReady.
import { MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, STEP, MODE_OVER } from './config.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { createRenderer } from './gl.js';
import { createInput } from './input.js';
import { eyePosition } from './player.js';
import { stageShot } from './shots.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Date.now() & 0x7fffffff;

const canvas = document.getElementById('game');
const audio = createAudio();
let renderer;
try {
  renderer = createRenderer(canvas);
} catch (error) {
  document.body.innerHTML = `<div style="font:16px system-ui;color:#123;padding:40px;line-height:1.6">Bloom Isle needs WebGL2 to grow.<br><small>${error.message}</small></div>`;
  throw error;
}

const game = createGame(seed, audio, {
  spark: (x, y, z, r, g, b) => renderer.spawnSpark(x, y, z, [r, g, b]),
  burst: (x, y, z, color, count) => renderer.spawnBurst(x, y, z, color, count),
});

const input = createInput(canvas, {
  onPause: () => {
    if (game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  },
  onLockChange: (locked) => {
    if (!locked && game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  },
});

function lockPointer() {
  if (document.pointerLockElement === canvas) return;
  const request = canvas.requestPointerLock?.();
  if (request && typeof request.catch === 'function') request.catch(() => {});
}

const ui = createUI(game, {
  onPlay: () => {
    game.start();
    lockPointer();
  },
  onRestart: () => {
    game.restart();
    lockPointer();
  },
  onResume: () => {
    if (game.mode === MODE_PAUSED || game.mode === MODE_WON) game.mode = MODE_PLAY;
    lockPointer();
  },
  onSlot: () => {},
});

canvas.addEventListener('mousedown', (event) => {
  // Only the primary button takes the pointer: a right-click is a plant, not a request to lock.
  if (event.button === 0 && game.mode === MODE_PLAY) lockPointer();
});

function resize() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(window.innerWidth * ratio));
  const height = Math.max(1, Math.round(window.innerHeight * ratio));
  renderer.resize(width, height);
}

function titleCamera() {
  const t = game.time;
  const angle = 0.75 + Math.sin(t * 0.045) * 0.55;
  const distance = 31;
  return {
    eye: [44 + Math.cos(angle) * distance, 25.5 + Math.sin(t * 0.11) * 1.2, 44 + Math.sin(angle) * distance],
    target: [44, 24.2, 44],
  };
}

function render(dt) {
  resize();
  if (game.cameraOverride) {
    renderer.setCameraLook(game.cameraOverride.eye, game.cameraOverride.target);
  } else if (game.mode === MODE_TITLE || game.mode === MODE_WON) {
    const view = titleCamera();
    renderer.setCameraLook(view.eye, view.target);
  } else {
    renderer.setCamera(eyePosition(game.player), game.player.yaw, game.player.pitch);
  }
  renderer.syncWorld(game.world);
  renderer.draw(game.time);
  renderer.drawGrowth(game.world, game.growth, game.time);
  if (game.mode === MODE_PLAY) {
    const target = game.aim?.block ?? game.aim?.sprout?.plant;
    renderer.drawHighlight(target ? [target.x, target.y, target.z] : null);
  }
  renderer.drawWater(game.world, game.time);
  renderer.drawParticles(dt);
}

function frameShot() {
  let painted = 0;
  stageShot(shotName, game);
  function paint() {
    ui.update();
    render(0);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function startLoop() {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.12, Math.max(0, (now - last) / 1000));
    last = now;
    accumulator += elapsed;
    const controls = game.mode === MODE_PLAY ? input.frame() : (input.clear(), emptyControls());
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      game.update(STEP, controls);
      accumulator -= STEP;
      steps += 1;
    }
    ui.update();
    render(elapsed);
  }
  requestAnimationFrame(frame);
}

function emptyControls() {
  return {
    move: { x: 0, z: 0 }, jump: false, sprint: false, look: { x: 0, y: 0 },
    plant: false, breakPressed: false, breakHeld: false, select: -1, slotDelta: 0,
  };
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
});
window.addEventListener('blur', () => {
  if (game.mode === MODE_PLAY && !shotName) game.mode = MODE_PAUSED;
});

if (shotName) frameShot();
else startLoop();

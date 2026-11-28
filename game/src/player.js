// The walker: an axis-aligned body with gravity, a step-up so a single grown block is not a
// wall, and a camera that follows the eyes. No swimming, no flying, no falling forever.
import { PLAYER, WORLD } from './config.js';
import { BLOCKS_SOLID } from './world.js';

const HALF = PLAYER.width / 2;

/** Does the body at (x, y, z) overlap any solid block? */
export function bodyHits(world, x, y, z) {
  const x0 = Math.floor(x - HALF + 0.0001);
  const x1 = Math.floor(x + HALF - 0.0001);
  const y0 = Math.floor(y + 0.0001);
  const y1 = Math.floor(y + PLAYER.height - 0.0001);
  const z0 = Math.floor(z - HALF + 0.0001);
  const z1 = Math.floor(z + HALF - 0.0001);
  for (let by = y0; by <= y1; by += 1) {
    for (let bz = z0; bz <= z1; bz += 1) {
      for (let bx = x0; bx <= x1; bx += 1) {
        if (bx < 0 || bx >= WORLD.w || by < 0 || by >= WORLD.h || bz < 0 || bz >= WORLD.d) continue;
        if (BLOCKS_SOLID[world.get(bx, by, bz)]) return true;
      }
    }
  }
  return false;
}

export function createPlayer() {
  return {
    x: 32.5,
    y: 24,
    z: 32.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.18,
    onGround: false,
    bob: 0,
  };
}

export function spawnPlayer(player, spawn) {
  player.x = spawn.x;
  player.y = spawn.y + 0.05;
  player.z = spawn.z;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.onGround = false;
  player.yaw = 0;
  player.pitch = -0.18;
}

/**
 * Advance the body. `move` is { forward, strafe } in -1..1, `jump` a held button,
 * `sprint` a held key. Returns true when the walker is standing on something.
 */
export function stepPlayer(world, player, dt, move, jump, sprint) {
  const speed = sprint ? PLAYER.sprint : PLAYER.speed;
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  // Forward is -z at yaw 0, right is +x: a right-handed, y-up world.
  let wishX = sin * move.forward + cos * move.strafe;
  let wishZ = -cos * move.forward + sin * move.strafe;
  const len = Math.hypot(wishX, wishZ);
  if (len > 1) {
    wishX /= len;
    wishZ /= len;
  }
  const targetX = wishX * speed;
  const targetZ = wishZ * speed;
  const grip = player.onGround ? 1 - Math.pow(0.0005, dt) : 1 - Math.pow(0.35, dt);
  player.vx += (targetX - player.vx) * grip;
  player.vz += (targetZ - player.vz) * grip;

  player.vy -= PLAYER.gravity * dt;
  if (jump && player.onGround) {
    player.vy = PLAYER.jump;
    player.onGround = false;
  }
  if (player.vy < -32) player.vy = -32;

  // Horizontal: try the full step, then step up one block if the knees caught a lip.
  moveAxis(world, player, 'x', player.vx * dt);
  moveAxis(world, player, 'z', player.vz * dt);

  const wasGround = player.onGround;
  player.onGround = false;
  const y = player.y + player.vy * dt;
  if (!bodyHits(world, player.x, y, player.z)) {
    player.y = y;
  } else if (player.vy <= 0) {
    player.y = Math.floor(y) + 1;
    player.onGround = true;
  } else {
    player.y = Math.floor(y + PLAYER.height) - PLAYER.height - 0.001;
  }
  player.vy = player.onGround ? 0 : player.vy;

  if (player.onGround && !wasGround) player.bob = 0;
  if (player.onGround) player.bob += Math.hypot(player.vx, player.vz) * dt * 1.6;
  return player.onGround;
}

function moveAxis(world, player, axis, amount) {
  if (amount === 0) return;
  const before = player[axis];
  player[axis] += amount;
  if (!bodyHits(world, player.x, player.y, player.z)) return;
  // A one-block lip is stepped over rather than stopped by.
  if (!bodyHits(world, player.x, player.y + PLAYER.climbStep, player.z)) {
    player.y += PLAYER.climbStep;
    if (!bodyHits(world, player.x, player.y, player.z)) {
      // Settle back down onto the lip so the walker is not left hovering.
      while (player.y > before + 0.0001 && !bodyHits(world, player.x, player.y - 0.05, player.z)) {
        player.y -= 0.05;
      }
      return;
    }
    player.y -= PLAYER.climbStep;
  }
  player[axis] = before;
  if (axis === 'x') player.vx = 0;
  else player.vz = 0;
}

/** The camera's eye, with a small head-bob while walking. */
export function eyeOf(player) {
  return {
    x: player.x,
    y: player.y + PLAYER.eye + Math.sin(player.bob * 6.5) * 0.035,
    z: player.z,
  };
}

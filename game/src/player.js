// The walker: an axis-aligned body that falls, swims, climbs out of the pond and stops at solid
// blocks. Also the gaze ray that picks the block under the crosshair.
import { AIR, PLAYER, REACH, WATER } from './config.js';
import { getBlock, isSolid, isTargetable } from './world.js';

export function createPlayer(spawn, yaw = 0) {
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: -0.08,
    onGround: false,
    inWater: false,
    walkCycle: 0,
    bob: 0,
  };
}

export function eyePosition(player) {
  return [player.x, player.y + PLAYER.eye + Math.sin(player.bob) * 0.035, player.z];
}

/** True when the player's box overlaps a solid block. */
export function boxBlocked(world, x, y, z) {
  const half = PLAYER.width / 2;
  const x0 = Math.floor(x - half + 0.001);
  const x1 = Math.floor(x + half - 0.001);
  const y0 = Math.floor(y + 0.001);
  const y1 = Math.floor(y + PLAYER.height - 0.001);
  const z0 = Math.floor(z - half + 0.001);
  const z1 = Math.floor(z + half - 0.001);
  for (let bx = x0; bx <= x1; bx += 1) {
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        if (isSolid(world, bx, by, bz)) return true;
      }
    }
  }
  return false;
}

function touchingWater(world, player) {
  const half = PLAYER.width / 2;
  const x0 = Math.floor(player.x - half);
  const x1 = Math.floor(player.x + half);
  const z0 = Math.floor(player.z - half);
  const z1 = Math.floor(player.z + half);
  const y0 = Math.floor(player.y);
  const y1 = Math.floor(player.y + PLAYER.height * 0.7);
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) if (getBlock(world, x, y, z) === WATER) return true;
    }
  }
  return false;
}

/** Advance the body one step. `move` is a world-space direction (-1..1 per axis). */
export function stepPlayer(world, player, dt, move, jump, sprint) {
  player.inWater = touchingWater(world, player);
  const speed = player.inWater ? PLAYER.speed * 0.62 : sprint ? PLAYER.sprint : PLAYER.speed;
  const targetX = move.x * speed;
  const targetZ = move.z * speed;
  const blend = 1 - Math.exp(-(player.onGround ? 18 : 7) * dt);
  player.vx += (targetX - player.vx) * blend;
  player.vz += (targetZ - player.vz) * blend;

  if (player.inWater) {
    if (jump) player.vy += PLAYER.swimUp * 22 * dt;
    else player.vy -= PLAYER.swimGravity * dt;
    player.vy = Math.max(-3.2, Math.min(3.6, player.vy));
  } else {
    player.vy -= PLAYER.gravity * dt;
    if (jump && player.onGround) {
      player.vy = PLAYER.jump;
      player.onGround = false;
    }
    player.vy = Math.max(-32, player.vy);
  }

  moveAxis(world, player, 'x', player.vx * dt);
  moveAxis(world, player, 'z', player.vz * dt);
  moveAxis(world, player, 'y', player.vy * dt);

  // Standing still on a block still counts as ground; stepping off it does not.
  if (player.vy <= 0) player.onGround = player.inWater || boxBlocked(world, player.x, player.y - 0.04, player.z);

  const horizontal = Math.hypot(player.vx, player.vz);
  player.walkCycle += horizontal * dt * 2.2;
  player.bob = Math.sin(player.walkCycle * 2) * Math.min(1, horizontal / 3) * 0.5;
  return player;
}

function moveAxis(world, player, axis, amount) {
  if (!amount) return;
  player[axis] += amount;
  if (!boxBlocked(world, player.x, player.y, player.z)) return;
  // A single-block rise is stepped over instead of stopped at: lift the body by a step and take the
  // same move again. If that is still blocked (a wall, a low ceiling) the lift is undone and the
  // body is pushed back against the face as before. Gravity settles the step onto the ledge.
  if (axis !== 'y' && player.onGround) {
    const restY = player.y;
    player.y += PLAYER.stepUp;
    if (!boxBlocked(world, player.x, player.y, player.z)) return;
    player.y = restY;
  }
  // Walked into a block: put the body back against its face.
  const half = PLAYER.width / 2;
  const epsilon = 0.0015;
  if (axis === 'x') {
    if (amount > 0) player.x = Math.floor(player.x + half) - half - epsilon;
    else player.x = Math.floor(player.x - half) + 1 + half + epsilon;
    player.vx = 0;
  } else if (axis === 'z') {
    if (amount > 0) player.z = Math.floor(player.z + half) - half - epsilon;
    else player.z = Math.floor(player.z - half) + 1 + half + epsilon;
    player.vz = 0;
  } else if (amount > 0) {
    player.y = Math.floor(player.y + PLAYER.height) - PLAYER.height - epsilon;
    player.vy = 0;
  } else {
    player.y = Math.floor(player.y) + 1 + epsilon;
    player.vy = 0;
    player.onGround = true;
  }
}

/**
 * March a ray through the voxel grid (Amanatides & Woo) and return the first targetable block,
 * with the face it was hit from. Null when nothing is within `reach`.
 */
export function pickBlock(world, origin, direction, reach = REACH) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const dx = direction[0];
  const dy = direction[1];
  const dz = direction[2];
  const length = Math.hypot(dx, dy, dz) || 1;
  const rx = dx / length;
  const ry = dy / length;
  const rz = dz / length;

  const stepX = Math.sign(rx);
  const stepY = Math.sign(ry);
  const stepZ = Math.sign(rz);
  const tDeltaX = stepX ? Math.abs(1 / rx) : Infinity;
  const tDeltaY = stepY ? Math.abs(1 / ry) : Infinity;
  const tDeltaZ = stepZ ? Math.abs(1 / rz) : Infinity;
  let tMaxX = stepX > 0 ? (x + 1 - origin[0]) / rx : stepX < 0 ? (origin[0] - x) / -rx : Infinity;
  let tMaxY = stepY > 0 ? (y + 1 - origin[1]) / ry : stepY < 0 ? (origin[1] - y) / -ry : Infinity;
  let tMaxZ = stepZ > 0 ? (z + 1 - origin[2]) / rz : stepZ < 0 ? (origin[2] - z) / -rz : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let distance = 0;

  for (let i = 0; i < 200; i += 1) {
    if (isTargetable(world, x, y, z)) {
      return { x, y, z, nx, ny, nz, distance };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      if (tMaxX > reach) break;
      x += stepX;
      distance = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      if (tMaxY > reach) break;
      y += stepY;
      distance = tMaxY;
      tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      if (tMaxZ > reach) break;
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}

/** The nearest growth sprite under the ray, if it is closer than the block hit. */
export function pickGrowth(growth, origin, direction, limit = Infinity) {
  let best = null;
  const length = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const dx = direction[0] / length;
  const dy = direction[1] / length;
  const dz = direction[2] / length;
  for (const plant of growth) {
    const hit = rayBox(origin, [dx, dy, dz], [plant.x + 0.18, plant.y, plant.z + 0.18], [plant.x + 0.82, plant.y + 1, plant.z + 0.82]);
    if (hit !== null && hit < limit && (!best || hit < best.distance)) best = { plant, distance: hit };
  }
  return best;
}

function rayBox(origin, dir, min, max) {
  let tmin = 0;
  let tmax = Infinity;
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(dir[axis]) < 1e-6) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return null;
    } else {
      const t1 = (min[axis] - origin[axis]) / dir[axis];
      const t2 = (max[axis] - origin[axis]) / dir[axis];
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

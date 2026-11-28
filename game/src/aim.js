// Where the player is pointing: a voxel walk from the eye along the view ray, so breaking and
// planting both land on the face under the crosshair, never inside a block.
import { AIR, PLAYER } from './config.js';

/**
 * Trace from `eye` along the look direction up to `reach` blocks.
 * Returns the block cell hit, the face it was hit on, and the empty cell in front of it:
 * { hit, x, y, z, nx, ny, nz, px, py, pz } or null for open sky.
 */
export function aim(world, eye, yaw, pitch, reach = PLAYER.reach) {
  const cp = Math.cos(pitch);
  const dx = Math.sin(yaw) * cp;
  const dy = Math.sin(pitch);
  const dz = -Math.cos(yaw) * cp;

  let x = Math.floor(eye.x);
  let y = Math.floor(eye.y);
  let z = Math.floor(eye.z);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
  const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
  let tMaxX = dx === 0 ? Infinity : ((dx > 0 ? x + 1 - eye.x : eye.x - x) || 0) * tDeltaX;
  let tMaxY = dy === 0 ? Infinity : ((dy > 0 ? y + 1 - eye.y : eye.y - y) || 0) * tDeltaY;
  let tMaxZ = dz === 0 ? Infinity : ((dz > 0 ? z + 1 - eye.z : eye.z - z) || 0) * tDeltaZ;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let walked = 0;
  for (let i = 0; i < 220; i += 1) {
    if (world.get(x, y, z) !== AIR) {
      return { x, y, z, nx, ny, nz, px: x + nx, py: y + ny, pz: z + nz, dist: walked };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      walked = tMaxX;
      x += stepX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      walked = tMaxY;
      y += stepY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      walked = tMaxZ;
      z += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (walked > reach) break;
  }
  return null;
}

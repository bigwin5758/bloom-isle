// Keyboard and mouse: WASD to walk, mouse look under pointer lock, space to jump,
// the number keys or the wheel to choose a seed, left click to break, right click to plant.
export const ACTION_NONE = 0;
export const ACTION_BREAK = 1;
export const ACTION_PLANT = 2;
export const ACTION_SLOT = 4;

export function createInput(canvas, slotCount) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, dx: 0, dy: 0, locked: false };
  let clicks = [];
  let wheel = 0;
  let slotPressed = -1;

  const onKeyDown = (event) => {
    const code = event.code;
    if (code === 'Space') event.preventDefault();
    keys.add(code);
    if (/^Digit[1-9]$/.test(code)) slotPressed = Number(code.slice(5)) - 1;
    if (code === 'Escape') clicks.push({ button: 'escape' });
  };
  const onKeyUp = (event) => keys.delete(event.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const onMouseMove = (event) => {
    if (!mouse.locked) return;
    mouse.dx += event.movementX;
    mouse.dy += event.movementY;
  };
  window.addEventListener('mousemove', onMouseMove);

  const onMouseDown = (event) => {
    if (!mouse.locked) return;
    event.preventDefault();
    if (event.button === 0) clicks.push({ button: 'break' });
    if (event.button === 2) clicks.push({ button: 'plant' });
    if (event.button === 1) clicks.push({ button: 'slot' });
  };
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  const onWheel = (event) => {
    wheel += Math.sign(event.deltaY);
  };
  canvas.addEventListener('wheel', onWheel, { passive: true });

  document.addEventListener('pointerlockchange', () => {
    mouse.locked = document.pointerLockElement === canvas;
    if (!mouse.locked) {
      keys.clear();
    }
  });

  function requestLock() {
    if (document.pointerLockElement !== canvas) {
      const promise = canvas.requestPointerLock?.();
      if (promise && promise.catch) promise.catch(() => {});
    }
  }

  return {
    mouse,
    requestLock,
    locked: () => mouse.locked,
    move() {
      let forward = 0;
      let strafe = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
      return { forward, strafe };
    },
    jump: () => keys.has('Space'),
    sprint: () => keys.has('ShiftLeft') || keys.has('ShiftRight'),
    /** Take the look movement since the last call and clear it. */
    takeLook() {
      const dx = mouse.dx;
      const dy = mouse.dy;
      mouse.dx = 0;
      mouse.dy = 0;
      return { dx, dy };
    },
    takeClicks() {
      const taken = clicks;
      clicks = [];
      return taken;
    },
    takeWheel() {
      const taken = wheel;
      wheel = 0;
      return taken;
    },
    takeSlot() {
      const taken = slotPressed;
      slotPressed = -1;
      return taken;
    },
    /** The seed slot the number keys or the wheel ask for this frame, or null. */
    takeSlotInput() {
      if (slotPressed >= 0) {
        const direct = slotPressed % slotCount;
        slotPressed = -1;
        wheel = 0;
        return direct;
      }
      if (wheel !== 0) {
        const turned = wheel;
        wheel = 0;
        return turned;
      }
      return null;
    },
    release() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}

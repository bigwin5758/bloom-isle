// Keyboard and mouse, as the game wants them: a movement vector, a gaze delta while the pointer is
// locked, the one-shot actions of a frame, and which seed the wheel or number keys asked for.
export function createInput(canvas, { onLockChange, onPause } = {}) {
  const keys = new Set();
  let lookX = 0;
  let lookY = 0;
  let plant = false;
  let breakPressed = false;
  let breakHeld = false;
  let select = -1;
  let slotDelta = 0;
  let locked = false;

  function onKeyDown(event) {
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 6) select = n - 1;
    }
    if (event.code === 'Escape' && locked) {
      document.exitPointerLock?.();
    } else if (event.code === 'Escape' && onPause) {
      onPause();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    if (!locked) return;
    lookX += event.movementX;
    lookY += event.movementY;
  }

  function onMouseDown(event) {
    // A click only acts in play, when the pointer is locked into the canvas: the click that grabs
    // the pointer (Play, Resume, the first click of a round) must not also plant or swing.
    if (!locked) return;
    if (event.button === 0) {
      breakPressed = true;
      breakHeld = true;
    } else if (event.button === 2) {
      plant = true;
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) breakHeld = false;
  }

  function onWheel(event) {
    event.preventDefault();
    if (event.deltaY !== 0) slotDelta += Math.sign(event.deltaY);
  }

  function onPointerLockChange() {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      breakHeld = false;
      keys.clear();
    }
    onLockChange?.(locked);
  }

  const prevent = (event) => event.preventDefault();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  canvas.addEventListener('contextmenu', prevent);
  window.addEventListener('blur', () => {
    keys.clear();
    breakHeld = false;
  });

  return {
    get locked() {
      return locked;
    },
    /** Everything that happened since the last frame; one-shot flags are cleared here. */
    frame() {
      const move = { x: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), z: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) };
      const result = {
        move,
        jump: keys.has('Space'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        look: { x: lookX, y: lookY },
        plant,
        breakPressed,
        breakHeld: breakHeld && locked,
        select,
        slotDelta,
      };
      lookX = 0;
      lookY = 0;
      plant = false;
      breakPressed = false;
      select = -1;
      slotDelta = 0;
      if (!locked) result.breakHeld = false;
      return result;
    },
    clear() {
      lookX = 0;
      lookY = 0;
      plant = false;
      breakPressed = false;
      breakHeld = false;
      select = -1;
      slotDelta = 0;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('contextmenu', prevent);
    },
  };
}

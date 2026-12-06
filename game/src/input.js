// Keyboard and mouse: thrust keys, scan, pause, mute, and click-to-fly.
// The input layer only reports what the player did; the game decides what it means.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost',
  Space: 'brake',
};

export function createInput(canvas) {
  const held = new Set();
  const actions = { bits: 0 };
  let click = null;
  let enabled = true;

  function onKeyDown(event) {
    if (!enabled) return;
    const mapped = KEYMAP[event.code];
    if (mapped) {
      held.add(mapped);
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter' || event.code === 'NumpadEnter') actions.bits |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions.bits |= ACTION_PAUSE;
    else if (event.code === 'KeyE') actions.bits |= ACTION_SCAN;
    else if (event.code === 'KeyM') actions.bits |= ACTION_MUTE;
    else if (event.code === 'KeyR') actions.bits |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    const mapped = KEYMAP[event.code];
    if (mapped) held.delete(mapped);
  }

  function onPointerDown(event) {
    if (!enabled) return;
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
    actions.bits |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function direction() {
    let x = 0;
    let y = 0;
    if (held.has('left')) x -= 1;
    if (held.has('right')) x += 1;
    if (held.has('up')) y -= 1;
    if (held.has('down')) y += 1;
    return {
      x, y,
      boost: held.has('boost'),
      brake: held.has('brake'),
    };
  }

  function takeActions() {
    const bits = actions.bits;
    actions.bits = 0;
    return bits;
  }

  function takeClick() {
    const c = click;
    click = null;
    return c;
  }

  function setEnabled(value) {
    enabled = value;
    if (!value) held.clear();
  }

  return { direction, takeActions, takeClick, setEnabled };
}

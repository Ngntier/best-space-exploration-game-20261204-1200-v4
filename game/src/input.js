// input.js — keyboard and mouse, kept apart from the game loop so the
// controls are easy to test: keys are a plain object, clicks are world points.
export function createInput() {
  return {
    keys: Object.create(null),
    mouse: { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 },
    // One-shot actions, consumed by the game loop each frame.
    pressed: Object.create(null),
  };
}

// Wire DOM events onto the canvas. Returns the input object.
export function attachInput(canvas, input) {
  const keymap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  window.addEventListener('keydown', (e) => {
    if (keymap[e.key] || keymap[e.code]) {
      input.keys[keymap[e.key] || keymap[e.code]] = true;
      e.preventDefault();
    }
    if (e.code === 'Space') { input.pressed.scan = true; e.preventDefault(); }
    if (e.code === 'KeyE') input.pressed.trade = true;
    if (e.code === 'KeyP') input.pressed.autopilot = true;
    if (e.code === 'KeyR') input.pressed.restart = true;
    if (e.code === 'Enter') input.pressed.confirm = true;
  });
  window.addEventListener('keyup', (e) => {
    const k = keymap[e.key] || keymap[e.code];
    if (k) input.keys[k] = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.down = true;
    input.mouse.clicked = true;
    input.mouse.clickX = e.clientX - r.left;
    input.mouse.clickY = e.clientY - r.top;
  });
  window.addEventListener('pointerup', () => { input.mouse.down = false; });
  return input;
}

// Read the held movement keys as one object for the physics step.
export function moveInput(input) {
  return {
    up: !!input.keys.up,
    down: !!input.keys.down,
    left: !!input.keys.left,
    right: !!input.keys.right,
  };
}

// Take and clear a one-shot action (scan, trade, autopilot, restart).
export function takePressed(input, name) {
  const v = !!input.pressed[name];
  input.pressed[name] = false;
  return v;
}

// Take and clear a mouse click, as canvas coordinates.
export function takeClick(input) {
  if (!input.mouse.clicked) return null;
  input.mouse.clicked = false;
  return { x: input.mouse.clickX, y: input.mouse.clickY };
}

// Keyboard and mouse for Lantern Vale: WASD or arrows to move, drag to look
// around, Shift to sprint, E to talk/ride/sail, click or F to swing the
// lantern, M for the map, H for help, P to pause.

export function attachInput(canvas, state, actions) {
  const keys = new Set();
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0;
  let lastY = 0;

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    actions.onFirstInput();
    if (key === 'e' || key === ' ') actions.onInteract();
    else if (key === 'f') actions.onAttack();
    else if (key === 'm') actions.onToggleMap();
    else if (key === 'h') actions.onToggleHelp();
    else if (key === 'p' || key === 'escape') actions.onTogglePause();
    else if (key === 'q') state.camYaw -= 0.42;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    dragging = true; dragMoved = 0;
    lastX = event.clientX; lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    actions.onFirstInput();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX; lastY = event.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    state.camYaw += dx * 0.0052;
    state.camPitch = Math.min(0.85, Math.max(-0.12, state.camPitch + dy * 0.0032));
  });
  canvas.addEventListener('pointerup', () => {
    if (dragging && dragMoved < 6) actions.onAttack();   // a click, not a look-drag
    dragging = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    state.camPitch = Math.min(0.85, Math.max(-0.12, state.camPitch + Math.sign(event.deltaY) * 0.05));
  }, { passive: false });

  return {
    read() {
      return {
        forward: keys.has('w') || keys.has('arrowup'),
        back: keys.has('s') || keys.has('arrowdown'),
        left: keys.has('a') || keys.has('arrowleft'),
        right: keys.has('d') || keys.has('arrowright'),
        sprint: keys.has('shift'),
      };
    },
  };
}

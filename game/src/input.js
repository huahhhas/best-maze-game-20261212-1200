// Input: held keys keep the keeper walking, a click pathfinds, a swipe or
// the on-screen pad steers on touch screens. One small event surface for
// main.js: onDirection, onCell, onAction.

const KEY_DIRS = {
  ArrowUp: "up", KeyW: "up",
  ArrowRight: "right", KeyD: "right",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
};
const KEY_ACTIONS = {
  KeyC: "chalk", KeyH: "hint", KeyR: "restart", KeyP: "pause", KeyM: "mute",
  Escape: "pause", Enter: "confirm", Space: "confirm",
};

export function attachInput({ board, cellFromEvent, onDirection, onCell, onAction }) {
  const held = [];
  const press = (name) => {
    if (!held.includes(name)) held.push(name);
    onDirection(name, held.slice());
  };
  const release = (name) => {
    const at = held.indexOf(name);
    if (at >= 0) held.splice(at, 1);
    onDirection(null, held.slice());
  };

  window.addEventListener("keydown", (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!event.repeat) press(dir);
      return;
    }
    const action = KEY_ACTIONS[event.code];
    if (action && !event.repeat) {
      if (action === "confirm") event.preventDefault();
      onAction(action);
    }
  });
  window.addEventListener("keyup", (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) release(dir);
  });
  window.addEventListener("blur", () => {
    held.length = 0;
    onDirection(null, []);
  });

  // Mouse: click a corridor and the keeper walks the charted route there.
  board.addEventListener("pointerdown", (event) => {
    const cell = cellFromEvent(event);
    if (cell) onCell(cell.x, cell.y);
  });

  // Touch swipe on the board steers one corridor at a time.
  let swipeStart = null;
  board.addEventListener("touchstart", (event) => {
    const touch = event.changedTouches[0];
    swipeStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  board.addEventListener("touchend", (event) => {
    if (!swipeStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - swipeStart.x;
    const dy = touch.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.hypot(dx, dy) < 24) return;
    press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    setTimeout(() => release(held[held.length - 1]), 260);
  }, { passive: true });

  // On-screen pad: hold to walk, release to stop.
  for (const button of document.querySelectorAll("#dpad button[data-dir]")) {
    const dir = button.dataset.dir;
    button.addEventListener("pointerdown", (event) => { event.preventDefault(); press(dir); });
    button.addEventListener("pointerup", () => release(dir));
    button.addEventListener("pointerleave", () => release(dir));
    button.addEventListener("pointercancel", () => release(dir));
  }
}

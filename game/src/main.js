// Lantern Labyrinth — game state and loop. The keeper walks a carved maze,
// charts it on the explorer's map, gathers brass keys and teal gems, dodges
// sentry eyes, and races par to the gold exit, eight levels deep.

import { makeRandom, seedFromText, shuffled } from "./random.js";
import { LEVELS, levelAt, formatClock, formatClockTenths } from "./levels.js";
import { generateMaze, canStep, dirByName, distanceField, findPath, deadEnds, farthestCell, openNeighbours } from "./maze.js";
import { drawBoard, drawMinimap } from "./render.js";
import { attachInput } from "./input.js";
import { LanternAudio } from "./audio.js";

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimap = document.getElementById("minimap");
const minimapCtx = minimap.getContext("2d");
const audio = new LanternAudio();

const params = new URLSearchParams(location.search);
const baseSeed = params.has("seed") ? seedFromText(params.get("seed")) : (Date.now() % 1000000000);
const shot = params.get("shot");

const state = {
  phase: "title", // title | playing | paused | complete | finished
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  keys: [],
  gems: [],
  sentries: [],
  explored: new Set(),
  trail: [],
  chalkMarks: new Set(),
  chalkLeft: 0,
  hintsLeft: 0,
  hintPath: null,
  hintUntil: 0,
  particles: [],
  player: null,
  heldDirs: [],
  clickPath: [],
  time: 0,
  steps: 0,
  score: 0,
  levelScoreStart: 0,
  totalTime: 0,
  totalSteps: 0,
  keysHeld: 0,
  keysNeeded: 1,
  gemsGot: 0,
  flash: 0,
  invulnerableUntil: 0,
  lockedToastAt: 0,
  now: performance.now(),
  geo: null,
  sessionBest: 0,
};

function freshPlayer(x, y) {
  return {
    x, y, px: x, py: y,
    fromX: x, fromY: y, toX: x, toY: y, progress: 1,
    face: { dx: 1, dy: 0 }, moving: false, bump: null, bumpAt: 0,
  };
}

// ---------- Level construction ----------

function buildLevel(index) {
  const level = levelAt(index);
  const rng = makeRandom(baseSeed + index * 7919 + 17);
  const maze = generateMaze(rng, level.cols, level.rows, level.loops);
  const start = { x: 0, y: level.rows - 1 };
  const taken = new Set([start.y * level.cols + start.x]);
  const exitSpot = farthestCell(maze, start.x, start.y, taken);
  const exit = { x: exitSpot.x, y: exitSpot.y };
  taken.add(exit.y * level.cols + exit.x);

  const distFromStart = distanceField(maze, start.x, start.y);
  const ends = shuffled(rng, deadEnds(maze))
    .filter((c) => !taken.has(c.y * level.cols + c.x))
    .sort((a, b) => distFromStart[b.y][b.x] - distFromStart[a.y][a.x]);

  // Keys hide at far dead ends: a wrong turn that pays, if you chart it.
  const keys = [];
  for (const cell of ends) {
    if (keys.length >= level.keys) break;
    if (keys.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 5)) continue;
    keys.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cell.y * level.cols + cell.x);
  }
  while (keys.length < level.keys) {
    const cell = ends[keys.length] || { x: level.cols - 1, y: 0 };
    keys.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cell.y * level.cols + cell.x);
  }

  const gems = [];
  const gemSpots = shuffled(rng, ends.filter((c) => !taken.has(c.y * level.cols + c.x)));
  for (const cell of gemSpots) {
    if (gems.length >= level.gems) break;
    gems.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cell.y * level.cols + cell.x);
  }
  let guard = 0;
  while (gems.length < level.gems && guard++ < 400) {
    const x = Math.floor(rng() * level.cols);
    const y = Math.floor(rng() * level.rows);
    if (taken.has(y * level.cols + x) || distFromStart[y][x] < 4) continue;
    gems.push({ x, y, taken: false });
    taken.add(y * level.cols + x);
  }

  const sentries = [];
  guard = 0;
  while (sentries.length < level.sentries && guard++ < 300) {
    const ax = Math.floor(rng() * level.cols);
    const ay = Math.floor(rng() * level.rows);
    const bx = Math.floor(rng() * level.cols);
    const by = Math.floor(rng() * level.rows);
    if (distFromStart[ay][ax] < 6 || distFromStart[by][bx] < 6) continue;
    const route = findPath(maze, ax, ay, bx, by);
    if (!route || route.length < 6 || route.length > 22) continue;
    const patrol = [{ x: ax, y: ay }, ...route];
    sentries.push({
      patrol, index: 0, sign: 1, progress: rng(),
      px: patrol[0].x, py: patrol[0].y,
      heading: { dx: 1, dy: 0 }, phase: rng() * Math.PI * 2,
      speed: 1.35 + index * 0.14,
    });
  }

  Object.assign(state, {
    levelIndex: index, level, maze, start, exit, keys, gems, sentries,
    explored: new Set(), trail: [{ ...start }], chalkMarks: new Set(),
    chalkLeft: level.chalk, hintsLeft: level.hints,
    hintPath: null, particles: [], clickPath: [], heldDirs: [],
    time: 0, steps: 0, keysHeld: 0, keysNeeded: level.keys, gemsGot: 0,
    flash: 0, levelScoreStart: state.score,
    player: freshPlayer(start.x, start.y),
  });
  chartAround(start.x, start.y);
  refreshHud();
}

function chartAround(x, y) {
  state.explored.add(y * state.maze.cols + x);
  for (const next of openNeighbours(state.maze, x, y)) {
    state.explored.add(next.y * state.maze.cols + next.x);
  }
}

// ---------- Movement ----------

const PLAYER_SPEED = 5.4; // cells per second

function tryStep(name) {
  const dir = dirByName(name);
  const p = state.player;
  p.face = { dx: dir.dx, dy: dir.dy };
  if (!canStep(state.maze, p.x, p.y, dir)) {
    if (state.now - p.bumpAt > 220) {
      p.bump = { dx: dir.dx, dy: dir.dy, amount: 1 };
      p.bumpAt = state.now;
      audio.bump();
    }
    return false;
  }
  p.fromX = p.x; p.fromY = p.y;
  p.toX = p.x + dir.dx; p.toY = p.y + dir.dy;
  p.progress = 0;
  p.moving = true;
  return true;
}

function arriveAtCell() {
  const p = state.player;
  p.x = p.toX; p.y = p.toY; p.px = p.x; p.py = p.y;
  p.moving = false;
  state.steps++;
  chartAround(p.x, p.y);
  const last = state.trail[state.trail.length - 1];
  if (!last || last.x !== p.x || last.y !== p.y) state.trail.push({ x: p.x, y: p.y });
  if (state.trail.length > 900) state.trail.splice(0, state.trail.length - 900);
  audio.step();

  for (const gem of state.gems) {
    if (!gem.taken && gem.x === p.x && gem.y === p.y) {
      gem.taken = true;
      state.gemsGot++;
      state.score += 100;
      burst(p.x, p.y, "#2ee6c8", 14);
      toast("Teal gem +100 · " + state.gemsGot + "/" + state.gems.length);
      audio.gem();
    }
  }
  for (const key of state.keys) {
    if (!key.taken && key.x === p.x && key.y === p.y) {
      key.taken = true;
      state.keysHeld++;
      state.score += 150;
      burst(p.x, p.y, "#ffc94d", 20);
      if (state.keysHeld >= state.keysNeeded) {
        toast("The gold exit is unlocked — run for the light!");
        audio.unlock();
      } else {
        toast("Brass key " + state.keysHeld + "/" + state.keysNeeded + " +150");
        audio.key();
      }
    }
  }
  if (p.x === state.exit.x && p.y === state.exit.y) {
    if (state.keysHeld >= state.keysNeeded) completeLevel();
    else if (state.now - state.lockedToastAt > 1800) {
      state.lockedToastAt = state.now;
      toast("Locked. The exit needs " + state.keysNeeded + " brass key" + (state.keysNeeded > 1 ? "s" : "") + ".");
      audio.bump();
    }
  }
  refreshHud();
}

function updatePlayer(dt) {
  const p = state.player;
  if (p.bump) {
    p.bump.amount -= dt * 7;
    if (p.bump.amount <= 0) p.bump = null;
  }
  if (!p.moving) {
    let stepped = false;
    while (state.clickPath.length && !stepped) {
      const next = state.clickPath.shift();
      const dx = next.x - p.x;
      const dy = next.y - p.y;
      const name = dx === 1 ? "right" : dx === -1 ? "left" : dy === 1 ? "down" : "up";
      stepped = tryStep(name);
      if (!stepped) state.clickPath = [];
    }
    if (!stepped && state.heldDirs.length) {
      tryStep(state.heldDirs[state.heldDirs.length - 1]);
    }
  }
  if (p.moving) {
    p.progress += dt * PLAYER_SPEED;
    if (p.progress >= 1) {
      arriveAtCell();
    } else {
      p.px = p.fromX + (p.toX - p.fromX) * p.progress;
      p.py = p.fromY + (p.toY - p.fromY) * p.progress;
    }
  }
}

function updateSentries(dt) {
  for (const sentry of state.sentries) {
    sentry.progress += dt * sentry.speed;
    while (sentry.progress >= 1) {
      sentry.progress -= 1;
      sentry.index += sentry.sign;
      if (sentry.index >= sentry.patrol.length - 1) { sentry.index = sentry.patrol.length - 1; sentry.sign = -1; }
      if (sentry.index <= 0) { sentry.index = 0; sentry.sign = 1; }
    }
    const here = sentry.patrol[sentry.index];
    const next = sentry.patrol[sentry.index + sentry.sign] || here;
    sentry.px = here.x + (next.x - here.x) * sentry.progress;
    sentry.py = here.y + (next.y - here.y) * sentry.progress;
    if (next.x !== here.x || next.y !== here.y) {
      sentry.heading = { dx: Math.sign(next.x - here.x), dy: Math.sign(next.y - here.y) };
    }
    const p = state.player;
    if (state.phase === "playing" && state.now > state.invulnerableUntil &&
        Math.hypot(sentry.px - p.px, sentry.py - p.py) < 0.46) {
      caughtBySentry();
    }
  }
}

function caughtBySentry() {
  state.flash = 1;
  state.time += 10;
  state.score = Math.max(state.levelScoreStart, state.score - 100);
  state.player = freshPlayer(state.start.x, state.start.y);
  state.clickPath = [];
  state.invulnerableUntil = state.now + 1800;
  chartAround(state.start.x, state.start.y);
  toast("Caught by a sentry eye! Back to the start · +10s");
  audio.caught();
  refreshHud();
}

// ---------- Tools ----------

function dropChalk() {
  if (state.phase !== "playing") return;
  const p = state.player;
  const key = p.y * state.maze.cols + p.x;
  if (state.chalkMarks.has(key)) {
    state.chalkMarks.delete(key);
    state.chalkLeft++;
    toast("Chalk mark wiped away");
  } else if (state.chalkLeft > 0) {
    state.chalkMarks.add(key);
    state.chalkLeft--;
    toast("Chalk mark dropped · " + state.chalkLeft + " left");
    audio.chalk();
  } else {
    toast("No chalk left — wipe an old mark to reclaim it");
  }
  refreshHud();
}

function compassHint() {
  if (state.phase !== "playing") return;
  if (state.hintsLeft <= 0) { toast("The compass is spent for this level"); return; }
  const p = state.player;
  const target = state.keysHeld < state.keysNeeded
    ? state.keys.find((k) => !k.taken)
    : state.exit;
  if (!target) return;
  const route = findPath(state.maze, p.x, p.y, target.x, target.y);
  if (!route) return;
  state.hintPath = route;
  state.hintUntil = state.now + 2600;
  state.hintsLeft--;
  state.score = Math.max(0, state.score - 75);
  toast("Compass: " + route.length + " steps to the " + (target === state.exit ? "exit" : "key") + " · −75");
  audio.hint();
  refreshHud();
}

// ---------- Level flow ----------

function completeLevel() {
  const parBonus = Math.max(0, Math.round((state.level.par - state.time) * 10));
  const gemBonus = state.gemsGot === state.gems.length ? 250 : 0;
  state.score += 500 + parBonus + gemBonus;
  state.totalTime += state.time;
  state.totalSteps += state.steps;
  state.phase = state.levelIndex >= LEVELS.length - 1 ? "finished" : "complete";
  burst(state.exit.x, state.exit.y, "#ffc94d", 46);
  burst(state.exit.x, state.exit.y, "#7dff8a", 30);
  audio.win();

  const stars = 1 + (state.time <= state.level.par ? 1 : 0) + (state.gemsGot === state.gems.length ? 1 : 0);
  if (state.phase === "finished") {
    state.sessionBest = Math.max(state.sessionBest, state.score);
    showOverlay({
      kicker: "The heart of the maze, reached",
      title: "Labyrinth Complete!",
      body: "All 8 levels charted in " + formatClock(state.totalTime) + " over " +
        state.totalSteps + " steps. Final score " + state.score.toLocaleString() + ".",
      stars, button: "Play again from Level 1",
      foot: "Seed " + baseSeed + " · share it in the address bar as ?seed=" + baseSeed,
    });
  } else {
    showOverlay({
      kicker: "Level " + (state.levelIndex + 1) + " · " + state.level.name + " — escaped",
      title: state.time <= state.level.par ? "Under par. Beautifully charted!" : "Out, with the lantern still lit",
      body: "Time " + formatClockTenths(state.time) + " (par " + formatClock(state.level.par) + ") · " +
        state.steps + " steps · gems " + state.gemsGot + "/" + state.gems.length +
        " · level bonus +" + (500 + parBonus + gemBonus) + " · score " + state.score.toLocaleString(),
      stars, button: "Descend to Level " + (state.levelIndex + 2) + " · " + LEVELS[state.levelIndex + 1].name,
      foot: "Next: " + LEVELS[state.levelIndex + 1].cols + "×" + LEVELS[state.levelIndex + 1].rows +
        " stone, " + LEVELS[state.levelIndex + 1].keys + " key(s), " +
        LEVELS[state.levelIndex + 1].sentries + " sentry eye(s), a dimmer lantern.",
    });
  }
  refreshHud();
}

function startRun() {
  state.score = 0;
  state.totalTime = 0;
  state.totalSteps = 0;
  buildLevel(0);
  state.phase = "playing";
  hideOverlay();
  toast("Find the brass key, then run for the gold exit");
}

function nextLevel() {
  buildLevel(state.levelIndex + 1);
  state.phase = "playing";
  hideOverlay();
  toast(state.level.name + " — chart it before the dark does");
}

function restartLevel() {
  if (state.phase === "title" || state.phase === "finished") return;
  state.score = state.levelScoreStart;
  buildLevel(state.levelIndex);
  state.phase = "playing";
  hideOverlay();
  toast("Level restarted · the map is blank again");
}

function togglePause() {
  if (state.phase === "playing") {
    state.phase = "paused";
    showOverlay({
      kicker: "Paused", title: "The lantern waits",
      body: "Level " + (state.levelIndex + 1) + " · " + state.level.name + " · " +
        formatClockTenths(state.time) + " · " + state.steps + " steps · score " + state.score.toLocaleString(),
      button: "Keep exploring", foot: "P or Esc resumes · R restarts the level",
    });
  } else if (state.phase === "paused") {
    state.phase = "playing";
    hideOverlay();
  }
}

// ---------- Overlay, toast, HUD ----------

const overlay = document.getElementById("overlay");
function showOverlay({ kicker, title, body, stars = 0, button, foot }) {
  document.getElementById("overlay-kicker").textContent = kicker;
  document.getElementById("overlay-title").textContent = title;
  document.getElementById("overlay-body").textContent = body;
  document.getElementById("overlay-list").style.display = state.phase === "title" ? "" : "none";
  document.getElementById("overlay-stars").textContent = stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : "";
  document.getElementById("overlay-button").textContent = button;
  document.getElementById("overlay-foot").textContent = foot || "";
  overlay.classList.remove("hidden");
}
function hideOverlay() { overlay.classList.add("hidden"); }

let toastTimer = 0;
function toast(message, sticky = false) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function refreshHud() {
  document.getElementById("level-name").textContent =
    "Level " + (state.levelIndex + 1) + " of " + LEVELS.length + " · " + state.level.name;
  document.getElementById("stat-par").textContent = formatClock(state.level.par);
  document.getElementById("stat-steps").textContent = state.steps;
  document.getElementById("stat-gems").textContent = state.gemsGot + "/" + state.gems.length;
  const keyEl = document.getElementById("stat-key");
  keyEl.textContent = state.keysHeld + "/" + state.keysNeeded + (state.keysHeld >= state.keysNeeded ? " ✓" : "");
  keyEl.classList.toggle("got", state.keysHeld >= state.keysNeeded);
  document.getElementById("stat-score").textContent = state.score.toLocaleString();
  const pct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  document.getElementById("map-pct").textContent = pct + "% charted";
  document.getElementById("quest-key").classList.toggle("done", state.keysHeld >= state.keysNeeded);
  document.getElementById("quest-key").textContent =
    "Find the brass key" + (state.keysNeeded > 1 ? "s (" + state.keysHeld + "/" + state.keysNeeded + ")" : "");
  document.getElementById("quest-exit").classList.toggle("done", state.phase === "complete" || state.phase === "finished");
  document.getElementById("quest-gems").classList.toggle("done", state.gemsGot === state.gems.length);
  document.getElementById("quest-gems").textContent = "Gather the teal gems (" + state.gemsGot + "/" + state.gems.length + ")";
  document.getElementById("quest-par").classList.toggle("done",
    state.time <= state.level.par && (state.phase === "complete" || state.phase === "finished"));
  document.getElementById("quest-par").textContent = "Beat par " + formatClock(state.level.par);
  document.getElementById("chalk-count").textContent = "×" + state.chalkLeft;
  document.getElementById("hint-count").textContent = "×" + state.hintsLeft;
  document.getElementById("tool-chalk").disabled = state.chalkLeft <= 0 && state.chalkMarks.size === 0;
  document.getElementById("tool-hint").disabled = state.hintsLeft <= 0;
  document.getElementById("foot-best").textContent =
    state.sessionBest ? "Best this session: " + state.sessionBest.toLocaleString() : "Seed " + baseSeed;
}

// ---------- Particles (cell coordinates; render.js places them) ----------

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.4;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
      life: 1, decay: 0.7 + Math.random() * 0.8, size: 2 + Math.random() * 3.4, color,
    });
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.6 * dt;
    p.life -= p.decay * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ---------- Screenshot staging (?shot=…): real states of the real game ----

function walkRouteForShot(fraction, gemDetours = 3) {
  const p = state.player;
  const route = [];
  let at = { x: p.x, y: p.y };
  // A real keeper detours for gems on the way to the key.
  const detours = state.gems
    .map((gem) => ({ gem, leg: findPath(state.maze, at.x, at.y, gem.x, gem.y) || [] }))
    .sort((a, b) => a.leg.length - b.leg.length)
    .slice(0, gemDetours);
  for (const { gem } of detours) {
    route.push(...(findPath(state.maze, at.x, at.y, gem.x, gem.y) || []));
    at = gem;
  }
  for (const key of state.keys) {
    const leg = findPath(state.maze, at.x, at.y, key.x, key.y) || [];
    route.push(...leg);
    at = key;
  }
  route.push(...(findPath(state.maze, at.x, at.y, state.exit.x, state.exit.y) || []));
  const take = Math.max(1, Math.floor(route.length * fraction));
  for (const cell of route.slice(0, take)) {
    p.x = cell.x; p.y = cell.y; p.px = cell.x; p.py = cell.y;
    p.toX = cell.x; p.toY = cell.y;
    state.steps++;
    chartAround(cell.x, cell.y);
    state.trail.push({ x: cell.x, y: cell.y });
    for (const gem of state.gems) {
      if (!gem.taken && gem.x === cell.x && gem.y === cell.y) { gem.taken = true; state.gemsGot++; state.score += 100; }
    }
    for (const key of state.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) { key.taken = true; state.keysHeld++; state.score += 150; }
    }
  }
  // A couple of chalk marks where a careful keeper would leave them.
  const marks = state.trail.filter((_, i) => i % 9 === 4).slice(0, 3);
  for (const mark of marks) {
    state.chalkMarks.add(mark.y * state.maze.cols + mark.x);
    state.chalkLeft = Math.max(0, state.chalkLeft - 1);
  }
}

function stageShot(name) {
  if (name === "title") {
    buildLevel(0);
    state.phase = "title";
    walkRouteForShot(0.22, 0);
    state.time = 0;
    state.steps = 0;
    state.score = 0;
    state.gemsGot = 0;
    state.keysHeld = 0;
    for (const gem of state.gems) gem.taken = false;
    for (const key of state.keys) key.taken = false;
    showOverlay({
      kicker: "A maze of keys, sentries and gold light",
      title: "Lantern Labyrinth",
      body: "Your lantern remembers every corridor you walk. Find the brass key, slip past the sentry eyes, gather the teal gems, and reach the gold exit before par.",
      button: "Light the lantern",
      foot: "8 levels · the map fills as you explore · wrong turns cost time",
    });
  } else if (name === "deep") {
    buildLevel(5);
    state.phase = "playing";
    walkRouteForShot(0.52);
    state.time = 83.4;
    hideOverlay();
    toast("Brass key 1/2 — one more lock in the Drowned Gallery", true);
  } else if (name === "win") {
    buildLevel(2);
    state.phase = "playing";
    walkRouteForShot(1);
    state.time = 61.8;
    hideOverlay();
    completeLevel();
  } else { // cover: mid-run, map half inked, exit beacon in sight
    buildLevel(2);
    state.phase = "playing";
    walkRouteForShot(0.86);
    state.time = 47.3;
    hideOverlay();
    toast("Key in hand — the gold exit is open", true);
  }
  refreshHud();
}

// ---------- Wiring ----------

document.getElementById("overlay-button").addEventListener("click", () => {
  audio.wake();
  if (state.phase === "title" || state.phase === "finished") startRun();
  else if (state.phase === "complete") nextLevel();
  else if (state.phase === "paused") togglePause();
});
document.getElementById("tool-chalk").addEventListener("click", () => { audio.wake(); dropChalk(); });
document.getElementById("tool-hint").addEventListener("click", () => { audio.wake(); compassHint(); });
document.getElementById("tool-restart").addEventListener("click", () => { audio.wake(); restartLevel(); });
document.getElementById("tool-pause").addEventListener("click", () => { audio.wake(); togglePause(); });
document.getElementById("tool-mute").addEventListener("click", (event) => {
  audio.muted = !audio.muted;
  event.currentTarget.firstChild.textContent = audio.muted ? "Sound off" : "Sound on";
});

attachInput({
  board,
  cellFromEvent(event) {
    if (!state.geo) return null;
    const rect = board.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * board.width;
    const py = ((event.clientY - rect.top) / rect.height) * board.height;
    const x = Math.floor((px - state.geo.ox) / state.geo.cell);
    const y = Math.floor((py - state.geo.oy) / state.geo.cell);
    if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return null;
    return { x, y };
  },
  onDirection(name, held) {
    audio.wake();
    state.heldDirs = held;
    if (name && state.phase === "playing") state.clickPath = [];
  },
  onCell(x, y) {
    audio.wake();
    if (state.phase !== "playing") return;
    const p = state.player;
    const fromX = p.moving ? p.toX : p.x;
    const fromY = p.moving ? p.toY : p.y;
    const route = findPath(state.maze, fromX, fromY, x, y);
    if (route && route.length) {
      state.clickPath = route;
      toast("Walking to the marked corridor · " + route.length + " steps");
    }
  },
  onAction(action) {
    audio.wake();
    if (action === "chalk") dropChalk();
    else if (action === "hint") compassHint();
    else if (action === "restart") restartLevel();
    else if (action === "pause") togglePause();
    else if (action === "mute") document.getElementById("tool-mute").click();
    else if (action === "confirm") {
      if (state.phase === "title" || state.phase === "finished") startRun();
      else if (state.phase === "complete") nextLevel();
      else if (state.phase === "paused") togglePause();
    }
  },
});

// ---------- Main loop ----------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  state.now = now;
  if (state.phase === "playing") {
    state.time += dt;
    updatePlayer(dt);
    updateSentries(dt);
  } else if (state.phase === "title" || state.phase === "complete" || state.phase === "finished") {
    updateSentries(dt * 0.55); // the maze stays alive behind the card
  }
  updateParticles(dt);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);

  const timeEl = document.getElementById("stat-time");
  timeEl.textContent = formatClockTenths(state.time);
  timeEl.classList.toggle("over", state.time > state.level.par && state.phase === "playing");
  if (state.phase === "playing" && Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) refreshHud();

  drawBoard(boardCtx, state, board.width, board.height);
  drawMinimap(minimapCtx, state, minimap.width, minimap.height);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else {
  buildLevel(0);
  state.phase = "title";
  refreshHud();
}
requestAnimationFrame(frame);

// Drawing the labyrinth: night stone, lantern glow, charted corridors that
// stay lit in memory, and a parchment minimap that fills as you explore.

const PALETTE = {
  floorDark: "#131a3d",
  floorDarkAlt: "#16204a",
  floorLit: "#2a3568",
  floorLitAlt: "#303d78",
  floorTrail: "#3d4a8f",
  wall: "#8d9bd6",
  wallShade: "#4a579c",
  wallDim: "#46538f",
  gold: "#ffc94d",
  teal: "#2ee6c8",
  rose: "#ff5d73",
  parchment: "#1c2a52",
};

export function boardGeometry(state, width, height) {
  const pad = 26;
  const cell = Math.floor(Math.min((width - pad * 2) / state.maze.cols, (height - pad * 2) / state.maze.rows));
  const w = cell * state.maze.cols;
  const h = cell * state.maze.rows;
  return { cell, ox: (width - w) / 2, oy: (height - h) / 2, w, h };
}

function cellCenter(geo, x, y) {
  return { cx: geo.ox + (x + 0.5) * geo.cell, cy: geo.oy + (y + 0.5) * geo.cell };
}

export function drawBoard(ctx, state, width, height) {
  const geo = boardGeometry(state, width, height);
  state.geo = geo;
  const t = state.now / 1000;

  ctx.clearRect(0, 0, width, height);
  const backdrop = ctx.createRadialGradient(width / 2, height / 2, 80, width / 2, height / 2, width * 0.72);
  backdrop.addColorStop(0, "#18204a");
  backdrop.addColorStop(1, "#090d26");
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  drawFloors(ctx, state, geo);
  drawTrail(ctx, state, geo);
  drawHintPath(ctx, state, geo, t);
  drawChalk(ctx, state, geo);
  drawWalls(ctx, state, geo);
  drawGems(ctx, state, geo, t);
  drawKeys(ctx, state, geo, t);
  drawExit(ctx, state, geo, t);
  drawStartPost(ctx, state, geo);
  drawSentries(ctx, state, geo, t);
  drawKeeper(ctx, state, geo, t);
  drawParticles(ctx, state, geo);
  drawLanternGlow(ctx, state, geo, width, height);
  if (state.flash > 0) {
    ctx.fillStyle = "rgba(255,93,115," + (state.flash * 0.32).toFixed(3) + ")";
    ctx.fillRect(0, 0, width, height);
  }
}

function drawFloors(ctx, state, geo) {
  const { maze, explored } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const charted = explored.has(y * maze.cols + x);
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = charted
        ? (checker ? PALETTE.floorLit : PALETTE.floorLitAlt)
        : (checker ? PALETTE.floorDark : PALETTE.floorDarkAlt);
      ctx.fillRect(geo.ox + x * geo.cell, geo.oy + y * geo.cell, geo.cell, geo.cell);
    }
  }
  // A soft stone frame around the whole maze.
  ctx.strokeStyle = "#5a6ab5";
  ctx.lineWidth = 3;
  ctx.strokeRect(geo.ox - 3, geo.oy - 3, geo.w + 6, geo.h + 6);
}

function drawTrail(ctx, state, geo) {
  if (state.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255,220,140,0.5)";
  ctx.lineWidth = Math.max(2, geo.cell * 0.09);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  state.trail.forEach((p, i) => {
    const { cx, cy } = cellCenter(geo, p.x, p.y);
    if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.restore();
}

function drawHintPath(ctx, state, geo, t) {
  if (!state.hintPath || state.now > state.hintUntil) return;
  ctx.save();
  ctx.strokeStyle = "rgba(46,230,200,0.95)";
  ctx.lineWidth = Math.max(2.5, geo.cell * 0.13);
  ctx.setLineDash([geo.cell * 0.32, geo.cell * 0.24]);
  ctx.lineDashOffset = -t * 46;
  ctx.lineCap = "round";
  ctx.beginPath();
  const from = cellCenter(geo, state.player.x, state.player.y);
  ctx.moveTo(from.cx, from.cy);
  for (const p of state.hintPath) {
    const { cx, cy } = cellCenter(geo, p.x, p.y);
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawChalk(ctx, state, geo) {
  ctx.save();
  ctx.strokeStyle = "rgba(245,248,255,0.92)";
  ctx.lineWidth = Math.max(2, geo.cell * 0.08);
  ctx.lineCap = "round";
  for (const key of state.chalkMarks) {
    const x = key % state.maze.cols;
    const y = Math.floor(key / state.maze.cols);
    const { cx, cy } = cellCenter(geo, x, y);
    const r = geo.cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGems(ctx, state, geo, t) {
  for (const gem of state.gems) {
    if (gem.taken) continue;
    const charted = state.explored.has(gem.y * state.maze.cols + gem.x);
    const { cx, cy } = cellCenter(geo, gem.x, gem.y);
    const bob = Math.sin(t * 3 + gem.x * 1.7 + gem.y) * geo.cell * 0.05;
    const r = geo.cell * 0.21;
    ctx.save();
    ctx.globalAlpha = charted ? 1 : 0.34;
    ctx.translate(cx, cy + bob);
    ctx.shadowColor = PALETTE.teal;
    ctx.shadowBlur = charted ? 12 : 0;
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.34, -r * 0.1); ctx.lineTo(0, r * 0.2); ctx.lineTo(-r * 0.34, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawKeys(ctx, state, geo, t) {
  for (const key of state.keys) {
    if (key.taken) continue;
    const charted = state.explored.has(key.y * state.maze.cols + key.x);
    const { cx, cy } = cellCenter(geo, key.x, key.y);
    const bob = Math.sin(t * 2.6 + key.x) * geo.cell * 0.05;
    const r = geo.cell * 0.3;
    ctx.save();
    ctx.globalAlpha = charted ? 1 : 0.4;
    ctx.translate(cx, cy + bob);
    ctx.rotate(-0.6);
    ctx.strokeStyle = PALETTE.gold;
    ctx.fillStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(2.5, geo.cell * 0.1);
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = charted ? 14 : 4;
    ctx.beginPath();
    ctx.arc(-r * 0.55, 0, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, 0); ctx.lineTo(r * 0.95, 0);
    ctx.stroke();
    ctx.fillRect(r * 0.55, 0, r * 0.16, r * 0.42);
    ctx.fillRect(r * 0.86, 0, r * 0.16, r * 0.55);
    ctx.restore();
    if (charted) label(ctx, "KEY", cx, cy + geo.cell * 0.44, geo, PALETTE.gold);
  }
}

function drawExit(ctx, state, geo, t) {
  const { cx, cy } = cellCenter(geo, state.exit.x, state.exit.y);
  const cell = geo.cell;
  const unlocked = state.keysHeld >= state.keysNeeded;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.save();
  // Beacon: the exit is meant to be findable, even across the dark.
  const beam = ctx.createLinearGradient(cx, cy - cell * 2.6, cx, cy);
  beam.addColorStop(0, "rgba(255,201,77,0)");
  beam.addColorStop(1, "rgba(255,201,77," + (0.16 + pulse * 0.14).toFixed(3) + ")");
  ctx.fillStyle = beam;
  ctx.fillRect(cx - cell * 0.3, cy - cell * 2.6, cell * 0.6, cell * 2.6);

  ctx.shadowColor = unlocked ? "#7dff8a" : PALETTE.gold;
  ctx.shadowBlur = 18 + pulse * 12;
  ctx.fillStyle = unlocked ? "#1d5c34" : "#5c430f";
  roundRect(ctx, cx - cell * 0.34, cy - cell * 0.42, cell * 0.68, cell * 0.84, cell * 0.3);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = unlocked ? "#7dff8a" : PALETTE.gold;
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  roundRect(ctx, cx - cell * 0.34, cy - cell * 0.42, cell * 0.68, cell * 0.84, cell * 0.3);
  ctx.stroke();
  // Door bars while locked; open light once the keys turn.
  if (unlocked) {
    ctx.fillStyle = "rgba(190,255,200," + (0.55 + pulse * 0.3).toFixed(3) + ")";
    roundRect(ctx, cx - cell * 0.2, cy - cell * 0.3, cell * 0.4, cell * 0.72, cell * 0.18);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(255,233,176,0.9)";
    ctx.lineWidth = Math.max(2, cell * 0.07);
    for (const off of [-0.16, 0, 0.16]) {
      ctx.beginPath();
      ctx.moveTo(cx + cell * off, cy - cell * 0.32);
      ctx.lineTo(cx + cell * off, cy + cell * 0.34);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(cx, cy + cell * 0.02, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  label(ctx, unlocked ? "EXIT · OPEN" : "EXIT · LOCKED", cx, cy - cell * 0.58, geo, unlocked ? "#7dff8a" : PALETTE.gold);
}

function drawStartPost(ctx, state, geo) {
  const { cx, cy } = cellCenter(geo, state.start.x, state.start.y);
  ctx.save();
  ctx.strokeStyle = "rgba(220,228,255,0.75)";
  ctx.lineWidth = Math.max(2, geo.cell * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx - geo.cell * 0.28, cy + geo.cell * 0.34);
  ctx.lineTo(cx - geo.cell * 0.28, cy - geo.cell * 0.34);
  ctx.stroke();
  ctx.fillStyle = "#7dd7ff";
  ctx.beginPath();
  ctx.moveTo(cx - geo.cell * 0.28, cy - geo.cell * 0.34);
  ctx.lineTo(cx + geo.cell * 0.14, cy - geo.cell * 0.2);
  ctx.lineTo(cx - geo.cell * 0.28, cy - geo.cell * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWalls(ctx, state, geo) {
  const { maze, explored } = state;
  const cell = geo.cell;
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const c = maze.cells[y][x];
      const px = geo.ox + x * cell;
      const py = geo.oy + y * cell;
      const charted = explored.has(y * maze.cols + x);
      if (c.walls.n) segments.push([px, py, px + cell, py, charted]);
      if (c.walls.w) segments.push([px, py, px, py + cell, charted]);
      if (y === maze.rows - 1 && c.walls.s) segments.push([px, py + cell, px + cell, py + cell, charted]);
      if (x === maze.cols - 1 && c.walls.e) segments.push([px + cell, py, px + cell, py + cell, charted]);
    }
  }
  ctx.save();
  ctx.lineCap = "round";
  // Shadow pass, then the lit stone face, then a thin top highlight.
  for (const pass of [
    { dy: cell * 0.07, width: cell * 0.24, dim: "rgba(5,7,20,0.55)", lit: "rgba(5,7,20,0.55)" },
    { dy: 0, width: cell * 0.2, dim: PALETTE.wallDim, lit: PALETTE.wall },
    { dy: -cell * 0.055, width: cell * 0.07, dim: "rgba(190,202,255,0.35)", lit: "rgba(235,240,255,0.85)" },
  ]) {
    ctx.lineWidth = Math.max(2, pass.width);
    for (const [x1, y1, x2, y2, charted] of segments) {
      ctx.strokeStyle = charted ? pass.lit : pass.dim;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + pass.dy);
      ctx.lineTo(x2, y2 + pass.dy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSentries(ctx, state, geo, t) {
  for (const sentry of state.sentries) {
    const cx = geo.ox + (sentry.px + 0.5) * geo.cell;
    const cy = geo.oy + (sentry.py + 0.5) * geo.cell + Math.sin(t * 4 + sentry.phase) * geo.cell * 0.04;
    const r = geo.cell * 0.3;
    ctx.save();
    ctx.shadowColor = PALETTE.rose;
    ctx.shadowBlur = 16;
    const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
    body.addColorStop(0, "#ffd7dd");
    body.addColorStop(0.45, "#ff8fa0");
    body.addColorStop(1, "#c92c44");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // The pupil tracks its patrol heading, so a dead end feels alive.
    const look = sentry.heading || { dx: 1, dy: 0 };
    ctx.fillStyle = "#2b0a12";
    ctx.beginPath();
    ctx.arc(cx + look.dx * r * 0.34, cy + look.dy * r * 0.34, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx + look.dx * r * 0.34 - r * 0.1, cy + look.dy * r * 0.34 - r * 0.12, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawKeeper(ctx, state, geo, t) {
  const p = state.player;
  const bumpX = p.bump ? p.bump.dx * p.bump.amount * geo.cell * 0.16 : 0;
  const bumpY = p.bump ? p.bump.dy * p.bump.amount * geo.cell * 0.16 : 0;
  const cx = geo.ox + (p.px + 0.5) * geo.cell + bumpX;
  const cy = geo.oy + (p.py + 0.5) * geo.cell + bumpY;
  const cell = geo.cell;
  const bob = p.moving ? Math.abs(Math.sin(t * 14)) * cell * 0.05 : Math.sin(t * 2.4) * cell * 0.02;
  ctx.save();
  ctx.translate(cx, cy - bob);
  // Cloak.
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const cloak = ctx.createLinearGradient(0, -cell * 0.4, 0, cell * 0.42);
  cloak.addColorStop(0, "#ffd166");
  cloak.addColorStop(0.55, "#f59e2e");
  cloak.addColorStop(1, "#c96a12");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.42);
  ctx.quadraticCurveTo(cell * 0.36, -cell * 0.3, cell * 0.34, cell * 0.4);
  ctx.quadraticCurveTo(0, cell * 0.52, -cell * 0.34, cell * 0.4);
  ctx.quadraticCurveTo(-cell * 0.36, -cell * 0.3, 0, -cell * 0.42);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // Hood and face.
  ctx.fillStyle = "#8a4b0f";
  ctx.beginPath();
  ctx.arc(0, -cell * 0.2, cell * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe3c2";
  ctx.beginPath();
  ctx.arc(p.face.dx * cell * 0.05, -cell * 0.17 + p.face.dy * cell * 0.04, cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33210f";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(p.face.dx * cell * 0.07 + side * cell * 0.065, -cell * 0.18 + p.face.dy * cell * 0.05, Math.max(1.4, cell * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern itself, swung toward the facing side.
  const lx = p.face.dx * cell * 0.34 + cell * 0.3;
  const ly = cell * 0.08 + Math.sin(t * 5) * cell * 0.03;
  ctx.strokeStyle = "#5e3d08";
  ctx.lineWidth = Math.max(1.6, cell * 0.045);
  ctx.beginPath();
  ctx.moveTo(cell * 0.18, cell * 0.02);
  ctx.lineTo(lx, ly - cell * 0.12);
  ctx.stroke();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#fff3c4";
  roundRect(ctx, lx - cell * 0.09, ly - cell * 0.12, cell * 0.18, cell * 0.26, cell * 0.05);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#8a5a10";
  ctx.strokeRect(lx - cell * 0.09, ly - cell * 0.12, cell * 0.18, cell * 0.26);
  ctx.restore();
}

function drawParticles(ctx, state, geo) {
  ctx.save();
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(
      geo.ox + (particle.x + 0.5) * geo.cell,
      geo.oy + (particle.y + 0.5) * geo.cell,
      particle.size, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawLanternGlow(ctx, state, geo, width, height) {
  const cx = geo.ox + (state.player.px + 0.5) * geo.cell;
  const cy = geo.oy + (state.player.py + 0.5) * geo.cell;
  const radius = state.level.glow * geo.cell;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  glow.addColorStop(0, "rgba(255,205,110,0.34)");
  glow.addColorStop(0.45, "rgba(255,180,80,0.14)");
  glow.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  // Gentle darkness at the edges keeps the eye on the keeper.
  const shade = ctx.createRadialGradient(cx, cy, radius * 0.75, cx, cy, Math.max(width, height) * 0.78);
  shade.addColorStop(0, "rgba(4,6,18,0)");
  shade.addColorStop(1, "rgba(4,6,18,0.42)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}

function label(ctx, text, cx, cy, geo, color) {
  ctx.save();
  ctx.font = "800 " + Math.max(10, Math.min(15, geo.cell * 0.34)) + "px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = "rgba(8,11,28,0.82)";
  roundRect(ctx, cx - w / 2, cy - 10, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ---------- Minimap: only charted stone is inked in ----------

export function drawMinimap(ctx, state, width, height) {
  const { maze, explored } = state;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0a0e26";
  ctx.fillRect(0, 0, width, height);
  const pad = 8;
  const cell = Math.min((width - pad * 2) / maze.cols, (height - pad * 2) / maze.rows);
  const ox = (width - cell * maze.cols) / 2;
  const oy = (height - cell * maze.rows) / 2;
  const t = state.now / 1000;

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const charted = explored.has(y * maze.cols + x);
      ctx.fillStyle = charted ? PALETTE.parchment : "rgba(70,83,143,0.13)";
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Trail ink.
  if (state.trail.length > 1) {
    ctx.strokeStyle = "rgba(255,220,140,0.75)";
    ctx.lineWidth = Math.max(1.4, cell * 0.22);
    ctx.lineJoin = "round";
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      const cx = ox + (p.x + 0.5) * cell;
      const cy = oy + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
  }
  // Walls of charted cells.
  ctx.strokeStyle = "#aebaf0";
  ctx.lineWidth = Math.max(1.2, cell * 0.16);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(y * maze.cols + x)) continue;
      const c = maze.cells[y][x];
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (c.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (c.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (c.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (c.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const dot = (x, y, color, r, glow) => {
    ctx.save();
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 8; }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  for (const gem of state.gems) {
    if (!gem.taken && explored.has(gem.y * maze.cols + gem.x)) dot(gem.x, gem.y, PALETTE.teal, Math.max(1.8, cell * 0.16), false);
  }
  for (const key of state.keys) {
    if (!key.taken && explored.has(key.y * maze.cols + key.x)) dot(key.x, key.y, PALETTE.gold, Math.max(2.6, cell * 0.26), true);
  }
  for (const sentry of state.sentries) {
    if (explored.has(Math.round(sentry.py) * maze.cols + Math.round(sentry.px))) {
      dot(sentry.px, sentry.py, PALETTE.rose, Math.max(2.6, cell * 0.26), true);
    }
  }
  // The exit beacon is always on the map; its door state is the puzzle.
  dot(state.exit.x, state.exit.y, state.keysHeld >= state.keysNeeded ? "#7dff8a" : PALETTE.gold,
    Math.max(3, cell * 0.3) + Math.sin(t * 4) * 0.7, true);
  dot(state.player.px, state.player.py, "#fff3c4", Math.max(3, cell * 0.3), true);
  ctx.strokeStyle = "rgba(255,201,77,0.9)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + (state.player.px + 0.5) * cell, oy + (state.player.py + 0.5) * cell,
    Math.max(5, cell * 0.48) + Math.sin(t * 4) * 1.2, 0, Math.PI * 2);
  ctx.stroke();
}

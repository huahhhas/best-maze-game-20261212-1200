// Maze carving and route-finding. A randomized Kruskal spanning tree gives
// even, honest mazes; a few extra walls are then knocked through so the
// keeper has loops to outwit a sentry instead of one forced corridor.

import { shuffled } from "./random.js";

export const DIRS = [
  { name: "up", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "right", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "down", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "left", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function dirByName(name) {
  return DIRS.find((d) => d.name === name);
}

function makeCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true } };
}

export function generateMaze(rng, cols, rows, loopCount) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push(makeCell(x, y));
    cells.push(row);
  }

  // Every interior wall is an edge; Kruskal joins separate regions until
  // the whole grid is one tree.
  const edges = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols) edges.push({ x, y, dir: DIRS[1] });
      if (y + 1 < rows) edges.push({ x, y, dir: DIRS[2] });
    }
  }
  const parent = new Map();
  const id = (x, y) => y * cols + x;
  const find = (n) => {
    let root = n;
    while (parent.get(root) !== root) root = parent.get(root);
    while (parent.get(n) !== root) { const next = parent.get(n); parent.set(n, root); n = next; }
    return root;
  };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) parent.set(id(x, y), id(x, y));

  const spareWalls = [];
  for (const edge of shuffled(rng, edges)) {
    const a = id(edge.x, edge.y);
    const b = id(edge.x + edge.dir.dx, edge.y + edge.dir.dy);
    if (find(a) !== find(b)) {
      parent.set(find(a), find(b));
      knockThrough(cells, edge.x, edge.y, edge.dir);
    } else {
      spareWalls.push(edge);
    }
  }

  // Loops: second chances, sentry dodges, and shortcuts worth charting.
  let opened = 0;
  for (const edge of shuffled(rng, spareWalls)) {
    if (opened >= loopCount) break;
    knockThrough(cells, edge.x, edge.y, edge.dir);
    opened++;
  }
  return { cols, rows, cells };
}

function knockThrough(cells, x, y, dir) {
  cells[y][x].walls[dir.wall] = false;
  cells[y + dir.dy][x + dir.dx].walls[dir.opposite] = false;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function canStep(maze, x, y, dir) {
  if (!inside(maze, x, y)) return false;
  if (maze.cells[y][x].walls[dir.wall]) return false;
  return inside(maze, x + dir.dx, y + dir.dy);
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (canStep(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

// Breadth-first distances from one cell; -1 where unreachable.
export function distanceField(maze, startX, startY) {
  const dist = Array.from({ length: maze.rows }, () => new Array(maze.cols).fill(-1));
  const queue = [{ x: startX, y: startY }];
  dist[startY][startX] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      if (dist[next.y][next.x] === -1) {
        dist[next.y][next.x] = dist[cur.y][cur.x] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest route as a list of cells, start excluded, goal included.
export function findPath(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [];
  const cameFrom = new Map();
  const key = (x, y) => y * maze.cols + x;
  const seen = new Set([key(fromX, fromY)]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const k = key(next.x, next.y);
      if (seen.has(k)) continue;
      seen.add(k);
      cameFrom.set(k, cur);
      if (next.x === toX && next.y === toY) {
        const path = [{ x: toX, y: toY }];
        let step = cur;
        while (!(step.x === fromX && step.y === fromY)) {
          path.unshift({ x: step.x, y: step.y });
          step = cameFrom.get(key(step.x, step.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

// The farthest reachable cell from a start: where an exit earns its keep.
export function farthestCell(maze, startX, startY, exclude) {
  const dist = distanceField(maze, startX, startY);
  let best = { x: startX, y: startY, dist: 0 };
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (exclude && exclude.has(y * maze.cols + x)) continue;
      if (dist[y][x] > best.dist) best = { x, y, dist: dist[y][x] };
    }
  }
  return best;
}

// The eight descents of the Lantern Labyrinth. Each level is harder for a
// reason: bigger stone, tighter par, a second key, more sentry eyes, and a
// lantern whose glow shrinks as the dark gets bolder.

export const LEVELS = [
  { name: "The Gatehouse",   cols: 13, rows: 9,  keys: 1, gems: 5,  sentries: 0, par: 45,  glow: 5.6, loops: 3,  chalk: 6, hints: 3 },
  { name: "Mossy Passages",  cols: 15, rows: 11, keys: 1, gems: 6,  sentries: 1, par: 60,  glow: 5.2, loops: 4,  chalk: 6, hints: 3 },
  { name: "The Brass Vault", cols: 17, rows: 11, keys: 1, gems: 8,  sentries: 1, par: 75,  glow: 4.9, loops: 5,  chalk: 5, hints: 3 },
  { name: "Twin Locks",      cols: 19, rows: 13, keys: 2, gems: 9,  sentries: 2, par: 100, glow: 4.6, loops: 6,  chalk: 5, hints: 2 },
  { name: "The Sentry Walk", cols: 21, rows: 13, keys: 2, gems: 10, sentries: 2, par: 115, glow: 4.3, loops: 7,  chalk: 5, hints: 2 },
  { name: "Drowned Gallery", cols: 23, rows: 15, keys: 2, gems: 12, sentries: 3, par: 140, glow: 4.0, loops: 9,  chalk: 4, hints: 2 },
  { name: "The Long Dark",   cols: 27, rows: 17, keys: 2, gems: 14, sentries: 3, par: 175, glow: 3.7, loops: 11, chalk: 4, hints: 1 },
  { name: "Heart of the Maze", cols: 31, rows: 19, keys: 3, gems: 16, sentries: 4, par: 220, glow: 3.4, loops: 14, chalk: 3, hints: 1 },
];

export function levelAt(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return minutes + ":" + String(rest).padStart(2, "0");
}

export function formatClockTenths(seconds) {
  const tenths = Math.floor((seconds % 1) * 10);
  return formatClock(seconds) + "." + tenths;
}

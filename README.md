# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/huahhhas/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/huahhhas/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A lantern-lit maze game for the browser. You are the keeper: your lantern
remembers every corridor you walk, the explorer's map inks itself in as you
chart the stone, and somewhere in the dark are brass keys, teal gems, sentry
eyes on patrol — and a gold exit that only opens once every key turns.

![Lantern Labyrinth mid-run: charted corridors, explorer's map, key in hand, exit open](screenshots/1-cover.jpg)

## How to play

- **Move** — arrow keys / WASD (hold to keep walking), swipe, the on-screen
  pad, or click any corridor and the keeper pathfinds there.
- **Goal** — find every brass key, then reach the gold exit before par.
  Gems are worth 100, keys 150, and beating par pays a time bonus.
- **C** — drop (or wipe) a chalk mark to label a dead end. Marks are limited.
- **H** — compass hint: a dotted route to the next key, then the exit.
  Each use costs 75 score and charges are limited.
- **R** restart level · **P** pause · **M** mute.
- A sentry eye that touches you sends you back to the start flag and adds
  10 seconds — wrong turns and greedy gem detours both cost you.

## The eight descents

Levels grow from a 13×9 gatehouse to a 31×19 heart of the maze, and each is
harder for a reason: tighter par, a second (then third) key, more sentry
patrols, and a lantern glow that shrinks as the dark gets bolder. Every maze
is carved fresh by a randomized Kruskal spanning tree with a few loops knocked
through, so there is always a second way past a sentry. Finish a level for
stars: one for escaping, one for beating par, one for every gem.

Add `?seed=anything` to the address for a reproducible set of mazes.

## Run it locally

No build step and no network: the game is plain static files under `game/`.

```sh
node serve.ts
# then open http://localhost:8080
```

Node 22.18 or later. To produce the hand-in exactly as the grader sees it
(`game/`, `screenshots/` and `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/style.css` — page, HUD, explorer's map panel.
- `game/src/maze.js` — Kruskal carving, BFS routes and distance fields.
- `game/src/levels.js` — the eight levels and their par times.
- `game/src/render.js` — canvas drawing: stone, lantern glow, minimap.
- `game/src/input.js` — keyboard, mouse pathfinding, swipe, on-screen pad.
- `game/src/audio.js` — synthesized WebAudio steps, chimes and fanfares.
- `game/src/main.js` — game state, sentries, tools, scoring, level flow.
- `screenshots/` — real browser renders (`?shot=cover|title|deep|win&seed=lantern`).
- `main.ts` — copies the game out and writes the dossier.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed; see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

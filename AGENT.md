# Bloom Isle

A 3D voxel sandbox for the make.fun "Make Minecraft (with a twist!)" bounty: a floating
island in the sky where **you cannot place blocks — only seeds**. Right-click a face to sow a
sprout, wait for it to swell into a real block, then walk on it. Break a block you grew and the
seed comes back. Six seed pods — two on the meadow, four on sky islets you must bridge out
to — fill the Bloom Index, which is the goal. Three falls and the isle is lost.

## The entry's pieces

- `game/` — the game as static files: `index.html` and its ES modules, no build step, no
  library, no network request. All art is code: a small WebGL renderer meshes the voxel grid.
  - `src/main.js` boot and fixed-step loop; `src/game.js` the rules (plant, grow, harvest, pods,
    lives, win); `src/world.js` the seeded island generation; `src/mesh.js` chunk meshing;
    `src/render.js` WebGL (sky, fog, chunks, sprouts, aimed-block outline); `src/player.js`
    walking and collision; `src/aim.js` the voxel ray; `src/hud.js` and `index.html` the HUD,
    title, game-over and win screens; `src/shots.js` the staged screenshot scenes.
  - `?shot=start|play|bloom|win&seed=13` stages that scene and sets `window.__shotReady`.
- `screenshots/` — four real renders of this game (title, meadow and pond, a bridge growing out
  to an islet, the win screen), 1280×720, taken from `?shot=` with headless Chromium.
- `shots.json` — the scene each screenshot was taken from.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `serve.ts` — `node serve.ts` serves `game/` at http://localhost:8080 to play it.
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit.

## Playing

`node serve.ts` then open http://localhost:8080. WASD walk, mouse look (click to lock),
Space jump, Shift run, left-click break, right-click plant the selected seed, 1–6 or the wheel
choose a seed, Esc releases the mouse.

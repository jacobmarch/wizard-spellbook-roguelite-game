# Glyphbound — Arena of Echoes

A desktop-browser arena roguelite built with Three.js, TypeScript and Vite. Draw elemental glyphs, combine them into deterministic spells, and discover compact elevated glyphs through casting. Choose character upgrades and the next arena between encounters.

## Run locally

Install Node.js 20.19+ or 22.12+ and npm, then run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite in a desktop browser. WebGL and hardware acceleration are recommended. Click **Enter arena** to begin and allow mouse capture. Press Escape to pause and release the cursor.

## Controls

| Input | Action |
| --- | --- |
| WASD | Move |
| Mouse | Look and aim |
| Hold right mouse, move, release | Draw and append one glyph |
| Left mouse | Cast the sequence |
| Backspace | Remove the last glyph |
| Space | Dodge |
| Q | Lock or unlock a visible target for targeted spells |
| Escape | Pause |
| 1–4 | Add Water, Air, Fire or Earth as a keyboard alternative |
| 5 | Add Balance after discovering it |
| Enter | Cast the sequence |

If pointer lock is unavailable, hold the middle mouse button to look. Right mouse still draws and left mouse casts. The field guide on the title screen shows the base glyph shapes. Up to three base glyphs can be combined. Casting a qualifying combination reveals its elevated glyph. The local journal records discoveries and can be opened from the title or pause screen.

## Build and host

```sh
npm run build
npm run preview
```

The production site is in `dist/`. Upload the contents to any static host, such as GitHub Pages, Cloudflare Pages or Netlify. For a host with a build step, use `npm ci && npm run build` and publish `dist`. The Vite configuration uses relative asset paths to support repository subpaths. Serve the site over HTTPS for the best browser compatibility. No backend or runtime CDN is required.

## Tests

```sh
npm test
```

Tests cover spell resolution, interactions, glyph recognition, cooldowns and run transitions. The production build also type-checks the project.

## Game rules

- Recipes are fixed and independent of glyph order. Unsupported or repeated combinations fail without consuming a cooldown.
- Elevated forms share the same effect and cooldown as their base forms. Cast the base combination once to reveal its elevated glyph. Knowledge is stored locally when browser storage is available.
- Elemental traits, statuses, upgrades and arena affinities modify effects. Water and cold can combine through Wet, and fire projectiles can create steam when they cross water pools.
- Drawing spends a shared slow-time budget. Cooldowns and movement run on simulation time. Slow-time recharge uses real playing time.
- Upgrades, health and arena choices reset on death. The journal and settings remain on the current browser. Mid-run saving is outside the MVP.

## Project structure

- `src/spells.ts` contains the spell recipes and interaction rules.
- `src/gestures.ts` contains templates and the standalone recognizer.
- `src/game.ts` owns simulation, combat, run progression and discoveries.
- `src/view.ts` builds the Three.js arena and camera.
- `src/main.ts` connects input, menus, audio and the render loop.
- `src/style.css` styles the interface.
- `tests/` contains automated tests.
- `docs/mvp-development-plan.md` records the design and future playtest questions.

The MVP uses procedural low-poly geometry and synthesized audio. It targets desktop keyboard and mouse browsers. Actual frame rate depends on the device and browser. Rendering follows the display refresh rate, with a fixed-step simulation and interpolated movement.

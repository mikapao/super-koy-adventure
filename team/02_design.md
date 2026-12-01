# Design â€” M1 Foundation

Status: **Draft** (2026-12-02). Plan: `team/01_plan.md` (Gate 1 passed). Branch `milestone/m1-foundation`.
M1 goal: a playable grey-box magical forest with the real game structure, installable as an APK
built in the cloud, plus the web app on GitHub Pages.

## Repo layout (new, at the repo root; `proto/` stays untouched as reference)
```
package.json, vite.config.js (base "./"), index.html, capacitor.config.json
src/
  main.js              boot: title screen -> stage -> stage clear -> next stage
  core/engine.js       Babylon engine + scene + resize; quality settings (hardware scaling)
  core/loop.js         PURE fixed-step loop (1/120 s accumulator, max 24 steps, pendingJump) â€”
                       extracted from proto main.js so tests import the real code, not a copy
  core/input.js        keyboard + touch joystick/buttons + gamepad (from proto input.js)
  logic/controller.js  from proto (unchanged contract)
  logic/rail.js        from proto (+ interpolate point.y, Tester finding F3)
  logic/health.js      PURE hearts / invulnerability / respawn rules
  logic/shot.js        PURE shot cooldown + aim-assist target choice
  logic/enemy.js       PURE enemy state machine
  logic/progress.js    PURE unlocked-stage logic + storage adapter (localStorage)
  world/collision.js   from proto
  world/stage.js       builds a stage from JSON (pieces, theme, checkpoints, goal, enemies)
  world/pieces.js      grey-box piece builders (box, ramp, wall, checkpoint stone, portal)
  actors/mikoy.js      code-built chibi Mikoy + code animation (T09)
  actors/enemyBlob.js  placeholder enemy visual (T08)
  actors/bolt.js       magic shot visual
  ui/title.js, ui/hud.js, ui/stageClear.js, ui/touch.css
public/stages/forest.json
tests/                 node --test (*.mjs), import from src/
.github/workflows/build.yml
signing/debug.keystore  committed on purpose: same signature every build -> updates install over old app
```

## Screens and flow
1. **Title:** "Super Koy Adventure", big **Play** button (and gamepad A). Stage list shows 3 stages;
   forest unlocked, snow/candy shown locked (greyed, no text pressure). Tap-to-fullscreen + landscape here.
2. **Stage:** HUD top-left: 3 hearts (no score, no timer). Touch controls as in proto.
   Pause button top-right (big) -> Resume / Back to title.
3. **Stage clear:** reaching the portal: "Stage clear!" + Next (or Back to title). Unlocks the next stage
   and saves it. (Gems are added in M2.)

## Gameplay rules (from the plan)
- Hearts 3. Enemy touch: -1 heart, 1.5 s invulnerable (player blinks, enemies pass through).
- Fall below the stage kill-plane: -1 heart, respawn at the last checkpoint.
- Hearts reach 0: respawn at last checkpoint with 3 hearts. No game-over screen.
- Checkpoints: stone pillars; passing one lights it (colour change) and stores it. Respawn refills nothing
  except when hearts hit 0.
- Magic shot: button / gamepad B / keyboard J. Cooldown 0.3 s. Bolt speed 18 m/s, range 14 m, radius 0.3.
  **Aim assist:** pick the nearest alive enemy within 14 m and within 35Â° of Mikoy's facing; the bolt flies
  at it. No target -> straight ahead.
- Enemy (placeholder blob): states `idle -> wobble (0.6 s telegraph) -> hop toward player (if within 6 m,
  1.5 m/s) -> idle`; patrols between two points otherwise. 2 HP; a hit flashes it; 0 HP -> `poof`
  (shrink + sparkle, removed). Contact damages the player only in idle/wobble/hop states.

## Pure-logic contracts (tested by the Tester)
`core/loop.js`
- `createLoop({ fixedDt = 1/120, maxSteps = 24 })` -> loop
- `loop.frame(dt, input, stepFn)` -> number of steps run; carries `pendingJump` across frames; sets
  `input.jumpPressed` true for exactly one step per press.
`logic/health.js`
- `createHealth({ max = 3, invulnTime = 1.5 })`
- `hit(h, now)` -> `"hurt" | "ignored" | "depleted"` ; `fall(h, now)` -> `"respawn" | "depleted"`
- `isInvulnerable(h, now)`, `refill(h)`
`logic/shot.js`
- `createShooter({ cooldown = 0.3 })`, `tryShoot(s, now)` -> boolean
- `pickTarget(origin, facingYaw, enemies, { range = 14, coneDeg = 35 })` -> enemy | null
  (enemies: `{ id, x, y, z, alive }`; nearest by distance wins)
`logic/enemy.js`
- `createEnemy(def)`, `updateEnemy(e, dt, playerPos)` -> e ; `damageEnemy(e, n)` -> `"hit" | "defeated"`;
  `canHurt(e)` -> boolean
`logic/progress.js`
- `createProgress(storage)` (storage = `{ getItem, setItem }`), `isUnlocked(p, stageId)`,
  `completeStage(p, stageId)` (unlocks the next in `["forest","snow","candy"]`, saves)

## Stage JSON (`public/stages/*.json`)
```json
{ "id": "forest", "name": "Magical Forest",
  "theme": { "sky": ["#bfe3ff", "#fff3e0"], "ground": "#a8d5a2", "wall": "#7fae86", "fog": null },
  "spawn": {"x":0,"y":0,"z":0}, "killY": -10,
  "rail": [{"x":0,"z":-5}, ...],
  "pieces": [ {"type":"box","x":0,"y":-0.5,"z":20,"w":6,"h":1,"d":40}, {"type":"ramp", ...} ],
  "checkpoints": [{"x":0,"y":0,"z":0}, ...], "goal": {"x":0,"y":0,"z":240},
  "enemies": [ {"type":"blob","x":0,"z":60,"patrol":[{"x":-2,"z":60},{"x":2,"z":60}]} ],
  "animals": [], "props": [] }
```
Player tuning stays in `src/config.json` (copied from `proto/spec.json` player + camera blocks).

## Forest grey-box (about 3 minutes)
~250 m path, 5 checkpoints, 4-6 blob enemies on wide sections only, sections in order: warm-up run,
small gaps, step ups, a winding walled path (left and right bends), floating platforms over a pit,
an enemy meadow, a ramp climb, portal. Gaps <= 2 m, no jumps needing sprint in M1.

## Cloud build (`.github/workflows/build.yml`)
On push to `main` and `milestone/**`, and manual run:
1. `npm ci`, `node --test tests/`, `npm run build`
2. Web: deploy `dist/` to GitHub Pages (needs Pages enabled with "GitHub Actions" source).
3. Android: `npx cap add android`, set landscape + fullscreen in the manifest, `./gradlew assembleDebug`
   signed with `signing/debug.keystore`, upload the APK to a GitHub Release `build-<run number>`.
Repo is private: GitHub Pages on a private repo needs a paid plan â€” see Open question.

## Decided (owner, 2026-12-02): APK only for now
Repo stays private and free; no GitHub Pages in M1. The web app is added later, when an iPhone is in use.

## Former open question
- GitHub Pages for a **private** repo requires GitHub Pro/Team. Options: make the repo public, pay for
  Pro, or skip the web app until an iPhone is in use (APK only).

## Task list
| Task | What | Files | Model |
|---|---|---|---|
| T05 | Root project scaffold: move proto code into the new layout, `core/loop.js` extracted, rail y fix, same track loads from a stage JSON | root `package.json`, `vite.config.js`, `index.html`, `src/**`, `public/stages/proto.json` | Sonnet |
| T06 | Stage loader for the full JSON schema + forest grey-box stage | `src/world/**`, `public/stages/forest.json`, `src/main.js` | Sonnet |
| T07 | Health, checkpoints, respawn, HUD hearts, pause, title, stage clear, progress save | `src/logic/health.js`, `src/logic/progress.js`, `src/ui/**`, `src/main.js`, `index.html` | Sonnet |
| T08 | Magic shot + aim assist + placeholder blob enemy | `src/logic/shot.js`, `src/logic/enemy.js`, `src/actors/**`, `src/main.js`, `src/core/input.js` | Sonnet |
| T09 | Code-built chibi Mikoy + animations (idle, run, sprint, jump, fall, shoot, hurt) | `src/actors/mikoy.js`, `src/main.js` | Opus (art-heavy) |
| T10 | Capacitor + cloud build (APK release, Pages) + debug keystore | `capacitor.config.json`, `.github/workflows/build.yml`, `signing/**`, `package.json`, `scripts/**` | Sonnet |

## Decisions during the build
- 2026-12-02 (T05): accepted stage-JSON details: rail points `{x,y,z}` (y optional, default 0); ramps `{type:"ramp", from:{x,y,z}, to:{x,y,z}, w, h}`; checkpoints optional `radius` (3); goal optional `radius` (1.5) and `height` (2). `createWorld({player, pieces})`. `src/core/stats.js` added for `?stats`.
- 2026-12-02 (T06): ramps in collision.js only run along x (path turns at the meadow). Forest walk-through is ~1 min (259 m rail) instead of ~3 min — lengthen in M2 with art. Walls 0.8 m (camera passes over) — Mikoy can jump over them; kill plane catches it. **M2: add invisible taller collision walls on edges where falling feels unfair.**
- 2026-12-02 (T09): Mikoy reads small and dark from the game camera (7 m behind, sun from the front). **M2: move the camera closer (~5 m) and add a soft back/rim light.** Also guard mikoy.update() against NaN inputs.

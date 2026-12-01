# T09 test report

**Verdict:** PASS

Scope: `src/actors/mikoy.js` through a Babylon NullEngine scene in Node (API, states, frozen pose, triangle and material budgets, normals, feet on the ground, facing, long-run NaN check). Look, motion feel and the in-game screenshots are browser checks (see below).

Files added (test folder only): `tests/mikoy.test.mjs` (20 checks), `tests/babylon-node.mjs` (loader: installs the hook, silences the Babylon log, creates the NullEngine scene), `tests/babylon-resolve-hook.mjs` (resolve hook that retries Babylon deep imports with `.js`). No app code was changed.

## Commands run
```
npm test                                  (before the new tests: 272 pass)
node --test tests/mikoy.test.mjs
npm test
npm run build
node <scratchpad>\nan-probe.mjs           (one-off probe, not kept in tests/)
```
Scratchpad probe path: `C:\Users\IHSAND~1\AppData\Local\Temp\claude\273fec3e55f3b44c\c81d9f53-b178-43a9-8891-47890b05b94d\scratchpad\nan-probe.mjs`

## Results

Mikoy file: 20 of 20 pass. Full suite (`npm test`): 292 of 292 pass (272 existing, 20 new). Build: `vite build` succeeds.

| Check | Result |
|---|---|
| createMikoy returns root (TransformNode named `mikoy`), setState, update, meshes | pass |
| MIKOY_STATES is exactly idle, run, sprint, jump, fall, shoot, hurt, in order | pass |
| all 7 states accepted: each gives a pose that differs from every other (pairwise, 21 pairs, diff > 1e-3) | pass |
| unknown state names ignored (dance, empty, IDLE, Run, __proto__, toString, constructor, undefined, null, 42, {}): hurt timer and pose unchanged | pass |
| setState to the current state does not restart its timer | pass |
| `{pose}` freezes each of the 7 states: later setState calls and speed do not change any mesh world matrix (7 checks) | pass (7) |
| unknown pose name (`dance`) is not treated as frozen | pass |
| triangles: 47 meshes, 3,024 triangles (limit about 3.1k) | pass |
| materials: 6 distinct (cream, dark, glow, hair, pink, skin); every mesh has one | pass |
| smooth shading: every mesh has vertex normals | pass |
| lowest vertex at y = 0.0030 relative to root (on mikoy-toe) | pass |
| no state pushes a vertex below the ground by more than 1 cm (7 states, speed 0 and 0.8; lowest seen -0.0025 in idle) | pass |
| faces +Z: both eyes and the chest gem are in front of the root | pass |
| update(dt) over 36,000 seeded random frames (dt 0 to 0.1, some 0 and 1e9, speed 0 to 1.5, random states and bad names): no NaN or infinite world matrix or joint value | pass |

Observed values (from the run output): at rest the feet are at y = 0.003; during run at speed 0.8 the lowest point rises to y = 0.024 (the body bob lifts the feet), so no state sinks into the floor.

## Failures

None.

## Observations (not failures)

1. **Non-finite inputs poison the pose.** Probed in the scratchpad (not in tests/):
   - `update(0.016, NaN)` (speed01 NaN): world matrices not finite. Cause: `speed01 = Math.max(0, Math.min(1, speed01))` keeps NaN, and `cycle` becomes NaN.
   - `update(NaN, 0.5)` (dt NaN): world matrices not finite. Cause: `dt = Math.min(dt, 0.05)` keeps NaN.
   - `update(Infinity, 0.5)`: fine (clamped to 0.05).
   The acceptance criterion is about finite dt values over many frames, which passes. The game's own callers pass finite values, so this is a robustness gap, not a bug seen in play. A one-line guard (treat non-finite dt or speed as 0) would close it. Coder decision.
2. Babylon prints a "Null engine" banner for each scene. The test loader silences it (`Logger.LogLevels = Logger.NoneLogLevel`).
3. Node 23.5+ uses `module.registerHooks` (sync, used here). Older Node falls back to `module.register`, which prints a deprecation warning. The machine here runs Node v26.13.0.

## Not run

- **Mutation check (test sensitivity):** I did not break the code on purpose to confirm each check fails. I can't edit `src/`. The checks were confirmed to pass on the current code only.
- **Screenshots in `team/reports/T09-shots/`:** I did not open or review the PNGs. Visual checks are for the browser checklist.
- **In-game `?stats` triangle and draw-call numbers on the device:** not run here (no browser). The 47 meshes add 47 draw calls per frame; this is for the browser check.
- **`?pose=<state>` in the real page:** the test covers `createMikoy(scene, {pose})`. Reading the query string in `src/main.js` was not exercised (browser).
- **Controller yaw facing:** the test checks the root faces +Z. That the controller turns her to its movement direction in play is a browser check.

## For the user's browser checklist

1. Run `npm run dev`, open `?stage=forest` and check that Mikoy stands on the ground with her shadow under her feet (no floating, no sinking into the path).
2. Walk, sprint, jump, fall and shoot: do the poses read clearly from the game camera? Do the run and sprint look different?
3. Motion feel: is the idle breathing and hair sway gentle, not jittery? Are the squash on jump and landing soft? Is the blink occasional?
4. Hurt: does the flinch and squeezed eyes read as "ouch" without being alarming?
5. Shooting: does the arm and wand look like they are pointing where the magic bolt goes? Does the star pulse, not flash?
6. Facing: when you change direction, does she turn to face where she is going?
7. Open `?pose=idle`, `?pose=run`, `?pose=sprint`, `?pose=jump`, `?pose=fall`, `?pose=shoot`, `?pose=hurt` in the browser and check each one is frozen.
8. Look at `team/reports/T09-shots/front.png`, `side.png`, `run.png` and `in-game.png`: does she look like an original chibi magical girl (long dark brown hair, rabbit-ear hairband, pink and cream outfit, bow with star gem)?
9. Frame rate on the phone or tablet with `?stats` (47 meshes, 3,024 triangles).

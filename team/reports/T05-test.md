# T05 test report

**Verdict:** PASS

All 127 checks pass (90 repointed baseline checks with their original assertions, plus 37 new). `npm run build` exits 0. Nothing was checked in a browser.

## Commands run
```
cd "E:/Dev/project-hq/super-koy-adventure"
npm test                                  # before the edits: 90 run, 90 pass, 0 fail
npm run build                             # before the edits: built in ~2 s, exit 0
node --test tests/controller.test.mjs     # 32 pass, 0 fail
node --test tests/rail.test.mjs           # 19 pass, 0 fail
node --test tests/jump-fixed-step.test.mjs  # 8 pass, 0 fail
node --test tests/input.test.mjs          # 27 pass, 0 fail
node --test tests/stats.test.mjs          # 4 pass, 0 fail
node --test tests/loop.test.mjs           # 17 pass, 0 fail (new)
node --test tests/track-stage.test.mjs    # 11 pass, 0 fail (new)
node --test tests/rail-slope.test.mjs     # 9 pass, 0 fail (new)
npm test                                  # after the edits: 127 run, 127 pass, 0 fail, exit 0
npm run build                             # after the edits: built in 1.80 s, exit 0
```
Planted-bug check, run on scratch copies in the scratchpad folder, never in the project. Each copy had one line of `src/` removed or changed, and then `node --test tests/` was run on it:

| Planted bug | File | Failures |
|---|---|---|
| Accumulator not reset after the 24-step cap | `src/core/loop.js` | 3 |
| Press not stored in pendingJump (press lost on zero-step frames) | `src/core/loop.js` | 14 |
| Step cap removed | `src/core/loop.js` | 4 |
| `input.jumpPressed` not cleared after a step | `src/core/loop.js` | 3 |
| Rail y not interpolated (y = start point y) | `src/logic/rail.js` | 7 |

Every planted bug was caught, so the new tests do detect these faults.

## Changes made to the tests
- **Repointed at `src/`:** `controller.test.mjs` (`src/logic/controller.js`, `src/config.json`), `rail.test.mjs` (`src/logic/rail.js`; the proto rail is now read from `public/stages/proto.json` and converted to `[x, y, z]`, which matches `proto/spec.json` exactly), `input.test.mjs` (`src/core/input.js`), `stats.test.mjs` (`src/core/stats.js`). The `src/` copies are identical to the proto copies, so the original assertions run unchanged. All 90 pass.
- **`jump-fixed-step.test.mjs` rewritten:** the hand-copied frame loop is gone. Each frame now calls `createLoop().frame()` from `src/core/loop.js`, and physics uses `src/logic/controller.js` with `src/world/collision.js` fed the stage pieces. The 8 test names and the apex, frame-end, one-jump and stall assertions are the same. Two changes:
  - The main.js check now asserts that `main.js` imports `createLoop` from `./core/loop.js`, calls `loop.frame(dt, readInput(), physicsStep)`, and no longer contains `accumulator` or `pendingJump`. Its old constant-string checks no longer apply.
  - The comment "FAILS on the current code" on the 144/240 fps test was stale. That test passes now.
- **Proto-only tests:** the "control" test (no fixed step) is kept, but it steps physics directly, not through a copy of the loop. No proto-only test was dropped.
- **New `tests/loop.test.mjs`** (17): defaults; step count with the (input, fixedDt) call shape; leftover time carried across frames; a short frame gives 0 steps; cap of 24; cap reset (next frame gives 0, then 1, no backlog); cap reset on exactly 24 steps; custom fixedDt and maxSteps; press on a stepping frame seen only by the first step; press on a zero-step frame kept and fired on the first later step; one jump per press at 30, 60, 120, 144 and 240 fps; two presses give two jumps; a press pending while a second press arrives gives one jump.
- **New `tests/track-stage.test.mjs`** (11): stage JSON schema; piece geometry types; spawn equals checkpoint 0 and the kill plane is below every piece; the stage rail matches the proto rail; the 39 stage pieces match the 39 proto track parts in order; parity with the proto collision and controller over 2400 seeded random steps (positions equal within 1e-9, jumps equal, more than 10 jumps); standing at spawn settles to y = 0; walking on the start pad stays grounded at y = 0; a jump lands back on the pad; the ramp (-34,0,51.5) to (-42,2,51.5) is climbed and followed within 0.02 m, never below the floor; `createWorld` exposes move, groundedAt and groundHeight.
- **New `tests/rail-slope.test.mjs`** (9): `closestOnRail` interpolates point.y along a sloped segment (midpoint, quarter points, diagonal dx=3 dz=4 by horizontal arc length), ignores the player's y, uses the projection beside the slope, clamps past both ends, is continuous across a slope-to-flat joint, leaves flat rails at y = 0, and keeps the tangent horizontal.

## Results

| Check | Result |
|---|---|
| Baseline: controller (32), rail (19), input (27), stats (4), unchanged assertions after repoint | PASS (82/82) |
| Baseline: jump-fixed-step apex identical at 30, 60, 120 fps | PASS |
| Baseline: jump apex identical at 144 and 240 fps | PASS |
| Baseline: apex within 3 % of 1.6 m | PASS |
| Baseline: frame-end apex within 0.03 m at all 5 rates | PASS |
| Baseline: one jump per press at all 5 rates | PASS |
| Baseline: unfixed control spread > 0.02 m | PASS |
| Baseline: 0.25 s stall gives 24 steps then resets | PASS |
| Baseline: main.js uses the shared loop, no accumulator or pendingJump left | PASS |
| Loop: defaults 1/120 and 24 | PASS |
| Loop: step count, step call shape (input, 1/120) | PASS |
| Loop: leftover time carried (14 steps from 10 x 0.0123 s) | PASS |
| Loop: short frame gives 0 steps | PASS |
| Loop: cap is 24 steps | PASS |
| Loop: cap reset, next frames give 0 then 1 | PASS |
| Loop: cap reset when exactly 24 steps | PASS |
| Loop: custom fixedDt and maxSteps | PASS |
| Loop: press on a stepping frame, first step only | PASS |
| Loop: press on zero-step frame kept, fires on a later first step | PASS |
| Loop: one jump per press at 30, 60, 120, 144, 240 fps | PASS (5 checks) |
| Loop: two presses give two jumps | PASS |
| Loop: press pending plus second press gives one jump | PASS |
| Rail slope: midpoint y = 1 on rise 2 over run 10 | PASS |
| Rail slope: quarter-point y values | PASS |
| Rail slope: y ignores the player's y | PASS |
| Rail slope: projection beside the slope | PASS |
| Rail slope: clamps past both ends | PASS |
| Rail slope: diagonal run interpolates by horizontal arc length (y = 2) | PASS |
| Rail slope: continuous across slope-to-flat joint | PASS |
| Rail slope: flat rail still y = 0 | PASS |
| Rail slope: tangent horizontal on slope | PASS |
| Stage: proto.json has the fields the loader needs | PASS |
| Stage: every piece is a box or ramp with numeric geometry | PASS |
| Stage: spawn equals checkpoint 0; kill plane below all pieces | PASS |
| Stage: stage rail equals proto rail (converted) | PASS |
| Stage: 39 converted pieces equal the 39 proto track parts in order | PASS |
| Stage parity: proto and src identical for 2400 random steps (jumps > 10) | PASS |
| Stage: standing at spawn settles at y = 0, grounded | PASS |
| Stage: walking on the start pad, never below the pad, always grounded | PASS |
| Stage: jump lands back on the pad, exactly one jump | PASS |
| Stage: ramp climbed, follows the slope within 0.02 m, never below the floor | PASS |
| Stage: createWorld returns move, groundedAt, groundHeight | PASS |

## Failures
None in the final run.

Before the edits the proto-dependent suite passed (90/90), and the first run of the new tests also passed. A first-run pass proves nothing by itself, which is why the planted-bug check was run.

## Observations (not failures)
1. **`closestOnRail` throws on a rail with fewer than two distinct points.** Probe: `closestOnRail([[0,0,0]], {x:1,y:0,z:1})` and `closestOnRail([[0,0,0],[0,0,0]], ...)` both throw `Cannot read properties of null (reading 't')` (`src/logic/rail.js`, `best` is null when there are no segments). Stage data always has a valid rail, so no test covers this and nothing currently triggers it. Worth a guard if rails ever come from user input.
2. **`railPointAt` (used by `cameraTarget`) does not interpolate y.** It returns `y: s.a[1]`. `cameraTarget` only reads x and z from those points and takes y from the player, so the camera is not affected today. The only y-interpolation is in `closestOnRail`, as the task asked.
3. **`proto/` is still imported** by one file, `tests/track-stage.test.mjs`, for the parity check (marked in the file). Remove that import when `proto/` is deleted.

## Not run
- **Browser run and `npm run dev`:** the task is logic only. Not run.
- **`src/main.js` boot, respawn, checkpoints and the goal check:** `main.js` imports Babylon and touches the DOM, so Node cannot load it. Its `physicsStep` respawn, checkpoint and goal lines are not exercised by any test. The track-stage tests reproduce the controller and world step order from `physicsStep` but not those lines.
- **`buildStage` in `src/world/stage.js`:** imports Babylon through `pieces.js`. The rail conversion it does is repeated in the test, so a change to `stage.js` would not be caught.
- **`?stage=proto` fetch and `?stats` overlay:** need a browser. `stats.js` itself is covered by its existing unit test.
- **Keyboard, touch and gamepad on a real device:** `input.test.mjs` uses stubbed globals, as before. Not run on hardware.

## For the user's browser checklist
- Run `npm run dev`, open the Network URL with `?stage=proto` on the tablet. The track loads and the pieces look like the proto.
- Walk the track: start pad, the gap at z about 16 to 18 (jump it), the step ups, the ramps around x -34 to -54, the goal flag at x -58. Confirm the goal shows "finished" as it did in the proto.
- Fall off a ledge: Mikoy respawns at the last checkpoint.
- Keyboard (WASD / arrows, Space), touch stick and buttons, gamepad: each moves and jumps as in the proto.
- `?stats` shows the fps overlay.
- The camera does not clip into walls on the winding corridor near x -2 to -13, z 48 to 55.
- Rapid double-tap jumps on a 120 Hz or 144 Hz screen give one jump per press (no lost jumps).

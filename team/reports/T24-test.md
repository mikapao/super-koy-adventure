# T24 test report (rework run)

**Verdict:** PASS

Rework run after the Commander's spawn-facing fix (`faceAlongRail()` in `src/main.js`). The earlier FAIL (Mikoy starting 90 degrees off the rail on m2a-test) is fixed and no longer fails. All T24 acceptance checks pass, `npm test` exits 0 and `npm run build` exits 0.

## Commands run

```
node --test tests/chunks.test.mjs     (18 tests, 18 pass)
npm test                              (exit 0: 540 tests, 539 pass, 0 fail, 1 todo)
npm run build                         (exit 0, built in 3.67s)
```

Earlier run (before the fix), for the record: `node --test tests/chunks.test.mjs` gave 17 tests, 16 pass, 1 fail (the m2a-test spawn facing). `npm test` exited 1 on that check.

Changes to `tests/chunks.test.mjs` in this rework (tests only, no app code):
- Removed the old source pin ("startStage still sets yaw = 0 and does not read start.yaw"). It no longer matches the fixed code.
- Added a source check: `startStage()` calls `faceAlongRail();` right after `respawn(-1);`.
- Added a source check: `faceAlongRail()` reads `closestOnRail(stage.rail, pos).tangent` and sets `yaw = atan2(t.x, t.z)`.
- Changed the three per-stage checks (forest, sections-demo, m2a-test). Each computes the yaw `faceAlongRail()` would give from the stage's spawn (rail tangent at the spawn, then `atan2(x, z)`) and compares it with the rail start (direction of the first non-degenerate rail segment, computed without `closestOnRail`).

## Results

| Check | Result |
|---|---|
| planChunks m2a-test: chunk i covers [40i, 40(i+1)) m, count = ceil(length / 40) (142 chunks over 5642.1 m) | PASS |
| planChunks m2a-test: no seam or barrier piece in any chunk (180 hidden pieces skipped) | PASS |
| planChunks m2a-test: every drawable piece in exactly one chunk (1502 pieces; 39 long boxes sliced, slice area kept) | PASS |
| planChunks m2a-test: each piece sits in chunk floor(t/40) of its own rail distance t, last chunk clamps | PASS |
| planChunks synthetic: 40 m boundary goes to chunk 1, barrier and seam skipped, far piece clamps to last chunk | PASS |
| planChunks synthetic: a 100 m box (x 50..150) is sliced into one slice per chunk it crosses (chunks 1, 2, 3) | PASS |
| createChunks walk on m2a-test (forward then back, 23.7 m steps, 478 visits): at most 5 enabled (max 5) | PASS |
| createChunks walk: exactly the chunks overlapping +-80 m of Mikoy are enabled, at every visit | PASS |
| createChunks walk: chunks 80-120 m away stay built but disabled; re-entry re-enables the same mesh (no rebuild) | PASS |
| createChunks walk: chunks beyond 120 m are disposed (largest kept gap 120.0 m) | PASS |
| createChunks counts() matches the scene's enabled and built chunk meshes at every visit; dispose() removes all stage chunk meshes | PASS |
| assembleStage m2a-test: 5 checkpoints, goal set, theme forest | PASS |
| buildStage m2a-test: 5 checkpoints, all 1682 pieces kept for collision, 142 chunks, active chunks at spawn between 1 and 5 | PASS |
| main.js startStage(): calls faceAlongRail() right after respawn(-1) (source check) | PASS |
| main.js faceAlongRail(): yaw from the rail tangent at the player's position (source check) | PASS |
| Spawn facing forest: faceAlongRail yaw 0.0 deg, rail start 0.0 deg, difference 0.00 deg | PASS |
| Spawn facing sections-demo: faceAlongRail yaw 0.0 deg, rail start 0.0 deg, difference 0.00 deg | PASS |
| Spawn facing m2a-test: faceAlongRail yaw 90.0 deg, rail start 90.0 deg, difference 0.00 deg | PASS |

## Measured numbers (NullEngine, not a browser)

Chunk meshes via `buildStage` on m2a-test, sampled every 25 m of rail, from the `NullEngine` scene (before the rework, unchanged by it):

- Enabled meshes (chunk meshes plus checkpoint and goal meshes; a draw-call proxy, no frustum culling): avg 27.9, max 30
- Enabled triangles (index count / 3 of all enabled meshes, no frustum culling): avg 2556, max 2874

These are not comparable with the Coder's T23 figures (415 avg, 876 max triangles), which were measured differently. The real `?stats` draw-call and active-triangle numbers in the browser were not run.

## Failures

None in this run.

Previous failure, now fixed: spawn facing on m2a-test. Mikoy started with yaw 0 (facing +z) while the rail starts along +x (90 degrees). The Commander's fix calls `faceAlongRail()` after `respawn(-1)` in `startStage()` (`src/main.js` around lines 195-196). The new check reproduces the same yaw from the spawn and matches the rail start on all three stages.

## Notes on the tests

- The spawn facing checks in `tests/chunks.test.mjs` are source-and-maths checks. `src/main.js` imports Babylon and the DOM, so it cannot be run under Node. The maths is the same as `faceAlongRail()`, but the code in `main.js` itself was not run.
- Earlier correction (before the fix): a synthetic slicing expectation was wrong and was corrected. The planner was right.
- `dispose()` is asserted for all stage chunk meshes in the scene. `stage.dispose()` is called in the buildStage test but its result is not checked.

## Not run

- `?stats` draw calls and active triangles in a real browser: needs a browser (the numbers above are NullEngine counts).
- Role colours and turned-ramp look inside the chunk meshes: the chunk build goes through the same `buildPiece` callback, but no test checks the colours or the turned-ramp geometry. The chunk geometry tests used `pieces.js` `buildPiece`, not the turned-ramp path in `stage.js`.
- Visual pop-in at the 80 m edge on forest (no fog): browser only; the Coder noted it as known.
- Frame time and stutter when chunks build: needs a browser.
- Actually running `faceAlongRail()` in the browser: the check is source plus maths; Mikoy's visible facing needs a browser.

## Pre-existing items (not from this task)

- `tests/barrier.test.mjs`: a known-limitation todo (one 60 m move tunnels past the wall). It is marked todo, so it does not fail `npm test`.

## For the user's browser checklist

- On `?stage=m2a-test`, Mikoy starts facing along the path (+x), not sideways.
- On `?stage=forest` and `?stage=sections-demo`, she still starts facing along the path (+z).
- A fall with hearts left returns her to safe ground facing along the rail (the same `faceAlongRail()` helper).
- Forest pop-in at the far edge of view (about 80 m, no fog).
- No stutter while chunks build on a sprint along m2a-test.
- Stone and turned ramps (rampUp/rampDown) look the right colour and angle.
- `?stats` on m2a-test: draw calls and triangles stay near the forest numbers.

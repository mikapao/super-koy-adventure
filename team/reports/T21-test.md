# T21 test report

**Verdict:** PASS

## Commands run
```
node --test tests/safe-ground.test.mjs
node --test tests/collision-distance.test.mjs
node --test tests/safe-ground-fall.test.mjs
npm test
```
Also used a scratch script (outside the project, in the session scratchpad) to trace the forest walk-off frame by frame, to confirm where the fall starts. It was read-only: it printed the trace and changed nothing in the project.

## Results

Totals for `npm test`: 351 tests, 351 pass, 0 fail, exit 0. Baseline before T21 was 316 pass. New: 14 + 20 + 1 = 35.

| Check | Result |
|---|---|
| **safeGround.js** | |
| MIN_EDGE is 0.6 and SAMPLE_EVERY is 0.25 | pass |
| safePoint is null before any sample | pass |
| Edge 0.59 m, 0.1 m and 0 m are ignored | pass |
| Edge exactly 0.6 m is accepted (boundary) | pass |
| NaN edge distance is ignored | pass |
| A rejected sample does not start the 0.25 s timer | pass |
| onMoving true is ignored even with a safe edge | pass |
| A moving-platform rejection does not block a later ground sample | pass |
| Samples 0.2 s and 0.249 s apart are ignored | pass |
| A sample exactly 0.25 s after the last one is accepted | pass |
| Latest valid sample wins | pass |
| safePoint returns a copy (input and output mutations do not leak) | pass |
| safePoint keeps only x, y, z | pass |
| resetSafeGround clears the point and the timer, and returns the store | pass |
| **collision.js distanceToEdge** | |
| Centre of a 6 m block is 3 m (half width) | pass |
| Centre of a 2 m by 4 m block is 1 m (smaller half size) | pass |
| 2.8 m in from the +x edge gives 0.2 m | pass |
| -2.9 m on the z axis gives 0.1 m | pass |
| On the edge gives 0 | pass |
| Off any piece gives 0 (far on x, beyond z) | pass |
| No pieces gives 0 | pass |
| Feet 0.25 m above the top count; 0.5 m above do not | pass |
| Piece 0.25 m below the feet is ignored | pass |
| Wall (top 0.8 m) does not count when standing on the floor | pass |
| Higher neighbouring piece is ignored when standing on the lower one | pass |
| Abutting same-height pieces: the seam counts as an edge | pass |
| Overlapping same-height pieces: best (largest) distance wins | pass |
| Ramp centre is 2 m from its long sides | pass |
| Ramp near a long side returns the gap (0.1 m, 0.5 m) | pass |
| Ramp ends are not counted (near low and high end gives 2 m) | pass |
| Feet not on the slope surface give 0 | pass |
| Ramp outside its x range gives 0 | pass |
| Ramp running high to low gives the same answers | pass |
| distanceToEdge does not modify the position passed in | pass |
| **Forest simulation (tests/safe-ground-fall.test.mjs)** | |
| Walk from spawn (+z), sample as main.js does, step off the open end of the first block (z = 36), fall below killY | pass |
| Trace confirms: leaves the ground at z = 36.38, falls straight down, no landing on the next block, killY reached at z = 38.75 | pass (scratch trace) |
| A safe point is stored before the ledge | pass |
| Safe point is grounded, on a walkable surface (groundHeight = y) | pass |
| Safe point is >= 0.6 m from an edge (distanceToEdge) | pass |
| Safe point z <= 35.4 (0.6 m short of the z = 36 edge) | pass |
| Safe point is recent: z >= 35.4 - 1.25 (one 0.25 s sample at 4 m/s is about 1 m) | pass |
| Respawn: fall() gives "respawn" and 3 hearts become 2 | pass |
| Rail tangent at the safe point is +z (facing along the rail) | pass |
| Invulnerable right after respawn | pass |
| Standing still 2 s: never below killY, never sinks below the point, never rises off it | pass (y range 0.0000 to 0.0438, the 0.05 m settle) |
| Standing still: grounded on every step after the 0.2 s settle | pass |
| Standing still: y settles within 1e-3 of the safe point, no drift in x or z | pass |
| No extra heart lost while standing | pass |

## Failures

None.

## Changes to tests

None to existing tests. Three new files:
- `tests/safe-ground.test.mjs` (14 tests)
- `tests/collision-distance.test.mjs` (20 tests)
- `tests/safe-ground-fall.test.mjs` (1 test, with about 25 asserts)

No app code was edited.

## Notes for the Commander (not failures)

1. **Fall check uses the mesh centre, not the feet.** `src/main.js` line ~364 is `if (player.position.y < stage.killY)`. `player.position.y` is `pos.y + half` (half = 0.6 m, from `config.json` height 1.2). So the fall fires when the feet are 0.6 m below killY (about -10.6 on forest, feet observed at -10.79). The brief says "fall below killY". This is a small offset. The simulation mirrors main.js, so it does not hide it. Decide whether the offset is wanted.
2. **The 0.6 m edge is measured from the body centre.** The player radius is 0.35 m, so the body's outer edge can be 0.25 m from the edge at a safe point. This matches the task's definition ("pos" based), but the owner may want the feet footprint counted.
3. **Not covered by a test:** the no-safe-point fallback (safePoint null, so main.js uses the checkpoint). main.js cannot be imported in Node, so this path is only covered by reading the code.

## Not run

- `npm run build`: not part of this job (the Coder reports it green). Not run by the Tester.
- The live respawn in `src/main.js` (`applyHealthResult` and `respawnAt`, including the yaw set from the rail tangent): main.js needs Babylon and a browser. The simulation repeats those steps using the same logic modules, but it does not run main.js itself.
- Moving platforms: `onMoving` is always false (no moving platforms exist yet), so only the unit test for the flag is covered.

## For the user's browser checklist

- Walk off the open end of the first block on the forest stage (z about 36, the edge after the wide start pad). Check the character falls, loses one heart, and reappears on the floor about 0.6 m before the edge, facing forward along the path.
- Check the blink happens after respawn (1.5 s invulnerability) and that the character does not fall again straight away.
- Check the character stands still on the respawn spot and does not slide off.
- Lose all three hearts by falling three times. The character should come back at the checkpoint with full hearts.

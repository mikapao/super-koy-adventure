# T35-test: earth & grass path, natural edging, ground follows the path (rework run, attempt 2)

**Verdict:** PASS (all checks pass; `npm test` 0 fail; `npm run build` passes)

## Commands run
```
npm test
npm run build
node --test tests/t35-natural-path.test.mjs
```
Earlier runs (attempt 1, same session): `node --test tests/chunks.test.mjs tests/ground-layers.test.mjs` (49 pass, 0 fail, after the chunks change).

## Results

Totals: `npm test` 888 tests, 886 pass, 0 fail, 1 skipped, 1 todo. Before T35 the suite had 863 tests, 860 pass, 0 fail, 3 todo.
- The two T35 todos in `tests/ground-layers.test.mjs` now pass (todo 3 to 1). The remaining todo is the `barrier` known limitation (tunnelling), unchanged.
- The skip is `m2b-demo: bridge ribbons dip on purpose`: that stage has no bridge ribbons (checked: 5 ribbons, 0 bridges).

| Check | Result |
|---|---|
| m2a-test: edging only along closed edges (no open edge, no walkable ground 0.45 m outside) | PASS (was FAIL, 74 messages, in attempt 1) |
| m2a-test: open edges and walkable neighbours exist (test not vacuous) | PASS |
| m2b-demo: edging only along closed edges | PASS (was FAIL, 8 messages) |
| m2b-demo: open edges and walkable neighbours exist | PASS |
| sections-demo: edging only along closed edges | PASS (was FAIL, 12 messages) |
| sections-demo: open edges and walkable neighbours exist | PASS |
| all stages: open edges and walkable neighbours present | PASS |
| m2a-test: deep earth end face only where nothing walkable continues | PASS |
| m2b-demo: same | PASS |
| sections-demo: same | PASS |
| all stages: both capped and uncapped ribbon ends present | PASS |
| stoneGeometry: top rim never closer than the disc radius (88 discs: 76 from stages, 12 synthetic) | PASS |
| scatterDecor m2a-test: no item on a ribbon (side included), disc or obox, 3 seeds | PASS |
| scatterDecor m2b-demo: same | PASS |
| scatterDecor sections-demo: same | PASS |
| scatterDecor synthetic (main path, side path, side branch, 2 discs, 1 obox): same | PASS |
| m2a-test: ground within 2 m below the surface along NON-bridge ribbons (centre, 0.9 hw, edge + 0.5, + 1.5 m) | PASS |
| m2b-demo: same | PASS |
| sections-demo: same | PASS |
| m2a-test: bridge ground dips on purpose (deeper than normal ribbons, at least BRIDGE_DROP, above killY) | PASS (bridges 1.94 m deep vs normal 1.49 m; no sample at or below killY -8) |
| m2b-demo: bridge dip | SKIPPED (no bridge ribbons in this stage) |
| sections-demo: bridge dip | PASS (bridges 1.64 m vs normal 1.50 m; margin only 0.14 m, see note below) |
| buildTrailTexture: 256 x 512, opaque, cached, not flat | PASS (71 distinct colours) |
| buildTrailTexture: earth in the middle, grass toward the edges | PASS (middle r 203 g 169; u 0.22 r 82 g 196) |
| buildStoneTexture: 128 x 128, opaque, cached, varied | PASS |
| `tests/ground-layers.test.mjs`: ribbon banks 0.5 m past edge within 2 m (was a T35 todo, now a normal test) | PASS (m2a-test, m2b-demo) |
| `tests/ground-layers.test.mjs`: the other tests of the file | PASS |
| `tests/chunks.test.mjs`: all 49 checks, fed by `chunks.js ribbonParts` | PASS |
| `npm run build` | PASS (built in 4.83 s) |

## Failures
None in this run.

## Changes made to the tests since attempt 1, and why
1. **Edging checks** (`tests/t35-natural-path.test.mjs`): unchanged. They now pass against the Coder's rework of `src/world/decor/edging.js` (`edgingLayout`), which fixed the overhang at element ends. The attempt 1 failures (81 violating samples, all within 0.3 m of an element end) no longer occur.
2. **Ground along ribbons**: the strict "within 2 m" check now skips ribbons with `bridge` set (Commander decision: the bridge dip is by design). All other ribbons stay strict and pass in all three stages.
3. **New bridge test** (per stage with bridges): asserts the bridge dip is present. Check: the mean depth of ground under the centre line is greater for bridge ribbons than for normal ribbons, the mean is at least `GROUND.BRIDGE_DROP` (1.4 m), and no bridge ground sample is at or below `killY`.
   - **Disclosure:** my first draft required the bridge mean to beat the normal mean by 0.5 m. It failed (m2a-test 1.94 vs 1.49, a 0.45 m gap; sections-demo 1.64 vs 1.50). That margin was my own number, not from the spec, so I replaced it with the strict comparison plus the designed BRIDGE_DROP floor. Be aware that on sections-demo the dip is only 0.14 m deeper than normal, so that stage shows the dip only weakly.

## Not run
- **`?stats` draw calls and triangles, and screenshots:** need a headless browser. The Coder reported 73 to 76 draw calls on m2b-demo; not verified here.
- **Oriented boxes (stairs) in ground and edging:** no shipped stage uses `obox`. Scatter is tested with a synthetic obox only.
- **Snow and candy trail colours:** no v2 snow or candy stage exists.
- **Real-device fps:** outside a logic test.
- **Mover docks and gap-end caps in live play:** tested on stage ribbons, not in play.
- **m2b-demo bridge dip:** skipped, since that stage has no bridges.

## For the user's browser checklist
- Bridges (m2a-test, the first bridge at rail distance about 203 m, x 199 to 221, z 0): does the ground under and beside the planks look right at the designed dip?
- Open side mouths (m2b-demo, ribbon starting at x 13.5, z 60; openings at arc length 40.6 to 43.6 and 51.6 to 54.6 m): do logs, rocks and hedges now stop cleanly at the opening?
- A stepping-stone run and a gap end: the deep earth face should read as a cliff, not a flat wall.
- Earth and grass colours on the trail, and the stone texture on the stones, on a phone or desktop.

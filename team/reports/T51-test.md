# T51-test: Rivers in the gaps (2D water)

**Verdict:** FAIL

One check fails: the water texture is not seamless across its left-right wrap. Everything else in T51 passes. `npm test` is not green: 1045 run, 1042 pass, 1 fail, 1 skipped (m2b-demo bridge check, no bridge in that stage), 1 todo (barrier known limitation, pre-existing).

## Commands run

```
npm test
node --test tests/t51-water.test.mjs
node --test tests/t35-natural-path.test.mjs
```

Diagnostic only (not part of the suite): a scratch copy of `src/world/textures/water.js` in the scratchpad with the noise cell changed from 24 to 32, measured with the same seam profile. The app file was not touched.

## Results

Counts are from the last full `npm test` run (log in the scratchpad: `npmtest.log`).

| Check | Result |
|---|---|
| **tests/t51-water.test.mjs (new, 10 checks)** | |
| Water texture is 256 x 256 RGBA, every alpha 255, Uint8Array | pass |
| Colours finite and inside the palette hull (no NaN, no black pixels), more than 50 distinct colours (533 measured) | pass |
| Soft blues (mean r 81, g 162, b 217), brightest pixel below the foam colour | pass |
| **Seamless both ways** (wrap step no bigger than 1.5 x interior step + 1) | **FAIL (horizontal)** |
| Cached per colours; other palette gives another texture; tile 10 m | pass |
| m2a-test: height().water 5 m below the rail, above killY; gap strips 0.5 m (narrow) / 5 m (wide) below; bakeWater finite; no quad at walkable water height | pass (12578 rail samples, 892 gap points, 2474 quads) |
| m2b-demo: same checks | pass (378 samples, 29 gap points, 78 quads) |
| sections-demo: same checks | pass (571 samples, 47 gap points, 127 quads) |
| Constants: WATER_DROP 5, NARROW_DROP 0.5 | pass |
| Synthetic slots (1.6 m narrow, 6 m wide, path at y 2): river at 1.5 and -3, geometry finite | pass |
| **tests/t35-natural-path.test.mjs (updated)** | |
| Edging checks (3 stages + summary) | pass, unchanged |
| End faces, per stage: cap bottom at CAP_DEPTH (14 m), or NARROW_CAP_DEPTH (0.9 m) where walkable ground returns within NARROW_GAP beyond the end; banks deeper than 2.6 m only near a deep end; banks near a narrow end between 0.9 and 2.6 m | pass (m2a-test, m2b-demo, sections-demo) |
| Synthetic slots: 1.6 m gap gives a 0.9 m end face, 6 m gap gives 14 m | pass |
| Summary: capped, open and narrow ends all present (207 capped, 121 open, 184 narrow across stages) | pass |
| Other T35 checks (scatter, ground along ribbons, bridges, textures) | pass, unchanged |
| **tests/chunks.test.mjs** | |
| buildStage m2a-test: enabled meshes peak below 66 (was below 60) | pass (peak 61, avg 56.9) |
| Other chunk checks | pass, unchanged |

## Failures

### 1. Water texture is not seamless horizontally (`tests/t51-water.test.mjs`, "water texture: seamless in both directions")

- **What I did:** measured the mean channel step between each column and the next, at the wrap (column 255 to column 0), against the mean step inside the tile.
- **Expected:** wrap step no bigger than 1.5 x interior step + 1 (interior mean 0.56, so the limit is 1.84).
- **Happened:** horizontal wrap step 4.40, the largest step anywhere in the tile (interior maximum 1.24). Vertical wrap 1.60 against an interior mean of 1.43, within the limit.
- **Cause:** `src/world/textures/water.js` line 26 uses `nz(x, y, 24, 212)`, and `nz` passes `W / cell` = 256 / 24 = 10.67 as the wrap period. `vnoise` in `src/world/textures/trail.js` wraps the lattice at that period, so lattice index 11 folds to 0.33 and the noise does not repeat at the tile edge. The other noise cells (64, 8, 32) divide 256 exactly and are fine.
- **Evidence:** in a scratch copy with cell 24 changed to 32, the horizontal wrap step is 0.67 against an interior mean of 0.55, and the vertical is 0.78.
- **Suggested fix (for the Coder, not applied):** change `nz(x, y, 24, 212)` to a cell that divides 256 (16 or 32), then re-run this test.

## Test changes made in this task

1. **`tests/chunks.test.mjs` line 314:** enabled-mesh budget raised from `< 60` to `< 66`. Reason: each chunk now has one river mesh (empty when the chunk has no ravine), as the Coder's notes say. The check is still strict. Measured peak is 61.
2. **`tests/t35-natural-path.test.mjs`, end faces and banks:** the old check pinned every cap bottom to CAP_DEPTH (14 m) and banks to 2.6 m. It is now: cap bottom is NARROW_CAP_DEPTH where walkable ground returns within NARROW_GAP (2.4 m) beyond the end (oracle written in the test, probing every 0.4 m to 2.4 m), otherwise CAP_DEPTH. Banks near a deep end may still deepen as before. Banks near a narrow end must sit between NARROW_CAP_DEPTH and BANK.DROP. Added a synthetic 1.6 m / 6 m pair so both depths are checked whatever the stages contain. The old check had been right for deep ends, so nothing was loosened for them.
3. **`tests/t51-water.test.mjs` (new):** the first version of the "no water quad on walkable ground" check tested whether the quad centre was under the path at the rail height. That was the wrong test. A cell straddling a path end has its centre under the path, and the path floor (about 2 m above the water) hides that part. It flagged 522 quads on m2a-test. The check now tests whether the water height is walkable at the centre and at every corner, which is what "sits on" means here. The count of quads under the path (522, 3, 25 and 6 in the synthetic case) is reported as information.

## Not run

- **Browser rendering** (river look, scrolling, glints, flashing, respawn on falling in, screenshots): needs a person in a browser, see the checklist below.
- **`src/world/decor/index.js` mesh and material wiring** (one water mesh per chunk, one material, shader warm-up, draw calls): needs Babylon in the browser or a NullEngine decor build. The mesh budget is covered in `chunks.test.mjs` only. Shader links were measured by the Coder with `drive.mjs` (T49 tools), not re-run here.
- **Snow and candy water colours:** the theme `water` colours are not set, so only the forest default is tested.
- **Finite-colour check limit:** the texture is returned as a Uint8Array, so a NaN has already become 0 by the time the test sees it. The test catches that because 0 is below every palette channel, not because it sees the NaN.
- **Frame rate on a phone:** not measured.

## For the user's browser checklist

- After the texture fix, look at a stepping-stone run and a wide gap: the water reads as blue water with soft ripples and small glints, not flat paint.
- Narrow 1.2-2.4 m gaps: a blue strip shows at the foot of the far wall. Check it is visible from the normal camera while walking up to the gap.
- The water moves slowly (one tile in about 50-80 s). It does not flash or shimmer.
- Falling in: Mikoy sinks out of sight and the normal fall respawn happens. No swimming, no splash.
- No frame-rate dip on the phone when crossing a gap.

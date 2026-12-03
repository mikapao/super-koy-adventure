# T31-test: Forest decor (scatter.js, models.js)

**Verdict:** PASS

Tester: Logic Tester (Haiku 5.5). Test file: `E:\Dev\project-hq\super-koy-adventure\tests\decor.test.mjs` (new, 29 checks). Scope: logic only. Visuals and `?stats` numbers are not covered here (see Not run).

## Commands run
```
node --test tests/decor.test.mjs
npm test
npm run build
```
Also run once, as a throwaway probe outside the project (scratchpad), to read the real numbers before choosing the caps: `node <scratchpad>\probe.mjs` (no project file changed).

## Results

`tests/decor.test.mjs` (run 2, after the fix in "Failures"): 29 pass, 0 fail.

Each check below runs for `forest`, `m2b-demo` and `m2a-test` (assembled with `assembleStage`, rail mapped as `stage.js` does), except the last two rows:

| Check | forest | m2b-demo | m2a-test |
|---|---|---|---|
| Produces trees, knolls, mushrooms, flowers; finite positions, scale, yaw; t inside rail | pass | pass | pass |
| No item on or near walkable floor (isOnPath, reach: canopy*scale / r*1.06 / 0.3; barrier and seam pieces excluded) | pass | pass | pass |
| Same seed gives same items; seed 2 differs | pass | pass | pass |
| Density 0 and -1 give no items; density 2 clearly more than 0.5 | pass | pass | pass |
| Trunks keep minimum gap (pairwise, TREE_GAP/2 x (s1+s2)) | pass | pass | pass |
| Natural spacing: grove-spacing CV > 0.3 and tree-spacing CV > 0.3; groves and glades exist; near (<8 m), mid (12-20 m) and far (>=20 m) trees | pass | pass | pass |
| Varied yaw (every tree distinct), scale range > 0.5, all 3 species, trees in each third of the rail | pass | pass | pass |
| Mushrooms within 2 m of a tree >= 50%; flowers with a neighbour within 2 m >= 50% | pass | pass | pass |
| bakeChunk per 40 m chunk: whole triangles, normals and colours sized right, all values finite, solid+glow <= 40,000 | pass | pass | pass |

Plus 2 checks without a stage: `decorTemplate` builds every kind and variant with finite geometry and throws on an unknown kind (pass); `scatterDecor` with an empty rail or a one-point rail returns no items without throwing (pass).

Measured values (probe, seed 1, density 1; these are the numbers behind the checks):

| Stage | Trees | Knolls | Groves / glades | Grove-spacing CV | Tree-spacing CV | Tree distance from path | Mushrooms near a tree | Max tris per chunk (solid / glow) | Items at density 0.5 / 2 | Scatter time |
|---|---|---|---|---|---|---|---|---|---|---|
| forest | 96 | 36 | 26 / 3 | 0.99 | 1.95 | 7.5-49.8 m | 61 of 75 | 6,862 / 4,348 (7 chunks) | 144 / 625 | 15 ms |
| m2b-demo | 39 | 19 | 9 / 5 | 0.80 | 2.08 | 7.6-46.2 m | 28 of 31 | 5,684 / 4,058 (4 chunks) | 93 / 363 | 2 ms |
| m2a-test | 2,207 | 896 | 593 / 151 | 0.78 | 1.62 | 6.7-49.8 m | 1,375 of 1,698 | 9,173 / 7,188 (142 chunks) | 3,970 / 15,832 | 71 ms |

Full `npm test`: exit 0. `tests 728, pass 727, fail 0, todo 1`. The one todo is the existing `barrier.test.mjs` "KNOWN LIMITATION - tunnelling" entry (it is marked todo, so it does not count as a failure). Previous count was 698 pass, so the 29 new checks add exactly 29 passes.

`npm run build`: built (vite, `built in 6.52s`), `dist/` written, no errors or warnings shown.

## Failures

Both failures were in my first run of the new file. The app code was not at fault.

1. **"every tree has its own turn"** (forest and m2a-test). What I did: checked yaw values rounded with `toFixed(3)` for uniqueness. Expected: every tree distinct. Happened: 95 of 96 (forest) and 1,847 of 2,207 (m2a-test). Cause: a wrong test. Rounding to 3 decimals over 0..2 pi gives birthday collisions among ~2,000 values, which says nothing about the scatter. Fix: compare the exact yaw floats. Both stages then pass. No app code changed. Test file: `tests/decor.test.mjs`, the yaw check in the "varied yaw" test.

No failures remain.

## Notes on the checks (what they can and cannot show)

- Spacing threshold: CV > 0.3 is met with a wide margin (0.78 to 2.08). It rules out rows and fixed intervals, but it is a loose bar.
- Glades are rare on `forest.json` (3, against 26 groves). The check passes because there is at least one, not because glades are common.
- "No item near walkable floor" uses the reach from the Coder notes. For small items that is 0.3 m. `scatter.js` itself keeps small items 0.8 m off the path, so the scatter is stricter than the test.
- Moving platforms and rolling lanes (`movers`, `rollers`) are not in `pieces`, so the path check does not cover their sweep. They run on the rail, so the rail clearance is the relevant test, but I did not check them directly.
- The chunk triangle cap (40,000 solid + glow per 40 m chunk) is my choice, not a number from the team. Measured worst case in the probe: 9,173 solid and 7,188 glow in separate chunks, so about 2.5x headroom. Mikoy alone is 5,715 tris.
- Knolls have no collision. This is the Coder's open question for the owner and is not a logic test here.

## Not run

- `?stats` draw-call and fps numbers on the forest: needs the browser (the Coder's headless numbers are not meaningful for fps). Only the triangle counts above come from logic.
- Screenshots in `team/reports/T31-shots/` were not reviewed by me. Visual review is for the user and the Commander.
- Mesh count per chunk in the live scene (decor/index.js streaming): not a logic check, and index.js was not in scope for this task's tests.

## For the user's browser checklist

- Open the forest with `?stats`: note draw calls and triangles. Check they stay low with decor on.
- Walk the whole forest: groves and glades read as natural (not rows), with trees at near, mid and far distances.
- Mushrooms sit at tree feet and in shade; crystal flowers appear in small patches, mostly one colour.
- No tree canopy or knoll cuts into the view of Mikoy as she runs.
- Jump toward a knoll beside the path: note that it has no collision (open question for the owner).

# T31b test report

**Verdict:** PASS

## Commands run
```
node --test tests/ground-layers.test.mjs        (new file, 29 tests, all pass)
node --test tests/rail.test.mjs                 (4 camera expectations updated, all pass)
npm test                                        (757 tests: 756 pass, 0 fail, 1 todo)
npm run build                                   (vite build, built in 5.87 s, exit 0)
```
Before my edits, `npm test` gave 723 pass / 4 fail / 1 todo, the 4 failures being the pinned camera values in `tests/rail.test.mjs`. The same counts as the Coder's note.

The one todo is the pre-existing `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)` in `tests/barrier.test.mjs:84`. It is marked todo in the code and is not part of T31b.

## Results

### Camera expectations (tests/rail.test.mjs, updated to the T31b values)
| Check | Result |
|---|---|
| cameraTarget: straight rail, z=10 sits 4 m back and 2.2 m up (look z 12.5, look y 0.3) | pass (was failing) |
| cameraTarget: player height raises camera and look point (y 3.2 and 1.3) | pass (was failing) |
| cameraTarget: corner, camera 4 m back, looks round the corner (camera (-1,z=10), look (-7.5,z=10)) | pass (was failing) |
| cameraTarget: spec start, camera z=-2 (4 m back of z=2) | pass (was failing) |

### New checks (tests/ground-layers.test.mjs, 29 tests, pure Node, no skips)
| Check | forest | m2b-demo | m2a-test |
|---|---|---|---|
| Ground h <= walkable floor top - 0.3 (5x5 sample grid on every walkable box, 5x3 grid on every ramp) | pass | pass | pass |
| Ground heights finite along rail and band | pass | pass | pass |
| Ravine bottom <= killY - 4 at every gap sample (rail points and 2 m either side, nearest rail point unchanged) | pass | pass | pass |
| bakeGround: per-chunk triangles sum to one whole bake; all triangles distinct (no duplicates) | pass | pass | pass |
| cellChunk: every cell gives one integer owner (-1 or valid chunk) | pass | pass | pass |
| splitLayers deterministic; near items are knolls or within NEAR_LAT | pass | pass | pass |
| No far billboard within NEAR_LAT of the path; keys are valid atlas keys | pass | pass | pass |
| Far tree billboards not floating (y <= ground + 0.6) | pass | pass | pass |
| scatterTreeWall deterministic; seed changes it; density 0 gives none; no tree within NEAR_LAT; wall trees on the ground (y = ground - 0.2) | pass | pass | pass |

Sample counts from a separate script run (same definitions as the test), so the tests are not vacuous:
| Stage | Rail length (m) | Walkable pieces | Gap samples (0.25 m step) | Decor items | Far billboards | Near 3D | Wall trees |
|---|---|---|---|---|---|---|---|
| forest | 259 | 20 | 54 | 338 | 122 | 145 | 173 |
| m2b-demo | 160 | 19 | 45 | 189 | 46 | 91 | 119 |
| m2a-test | 5642 | 460 | 863 | 7806 | 2856 | 3462 | 3876 |

Atlas and band checks (pure, run in Node, nothing skipped):
| Check | Result |
|---|---|
| buildForestAtlas: 1024 x 1024, RGBA byte length, nine cells (tree0-2, tree0-2n, mush0-2), uv in range, every cell has more than 50 visible pixels, second call returns the cache | pass |
| buildBand: 1024 x 256, RGBA byte length, bottom solid strip (rows 0-30) fully opaque, treeline has pixels, same options cached, another seed differs | pass |

Neither `buildForestAtlas` nor `buildBand` touches the DOM or a canvas (checked with grep: no `document`, `OffscreenCanvas` or `createElement` in `src/world/sprites` or `src/world/decor`), so no check was skipped for that reason.

## Failures
None in the final run.

Changes to existing tests (the four pinned camera values, all in `tests/rail.test.mjs`):
1. `cameraTarget: straight rail, player at z=10 sits 4 m back and 2.2 m up` (was 5 m back, 2.8 m up, look z 13, look y 0.6). Now camera z 6, y 2.2, look z 12.5, look y 0.3. The test name changed to match.
2. `cameraTarget: player height raises camera and look point by the same amount`. Camera y 1 + 2.2 = 3.2 (was 3.8). Look y 1 + 0.3 = 1.3 (was 1.6).
3. `cameraTarget: corner, camera sits 4 m back along the rail, looks round the corner` (was "5 m back on the previous leg"). The camera is now at arc 11, which is still on the second leg at (-1, 0, 10), not on the first leg. The look point moves from (-8, 10) to (-7.5, 10). The old test name claimed the camera was on the previous leg; that was true only for the 5 m value.
4. `cameraTarget: spec start, camera may extend behind the start` camera z -3 to -2.

## Not run
- Screenshots and `?stats` numbers (triangles, draw calls). Not part of this job. I did not re-measure the Coder's numbers (forest 74 draw calls / 23,208 tris etc.).
- `bakeGround` and `createDecor` as they run in the scene, and the chunk streaming in `decor/index.js`. They need Babylon (`chunks.js` imports Babylon), so they are not testable in Node in this suite.
- `billboards.js` (`createBillboardMaterial`, `billboardGeometry`). It imports Babylon, so it was not tested here.
- `backdrop.js` (`createBackdrop`) and its parallax lag. It needs a Babylon scene.
- Visual checks of the floor, banks, ravines, fog and parallax. These are for the browser checklist below.

## For the user's browser checklist
- From the game camera along `forest`, `m2b-demo` and `m2a-test`: no empty sky below the horizon, no visible underside of the path, and the forest reads as continuous.
- The camera is closer and lower now (4 m back, 2.2 m up). Mikoy looks bigger, and the wall pull-in still works near walls.
- Banks rise to meet the path edges (mossy look), and the forest floor is a few metres below the path.
- Over the gaps (forest gap sections, m2b-demo, m2a-test gap runs): the dark misty ravine is visible, not open sky, and a fall still looks like a fall.
- The tree wall and the parallax treeline behind it (three bands) look like forest; sky only above the canopy.
- Sprite trees and mushrooms match the 3D trees near the path (colour and shading).
- Frame rate on a phone-class device is acceptable with the billboards and the backdrop.

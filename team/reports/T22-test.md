# T22 test report

**Verdict:** PASS

Full suite after the changes: 367 tests, 366 pass, 0 fail, 1 todo (a known limitation, recorded as todo, not a failure). `npm run build` green.

## Commands run
```
npm test
npm run build
node --test tests/rail.test.mjs
node --test tests/barrier.test.mjs
node --test tests/rim-light.test.mjs
```

## Results

Before this task `npm test` was 351 tests, 347 pass, 4 fail (all in tests/rail.test.mjs, as the Coder noted).

| Check | Result |
|---|---|
| rail: straight rail, player at z=10, camera 5 m back, 2.8 m up, look height 0.6 (updated) | pass |
| rail: player height raises camera (3.8) and look point (1.6) by the same amount (updated) | pass |
| rail: corner, camera 5 m back on the previous leg at (0, 2.8, 10), look at (-8, 10) (updated) | pass |
| rail: spec start, camera at z=-3 (5 m back from z=2) (updated) | pass |
| barrier: walking +x into a barrier stops at its face (x = 4.1499), feet stay on the floor | pass |
| barrier: walking -x into a barrier stops at its face | pass |
| barrier: walking +z into a barrier stops at its face | pass |
| barrier: wall still blocks a player whose feet are 1 m up (below the wall top) | pass |
| barrier: same collision result as a solid box of the same size (barrier flag changes nothing) | pass |
| barrier: sprint speed at the fixed step (7 m/s, 1/120 s) never gets past the wall | pass |
| barrier: a 1.5 m single move is stopped at the wall | pass |
| barrier: a player on the far side is not pushed back | pass |
| barrier: KNOWN LIMITATION, one 60 m move jumps over the wall (tunnelling) | todo |
| buildStage (NullEngine): barrier-only stage creates no mesh (track mesh count 0, scene mesh count equal to an empty stage) | pass |
| buildStage: control, a visible box beside a barrier creates exactly one track mesh and one extra scene mesh | pass |
| buildStage: built stage's world still blocks at the barrier | pass |
| rim light: buildLight adds a second DirectionalLight named "rim" next to "sun" | pass |
| rim light: rim intensity 0.3, diffuse white, specular black | pass |
| rim light: rim direction is (0.2,-0.5,1) normalised, travelling away from the camera and downwards | pass |
| rim light: sun intensity 0.9 and diffuse equal to config world.lightColor | pass |

## Changes to existing tests (tests/rail.test.mjs)

The four failing cameraTarget tests were updated to the agreed design values (team/02_design.md section 4). The plan marks this behaviour as "change".

1. "straight rail, player at z=30 sits 7 m back and 3.5 m up" renamed to "player at z=10 sits 5 m back and 2.8 m up". The old title said z=30 but the body always used z=10, so the title was wrong. Body: camera z 3 -> 5, camera y 3.5 -> 2.8, look y 0.8 -> 0.6. Look z (13) unchanged.
2. "player height raises camera and look point by the same amount": camera y 4.5 -> 3.8 (1 + 2.8), look y 1.8 -> 1.6 (1 + 0.6).
3. "corner, camera sits 7 m back ... " renamed to "5 m back". Camera position z 8 -> 10 (arc t 15 minus 5 = 10, on the corner). The old comment's t=8 is corrected to t=10. Look point (-8, 10) unchanged.
4. "spec start, camera may extend behind the start": camera z -5 -> -3 (5 m back from z=2). Comment updated.

No other rail test was changed. No app code was edited.

## Added test files

- `tests/barrier.test.mjs` (12 checks, 11 pass and 1 todo). Collision checks use `src/world/collision.js`. The "no mesh" checks use `src/world/stage.js` `buildStage` under the NullEngine helper in `tests/babylon-node.mjs`, which does run here.
- `tests/rim-light.test.mjs` (4 checks, all pass). Checks the `buildLight` parameters on a NullEngine scene. This is a parameter check, not a brightness check.

## Observations (not failures)

- **Tunnelling at large single moves (todo test).** `collision.js` `move()` checks only the final position of each move. A single move longer than the wall thickness plus player width (1 m + 0.7 m = 1.7 m for the test wall) jumps over a barrier. Not reachable in play: at sprint speed and the 1/120 s fixed step, a move is about 0.058 m. The recorded todo test keeps this visible without turning the suite red. It is a limitation for the Coder or the Commander to decide on, not a regression.
- **Camera and barriers.** The Coder notes that camera rays pass through barrier pieces (they have no mesh). This is expected for invisible walls, but the camera can then sit on the far side of a barrier. Only a browser check can judge whether that looks wrong (see checklist).

## Not run

- **Screenshots (acceptance 4).** `team/reports/T22-shots/before.png` and `after.png` exist. I did not check their content, since that is a visual judgement and a browser job.
- **Rim light brightness and Mikoy's back lighting (acceptance 2).** Only the light parameters are tested. Whether her back is lit and the overall brightness feels unchanged needs a browser.
- **Camera feel and wall pull-in (acceptance 1).** The numbers are tested in Node. Whether Mikoy reads as bigger on screen, and whether the wall pull-in still works, need a browser. The pull-in code itself was not changed and has no Node test here.
- **Live game play through a barrier.** Not run. Only the collision world and the built stage were tested, not the full main.js loop with the camera.

## For the user's browser checklist

1. Start with `npm run dev`, open the forest stage. Is Mikoy clearly bigger on screen than before (compare the two screenshots) and is the framing comfortable?
2. Walk Mikoy into a wall with a barrier piece. Does she stop cleanly with no visible jitter? Is there no see-through gap?
3. Does the camera stay outside the level when it is pulled close to a barrier? Since barriers are invisible and the camera ignores them, check the camera does not end up on the far side of a wall.
4. Does Mikoy's back look lit, not dark, from the game camera? Does the overall scene brightness feel the same as before?
5. Does the camera still pull in when it meets a real wall (wall pull-in)?

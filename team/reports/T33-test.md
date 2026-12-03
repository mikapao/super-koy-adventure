# T33 test report

**Verdict:** PASS

## Commands run
```
node --test tests/ribbon.test.mjs tests/ribbon-collision.test.mjs   (62 tests: 62 pass, 0 fail)
npm test                                                           (819 tests: 818 pass, 0 fail, 1 todo)
npm run build                                                      (vite build, "built in 6.43s", success line printed)
```
New files (tests only, no app code touched):
- `tests/ribbon.test.mjs` (24 unit checks on `src/world/ribbon.js`)
- `tests/ribbon-collision.test.mjs` (38 checks on `createWorld` for ribbons, oboxes, discs, joins and movers, covering all 10 points of the "For the Tester" list)

The 1 todo in `npm test` is the existing `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall` at `tests/barrier.test.mjs:84`. It is marked todo in the code and is not part of T33. It shows as a warning, not a failure. The 819 total is the previous 757 plus these 62.

## Results

### tests/ribbon.test.mjs (pure geometry)
| Check | Result |
|---|---|
| createRibbon: 20 m straight gives length 20, 40 segments, half width 2 | pass |
| createRibbon: repeated points dropped | pass |
| createRibbon: fewer than 2 distinct points gives null | pass |
| createRibbon: open flags default closed; openEdges side defaults to both | pass |
| elevation: flat default 0; def.y used when no elev or profile | pass |
| elevation: elev list of wrong length ignored | pass |
| elevation: elev per point linear (0.25 at s=2.5, 1.975 at s=19.75) | pass |
| elevation: elev clamped beyond the ends | pass |
| elevation: profile knots 0/1/2 and eased 0.3125 at s=5, 1.6875 at s=15 | pass |
| elevation: profile beats y, elev beats profile | pass |
| ribbonPointAt: (0,5) tangent (0,1); flat past the end at (0,20) | pass |
| sampleCentreline: 41 samples at 0.5 m; 8 samples ending at s=20 at 3 m | pass |
| ribbonLocal: +x point is right (t=-1), s=5, d=1 | pass |
| ribbonLocal: -x point is left (t=+1) | pass |
| ribbonLocal: flat extension before start and past end (d=0) | pass |
| ribbonLocal: candidate list restricts search; empty list gives null | pass |
| ribbonInside: |t| <= 2 and 0 <= s <= 20, boundaries inclusive | pass |
| ribbonEdgeOpen: right 8..12 open on right only, ends inclusive | pass |
| ribbonEdgeOpen: side both; no openings means closed | pass |
| ribbonDistanceToEdge: closed ribbon gives Infinity | pass |
| ribbonDistanceToEdge: open end at s=19 is 1; open start at 0.5 is 0.5 | pass |
| ribbonDistanceToEdge: opening gives 2 at s=10 and hypot(3,2) at s=5 | pass |
| ribbonDistanceToEdge: on the open edge gives 0; left-only opening from right edge is 4 | pass |
| segmentBounds: segment 0 grown by 1 m | pass |

### tests/ribbon-collision.test.mjs (createWorld, 1/60 s steps, cfg.player)
| Point | Check | Result |
|---|---|---|
| 1 | Walking +x stops at x = 1.65 and stays grounded | pass |
| 1 | Walking -x stops at x = -1.65 | pass |
| 1 | Walking +z stops at z = 19.65 and stays grounded | pass |
| 1 | Walking -z stops at z = 0.35 | pass |
| 1 | Sideways jump (vy 8, gravity 25): peak above 1 m, lands at x = 1.65, grounded | pass |
| 1 | Starting at z = 0.2, walking -z does not move further toward the closed end | pass |
| 2 | openEnd: walking +z past z=20 falls (y < 0) | pass |
| 2 | openStart: walking -z past z=0 falls (y < 0) | pass |
| 2 | openEdges right 8..12: at z=10 walking +x walks off and falls | pass |
| 2 | openEdges right 8..12: walking -x at z=10 stops at -1.65 | pass |
| 2 | openEdges boundaries: z=7.9 closed, 8.0 open, 12.0 open, 12.1 closed | pass |
| 3 | distanceToEdge on fully closed ribbon is Infinity | pass |
| 3 | distanceToEdge with opening: 2 at (0,0,10), hypot(3,2) at (0,0,5) | pass |
| 3 | distanceToEdge with openEnd at z=19 is 1 | pass |
| 3 | distanceToEdge 0.5 m above the surface is 0 (0.2 m above is 1) | pass |
| 4 | elev z*0.1: groundHeight(1, 5.25, 10) = 0.525 | pass |
| 4 | elev z*0.1: walking +z grounded keeps y = 0.1*z (error < 1e-6 every step) | pass |
| 4 | profile: y = 1 at s=10, 0 at start, 2 at end | pass |
| 4 | profile: eased 0.3125 at s=5 | pass |
| 4 | profile: walking grounded follows the curve (error < 1e-6) | pass |
| 4 | flat y 0.75 ribbon gives 0.75 | pass |
| 4 | width rule: |t| = 1.9 is ground, |t| = 2.1 is -Infinity | pass |
| 5 | Arc r=8, 64 samples, width 3: walking with outward drift stays within 1.16 m of the circle and grounded every step, and moves along | pass |
| 5 | Arc: groundHeight -Infinity at |t| = 1.6, ground at |t| = 1.4 | pass |
| 6 | Join A (openEnd) to B (openStart): walking +z from (1.5,0,18) reaches B; B's wall stops x at 2.65 | pass |
| 6 | Side join: A right opening 8..12 + B width 3 openStart; walking +x from (0,0,10) ends at 11.65 | pass |
| 6 | Side join: walking -x back from B returns onto A and stops at -1.65 | pass |
| 7 | obox yaw 0 same as box: stops at 3.6499 (box and obox identical) | pass |
| 7 | obox yaw pi/4: never inside footprint, slides round the corner, ends past the box (x > 6.4) | pass |
| 7 | obox top is ground: groundHeight = 1.0 | pass |
| 7 | obox w=2 d=4 distanceToEdge at centre = 1 | pass |
| 8 | disc 0.5 m step too high: walking -x stops at x = -3.65 (within 1e-3) | pass |
| 8 | disc: groundHeight(-5,0,1) = 0.5 | pass |
| 8 | disc: distanceToEdge 0.5 m from centre (on top) = 0.5 | pass |
| 8 | disc as ground: standing on top at y 0.5 is grounded | pass |
| 9 | Ribbon A -> docked platform (onMover false before, true during ride) -> carried to far end (z 15.2) -> steps off onto ribbon B (z > 17.5), onMover false after, no falls | pass |
| 10 | 5 km ribbon (10001 points) + 2000 boxes builds in under 200 ms (measured 64.8 ms) | pass |
| 10 | 20 000 move + groundedAt + distanceToEdge steps under 5 s (measured 465.6 ms) | pass |

Timings are from this Windows machine only.

## Failures
Six checks failed on the first run. I investigated each one and all six were mistakes in my own tests, not in the app code. No app code was changed. Each was corrected in the test file, then the full set was re-run and passed.

1. `tests/ribbon.test.mjs`, "left-only opening": I expected the distance from the right edge to be Infinity. The left edge is open, and it is 4 m across the ribbon, so 4 is correct. Corrected the expected value to 4 with a comment.
2. `tests/ribbon-collision.test.mjs`, "walking +z stops at z = 19.65": 120 steps at 3 m/s is only 6 m, so she stopped at z = 16 (no wall involved). Changed to 300 steps.
3. Same file, "walking -z stops at z = 0.35": same cause (she reached z = 4). Changed to 300 steps.
4. Same file, "closed start" test starting at z = 0.2: I had expected a push back to 0.35. The design says walls never push her further in than where the step started, so she correctly stays at 0.2. Renamed and corrected the expectation to 0.2. This check was my own addition, not one of the 10 points.
5. Same file, "obox yaw pi/4" test: I expected her to stop before x = 4. A trace (run in the scratchpad, not in the project) shows she meets the face near x = 3.7, slides along it, rounds the upper corner near z = 1.4 and carries on to x = 7.4. The minimum distance from the footprint edge was 1.3501 (the limit is 1.35), so she was never inside. The engine is behaving as the Coder's notes describe. I changed the assertion to check: never inside, slid more than 1 m in z, and got past the box (x > 6.4).

Not a failure: `npm test` prints a warning for the existing barrier todo at `tests/barrier.test.mjs:84`. See Commands run.

## Not run
- Checks outside the 10 "For the Tester" points, which the Coder's notes describe but I did not write tests for: ribbon has no solid sides (a higher ribbon does not block from outside); the 0.5 m handoff limit between ribbons (a join is refused when the surfaces differ by more than 0.5 m); walls holding when she is 3 m above a ribbon in a jump and when a crate sits on top; a closed edge of a ribbon blocking a crossing onto a box or disc; a mover docking at a ribbon side (T34, out of scope).
- Browser behaviour: not in scope for a Logic Tester (see the checklist below).

## For the user's browser checklist
- On a ribbon, walking along a curve should feel smooth: no catching on the invisible walls.
- Stepping from a ribbon onto a moving platform that is docked to it should feel natural and not sticky.
- Walking off the open side or end of a ribbon should drop her, and the drop should look fine.
- The rotated box (45 degrees) should look like a solid block she slides round, not a glitch.
- Disc stepping stones should look like the 0.5 m high stones described in the design.

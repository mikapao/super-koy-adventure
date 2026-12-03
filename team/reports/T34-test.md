# T34 test report

**Verdict:** PASS

## Commands run
```
npm test                                  (before any edit, baseline: 819 tests, 802 pass, 16 fail, 1 todo)
node --test tests/chunks.test.mjs         (18 tests: 17 pass, 1 fail; the fail was the "> 1000" threshold, fixed after)
node --test tests/sections-bot.test.mjs   (5 tests: 5 pass)
node --test tests/stage-length.test.mjs   (2 tests: 2 pass)
node --test tests/assemble.test.mjs       (40 tests: 40 pass)
node --test tests/ground-layers.test.mjs  (31 tests: 29 pass, 2 todo)
node --test tests/natural-v2.test.mjs     (28 tests: 28 pass)
node --test tests/v2-demo-bots.test.mjs   (14 tests: 14 pass)
npm test                                  (863 tests: 860 pass, 0 fail, 3 todo)
npm run build                             (vite build: "built in 4.46s", exit 0)
```
Scratch probes (not in the project) were used to measure the v2 demo numbers before the expectations were set.

Only test files were changed, plus two new test files. No app code, no `team/` file (other than this report) and no `reference/` file was touched.

## Results

Full suite after this task: **863 tests, 860 pass, 0 fail, 3 todo** (baseline before this task: 819 tests, 802 pass, 16 fail, 1 todo). The 44 new tests are 42 pass checks plus 2 todo checks (see below).

| File | Tests | Result | Change in this task |
|---|---|---|---|
| tests/assemble.test.mjs | 40 | 40 pass | 4 updated (were failing) |
| tests/chunks.test.mjs | 18 | 18 pass | 3 updated (were failing) |
| tests/ground-layers.test.mjs | 31 | 29 pass, 2 todo | 2 updated (were failing); 2 todo added (T35) |
| tests/sections-bot.test.mjs | 5 | 5 pass | 5 updated (were failing) |
| tests/stage-length.test.mjs | 2 | 2 pass | 2 updated (were failing) |
| tests/natural-v2.test.mjs (new) | 28 | 28 pass | new |
| tests/v2-demo-bots.test.mjs (new) | 14 | 14 pass | new |
| barrier.test.mjs (existing) | - | todo, unchanged | the pre-existing KNOWN LIMITATION todo |

### New checks (tests/natural-v2.test.mjs, 28 pass)
| Check | Result |
|---|---|
| bend default: 90 deg turn, radius at least 6 m (and at most 9 m) | pass |
| bend 37 and 150 deg (dir left): the turn is right, radius at least 6 m | pass (x2) |
| bend radius 2 requested: raised to 6 m | pass |
| bend angle clamped: 400 gives 180, 1 gives 5 | pass |
| curve: swings both ways, exit heading on start heading (under 0.05 deg), exit on the start line | pass |
| curve: 30 m long (the rail holds the 8 m goal pad after it) | pass |
| eased slopes (rampUp, rampDown, stepsUp): steepest point 0.3 or less, rise kept | pass (x3) |
| stairs: 3 stair blocks, each step 0.5 m, 6 side walls, goal pad is the only ribbon | pass |
| stairs: rise 5 requested, clamped to 1 m per step | pass |
| steppingStones: discs with 4 or more sizes, radius at least 0.75, every edge gap in (0, 2] m | pass |
| steppingStones: gap 3.5 requested, capped at 2 m | pass |
| steppingStones: ribbons before and after are open at the stones | pass |
| joins: two same-width straights merge into one ribbon, no seam boxes | pass |
| joins: width change 6 to 3 overlaps 1 m, same height and tangent, both ends closed | pass |
| joins: bend + straight is one ribbon; slope + straight has no step (under 2 mm per 5 cm) | pass (x2) |
| gapRun gaps 5 requested: each gap has an open end on both sides, each gap 2 m or less | pass |
| movingPlatform docks: lead end and tail start open at yaw 0 and 0.6 | pass (x2) |
| sideNook: main edge opened, nook open at its start | pass |
| gemSidePath: two left openings, side ribbon open at both ends, length 10 to 25 m | pass |
| rail: every rail point within 0.05 m of a ribbon centre line | pass |
| yaw: start 0.6 not snapped (spawn 2 m along it); bend from 0.6 turns 90 deg | pass (x2) |
| v2 stages have no wall, seam or barrier pieces (non-stair) | pass |
| movingPlatform at yaw 0.6: rider on the start position is on it, grounded, and carried when the platform moves | pass |

### New checks (tests/v2-demo-bots.test.mjs, 14 pass)
| Check | Result |
|---|---|
| the three demo files are version 2 | pass (x3) |
| walk bot: sections-demo, m2b-demo, m2a-test reach the goal, 0 falls | pass (x3) |
| sprint bot: same three stages, 0 falls | pass (x3) |
| checkpoints lit in order: sections-demo and m2a-test, walk and sprint | pass (x4) |
| m2a-test sprint: every checkpoint segment at least 120 s (min 134.2 s) | pass |

Bot measurements (simulated time, from the test output):

| Stage | Walk | Sprint |
|---|---|---|
| sections-demo | goal, 0 falls, 62.3 s, 8 jumps, 3 checkpoints lit | goal, 0 falls, 35.7 s, 6 jumps |
| m2b-demo | goal, 0 falls, 47.1 s, 1 jump | goal, 0 falls, 27.3 s, 1 jump |
| m2a-test | goal, 0 falls, 1459.8 s, 160 jumps, 5 checkpoints | goal, 0 falls, 834.3 s, 124 jumps |

m2a-test sprint segments: 146.1, 134.2, 134.2, 134.2, 151.2, 134.5 s (all at least 120 s).
m2a-test walk segments: 255.4, 234.8, 234.8, 234.8, 264.5, 235.4 s.

## The 16 by-design failures: what was wrong and what changed

Each one failed on the v1 assumption. Each was updated to the v2 behaviour, keeping the test's intent.

| # | File and test (original title, short) | Why it failed | Change |
|---|---|---|---|
| 1 | assemble: "demo is 224 m of rail" | v2 arcs and curve make the rail 256.8 m (was 256.81 measured) | expected length 256.81 +- 0.5 m; title now 256.8 m |
| 2 | assemble: "goal is 3 m before the closing 8 m pad" | pad is at a different place (goal z 202.747, was 182.5) | goal checked against the rail end: 3 m back along the last straight, same height as the pad end (-0.5 m), z 202.747 |
| 3 | assemble: "killY is 8 m below the lowest floor" | helper only read boxes; v2 has ribbons and discs, so Infinity | helper reads ribbon samples, box, obox and disc tops; lowest -0.5 m, killY -8.5 m; every piece bottom above killY |
| 4 | assemble: "seams lie over two walkable floors" | v2 has no seam boxes (joins merged), "demo has 0 seams" | new check: 0 seam boxes; each width-change join (4 found) walkable 0.6 m either side at its own height, same height and tangent |
| 5 | chunks: "no seam or barrier piece in any chunk" | m2a-test has no seam or barrier pieces now, so the test's "hidden > 0" failed | one seam and one barrier box injected on the real parts; they must be skipped |
| 6 | chunks: "each piece sits in chunk floor(t/40)" | raw ribbons have no centre x/z (NaN); threshold "> 1000 checked" was for the v1 list | plans the ribbon parts stage.js really plans (copy of its split, see below); threshold is now "every planned entry checked" (458) |
| 7 | chunks: "at most 5 chunks enabled" | walk fed raw ribbons (not placed), so only 2 were enabled | walk fed the same parts; max enabled 5, max built 6 |
| 8 | ground-layers: m2b-demo "ground stays 0.3 m under floor top" | samples: zero (ribbons and discs not walkable in the test) | walkable set includes ribbon centre-line footprints and disc tops; same expectation |
| 9 | ground-layers: m2a-test, same | same | same |
| 10 | sections-bot: "walks to goal with no falls" | bot read box/ramp tops only; fell at z 27 at the v2 gap run | bot reads world.groundHeight(x, z, feet) one metre above the feet |
| 11 | sections-bot: "all 3 checkpoints lit" | fell before checkpoint 2 | same fix |
| 12 | sections-bot: "several jumps, covers the rail" | rail progress "> 215 m" was for the v1 225 m rail | rail progress above (rail length - 6 m); the goal is 3 m before the rail end |
| 13 | sections-bot: "+z ramp and -x ramp walked" | ramps are eased ribbons now; merged ribbons hold several slopes | slopes are runs of rising/falling ribbon segments, named by heading; the bot walked +z and -x (and +x) |
| 14 | sections-bot: "goal reached at goal height, after last checkpoint" | fell (same as 10) | same fix |
| 15 | stage-length: "speed-run bot reaches goal, no falls" | bot read box/ramp tops only; fell at x 63.5 m | hazard uses world.groundHeight(x, z, feet + 1) |
| 16 | stage-length: "every checkpoint segment at least 120 s" | "not reached" x6 (bot fell) | same fix; sprint segments now 134.2 to 151.2 s |

Notes on the bots: the hazard test now looks one metre above the feet, so a ledge up to about 1 m is seen (as before, a jump is taken for any ledge above 0.12 m). The sprint segment times are consistent with the Coder's scratch numbers (same values, 146 / 134 / 134 / 134 / 151 / 134 s).

Notes on the chunk parts: the test file has a copy of the temporary `renderParts` split from `src/world/stage.js` (not exported there). If that split changes, the copy must change too.

## Todo (known failures, marked on purpose)
- `tests/ground-layers.test.mjs`, m2b-demo and m2a-test: "ribbons bank up - ground 0.5 m past each ribbon edge is within 2 m of the surface (T35)". Under a ribbon, `decor/ground.js` ignores the ribbon, so the ground drops to the ravine below the path (in the test, 226 edge samples on m2b-demo and 6134 on m2a-test are more than 2 m below the surface). This is the T35 item. Marked as todo, not asserted as the desired behaviour.
- The existing `barrier: KNOWN LIMITATION` todo is unchanged.

## Observations for the Commander
1. The walk bot on m2b-demo fell at the first moving platform (x 0, z 42.6, t 10.3 s) when it jumped without waiting. The bot now waits 1.5 m short of a gap when a platform is within 6 m (a bot rule, no game change). A walking player can also miss the timing, so the platform timing may be worth a look in T35 or the play test. This is a bot finding, not a product bug.
2. The Coder note says the sections-demo rail is 224 m. It is 256.8 m now (v2 arcs and the curve). The test expectation follows the measured value.
3. The m2a-test walk takes 1459.8 s of simulated time (about 24 min at 4 m/s). The walk bot's cap was raised from 1500 s to 2400 s so it does not hit the limit (it was 40 s away).
4. Raw ribbons given to `planChunks` (not via stage.js) are placed at NaN coordinates. The game does not do this, because stage.js converts ribbons to parts first, so this is not a player-facing bug. The chunk tests now use the parts.
5. The goal pad merges into the last ribbon of a section, so "ribbon count" checks include the pad. Tests account for it.
6. `planChunks` (test "every drawable piece is in exactly one chunk") now also uses the parts, so it covers the same pieces as the game.

## Not run
- Browser checks: nothing rendered or played in a browser (by design of this role).
- `npm run dev`: not run.
- The bots do not simulate enemies, gems, health, rollers or the magic shot, so falls caused by those are not covered.
- Sprint on sections-demo is covered by the new v2 bot test; the older sections-bot file is walk only, as before.
- No commit was made (not asked).

## For the user's browser checklist
- Walk the three demo stages with the keyboard or touch: do the slopes feel gentle, and can you climb the stepping stones without overshooting the 2 m gaps?
- m2b-demo: the first moving platform (about 6 s period): can you time a jump to it? Is the wait comfortable for a 7-year-old?
- The side paths and nooks: can you get in and out without getting stuck at the openings?
- Ribbons look like plain strips with skirts (temporary look until T35). Note the ground under them drops; T35 should add banks.
- Check that the bend and curve paths look right in the browser (arcs and S-bends).

# T06 test report

**Verdict:** FAIL

2 of 151 checks fail. Both come from one stage bug: checkpoint 5 at (36, 0, 212) is 7.19 m from the rail route, but its trigger radius is 3 m. A player who follows the route never lights it, so it never becomes a respawn point. Everything else passes: the forest is walkable from spawn to portal with walk and jump only, with 0 falls in 63.6 s. `npm run build` exits 0. Nothing was checked in a browser.

## Commands run
```
cd "E:/Dev/project-hq/super-koy-adventure"
node --test tests/forest-stage.test.mjs    # 12 checks, 11 pass, 1 fail (first run: 2 fail, both my test errors, fixed; see "Test changes")
node --test tests/forest-bot.test.mjs      # 3 checks, 2 pass, 1 fail
node --test tests/rail-guard.test.mjs      # 9 checks, 9 pass, 0 fail
npm test                                   # 151 run, 149 pass, 2 fail, exit 1
npm run build                              # built in 1.69 s, exit 0
```

## Results
| Check | Result |
|---|---|
| forest schema: required top-level keys and types (id, name, theme sky/ground/wall, spawn, killY, rail, pieces, checkpoints, goal, enemies) | pass |
| forest schema: every piece is a box or ramp with numeric geometry and positive sizes | pass |
| forest schema: spawn is on the rail; rail starts within 2.5 m behind spawn; rail ends within the goal radius | pass |
| forest schema: 5 checkpoints, each with numeric x, y, z | pass |
| forest schema: rail length in 240-270 m (measured value below) | pass |
| forest schema: 4-6 enemy defs, each a blob with a 2+ point patrol | pass |
| forest schema: each enemy and patrol end is on a walkable piece at least 12 m wide | pass |
| forest gaps: no walkable gap longer than 2 m along the rail (measured largest gap 1.80 m at rail t=169.42 m) | pass |
| forest respawn: spawn and each checkpoint stand on a walkable piece at their stated y (within 0.05 m) | pass |
| forest respawn: checkpoints are in order along the rail | pass |
| forest respawn: each checkpoint is within its 3 m trigger radius of the rail route | **FAIL** (checkpoint 5, 7.19 m) |
| forest respawn: standing still 2 s at spawn and each checkpoint stays grounded, settles at its y, and stays above killY | pass |
| forest bot: walk+jump bot from spawn reaches the portal with 0 falls (outcome goal, 63.6 s, 13 jumps) | pass |
| forest bot: walk-only run uses several jumps and finishes between 55 s and the 150 s cap | pass |
| forest bot: the rail walk lights all 5 checkpoints (lit: 1, 2, 3, 4 only) | **FAIL** (checkpoint 5 never lit) |
| rail guard: empty rail does not throw (closestOnRail and cameraTarget) | pass |
| rail guard: single-point rail does not throw and stays at that point | pass |
| rail guard: duplicate-point rail does not throw | pass |
| rail guard: repeated point followed by a real leg still projects onto the leg | pass |
| rail guard: 2 identical points, cameraTarget gives finite output | pass |
| rail guard: y interpolates halfway on a sloped leg (point.y = 2 of 4) | pass |
| rail guard: y interpolates by horizontal arc length, not the player's y | pass |
| rail guard: cameraTarget on a sloped rail gives finite positions that look forward | pass |
| rail guard: forest rail gives a finite point.y along its whole length, and y = 4 at the ramp top | pass |

Baseline: the 127 earlier checks (T05) still pass. The 24 new checks give 151 total, 149 pass.

## Failures

### F1. Checkpoint 5 is not on the rail route (stage data bug)
- **Test:** `tests/forest-stage.test.mjs`, "forest respawn: each checkpoint is within its trigger radius of the rail route", and `tests/forest-bot.test.mjs`, "the rail walk lights all 5 checkpoints".
- **What I did:** measured the distance from each checkpoint to the nearest point on the rail in xz. Ran the walk+jump bot on the real loop, controller and collision, and recorded which checkpoints the `main.js` trigger rule (xz within radius 3, feet within 2 m of y) lights.
- **Expected:** every checkpoint is within its 3 m trigger radius of the rail route, so a rail walk lights all 5.
- **Actual:** checkpoint 5 (36, 0, 212) is 7.19 m from the rail, which runs at z=205 near x=38. The bot lit checkpoints 1, 2, 3 and 4 and never 5. The bot reached the portal, so the stage is still finishable.
- **Where:** `public/stages/forest.json`, the `checkpoints` entry `{"x":36,"y":0,"z":212}`. The trigger rule is in `src/main.js` around line 170, and the radius default is in `src/world/pieces.js` `buildCheckpoint` (`c.radius ?? 3`).
- **Effect:** after a fall, respawn goes to checkpoint 4 instead of 5. The player also loses the lit-pillar feedback there.
- **Suggested fix for the Coder:** move checkpoint 5 onto the route (for example about (36, 0, 205)), or add a larger `radius` to that checkpoint in the JSON. Do not change the test.

## Test changes made during this run (my errors, corrected)
1. **Spawn and rail start.** My first test assumed the rail starts exactly at spawn. The rail starts at z=0 and spawn is at z=2, which is 2 m along the first leg. Corrected to check that spawn lies on the rail and the rail starts within 2.5 m behind it.
2. **Checkpoint 1 off-rail tolerance.** My first version used a 0.5 m tolerance that I made up. Checkpoint 1 is 2 m to the side of the rail at x=-2 inside the 6 m corridor, which is valid. I replaced the tolerance with the real trigger radius (default 3 m from `pieces.js`). That radius check then correctly fails on checkpoint 5 (F1).
3. **Rail-order check.** Split into a pure ordering check (passes) and the radius check (fails), so the failures are separate.

## Bot details (for re-running)
- Loop: `createLoop().frame(1/60, input, stepFn)` from `src/core/loop.js`. The step is `groundedAt`, `step()` from `src/logic/controller.js`, and `world.move()` from `src/world/collision.js`, in the same order as `physicsStep()` in `src/main.js`.
- Walk only, `sprint` always false. Jump held. Steers 1.2 m ahead along the rail. Jumps when grounded and the surface 0.4 m ahead is missing, drops 0.3 m or more, or rises 0.12 m or more.
- Result: goal reached at 63.6 s, 13 jumps, 0 falls. The bot follows the rail and does not sprint, so the route is walkable with walk and jump only.

## Not run
- **Draw-call count (T06 criterion 5).** Needs Babylon and a scene. Not in this task's test list. The Coder's note reports 17 meshes (5 merged stage meshes), which I did not re-check.
- **Camera clipping through the bends (T06 criterion 4).** I did not run a camera-vs-wall sweep. The Coder reports 0 clips in their scratch check. I did not repeat it.
- **`buildStage()` in a browser or NullEngine.** Needs Babylon and a DOM or NullEngine setup. Not run.
- **`?stage=proto` loading.** Needs a browser; not run.
- **Enemy behaviour.** Enemies come in T08. The enemy defs were checked as data only.

## For the user's browser checklist
- Does the rail camera follow both bends without clipping the 0.8 m walls? (The look and the feel of the bends are human checks.)
- Does the forest look and feel right with the grey-box pieces and the sky gradient?
- Does checkpoint 5 light up when you walk near it? (Expected to fail until F1 is fixed.)
- Does the goal portal ring look right, and does it fire when you touch it?
- Does a fall send you back to the last checkpoint and not to the start, after checkpoint 1-4?
- Touch controls: is the jump easy to press on a tablet, and is the 2 m gap comfortable?

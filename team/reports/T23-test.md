# T23 test report

**Verdict:** PASS

Tester: Logic Tester (Haiku 5.5). Scope: set-piece library, stage assembler, turned-ramp collision, and a walk+jump bot on the assembled demo. No app code was edited.

## Commands run

Baseline before any new test (to confirm the starting point):
```
npm test
```
Result: 367 tests, 366 pass, 0 fail, 1 todo (the existing known-limitation todo in tests/barrier.test.mjs). Exit 0.

New test files, run one by one while writing them:
```
node --test tests/setpieces.test.mjs
node --test tests/assemble.test.mjs tests/setpieces.test.mjs
node --test tests/turned-ramp-collision.test.mjs
node --test tests/sections-bot.test.mjs
```

Final checks:
```
npm test
npm run build
```
`npm test`: 520 tests, 519 pass, 0 fail, 1 todo (the same barrier known-limitation todo; Node prints its assertion text under "failing tests" but counts it as todo, fail 0). Exit 0.
`npm run build`: built in 3.43 s, exit 0, no errors or warnings in the output.

Exploration (scratch scripts outside the project, used only to read the assembler's output before writing expectations): the demo rail arc length, the lowest floor, the seam list, and the ramp endpoints.

## Results

New test files: `tests/setpieces.test.mjs` (87 tests), `tests/assemble.test.mjs` (40), `tests/turned-ramp-collision.test.mjs` (21), `tests/sections-bot.test.mjs` (5). Total new: 153. All 153 pass.

| Check | Result |
|---|---|
| Library exposes the 12 v1 types | pass |
| Each of the 12 types returns pieces (box or ramp), rail and exit with numeric fields | pass (12) |
| Each type: exit continues from the cursor (3 cursors: origin +z, raised +x, offset -z), height change and heading turn | pass (39 = 13 cases x 3 cursors) |
| Each type: rail starts at the cursor and ends at the exit | pass (13) |
| gapRun gap 5 m clamps to 2 m (exit z 19) | pass |
| Default gapRun keeps 1.5 m gaps | pass |
| Gap 0 is raised to 0.5 m minimum | pass |
| steppingStones gap 5 m clamps to 2 m | pass |
| Stones below 1.5 m widen to 1.5 m | pass |
| stepsUp rise 3 clamps to 1 m per step (tops 1, 2, 3); stepsDown mirrors it | pass |
| Every step of a default stepsUp rises at most 1 m | pass |
| rampUp rise 10 over 12 m clamps to 0.35 slope (4.2 m); 3 m rise is left alone | pass |
| gapRun gives gaps + 1 platforms | pass |
| Bridge default width 3 m, length as asked | pass |
| sideNook gems sit in the nook (x = -5, z 3..7), at floor top; count clamped 0..10 | pass |
| checkpointPad: one checkpoint at mid-pad | pass |
| enemyClearing: 2 blob enemies, two-point patrols inside the clearing; count clamped 0..8 | pass |
| bend: default right turn heads +x; left turn heads -x (yaw 3 quarter turns) | pass |
| Ramp piece runs from cursor to exit height; walls on by default, off with walls:false | pass |
| assembleStage(forest.json) returns the same object, deep-equal to the file | pass |
| assembleStage(proto.json) returns the same object, deep-equal to the file | pass |
| Stage with no sections (and null/undefined) returned unchanged | pass |
| Unknown section type throws, naming section index and type; missing type throws | pass |
| Empty sections list assembles (start wall + goal pad only) | pass |
| Demo: existing stage shape; sections/start/goalPad removed; 3 checkpoints, 2 enemies, 3 gems | pass |
| Demo: rail arc length 224.9 m (Coder note says 224 m) | pass |
| Demo: spawn at (0, 0, 2) facing +z | pass |
| Demo: goal at z 182.5, y -0.5 (3 m before the 8 m pad end) | pass |
| Demo: killY -8.5 = lowest floor top (-0.5) minus 8; every piece bottom above killY | pass |
| Demo: rail starts at the start cursor and ends 3 m past the goal | pass |
| Demo: checkpoints at y 0, 2, -0.5; first at z 16 | pass |
| Chaining: straight 10 then rampUp starts the ramp at z 10 | pass |
| Chaining: bend then straight; goal at (18, 3) as worked out by hand | pass |
| start.yaw PI/2 faces +x; non-quarter yaw snaps to a quarter turn | pass (2) |
| Goal placement after two straights (z 20); goalPad.length honoured; minimum 6 m | pass (2) |
| Overrides kept: spawn, goal, killY | pass |
| Raw pieces, checkpoints, enemies, gems appended to assembled ones | pass |
| Seams: straight-to-straight join along z (z 10) and along x (x 10) | pass (2) |
| Seams: none across a gap; only the goal pad join remains | pass |
| Seams: none at a 1 m height change | pass |
| Seams: every demo seam lies over two walkable floors at its own height (demo has 15 seams) | pass |
| Safe ground: distanceToEdge at a join is at least 0.6 m with the seam | pass |
| Safe ground: without the seam the same join reads as an edge (distance 0) | pass |
| Every set piece type assembles alone, spawn 2 m in, goal farther out than the exit | pass (12) |
| Turned ramps +z, -z, -x: groundHeight follows y = 0.2 per metre on the centre line | pass (3 ramps x 5 points) |
| Turned ramps: groundHeight -Infinity beyond both ends | pass (3 x 4) |
| Turned ramps: width limit (half width 2 m + player radius 0.35 m) | pass (3) |
| +z, -z, -x: specific heights (y 1 at 5 m, y 0.4 at 2 m) and -Infinity on the far side | pass (3) |
| Feet well below the ramp surface: no surface found | pass |
| Turned ramps: distanceToEdge 2 m at centre, 0.5 m at 1.5 m off-centre | pass (3) |
| Turned ramps: distanceToEdge 0 at both ramp ends; 0 when 0.3 m or more above or below | pass (4) |
| Walking up each turned ramp: always grounded, height within 0.02 m of the slope | pass (3) |
| Sections bot: reaches the goal, 0 falls (54.4 s game time, 13 jumps, rail progress 219.6 m) | pass |
| Sections bot: all 3 checkpoints lit ([1, 2, 3]) | pass |
| Sections bot: several jumps and rail covered (13 jumps, progress above 215 m) | pass |
| Sections bot: walked on the +z ramp and the -x ramp | pass |
| Sections bot: feet at goal height when the goal is reached | pass |
| Existing suite still green (367 baseline tests, including forest, proto and the forest bot) | pass |
| npm run build | pass |

## Failures

None in the final run.

Failures seen while writing the tests, all in my own test code (the library was not changed). Each was corrected in the test, not in the library:

1. `tests/setpieces.test.mjs`, bridge width: I read the width from `.d`. At yaw 0 the width is `.w` (the plank is 3 m across x). Corrected to check `.w` = 3 and `.d` = 10.
2. `tests/assemble.test.mjs`, seam count: the goal pad is a floor too, so every stage has one extra seam at its join with the pad. Three of my expectations ignored it (seam count 1 instead of 2, and the gapRun case). Corrected to expect the pad seam (z 20 for two straights, z 19 for the gap run) and to check that no seam falls inside a gap.
3. `tests/assemble.test.mjs`, "goal farther than exit" for bends: a bend's goal shares z with its exit, so I changed the check to distance from the start.
4. `tests/sections-bot.test.mjs`, turned-ramp helper: it skipped both +x and -x, so the -x ramp was never counted. Corrected to skip only +x. The -x ramp is a turned ramp for this check (the spec lists -x). After the fix, the bot is shown to walk both +z and -x ramps.
5. `tests/sections-bot.test.mjs`, rail-progress bound: I first wrote 220 m, but the goal is about 3 m short of the 224.9 m rail end, so the bot reaches the goal at 219.6 m. Changed the bound to 215 m. It still shows the whole route was walked to the goal.
6. `tests/sections-bot.test.mjs`: removed a "sprint never pressed" assertion. The bot never sets sprint, so the check proved nothing.

Observed but not a failure (checked by reading the code, not a test failure): the -x demo ramp (from x 19 to x 9 at z 156.5, y 1 to -0.5) is built by `buildPiece`. The box is symmetric and the tilt and up-normal come out right for both the rising and falling cases, so the mesh should match the collision line. Not verified visually (see browser checklist).

## Not run

- Browser load of `?stage=sections-demo`, and any visual check of seams, ramps, walls or goal pad: needs a browser (user's checklist below).
- `buildStage` in src/world/stage.js (Babylon mesh building, merging, `buildTurnedRamp`, skipping `seam` and `barrier`): needs Babylon in a WebGL or NullEngine setup. Not in the scope of the test list for this task and not run.
- The known small gap from the Coder notes (safe ground within 0.6 m of a ramp's low or high end still reads as an edge): not tested.
- Enemies, gems and health: the bot does not simulate them. Only movement, falls, goal and checkpoints are checked.
- Safe-ground respawn (main.js): not exercised by the bot.
- Set-piece `onMoving` wiring: no moving platform set piece exists in v1, so nothing to test.
- `git status` and other git reads: failed with a "dubious ownership" error from git (Windows folder owner differs). No git command was changed and I did not add a safe.directory exception.
- Test database: none. The root CLAUDE.md names no database and this task does not use one.

## For the user's browser checklist

Run `npm run dev`, open the game with `?stage=sections-demo`:
- The stage loads, spawn is at the start with the back wall behind you.
- The two gaps and the stepping stones look like jumps you can make (no gap wider than a jump).
- The up ramp (along the path, after the first bend) and the down ramp (after the second bend, heading back) look like sloped floors with side walls, and Mikoy walks on them without sinking into or floating above them.
- No visible seam lines or edges where floors join (seams are hidden).
- Bends have walls on the outside corner and the path continues cleanly.
- Three checkpoint pillars light up on the way; the goal disc appears at the end of the 8 m pad.
- Nothing feels unfair for a 7-year-old (gaps, step heights and the sideways nook).

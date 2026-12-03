# T28 test report

**Verdict:** PASS

Tested: moving platforms (`src/logic/movers.js`, `src/world/setpieces/moving.js`), rolling logs (`movers.js`, `moving.js`), gem side paths (`src/world/setpieces/sidepaths.js`), moving-platform collision (`src/world/collision.js` `update` / `onMover`), and walk, sprint and never-jump bots on the Coder's demo stage. Pure logic in Node only. No app code was edited.

## Commands run

```
node --test tests/movers.test.mjs
node --test tests/sidepaths.test.mjs
node --test tests/movers-collision.test.mjs
node --test tests/movers-bot.test.mjs
npm test
npm run build
```

Results, from the runs:

- `movers.test.mjs`: 20 pass, 0 fail. Prints `movingPlatform sweep checked 160 parameter sets`.
- `sidepaths.test.mjs`: 6 pass, 0 fail. Prints `detour and gem count checked for 5670 param sets` and `walk route checked at 33720 floor samples`.
- `movers-collision.test.mjs`: 10 pass, 0 fail.
- `movers-bot.test.mjs`: 6 pass, 0 fail. Bot lines:
  - `walk bot: outcome=goal time=38.1 s jumps=1 (log jumps 1) falls=0 waiting frames=516 riding steps=660 log touches=0 hurts=0`
  - `sprint bot: outcome=goal time=23.2 s jumps=2 (log jumps 2) falls=0 waiting frames=355 riding steps=495 log touches=0 hurts=0`
  - `never bot: outcome=goal time=38.1 s jumps=0 (log jumps 0) falls=0 waiting frames=516 riding steps=660 log touches=26 hurts=1` (hit by a log at x=21.48 z=25.00, t=18.07)
- `npm test`: exit 0. 667 tests, 666 pass, 0 fail, 1 todo. The todo is the known `barrier.test.mjs` "KNOWN LIMITATION" (tunnelling), as before. The 666 passes are the 624 from the Coder's notes plus the 42 new cases here.
- `npm run build`: exit 0, `built in 6.63s`, into `dist/`.

## Results

| Check | Result |
|---|---|
| Platform progress is 0 during the first 0.8 s pause | pass |
| Platform slides linearly over 0.8 s to 3.0 s (progress = (t-0.8)/2.2) | pass |
| Platform waits 0.8 s at the far end, then slides back linearly | pass |
| Platform motion repeats every period (t, t+P, t-P, t+2P) | pass |
| Phase shifts the cycle | pass |
| Default platform speed 1.36 m/s | pass |
| movingPlatform sweep (10 periods x 8 travels x 2 phases = 160): period 4-6 s, speed <= 1.5 m/s, pause 0.8 | pass |
| MOVER / ROLL constants match the design (0.8 s, 4-6 s, 1.5 m/s, warn 1.5 s, 3 m/s, hold 3 m) | pass |
| Roller phases: warn 1.5 s, roll (14.2 m at 2 m/s = 7.1 s), pop 0.35 s, rest 2 s, then warn again | pass |
| Log is alive and fixed at the far end while shaking; rolls toward the start (halfway at 7.7 m) | pass |
| No new log while Mikoy is within 3 m of the spawn spot (rest held for 20 s) | pass |
| A shaking log is also held while Mikoy is near, and rolls once she walks clear | pass |
| Hold does not apply at 3.5 m, or at 2.5 m above the spot | pass |
| hitRoller: "defeated" once on a rolling log, then "ignored"; a shaking log can be shot | pass |
| hitRoller: "ignored" on a resting or popped log; the next log comes round again after a shot | pass |
| rollerTouches: true on the log line, false 0.8 m along, true near the lane edge, false beyond it | pass |
| rollerTouches: 0.5 m up still touches (low jump), 0.9 m up clears; false while shaking, resting or popped | pass |
| rollingLane sweep: speed clamped to 1-3 m/s, length 10-40 m, log starts 1.2 m before the end, pops 0.6 m in | pass |
| gemSidePath sweep (5670 param sets): detour always 10-25 m, gems 2-4 | pass |
| Detour value equals detourLength for the main straight | pass |
| Gems lie beyond the main path, on the chosen side; gems 0 -> 2 and 9 -> 4 | pass |
| Rail stays on the main path (two points, centre line, exit at the far end), for every param in the sweep | pass |
| Walk route in, along the side past the gems, and out: every 0.1 m stands on floor (33720 samples, 3 cursors, both sides) | pass |
| Gems on the side path in the local frame for 3 cursors (origin, yaw 90, yaw 180) | pass |
| Rider at the centre is carried the whole slide (update each step), height and sideways unchanged, ends at z=7.5 | pass |
| Rider standing still through the slide (update + move) never leaves the ground | pass |
| Rider 2.5 m above is carried; rider 5 m above is not | pass |
| Rider on the static lead floor, or beside the platform, is not carried | pass |
| onMover true only on the platform (not on static floor, not 0.5 m above) | pass |
| update() without movers is a no-op | pass |
| Kid-friendly guard: a rider cannot run off the open side of the platform (x stays on it) | pass |
| Rider can step from the far end onto the static tail floor (same height) | pass |
| Walk bot finishes the demo stage: goal, 0 falls | pass |
| Sprint bot finishes the demo stage: goal, 0 falls | pass |
| Walk bot waits at gaps (516 frames) and rides the platforms (660 steps) | pass |
| Sprint bot waits at gaps (355 frames) and rides the platforms (495 steps) | pass |
| Walk and sprint bots jump the logs they meet (1 and 2 log jumps), no hits | pass |
| Never-jumping bot: presses no jump, touches a log 26 steps, loses 1 heart, later touches ignored (invulnerability) | pass |
| Existing 12-type SETPIECES test (`tests/setpieces.test.mjs`) left unchanged; passes | pass |
| `npm test` (full suite) | pass (666 pass, 0 fail, 1 known todo) |
| `npm run build` | pass |

## Failures

None in the final runs.

While writing the checks, four of my own expectations were wrong. Each was fixed in the test, not in the app code:

1. `movers.test.mjs`, rolling-lane position: I counted the roll time from the start of the warning instead of the start of the roll. Fixed by stepping until the roll phase begins.
2. `movers.test.mjs`, sweep: I checked progress at t=0, which is not the start of the cycle when `phase` is not 0. Fixed to use t = -phase.
3. `movers-collision.test.mjs`, start check: I expected `onMover` false before the first `update`. The world places the platform at its start when it is created, so true is correct. Fixed.
4. `movers-collision.test.mjs`, far-end step: I started the rider at z=8.9, which is off the platform's old placement. Changed to start on the centre (z=7.5) and walk 3.3 m onto the tail floor.
5. `sidepaths.test.mjs`, route check: I took the main straight length from world z, which is wrong for rotated cursors. Fixed to use the local s of the rail end.
6. `movers-bot.test.mjs`, my bot had two faults, both fixed in the bot:
   - It jumped when the 0.4 m probe fell on a moving platform's edge (the platform was sliding into it). The step rule now only jumps for a finite drop or rise.
   - The "never jumps" bot still pressed jump for those steps. It now has jumps switched off entirely.
7. `movers-bot.test.mjs`, log-jump count: I first asserted at least 2 log jumps for each of the walk and sprint bots. The walk bot meets only one log in the run (on lane 1), because it passes lane 2 just after a log pops (the log is resting, so the bot is not touched). I lowered the check to at least 1 log jump per bot. I did not tune the bot to force an encounter with lane 2.

## Observations (not failures)

- **First log shakes at once.** `createRoller` starts with the rest timer full, so the first log of a lane starts shaking on the first physics step. The 2 s rest is skipped only at the very start. Between logs the rest works as designed. Worth a look if the designer meant the first log to wait.
- **Lane 2 is not covered by the walk bot.** The walk bot passes it between logs. The sprint bot does meet the lane-2 log and jumps it (at x=41.5, z=47.1), so the lane-2 jump is exercised, but only by sprint.
- **Demo stage dependency.** `tests/movers-bot.test.mjs` reads `team/reports/T28-shots/demo-stage.json` in place. If that file moves or changes, the bot results change.

## Not run

- **main.js, hazards.js and the Babylon scene:** the real game loop and meshes need a browser and WebGL. `main.js` wiring (`world.update` before ground check, roller `touching` and `damage`, `damagePlayer`) was not run. The logic it calls was tested, and `damagePlayer` uses the same `hit()` the bots use.
- **Shots popping a log in game:** the logic (`hitRoller`) is tested. The bolt-to-log path through `bolts.fire` and `rollers.damage` was not run.
- **Screenshots:** `team/reports/T28-shots/` was not checked by me (the Coder made them in headless Chrome). Not part of the Tester's logic checks.
- **Gems collected by a route:** the side-path gems are placed correctly, but the bots do not collect them (they follow the rail). Gem pickup was not tested on the side path.
- **Stage load in a browser (`?stage=`):** not run (needs the browser).

## For the user's browser checklist

- The first moving platform slides across the gap at a steady pace and stops for a moment at each end. Mikoy stays on it while it slides and can step off at either end.
- The second platform (in the bend) also slides and carries Mikoy.
- The rolling log shakes and glows for about 1.5 s before it rolls toward Mikoy. Jumping over it avoids a heart loss. A magic shot pops it.
- The first log of each lane starts shaking straight away when the stage starts (see Observations).
- The gem side path is visible behind the hedge, its openings can be walked through, and the gems sit on the side path.
- The camera does not get stuck or jump when Mikoy rides a platform or when a log passes.

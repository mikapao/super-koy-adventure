# T25 test report

**Verdict:** PASS

The speed-run bot runs `public/stages/m2a-test.json` from spawn to goal with no falls, and every checkpoint segment takes at least 120 s (shortest 129.9 s). The test is parameterised by stage file and fails correctly on a short stage.

## Commands run

```
node --test tests/stage-length.test.mjs
STAGE_FILES=public/stages/sections-demo.json node --test tests/stage-length.test.mjs   (negative check, not part of npm test)
npm test            (rework run after the spawn-facing fix: exit 0, 540 tests, 539 pass, 0 fail, 1 todo; this file's 2 tests pass)
npm run build       (exit 0)
```

New file: `tests/stage-length.test.mjs` (2 tests per stage file; default stage m2a-test.json).

## Results

| Check | Result |
|---|---|
| m2a-test: speed-run bot reaches the goal from spawn, no falls (sim 806.4 s, 184 jumps, max 0.24 m off the rail) | PASS |
| m2a-test: every checkpoint segment >= 120 s (shortest 129.9 s, see table) | PASS |
| sections-demo (negative check): the bot reaches the goal, but segments 1.7 s, 15.3 s, 11.3 s, 2.9 s are all under 120 s | FAIL, as expected |

### Segment times, m2a-test.json

| Segment | Time |
|---|---|
| spawn -> cp1 | 141.8 s |
| cp1 -> cp2 | 129.9 s |
| cp2 -> cp3 | 129.9 s |
| cp3 -> cp4 | 129.9 s |
| cp4 -> cp5 | 144.6 s |
| cp5 -> goal | 130.3 s |

Total: 806.4 s at sprint speed (7 m/s, `sprintSpeed` in `src/config.json`). The shortest segment is 9.9 s above the minimum.

## How the bot works

- Real code: `createWorld` (collision), `createController` and `step` (controller), `createLoop` (fixed step), `closestOnRail` (rail), `assembleStage` (stage). Order per fixed step matches `physicsStep()` in `src/main.js`.
- Sprint on for the whole run. Jumps when the ground ahead drops or rises. Steers toward the rail 1.2 m ahead. Stuck after 8 s without rail progress.
- Checkpoints use the main.js rule: xz within `radius` (buildCheckpoint default 3) and feet within 2 m of the checkpoint height. Goal: radius 1.5 and height 2 (buildStage defaults).
- Segment times are the simulated time between first lighting each point. Written from scratch; the Coder's scratch bot was not copied. Its numbers reproduce to 0.1 s.

## Failures

None on m2a-test. The negative run on sections-demo failed as intended (segments under 120 s). That is not a defect; it shows the minimum check fires.

## Not run

- A human-paced playthrough: the bot is a speed run at sprint speed, so a real player will take longer. The 120 s minimum is a floor, not a target.
- Enemies, gems, health and damage: not simulated. The bot only checks movement, falls, checkpoints and the goal.
- Other stage files beyond the two above (forest, proto): not run. The file is parameterised with `STAGE_FILES` for when they are needed.
- The browser: not run.

## For the user's browser checklist

- On m2a-test, playing at a normal pace, do the five checkpoint segments feel long enough for a 7-year-old to enjoy (the bot's fastest times are at least 2 minutes)?
- Does the goal light up and clear the stage at the end of the last segment?

# T50-test: No sprint, walk speed only

**Verdict:** PASS

Tester: Logic Tester (Haiku 5.5). Job 2. Task file: `team/tasks/T50.md`. No application code was edited.

## Commands run

Before the test edits (baseline on the Coder's code):

```
npm test
npm run test:stages
```

After the test edits:

```
npm test
npm run test:stages
```

Output saved in the scratchpad as `npmtest-before-full.txt`, `stages-before.txt`, `npmtest-after.txt` and `stages-after.txt`.

## Test changes made (what was wrong and what changed)

| File | What was wrong | Change |
|---|---|---|
| `tests/input.test.mjs` | Three tests asserted sprint is true for the touch sprint button, Shift, and gamepad RT/X. Sprint was removed (T50). | Renamed to "no sprint (T50)". They now assert `sprint` stays false. The touch test uses the jump and shoot buttons, since there is no sprint button. Jump, shoot and B still have checks. |
| `tests/stages/stage-length.mjs` | Speed-run bot used `sprint: true` and rule (d) released sprint near gaps. The 1500 s cap comment described sprint times. | Bot runs `sprint: false` (walk, 4 m/s). Rule (d) removed. Header and cap comment updated. Cap `MAX_SIM_S` left at 1500 s. |
| `tests/v2-demo-run.mjs` | Shared runner: `sprint && !gapWithin3`. Cache keyed by sprint. | Bot always `sprint: false`. Rule (d) removed. `runOnce(file)` now caches per file, so the walk and "sprint" runs share one result. Callers still pass the second argument; it is ignored. |
| `tests/stages/forest-v2-bots.mjs` | Same sprint input and rule (d) as above. | `sprint: false` always; rule (d) removed. The walk and "sprint" run files still call it with their mode, and the two now give the same result. |
| `tests/movers-bot.test.mjs` | `botSpeed` used `sprintSpeed` for the sprint bot; sprint bot ran `sprint: true`. | `botSpeed = walkSpeed`; `input.sprint = false`; the SPRINT bot is called with `sprint: false`. Test names kept. |
| `tests/v2-demo-bots.test.mjs` | Header described the sprint rule. Test names and loops unchanged. | Header updated only. |

Files that needed no change: `tests/stages/stage-length-forest.test.mjs`, `tests/stages/stage-length-m2a.test.mjs`, `tests/stages/forest-v2-walk.test.mjs`, `tests/stages/forest-v2-sprint.test.mjs`, `tests/stages/v2-demo-m2a-walk.test.mjs`, `tests/stages/v2-demo-m2a-sprint.test.mjs`, `tests/stages/v2-demo-m2a.mjs` (they call the logic above and keep their assertions). `tests/shoot-buffer.test.mjs` has no `btn-sprint` mock, so it was not touched. `tests/controller.test.mjs` and `tests/mikoy.test.mjs` still test the controller's sprint speed and the mikoy "sprint" state; those stay as they are because `src/logic/controller.js` and `mikoy.js` are unchanged.

## Results

### Fast suite (`npm test`)

| Check | Before test edits | After test edits |
|---|---|---|
| Total tests | 1034 | 1034 |
| Pass | 1029 | 1032 |
| Fail | 3 | 0 |
| Skipped / todo | 1 / 1 | 1 / 1 |
| `touch: sprint button ...` | FAIL (by design) | PASS (now "touch: no sprint (T50)") |
| `keyboard: Shift is sprint and J is shoot` | FAIL (by design) | PASS (now "Shift does not sprint (T50)") |
| `gamepad: B shoots; RT and X sprint` | FAIL (by design) | PASS (now "RT and X do not sprint (T50)") |
| Every other fast test | PASS | PASS |

### Stage suite (`npm run test:stages`)

| Check | Before (sprint at 7 m/s) | After (walk, 4 m/s) |
|---|---|---|
| Total tests | 11 | 11 |
| Pass / fail | 11 / 0 | 11 / 0 |
| forest.json: speed-run bot reaches goal, 0 falls | PASS | PASS |
| forest.json: every checkpoint segment >= 120 s | PASS | PASS |
| m2a-test.json: speed-run bot reaches goal, 0 falls | PASS | PASS |
| m2a-test.json: every checkpoint segment >= 120 s | PASS | PASS |
| forest.json sprint bot (now walk): goal, 0 falls | PASS | PASS |
| forest.json walk bot: goal, 0 falls | PASS | PASS |
| m2a-test.json sprint bot (now walk): goal, 0 falls, lights every checkpoint in order | PASS | PASS |
| m2a-test.json sprint bot: every segment >= 120 s | PASS | PASS |
| m2a-test.json walk bot: goal, 0 falls, lights every checkpoint in order | PASS | PASS |

### New segment times (seconds)

Stage-length bot (`stage-length-forest`, `stage-length-m2a`) and the v2 bots give the same numbers, since they now walk.

**forest.json** (total sim 1459.7 s, 0 falls, 43 jumps, 8 moving platforms)

| Segment | Before (7 m/s sprint) | After (4 m/s walk) |
|---|---|---|
| spawn -> cp1 | 143.3 | 243.9 |
| cp1 -> cp2 | 144.0 | 242.7 |
| cp2 -> cp3 | 142.3 | 239.0 |
| cp3 -> cp4 | 148.4 | 251.6 |
| cp4 -> cp5 | 140.8 | 241.1 |
| cp5 -> goal | 141.4 | 241.4 |
| Total | 860.2 | 1459.7 |

**m2a-test.json** (total sim 1459.8 s, 0 falls, 160 jumps, no moving platforms)

| Segment | Before (7 m/s sprint) | After (4 m/s walk) |
|---|---|---|
| spawn -> cp1 | 157.5 | 255.4 |
| cp1 -> cp2 | 144.0 | 234.8 |
| cp2 -> cp3 | 143.9 | 234.8 |
| cp3 -> cp4 | 143.9 | 234.8 |
| cp4 -> cp5 | 160.9 | 264.5 |
| cp5 -> goal | 144.3 | 235.4 |
| Total | 894.5 | 1459.8 |

Every segment is above 120 s, so the segment rule passes with margin (the shortest is 234.8 s).

## Failures

None in the final runs.

Before the test edits, the fast suite had exactly the 3 expected failures in `tests/input.test.mjs` (they asserted sprint true). Those tests were updated to the agreed T50 behaviour. This is the change the task asked for, not a weakening: they now check that sprint stays false and that the other buttons still work.

## Observations (not failures)

1. **Time cap margin.** `MAX_SIM_S` in `tests/stages/stage-length.mjs` is 1500 s. The m2a-test speed-run took 1459.8 s, so the margin is about 40 s. A future stage change or a bot change could make it time out, and the bot would then report "timeout", which fails the goal test. I did not raise the cap, because the run passes. The owner or Commander can decide to raise it (for example to 2400 s, as in the v2 runner).
2. **Walk and "sprint" bots are now identical.** Both the walk and "sprint" checks run the same walk bot. The stage suite does twice the work it needs to for the same result. The names and checks are kept, as the task asked. A later cleanup could merge them.
3. **Controller unchanged.** `src/logic/controller.js` still has `sprintSpeed` 7 and a sprint cap, which its own tests (`tests/controller.test.mjs`) check. That is intentional: the game no longer passes `sprint: true`, so Mikoy stays at 4 m/s. The controller tests still pass.

## Not run

- **Git commands.** I attempted `git status` and `git log` to record the working tree. Both failed with "detected dubious ownership in repository". No git command that changes anything was run. Nothing was committed.
- **Live play on a phone or browser.** Not run; see the checklist below.
- **Frame rate and performance on the phone.** Not measured. Logic tests do not measure this.

## For the user's browser checklist

1. Touch screen (phone or tablet, landscape): there is no Sprint button. Jump and Shoot sit on the right side. Shoot is larger than before and sits where the old Sprint button was. Both are comfortable to press with a thumb and do not overlap.
2. Walking: Mikoy moves at a steady walking pace with the running animation while moving, and the idle pose when still. The pace should feel like the old walk, not the old sprint.
3. Keyboard: Shift does nothing special (Mikoy does not speed up). J shoots.
4. Gamepad: RT and X do not speed Mikoy up. B shoots.
5. Stage time: a full forest or m2a-test run now takes about 24 minutes at walk speed. Check that this is acceptable for the owner's level design.

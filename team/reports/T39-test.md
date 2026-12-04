# T39 test report

**Verdict:** PASS

## Commands run
```
node --test tests/shot.test.mjs tests/shoot-buffer.test.mjs
node --test tests/shoot-buffer.test.mjs
npm test
npm run build
```

## Results

New checks (11 in `tests/shot.test.mjs`, 10 in `tests/shoot-buffer.test.mjs`):

| Check | Result |
|---|---|
| shootTick: a press when ready fires at once | pass |
| shootTick: a press during the cooldown returns false, then fires on the first tick at readyAt with pressed=false | pass |
| shootTick: a buffered tap fires on the first 60 Hz frame at or after readyAt (frame 18), once only | pass |
| shootTick: two quick taps 0.05 s apart give exactly two shots, at 0 and 0.3 s | pass |
| shootTick: two taps inside one cooldown window give one buffered shot, not two | pass |
| shootTick: holding repeats every 0.3 s (frames 0, 18, 36, 54 in 1 s) | pass |
| shootTick: holding with a press on the first frame gives the same repeat, not an extra shot | pass |
| shootTick: pressed and held on one tick fires once; a second call at the same instant is refused | pass |
| shootTick: press during cooldown while held gives one shot at readyAt, then the hold repeat | pass |
| shootTick: nothing pressed or held never fires and leaves readyAt at -Infinity | pass |
| shootTick: a tap released before the cooldown ends fires exactly once | pass |
| touch Shoot: pointerdown and pointerup between two readInput() calls still latch one press, handed out once | pass |
| touch Shoot: readInput() does not consume the latched press | pass |
| touch Shoot: holding gives one press and a held level, no new latch each frame | pass |
| touch Shoot: a second tap after the first was taken latches again | pass |
| touch: a tap on the joystick side does not latch a shot | pass |
| keyboard J: keydown and keyup between two readInput() calls latch one press | pass |
| keyboard J: auto-repeat keydown with no keyup does not latch again | pass |
| keyboard J: a repeat keydown after a taken press does not latch | pass |
| gamepad B: a press edge latches once; holding does not latch again; release and press latches again | pass |
| gamepad B: a press and release between two readInput() calls still latches one press | pass |

Suite totals, from `npm test` (full run):

| Run | Tests | Pass | Fail | Skipped | Todo |
|---|---|---|---|---|---|
| `node --test tests/shot.test.mjs tests/shoot-buffer.test.mjs` | 62 | 62 | 0 | 0 | 0 |
| `node --test tests/shoot-buffer.test.mjs` | 10 | 10 | 0 | 0 | 0 |
| `npm test` | 933 | 931 | 0 | 1 | 1 |
| `npm run build` | n/a | exit 0, built in 42.61 s | | | |

The 1 skipped test is `m2b-demo: bridge ribbons dip on purpose...` (`no bridge ribbon in this stage`). The 1 todo test is the existing `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)` in `tests/barrier.test.mjs:84`. Node prints the todo under "failing tests" in its footer, but the summary counts it as todo, not fail. Neither is related to T39 and neither was changed.

Root cause check: the Coder's notes match the code I read. `takeShootPress()` is called once per rendered frame in `src/main.js:368` and fed to `shootTick`, and `src/core/input.js` latches on touch pointerdown on Shoot (line 92), KeyJ non-repeat keydown (line 12) and gamepad B rising edge (line 146). The tests above exercise those three latches and the cooldown buffer.

## Failures
None.

## Not run
- **Real browser touch.** The fake DOM in `tests/shoot-buffer.test.mjs` does not check that a real finger landing on the Shoot button produces `pointerdown` with `target` set to `#btn-shoot` (it passes the element directly). Real hit-testing is a browser check.
- **Real gamepad hardware.** Button edges were driven through a stubbed `navigator.getGamepads`.
- **Babylon loop timing.** `updateCombat` in `src/main.js` was not run. The test covers `shootTick` and the latch in isolation, not the frame loop or display rates above 120 Hz end to end.
- **Mutation check.** I did not break app code to confirm the new tests catch the old bug (app code is read-only for me). The auto-repeat test would fail if KeyJ latched on every keydown, by reading the assertions, but that was not run.
- **Pause and menu state (observation, not tested).** From reading `src/main.js` lines 480-488: while not playing, `readInput()` is not called, so a Shoot tap made during pause stays latched and could fire on the first frame after resume. I did not reproduce this. It is a small possible issue for the Coder or Commander to decide on.

## For the user's browser checklist
- On a phone, tap Shoot quickly several times while walking with the joystick and while jumping. Every tap should give a bolt, with taps during the cooldown delayed rather than lost.
- Hold Shoot: bolts should repeat about every 0.3 s.
- On a keyboard, tap J quickly several times; hold J and confirm it repeats without flooding.
- On a gamepad, tap B quickly and hold it.
- Pause during play, tap Shoot while paused, then resume. Check whether a bolt fires straight away (the observation above).

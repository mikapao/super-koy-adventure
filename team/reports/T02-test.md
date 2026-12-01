# T02 test report (rework run)

**Verdict:** PASS

This is the rework run. The first run (before the Coder's `pendingJump` fix) gave FAIL: 87 pass, 3 fail, all from a jump press dropped on zero-sub-step frames at 144 and 240 fps. The Coder then added a `pendingJump` flag to `proto/babylon/src/main.js`. I updated the test's copy of the frame loop to match it, and extended the copy check to require the new lines. The assertions are unchanged. The rework run is 90 of 90 passing.

## Commands run
```
cd "E:/Dev/project-hq/super-koy-adventure"
node --test tests/                          # exit 0: 90 run, 90 pass, 0 fail   (rework run)
node --test tests/controller.test.mjs        # 32 pass, 0 fail
node --test tests/rail.test.mjs              # 19 pass, 0 fail
node --test tests/jump-fixed-step.test.mjs   # 8 pass, 0 fail
node --test tests/input.test.mjs             # 27 pass, 0 fail
node --test tests/stats.test.mjs             # 4 pass, 0 fail
cd proto/babylon
npm run build                                # exit 0, built in 1.84 s
```
First run, for the record (before the fix): `node --test tests/` exit 1, 90 run, 87 pass, 3 fail. Probe run (`press-probe.mjs`, scratchpad, outside the repo, old loop without `pendingJump`): press lost for 0/24 timings at 30, 60, 120 fps, 5/24 at 144 fps, 12/24 at 240 fps. The probe copies the old loop, so it does not measure the fixed code.

## Results

| Check | Result |
|---|---|
| T01 baseline: controller and rail (51 checks, unchanged) | PASS (51/51) |
| Crit 7: jump apex identical at 30, 60, 120 fps (1.6373 m each, fixed 1/120 step) | PASS |
| Crit 7: apex within 3 % of 1.6 m design (1.6373 m, +2.3 %) | PASS |
| Crit 7: jump press gives exactly one jump at 30, 60, 120, 144, 240 fps | PASS (was FAIL in first run) |
| Crit 7: apex at 144 and 240 fps matches the 30/60/120 value (within 0.01 m) | PASS (was FAIL in first run) |
| Crit 7: apex seen at frame ends within 0.03 m of physics apex, at all 5 rates | PASS (was FAIL in first run) |
| Crit 7: control, no fixed step, apex spread across 30/60/120 fps > 0.02 m | PASS |
| Crit 7: a 0.25 s stall runs at most 24 sub-steps, then the accumulator resets | PASS |
| Crit 7: `main.js` still has the constants and lines the test copies, including the four new `pendingJump` lines | PASS |
| Crit 2 and 3: touch stick dead zone (5 px and 6 px give 0; 7 px gives (7/60 - 0.1)/0.9) | PASS |
| Crit 1: stick output at 30 px right gives (0.5 - 0.1) / 0.9 | PASS |
| Crit 1: stick up is forward (y positive), left is x negative | PASS |
| Crit 1: drag past 60 px radius clamps to full deflection; down gives y = -1 | PASS |
| Crit 1: diagonal at the edge keeps magnitude (no overshoot) | PASS |
| Crit 1: releasing the finger returns the stick to 0 | PASS |
| Crit 1: a touch on the right half does not start the stick | PASS |
| Crit 1: a second finger on the left does not take over the stick | PASS |
| Crit 2: move and jump at the same time (multi-touch) both work; jump fires once | PASS |
| Crit 2: jump button release clears jumpHeld | PASS |
| Crit 2: sprint button is held sprint and does not jump | PASS |
| Crit 2: shoot button sets shoot while held | PASS |
| Crit 2 and 5: touch and keyboard inputs merge; combined magnitude clamped to 1 | PASS |
| Crit 3: gamepad stick 0.5 gives (0.5 - 0.15) / 0.85 | PASS |
| Crit 3: gamepad inside 15 % dead zone gives 0 | PASS |
| Crit 3: gamepad full deflection gives 1; stick up (axis -1) gives y = 1 | PASS |
| Crit 3: disconnected pad ignored | PASS |
| Crit 3: A (button 0) jump is an edge press, held while down | PASS |
| Crit 3: B (1) shoots; RT (7) and X (2) sprint | PASS |
| Crit 3: touch UI hides while a pad is used and returns on the next touch | PASS |
| Crit 5: fullscreen requested once on first touch; landscape lock attempted (stubbed) | PASS (stub only) |
| Keyboard: Space jump press once, held after; auto-repeat does not re-queue | PASS |
| Keyboard: WASD and arrows; diagonal W+D normalised to length 1 | PASS |
| Keyboard: Shift sprint, J shoot | PASS |
| Crit 4: no overlay and no-op `frame()` without `?stats` | PASS |
| Crit 4: 50 fps steady gives fps 50, min 50, frame 20.0 ms, first frame 0 ms | PASS |
| Crit 4: time to first frame measured from the start time | PASS |
| Crit 4: min fps over 10 s keeps a 1 s dip for 10 s, then drops it | PASS |
| Crit 6: `npm run build` in `proto/babylon` | PASS (exit 0) |

Totals: 90 checks, 90 pass, 0 fail.

## Failures

None in this run.

First-run failure, now fixed (for the record): a jump press was dropped on any frame with zero fixed sub-steps. `input.js` cleared the queued press when `readInput()` returned (lines 158-160), and `main.js` cleared `jumpPressed` only inside the sub-step loop. At 144 and 240 fps the jump did not happen (apex 0.0000). The Coder's fix stores the press in `pendingJump` and clears it only after a sub-step consumes it (`main.js` lines ~143, 192-203). I read that code, and the tests now pass against it.

### Test-side corrections made during this run
- `tests/jump-fixed-step.test.mjs`: `frameLoop()` now mirrors the new loop (pending flag set from the press, copied into `inp.jumpPressed` each frame, cleared after a sub-step consumes it). The `state` objects in the settle loop, `jump()` and the stall test now carry `pendingJump`.
- The copy check now also requires `let pendingJump = false;`, `if (inp.jumpPressed) pendingJump = true;`, `inp.jumpPressed = pendingJump;` and `pendingJump = false;`.
- No assertions were changed.

Earlier in the first run I also added a guard to the frame-end test (`apex > 1.5`), because it had passed vacuously at 144/240 fps. That guard is still in place.

## Not run
- **Real browser and devices:** the dev server was not started and no page was opened. The 3-D scene, camera, collision in play, and frame timing in a real browser were not run.
- **Real touch:** multi-touch, the joystick appearing under the thumb, and button sizes on screen were not run. `input.js` was driven through captured handlers with stubs.
- **Touch-button shoot flash:** `classList` is stubbed, so the flash class is not checked.
- **Real gamepad hardware:** `navigator.getGamepads` was stubbed. Gamepad needs https, which was not available.
- **Fullscreen and orientation:** only the request and lock calls were checked with stubs. Whether the browser actually goes fullscreen or locks landscape was not checked.
- **`main.js` loop itself:** `main.js` imports Babylon and cannot run in Node. `jump-fixed-step.test.mjs` runs a copy of the loop. The copy check confirms the key lines still exist in `main.js`, but does not run `main.js`. A drift in the loop's logic that keeps the same lines would not be caught.
- **Frame rates below 30 fps and refresh rates other than the five tested:** not tested.
- **`?stats` on screen:** the overlay text was checked, not its placement or readability.
- **Stick position:** the joystick base is placed under the thumb by DOM code in `input.js`. The tests do not check placement.

## For the user's browser checklist
- Open `npm run dev` (or the Pages build) on a phone or tablet. The joystick should appear under the left thumb, and a 60 px radius feels right.
- Check the Jump, Sprint and Shoot buttons are at least 80 px and that Jump is the largest. Check you can hold a direction and press Jump together.
- Check the page does not scroll, zoom or select text while you touch it.
- On Android Chrome, the first touch should ask for fullscreen and switch to landscape. Check what iPhone Safari does; iPhone may not support element fullscreen.
- With a gamepad on https: A jumps, B shoots, RT or X sprints, and the touch UI hides while the pad is in use and reappears after a touch.
- Add `?stats` to the URL. Check the four numbers look plausible against the browser's own frame timing.
- Jump on a 120 Hz or 144 Hz screen and check it jumps every time you press, not just most of the time. The fix is verified in Node only.
- Check the jump height feels the same on a 60 Hz and a high-refresh device. The test says 1.637 m; the design says 1.6 m.

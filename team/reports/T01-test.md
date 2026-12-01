# T01 test report

**Verdict:** PASS

Scope: logic tests for `proto/babylon/src/logic/controller.js` and `rail.js`, plus `npm run build` in `proto/babylon`. No baseline suite existed, so this is the first suite. Browser behaviour is not covered (see Not run).

## Commands run
```
cd "E:/Dev/project-hq/super-koy-adventure"
node --test tests/controller.test.mjs tests/rail.test.mjs
node --test tests/
cd proto/babylon
npm run build
npm run build   (second run, to read the exit code: 0)
node --input-type=module -e "..."   (probe: rail point height on the ramp; apex at 60, 120, 600 fps; tap apex at 1, 6, 9 frames)
```
First run of the controller/rail tests: 49 run, 47 pass, 2 fail. Both failures were errors in my test expectations (see Failures). After correcting them: 51 run, 51 pass, 0 fail. `node --test tests/` (directory form) also gives 51 pass.

File names: the task said `.test.js`, but the project root has no `package.json`, so `.js` files there would load as CommonJS and fail on `import`. I used `.mjs` as the Commander asked.

## Results

| Check | Result |
|---|---|
| spec.json player values match design table (walk 4, sprint 7, accel 30, decel 40, jump 1.6, g 25, fall x1.6, cut x0.5, coyote 0.12, buffer 0.15) | PASS |
| createController accepts full spec or spec.player | PASS |
| Accel from rest: one frame = 30 x dt | PASS |
| Walk caps at 4 m/s, no overshoot | PASS |
| Sprint caps at 7 m/s | PASS |
| Sprint reaches cap in about 0.233 s | PASS |
| Decel at 40 m/s^2 and stops (snaps to 0) | PASS |
| Reversing direction uses accel rate | PASS |
| Walking backwards gives -4 m/s | PASS |
| Diagonal input normalised (speed 4, not 5.66) | PASS |
| Half stick gives 2 m/s | PASS |
| Input above 1 clamped | PASS |
| Missing moveX/moveY treated as 0 | PASS |
| Jump velocity = sqrt(2 g h) = sqrt(80) | PASS |
| Jump apex with a fine step (1/600 s) is 1.6 m (within 0.01) | PASS (1.6075 m measured; see note) |
| Jump apex at 60 fps is 1.675 m | PASS as recorded (see Findings F1) |
| Variable jump: release on first air frame halves upward speed | PASS |
| Variable jump: holding Space gives no cut | PASS |
| Variable jump: 6-frame tap apex 1.025 m vs held 1.675 m | PASS |
| Variable jump: release on first frame apex 0.549 m | PASS as recorded (see F2) |
| Variable jump: cut applies once only | PASS |
| Fresh jump not reset by stale grounded=true | PASS |
| Fall gravity 40 m/s^2 once vy < 0 (base 25 while rising/at apex) | PASS |
| Grounded with no jump keeps vy 0 | PASS |
| No jump without a press | PASS |
| Coyote: jump 7 frames (0.117 s) after leaving ledge works | PASS |
| Coyote: jump 8 frames (0.133 s) after leaving ledge does not work | PASS |
| Coyote used up: no double jump in air | PASS |
| Buffer: press 5 frames before landing jumps on landing | PASS |
| Buffer: press 12 frames (0.2 s) before landing does not | PASS |
| Buffer: press while grounded jumps at once | PASS |
| Zero dt leaves velocity unchanged | PASS |
| closestOnRail: straight, point beside rail | PASS |
| closestOnRail: clamps before start and past end | PASS (2 checks) |
| closestOnRail: tangent is unit length, y = 0 | PASS |
| closestOnRail: corner, first leg | PASS |
| closestOnRail: corner, second leg (turned left, -x) | PASS |
| closestOnRail: outside the turn snaps to corner | PASS |
| closestOnRail: spec corridor at x=-30 gives t = 80.4996 | PASS |
| closestOnRail: spec first straight, t = z | PASS |
| closestOnRail: spec corridor entrance on x=0 | PASS |
| cameraTarget: 7 m back, 3.5 m up, look 3 m ahead, 0.8 high (straight) | PASS |
| cameraTarget: accepts full spec or spec.camera | PASS |
| cameraTarget: player height moves camera and look point equally | PASS |
| cameraTarget: lateral follow = 0.5 x offset from rail | PASS |
| cameraTarget: camera always behind and looking forward (straight) | PASS |
| cameraTarget: walking backwards (z 30 to 10) retreats, forward stays +z | PASS |
| cameraTarget: walking backwards through spec corner, forward never reverses | PASS |
| cameraTarget: corner, camera on previous leg, looks round corner | PASS |
| cameraTarget: near spawn the camera extrapolates to z=-5 (recorded) | PASS as recorded (see F4) |
| `npm run build` in proto/babylon | PASS (built in 2.07 s, exit 0, index bundle 966.57 kB, 230.60 kB gzip) |
| No top-level `await` in src (grep) | PASS (no matches) |

Totals: 51 unit checks run, 51 pass, 0 fail. Plus 1 build check, pass.

## Failures

Two checks failed on the first run. Both were wrong expectations in my tests, not controller bugs. I corrected the tests and said so here.

1. **Test: "jump: held the whole rise reaches 1.6 m apex (within 0.05 m)"** at `tests/controller.test.mjs` (now replaced).
   - Expected: apex 1.6 m +/- 0.05 m at 60 fps.
   - Got: apex 1.675 m.
   - Cause: the test integrated height with semi-implicit Euler (`y += vy * dt` using the vy returned by `step`). That gives a discrete apex that overshoots the continuous value 1.6 m by about 0.075 m at 60 fps. The controller's continuous apex is exactly sqrt(80)^2 / (2 x 25) = 1.6 m. I split this into a fine-step test (1/600 s, within 0.01 m, measured 1.6075) and a 60 fps test that pins the recorded 1.675 m.

2. **Test: "variable jump: a short tap gives a clearly lower apex than a held jump"** at `tests/controller.test.mjs` (now replaced).
   - Expected: tap apex < 0.5 m.
   - Got: 0.549 m.
   - Cause: a release on the first air frame still lets that frame rise at full speed (sqrt(80) x dt = 0.149 m) before the cut applies. A 1-frame release is not a realistic tap, so I now test a 6-frame (0.1 s) tap (apex 1.025 m) and record the 1-frame case separately.

## Findings (not failures, observed while testing)

- **F1. Jump height depends on frame rate.** Held-jump apex with the caller's integration (`position += vy * dt`) measured 1.675 m at 60 fps, 1.637 m at 120 fps, 1.608 m at 600 fps. The continuous value is 1.6 m. Expect a jump about 5 % higher at 60 fps than the design value. `proto/babylon/src/main.js` line 138 clamps dt to 0.05 s, so a slow device jumps higher still. Did not measure below 60 fps. The Coder may want to use an exact or sub-stepped integration, or accept it as tuning.
- **F2. Variable jump has a one-frame floor.** The cut only applies after the first air frame, so a press-and-release within one frame still rises about 0.15 m at full speed. Minor.
- **F3. `closestOnRail` returns the wrong `point.y` on sloped segments.** `rail.js` line 37 stores `y: s.a[1]`, the start height of the segment, not the interpolated height. Probe: on the spec ramp at x=-38 the point y is 0 (the track height there is 1). `cameraTarget` uses the player's y, not `point.y`, so the slice is not affected today. Not covered by a failing test (I did not add one), so it is a recorded observation.
- **F4. Camera extrapolates behind the start.** At the spawn (z=2) the camera target is z=-5, beyond the first track piece. Recorded as current behaviour; nothing in the slice is behind z=0 at the start, so no visible effect was seen in code.
- **F5. Degenerate rail.** If every rail point is the same, `closestOnRail` will throw (`best` stays null). Not reachable with the spec. Not tested.

## Not run

- **Min camera distance (2 m) and wall pull-in.** The clamp is in `proto/babylon/src/main.js` `updateCamera` (lines 106-125), which uses Babylon `scene.pickWithRay`. Not in the pure modules, so not testable under `node --test` without a WebGL/NullEngine harness. Not verified.
- **Falling respawn at checkpoints, goal "Goal!" with Restart.** These live in `main.js` and the DOM. Not run.
- **`collision.js`** (walls, gaps, steps, ramps). Not in T01's test list. Not run.
- **Rendering, sky gradient, blob shadow, flat colours, `npm run dev`.** Need a browser. Not run.
- **Keyboard input (`input.js`).** Needs the DOM. Not run.
- **Frame rates below 60 fps for F1.** Not measured.

## For the user's browser checklist

- Jump feel: does a held jump feel right at about 1.6 m, and does a quick tap give a visibly lower hop?
- Coyote and buffer feel: walking off a ledge and pressing Space just after should still jump; pressing just before landing should jump on landing.
- Sprint vs walk: is the difference obvious, and does the stop feel snappy rather than slippery?
- Camera: stays behind and above, does not spin when walking backwards, and does not sit inside the walls of the narrow corridor (piece 4).
- Camera at the corner: does it look round the 90 degree turn readably?
- Respawn: falling off the track returns to the last checkpoint (start, after step 3, after step 5).
- Goal: touching the flag shows "Goal!" and Restart.
- Blob shadow under the player, sky gradient and flat colours look as designed.
- Jump height on the S23+ (frame rate may differ from 60 fps; see F1).

# T20 test report

**Verdict:** FAIL (5 expected failures, all from the pickTarget defaults still being 14 m / 35 deg in `src/logic/shot.js`; they should pass once the defaults are switched to `AIM`)

## Commands run
```
node --test tests/shot.test.mjs tests/enemy.test.mjs
npm test
```
Also run once in a scratch copy (not in the project): `tests/enemy.test.mjs` against a copy of `src/logic/enemy.js` with the `e.t = 0;` reset in the idle far branch removed (to simulate the pre-T20 immediate-wobble behaviour).

## Results

Totals for `npm test`: 316 tests, 311 pass, 5 fail. The 5 failures are the same ones listed under Failures.

| Check | Result |
|---|---|
| AIM constant is 16 m and 45 deg | pass |
| Enemy at exactly 16 m is targeted (default range) | FAIL |
| Enemy at 16.01 m is not targeted (default range) | pass |
| Range is flat distance: 16 m across x counts | FAIL |
| Passing AIM gives the same answer as the defaults at 16 m / 45 deg | pass |
| Enemy at 44 deg is targeted (default cone) | FAIL |
| Enemy at exactly 45 deg is targeted (default cone) | FAIL |
| Enemy at 46 deg is not targeted | pass |
| Cone symmetric: -45 deg targeted, -46 deg not | FAIL |
| Enemies all out of range gives null (z 17 m, -20 m) | pass |
| steerBolt returns a unit vector toward the target (3,4,0 gives 0.6, 0.8, 0) | pass |
| steerBolt from a non-origin position, target behind gives -z | pass |
| steerBolt changes only the direction, not the bolt position | pass |
| steerBolt turns a wrong-way bolt straight at the target in one call | pass |
| steerBolt unchanged when on top of the target | pass |
| steerBolt unchanged within 1e-7 m of the target | pass |
| Sweep: 720 simulated bolt flights (18 m/s, dt 1/60, 1 to 16 m, 12 bearings, 2 start facings, 6 target motions incl. 8 m/s crossing and running away): all hit within 3 s and 30 m | pass (worst hit 1.55 s, worst path 27.9 m) |
| Stationary target 16 m away, bolt starts facing away, hits within 3 s | pass |
| Patrolling enemy, player far for 10 s: stays idle, idle timer 0 | pass |
| After patrolling, player comes near: idle at 0.75 s, wobble at 1.0 s | pass |
| Player arrives mid-patrol: idle at 0.75 s near, wobble at 1.0 s near | pass |
| Existing enemy tests (30, unchanged) | pass, none pinned the old immediate-wobble behaviour |

Existing shot tests that did not change (cooldown, nearest wins, dead enemies, origin offset, 34 deg in-cone, -34 deg, 60 deg out, custom range/cone options) all pass.

## Failures

All five are in `tests/shot.test.mjs`. They are the default-value checks that now pin 16 m / 45 deg. The app code still has the 14 m / 35 deg defaults, as the Coder noted, so they fail until the Commander switches the defaults.

1. **Enemy at exactly 16 m is targeted (default range)**, `tests/shot.test.mjs` line 119. Expected the enemy at z=16 to be returned. Got `null`. Cause: `pickTarget` default `range = 14` in `src/logic/shot.js` line 30.
2. **Range is flat distance: 16 m across x counts**, line 129. Same cause (range default 14).
3. **Enemy at 44 deg is targeted (default cone)**, line 149. Expected the enemy at 44 deg to be returned. Got `null`. Cause: `coneDeg = 35` default in `src/logic/shot.js` line 30. This test was added by me as the new in-cone edge.
4. **Enemy at exactly 45 deg is targeted (default cone)**, line 154. Same cause (cone default 35).
5. **Cone is symmetric: -45 deg targeted, -46 not**, line 165. Got `null` for the -45 deg edge. Same cause (cone default 35).

Expected after the switch: all 5 pass with no other change.

## Changes to tests (what was wrong and what I did)

- `tests/shot.test.mjs`: the pickTarget range and cone checks were pinned to 14 m / 35 deg. Changed to 16 m / 45 deg, as the task asked. Titles updated. The `enemy at 34 deg` test is unchanged and the `enemy at 44 deg` check is new. The out-of-range fixture used z = 15 m, which is now inside 16 m, so I changed it to z = 17 m. Without that change the test would have started failing for the wrong reason.
- `tests/shot.test.mjs`: imports `steerBolt`, `AIM` and `ENEMY` (from `src/logic/enemy.js`, for the hit radius 0.6 m).
- `tests/enemy.test.mjs`: three new idle-wait tests added. No existing test was changed.
- No app code was edited.

## Notes on the tests

- The steerBolt sweep uses the bolt's hit radius `ENEMY.radius` (0.6 m) and aims at target y + 0.6 m, which matches the Coder's note for `bolt.js`. These numbers are my assumption from the notes. The real hit test in `bolt.js` was not read and may differ.
- The sweep also checks the 30 m flight limit from `bolt.js`. The worst case was 27.9 m, so it is close to the limit.
- The mutant check: with the idle reset removed, the 3 new idle-wait tests fail (3 of 33 enemy tests). So they do catch the old behaviour.
- Git could not be used to read the committed `enemy.js` because the repository reports a dubious ownership error. I did not change git config. The mutant check used a manual edit of a scratch copy instead.

## Not run

- **Bolt flight in the game (`src/actors/bolt.js`)**: imports Babylon, so it cannot run in node. The fade when the target dies, the 3 s / 30 m stop, and the sparkle are not tested. Browser check only.
- **Lock marker (`src/actors/lockMarker.js`)**: Babylon actor, not testable in node. The ring is hidden when no target, and it is not flashing. Browser check only.
- **Wiring in `src/main.js`**: the shot uses `AIM` and the marker shares the same target. Not tested in node.
- **`npm run build`**: not part of this job (the task said run `npm test`). The Coder reports it green, but I did not run it.
- **Enemy idle timer reset after a near-then-far again**: not pinned by a test. The spec only says the first wobble waits after leaving patrol.

## For the user's browser checklist

- Pick the enemy 15 m away and fire. The bolt should curve onto it even if you turn away after firing.
- Enemy at the edge of the view, about 40 deg off: the lock marker should appear above it.
- Stand next to a patrolling enemy after it has been walking for a while. It should pause for about one second before it wobbles, not wobble at once.
- The lock marker should hide when nothing is in the cone, and should not flash.

# T61 Test Report: more enemies, 4 shots, star shot

**Verdict: PASS**

Tester: Logic Tester (Haiku 5.5). Scope: independent re-run of the Coder's claims. No app code or tests were edited. No git commands were run.

## Commands run

```
npm test
node team/reports/T61-shots/check-enemies.mjs 1.5
npm run test:stages
```

Hp check was a read of `src/logic/enemy.js` (no command).

## Results

| Check | Result | Pass/Fail |
|---|---|---|
| `npm test`: tests | 1148 | info |
| `npm test`: pass | 1146 | Pass |
| `npm test`: fail | 0 | Pass |
| `npm test`: skipped / todo | 1 / 1 | info (todo is a known-limitation test in `tests/barrier.test.mjs:84`, marked `todo`, so it does not count as a fail) |
| `check-enemies.mjs 1.5`: per segment | 29, 29, 26, 30, 30, 34 (total 178) | Pass (>= 24 each) |
| `check-enemies.mjs 1.5`: max enemies within 15 m | 3 (at x 60.46 and 225.50) | Pass (rule: <= 3) |
| `check-enemies.mjs 1.5`: min distance to checkpoint or start | 10.1 m | Pass (rule: >= 8 m) |
| `src/logic/enemy.js`: `ENEMY.hp` | 4 | Pass |
| `src/logic/enemy.js`: `ENEMY_KINDS` hp (mushroom, sprout, stump) | 4, 4, 4 | Pass |
| `npm run test:stages`: total | 11 pass, 0 fail, 0 skipped | Pass |
| forest walk bot: outcome, falls | goal, 0 falls | Pass |
| forest sprint bot: outcome, falls | goal, 0 falls | Pass |
| forest speed-run (length check): outcome, falls | goal, 0 falls | Pass |
| forest segment times (walk and sprint, same) | spawn->cp1 243.9 s; cp1->cp2 242.7 s; cp2->cp3 239.0 s; cp3->cp4 251.6 s; cp4->cp5 241.1 s; cp5->goal 241.4 s | Pass (all >= 120 s) |
| m2a-test.json walk, sprint, speed-run | goal, 0 falls, segments 234.8 to 264.5 s | Pass |
| m2b/sections demo bots | goal, 0 falls | Pass |

Stage-run durations: forest sprint 124.3 s, forest walk 123.5 s, speed-run 110.1 s (wall clock).

## Failures

None.

## Notes

- The `npm test` output prints an assertion trace for `tests/barrier.test.mjs:84`. This is the `todo` test ("KNOWN LIMITATION - one 60 m move jumps over the wall"). The summary shows `fail 0` and `todo 1`, so it is an expected failure and not counted against the verdict. It is not related to T61.
- The enemy count the Coder reported (178) matches the count I measured (29/29/26/30/30/34).

## Not run

- Screenshots, drive.mjs draw-call and shader-compile numbers, and `npm run build`: not part of this job. The Coder's notes say the build passed, but I did not re-run it.
- Visual checks of the star shot, hit flash and sparkle trail: these need a browser. See the checklist below.

## For the user's browser checklist

- Star shot: a small gold 5-point star leaves Mikoy's hand, spins, and leaves a short trail of tiny pale-yellow sparkles that fade out.
- Hit feedback on each enemy kind (mushroom, sprout, stump): a visible flash and squash-and-pop on each hit, and it takes 4 hits to defeat each kind.
- A forest stretch with more enemies feels busy but not crowded, and the enemies do not pile up near checkpoints or the start.
- Phone feel and frame rate with 2.7x enemies in view (the Coder measured draw calls at 104/123/115 on High, up from 85/110/91 at T56).

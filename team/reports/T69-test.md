# T69-test report

**Verdict:** PASS

## Commands run
```
node --test tests/boss.test.mjs
npm test
```

## Results

Boss file (`tests/boss.test.mjs`): 22 tests, 22 pass, 0 fail.

| Acceptance item | Checks | Result |
|---|---|---|
| 1. Full bot fight, 3 rounds, phase order and damage strings | A1 full fight; A1 extra rebuild length | PASS |
| 2. Alive flags per phase; rejected hits change nothing | A2 alive flags and ignored hits | PASS |
| 3. Throws: startDelay, round intervals, maxRocks, none outside fence, landings in arena | A3 first throw and intervals (rounds 1-3); A3 no throws in open/rebuild/defeated; A3 arena clamp (far Mikoy); A3 landings near Mikoy inside arena; A3 maxRocks cap (forced) | PASS |
| 4. hitPlayer: on target, 1.9 m away, 1.5 m up | A4 on target; A4 1.9 m away; A4 1.5 m up; A4 extra edges (1.75 m, feet 0.9 m up, feet -1.5 m) | PASS |
| 5. restartBoss mid round 2; no-op on idle and defeated | A5 mid round 2; A5 extra from open/rebuild; A5 idle and defeated no-op; A5 extra startBoss outside idle | PASS |
| 6. rockPos: from in windup, target on ground at landing, top 3 m above higher end | A6 windup/landing/mid-flight; A6 extra out-argument reuse | PASS |
| 7. bossBar fractions; null outside fence/open | A7 fractions (0.8 fence, 0.75 bear), null in idle/rebuild/defeated | PASS |
| 8. No Babylon, document or window in the module | A8 source grep (also no import lines) | PASS |
| 9. Full `npm test` passes | npm test totals below | PASS |

Extra checks (not in the acceptance list): a rock thrown before the fence breaks lands during the open phase; `zonePulse` is 0 at the throw and 1 at landing.

`npm test` totals: 1216 tests, 1214 pass, 0 fail, 1 skipped, 1 todo. The baseline in T69 was 1192 pass / 0 fail / 1 skipped / 1 todo; the 22 new boss tests account for the difference (1192 + 22 = 1214).

Note on the npm log: node prints the TODO test (`barrier: KNOWN LIMITATION - one 60 m move jumps over the wall`) under a "failing tests" heading. It is counted as a todo, not a failure, and the summary line says `fail 0`.

## Failures
None in the final run.

During writing, one of my own checks failed on its first run: the A1 phase list was missing the starting `"fence"` because the test helper records only changes after the call. The module was correct; I fixed the test to seed the starting phase and reran it. No application code was changed.

The maxRocks check (A3) temporarily sets `BOSS.throwEvery[0] = 0.05` to force the cap. It restores the original table in a `finally` block.

## Not run
- Wiring into the game, the red zone, the bear's visuals, and the in-game feel of the throws and hits: T70 scope, and a browser check.
- `npm run test:stages`: not in scope for T69 and not run.

## For the user's browser checklist
- Once T70 wires the fight in: the red landing zone is visible before each rock lands, and the bar label reads "fence" then "bear".
- The fence and bear feel fair for a 7-year-old on a phone (throw gaps of 3.0, 2.6 and 2.2 seconds, 25 fence shots, 20 bear shots).

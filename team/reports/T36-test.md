# T36 test report

**Verdict:** PASS

## Commands run
```
node --test tests/enemies-v2.test.mjs
npm test
```

## Results

New file `tests/enemies-v2.test.mjs` (10 checks), run alone: 10 pass, 0 fail.

| Check | Result |
|---|---|
| m2a-test assembles with checkpoints, rail, enemies, ribbons | pass |
| Every checkpoint segment has 8-15 enemies (6 segments) | pass |
| All three kinds (mushroom, sprout, stump) appear | pass |
| Every enemy stands on a walkable ribbon | pass |
| No enemy on a bridge, side ribbon, platform ribbon or disc | pass |
| No enemy within 4 m of the start or end of the ribbon it stands on | pass |
| Roadside patrols at least 8 m apart (pairwise, 52 patrols) | pass |
| enemyDensity 0 gives only clearing enemies (24 = 12 clearings x 2) | pass |
| enemyDensity 2 gives more enemies than the default (176 vs 76) | pass |
| enemyClearing mixes kinds: each clearing pair differs; a 3-enemy clearing gives 3 kinds | pass |

Full `npm test` (run once with output saved): 898 tests, 896 pass, 0 fail, 1 skipped, 1 todo.
The todo is `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)`, which is marked as a known limitation in `tests/barrier.test.mjs` and was not changed. The 896 passing includes the 10 new checks (Coder notes said 886 before these).

Counts read from the assembled stage (default density, m2a-test): 76 enemies at density 1 in 6 segments (segment counts 13, 12, 12, 12, 15, 12 are the Coder's numbers; my check confirmed the 8-15 range and the total); 24 at density 0; 176 at density 2.

Acceptance criteria coverage:
- AC1 (clearing kinds, density patrols, placement rules): covered by the new tests.
- AC2 (about 8-12 per segment, no two telegraphing at one spot): segment range covered (8-15). The "same spot" rule is not tested directly. Patrol spacing (8 m) is tested.
- AC3 (lock marker height): not tested (see Not run).
- AC4 (bots finish with no falls): covered by the existing bot tests in `npm test` (`v2-demo-bots`, `forest-bot`, `movers-bot`, `sections-bot`), all passing.

## Failures
None in this run.

Notes (not failures):
- Two segments have 13 and 15 enemies at default density. The Coder's notes say the target is about 8-12, so these are slightly above the target, though inside the 8-15 range asked for in this check.
- The density 2 check is read as "more enemies than density 1", since the task text says "more than 1" without a unit.

## Not run
- AC3 lock marker height (`src/actors/lockMarker.js`, ring height = `target.height ?? 1.3` + 0.3): no test exists for it, and it is outside the listed checks. It needs a Babylon mesh or a unit test of the height formula, which is not in the scope of this run.
- Mutation check (confirming the new tests would fail if the placement rules were broken): not run, because it would require editing app code, which is not allowed here.
- Visual check of enemy placement and telegraphing: browser only, see checklist.

## For the user's browser checklist
- On m2a-test, walk the first two checkpoint segments and check the roadside patrols are not standing on stepping stones, bridges, or at the edge of a gap.
- Check the three enemy kinds look different in each clearing and that the two enemies in a clearing are not the same kind.
- Check the enemy density feels right for a 7-year-old: the number of enemies you meet per segment (13 or 15 in the longest segments) is calm and not crowded.
- Check the lock marker ring sits at the height of each target (Not run here, AC3).

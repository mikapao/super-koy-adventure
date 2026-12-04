# T40 test report: at least 10 enemies per forest segment

**Verdict: PASS**

## Commands run
```
node --test tests/forest-v2.test.mjs
npm test
```

## Test change
`tests/forest-v2.test.mjs` (was wrong: it still expected 8 enemies minimum):
- Enemy minimum raised from 8 to 10 in the test title, the assertion, and the header comment (line 5). Maximum (15) and the "all 3 kinds per segment" check unchanged.

## Results
| Check | Result |
|---|---|
| forest.json is version 2, 5 checkpoints, goal present, 6 segments | pass |
| 20-30 gems, all on walkable ground | pass |
| 10-15 enemies in every segment, all 3 kinds in every segment | pass |
| 5 animal kinds present, none on the path | pass |
| Full `npm test`: 920 pass, 0 fail, 1 skipped, 1 todo | pass |

Enemies per segment (from the forest-v2 test output):
| Segment | Enemies | Kinds |
|---|---|---|
| 1 (spawn to cp1) | 10 | mushroom, sprout, stump |
| 2 | 11 | mushroom, sprout, stump |
| 3 | 10 | mushroom, sprout, stump |
| 4 | 10 | mushroom, sprout, stump |
| 5 | 12 | mushroom, sprout, stump |
| 6 (cp5 to goal) | 12 | mushroom, sprout, stump |

## Failures
None.

Note on the full run: `tests/barrier.test.mjs:84` prints a "KNOWN LIMITATION" line (tunnelling past a wall on a 60 m move). It is reported as a todo, not a failure, and the summary shows 0 failures. It is unrelated to T40.

## Not run
- Bot checks (walk/sprint falls and segment times) were not rerun by me. T40 only changed the enemy list, and `npm test` does not include `npm run test:stages`. The Coder reports 0 falls and segments of at least 120 s from `npm run test:stages`, which I did not verify.
- Browser play: not run (not a logic check).

## For the user's browser checklist
- Walk through the Mossy Gate clearing in segment 1 and confirm the four enemies there feel gentle and are not placed near a gap or stone.

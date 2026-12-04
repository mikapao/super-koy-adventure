# T38 test report

**Verdict:** PASS

## Commands run
```
node --test tests/raft.test.mjs
npm test
```

## Results
| Check | Result |
|---|---|
| buildRaftTexture: 128 x 128 RGBA, all channels finite bytes in 0..255, alpha 255, more than 20 distinct colours | PASS |
| buildRaftTexture: u and v seams no worse than 3x the average neighbour-pixel change (tileable) | PASS |
| createMovingPlatforms, yaw 0, 0.5, 1.2, at 4 times in the cycle: every mesh vertex (world space) inside the rotated 3 x 2 m footprint (eps 1e-4) | PASS |
| Same runs: top-surface vertices at y equal to the platform surface height; all vertices between surface and surface - h | PASS |
| `npm test` (full suite): 938 pass, 0 fail, 1 skipped, 1 todo, exit code 0 | PASS |

The new file adds 3 tests. The earlier green count (935 pass) plus these 3 gives 938, which matches.

The `npm test` output also lists the barrier known-limitation test (`tests/barrier.test.mjs:84`) under "failing tests". It is a `todo` test, which Node reports as an expected failure and does not count as a fail. The suite exit code is 0. This is the same known tunnelling todo the Coder noted; I did not change it.

## Failures
None.

## Not run
- Screenshots on m2b-demo and forest: not in my job (they are the Coder's `team/reports/T38-shots/`, and checking them needs a person or a browser).
- Mutation check of the footprint test (deliberately wrong yaw sign to prove the test would catch it): not done. The footprint test passes, but I have not shown it can fail.
- Snow and candy themes: none exist yet, per the Coder notes.
- Raft ride-on behaviour (standing and riding on the raft at the edge): this is gameplay, not covered by the new tests. The existing t32a and movers tests cover the collision box.

## For the user's browser checklist
- The raft looks like a rounded, painted mossy log raft (log grain, knots, moss), not a sharp box, at yaw 0, 30, 75 and 25 degrees.
- Standing on the edge and corners of a moving raft: Mikoy does not seem to stand over air where the raft looks solid.
- Raft tint (`def.color`) still reads correctly on the stages that use it.

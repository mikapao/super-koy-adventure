# T12 test report

**Verdict:** PASS | FAIL | BLOCKED

## Commands run
## Results
| Check | Result |
|---|---|
## Failures
## Not run
## For the user's browser checklist


## T12/T13 test update

**Verdict:** PASS for the test-file update. `npm test`: 293 of 293 checks pass (0 fail).

**Commands run**
```
npm test
```

**What changed in `tests/mikoy.test.mjs`** (no app code touched)
- Triangle budget raised from 3.1k to **6000** (test name and assertion). Current model: 27 meshes, 2934 triangles.
- Material budget raised from 6 to **8** (test name and assertion). Current model: 4 materials (mikoy-cloth, mikoy-glow, mikoy-hair, mikoy-skin).
- `mikoy-cape` added to the `JOINTS` list, so the state-difference, frozen-pose, unknown-state and long-run NaN checks now also cover the cape.
- New check "mikoy-cape moves between idle and run": after 60 frames at speed 0.8, `rotation.x` is 0.0530 idle and 0.3996 run. The check asserts a difference above 1e-3.
- Test renamed from "smooth shading: every mesh carries vertex normals" to "flat shading: every mesh still carries vertex normals (needed for lighting)". The assertion is unchanged.
- All other assertions kept as they were.

**Results**

| Check | Result |
|---|---|
| Triangles <= 6000 (2934) | pass |
| Materials <= 8 (4) | pass |
| Every mesh has vertex normals (flat shading) | pass |
| mikoy-cape moves idle vs run | pass |
| All 7 states give distinct poses (cape now included) | pass |
| Frozen-pose, unknown-name and 36000-frame NaN checks (cape now included) | pass |
| Full suite `npm test` | 293 pass, 0 fail |

**Note on the earlier T12 note:** the 3.1k cap that held T12 to 2,934 triangles is now gone, so the cap no longer limits the next round.

**Not run:** none for this update. Visual checks of the cape movement are on the user's browser checklist (see below).

**For the user's browser checklist**
- Run the game with `?pose=run` and `?pose=idle` and check that the cape looks right in each pose (the test only checks that it moves, not how it looks).

## T15 test update
- Removed the `mikoy-gem` check from "faces +Z" in `tests/mikoy.test.mjs` (the gold star clasp was removed by the owner on 2026-12-02).
- Renamed that test to "faces +Z: eyes are in front of the root"; the two eye checks are unchanged.
- `npm test`: 293 pass, 0 fail (the renamed test passes).

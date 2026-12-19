# T133 test report

**Verdict:** PASS

## Commands run
```
node --test tests/dessert-hub.test.mjs
npm test
npm run test:stages
npm run build
```

## Results

| Command | Result | Counts |
|---|---|---|
| `node --test tests/dessert-hub.test.mjs` | PASS (exit 0) | 15 pass, 0 fail, 0 skipped, 0 todo |
| `npm test` | PASS (exit 0) | 1,741 tests: 1,739 pass, 0 fail, 1 skipped, 1 todo |
| `npm run test:stages` | PASS (exit 0) | 22 pass, 0 fail, 0 skipped, 0 todo |
| `npm run build` | PASS (exit 0) | built in 5.21 s, `dist/` written |

Counts against the Coder notes: all match. The Coder claimed 15/15 (dessert hub), 1,739 pass / 0 fail (npm test), 22/22 (stages) and a build that passes. Each was reproduced.

Individual dessert-hub checks, all passed: candy.json hub stage; tier walls and tops; portal to courtyard walk; Tier 1 ring at r 12.5; drum to drawbridge to Tier 2; Tier 2 ring; lift to Tier 3; slide end on Tier 1; bounce arc; lift; slide; spawns on ground; clearance >= 0.6 m; clampToHub; triangle budget (hub 8,408 tris, well under 30,000).

## Failures

None. Two lines look like failures in the `npm test` output but are not:
- The Node runner prints a "failing tests" block for `tests/barrier.test.mjs:84` ("barrier: KNOWN LIMITATION - one 60 m move jumps over the wall"). The test is registered with `{ todo: ... }`, so Node counts it as todo, not fail (`fail 0`, `todo 1`). This is a pre-existing known-limitation test, not part of T133.
- `tests/dessert-hub.test.mjs` prints a hub triangle count line on stdout. This is informational.

## Not run

- Browser checks (`?stage=candy&dev` walk-through, shader-compile count after first frame, the screenshot set in `team/reports/T133-shots/`). Not part of this job: the Commander asked for the four commands only. The Coder reports these as done in its notes; I did not verify them.
- No test files were changed. No application code was changed.

## For the user's browser checklist

- Walk portal → bridge → courtyard → drum bounce → drawbridge → Tier 2 → lift → Tier 3, then slide back down, on `?stage=candy&dev`.
- Check the hub looks right from the south portal, the drum mid-bounce, the lift rising and the slide mid-ride.
- Check the gates (the Coder notes flag that `pieces.js gateGeometry` may draw inside-out on forest/snow gates; the hub copy flips the winding, so the hub gates should look right).

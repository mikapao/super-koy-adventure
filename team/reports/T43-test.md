# T43 test report

**Verdict:** PASS

Scope: Job 2 (task T43, lighting steps B and C: baked AO and canopy shade). Tests in `tests/t43-shade.test.mjs` (15 checks). No app code was edited.

## Commands run
```
node --test tests/t43-shade.test.mjs
npm test
```

`npm test` runs `node --test "tests/*.test.mjs"`. Its summary: 979 tests, 977 pass, 0 fail, 1 skipped, 1 todo, exit code 0. The 15 new T43 checks are among the 977. The 1 todo is `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)`, an existing known-limitation test, not related to T43. The Coder's note of 962 pass was before the new file; 962 + 15 = 977.

## Results

| Check | Result |
|---|---|
| shade: no trees gives 1 everywhere | pass |
| shade: knolls, mushrooms, flowers cast no canopy shade | pass |
| shade: one tree is 1 far away, below 1 at the trunk foot and under its canopy (min within 8 m < 0.9) | pass |
| shade: never below 0.45 under 25 stacked overlapping trees (and does shade, min < 0.75) | pass |
| shade: real forest stage trees, all values finite, in 0..1, at least 0.45 | pass |
| shade: deterministic (same instance, and a second build with copied trees, agree) | pass |
| shade: finite at negative and large coordinates | pass |
| groundAO: 1 when no bank or bridge is near; 0.82 under a bank; 0.7 under a bridge; min of both | pass |
| groundAO: every sampled value in 0.7..1 and finite | pass |
| trailGeometry (m2b-demo): every ribbon part has RGBA colours per vertex, finite, in 0..1, with and without shade | pass |
| trailGeometry (m2b-demo): vertices shared at a part join have equal colours (cut at the middle sample) | pass |
| trailGeometry (m2a-test): RGBA colours, finite, in 0..1, with and without shade | pass |
| trailGeometry (m2a-test): vertices shared at a part join have equal colours | pass |
| bakeChunk (forest): triangle counts (solid, glow, earth) identical with and without shade; colours RGBA, finite, in 0..1; shade changes some colours | pass |
| bakeGround (forest): triangle counts identical with and without shade; colours RGBA, finite, in 0..1; AO or shade changes some colours | pass |

## Failures

None in the T43 checks. No test in the suite was changed to make it pass.

Observed in `npm test`, not a failure: `barrier.test.mjs:84` is a known-limitation test reported as todo, with an assertion message "x=60 went past the barrier". It did not count as a fail (fail 0).

## Not run

- The Coder's build-time figures (ms per chunk) and the before/after screenshots. These are measurements, not logic checks, and are outside this test file. Not re-measured here.
- The Commander's `stage.js` wiring. I read it in `src/world/stage.js` (lines 40-46): `createDecor` runs before `const ctx`, and `ctx.shade = decor.shade`. No T43 test covers it, since `src/world/stage.js` is only exercised through other tests (which do not check shade). Not verified in a running build.
- Draw calls and triangle counts in `?stats` in a browser: needs Babylon rendering and a browser, not run.
- The seam check at chunk borders for ground and knolls: the test covers that the same pure `shade.at` is used and that triangle counts match. It does not compare neighbouring chunks' shared edge vertices directly. Not run as a separate check.

## For the user's browser checklist

- Open the forest stage with the owner's own eyes: the shade patches under trees should look soft, with no hard lines at chunk borders (about every 40 m).
- Trunk feet, knoll rims and the edging should look grounded but not dirty. Judge the look on a real phone (S23+), since the Coder's shots were headless SwiftShader.
- Check that the trail centre is not darkened in a way that looks wrong.

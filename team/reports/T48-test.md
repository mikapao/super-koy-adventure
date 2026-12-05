# T48-test report

**Verdict:** PASS

## Commands run
```
node --test tests/t48-no-clone.test.mjs
npm test
```
(Run 1 of `t48-no-clone` failed on my own syntax error. Run 2 failed on two of my own check mistakes: a comment line
matched the source rule, and Babylon's built-in DetailMap plugin was counted as ours. Both were fixed in the test,
not in app code. Final runs: `t48-no-clone` 8/8 pass; `npm test` as below.)

## Results
| Check | Result |
|---|---|
| Source rule: no material `.clone(` in any file under `src/` (comments skipped) | pass |
| Self-check of the matcher: flags `edgingMaterial(scene).clone(`, `material.clone(`, `mat.clone(`, `flatMaterial(...).clone(`; allows `m.clone(m.name, parent)`, mesh clone, `GOLD.clone()`, `sun.direction.clone()` | pass |
| Precondition: forest.json has a bridge ribbon part to build | pass |
| Precondition: `seeThrough(edgingMaterial(scene))` attaches the SeeThrough plugin | pass |
| Control: `edging.clone()` on the plugged material throws (`Cannot read properties of undefined (reading 'SeeThroughPlugin')` in Node) | pass |
| `buildRibbonPart` with a real forest bridge part and the plugged edging material does not throw | pass |
| The bridge mesh material is not the edging material | pass |
| The bridge material has no SeeThrough / NearShadow plugin (built fresh) | pass |
| `npm test` full suite: 1010 tests, 1008 pass, 0 fail, 1 skipped, 1 todo | pass |

`npm test` counts: 1010 tests = 1002 before + 8 new. Pass 1008 = 1000 + 8. The 1 todo is the barrier
"KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)" item (not a failure; it appears under
"failing tests" in the output only because node:test lists todo items there). The 1 skipped is pre-existing.

## Failures
None in the final runs.

## Not run
- Headless Chrome / phone repro of the freeze (the Coder's CDP run). Not part of this job. The regression test
  checks the cause in Node (NullEngine), so it does not show the browser freeze itself.
- The source rule checks single lines. A material held in a variable with another name (for example `const m = ...;
  m.clone(...)`) is not caught by the source rule. The behaviour checks cover the bridge path only.

## Suggested regression additions (for later)
- A browser-side smoke check (headless Chrome, `?stage=forest`): walk through the first gapRun and bridge and
  assert the frame counter keeps advancing and no console error appears. Only feasible with a browser driver.

## For the user's browser checklist
- Owner retest on the S23+ phone, High AND Low: walk, sprint and jump through the first ledge obstacle in the forest
  (already listed in the Commander review of T48).

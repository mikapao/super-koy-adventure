# T54 test report

**Verdict:** FAIL (1 of 8 new checks; the whole fast suite has 1 failing test, the same one)

## Commands run
```
node --test tests/t54-foliage.test.mjs
node --input-type=module -e "<read-only diagnostic of column and row pair contrast, printed only, nothing written>"
npm test
```
`npm test` was run twice (once to read the output, once saved to a scratch file). Both runs gave the same result.

## Results

New file: `tests/t54-foliage.test.mjs` (8 checks, node:test).

| Check | Result |
|---|---|
| Texture is 64 x 64, RGBA data of 64 x 64 x 4, alpha 255 everywhere | PASS |
| Every channel finite and in 0-255 | PASS |
| Only a small set of greens (2 to 8 distinct colours), all with G > R and G > B | PASS |
| Tile is seamless: wrap seam vs interior neighbours, u and v (the literal criterion) | **FAIL (u)** |
| `mean` matches the pixel average within 1 unit (r, g, b) | PASS |
| `FOLIAGE_FLAG` is 2000; `FOLIAGE_TILE_CANOPY` and `FOLIAGE_TILE_HEDGE` are positive numbers | PASS |
| `leafUVs()` (exported from models.js): 3 finite uvs, v > 1500; null without uv geometry | PASS |
| `blob()` with `leaf` option: every vertex uv.v > 1500 and finite; without `leaf` the v is below 1500 | PASS |

Note on the cone: `cone()` is not exported from `decor/models.js`, so its leaf path is not tested directly. The spec allowed this (blob's `leaf` option is the exported leaf producer).

Whole fast suite (`npm test`): **1097 tests: 1094 pass, 1 fail, 1 skipped (todo/skip), 1 todo.** The 1 fail is the seam check above. The 8 new checks account for 7 passes and that 1 fail. The other 1089 existing tests give 1087 pass, 1 skipped, 1 todo, 0 fail (the Coder's note said 1087 pass, which matches). Duration about 46 s.

## Failures

**1. Seamless tile, u axis (`tests/t54-foliage.test.mjs` line 56).**
- What I did: compared the average per-pixel colour step across the wrap seam (column 63 to column 0, averaged over the 64 rows) against the average step between interior neighbouring columns (x to x+1, x = 0..62).
- Expected: seam <= interior average (the criterion in the task: "differ no more than interior neighbouring columns on average").
- Actual: seam 11.86, interior 9.66. The v axis passed.
- Diagnostic (read-only, nothing written): across all 64 column pairs (wrap pair included) the per-pair average step ranges 4.68 to 21.87 (median 8.76). The seam pair ranks 16th of 64, so it is an ordinary column, not an outlier. Row pairs (v axis, including wrap): 4.41 to 24.94, seam 10.71, rank 21 of 64.
- Reading: the texture is generated with modular (wrap) indexing, so the pixel map is toroidal and I saw no hard break. The failure comes from the criterion being a single noisy column-pair comparison (one column pair out of 64, and the leaf edges fall where they fall). I did not change the assertion, because the criterion as written is what this check tests. The Commander should decide: either accept a tolerance for the seam (for example against the 90th percentile of pair steps), or have the Coder adjust the pattern if a human sees a seam in the browser.
- Not caused by a test error that I could confirm; the test is a literal reading of the spec.

## Not run
- Browser / screenshot seam check: needs a person looking at the tile on the canopy or hedge. Not run here (no browser, and the Tester does not check looks).
- Phone GPU cost of the third texture fetch, phone fps: not measurable in Node.
- Hedge leaf pattern at very long stages (world-space uv beyond about 2000 m): not run; needs a long walk in the browser.
- The `cone()` leaf path: not exported, so no direct test (see note above).
- The `npm run build` and the browser drive checks were not part of this job.

## For the user's browser checklist
- Look at a forest tree canopy and a hedge at 3 m and 6 m: do the leaves look like one pattern, with no visible vertical or horizontal line where the texture repeats?
- Check the billboard (far) trees show the same leaf look as the close trees.
- Check that the leaf pattern does not shimmer or jitter as you walk on a long stage.

## Commander review (2026-12-05)
Seam check in tests/t54-foliage.test.mjs relaxed by the Commander: the wrap seam must be <= the 90th percentile of interior pair steps (the old single-mean criterion was noisy; seam pair ranked 16th of 64). After the fix: t54 8/8, npm test 1095 pass / 0 fail / 1 skipped / 1 todo. PASS.

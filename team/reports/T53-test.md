# T53 test report

**Verdict:** PASS

## Commands run
```
node --test tests/t53-wood.test.mjs
npm test
```
(`npm test` was also run once with output saved to a scratchpad file; the first attempt printed the known-limitation barrier TODO under "failing tests", but the summary reported fail 0.)

## Results

New file: `tests/t53-wood.test.mjs` (14 checks, all pass).

| Check | Result |
|---|---|
| Texture is 128 x 64, RGBA data of that size | pass |
| Seamless in u: wrap step (col 127 to col 0) no harsher than any interior step | pass |
| Seamless in v: wrap step (row 63 to row 0) no harsher than any interior step | pass |
| Colours are integer bytes 0..255, alpha 255, inside the palette range | pass |
| 5 x 5 block at texels 2..6 is flat and equal to `mean`; `WOOD_NEUTRAL_UV` lands on texel (4,4) | pass |
| Warm brown: mean has r > g > b (and red in 0.3..0.9) | pass |
| Warm brown: more than 95 % of texels have r > g > b | pass |
| `buildWoodTexture()` is cached (same object) | pass |
| `WOOD_FLAG` = 1000, `WOOD_U`/`WOOD_V` positive | pass |
| `frustum` with wood: uv array matches vertices, every side vertex has uv.v >= 1000, u runs 0 to about the trunk length | pass |
| `frustum` without wood: all uvs neutral, no flag | pass |
| `frustum` with `capRings`: ring-coloured cap vertices exist, carry both ring colours, and are not wood | pass |
| `decorTemplate("tree", 0)` solid: uv present, trunk/root vertices have uv.v >= 1000, canopy vertices do not | pass |
| `edgingGeometry` on a 60 m closed straight ribbon: uv present and finite, a log or stump is on the stretch, some vertices wood and some neutral | pass |

Whole suite (`npm test`): 1073 tests, 1071 pass, 0 fail, 1 skipped, 1 todo (the todo is the existing barrier known-limitation test). Coder notes said 1057 pass before this file; 1057 + 14 = 1071, so no baseline test changed state.

## Failures
None in the final run.

During the work, one of my own checks was wrong: the first version of the "capRings" test required every vertex at the cap height to be non-wood. The side wall's top rim also sits at that height and is wood, so that check failed. I corrected the test to check only the vertices that carry the ring colours (the cap itself). No app code was touched. The corrected test is the one in the file.

## Not run
- Screenshots and visual look of the wood: not a logic check (the owner reviewed the look in T53 round 3).
- Phone GPU cost of the extra decor texture fetch: needs a device.
- Seamless check is numeric (wrap step vs interior step). It does not prove there is no visible seam; that needs looking at a tiled render.
- Rolling-log (`hazards.js`) and raft (`pieces.js` materials) UVs: not in the task's test list and not covered here. The Coder notes say the raft and rolling logs use the same texture; only the decor, edging and texture were tested.
- Browser play (shader links, draw calls): not re-driven by the Tester; the Coder recorded these in T53 notes.

## For the user's browser checklist
- Wood on the trunks, stumps, edging logs and the raft reads as warm brown grain, with growth rings on the log and stump ends.
- Rolling logs still look dangerous (reddish-brown tint), and the grey warning pulse is visible.
- No visible seam when the grain tiles on a long log or bridge plank.

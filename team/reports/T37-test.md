# T37 test report

**Verdict:** PASS

## Commands run
```
node --test tests/ground-texture.test.mjs
npm test
```
`npm test` was run twice: once to see the output, once with the output saved to a scratchpad file for counting.

## Results

New file `tests/ground-texture.test.mjs` (9 checks), run alone: 9 pass, 0 fail.

| Check | Result |
|---|---|
| Texture is 256 x 256 RGBA, 8 m per tile, fully opaque | pass |
| Tile is seamless: left/right edge step 10.2 vs interior 11.4; top/bottom edge step 7.1 vs interior 10.1 | pass |
| Texel (4, 4) is pure white (and NEUTRAL_UV points at it) | pass |
| Colours inside the palette box of the trail/flower/leaf colours (pad 16), no pixel under sum 150 | pass |
| Texture mean is a mid tone (each channel between 0.2 and 0.9) | pass |
| Flat face gets UV = (x/8, z/8) | pass |
| 45-degree bank gets UV = (z/8, y/8), not x/z | pass |
| 45-degree bank UV density: level 1.000 vs down-slope 0.707 (ratio 0.71) | pass (within 0.6 to 1.6) |
| Flat colour divided by mean; steep colour pulled toward earth by min(0.4, (0.75 - ny) * 0.8) before division | pass |
| Every UV and colour value finite on the real forest stage (all chunks of 40 m, 134,426 ground triangles, 1,047 steep) | pass |

Full `npm test`: 937 tests, 935 pass, 0 fail, 1 skipped, 1 todo. The 935 passing includes the 9 new checks (926 before, per the Coder notes).

The todo is `barrier.test.mjs:84`, "KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)". It is marked as a known limitation and was not changed. It shows up in the output as "failing tests" but the summary counts it as todo, not as a failure.

## Failures
None in the new checks. Nothing in the baseline suite regressed.

## Findings (not failures)
- **Bank stretch is not zero.** The UV step is 1.0 tile per metre along the bank's level direction (z) but 0.707 per metre down the slope, because v = y and a metre down a 45-degree slope is only 0.707 m of height. In plain terms, the painting looks about 41% bigger when it runs down a slope than when it runs along it. The task says "roughly constant"; the test allows 0.6 to 1.6, so it passes. The Coder notes say "no stretching", which is slightly stronger than what the numbers show. If the owner sees streaking on the banks, the fix is to map v by the true face length (for example `v = along-slope length / tile` on steep faces) rather than y. That is a code change for the Coder, not for this run.
- **Cliff/ravine sides** share the same painting and UV rule as banks, so the same ratio applies there.

## Not run
- **Before/after screenshots and ?stats:** not part of Job 2 (the Coder's shots are already in `team/reports/T37-shots/`). I did not open a browser or re-shoot.
- **Snow and candy colours:** the texture is only built from the forest trail palette; the palette-range check covers the forest colours only.
- **Draw calls and triangle counts:** not re-measured here (needs the browser `?stats` overlay). The Coder reports 56 draw calls / 32,181 triangles before and after. My forest bake counted 134,426 ground triangles across the whole stage, which is a different scope from the Coder's start-of-stage figure, so I did not compare them.
- **Visual seams and the look of the painting:** only checked numerically (edge pixel steps), not by eye.

## For the user's browser checklist
- Walk the forest start: does the floor off the path look hand-painted (grass strokes, moss, small flowers, leaves) and not like a noise pattern?
- Look at a bank or knoll from a distance and close up: is there any visible streaking or stretch down the slope? (See the bank-stretch finding above.)
- Check the edge of the path where the painted ground meets the trail texture: does the colour change look intentional?
- Check that the cliff/ravine sides look like painted earth, not a flat colour.
- Check that no tile edge shows a repeating line across a wide open area.
- Check that the white flower dots (texel 4,4 daisy) do not show on trees or mushrooms.

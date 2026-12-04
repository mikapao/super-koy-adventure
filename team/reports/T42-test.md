# T42 test report

**Verdict:** PASS

## Commands run
```
node --test tests/t42-sky-light.test.mjs tests/rim-light.test.mjs
npm test
```
`npm test` was run with output saved to a scratch log and re-run to read the exit code (exit 0).

## Results

New file `tests/t42-sky-light.test.mjs` (24 checks), and `tests/rim-light.test.mjs` (4 checks, count changed to 3).

| Check | Result |
|---|---|
| rim-light: buildLight adds the sun, rim and sky lights (count changed from 2 to 3) | pass |
| rim-light: rim intensity 0.3, white, no specular; direction unchanged | pass (3 checks) |
| rim-light: sun intensity 0.9 and config colour unchanged | pass |
| sky light exists, is a HemisphericLight, points up (0,1,0) | pass |
| sky light has no specular (#000000) | pass |
| sky light uses forest sky #c9ffdc (diffuse) and ground #b8c27a (groundColor) | pass |
| sky light default intensity 0.3 | pass |
| sun (0.9) and rim (0.3) still present with their values | pass |
| forest, snow, candy: `light` entry has a finite 3-number sunDir, length > 0.5, y < 0 (3 x 1) | pass (3 checks) |
| forest, snow, candy: sunColor, sky, ground are valid #rrggbb hex (3 x 1) | pass (3 checks) |
| forest, snow, candy: sunIntensity in (0, 1.5], hemiIntensity in [0, 1] (3 x 1) | pass (3 checks) |
| forest light values match the T42 coder notes (sunDir, sunColor, 0.85, #c9ffdc, #b8c27a, 0.3) | pass |
| applyTheme: forest, snow, candy set sun direction (normalised), colour and intensity (3 checks) | pass |
| applyTheme: forest, snow, candy set sky diffuse, groundColor and intensity (3 checks) | pass |
| applyTheme: forest sun is lower than config sun (normalised y -0.783 vs config -0.894), and y is -0.783 | pass |
| applyTheme: a scene with no sun or sky light does not throw | pass |
| applyTheme: a theme with no `light` entry leaves sun direction, colour and intensity unchanged | pass |

The two files were run together once before the full suite; that run ended with 27 pass and 1 fail (my own test, see Failures), and after the fix the full suite run shows all 24 T42 checks passing (24 `✔ t42` lines in the saved log). The rim-light file's 4 checks also pass in the full run.

Full `npm test` (exit 0): 964 tests, 962 pass, 0 fail, 1 skipped, 1 todo.
- The todo is `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)` in `tests/barrier.test.mjs`. It is marked todo on purpose and was not changed.
- The skip is a conditional test in `tests/t35-natural-path.test.mjs:242` ("bridge ribbons dip on purpose"), skipped when the stage has no bridge ribbon. It was not changed.

Count note: the Coder notes said 937 pass and 1 by-design fail (938 total) before this task. The total is now 964. I did not reconcile the difference, since the new file adds 24 and the rim-light count fix turns the failure into a pass.

## Failures
One failure happened during my own work, and it was in my new test, not in app code.
- Test: `t42 applyTheme: forest sun direction is applied (lower, warmer sun than config)`.
- What I did: ran the new file. The check was `sun.direction.y < -0.8`.
- Expected: the forest sun's normalised y is below -0.8.
- Actual: y = -0.7828. The threshold was my own guess, not a value from the design.
- Fix: I changed the check to compare against the config sun (normalised y -0.894, from `src/config.json` `world.lightDirection` [-0.4, -1, -0.3]). The forest y must be greater (less steep, sun lower in the sky) and equal -0.783 within 0.001. After the change it passes.
- No app code was touched.

No failures remain in the final run.

## Not run
- Screenshot review (`team/reports/T42-shots/before-*` and `after-*`). Pixel content and brightness are a browser check, not logic. I did not open the images.
- Draw-call count unchanged. Not measured. The Coder says no new meshes or materials were added; I did not verify this at runtime (would need a rendered scene, and the NullEngine test does not count draw calls).
- Visual rendering of the new sun and sky lighting, and whether Mikoy's rim is readable from behind: browser only.
- Frame rate on a phone: not measured.
- Mutation check (confirm the new tests fail if the colours or the applyTheme wiring are broken): not run, since it would need app code edits.

## For the user's browser checklist
- Forest stage, trail: the late-morning sun reads as warmer and a little lower, without the scene looking darker than before.
- Forest clearing: the mint sky light from above and the warm moss bounce from below look soft, not flat or washed out.
- Mikoy close up, seen from behind: the rim light still separates Mikoy's back from the background.
- Snow and candy stages: the defaults (sunDir, sunColor, sky colours) look sensible, and the overall brightness feels the same as before.
- No flashing or pulsing when the stage loads or the camera moves.

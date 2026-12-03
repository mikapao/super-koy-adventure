# T19 test report

**Verdict:** PASS (with a note: `public/stages/forest.json` still uses the old object form, so acceptance criterion 2's `"theme": "forest"` part is not yet done)

Tested: `src/world/themes.js` (new), and the forest schema test, updated per the Commander's instruction.
Tester changed only `tests/themes.test.mjs` (new) and `tests/forest-stage.test.mjs` (schema test and one import). No app code and no `public/stages` files were edited.

## Commands run
```
npm test
npm run build
```
(`npm test` was also run a second time to capture its exit code: 0.)

## Results

Test totals from `npm test`: 303 tests, 303 pass, 0 fail. Exit code 0.
`npm run build`: built in 1.78 s, exit 0 (Vite, output to `dist/`).

| Check | Result |
|---|---|
| PALETTES has the 5 named palettes (polybius, fizzyDrink, clawMachine, sugarRush, neonHearts), 5 colours each | pass |
| THEMES has forest, snow, candy | pass |
| Each stage theme has every role from `team/02_design.md` section 1 (ground, groundSide, wall, platform, hazard, sky[2], fog, checkpoint, checkpointLit, portal, enemy, enemyAccent, gem, ui) | pass |
| Every hex in PALETTES and THEMES is a valid `#rrggbb` (fog null skipped) | pass |
| `resolveTheme("forest")`, `"snow"`, `"candy"` return all design roles and equal `THEMES[name]` | pass |
| `resolveTheme` returns a copy (top-level edit does not change THEMES) | pass |
| `resolveTheme("lava")`, `"Forest"`, `""` throw `Unknown theme` | pass |
| Old object form keeps its given values (sky, ground, wall, fog) and fills the other roles from forest | pass |
| proto.json-style object (sky/ground/wall only) resolves; fog stays null | pass |
| `resolveTheme()`, `resolveTheme(undefined)`, `resolveTheme(null)` return forest | pass |
| forest schema: required top-level keys (updated test accepts a string theme naming a THEMES key, or the object form) | pass |
| forest.json `theme` is the object form today, so the object branch of the updated test is the one exercised | pass |
| All other existing tests (controller, enemy, shot, stage, rail, parity, etc.) | pass |

## Failures
None.

## Not run
- **Palette hex values against the sheet** (`team/art/palette-reference.png`, acceptance criterion 1): not checked. The Tester did not sample pixels from the image. The values were checked only for format. The Coder's pixel sampling is unverified by this run.
- **Stage pieces, walls, sky, checkpoints, portal, enemies, bolt sparkle taking colours from the theme** (criterion 2): not tested here. They use Babylon and are not reachable from Node tests. Only the data and helpers they depend on are tested.
- **`forest.json` switched to `"theme": "forest"`** (criterion 2): not done. `public/stages` is outside this Tester's allowed files, and the task brief says not to edit it. The updated schema test accepts the string form, so the switch can be made later with `npm test` still green. The Commander or Coder needs to make that edit if it is wanted.
- **Screenshots** `team/reports/T19-shots/forest-start.png` and `title.png` (criterion 4): not reviewed by the Tester. They are the Coder's files. The Coder notes say they were taken with the string theme applied temporarily, which the forest.json file no longer has.
- **Brightness and no-flashing check** (criterion 4): needs a person in a browser. See the checklist below.
- **HUD CSS variables from `neonHearts`** (criterion 3): not testable in Node. Would need a browser check.

## For the user's browser checklist
- Open the forest stage with `npm run dev`. Check that the ground, walls, sky, checkpoints, portal and enemies are in the new colours and nothing flashes.
- Check that the overall brightness feels similar to M1. The Coder reports that the string-theme forest is brighter and more saturated mint. The user should decide whether that is acceptable.
- Check the title screen and HUD: the buttons, hearts and title text should be in the neon pink/purple from `neonHearts`.
- Compare the palette colours with `team/art/palette-reference.png` by eye.

## Summary of test changes
- New `tests/themes.test.mjs`: 10 checks as above.
- `tests/forest-stage.test.mjs`: the "forest schema: required top-level keys" test (old lines 61-63) now accepts a string theme that names a `THEMES` key, or the object form with `sky` (length 2), `ground` and `wall`. Otherwise it is strict. Added `import { THEMES } from "../src/world/themes.js";`. The old test would also have failed for a string theme, as the Coder noted.

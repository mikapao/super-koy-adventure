# T52 test report

**Verdict:** PASS

## Commands run

```
node --test tests/t52-totem.test.mjs
node --test --test-name-pattern="no material is cloned|stone material is shared" tests/t52-totem.test.mjs
npm test
```

(`npm test` was run twice. The first run was piped through `tail`, so only its last lines were seen; the second run was saved to a file and its summary read. Both ended with the same barrier todo output. The full-file run of `tests/t52-totem.test.mjs` was run three times: the first hit the memory error below, the next two passed.)

## Results

New file `tests/t52-totem.test.mjs`, 14 checks:

| Check | Result |
|---|---|
| totemGeometry: stone 114, runes 240, crystal 24 triangles | pass |
| totemGeometry: total 378 triangles, within the 1500 budget | pass |
| totemGeometry: every position and normal is finite | pass |
| totemGeometry: every index in range, colours one RGBA per vertex | pass |
| totemGeometry: fresh arrays on each call | pass |
| buildCheckpoint: keys `{x,y,z,radius,lit,setLit,placeBeside,meshes}`, position, lit false at start, 3 meshes | pass |
| buildCheckpoint: radius defaults to 3 | pass |
| buildCheckpoint: meshes carry 24/114/240 triangles, none pickable | pass |
| buildCheckpoint: setLit true/false toggles `lit` | pass |
| setLit(true) twice: lit stays true, crystal scale trace identical to a single call | pass |
| setLit(true) pulse: one rise and fall, peak in (1.05, 1.25], back to 1, no second swell | pass |
| setLit(false) then setLit(true) starts a new pulse | pass |
| setLit: no `.clone(` on Material or StandardMaterial during build and light/unlight; material names as created | pass |
| Stone material shared per scene; crystal and rune materials per totem | pass |

Full suite (`npm test`): 1059 tests, 1057 pass, 0 fail, 1 skipped, 1 todo. The 14 new checks are included. The todo is the known barrier limitation in `tests/barrier.test.mjs` (tunnelling, from before T52), reported by node as a todo and not a failure.

## Failures

No failing checks in the final runs.

Two issues came up while writing the tests. They were in my test code, not in the app:

1. **Mesh order.** My first draft assumed `meshes[0]` was the stone. The order is `[runes, crystal, stone]`. The test was corrected to match. The app is unchanged.
2. **Clone spy.** My first draft only spied on `Material.prototype.clone`, which would miss `StandardMaterial.clone` (it overrides it). The spy now covers both classes.

Memory error, not reproduced: in the first full-file run of `tests/t52-totem.test.mjs`, the test "stone material is shared by all totems" ran for 64 s and then failed with `RangeError: Array buffer allocation failed`. Building two totems in one scene on its own (a debug script, then the same test on its own) worked in 17 ms. The next full-file run and the full `npm test` run (done twice) passed in about 0.3 s. I could not find the cause. Both the Tester and the Coder should watch for it if it returns. It may have been a one-off from the earlier failing run's state.

## Not run

- **Phone fps and the look of the totem:** these need a device or browser (see below).
- **Screenshots:** the Coder took them. Not re-taken by the Tester (no browser).
- **Scene render path:** the tests drive the frame loop by notifying `scene.onBeforeRenderObservable` with a fixed 100 ms delta. They do not call `scene.render()`, so shader compilation and the real render loop are not covered here. The Coder's drive run (0 shader links in play) is not re-run by me.
- **Other camera angles:** not tested (visual).

## For the user's browser checklist

- The totem reads as a carved stone pole (stepped base, carved middle, cup on top) with faint rune lines, and a crystal floats above it.
- Inactive: crystal pale blue, runes dull. Active (after walking past): crystal bright blue, runes soft blue.
- The lit-up moment is one gentle swell (about 1.4 s), with no flashing.
- The crystal turns and bobs slowly, and the motion is calm for a 7-year-old.
- The totem stands beside the path and does not block it, from normal play camera angles.
- Phone frame rate with several totems in view (Graphics High and Low).

# T44-test: Graphics High/Low settings and pause-menu button

**Verdict:** PASS

## Commands run
```
node --test tests/t44-graphics.test.mjs
npm test
```

## Results

T44 file `tests/t44-graphics.test.mjs`: 23 run, 23 pass, 0 fail.

| Check | Result |
|---|---|
| Storage key is `ska.graphics` | pass |
| save then load round-trips `high` and `low` | pass |
| nothing stored returns null (default High applies) | pass |
| invalid stored values (`ultra`, `HIGH`, `Low`, empty, `1`, `true`) return null | pass |
| saveGraphics ignores invalid values and writes nothing | pass |
| null storage: load null, save no-op, no throw | pass |
| undefined storage: load null, save no-op, no throw | pass |
| throwing storage: no throw, load null | pass |
| getItem returning non-string (42, undefined) falls back to null | pass |
| 7 s under 30 fps does not trigger | pass |
| 8 s in a row under 30 fps triggers on the 8th sample | pass |
| 5 s dip then recovery does not trigger; 7 s after it does not trigger | pass |
| after recovery a full new 8 s is needed, then triggers | pass |
| exactly 30 fps counts as not low | pass |
| 29.9 fps counts as low | pass |
| stays true once triggered (caller latches) | pass |
| reset() clears the count | pass |
| custom minFps and seconds honoured | pass |
| hud: label "Graphics: High" by default | pass |
| hud: label "Graphics: Low" when state is low | pass |
| hud: click calls onToggleGraphics; label toggles High, Low, High | pass |
| hud: showPause refreshes the label from getGraphics | pass |
| hud: Graphics button sits between Sound and Back to title | pass |

`npm test` (whole suite): 1002 tests, 1000 pass, 0 fail, 1 skipped, 1 todo. Exit code 0. Earlier Coder count was 977 pass; 977 + 23 new = 1000, consistent.

## Failures
None in T44 checks.

Note on the whole-suite output: `barrier.test.mjs:84` (`BARRIER: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)`) prints an assertion message under "failing tests". It is a todo test (marked as a known limitation in the test itself), so the runner does not count it as a failure. It is pre-existing and not related to T44.

## Test fixes made while writing
- The hud check first failed because the fake DOM had no `requestAnimationFrame`, which the pause menu's `open()` needs. Added no-op stubs for `requestAnimationFrame` and `cancelAnimationFrame` in the test file. Not an app bug.
- A `navigator` stub I added failed, because Node 26 defines `navigator` as a getter. Removed it. `util.js` already checks for `navigator.getGamepads` before use, so no stub is needed.

## Not run
- Real `localStorage` in a browser. The tests use a fake storage object; Safari private mode or a blocked storage is only simulated by the throwing stub.
- The auto-Low behaviour in `main.js` (lines 99, 106, 534-537) on a real device. The test covers the pure `createFpsWatch` logic only. The `fpsFrames / fpsTime` calculation and the `autoLow = null` latch in main.js are not exercised, because main.js needs Babylon and a browser.
- Shadow rendering, draw-call counts, and the `?gfx=` URL override. These are not logic checks that run in Node.
- The fake DOM only covers the Graphics button label and click. Navigation by keyboard and gamepad is not checked.

## For the user's browser checklist
- Pause menu on a phone: the four buttons (Resume, Sound, Graphics, Back to title) fit on screen in landscape, under 520 px tall.
- Tap Graphics: the label switches High and Low, and the shadow visibly changes on the trail (High shows the soft shadow, Low shows the round blob only).
- Reload the page after choosing Low: it should stay Low. Reload after an automatic drop (no choice made): it should go back to High.
- Keyboard and gamepad: moving to the Graphics button and pressing Enter or A toggles it.
- Check on the Samsung S23+ whether the frame rate is still fine in High (the real cost was not measured here).

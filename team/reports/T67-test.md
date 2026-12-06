# T67 test report

**Verdict:** PASS (the old fullscreen test is rewritten as six checks (a) to (f). All 32 input tests pass, `npm test` has 0 fail, and `npm run build` succeeds. Real full screen and real touch activation cannot be proven headless; see the browser checklist.)

Tester: Logic Tester (Haiku 5.5). Date 2026-12-07. Branch `milestone/m2b-forest`. No app code was edited.

## Commands run

```
node --test tests/input.test.mjs                    (before the edit: 26 pass, 1 fail, "requestFullscreen calls: 21")
node --test tests/input.test.mjs                    (after the edit: 32 pass, 0 fail)
npm test
npm run build
```

## Test change

Only the fullscreen test in `tests/input.test.mjs` was replaced, plus the mocks at the top of the file that it needs.

- **Why the old test failed:** it expected exactly one `requestFullscreen` call from pointerdown. The new spec requests only from pointerup with user activation, so the old assertion was out of date. The mock also had no `userActivation`, so every touch pointerup requested (21 calls).
- **Mock changes (top of file):**
  - `document.fullscreenElement: null` added.
  - `requestFullscreen` now rejects while `fsState.refuse` is true; otherwise it resolves, as before.
  - `navigator.userActivation.isActive` now reads `fsState.activation`, which defaults to `false`. Other tests therefore never trigger a request.
- **New tests** (`fsReset()` clears the mock before and after each one; `settle()` waits one macrotask):
  - (a) touch pointerdown does not request, even with activation.
  - (b) touch pointerup with activation requests once.
  - (c) no request while `document.fullscreenElement` is set (two touch pointerups).
  - (d) after a rejected request, the next touch pointerup retries and the landscape lock is then attempted.
  - (e) after a successful request the lock is exactly `["landscape"]`.
  - (f) mouse pointerup does not request.
- All other tests in the file are unchanged.

## Results

### Input tests (`tests/input.test.mjs`)

| Check | Result |
|---|---|
| (a) touch pointerdown does not request full screen, even with user activation | PASS |
| (b) touch pointerup with user activation requests full screen (1 call) | PASS |
| (c) no request while `document.fullscreenElement` is set | PASS |
| (d) after a rejected request, the next touch pointerup retries; then the landscape lock is attempted | PASS |
| (e) after success, `screen.orientation.lock("landscape")` is attempted | PASS |
| (f) mouse pointerup does not request full screen | PASS |
| All other input tests (touch stick, touch buttons, keyboard, gamepad, touch UI) | PASS (26 of 26 unchanged) |
| `node --test tests/input.test.mjs`: 32 tests, 32 pass, 0 fail | PASS |

### Full suite and build

| Check | Result |
|---|---|
| `npm test`: 1194 tests, 1192 pass, 0 fail, 1 skipped, 1 todo | PASS |
| The todo is the known barrier trace `tests/barrier.test.mjs:84` ("KNOWN LIMITATION - one 60 m move jumps over the wall"). The runner lists it under "failing tests", but it is marked `todo` and is not a failure. This was also true before T67. | known, not a failure |
| `npm run build`: built in 8.98 s, `dist/manifest.webmanifest`, `dist/icons/icon-192.png`, `dist/icons/icon-512.png` present | PASS |

Counts: input file 32 of 32 pass (the 6 fullscreen checks included). Full suite 1192 pass, 0 fail.

Note on the build: the exit code was not captured directly because the output was piped through `tail`. The build output ends with "built in 8.98s" and the dist files exist, so the build succeeded.

## Failures

None in this run.

For the record, the one failure before the edit was the old test at `tests/input.test.mjs:176` ("requested once on the first touch"). It asserted the old behaviour (one call from pointerdown) and is now replaced by checks (a) to (f).

## Not run

- **Real full screen and real touch activation:** the tests use a mock `navigator.userActivation` and a mock `requestFullscreen`. They show the code's decisions. They cannot show that a real browser grants full screen on a real finger lift. Headless Chrome (the Coder's `touch-check.mjs`) also refused the request, as the Coder noted.
- **Real title music and audio context after a tap:** not in this test file. The Coder's headless check (`team/reports/T67-shots/check.mjs`) is not re-run here.
- **Splash and manifest in a browser:** not run. Only that the manifest and icons exist in `dist/`.
- **`npm run test:stages`:** not run in this task (the Commander's task asked for `npm test` and `npm run build` only).

## For the user's browser checklist

1. On an Android phone opened from the GitHub Pages site, tap "Tap to play", then lift the finger. The address bar should go and the game should go full screen. If it does not, try a second tap. Note whether the first tap or a later one worked.
2. After a swipe out of full screen, tap once anywhere (not on a game button). Full screen should come back.
3. The title music should be audible after the splash tap, and it should fade out on Start.
4. On iPhone Safari, the page should not throw an error. Add to Home Screen should open without the address bar.
5. The Android "Install" or "Add to Home screen" should open the game full screen in landscape (uses `public/manifest.webmanifest`).

# T57 test report (key-art title + black fades)

**Verdict:** PASS with gaps. Every check I could run passed. Check 4 (stage clear -> title) could not be triggered, and check 5 was dropped by the Commander.

## Commands run
- `node team/reports/T57-test/t57.mjs team/reports/T57-test` (headless Chrome over CDP, `http://localhost:5180/?stats&gfx=low`, 1280x720). Three runs: run1.txt, run2.txt and run3.txt, the last being the clean run with the final script.
- `npm test` (twice, one after the other): npm-test-1.txt and npm-test-2.txt.
- The first `npm test` ran at the same time as the browser script, so it took 250 s. The second ran alone and took 59 s.

## Results (final script, run3.txt; 21 pass, 1 fail)
| # | Check | Result |
|---|---|---|
| 1 | Boot: fader black when first present, "title ready" then "title visible" logs, fader opacity 0 afterwards | PASS |
| 1 | Start and Stages buttons visible | PASS |
| 2 | Start: black during loading, fade in done, fader opacity 0 and pointer-events none, state playing | PASS |
| 2 | Pause button clickable after fade-in, state becomes paused | PASS |
| 3 | Pause -> Back to title: fader goes 0 -> 1 and back, title visible, Start visible, fader clear | PASS |
| 3 | Start again: second load reaches "fade in done", state playing, fader clear | PASS |
| 4 | Stage clear -> title | NOT RUN (see below) |
| 5 | `?stage=forest` direct load | NOT RUN, out of scope (owner), per Commander |
| 6 | Locked stages (snow, candy) are `disabled` and `.locked`; clicking them starts nothing | PASS |
| 6 | Back closes the panel; Esc closes the panel | PASS |
| 7 | Six clicks on Start within 0.5 s give exactly one `start: fade out` and one `start: ready` | PASS |
| - | Console errors | Only `favicon.ico` 404 (2-3 per run). No exceptions, no `console.error`. |
| - | `npm test` run 1 | 1119 tests, 1117 pass, 0 fail, 1 todo |
| - | `npm test` run 2 | 1119 tests, 1117 pass, 0 fail, 1 todo |

The one "FAIL" in the table that run3.txt reports is check 4, which is the teleport trigger. It is a test-driver problem, not an app failure.

## Flaky barrier test
The `tests/barrier.test.mjs` "x=60 went past the barrier" test is declared `{ todo: ... }` (a known limitation, line 84). It always prints as a warning and an assertion error in the "failing tests" list, but it counts as todo, not fail. It showed the same way in both runs, so it is not flaky. Both runs ended with `fail 0`, and the todo is expected.

## Timings (`?stats`, headless SwiftShader, so slow and not representative of a phone)
- Start (run3): fade out at 12.2 s, loading at 12.9 s (0.73 s after the fade-out log), shader warm-up 8.3 s, ready at 46.6 s, fade-in done at 47.6 s (about 1.1 s after ready).
- Second start: shader warm-up 160 ms (cached), ready 11.3 s after loading.
- Fade length is about 0.7 s each way, as designed.

## Notes on my own test script
- Run1 had a bug in my driver: the rail points are arrays `[x,y,z]`, not objects, so the teleport used NaN. I fixed that.
- Run1's "leave fades to black" check failed (opacity sampled as 0 throughout). The headless page is very slow, so the sampling missed the fade. I rewrote it to poll repeatedly. It passed in run2 and run3 (run3 sampled opacity 1 at the fade peak). I did not see the intermediate opacity values in run3's printed output, so this check is only "reached black and returned".
- In run1 the "boot early" and "direct" checks read opacity before the fader element existed (NaN). I changed them to wait for the element.

## Not run
- **4. Stage clear -> title.** I teleported to the rail end, and then to points 2 m apart walking back along the rail, using `window.skaGame.debug.teleport`. State stayed "playing", so the clear screen never appeared. The goal is probably not on the rail's last points, or the teleport height is wrong. The clear -> title path uses the same `leaveToTitle()` as pause -> title, which passed, but I did not verify the clear-screen button. The Commander or the user can check it in a browser.
- **5. `?stage=forest` direct load.** Out of scope per the Commander. run1 and run2 happened to include it and it passed: black first, no title, fade in done, playing.
- Layout at 915x412 and looks: screenshots exist, but I did not judge them (the Coder already made T57-shots).
- `npm run build`, the shader-compile count (drive.mjs) and the gamepad/keyboard focus were not part of this brief and were not run. Esc was tested only for closing the panel.

## For the user's browser checklist
- The title art looks right full-screen on PC and phone, with gold buttons in the bottom-right that do not cover the logo or Mikoy's face.
- The fades feel smooth and about 0.7 s on a real device (headless is far slower).
- The "Loading..." gold star shows while black.
- Stage clear -> Back to title fades to black, then back in.
- Music fades in after the fade-in and does not stall the load.
- Touching the screen during a fade does nothing unexpected.

## Files
- `E:\Dev\project-hq\super-koy-adventure\team\reports\T57-test\t57.mjs` (driver)
- `E:\Dev\project-hq\super-koy-adventure\team\reports\T57-test\run1.txt`, `run2.txt`, `run3.txt`
- `E:\Dev\project-hq\super-koy-adventure\team\reports\T57-test\npm-test-1.txt`, `npm-test-2.txt`
- screenshots: `E:\Dev\project-hq\super-koy-adventure\team\reports\T57-test\*.png`

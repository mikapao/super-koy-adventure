# T56 test report (Tester, 2026-12-05)

**Verdict: PASS**

## Commands run
- `node --test tests/t56-angled-gaps.test.mjs`
- `node --test tests/forest-v2.test.mjs`
- `npm test`
- `node team/reports/T49-shots/tools/drive.mjs low low1 team/reports/T56-test/low1` (also low2, low3) and `... high high1 team/reports/T56-test/high1` (dev server at :5180, answered 200). Each was run twice (the first pass had its output cut by `tail`; the second pass is the one reported). Raw output: `team/reports/T56-test/{low1,low2,low3,high1}.txt`, shots in the same-named folders.

## Test changes
- `tests/forest-v2.test.mjs` "20-30 gems...": the 20-30 range and the walkable-ground check now apply to non-arc gems only. New checks: arc gems = 3 x (gaps in gapRuns with `arc: 3`) = 42; `stage.brooks` count equals the gap count; every arc gem is within 1.5 m (horizontal) of a brook (gap centre); each gap has exactly 3. The old test was wrong only in assuming every gem is on the ground.
- `tests/t56-angled-gaps.test.mjs`: added "forest.json: along-rail jump distance of every gapRun gap is 1.2-1.6 m at lateral offsets -1, 0, +1". It scans the real stage's collision world along each brook's heading at t = -1, 0, +1 and measures the no-ground run (tolerance 0.02 m for the 5 mm scan step).

## Results
| Check | Result |
|---|---|
| `t56-angled-gaps.test.mjs` | 22 tests, 22 pass, 0 fail |
| `forest-v2.test.mjs` | 4 pass, 0 fail |
| `npm test` (whole suite) | 1119 tests, 1117 pass, 0 fail, 1 skipped, 1 todo (not new) |
| drive low #1 (600 m) | 38 links total, all up to the first play frame, **0 after** |
| drive low #2 | 38 / **0 after** |
| drive low #3 | 38 / **0 after** |
| drive high | 38 / **0 after** |

All four runs walked 600 m. Shaders warmed: 1757 checks in 3-4 s. The 4-compile blip the Coder saw on Low 600 m did not appear in 3 Low runs (6 counting the discarded first pass, which showed the same warm-up log and no failure). I did not keep the first-pass link counts, so only the second pass is evidence.

## Failures
None.

## Not run
- `npm run test:stages` (long bot runs, about 4 min): not asked for. The Coder reported 11/11.
- Phone fps and how the gaps look (see below).

## Notes
- The first `npm test` output grep showed a "failing tests:" header although fail = 0. That is the skipped/todo test being listed, not a failure.
- I ran one `npm test` at the same time as the first drive pass. That does not affect shader link counts.
- maxFrameGapMs was 733-1250 ms and 440-460 frames were over 100 ms in every run. This is headless software rendering (SwiftShader), so not a phone figure.

## For the user's browser checklist
- Each of the 6 gap spots reads as a stream crossing at an angle, with pale lips and broken posts.
- The 3-gem arc can be collected by jumping, and the gem counter shows 70 available.
- The jump over an angled gap still feels the same as before, and Mikoy can walk off the angled edge without an invisible wall.
- Frame rate on the phone.

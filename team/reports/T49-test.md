# T49-test report

**Verdict:** PASS

The acceptance checks pass: zero shader links after the first play frame on High, Low, phone High and after the High/Low toggle; frames continue and the stats line shows "shadows low (blob)" after a WebGL context loss; the new unit tests pass; `npm test` has 0 failures. Two observations need the owner's or Commander's attention (frame gaps in SwiftShader, see Results), but neither is a failed check.

## Commands run
```
cd team/reports/T49-shots/tools
node drive.mjs high high  E:/Dev/project-hq/super-koy-adventure/team/reports/T49-shots/tester > high.json
node drive.mjs low low    E:/Dev/project-hq/super-koy-adventure/team/reports/T49-shots/tester > low.json
PHONE=1 node drive.mjs high phone-high E:/Dev/project-hq/super-koy-adventure/team/reports/T49-shots/tester > phone-high.json
TOGGLE=1 node drive.mjs high toggle-high E:/Dev/project-hq/super-koy-adventure/team/reports/T49-shots/tester > toggle-high.json
node ctx.mjs high ctx E:/Dev/project-hq/super-koy-adventure/team/reports/T49-shots/tester > ctx.json
node sum.mjs high.json low.json   (and phone-high.json, toggle-high.json)
node --test tests/t49-profile.test.mjs
npm test
```
Notes on the runs:
- The first attempt to run the browser tools in the background produced empty output files and no `done` flag. I reran each one in the foreground, one at a time. The results below come only from the foreground runs.
- Browser runs used the running dev server at http://localhost:5180 (it was up, HTTP 200). No process was started or killed except the headless Chrome instances that drive.mjs and ctx.mjs start and stop themselves.
- Environment: headless Chrome with SwiftShader (software WebGL), 960x540. Frame timings from this environment are not comparable to a real phone or GPU.
- Raw JSON and screenshots: `team/reports/T49-shots/tester/` (high.json, low.json, phone-high.json, toggle-high.json, ctx.json, and the *.png shots).

## Results

### Browser checks (drive.mjs / ctx.mjs, forest stage, walk 600 m)

| Check | Result |
|---|---|
| High desktop: shader links AFTER first play frame = 0 (30 links total, all before the first frame) | pass |
| Low: shader links AFTER first play frame = 0 (30 total, all before) | pass |
| Phone High (Android UA + touch emulation): links AFTER first frame = 0 (30 total) | pass |
| Toggle: High, Graphics to Low at 200 m, back to High at 400 m: links AFTER first frame = 0 (30 total) | pass |
| Context loss (ctx.mjs): frames continue after restore (frame 88 before loss, 183 during, 333 after restore; state "playing") | pass |
| Context loss: stats line after the restore reads "shadows low (blob)" | pass |
| Context loss: no exceptions in the page log (only the app's own "WebGL context LOST" / "restored" messages and Babylon's "context lost" / "successfully restored" warnings) | pass |
| Warm-up log line appears in each run ("shaders warmed: 1814 checks" High/Low/toggle, 1760 phone) | pass (informational) |

### Draw calls / triangles (from `?stats` at each shot point, this run)

| Run | At 0 m | At ~120 m | At 350 m |
|---|---|---|---|
| High desktop | 85 / 39.8k (shadows high 1024, 29 casters) | 107 / 50.9k (30 casters) | 88 / 44.8k (32 casters) |
| Low | 56 / 32.2k | 77 / 40.5k | 56 / 33.4k |
| Phone High | 60 / 34.3k (512, 2 casters) | 81 / 45.3k (3 casters) | 62 / 39.3k (5 casters) |
| Toggle run, High at 0 m and 121 m, Low at 350 m | 87 / 39.8k | 108 / 50.9k | 56 / 33.4k (shadows low) |

These agree with the Coder's table within 1-2 draw calls (the small differences are the walk position at the shot).

### Frame timing (SwiftShader, informational, not a pass/fail gate)

| Run | Max frame gap | Frames over 100 ms |
|---|---|---|
| High desktop | 933 ms | 694 of 753 gaps |
| Low | 2450 ms | not counted in summary |
| Phone High | 833 ms | not counted in summary |
| Toggle High | 1433 ms | 539 of 613 gaps |

The Coder's notes give ~200-320 ms for the longest frame on High. This run is about 3x worse. Probably the difference is the environment (SwiftShader here, and the Coder's machine/run may differ), but there is no before/after measurement in this run, so I cannot say the change caused it. The Low maximum (2450 ms) is the largest value seen and is higher than High, which is unexpected; it may be a one-off chunk build or the warm-up, but I did not isolate it.

### Unit tests (tests/t49-profile.test.mjs, new)

| Group | Tests | Result |
|---|---|---|
| isPhoneLike: empty env, desktop UA, Android / iPhone / iPad / "Mobile" UA, case-insensitive, touch + coarse pointer, touch laptop with fine pointer, one touch point, texture boundary 8191 / 8192, texture 0 / missing, null UA | 10 | 10 pass |
| shadowProfile: desktop object, phone object (exact fields), non-boolean inputs, phone never larger than desktop, isPhoneLike feeding shadowProfile | 5 | 5 pass |
| chunkSamplePieces: empty input, one sample per kind in order, repeat kind not sampled, bridge vs plain ribbon, ribbon sample is first part <= RIBBON_PART, barrier/seam skipped, barrier does not hide a normal box, degenerate ribbon skipped, input not mutated | 9 | 9 pass |
| **Total** | **24** | **24 pass, 0 fail** |

### npm test (full fast suite)

`npm test` exit code 0. Node summary: tests 1034, pass 1032, fail 0, skipped 1, todo 1.
1032 = 1008 (Coder's count) + 24 new. The 1 skipped is pre-existing. The 1 todo is the barrier "KNOWN LIMITATION - tunnelling" item; Node lists it under "failing tests" in the output, but it is marked todo and does not count as a failure.

No existing test needed changing for T49. T44 and T47 tests were not edited, and tests/t48 still passes.

## Failures
None.

## Not run
- **Real phone fps and load time.** Not possible here. Only a UA and touch emulation in desktop Chrome with SwiftShader.
- **iPhone (WebGL1 path).** No iPhone or WebGL1 context was available. The Coder's note says the Poisson fallback is a different shader.
- **Context-loss recovery visually.** ctx.mjs checks frames and the stats line, not the picture. Frame counts are rAF counts, so the "during loss" frame count does not prove rendering resumed. The "after" frame count (333) and state "playing" do show it did after restore.
- **Shader link count per check after the toggle back to High (400 m).** The toggle click text reads "Graphics: High" (recorded), but no stats line or link count was taken after the 400 m toggle. The shader link count of 0 covers the whole run, including after 400 m, so it still applies.
- **Before/after comparison in this run.** Only the after state was measured. The before numbers are the Coder's, not re-measured.
- **Browser re-run after the enemy hit-tint (outline) shader fix.** Covered: the High run includes bolts and jumps, and the link count after the first frame is 0 in all runs. The hit-tint specifically (a bolt hitting an enemy) was not forced, so it is only indirectly covered.

## For the user's browser checklist
- Open the forest on a real phone (or the Android phone emulator in Chrome DevTools) and check the frame rate with `?stats` on Graphics High. Compare with Low.
- Look at the shadow on Mikoy on a phone: head, ears and skirt shapes should read clearly with the proxy caster.
- Pause, switch Graphics High / Low a few times, and check that the picture changes without a visible hitch.
- Let a bolt hit an enemy and check the hit tint looks right (outline shader).
- If the context-loss path is easy to trigger on the device, check the game drops to Low and keeps playing.

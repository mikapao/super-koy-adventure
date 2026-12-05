# T59 test report (story scenes)
**Verdict: PASS** (no failures in T59 behaviour; one pre-existing console 404 for /favicon.ico noted below)

## Commands run
- `node team/reports/T59-test/t59.mjs t1` / `t1b` / `t2` / `t3` / `t4` / `t5` / `t6` (headless Chrome via CDP against http://localhost:5180, which was already running; script and screenshots are in `team/reports/T59-test/`)
- `npm test` twice (logs `team/reports/T59-test/npm-test-1.log`, `-2.log`)
- `sha256sum public/story/*.txt` before and after, compared (`story-hashes-before.txt`)
- `git -c safe.directory=... diff --stat public/story` and `status --short public/story`

## Results
| # | Check | Result |
|---|---|---|
| 1 | Title shows Start; Start opens story | pass |
| 1 | 6 dialog lines show in order with right name/alias (Mikha/Super Koy, Dea/Mama, Andi/Papa, Akamin/Penyihir Jahat) | pass |
| 1 | Words appear one by one (caught mid-typing: 2/4 on line 2, 5/6 line 4, 3/4 line 6, 1/4 in t1b) | pass |
| 1 | One tap finishes the line (4/4 words, arrow visible, same line), next tap advances (Dea -> Andi) | pass |
| 1 | All 5 pictures shown in order scene01..05 | pass |
| 1 | No button / Skip element inside the story screen (every line) | pass |
| 1 | After last tap story hides, stage loads (rail available) | pass |
| 1 | Original t1 "words progressive" check on line 1 | failed in my script only: line 1 has 3 short words and was already complete at my 400 ms sample. Test timing, not an app bug; replaced by the t1b mid-typing check |
| 2 | `?story=forest-intro&line=4` (file line 4 is a comment, so starts at the beginning, scene01) | pass |
| 2 | `line=17` starts at "We believe" on scene02 (picture carried over); `line=20` at "Hehehe" on scene03; `line=26` at "Here I come" on scene05 | pass |
| 2 | `?story=forest-intro` returns to title at the end, no stage loaded | pass |
| 3 | 915x412: box (20,287)-(895,396), name tag (51,270)-(160,305) fully inside viewport; text 17px, inside box; `dialog-915.png` viewed: readable | pass |
| 4 | forest-a.mp3 absent: story plays all lines and returns to title; no console errors or exceptions (only favicon 404) | pass |
| 5 | Temp 2-line forest-outro: stage loads, `skaGame.debug.goal()` + teleport onto goal; outro shows line 1 then 2; clear screen appears with Next and Back to title | pass |
| 5 | Back to title returns to title; Next click leaves the clear screen (no clear screen, story hidden after click) | pass |
| 5 | forest-outro.txt restored: sha256 identical to before (all 8 files in public/story unchanged) | pass |
| 6 | Intro played once; after fall (teleport 60 below rail, respawned at start) and after 4x `damagePlayer()` no story event/display (MutationObserver count 0) | pass |
| - | `npm test` run 1: 1145 tests, 1143 pass, 0 fail, 1 skipped | pass |
| - | `npm test` run 2: 1145 tests, 1143 pass, 0 fail, 1 skipped | pass |

## Console errors
Only `Failed to load resource: 404 /favicon.ico` (the app has no favicon; not part of T59). The harness's "no console errors" checks in t5 and t6 are marked FAIL in the script output only because of this favicon line; there were no other errors, warnings or exceptions in any run.

## Notes / Failures
- No T59 failures. The unexplained single failure the Coder saw did not reproduce in two runs here.
- git: `public/story/` is entirely untracked (new), so `git diff --stat public/story` prints nothing. Restoration was verified by sha256 hashes instead (identical).
- Fall test: the "fall" is `debug.teleport` far below the rail; she respawned at the stage start (0,0,2) (checkpoint at start). Hearts: `damagePlayer()` x4 left state "playing" (health logic is gentle). Neither replayed the intro.

## Not run
- Real audio (headless, `--mute-audio`; the mp3 does not exist, so only the missing-file path was tested).
- Cross-fade look, pan animation and shake feel (visual; browser checklist).
- Phone touch input, gamepad A, Space/Enter keys (only mouse taps tested).
- Real hazard (walking into a gap) rather than teleport.

## For the user's browser checklist
- Cross-fade between pictures looks smooth; slow pan is calm.
- Blip sound per word is soft and not annoying; music (once an mp3 is added) loops across scenes and fades at the end.
- Dialog readable on the real phone in landscape; tap anywhere works with a finger.
- Typos in a script show the on-screen error panel and the game continues.

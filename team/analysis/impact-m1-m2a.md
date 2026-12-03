# Impact check M1 + M2a (2026-12-03)

Read-only code review; nothing was run. Tests, builds and the 30 fps target are unverified. Fact = seen in code, Guess = inferred.

## 1. Brief "Done when" and plan items

| Item | Status | Evidence |
|---|---|---|
| B1 Touch controls (walk/sprint/jump/shoot) | Partly (Fact: code exists; Guess: feel untested on device) | `src/core/input.js:1,77` touch joystick and buttons; no device test possible here |
| B2 Gamepad | Met in code (Fact) | `src/core/input.js:122`; Start = pause `src/main.js:419`; menus `src/ui/util.js:29` |
| B3 >= 30 fps | Not verified | `?stats` overlay `src/main.js:49`; chunk merge `src/world/chunks.js:96`. Needs an S23+ run |
| B4 Turn and walk back, camera without clipping | Met in code (Fact) | Camera ray vs `track` meshes `src/main.js:302-313`; rail-based camera. Barrier pieces are skipped by chunks, so they are invisible to camera rays (Fact, `chunks.js:63`). Guess: fine, since barriers are inside the path edges |
| B5 3 stages, animals, obstacles, checkpoints | **Not yet** | Only `public/stages/forest.json` is a real stage (plus `proto`, `sections-demo`, `m2a-test`). `snow` and `candy` are in `STAGE_ORDER` (`src/logic/progress.js:4`) but have no JSON, so the game shows "Coming soon!" (`main.js:174`). Animals: not found (grep "animal" in `src/`: 0 hits). Planned for M2b/M3 |
| B6 Enemy killable by 1-2 shots; contact costs a heart | Met (Fact) | `src/main.js:342-348`, `bolts.update(... enemies.damage(e,1))` `main.js:340` |
| B7 0 hearts goes to checkpoint, no game over | Met (Fact) | `main.js:254-266`; `src/logic/health.js:3` |
| B8 Stage end opens next | Partly | `completeStage`/`nextStage` `main.js:408-410`, `progress.js:32`. Works only for forest then "snow", which does not exist yet |
| B9 Build, cloud APK **and web version** | Partly | APK path in `.github/workflows/build.yml:13-71`. The file header says "No web deploy for now" (line 2), so there is no Pages build. Never run in the cloud (per CLAUDE.md status) |
| P Hearts 3, 1.5 s blink, fall costs 1 heart | Met (Fact) | `main.js:264,397,427` |
| P Aim assist | Superseded by homing (below) | |
| P Checkpoints every 30-45 s | **Superseded** by Rev 1 (2 min) | `m2a-test.json` has 5 `checkpointPad`s (lines 52, 95, 138, 181, 227). `forest.json` (M1 grey box) was not rebuilt, so the Play button still loads the short M1 forest |
| P Gems collectible, count at stage end | Not yet | Gem spots are generated (`src/world/setpieces/floors.js:81-87`) but "not drawn yet" and not collectable (`stage.js:58`). Nothing in `main.js` reads `gemDefs`. Planned for M2b |
| P Sound effects | Not yet | No AudioContext in `src/` (grep). Planned for M2b |
| P Progress saved | Met (Fact) | `progress.js:37` |
| P Enemies telegraphed, "poof" | Met (Fact) | `src/actors/bolt.js:123,132` sparkles; telegraph in `src/logic/enemy.js` (not read in detail) |
| R1 Palette/theme system | Met (Fact) | `src/world/themes.js:19-31`; `stage.js:22,33`; CSS vars `main.js:34-43`. Hex values were "sampled by eye" (design section 1), so check against the sheet |
| R1 Homing shot + lock marker | Met (Fact) | `src/logic/shot.js:15-30`, `bolt.js:121-125`, `main.js:330-336`. Bolt gives up after 3 s or 30 m (`bolt.js:11`); a miss is possible if the target dies first or the cap is reached. Acceptable per design, but "always hits" is not literal (Guess: fine) |
| R1 Safe-ground fall respawn | Met (Fact) | `main.js:394-397`; `src/logic/safeGround.js`. `onMoving` is always `false` (`main.js:394`); no moving platforms exist yet |
| R1 Chunk streaming | Met in code (Fact) | `chunks.js:81-138`. Not streamed: enemies (built for the whole stage, `main.js:186`), checkpoint and goal meshes (`stage.js:41-44`). Guess: fine at current counts |
| R1 Set-piece library + assembler | Met (Fact) | `src/world/setpieces/{floors,jumps,slopes,index}.js`, `assemble.js`. The design lists `bend`, `bridge`, `steppingStones`, `gapRun`, etc. I did not check each exists (only 4 files); grep `index.js` before M2b |
| R1 Length check test | Met in code (Fact) | `tests/stage-length.test.mjs:25,172-179`. It defaults to `m2a-test.json` only. `forest.json` (the real playable stage) would fail it unless run via `STAGE_FILES`, which is not default (line 160). Whether m2a-test passes: not run |
| R1 Camera closer + rim light | Met (Fact) | `config.json:19-20` (5 / 2.8); `tests/rim-light.test.mjs` exists |
| R1 Mikoy rebuilt from turnaround | Met per CLAUDE.md status (T11-T18); `tests/mikoy.test.mjs` exists. Not visually checked |

## 2. Built but not called for by the plan (Fact)
- Debug and extra stages: `sections-demo.json`, `proto.json` in `public/stages/`. They ship in the APK and web build (Guess: harmless, but they are reachable via `?stage=`).
- Pause menu plus Esc/Start pause (`main.js:214-227`), `?stats` render info (`main.js:49-72`), `?pose=`, `window.skaGame` global (`main.js:277`), Android scripts `scripts/immersive.mjs` and `scripts/patch-android.mjs`, APK signature verification (`build.yml:52-61`). All are reasonable extras.
- `forest.json` uses a raw `pieces` form, so two stage formats are live.

## 3. Root CLAUDE.md "Rules" check
- Top-level `await`: none found (grep for `^\s*await` in `src/`; `await` appears only inside `async` functions, `main.js:172`). **OK.**
- Deep Babylon imports: all imports seen use `@babylonjs/core/...` (`main.js:1-7`, `bolt.js:1-3`, `chunks.js:7`). No grep hit for a bare `'@babylonjs/core'`. **OK.**
- Pure logic without Babylon/DOM: `shot.js`, `progress.js` and `safeGround.js` are pure (Fact for shot and progress; safeGround not read). `src/world/collision.js` and `chunks.js`'s `planChunks` are pure, but `chunks.js` imports Babylon `Mesh` at the top (`chunks.js:7`). It sits in `world/`, not `logic/`, and the pure part is tested separately (`tests/chunks.test.mjs`). **OK; note that `src/world/chunks.js` cannot be imported in Node without the resolve hook (`tests/babylon-resolve-hook.mjs`).**
- No on-screen score or timer: grep finds only the comment `hud.js:3` ("no score, no timer"). **OK.** Gem count is planned for the stage end only.
- No game over: **OK** (`health.js:3`, `applyHealthResult`).
- Never commit build output: not checked (git status was unavailable).
- `signing/debug.p12` is used and verified by the workflow (`build.yml:58-61`). Matches CLAUDE.md.

## 4. Risks before a play test
1. **The Play button loads the M1 grey-box `forest.json`** (`title.js` calls `startStage(id)`), not an M2a-length stage. The M2a systems are only exercised via `?stage=m2a-test`. Tell the owner which URL or stage to play. (Fact for the stage files; Guess for the title wiring, which I did not read.)
2. **Cloud build never run.** The workflow runs `node --test tests/` first (`build.yml:32`), so any failing test blocks the APK. `stage-length` defaults to `m2a-test` and simulates up to 1500 s at 60 Hz, which may be slow on CI (Guess). Nobody has run `npm test` in this review.
3. **No web/Pages deploy**, so iPhone cannot be tested yet (brief B9, plan M1). Needs a decision from the owner.
4. **Performance unmeasured.** All enemies and the checkpoint/goal meshes are alive for the whole stage. Merge by material is per chunk. Check `?stats` on the S23+ with `m2a-test`.
5. **m2a-test segment length** depends on the bot (`stage-length.test.mjs`) matching real play. The bot ignores enemies and jump timing, so a human takes at least that long (Guess). A 7-year-old walking back for gems is not modelled.
6. Palette hex values were picked by eye (design section 1). A side-by-side check with `team/art/palette-reference.png` is still open.
7. Gems and animals have no visuals or pickup code, and the sound is absent. Do not expect them in the M2a play test.
8. The snow and candy buttons: `isUnlocked` is true only after clearing the previous stage; with no JSON a finished forest unlocks a stage that says "Coming soon!" (`main.js:174`, Fact).

## 5. Keep unchanged
Brief list says "Nothing yet". No conflict found.

# Impact check M2b Magical Forest (2026-12-04)

Read-only review. I did not run anything. Test numbers come from `team/reports/T32b-test.md` (910 pass, 0 fail, build OK) and are the Tester's claim. Fact = seen in code or reports, Guess = inferred. No browser or phone check was possible.

## 1. Owner decisions and plan items

| Item | Status | Evidence |
|---|---|---|
| Forest >= 10 min, 5 checkpoints, >= 120 s per segment | Met in the bot test | `forest.json` has `checkpointPad` sections (lines 44, 77 and more) and is in the default `STAGE_FILES` (T32b report: sprint 140.8-148.4 s per segment, 860 s total, walk 1460 s). Guess: a child will take longer than the bot |
| Real forest in `forest.json`, M1 box kept as `forest-greybox.json` | Met | `public/stages/forest.json:1-6`, `forest-greybox.json` exists |
| 3 forest enemy looks, all walkers, >= 3 variants | Met | `src/actors/enemies/index.js:21-23` (mushroom, sprout, stump). 64 enemies, all 3 kinds in every segment (T32b) |
| More enemies (8-12 per segment) | Met, slightly over | 9/11/10/10/12/12 per segment (T32b). Design target 8-12; the test allows 8-15. Guess: 12 per segment may be heavy for a 7-year-old; set by `enemyDensity: 0.7` (`forest.json:7`) |
| Animals: bunny, fawn, owl, butterfly, firefly | Met | `src/actors/animals/`, `src/logic/animals.js`. 54 defs, 0 on the path (T32b) |
| Challenges: gem side paths, rolling hazards, moving platforms | Met | `forest.json:19, 30, 32, 39`. 8 moving platforms (T32b). Bouncy mushrooms correctly absent |
| Free to jump off moving platforms | Met in code | `src/world/collision.js:215-228` returns `onMoving`. `main.js:427` calls `world.update(gameTime, pos)`. Safe-ground ignores `onMoving` spots (`safeGround.js:13`) |
| Gems drawn, collected, count only on stage clear, best saved | Met | `main.js:218`; `ui/stageClear.js:19`; `progress.js:55`. 28 gems on walkable ground (T32b) |
| Sound: soft synthesized chimes, mute on pause menu, starts after first tap | Met | `src/audio/sfx.js:62-75`; `hud.js:26`; calls at `main.js:307-470` |
| Mint mist ~40-110 m | Met | `themes.js:19` (`fogStart: 40, fogEnd: 110`) |
| Decor: giant trees, glowing mushrooms, crystal flowers, never on the path | Met by tests | `src/world/decor/`; `tests/decor.test.mjs`, ground-layers tests. Guess: crystal flowers are not visible in what I read |
| Hide floating sky; 3D near / 2D far | Met | T31b: `world/sprites/*`, `decor/backdrop.js`; T31b report says ravines under gaps |
| Natural edging, no cyan walls, invisible barriers | Met | `chunks.js:82,91` skips barrier pieces (invisible); edging in `decor/edging.js`; `t35-natural-path.test.mjs` checks edging only on closed edges |
| Earth and grass path texture | Met | `src/world/textures/trail.js:4,15` (256x512, procedural) |
| Bends curve as arcs; natural slopes | Met | `forest.json:14` (`bend` with angle and radius, `curve` sections); ribbons in `src/world/ribbon.js`. Some `stepsUp` and `rampUp` remain (`forest.json:12, 47`). Guess: `stepsUp` may look blocky, which the owner asked to avoid |
| Homing shot, lock marker follows enemy height | Met | T36; `actors/lockMarker.js:6` |
| Stage clear screen | Met | `stageClear.js` |
| Mikoy rebuilt from turnaround | Met (carried from M2a) | T11-T18 |
| Palette, Polybius plus Fizzy Drink accents | Partly | Hex values chosen by eye (see impact-m1-m2a risk 6); still no side-by-side check with `team/art/palette-reference.png` |

## 2. Rules in root CLAUDE.md

- No top-level `await`: grep `^\s*await` in `src/`: 0 hits. OK.
- Deep Babylon imports: grep for a bare `'@babylonjs/core'` import: 0 hits. OK.
- No score or timer on screen: no HUD score or timer found. The gem count appears only in `stageClear.js:19`. OK.
- No game over: `health.js:3` unchanged. OK.
- No flashing: `lockMarker.js:6` says steady glow. Enemy hit flash is 0.2 s with a 0.55 overlay (`enemy.js:16`, `enemies/index.js:142`). The touch shoot button toggles a `flash` CSS class for 0.15 s (`core/input.js:87,163`). Guess: both are brief single flashes, not strobing, but the owner's "no flashing" rule is worth a look on a real screen. Fireflies are "slow glowing dots" per the design; I did not read the pulse rate.
- Pure logic in `src/logic/*`: new logic files `movers.js`, `animals.js`, `gems.js` sit there. OK.

## 3. Built but not called for by the plan (Fact)

- `public/stages/m2b-demo.json` and the older `sections-demo.json`, `m2a-test.json`, `proto.json` all ship in `public/` (so in the APK). They are not referenced by `src/` (grep). Only reachable through `?stage=`. Harmless, but they add to the APK size.
- Extra set pieces beyond the plan list: `sideNook`, `stepsUp`, `bridge`, `gapRun` (`forest.json`). They are in the design list, so fine.
- Named segments (Mossy Gate, Bramble Hollow and others) appear in the T32b checklist. Not found in the plan. Guess: just labels.

## 4. Open risks before a play test

1. **Phone performance is unmeasured.** The T32 notes (`team/tasks/T32.md:76-78`) give 45-70 draw calls and 21k-37k triangles, but from headless Chrome on SwiftShader, so fps "meaningless". Mikoy alone is 5,715 tris. The 30 fps goal (brief B3) is unproven. Use `?stats` on the S23+. Enemies (64) and animals (54) are built for the whole stage, not streamed (Guess, as in impact-m1-m2a risk 4; I did not re-read `main.js:186`).
2. **Load time.** `src/world/sprites/atlas.js:1-5,16` renders a 1024x1024 atlas at load time with a software rasteriser, plus procedural bands and a 256x512 trail texture. Nothing is pre-baked. Guess: this could cost a noticeable delay on a phone CPU (maybe seconds); not measured. Cached after first build per session only (`atlas.js:32`), not across launches.
3. **Test suite takes over 2 minutes** (your note). Cause is Guess: `stage-length.test.mjs` runs bots over `m2a-test` and `forest.json` (860 s of sim at 60 Hz each), plus `forest-v2.test.mjs` walk and sprint bots over 5,750 m. `build.yml:33` runs `node --test tests/` before the APK, so every cloud build pays this. Options for the Commander (not a fix from me): keep it, or split slow bot tests from the quick suite.
4. **Length vs a child.** Sprint run is about 14 min, walk about 24 min with 64 enemies. The owner asked for >= 10 min at the fastest, so this is met, but the walk time is long for a 7-year-old without a break. Checkpoints are the only save points (progress saves only unlocked stages, `progress.js:37`). Guess: fine.
5. **Cloud build and web deploy still never run**; no Pages deploy (`build.yml:2`), so the iPhone cannot be tested. Same as impact-m1-m2a risks 2 and 3.
6. **Not checked in a browser**: visual look (mist, edging, slopes, decor density), touch feel, moving platform jump-off feel, enemy density. Screenshots exist in `team/reports/T32-shots/` and `T31b-shots/` (not opened by me).
7. **Snow and candy** still have no JSON; finishing the forest unlocks a "Coming soon!" stage (`main.js:174`). Expected until M3. Tell the owner.
8. **Moving platforms and gem pickups need a human**: the bots follow fixed rules (T32b "Not run"), so "easy to reach" and "fair timing" are unverified.

## 5. Keep unchanged

Brief list: "Nothing yet". No conflict found. Old forest tests now point at `forest-greybox.json` (T32b), so M1 behaviour is still covered.

## Commander review (2026-12-04)
Analyst notes checked: forest.json stepsUp/stepsDown have no `stairs`, so in v2 they are smooth slopes (not blocky). Palette hex values were re-sampled pixel by pixel in T19 (Coder notes), not only by eye.

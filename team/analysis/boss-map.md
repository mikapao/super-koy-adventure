# Boss map (T68): what the forest boss fight plugs into

Read-only trace, 2026-12-07. **Fact** = seen in code with file:line. **Guess** = inferred. Paths are from the repo root.

## 1. End zone / goal

- **Fact:** `public/stages/forest.json` is a hand-editable v2 file with `start` and `sections` (grep: keys `start`, `sections`). It has no `goal`, `goalPad`, `killY` or `checkpoints` key, so the assembler defaults apply.
- **Fact:** The assembler adds the goal after the last section (`src/world/assemble.js:189-196`). It is a closing **straight**: `padLen = max(6, goalPad.length ?? 8)` and width `W = cursor.w ?? 6`, which is the exit width of the last section. The goal point sits 3 m before the pad's far end (`F.point(padLen - 3)`, line 195). `json.goal` and `json.goalPad` can override this (lines 191, 196).
- **Fact:** The last forest section is `st(40)` after a width-8 curve (`scripts/stage-gen/forest/gen.mjs:89`), so the exit width should be the default 6 (**Guess**: `exit(W)` returns the section's own width, not checked). Space around the goal is therefore a **6 m x 8 m closed pad** (about 5 m behind the portal), not an arena.
- **Fact:** The pad's far end is a closed ribbon end, which acts as an invisible wall (`assemble.js:106`, `collision.js:10-13`). The path is a ribbon: smooth walk-on strip, flat only if the last section was flat. There is no wide flat area.
- **Fact:** `buildStage` makes the goal `{ radius: 1.5, height: 2, ...stage.goal }` (`src/world/stage.js:81`) and draws a glowing ring portal (`stage.js:68`, `pieces.js:772`).
- **Fact, on reaching it:** `physicsStep` tests xz distance < radius and |feetY - goal.y| < height (`src/main.js:708-718`). Then it calls `completeStage` and `clearCheckpoint`, records gems, `music.fadeOut(1.2)`, `setState("clear")` and `showClear()`.
- **Fact:** `showClear` (`main.js:722-735`) uses `busy=true` and skips the story if the dev option Skip story is on. Otherwise it loads `<id>-outro`, fades to black, runs `story.play`, shows the clear screen and fades in.
- **Fact:** `public/story/forest-outro.txt` is only a template with comment lines (empty script). `loadStory` treats it as "no scenes" (`src/ui/story.js:34`).
- **Fact, `?dev` End zone and `&cp=end`:** both call `startStage(..., { endZone: true })` (`devpanel.js:55`, `main.js:215-217, 785`). `endZonePoint(rail, goal, 12)` picks the rail point 12 m before the goal (`devopts.js:61-79`, `main.js:404-408`). That point is where Mikoy respawns. The checkpoint is set to the **last checkpoint** (`main.js:408`), so a fall comes back there, not at the stage start.
- **Arena without touching the generator:** **Fact:** `json.pieces` raw pieces are appended (`assemble.js:199`, collision types box/obox/disc, `collision.js:111-137`). **Fact:** `goalPad.length` and `json.goal` are already supported (`assemble.js:191-196`). So an arena can come from **JSON only**:
  - (a) set `goalPad: { length: 30 }`;
  - (b) widen the last section with `width` (for example `st(40, { width: 16 })`), since the pad takes its width from `cursor.w`;
  - (c) add fence `obox` pieces to `pieces`.
- **Guess:** `gen.mjs` is not needed for this.
  - `gen.mjs` is a scratch tool whose imports are Windows `file:///E:/Dev/...` paths (`gen.mjs:4`, `at.mjs:5`, `checks.mjs:6`). It will not run on Ubuntu without edits, and its README says so (`scripts/stage-gen/forest/README.md:3`).
  - **Not found:** any write-to-forest.json code in `gen.mjs`. Only `readFileSync`/`writeFileSync` imports (line 3), and the `--write` mentioned in the header is not implemented.
  - The committed JSON seems to be the source.
- **Fact:** Tests that read the goal:
  - `tests/forest-stage.test.mjs:76,109` (rail end within 1.5 m of the goal).
  - `tests/forest-v2.test.mjs:35-41`.
  - `tests/forest-bot.test.mjs:66,106-120` (the bot must reach the portal).
  - `tests/stages/forest-v2-bots.mjs:54`.
  - A longer pad or a boss gate must keep these green (**Guess**: the 109 check is in a test I read only by grep; run it).

## 2. Magic shot

- **Fact:** Each frame `updateCombat` (`main.js:605-640`) builds `targets()` = `enemies.list` plus `rollers.list` (line 608). `pickTarget(feet, yaw, targets, AIM)` (`src/logic/shot.js:40-55`) returns the **nearest alive** object within 16 m (flat x/z) and within +-45 degrees (`AIM`, line 25).
- **Fact:** The lock-on ring is drawn at `target.y + (target.height ?? 1.3) + 0.3` (`lockMarker.js:23`).
- **Fact:** A press fires if `shootTick` allows it (0.3 s cooldown, `shot.js:3-22`). Then `bolts.fire(from, fx, fz, aim, lockTarget)` with `aim` = target x, y+0.6, z (`main.js:611-616`).
- **Fact, homing:** `src/actors/bolt.js:179-183`. The bolt steers at `target.x, y+0.6, z` while `target.alive`, up to 3 s and 30 m (`bolt.js:14`). It ends when the target is not alive (`bolt.js:181`). Without a target it flies 14 m (`bolt.js:13`).
- **Fact, hit test:** per sub-step, for each alive object, `hypot(dx,dz) < 0.3 + (e.radius || 0.6)` **and** `e.y - 0.1 < b.y < e.y + 1.5` (`bolt.js:186-188`). The 1.5 m height window is **fixed** (it ignores `e.height`).
- **Fact, then:** `onHit(e)`. In `main.js:622-626` it is `e.roller ? rollers.damage(e) : enemies.damage(e, 1)`. The result "defeated" plays poof, otherwise hit.
- **Fact:** `enemies.damage` -> `damageEnemy` (`src/logic/enemy.js:104-115`). `hp` starts at 4 for every kind (`enemy.js:7,22-25`). Each hit does `hp -= 1`, sets `hitFlash 0.2` and returns "hit". At 0 it sets `alive=false`, `state="poof"` and returns "defeated". "4 shots each" is **only** this hp.
- **Fact, what a target object must provide:** `x, y, z`, `alive`, `radius` (default 0.6), optionally `height` (lock ring) and `id`. Targets are plain objects (`shot.test.mjs:12-21`).
- **Answer, same code?** Fence and bear can be added **without changing `shot.js` or `bolt.js`**. They only need to be objects in the list passed to `bolts.update`/`pickTarget`. **But `main.js` must change** in two places:
  - `targets()` (`main.js:608`) must include them.
  - The `onHit` callback (`main.js:622`) must route them. Any unknown object falls through to `enemies.damage` -> `damageEnemy`, which would work only if it had hp/state and would poof it.
  - So give boss targets an `e.boss`/`e.fence` flag and handle it first in `onHit`.
- **Fact, limits to design around:**
  - Vertical window is `y-0.1 .. y+1.5`. The bear is about 3.55 m tall (`bearModel.js:24`), so a shot at head height misses a target whose `y` is the feet. Use a target `y` around 1 m, or a target at the chest.
  - The hit shape is one circle. A wide fence needs several target circles or one big `radius`.
  - The lock cone and range filter apply. A target ahead within 16 m is picked even when a nearer enemy is alive. The nearest wins, so the fence must be the nearest target during the fence phase.
  - During the "bear not hittable" phase, the bear must be `alive=false` or not in the list. A dead `target.alive` makes a homing bolt fizzle (`bolt.js:181`).

## 3. Hearts and hits

- **Fact:** `src/logic/health.js`: `createHealth` has max 3 hearts and invuln 1.5 s (lines 5-7).
  - `hit(h, now)`: ignored while invulnerable. Else -1 heart, `invulnUntil = now + 1.5`, returns "hurt", or "depleted" at 0 (lines 14-19).
  - `fall()` takes a heart even while invulnerable and returns "respawn" or "depleted" (22-25).
  - `grantInvuln` and `refill` at lines 28-37.
- **Fact, damage entry point:** `damagePlayer()` (`main.js:525-533`). It returns "ignored" if not `playing`, or if `devOpts.invincible` (**the `?dev` Can't get hurt switch**, line 527). Else `hit()`, `hurtTime=0.4`, `sfx.hurt()` and `applyHealthResult`.
- **Fact:** Enemies and logs call it from `updateCombat`. Walker contact is a cylinder check using `canHurt` (`main.js:633-638`, `enemy.js:118-120`). A rolling log uses `rollers.touching` (`main.js:629`). There is **no** other damage path.
- **Fact:** Hurt blink: `player.setEnabled(!isInvulnerable(...) || floor(gameTime*10)%2===0)` (`main.js:753`). `hurtTime` drives the "hurt" animation (`main.js:644-648`).
- **Fact, zero hearts:** `applyHealthResult` (`main.js:509-522`). On "depleted" it does `refill(health)` and `respawn(checkpoint)` (`main.js:485-489`), resetting safe ground and `respawnAt` the checkpoint (or stage spawn if `-1`). It then calls `grantInvuln` and `hud.setHearts`. The **fall** path calls the same function (`main.js:696`). Under dev invincible, a fall still respawns at safe ground with no heart lost.
- **Hook for "restart the fight, not the checkpoint":** **Guess, from the code:**
  - Inside `applyHealthResult`, in the `result === "depleted"` branch, before `respawn(checkpoint)`: `if (boss && boss.active) { boss.restart(); respawnAt(arenaEntrance); ... }`. It is the single place where "depleted" from **both** hits and falls arrives.
  - A fall into the kill plane also reaches it (and "respawn" with hearts left returns to `safePoint`, which is fine).
  - Rocks must call `damagePlayer()` (not bypass it) so that invincible, invulnerability and hurt animation all work.
- **Fact:** There is no checkpoint inside the pad. Checkpoint triggers are `stage.checkpoints` (`main.js:700-706`) and write `saveCheckpoint` for Continue. If the arena has no checkpoint of its own, Continue returns to the last pad checkpoint before the arena.

## 4. Story

- **Fact:** A script is `public/story/<id>.txt` plus `public/story/cast.txt` (`src/ui/story.js:30`). Parsing is pure (`src/logic/story.js:40-83`): commands `scene`, `music`, `wait`, `shake`; `narrator` is built in (`story.js:11`).
- **Fact:** `main.js:261-271` `playStory(id, startLine)` loads the script. It returns false for a missing/empty script and logs errors without blocking. Intro is played in `startStage` (`main.js:355-358`) after `fader.fadeOut`. Outro is played in `showClear` (`main.js:722-735`). Dev preview is `?story=<id>&line=N` (`main.js:787-795`).
- **Fact, contract:** `story.play` expects the screen to be **already faded to black** and leaves it **black** again (`src/ui/story.js:102-103, 283-288`). The caller fades out before and fades in after.
- **Mid-stage recipe, Fact + Guess:**
  - **Fact:** The world only updates while `state === "playing"` (`main.js:744`, `physicsStep:658`), so a non-playing state freezes everything. A script id other than intro/outro needs nothing special: `playStory("forest-boss")` loads `public/story/forest-boss.txt` by name (`story.js:27-30`).
  - **Guess, steps:**
    1. Set `busy = true` and `setState("paused")` (hud pause menu is shown only by `pause()`, so nothing else appears).
    2. `music.fadeOut()` (`music.js:115`).
    3. `await fader.fadeOut(FADE_MS)`.
    4. `await playStory(id)`.
    5. `music.resume()` (`music.js:119`, refades from the saved offset) and `setState("playing")`.
    6. `takeShootPress()` (as `resume()` does at `main.js:475`) and `await fader.fadeIn`.
    7. `busy = false`.
  - **Fact:** `showClear` is the precedent (`main.js:729-733`). `pause()/resume()` is the precedent for music (`main.js:466-478`).
- **Fact, stage music vs story music:** two separate engines. Stage music is `createMusic` (`audio/music.js`) with `fadeOut/resume/play/stop`. Story music is private to `ui/story.js` (`createStoryMusic`) and is stopped at the end of every `play` (`story.js:284`), with a 1 s fade.
- **Fact:** No separate flag is needed to avoid the boss intro on a fight restart, since nothing in the code replays a script by itself.
- **Fact:** Dev Skip story (`devOpts.skipStory`) skips intro (`main.js:355`) and outro (`main.js:726`). A boss-intro hook should check it too.

## 5. Main loop and pure logic pattern

- **Fact:** `src/core/loop.js` is a pure fixed-step accumulator (1/120 s, max 24 steps, `loop.js:3-28`). `main.js:745` calls `loop.frame(dt, readInput(), physicsStep)`, so `physicsStep` (movement, gameTime, checkpoints, goal) runs at 120 Hz.
- **Fact:** Combat and actors run **once per rendered frame** after the physics steps (`main.js:745-750`): `stage.update`, `platforms.update(gameTime)`, `animals.update`, then `updateCombat(dt)` (`main.js:605`), which updates enemies, rollers, bolts and sparkles.
- **Fact, pattern of `src/logic/*`:**
  - No Babylon or DOM imports.
  - State is a plain object from `createX(def)`.
  - Rules are exported functions `(state, dt, ...)` that mutate it and return a result string: `updateEnemy(e, dt, playerPos)`, `damageEnemy(e, n)`, `hit(h, now)`, `tryShoot(s, now)`.
  - Time is either `dt` or game time `now`.
  - The Babylon "actor" (`src/actors/*`) draws the state: `createEnemies` keeps `list` of logic objects plus `update(dt, playerPos)` and `damage(e, n)` (`src/actors/enemies/index.js:99-220`).
- **Fact, tests:** `node --test "tests/*.test.mjs"`. Examples: `tests/shot.test.mjs`, `enemy.test.mjs`, `health.test.mjs`. They import the real module, build a state, step it by fixed `dt`, and `assert`.
- **A new `src/logic/boss.js` should, Guess following the pattern:**
  - Export `BOSS` constants (rounds 3, fence shots 25, bear shots 20, rock timings).
  - Export `createBoss(def)` returning a plain state: `phase` ("idle", "fence", "vulnerable", "defeated"), `round`, `fenceHp`, `bearHp`, a `rocks[]` list with `{x,z,t,state:"mark"|"fall"|"land"}` and a `rng` seeded or injected for tests.
  - Export `updateBoss(b, dt, playerPos)` returning events (an array like `["rockLanded", ...]`), and `damageFence(b)` / `damageBear(b)` returning "hit" | "broken" | "defeated". Add `restartBoss(b)` and `rockHitsPlayer(rock, feet, player)`.
  - The tests drive it with fixed `dt`, a fake `rng`, and check the 3-round cycle and the restart.
  - `src/actors/boss/*` draws it; `main.js` wires it (target list, damagePlayer, restart hook).

## 6. Bear asset

- **Fact:** The bear is **not** loaded from a glb. `src/actors/boss/bear.js:16` calls `buildBear()` (`bearModel.js:29-45`), which unpacks baked arrays from `bear-mesh.js` (no fetch, no loader). `public/models/boss-bear.glb` exists but is only an export of the same model (`tests/t62-bear.test.mjs:273-305`, `scripts/boss/export-glb.mjs`). **The plan text "public/models/boss-bear.glb" is therefore not the runtime source.**
- **Fact, dynamic import:** the dev viewer uses `await import("./actors/boss/bear.js")` (`main.js:827`). Precedent for a dynamic import inside `boot` is also `devpanel` (`main.js:210`). Nothing in `main.js` statically imports the bear.
- **Fact:** `createBear(scene, opts)` returns `{ root, parts, meshes, tris, dispose }` (`bear.js:75-78`). `root` is a TransformNode at the feet between the hind soles, facing +Z. Parts are separate meshes under `root`: `body, head, jaw, armL, armR, legL, legR, tail, skirt` (test `t62-bear.test.mjs:29`; `parts[p.name]`, `bear.js:72`). `armL/legL` are mirrored by `armR/legR` (+x is Right).
- **Fact, pivots:** each part mesh's own origin is its joint (shoulder, hip, neck, jaw hinge, per `bearModel.js:8-9`). `bear.js:59` sets `mesh.position = pivot`, so rotating `parts.X.rotation` animates the joint. Eye faces are split into a child mesh `bear-<part>-glow`, same pivot.
- **Fact, size:** about 3.55 m tall including the ears (`BEAR_HEIGHT`, `bearModel.js:24`). Tests assert 3.3-3.8 m (`t62-bear.test.mjs:88-93`). Feet are near x=z=0 (lines 78-86). Arms reach beyond |x| 0.9 (test line 136), so a footprint radius of about 1.2 m is a **Guess**. Triangles 3,100 (CLAUDE.md T65 note; test budget 2,500-4,000).
- **Fact, materials rule:**
  - `bear-mat` and `bear-glow-mat` are each made once and never cloned.
  - The light plugin is added at creation with `seeThrough(mat)` (`bear.js:22,28`; `pieces.js:167` is a no-op without `window`).
  - `warmShaders(scene, ...)` is called at stage start (`main.js:436`). It compiles every mesh in the scene, enabled or not (`pieces.js:341-345`).
  - The bear must therefore be **created, then disabled, before that line** for the forest stage. If it is created later (for example when the arena is reached) its shaders compile during play and break the T49 rule "0 shader compiles in play".
  - The dynamic import must also finish **before** warm-up (await it in `startStage` before `main.js:436`; it only needs to be done when the stage is the forest).
  - A fence material and the rock material go the same way: made once at stage build, `seeThrough` if lit, never cloned.
  - Hit flashes: enemies use `mesh.renderOverlay` + `overlayColor` (`enemies/index.js:6,143,173`). The warm-up covers that outline shader for non-frozen meshes with materials (`pieces.js:361-370`). The bear meshes would qualify if they get the same overlay.
- **Fact:** No animation code exists for the bear yet (no idle, no throw, no hit pose) and it is not placed in a stage (`bear.js:6`).

## 7. UI for a progress bar

- **Fact:** HUD is DOM (`src/ui/hud.js:5-68`): `.hearts` top-left (48 px, `ui.css:13`), `.gemcount` under it (`ui.css:14`), a pause button top-right. Elements are made with `el()` from `ui/util.js`, and `#ui .hud` is `position:absolute; inset:0; pointer-events:none` (`ui.css:12`). `setHearts/setGems` are the update API.
- **Fact:** No bar, billboard-bar or health-bar code exists in `src/ui` or `src/actors`. **Not found** (searched `hud.js`, `lockMarker.js`, `bolt.js`, `enemies/index.js`, `hazards.js`).
- **Fact, nearest world-space precedent:** `lockMarker.js` is a torus mesh that tracks a target each frame (`lockMarker.js:20-26`). It uses `StandardMaterial` with emissive only and no light plugin. Decor billboards exist in `src/world/sprites/billboards.js` (**Guess**: for scenery, not reused; not read).
- **Guess, options:**
  - (a) A DOM bar in the HUD, fixed at top centre, with a new `hud.setBoss(frac, label)`. It is simple, always readable, and has no shader or warm-up risk.
  - (b) A flat bar mesh above the fence/bear that faces the camera. This matches "a small bar over the fence/bear", but needs its own emissive material built at stage load.
  - (c) A DOM bar positioned with a world-to-screen projection each frame. The owner asked for the bar "over the fence (then over the bear)", so (b) or (c) matches the words; (a) is the cheapest.
- **Fact:** the pause button and hearts use `pointer-events` rules in `ui.css`; a DOM bar needs `pointer-events:none` so it does not eat touches.

## 8. Enemy projectiles / hazards

- **Fact:** Nothing throws or drops objects at Mikoy today. Hazards are walker enemies (`logic/enemy.js`), rolling-lane logs (`actors/hazards.js` + `logic/movers.js`) and moving platforms. **Not found:** any projectile, any falling object, any ground marker for incoming danger (searched `hazards.js`, `enemies/index.js`, `bolt.js`, `lockMarker.js`, `main.js`).
- **Fact, reusable "warning" idea:** a rolling log has a `warn` phase with shake, bob and pulsing emissive (`hazards.js:195-200`). A `mat.emissiveColor` lerp of `sin(t*12)`, one material per log.
- **Fact, reusable pieces:**
  - **Pulsing red zone:** `CreateDisc` with an alpha emissive material, as in the blob shadow (`main.js:150-159`). Pulse by changing emissive/alpha or scale. One pooled disc per active rock, each with its own material if the pulse differs, but never cloned.
  - **Rocks:** `CreateSphere`/`CreateBox` low poly or one baked mesh (**Guess**), pooled like bolts (`bolt.js:88-102`), meshes made once and reused.
  - **Impact:** `sparkles.burst(x, y, z, n)` (`bolt.js:38`) and the poof bits `createPoofBits`, which is private to `enemies/index.js:42` (it would need exporting).
  - **Hit test on Mikoy:** copy the enemy contact rule: xz distance < radius + `P.radius`, and `pos.y` inside the rock's height (`main.js:635`), then call `damagePlayer()`.
  - Sounds: `sfx.hit()/poof()/hurt()` exist (`main.js:624,530`). **Not checked:** whether a rock-landing sound is in `src/audio/sfx.js`.

## Risks and suggestions

1. **Goal ends the stage before a boss can run.** `main.js:708-718` completes the stage on touching the portal. The boss fight must sit **before** it (gate the goal trigger while the boss is active) or replace it (the goal becomes the fight end). The outro hook is `showClear` (`main.js:722`), where the owner's closing scene already plays.
2. **The pad is only 6 x 8 m.** Arena by JSON alone: `goalPad.length`, a wide last section, `pieces` obox fence (`assemble.js:191,199`). No assembler or generator change is needed, but then the assembler's invisible closed ribbon edges (`collision.js:10-13`) still bound the arena (a wide pad has **walls**, good for keeping Mikoy in).
3. **A breaking fence needs a collision that can disappear.** `createWorld` builds static grids at creation (`collision.js:141-150`); **no remove/disable API found**. Safer: make the fence **not solid** (a visual and a shot target, with Mikoy kept away by a closed pad end or by distance), or use a mover box (always tested, `collision.js:101-110`) that is slid away on break (**Guess**, untested).
4. **`main.js` is the integration point.** Four edits are unavoidable: `targets()` and `onHit` (`:608, :622`), `applyHealthResult` (`:509`), the goal gate (`:708`), and `startStage` (create the boss before warm-up, `:436`). Keep logic in `src/logic/boss.js` so tests can cover it.
5. **Shader rule (T48/T49).** Create the bear, fence, rocks, red disc and bar materials in `startStage` **before** `warmShaders` (`main.js:436`), with `seeThrough` where lit, never cloned. The dynamic import must be awaited before that line.
6. **Bolt vertical window.** The hit window is fixed at 1.5 m above the target's `y` (`bolt.js:189`), so a tall bear needs a chest-height target `y`. Lock ring height uses `target.height` (`lockMarker.js:23`), so set `height`.
7. **Restart and checkpoints.** Without an arena checkpoint, Continue resumes at the last pad (`main.js:700-706`). Decide if the arena entrance should be a checkpoint, since "restart at the entrance" and "Continue" should agree.
8. **Dev tools.** `&cp=end` lands 12 m before the goal (`devopts.js:61`). With a longer pad that may now be inside or before the arena, so an extra dev jump "boss arena" is likely useful. Dev Skip story and Can't get hurt must be honoured by the new scenes and rocks.
9. **The outro is currently empty** (`public/story/forest-outro.txt:9`). The owner writes it. A `forest-boss` intro script follows the same format.
10. **Not verifiable by reading (needs running):** frame cost of the arena, whether the pad width really is 6 m, whether shader compiles stay at 0 in play (`team/reports/T49-shots/tools/drive.mjs`), and the `tests/forest-stage.test.mjs:109` rail-end rule against a longer pad. Suggest running `npm test` after any stage JSON edit.

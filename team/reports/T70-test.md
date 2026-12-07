# T70-test report

**Verdict:** FAIL (one check fails: the stake row does not reach the arena walls; see Failures)

## Commands run
```
node --test tests/t70-arena.test.mjs
npm test
npm run build
npm run test:stages
which chromium chromium-browser google-chrome google-chrome-stable   (no output: Chrome not installed)
```
(`npm test` was run twice: once before and once after dropping an extra assertion from `tests/forest-v2.test.mjs`. Totals below are from the second run.)

## Test changes (per the Commander decisions in T70)
- `tests/forest-v2.test.mjs`
  - "forest.json is a version 2 stage ...": now expects 6 checkpoints after assembly and 7 segments. The 5 `checkpointPad` sections check is unchanged (the arena checkpoint is a raw entry, not a pad, so there are still 5 pads).
  - ">= 24 enemies in every segment": the arena segment (segment 7, cp6 -> goal) is exempt. The other six segments keep the rule and the 3-kinds rule.
  - Header comments updated to match.
- `tests/stages/stage-length.mjs`: the ">= 120 s per segment" rule skips the segment named `cp<N>->goal` only when the stage file has an `arena` entry. Other segments and other stages keep the rule.
- New `tests/t70-arena.test.mjs` (31 checks). `arenaLayout` and `createArena` are imported through `tests/babylon-node.mjs` (NullEngine, no GPU). This works in Node, so nothing was skipped for that reason.

## Results

Acceptance items (T70 task section "Acceptance"):

| # | Acceptance item | Result | Checks behind it |
|---|---|---|---|
| 1 | `npm test` passes except conflicting tests; `npm run build` OK | FAIL | npm test: 1245 pass, 1 fail (T70 stake row width). Build: PASS (exit 0). The two forest-v2 conflicts are resolved by the Commander-decided edits, not reported as conflicts. |
| 2 | Forest arena: entrance checkpoint is the last one, trigger after it, no story with the empty script | PASS for the stage data; NOT CHECKED at runtime | PASS: "arena entry has the agreed spots and is 36 m x 18 m"; "arena checkpoint is the last checkpoint (6 in all)"; "checkpoint in the same format as the others (x, y, z, radius)"; "trigger after the checkpoint, outside its radius"; "forest-boss.txt is a template" (parseScript gives 0 steps, 0 errors). NOT CHECKED: checkpoint saving and Continue, crossing the line starting the fight, and the story not showing in the running game (needs main.js in a browser or a headless run). |
| 3 | Shots lock to the fence, then the bear; 25 + 20 shots per round, 3 rounds, then the portal opens | PASS for the rules only; NOT CHECKED for the routing in main.js | PASS (existing `tests/boss.test.mjs` A1/A2, run inside npm test): full fight, 3 rounds, alive flags, ignored hits. T70: resetBoss from fence, rebuild and open phases. NOT CHECKED: that main.js sends fence and bear shots to the right target in the game. |
| 4 | Rocks arc to the red zone; 1 heart; out of hearts restarts at the arena checkpoint at round 1; Can't get hurt | PASS for the rules only; NOT CHECKED for the wiring | PASS (boss.test A3/A4): landings, hitPlayer edges, maxRocks. PASS (T70 resetBoss): back to idle round 1, rocks cleared. NOT CHECKED: damagePlayer, invulnerability and Can't get hurt in the game, and the arena-checkpoint respawn. |
| 5 | Mikoy cannot pass the fence line before the bear is defeated | PASS for the rule; NOT CHECKED for the call in the game loop | PASS: keepBack (11 checks): far side untouched, 0.8 m line exact, 0.5 m and past-the-fence pushed back to 0.8 m, sideways position kept, slanted line, no push when defeated, no line means no push, fence-phase push. NOT CHECKED: that main.js calls keepBack after each physics step. |
| 6 | Other stages and the forest before the arena unchanged; `npm run test:stages` 11/11 | PASS | `npm run test:stages`: 11 tests, 11 pass, 0 fail. Forest segments cp1->cp6 are 240-252 s each, the arena segment (cp6 -> goal) is 10.1 s (exempt). Note: no numbers from before the change were recorded, so "unchanged" is shown by the bot checks only. |
| 7 | 0 shader compiles in play (drive.mjs high and low) | NOT CHECKED | Chrome is not installed (`which` finds no browser). Not installed, as instructed. |
| 8 | Screenshots in team/reports/T70-shots/ | NOT CHECKED | Chrome is not installed. |

Detailed checks in `tests/t70-arena.test.mjs`:

| Check | Result |
|---|---|
| keepBack: far on her side, no move | PASS |
| keepBack: exactly 0.8 m on her side, no move | PASS |
| keepBack: 1 m on her side, no move | PASS |
| keepBack: 0.5 m from the fence, pushed to 0.8 m | PASS |
| keepBack: on the fence line and past it, pushed to 0.8 m (z = 24, 24.6, 26, 40) | PASS |
| keepBack: sideways x kept | PASS |
| keepBack: slanted line, moves only along the line | PASS |
| keepBack: radius argument has no effect | PASS |
| keepBack: no push when defeated | PASS |
| keepBack: no line in def, no push | PASS |
| keepBack: fence phase still holds her | PASS |
| resetBoss: from fence phase (idle, round 1, full hp, rocks 0, time 0, throwTimer = startDelay, targets not alive) | PASS |
| resetBoss: from rebuild (round 2) and from open | PASS |
| resetBoss: idle has no rocks, shots ignored, startBoss starts round 1 again | PASS |
| resetBoss: twice is the same as once | PASS |
| resetBoss: defeated unchanged | PASS |
| resetBoss: idle, no harm | PASS |
| arenaLayout (synthetic, forward +z): start, trigger s=6, fence s=24, bear s=29, rock circle s=14 r=8, groundY, width | PASS |
| arenaLayout: right-hand side is +x for forward +z; lateral offset | PASS |
| arenaLayout: turning the forward direction; tangent length ignored | PASS |
| arenaLayout feeds createBoss (fence and bear targets at the layout points; keepBack uses the line) | PASS |
| arenaLayout on the real forest: checkpoint, trigger, fence, bear and rock centre within 0.5 m of the rail | PASS |
| forest.json arena entry: spots 2/6/24/29, rock 14 r 8, width 18; last section is a 36 m, 18 m straight with noPatrols | PASS |
| forest.json: arena checkpoint is the 6th (last) checkpoint, the five pads come before it on the rail | PASS |
| forest.json: checkpoint has the same keys as the others and the same radius | PASS |
| forest.json: trigger is 4 m past the checkpoint on the rail, outside its 3 m radius | PASS |
| forest.json: order along the rail: checkpoint < trigger < fence < bear < goal; goal about 17 m behind the fence and 38-40.5 m past the checkpoint | PASS |
| forest.json: goal stands on the rail (within 0.5 m) | PASS |
| createArena (NullEngine): 2 rocks, 2 discs, one shared wood material, stakes (28) | PASS (rock, disc, material counts) |
| createArena (NullEngine): stake row spans the full 18 m width (outermost stake centres within 0.3 m of each wall) | FAIL (0.63 m) |
| createArena: fence node at the layout's fence point | PASS |
| forest-boss.txt: only comment lines, parses with 0 errors and 0 steps | PASS |

Fast suite totals (`npm test`, second run): 1248 tests, 1245 pass, 1 fail, 1 skipped, 1 todo. The skipped and todo tests are not in the T70 files (same as before this task).

## Failures

**1. Stake row does not reach the arena walls** (`tests/t70-arena.test.mjs`, test "createArena (NullEngine) ... row spans the 18 m width", assertion at line 387)
- What I did: built `createArena` in a Babylon NullEngine scene with the forest's `arena` spec and counted the stakes and their x positions.
- Expected: the fence is "across the full width" (T70 task, s = 24). Outermost stake centres within 0.3 m of each wall.
- Actual: 28 stakes, spacing 0.62 m, row span 16.74 m. Each end leaves 0.63 m of open ground between the outermost stake centre and the wall.
- Likely cause: `src/actors/boss/arena.js`, the stake count line `const n = Math.max(2, Math.floor((layout.width - 1) / STAKE_GAP) + 1);` (the "- 1" and the floor shorten the row). The stake positions are then centred on `layout.boss.fence`.
- Impact: visual only. `keepBack` in `src/logic/boss.js` still stops Mikoy at the line, but a child can see a gap at each end of the fence. The stakes are not a collision piece (map risk 3).
- Not fixed by me (Tester rule). If the Commander decides the 0.63 m end gaps are acceptable, this test's 0.3 m threshold should be changed then, and that change should be noted here.

No other check failed.

## Not run
- Acceptance 7 (0 shader compiles, `node team/reports/T49-shots/tools/drive.mjs high|low`): Chrome is not installed on this server; nothing installed, as instructed.
- Acceptance 8 (screenshots in `team/reports/T70-shots/`): needs Chrome. Not run.
- Runtime fight flow in the game (story fade, trigger start, shots routed to fence or bear, rock damage, Can't get hurt, restart at the arena checkpoint, Continue landing at the checkpoint, the progress bar placement, the dev End zone): needs `main.js` running in a browser. Only the rules and the stage data are checked here.
- Narrow (6 m) to wide (18 m) join walking: needs a run in a browser. The bot runs in `test:stages` pass across the whole forest, including the arena, but they do not check the look.

## For the user's browser checklist
- Walk to the arena at the forest end: the join from the narrow path to the 18 m wide arena looks and walks fine.
- Continue after a fall in the arena lands at the arena entrance (not at the start of the forest).
- Crossing the line starts the fight; with `public/story/forest-boss.txt` empty, no story appears.
- Fence phase: stakes lean, darken and fall as the bar shrinks; each hit flashes white; the bar sits over the fence and is gold; no numbers or text on screen.
- Rocks fly in an arc into the red discs; standing in a disc costs one heart; the disc pulses faster before a rock lands.
- Out of hearts in the arena restarts at the entrance at round 1 with the fence standing again.
- Open phase: the bear wobbles, flashes on each hit, and the bar moves over the bear.
- Defeated: the bear bounces with sparkles, then the portal behind the bear can be reached and the stage clears as before.
- Mikoy cannot walk through the fence line before the bear is defeated (she is held at the line).

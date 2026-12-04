# T32b test report

**Verdict:** PASS

Run on branch milestone/m2b-forest, 2026-12-04. No app code was edited. Test files changed: `tests/assemble.test.mjs`, `tests/forest-bot.test.mjs`, `tests/forest-stage.test.mjs`, `tests/rail-guard.test.mjs`, `tests/safe-ground-fall.test.mjs` (point at `forest-greybox.json`), `tests/stage-length.test.mjs` (moving platforms, default files), and new `tests/forest-v2.test.mjs`.

## Commands run

```
npm test
npm run build
node --test tests/assemble.test.mjs tests/forest-bot.test.mjs tests/forest-stage.test.mjs tests/rail-guard.test.mjs tests/safe-ground-fall.test.mjs
node --test tests/stage-length.test.mjs
node --test tests/forest-v2.test.mjs
```

Before the change, `npm test` had 5 failures (the five old-forest tests, which read the raw v2 `forest.json`). Those five tests were then pointed at `public/stages/forest-greybox.json`.

## Results

`npm test` (after the change): 910 pass, 0 fail, 1 skipped, 1 todo (912 total). The runner exited with code 0. Its output has an empty "failing tests:" heading with no entries under it, and "fail 0" in the summary.

| Check | Result |
|---|---|
| assemble: raw stages forest-greybox.json comes back as the same object | pass |
| forest-bot (walk to the ledge, greybox) | pass |
| forest-stage (schema, gaps, enemy defs, respawn on greybox) | pass |
| rail-guard: greybox rail gives a finite point.y at every arc length | pass |
| safe-ground-fall (greybox) | pass |
| stage-length: m2a-test.json speed-run reaches goal, 0 falls | pass |
| stage-length: m2a-test.json every checkpoint segment >= 120 s | pass |
| stage-length: forest.json speed-run reaches goal, 0 falls | pass |
| stage-length: forest.json every checkpoint segment >= 120 s | pass |
| forest-v2: version 2, 5 checkpointPads, 5 checkpoints, goal | pass |
| forest-v2: 28 gems (20-30), all on walkable ground (gem y equals ground height under it, within 0.05 m) | pass |
| forest-v2: enemies per segment 9/11/10/10/12/12 (8-15), all 3 kinds in every segment | pass |
| forest-v2: all 5 animal kinds present; placeAnimals keeps 54 of 54; 0 on the path | pass |
| forest-v2: walk bot reaches goal, 0 falls (8 moving platforms in the stage) | pass |
| forest-v2: sprint bot reaches goal, 0 falls (8 moving platforms in the stage) | pass |
| `npm run build` | pass (built in 5.99 s, dist/ written) |

### Segment times (sim seconds, fixed 1/60 s steps)

Segments are spawn -> cp1 -> cp2 -> cp3 -> cp4 -> cp5 -> goal. The checkpoint rail positions are at 977, 1935, 2857, 3853 and 4801 m; the goal is at about 5747 m on a 5,750 m rail.

| Segment | Enemies | Sprint bot (stage-length rules, s) | Sprint bot (v2-demo walk/sprint rules, s) | Walk bot (v2-demo rules, s) |
|---|---|---|---|---|
| spawn -> cp1 | 9 | 143.3 | 143.3 | 243.9 |
| cp1 -> cp2 | 11 | 144.0 | 144.0 | 242.7 |
| cp2 -> cp3 | 10 | 142.3 | 142.3 | 239.0 |
| cp3 -> cp4 | 10 | 148.4 | 148.4 | 251.6 |
| cp4 -> cp5 | 12 | 140.8 | 140.8 | 241.1 |
| cp5 -> goal | 12 | 141.4 | 141.4 | 241.4 |
| Total | 64 | 860.2 | 860.2 | 1459.7 |

Every sprint segment is at least 120 s (minimum 140.8 s). Walk total is 1,459.7 s, which is about 24 minutes. Sprint total is 860.2 s, about 14 minutes. Both bots take 43 jumps and 0 falls.

The stage-length bot and the forest-v2 sprint bot both give 143.3/144.0/142.3/148.4/140.8/141.4 s. The two bots use the same v2-demo platform rules, so they agree.

For comparison, m2a-test.json in the stage-length run gives 157.5/144.0/143.9/143.9/160.9/144.3 s, with 0 falls.

### Counts

- Gems: 28 (segments 5/5/5/4/5/4 by the Coder's count; the test checks the total and ground contact).
- Enemies: 64 (9/11/10/10/12/12 per segment). Kinds: sprout 24, stump 21, mushroom 19 in total.
- Animals: 54 defs, all 5 kinds (bunny, fawn, owl, butterfly, firefly). `placeAnimals` keeps all 54.
- Moving platforms: 8 in the stage.

## Failures

None in this run.

Test-side changes made to get here (not app bugs):
- The five old-forest tests read `forest.json`, which is now the v2 stage. They now read `forest-greybox.json`, the M1 forest. Their intent (the raw rail and pieces) is unchanged.
- `tests/stage-length.test.mjs` built its world without movers. It never waited for a platform, so it fell into the first platform gap at rail 633 m. It now passes `movers: stage.movers`, calls `world.update(simT, pos)` each frame, and uses the v2-demo rules (a) to (d) from `tests/v2-demo-bots.test.mjs`. Its default `STAGE_FILES` is now `public/stages/m2a-test.json,public/stages/forest.json`. The >= 120 s per segment and no-falls assertions are unchanged.

## Not run

- Mid-task stats (`?stats` numbers, draw calls, triangles): not part of this test job. The Coder recorded them in T32b notes. Not re-checked.
- Screenshots in `team/reports/T32-shots/`: not checked (they are images for the user).
- Gem "walkable" check uses `world.groundHeight` under each gem (what the bots stand on). Not a check that a child can reach it with a jump, which is for the browser.
- Animal "off the path" check uses `isOnPath` from `src/logic/animals.js` with its default clearance (3.4 m from the rail, 0.5 m around floor/ramp footprints). It does not check the ribbons or the discs. `placeAnimals` drops any animal on the path, so this is a second check, not a full one.
- Walk and sprint bots are the v2-demo rules, not a human. They show the stage is completable with those rules. They do not show that it is fun or gentle.

## For the user's browser checklist

- Walk the forest end to end at walking speed. Check each of the 6 segments feels like a separate place (Mossy Gate, Bramble Hollow, Glowcap Glade, Whispering Bridges, Owl Woods, Starlight Grove).
- Check the 8 moving platforms: you can step or jump off them over a gap. A fall respawns on the last safe ground.
- Check the gems: 28 in total, all easy to reach from a side path or nook.
- Check the enemy clearings: 3 kinds in each segment and the lock ring follows the target height.
- Check the animals: 5 kinds (bunnies on glade knolls, a fawn, owls by the trees, butterflies over flowers, firefly swarms) are visible and do not stand in the path.
- Check the mist and the decor density at the checkpoint pads.
- Check the time: a sprint run is about 14 minutes; a walk run is about 24 minutes. Is that the 10-minute minimum the brief asks for, and does the pace feel right for a 7-year-old?

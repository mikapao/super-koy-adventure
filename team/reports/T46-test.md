# T46-test: keep the test suite fast

**Verdict:** PASS

Tester: Logic Tester (Haiku 5.5). Scope: test files only (`tests/**`), the `scripts` block of `package.json`, and the test step of `.github/workflows/build.yml`. No app code was edited. No assertion was removed or weakened. All 931 checks that passed before the change still pass (920 in `npm test`, 11 in `npm run test:stages`).

## Commands run

Before (per-file timing, one `node --test <file>` process per file, serial, before any change):
```
node time-files2.mjs "E:/Dev/project-hq/super-koy-adventure" "<scratchpad>"   (script in the scratchpad; runs node --test tests/<file> for each top-level tests/*.test.mjs, one process per file)
node --test tests/animals.test.mjs   (and so on for each file, in the same loop)
```
After:
```
npm test
npm run test:stages
node --test tests/forest-v2.test.mjs
node --test tests/v2-demo-bots.test.mjs
node --test tests/ground-layers-atlas.test.mjs
node --test tests/ground-layers-forest-layers.test.mjs
node --test tests/ground-layers-m2.test.mjs
node --test tests/ground-layers-forest-field.test.mjs
node --test tests/decor.test.mjs
node --test tests/decor-forest.test.mjs
node --test tests/decor-m2.test.mjs
node --test tests/stages/stage-length-m2a.test.mjs
```
Environment: Node v26.13.0 locally (CI uses Node 22), 12 logical CPUs.

## Timings

| Run | What was timed | Result |
|---|---|---|
| Before, serial | Sum of every test file run alone (the old `node --test tests/` set) | 897.4 s (about 15 min serial). Largest: forest-v2 367 s, ground-layers 169 s, stage-length 152 s, v2-demo-bots 90 s, decor 39 s, chunks 20 s |
| Before, wall | Old `npm test` wall clock | Not measured by me (the task states about 8.5 min) |
| After, `npm test` | Shell wall clock, 40.8 s (Node's own duration 37.2 s) | 922 tests: 920 pass, 0 fail, 1 skipped (pre-existing), 1 todo (pre-existing) |
| After, `npm run test:stages` | Node's own duration, 222.5 s (3 min 42 s); shell wall clock not captured for this run | 11 tests: 11 pass, 0 fail |

Per-test durations in the stage run (files run in parallel, so these include contention): forest walk bot 221.5 s, forest sprint bot 144.6 s, stage-length forest 139.5 s, v2 m2a walk bot 88.7 s, stage-length m2a 61.4 s, v2 m2a sprint bot 60.5 s.

Slowest fast files after the change (serial, pre-split numbers in brackets): chunks.test.mjs 21.0 s (19.7 s); ground-layers was 169 s and is now four files; decor was 39 s and is now decor-forest 15.6 s and decor-m2 8.3 s.

## Results

| Check | Result |
|---|---|
| `npm test`: 920 checks | pass (920), fail 0 |
| `npm test`: skipped, `t35-natural-path` "m2b-demo: bridge ribbons dip on purpose" | skipped, same as before the change (pre-existing `skip` in the test) |
| `npm test`: todo, `barrier` "KNOWN LIMITATION - one 60 m move jumps over the wall" | todo, same as before (pre-existing `todo` in the test) |
| `npm run test:stages`: length check m2a-test (goal, no falls; 120 s per segment) | pass (2) |
| `npm run test:stages`: length check forest (goal, no falls; 120 s per segment) | pass (2) |
| `npm run test:stages`: forest-v2 walk bot (goal, no falls) | pass (1) |
| `npm run test:stages`: forest-v2 sprint bot (goal, no falls) | pass (1) |
| `npm run test:stages`: v2 demo m2a-test walk bot (goal, no falls; checkpoints lit in order) | pass (2) |
| `npm run test:stages`: v2 demo m2a-test sprint bot (goal, no falls; checkpoints; 120 s segments) | pass (3) |
| Count check: fast + stages = 931 passing, same as the 931 passing in the per-file run before the change | match |

The bot results are consistent with the old ones: forest walk 221 s and sprint 145 s (before: 229 s and 137 s, serial); forest sprint sim 860.2 s, outcome goal, 0 falls. I did not diff the full bot logs against the pre-change run, because those log files were overwritten by a later run of the same name.

## What moved and what changed

Moved out of the fast suite into `tests/stages/` (run by `npm run test:stages`):
- `tests/stage-length.test.mjs` into `tests/stages/stage-length.mjs` (the checks) plus `stage-length-m2a.test.mjs` and `stage-length-forest.test.mjs` (one run each).
- The walk and sprint bot checks of `tests/forest-v2.test.mjs` into `tests/stages/forest-v2-bots.mjs` plus `forest-v2-walk.test.mjs` and `forest-v2-sprint.test.mjs`. The static checks (version, gems, enemies, animals) stay in `tests/forest-v2.test.mjs`.
- The m2a-test checks of `tests/v2-demo-bots.test.mjs` (goal and checkpoints, walk and sprint, and the 120 s rule) into `tests/stages/v2-demo-m2a.mjs` plus `v2-demo-m2a-walk.test.mjs` and `v2-demo-m2a-sprint.test.mjs`. The runner is `tests/v2-demo-run.mjs`. The sections-demo and m2b-demo bot checks stay in the fast file.

Split for speed, same tests and assertions:
- `tests/ground-layers.test.mjs` into `tests/support/ground-checks.mjs` plus `ground-layers-forest-field.test.mjs`, `ground-layers-forest-layers.test.mjs`, `ground-layers-m2.test.mjs` and `ground-layers-atlas.test.mjs`. Before, the forest checks alone took about 120 s.
- `tests/decor.test.mjs` into `tests/support/decor-checks.mjs` plus `decor-forest.test.mjs` and `decor-m2.test.mjs`. `decor.test.mjs` keeps the two pure tests.

Shared work (no assertion changed):
- The assembled stage is built once per file or run file (`stageOf` caches in the support modules, `v2-demo-run.mjs` caches per file).
- Ground checks: ribbons are built once per piece and rail sample sets are cached per stage. The bake test reuses the chunks it already baked for the duplicate-triangle check.
- Decor: the nearest rail point of each tree is worked out once per stage.

Config:
- `package.json`: `"test": "node --test \"tests/*.test.mjs\""` (top level only) and `"test:stages": "node --test \"tests/stages/*.test.mjs\""`.
- `.github/workflows/build.yml`: the single "Tests" step is now two steps, `npm test` then `npm run test:stages`. Both run after `npm ci` and before the build, so the stage runs happen before the APK build.

Judgement calls for the Commander to confirm:
1. `tests/forest-bot.test.mjs` also runs a bot, over `public/stages/forest-greybox.json`, but it takes 2.4 s, so I left it in the fast suite. `safe-ground-fall.test.mjs` uses the same greybox stage for a 2 s rig and stays fast too. Move them if you want the rule applied literally.
2. `tests/chunks.test.mjs` (21 s) walks the rail of m2a-test to test chunk streaming. It is not a physics bot, so I left it in the fast suite. It is now the slowest fast file.
3. Bots are not stopped earlier than before. Each bot already stops at the first fall, after 8 s with no rail progress, or at its timeout. Walk and sprint now run in separate processes so they overlap.
4. `STAGE_FILES` still works. Both `stage-length` run files read it, so if it is set, both run that same list.

Not changed, for the Commander: `scripts/stage-gen/forest/bot.mjs` (lines 1-2) and several old reports under `team/reports/` still name the old test paths. The reports are history, so I left them. The `scripts/` comment is outside my scope.

## Not run

- GitHub Actions. Nothing was pushed, so the new CI steps have not run on GitHub. Node 22 is not installed here, so the `tests/*.test.mjs` glob was checked only on Node 26.
- Old `npm test` wall clock (only the serial per-file sum was measured before the change).
- Shell wall clock for `npm run test:stages` (only Node's own duration, 222.5 s, was captured in the final run). The earlier background run did not record it either.
- A 4-core Ubuntu timing. CI runners have fewer cores than this machine, so the fast suite will take longer there. I estimate roughly 1 to 2 minutes, but this is not measured.
- `npm run build`. No app code changed.

## For the user's browser checklist

None. This task is logic and test-runner only.

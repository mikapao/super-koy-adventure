# T27-test report

**Verdict:** FAIL

One new test fails. It is a real edge-case bug in `src/logic/progress.js` (`bestGems` with prototype-property stage ids). Everything else in T27's logic (gems and progress) passes.

## Commands run
```
npm test                                   (before the new tests were added, run 1 of 3)
npm test                                   (run 2 of 3, before)
npm test                                   (run 3 of 3, before)
node --test tests/gems.test.mjs tests/progress-gems.test.mjs
node --test tests/gems.test.mjs tests/progress-gems.test.mjs   (second run, to view the failure)
npm test                                   (after the new tests, run 1 of 3)
npm test                                   (run 2 of 3, after)
npm test                                   (run 3 of 3, after)
npm run build
```

## Results

Before the new tests: `npm test` ran 3 times, all green. Each run: 564 tests, 563 pass, 0 fail, 1 todo (the existing barrier "KNOWN LIMITATION" todo). Exit 0.

After the new tests: `npm test` ran 3 times with identical results each time: 625 tests, 623 pass, 1 fail, 1 todo. Exit 1. The only failure is the `__proto__` test below (61 new tests, 60 pass).

`npm run build`: exit 0, built in 5.56 s, `dist/` written.

New test files: `tests/gems.test.mjs` (35 tests) and `tests/progress-gems.test.mjs` (26 tests). The existing `tests/progress.test.mjs` is unchanged and still green.

| Check | Result |
|---|---|
| GEM constants lift 0.8, radius 0.7, height 1.8 | pass |
| createGemState: one entry per def, none collected, found 0 | pass |
| createGemState: non-array defs give 0 gems, no throw | pass |
| zero-gem state: collect, near and counts work on an empty list | pass |
| collectGems: gem on the column with feet y 0 collects | pass |
| collectGems: 0.99 m away collects | pass |
| collectGems: exactly 1.0 m away collects (x, -x and z) | pass |
| collectGems: 1.05 m away does not collect, state unchanged | pass |
| collectGems: dx 1.0 with dz 0.5 (1.12 m) does not collect | pass |
| collectGems: diagonal 0.7/0.7 collects, 0.8/0.8 does not | pass |
| collectGems vertical: feet y -0.9 and 1.1 collect | pass |
| collectGems vertical: feet y -1.1 and 1.3 do not collect | pass |
| collectGems: gem on raised floor (y 3) needs feet near y 3 | pass |
| collectGems: missing y counts as floor 0 | pass |
| collectGems: collected once, second touch returns nothing, count stays 1 | pass |
| collectGems: collected gem stays gone after walking away and back | pass |
| collectGems: two gems in reach are both returned, in index order | pass |
| collectGems: only the gem in reach is taken | pass |
| collectGems: far from all gems, nothing collected | pass |
| gemsNear: empty state gives empty list | pass |
| gemsNear: in range included, beyond excluded | pass |
| gemsNear: inclusive at 80 m, excludes 80.01 m | pass |
| gemsNear: uses x/z only, not height | pass |
| gemsNear: excludes collected gems | pass |
| gemsNear: range 0 keeps only the exact point | pass |
| gemMotion: t 0, index 0 gives bob 0 and spin 0 | pass |
| gemMotion: bob within +/-0.12 and finite, 6 gems over 60 s | pass |
| gemMotion: peak bob over one period is above 0.11 m | pass |
| gemMotion: spin grows with time | pass |
| gemMotion: neighbouring gems differ in bob and spin | pass |
| gemMotion: pure (same inputs, same output) | pass |
| gemMotion: returns only bob and spin | pass |
| gemMessage: normal counts read "You found N of M gems!" | pass |
| gemMessage(0, 0) returns "You found 0 of 0 gems!" | pass |
| progress: fresh save has no gems, bestGems 0 everywhere | pass |
| recordGems stores and returns a first count | pass |
| recordGems keeps the best (lower does not replace, higher does) | pass |
| recordGems: equal or lower count does not write to storage | pass |
| recordGems: each stage keeps its own best | pass |
| recordGems: count 0 on a fresh stage stays 0, no write | pass |
| recordGems saves under STORAGE_KEY as { unlocked, gems } | pass |
| recordGems does not change unlocked | pass |
| recordGems on locked candy records the count (current behaviour, pinned) | pass |
| recordGems ignores unknown or empty ids (bogus, "", undefined, null, "FOREST") | pass |
| recordGems ignores Object.prototype names (`__proto__`, `constructor`, `toString`) | **FAIL** |
| recordGems ignores bad counts (-1, 1.5, NaN, Infinity, "2", null, undefined) | pass |
| recordGems: bad count on fresh stage returns 0, p.gems empty | pass |
| old save with only unlocked loads, gems empty | pass |
| saved gems restored per stage | pass |
| restore ignores bad gem data (strings, negatives, fractions, unknown ids, null, array) | pass |
| restore keeps valid count, drops bad ones beside it | pass |
| corrupt save with gems never throws | pass |
| saved shape stays { unlocked } until a gem count exists | pass |
| rejected gem counts add no gems key to the save | pass |
| once a count exists, completeStage saves gems with unlocked | pass |
| round trip: gems and unlocks restored by the next session | pass |
| reload keeps the best; lower count does not overwrite storage | pass |
| throwing storage: recordGems does not throw, count kept in memory | pass |
| missing storage: recordGems works in memory | pass |
| progress object without gems map: recordGems creates one | pass |

## Failures

### 1. `recordGems` / `bestGems` with `__proto__`, `constructor`, `toString` (test in `tests/progress-gems.test.mjs`, around line 124)
- **What I did:** called `recordGems(p, id, 3)` with each of those ids on a fresh save.
- **Expected:** `0`, the same as any unknown id (the function's own contract: unknown ids return the best count, which is 0).
- **Happened:** `recordGems(p, "__proto__", 3)` returned `Object.prototype` (printed as `[Object: null prototype] {}`), not `0`. `"constructor"` and `"toString"` have the same problem: `p.gems[id]` reads an inherited property.
- **Where:** `src/logic/progress.js`, `bestGems` at line 57 (`return (p.gems && p.gems[id]) || 0;`). `recordGems` line 62 returns `bestGems(...)` on the unknown-id path, so the bad value leaks out.
- **Severity:** low. No app code passes these names; stage ids come from the fixed `STAGE_ORDER`. It is still wrong for the documented contract. Suggested fix for the Coder: check `STAGE_ORDER.includes(id)` inside `bestGems` or use an own-property check (`Object.hasOwn`), then return 0 for unknown ids. I did not change the app code.
- The test was left as written. It is failing on purpose and was not loosened.

## Intermittent failure (reported by the Coder)

I could not reproduce it. The Coder saw one `npm test` failure out of three. In this session, 6 full `npm test` runs (3 before, 3 after the new tests) showed no intermittent failure. The only failure was the deterministic `__proto__` test above.

What I checked:
- No test uses `Math.random`, `Date.now`, `performance.now`, `setTimeout` or `process.hrtime`. There are no timing-dependent assertions.
- No test writes to disk (no `writeFile`, `mkdtemp`, `mkdirSync`, `rmSync`). The only file access is reads of `src/`, `public/stages/` and `src/config.json`.
- The likely candidates are the two tests that read `src/main.js` as text and assert on its contents: `tests/chunks.test.mjs` (line 298, asserts on `startStage` and `faceAlongRail`) and `tests/jump-fixed-step.test.mjs` (line 14, asserts on the loop wiring). If the Coder was editing `src/main.js` while `npm test` was reading it, one of these string assertions could fail once and pass on the next run. This is a hypothesis; I did not confirm it.
- Unless the Coder can share the failing test name and output, I cannot say which test it was.

Not "fixed": no assertion was loosened.

## Not run
- **Stage clear screen (`src/ui/stageClear.js`) text and hiding:** DOM code, needs a browser or a DOM stub. I read the source: line 19 sets `You found N of M gems!` only when `gemsTotal > 0` and hides the line otherwise. Not exercised by a test.
- **Gem actor (`src/actors/gems.js`):** needs Babylon (NullEngine). Not tested here; the logic it calls is tested.
- **`src/main.js` wiring** (`recordGems` on goal, `sfx.gem()` on pickup, `gems.update` each frame): not tested. Only the static call sites were read: `src/main.js` lines 444 and 447.
- **Pickup sparkle, chime, and the 80 m draw range:** need a browser and audio.
- **Intermittent `npm test` failure:** not reproduced, see above.

## Observations (no failure, for the Commander)
- `gemMessage` is not used by the app. `src/ui/stageClear.js` line 19 builds the same string itself. Either use `gemMessage` there or delete it.
- `collectGems` adds a hard-coded 0.3 m to `radius` (`src/logic/gems.js` line 26: `radius + 0.3`). The effective pickup reach is 1.0 m only with the default radius. Callers do not pass a radius, so this is fine now, but a future caller would change the reach.
- `recordGems` records counts for locked stages too (candy before it is unlocked). The test pins this as current behaviour. Decide whether that is wanted.
- `gemMessage(0, 0)` returns "You found 0 of 0 gems!". The clear screen hides it, so it is never shown to the player.

## For the user's browser checklist
- Walk into a gem on a stage: it sparkles, plays the gem chime, and disappears.
- Walk away and back to the same gem in the same run: it stays gone.
- Finish a stage with gems: the clear screen says "You found N of M gems!". Finish a stage with no gems: no gem line is shown.
- Reload the page after finishing a stage: the stage unlock is kept. The saved best gem count is not shown on any screen, so only the unlocks are visible to a player.
- No gem counter is visible during play.

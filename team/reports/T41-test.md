# T41 test report

**Verdict:** PASS

## Commands run
```
node --test tests/hud-gems.test.mjs
npm test
```

## Results

New file `tests/hud-gems.test.mjs` (6 checks). `src/ui/hud.js` loads with a minimal fake DOM (document.getElementById, document.createElement, window.addEventListener). Every fake DOM write is logged.

| Check | Result |
|---|---|
| setGems(0, 28) shows "0 / 28", counter visible (display flex), no pop on first value | pass |
| setGems(1, 28) updates to "1 / 28" and adds the pop class | pass |
| same numbers again (1, 28) twice: zero DOM writes, pop class still on, no re-pop | pass |
| setGems(0, 0) hides the counter (display none) | pass |
| new run after a pickup: setGems(0, 28) shows "0 / 28" and adds no pop | pass |
| fresh HUD on a new run: setGems(0, 28) shows "0 / 28", no pop | pass |

Full suite: 928 checks, 926 pass, 0 fail, 1 skipped (pre-existing), 1 todo (pre-existing: `barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)`, tests/barrier.test.mjs:84). The Coder's count was 920 pass; 920 + 6 new = 926, which matches.

Note on the npm output: the todo test prints an AssertionError and a "✖ failing tests:" header in the log. That is how Node reports a `todo` test. The summary shows `fail 0`, so it is not counted as a failure.

## Failures
None.

## Not run
- **Real DOM and real `#ui` element:** hud.js was loaded with a fake DOM, not a browser. Position, CSS and the pop animation are not checked.
- **Mutation check of the "no DOM touch" test:** I did not remove the early return in hud.js to confirm the test would fail. Application code must not be edited, so this was not done.
- **Screenshot in `team/reports/T41-shots/`:** not re-checked. It is the Coder's artifact.
- **`src/main.js` wiring** (setGems called each frame and in startStage): not covered by a test. It needs the game loop or a browser.

## For the user's browser checklist
- The "N / M" counter sits under the hearts at top-left, is readable on a phone in landscape, and does not overlap the pause button or the safe area.
- Picking up a gem makes the counter pop once, softly, with no flashing.
- Starting a new run (after the stage clear, or from the title) shows "0 / M" with no pop.
- Stages with no gems hide the counter.
- The stage-clear screen still shows its own message.

# T66 test report

**Verdict:** FAIL (one check, E3, fails only on a location detail: `damagePlayer` is on `window.skaGame`, not on `window.skaGame.debug` as the Commander's wording said. The behaviour it guards, Can't get hurt keeping hearts (E2), passes. Everything else passes.)

Tester: Logic Tester (Haiku 5.5). Date 2026-12-06. Branch `milestone/m2b-forest`. No app code was edited.

## Commands run

```
npm test
npm run test:stages
npm run build
npm run dev -- --port 5180 --strictPort        (background; stopped at the end)
node team/reports/T66-shots/shots.mjs team/reports/T66-test-shots
node team/reports/T66-test/check.mjs team/reports/T66-test
```

## Results

### Automated suites and build

| Check | Result |
|---|---|
| `npm test`: 1189 tests, 1187 pass, 0 fail, 1 skipped, 1 todo | PASS |
| The todo is the known barrier trace `barrier.test.mjs:84` ("KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)"). It is shown under "failing tests" by the runner, but it is a todo, not a failure. | known, not a failure |
| `npm run test:stages`: 11 tests, 11 pass, 0 fail (this is the run after the last `respawn` change; the Coder's notes said it was run before) | PASS |
| `npm run build`: built in 6.37 s, exit 0 | PASS |

### shots.mjs (the Coder's flow script)

This script prints raw JSON and has no PASS/FAIL lines of its own. I read its JSON and judged each value. It ran to completion with `errors: none`.

| Value | Result |
|---|---|
| `noDevTitleBtn` true (no Dev button without `?dev`) | PASS |
| `devBtn` true with `?dev`; panel buttons 56 px minimum at 1280x720 and at 915x412 | PASS |
| CP3 jump: `cp3Saved` = `{"forest", index 2}`; `storyShownOnJump` none | PASS |
| `continueLine` = "Magical Forest - checkpoint 3"; first title button is Continue | PASS |
| Continue: `storyAfterContinue` none; `contPos` equals `cp3Pos` (242.69, 2486.13) | PASS |
| Start: `storyOnStart` block; `savedAfterStart` = `{"unlocked":["forest"]}` (checkpoint cleared) | PASS |
| `?stage=forest&cp=3`: `urlCpPos` equals `cp3Pos` | PASS |
| End zone: `endPos` is 12.0 m flat from `goal` | PASS |
| Reset save: storage keys `[]`, URL `?dev` | PASS |
| `Can't get hurt` toggle in this script | NOT VALID, see Failures F1 |

### Independent checks (check.mjs, own headless Chrome run)

| Check | Result | Evidence |
|---|---|---|
| A1 No Dev button on title without `?dev` | PASS | button list has no "Dev" |
| A2 No Dev button in pause menu without `?dev` | PASS | pause list: Resume, Sound, Graphics, Back to title, Next, Back to title |
| A3 No `.dev-panel` element without `?dev` | PASS | |
| B1 CP3 jump saves `{stage:'forest', index:2}` | PASS | storage `{"unlocked":["forest"],"checkpoint":{"stage":"forest","index":2}}` |
| B2 After reload the title shows "Magical Forest - checkpoint 3" | PASS | `.continue-line` text exact match |
| B3 Continue is the first title button, above Start | PASS | Continue, Start, Stages, ... |
| B4 No Dev button after reload without `?dev` | PASS | |
| B5 Continue shows no intro story | PASS | story screen never displayed during Continue |
| B6 Continue reaches `playing` | PASS | |
| B7 Continue lands at the checkpoint | PASS | pos (242.69, 0, 2486.13) same as the CP3 jump, 0.00 m |
| C1 Start shows the intro story | PASS | story visible |
| C2 Start clears the saved checkpoint | PASS | storage after Start `{"unlocked":["forest"]}` |
| D1 `?stage=forest&cp=end` starts playing | PASS | |
| D2 `?stage=forest&cp=end` lands 8-16 m from goal | PASS | 12.00 m flat (pos -840.79, 4806.94; goal -849.27, 4815.43) |
| E0 Panel toggle "Can't get hurt" turns on and is saved | PASS | label "Can't get hurt: On"; stored `invincible: true` |
| E1 Control: Can't get hurt off, a hit takes a heart | PASS | hearts 3 -> 2, `damagePlayer` returned `hurt` |
| E2 Can't get hurt on: 3 hits take no hearts | PASS | hearts 3 -> 3, returns `ignored` x3 |
| E3 `damagePlayer` is on `window.skaGame.debug` | FAIL | `typeof window.skaGame.debug.damagePlayer` is `undefined`; `typeof window.skaGame.damagePlayer` is `function` |

Page exceptions in check.mjs: none. Totals: 17 pass, 1 fail.

## Failures

**E3 (location wording, no functional fault).**
- What I did: read `window.skaGame.debug.damagePlayer` under `?stats`.
- Expected (from the Commander's T66 wording): `damagePlayer` on `window.skaGame.debug`.
- Happened: it is on `window.skaGame` (set in `src/main.js` around line 524, `window.skaGame = { damagePlayer };`). `window.skaGame.debug` (line 527 onward) has `pos`, `state`, `rail`, `goal`, `teleport` only.
- The code behaves correctly through `window.skaGame.damagePlayer` (E1 and E2 use it). The T66 spec and the Coder's notes say `window.skaGame`, so the code matches the Coder's notes. The Commander's wording is the odd one out. Decide which is wanted; if the wording stands, the code needs a one-line change in `src/main.js` (not done by me).

**F1 (my script issue, now fixed; not an app bug).**
- `team/reports/T66-shots/shots.mjs` calls `btn("Can't get hurt: Off", ".dev-panel")`. The apostrophe ends the JS string inside the evaluated expression, so it is a SyntaxError and the click never runs. Result: the stored dev key shows `invincible: false` after the script's toggles (`devKey` in its output), although the Can't get hurt toggle was never clicked.
- Verified: a `new Function` parse of the same expression fails with "missing ) after argument list".
- My check.mjs escapes the text with `JSON.stringify`, and E0 shows the toggle works when clicked (label "Can't get hurt: On", stored `invincible: true`).
- Not fixed in the shots script: it is the Coder's file and the Tester may only write under `team/reports/T66-test/`. The Coder or Commander should fix that quoting if the script is kept.

**Note on the shots.mjs panel check.** Its toggle row was (Skip story: On, Can't get hurt: not clicked, Show fps: On). Its `unlock` and `reset` results were correct.

## Not run

- **drive.mjs high shader-compile check** (0 compiles after the first play frame). Not in this task's list. Not run.
- **Snow and Candy Continue / Go-to.** No stage files yet (the panel shows "Not built yet"). Not testable.
- **Falls under Can't get hurt** (respawn at safe ground with no heart lost). Not in my checks; the code path is `src/main.js` line 686. Not run.
- **Gamepad focus order.** Needs a gamepad. Not run; the Coder's notes say it shares the `createMenu` path.
- **Real phone and touch.** Not available in this environment.
- **Pause -> Dev -> End zone** in my own run. Covered only by the shots.mjs run (`endPos` 12.0 m from goal, `stateAfterEnd` playing).
- **Checkpoint touched by walking.** Save was tested through the CP3 jump in the dev panel, which the Coder's notes say goes through the same touch path. A real walk-over was not run (forest is about 180 m).

## For the user's browser checklist

1. Title at 1280x720 and 915x412 with a checkpoint saved: the gold Continue is big, Start is normal size, the line "Magical Forest - checkpoint 3" sits between them. Screenshots: `team/reports/T66-test-shots/11-title-continue-1280x720.png`, `12-title-continue-915x412.png`, and `team/reports/T66-test/B-title-continue.png`.
2. Dev button: top-right of the title and in the pause menu, each at least 56 px and easy to press with a thumb in landscape. Panel: `team/reports/T66-test-shots/02-dev-panel-1280x720.png`, `03-dev-panel-915x412.png`.
3. Continue feels right: fade, loading, Mikoy at the checkpoint, lit, full hearts, no story (`13-after-continue-1280x720.png`).
4. End zone looks like "about 12 m before the goal, before the outro" (`09-end-zone-1280x720.png`, `10-end-zone-915x412.png`).
5. The Reset save confirm text and buttons are readable (`15-reset-confirm.png`).
6. Keyboard focus order: arrow keys go Continue -> Start (confirmed by shots.mjs as `firstFocus` Continue, `secondFocus` Start). Confirm it feels right by hand.

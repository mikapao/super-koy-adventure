# Handoff - M1 Foundation + M2a Systems

Status: **Waiting for GATE 2** (owner play test), 2026-12-03.
Branches (local, not pushed): `milestone/m1-foundation` (M1, T05-T18) and `milestone/m2a-systems`
(M2a, T19-T25, built on top of M1). Impact check: `team/analysis/impact-m1-m2a.md`.

## What changed
**M1 Foundation:** real game project at the repo root; title screen, 3 hearts, checkpoints, pause,
"Stage clear!", saved progress; magic shot and blob enemies; grey-box forest (~1 min);
Mikoy built from the owner's turnaround (T11-T18, 5,715 triangles); cloud APK build workflow
(`.github/workflows/build.yml`, untried until the first push).
**M2a Systems:** retro palettes (forest = Polybius + Fizzy Drink, menus = Neon Hearts); homing shot that
always hits an enemy within 16 m / 45 deg, with a lock ring; falls return to the last safe ground
(-1 heart), only 0 hearts goes to the checkpoint; camera closer (5 m) with a back light; invisible
barrier walls; 12 reusable stage sections + assembler; chunk streaming for long stages; the 2-minute
length check (`tests/stage-length.test.mjs`); test stage `m2a-test` (5.6 km, 5 checkpoints,
130-145 s per segment at full sprint).

## Not in this handoff (planned later)
The real >= 10-minute forest, animals, drawn gems, sound (M2b); snow and candy stages (M3);
music, settings, iPhone web app (M4).

## How to run it
- **On the PC:** `npm install` once, then `npm run dev`; open http://localhost:5180 (or the port shown).
- **On the S23+ over Wi-Fi:** same `npm run dev`, then open the "Network" address on the phone
  (same Wi-Fi). Touch works; a gamepad and fullscreen need https (APK).
- **APK:** after a push, GitHub builds it; download from the repo's Releases page (pre-release).
- Useful links: `?stage=forest` (grey box), `?stage=m2a-test` (long test stage), `?stage=sections-demo`,
  `?stats` (fps and draw-call overlay), `?pose=run` (freeze Mikoy's pose).

## Play-test checklist (owner)
1. Title screen: Play and the 3 stages show in pink/purple; Snow and Candy are locked.
2. Mikoy looks like the reference and is easy to see from the game camera.
3. Touch controls: move, sprint, jump, shoot all respond; multi-touch (move + jump) works.
4. Jumping feels forgiving (late and early jump presses still work).
5. Face a blob: a ring appears over it; the shot always hits; 2 hits make it disappear in sparkles.
6. Touching a blob costs 1 heart and Mikoy blinks; no further damage while blinking.
7. Fall off the path: 1 heart lost, back on safe ground just before the edge, facing along the path.
8. Lose all hearts: back at the last checkpoint with 3 hearts; no game over.
9. `?stage=m2a-test&stats`: smooth movement (fps >= 30 on the S23+); no stutter while sprinting.
10. A checkpoint-to-checkpoint stretch on m2a-test feels at least 2 minutes long.
11. Reach a portal: "Stage clear!" shows; after a reload, progress is remembered.
12. Colours are bold but calm; nothing flashes.

## Owner decision
**2026-12-03, owner:** "Not good enough for APK release. Let's continue development first." Gate 2 deferred: no push, no APK. Development continues to M2b; the play test happens later.

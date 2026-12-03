# CLAUDE.md — Super Koy Adventure

Handover notes for Claude Code. Read this first.

## What this is
A Crash Bandicoot-style 3D platformer for a 7-year-old: hero **Mikoy** (original chibi magical girl),
3 stages (magical forest, magic snow mountain, candyland), walk/sprint/jump/magic shot, gentle
difficulty. Android phone/tablet (APK) and iPhone (Home-Screen web app). Private repo:
github.com/mikapao/super-koy-adventure. Full brief: `team/00_brief.md`.

The owner is on **Windows**, edits in VS Code, and is comfortable with simple terminal commands
but appreciates plain-language explanations. Do not anchor decisions on the owner's other project
(World of Mikha); judge this game on its own needs.

## Team
Agent team rules are in `.claude/rules/team-charter.md`; roles in `.claude/agents/`
(analyst, coder, tester). The main session is the Commander. Memory lives in `team/`.
All paths in this project are under `E:\Dev\project-hq\super-koy-adventure`.

## Status
Stack: **Babylon.js + Vite + Capacitor** (APK) + Home-Screen web app (decided 2026-12-02).
Game v1 plan approved (`team/01_plan.md`): milestones M1 Foundation → M2 Forest → M3 Snow + Candy → M4 Polish.
Current: **M2b Magical Forest** on branch `milestone/m2b-forest` (nothing pushed), design `team/02_design.md`. Done: T26 (sounds, mist), T27 (gems), T28 (moving platforms, rolling logs, gem side paths), T29 (3 enemy looks). Next: T30 animals, T31 decor, T32 the real >= 10-min forest. Open owner question: keep the moving-platform guard? M1 + M2a Gate 2 play test deferred by the owner 2026-12-03.
`proto/` is the earlier movement prototype, kept as reference only (don't edit).

## Commands (repo root, from T05 on)
```
npm install          # once
npm run dev          # Vite dev server (--host); phone on same Wi-Fi uses the Network URL
npm run build        # production build into dist/
npm test             # node --test tests/ (Node built-in runner, *.mjs, no deps)
```
URL options: `?stats` fps overlay, `?stage=<id>` load a stage, `?pose=<state>` freeze Mikoy's pose.

## Rules
- No top-level `await`. Babylon imports are deep (`@babylonjs/core/...`) to keep the bundle small.
- Pure game logic lives in `src/core/loop.js` and `src/logic/*` (no Babylon/DOM) so it can be tested in Node.
- Original character designs only; never recreate licensed characters.
- Calm for a 7-year-old: no score or timer pressure on screen, no game over, gentle feedback.
- `dist/`, `node_modules/`, `android/` and other build output are generated — never commit them.
- `signing/debug.p12` (PKCS12, alias superkoydebug, password android) is committed on purpose (stable APK signature so updates install over).

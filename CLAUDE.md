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
Milestone "concept", branch `milestone/team-setup`. Gate 1 passed: **stack bake-off** between
Babylon.js and Godot 4 (`team/01_plan.md`, `team/02_design.md`, tasks T01-T04).

## Commands (bake-off)
```
cd proto/babylon
npm install          # once
npm run dev          # Vite dev server (--host)
npm run build        # production build into proto/babylon/dist
cd ../..
node --test tests/   # logic tests (Node built-in runner, no deps)
```
Godot: Godot 4.x, Compatibility renderer, single-threaded web export (see T03).

## Rules
- No top-level `await` in the Babylon prototype.
- Original character designs only; never recreate licensed characters.
- `dist/`, `node_modules/`, Godot `.godot/` and export output are generated — never commit them.

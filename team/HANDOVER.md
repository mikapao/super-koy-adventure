# HANDOVER - Super Koy Adventure (read this first in a new session)

Written 2026-12-07 by the Commander session on the owner's Windows PC (E:\Dev\project-hq\super-koy-adventure), for a new
Claude Code session on the owner's **Ubuntu server**. Everything the team knows is in this repository; nothing else is
needed. Read in this order: this file -> `CLAUDE.md` -> `.claude/rules/team-charter.md` -> `team/punchlist.md` ->
the latest task files (`team/tasks/T62.md` ... `T67.md`).

## 1. Project objective
- A gentle Crash Bandicoot-style 3D platformer for the owner's **7-year-old**: hero **Mikoy** (official name **Mikha**,
  alias Super Koy; original chibi magical girl, reference `team/art/mikoy-turnaround.jpg`).
- Version 1 = 3 linear stages: **Magical Forest** (built), **Magic Snow Mountain**, **Candyland** (not built).
  Walk / sprint / jump / homing magic shot, hearts then checkpoint, **no game over, no score or timer pressure**.
- Purpose: eye-hand reflexes with good controls. Touch first (floating stick + buttons), gamepad and keyboard too.
- Platforms: Android APK (GitHub Releases, built in CI) and the web build on GitHub Pages (iPhone = Home Screen app).
- Full brief: `team/00_brief.md`; approved plan and every owner decision since: `team/01_plan.md`; design: `team/02_design.md`.

## 2. Where things stand (2026-12-07)
- Branch **`milestone/m2b-forest`** = `main` on GitHub (owner asked to push to main; repo is now **public**).
- **Live game:** https://mikapao.github.io/super-koy-adventure/ (testers: add `?dev`). Every push to `main` runs
  `.github/workflows/pages.yml` (build + deploy, ~1 min) and `build.yml` (tests + Android APK release, ~10 min).
- Milestones: M1 Foundation done, M2a systems done, **M2b Magical Forest** in progress (play-tested in 3 rounds, owner
  happy with the stage), M3 Snow + Candy and M4 Polish not started.
- Last tasks (all committed and pushed):
  | Task | What | Status |
  |---|---|---|
  | T57-T58 | Key-art title, gold buttons, black fades + loading, title music, gold gems | done |
  | T59-T60 | Story scenes (plain-text scripts, cast, per-part music), narrator lines | done; owner writes the dialog |
  | T61 | 178 forest enemies (>= 24 per segment), 4 shots each, gold star shot | done |
  | T62-T65 | Boss asset: skull-helmet bear (sculpted SDF -> decimated, 3,100 tris, 3.56 m), not in a stage yet | done (leftovers on punchlist) |
  | T66 | Continue from last checkpoint + `?dev` test panel | done |
  | T67 | "Tap to play" boot screen (title music + full screen from a real tap), web manifest + icons | done; owner phone check pending |
- Tests at handover: `npm test` 1192 pass / 0 fail (1 skipped, 1 todo = known barrier tunnelling limit,
  `tests/barrier.test.mjs:84`, prints a trace but is not a failure); `npm run test:stages` 11/11; `npm run build` OK.

## 3. Pending work (in priority order)
1. **Owner phone check of T66/T67 on Pages** (not yet reported back): tap-to-play -> full screen + title music on
   Android Chrome; full screen comes back after a swipe-out; Android "Add to Home screen" opens full screen; iPhone needs
   Share -> Add to Home Screen; Continue after a checkpoint; `?dev` panel on a phone. Fix what the owner reports.
2. **Boss scene at the forest end zone** (owner's stated next direction, not designed yet): the bear appears after a
   story scene when Mikoy reaches the end zone (`?stage=forest&cp=end` jumps there). Needs a plan from the owner
   (what happens: cutscene only or a gentle boss fight? how a 7-year-old beats it?) before any design. Ask first.
3. **Punchlist** (`team/punchlist.md`): bear rigging/skirt clipping when animated, bear likeness leftovers.
4. Story: the owner is writing dialog in `public/story/*.txt`; story music files go to `public/audio/story/<name>.mp3`
   (none yet). Commit the owner's text only when they say it is ready.
5. Then M3 (Snow Mountain, Candyland stages) and M4 polish per `team/01_plan.md`.

## 4. The team (how this project is worked)
- Rules: `.claude/rules/team-charter.md`. Roles: `.claude/agents/analyst.md`, `coder.md`, `tester.md`.
- The main session is the **Commander**: plans, writes `team/tasks/Txx.md`, delegates, reviews, commits. It does not
  write app code itself except trivial review fixes. One subagent at a time.
- Flow per task: write `team/tasks/Txx.md` (owner request, design, files allowed, acceptance) -> Coder builds and
  appends "## Coder notes" -> Tester checks and writes `team/reports/Txx-test.md` -> Commander reviews (reads the
  files/screenshots itself), appends "## Commander review", commits `Txx: ...` with the attribution line.
- Git: commit locally per task on the milestone branch. **Push/merge only when the owner asks in that session**
  (the owner asked for pushes to `main` for Pages on 2026-12-06/07; ask again for new pushes). Never commit
  `dist/`, `node_modules/`, `android/`. `signing/debug.p12` is committed on purpose (its password is in CLAUDE.md; it is a
  debug key only, never for a store release).
- **Usage rule (owner override):** check the 5-hour usage before each delegation and log it in `team/usage_log.md`;
  the owner said "ignore until 95%": at 95% stop, write where work stands into the task file, and wait for the reset.
  If the new environment has no usage tool, ask the owner or use `/usage`.

## 5. Notes for agent effectiveness (lessons learned)
- **Brief subagents by file, not by pasting.** "Read team/tasks/T66.md and do it exactly; reply with a short summary."
  Put the whole spec in the task file. Resume the same Coder (SendMessage) for follow-up rounds on the same asset/task so
  it keeps context.
- **Model choice:** Sonnet for normal tasks, Haiku for re-running or rewriting tests, **Opus for art/likeness or a
  second attempt after a failure**. The boss bear failed three Sonnet rounds with a ring/tube approach; Opus with a
  sculpt (SDF -> marching cubes -> quadric decimation, `scripts/boss/`) got close in one task.
- **Review art against the reference, never against the previous pass.** Require a `compare.png` (reference on top,
  8 renders below) every pass; the Commander opens both images before accepting. Earlier reviews that compared pass N
  with pass N-1 let the bear drift away from the owner's sheet.
- **Verify, don't trust:** re-run `npm test` yourself before each commit; open screenshots yourself. Check the Tester's
  "FAIL" items: one T66 FAIL was the Commander's own brief wording.
- **Render rules (T48/T49), enforced by tests:** never `.clone()` a material (`tests/t48-no-clone.test.mjs`); every new
  material gets the light plugin `seeThrough` at creation and is warmed before play; **0 shader compiles after the first
  play frame**: `node team/reports/T49-shots/tools/drive.mjs high <label> <outDir>` (and `low`), dev server on :5180.
- Code rules: no top-level `await`; deep `@babylonjs/core/...` imports; pure logic in `src/core/loop.js` and
  `src/logic/*` (Node-testable); bear and dev panel are dynamic imports (keep the player bundle small).
- Browsers: sound needs a user gesture; full screen needs an activation event (pointerup/click/keydown, **not** a touch
  pointerdown). iPhone Safari has no page full screen.
- The owner: Windows-to-Ubuntu now, comfortable with simple commands, wants **plain-language explanations**, decisions
  asked in small batches (multiple choice), honest reports (say when something does not match). Owner-written content
  (story dialog, key art) is theirs: do not rewrite it.

## 6. Tools and commands
- `npm install` once; `npm run dev` (Vite, `--host`); the team uses `npm run dev -- --port 5180 --strictPort`
  (`.claude/launch.json` "game"). `npm test` (~1 min), `npm run test:stages` (~4 min), `npm run build`.
- URL options: `?dev` test panel, `?stage=<id>&cp=<n|end>`, `?story=<id>&line=N`, `?model=bear&view=front|...`,
  `?stats`, `?gfx=high|low`, `?pose=<state>`. Under `?stats`: `window.skaGame.debug.teleport/goal/state`,
  `window.skaGame.damagePlayer()`.
- Headless render/check scripts (`team/reports/**/*.mjs`, incl. `drive.mjs`, the bear `T65-shots/render.mjs`) drive
  Chrome over CDP. Since 2026-12-07 they use `$CHROME` if set, else `google-chrome` on Linux (Windows path on Windows),
  and `$TEMP`/`$TMPDIR`/`/tmp` for profiles. On Ubuntu install Chrome or Chromium and, if needed,
  `export CHROME=/usr/bin/chromium` (or `chromium-browser`).
- Boss bear: `node scripts/boss/sculpt.mjs` (re-bake `src/actors/boss/bear-mesh.js`, ~30 s), then
  `node scripts/boss/export-glb.mjs` (`public/models/boss-bear.glb`); renders `node team/reports/T65-shots/render.mjs <dir>`.
- Forest stage generator: `scripts/stage-gen/forest/gen.mjs` -> `public/stages/forest.json`.
- **Windows-only helper:** `scripts/story-art.ps1` (makes 1920-wide web copies of key art with System.Drawing). On
  Ubuntu use ImageMagick instead, e.g. `convert in.jpeg -resize 1920x -quality 85 out-1920.jpg` (PowerShell on Linux
  will not run it: System.Drawing is Windows-only).
- Git on the PC needed `-c safe.directory=...`; on Ubuntu a normal clone does not.

## 7. Ubuntu server setup checklist
1. `git clone https://github.com/mikapao/super-koy-adventure.git` and `git checkout milestone/m2b-forest`
   (same commit as `main`).
2. Node.js 22 or newer (CI uses 22; the PC had 26), npm. `npm install`.
3. Chrome or Chromium for the headless checks (see section 6). Optional: ImageMagick for key-art resizing.
4. `gh auth login` (the owner's GitHub account) so pushes and `gh run` work; set `git config user.name/user.email`
   to the owner's values.
5. Check: `npm test`, `npm run build`, then `npm run dev -- --port 5180 --strictPort` and open the port (on a headless
   server, use an SSH tunnel `ssh -L 5180:localhost:5180 <server>` to view it from the PC/phone, or use Pages).
6. First message for the new Commander: "Read team/HANDOVER.md and resume as the Commander."

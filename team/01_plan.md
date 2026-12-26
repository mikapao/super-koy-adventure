# Plan — Game version 1

Status: **Draft, waiting for GATE 1** (2026-12-02)
Brief: `team/00_brief.md`. Stack (decided): Babylon.js + Vite, Capacitor for the Android APK,
Home-Screen web app on GitHub Pages for iPhone. Earlier concept/bake-off: `team/archive/concept/`.

## What version 1 is
Mikoy runs through 3 short stages (magical forest, magic snow mountain, candyland), 3-5 minutes
each, behind-the-character rail camera, walk/sprint/jump/magic shot, gentle enemies, roaming animals,
hearts + checkpoints, no game over. Touch first, gamepad optional.

## Decision 1 — How Mikoy is made (biggest art question)
| Option | How | Quality | Cost / risk |
|---|---|---|---|
| **A. Built in code from shapes** | Chibi body from spheres/capsules/cones (big head, hair, ears hairband, dress), animated in code (bob, leg/arm swing, jump squash) | Cute and consistent with a low-poly world; limited detail | Cheapest; agents can do it fully; easy to tweak colours |
| **B. Script-generated GLB with a skeleton** | A Python/Node script builds the mesh + bones + Idle/Run/Jump/Shoot clips and exports `.glb` | Better animation (real skinning) | Medium; harder to get pretty |
| **C. Blender model** | Made in Blender by you or a hired artist, exported as `.glb` | Best | Needs Blender skills or money |
| **D. AI 3D generator + auto-rig** | Concept image → AI tool (e.g. Meshy, Tripo) → auto-rig + animations | Good, fast | External accounts, licence terms per tool, less control |
**Recommendation: A now, with the code arranged so a GLB (B/C/D) can replace it later** without
touching gameplay. Same approach for enemies and animals.

## Decision 2 — How stages are built
**Recommendation:** each stage is a JSON file (path pieces, platforms, hazards, checkpoints, enemies,
animals, decorations) plus a small biome theme (colours, sky, props, fog). Built from reusable
low-poly pieces made in code. An agent can write and adjust stages as text; a hidden `?debug` free
camera helps check them. (Alternative: a visual level editor — much more work, not for v1.)

## Decision 3 — Gameplay rules (proposed, gentle)
- **Hearts:** 3. A hit costs 1 heart, with 1.5 s of blinking safety. Losing all 3 → back to the last
  checkpoint with hearts refilled. Falling off → back to the checkpoint, costs 1 heart.
- **Checkpoints:** about every 30-45 s of play. A glowing stone that lights up when passed.
- **Magic shot:** a sparkly star bolt, 1 shot per 0.3 s, gentle **aim assist** toward the nearest
  enemy in front (so a 7-year-old can hit things).
- **Enemies:** one kind per stage, slow, telegraphed (they wobble before moving), defeated by 1-2
  shots with a soft "poof" into sparkles. Forest: grumpy mushroom; snow: snowball puff; candy:
  sour gummy. No boss in v1.
- **Animals:** 2-3 kinds per stage, purely decorative, wander slowly, never block the path.
- **Collectibles (to confirm):** small glowing gems along the path, a count shown at the stage end
  only. Gives a reason to explore and to walk back.
- **Stage end:** a portal; a calm "Stage clear!" screen with gems found; next stage unlocks.
- **Progress saved** on the device (which stages are unlocked).

## Decision 4 — Sound (to confirm)
Simple synthesized sound effects (jump, shot, poof, gem, checkpoint) in Web Audio. Background music:
royalty-free tracks you choose, or none in v1.

## Delivery — milestones (one at a time, each ends with a Gate 2 play test)
| Milestone | Contents | You can test |
|---|---|---|
| **M1 Foundation** | Real game project at the repo root (based on the proto code), title screen, stage loader, hearts/checkpoints/respawn, magic shot + 1 placeholder enemy, Mikoy built in code, forest stage as a grey-box. **Cloud builds: APK on GitHub Releases + web app on Pages.** | Install the APK on the S23+, play a grey-box forest with a gamepad |
| **M2 Magical forest** | Forest art (trees, mushrooms, glowing flowers, fog), forest animals, mushroom enemy, gems, sounds, stage clear screen | The first real stage, start to finish |
| **M3 Snow + candy** | Two more stages with their themes, animals and enemies; stage select | All 3 stages |
| **M4 Polish** | Difficulty tuning after watching Mikoy play, music, settings (volume, controls size), iPhone check when available | Release candidate |

Repo layout from M1: `src/` (game), `public/stages/*.json`, `tests/`, `.github/workflows/`.
`proto/` stays as a reference.

## Risks
- Hand-written collision must stay solid as stages get bigger (tests + a debug view).
- iPhone performance unverified until an iPhone is available.
- Touch feel only proven on a real device — each milestone ends with you playing on the S23+.
- A code-built Mikoy may look simpler than you imagine; the GLB swap path keeps that open.

## Approval
**GATE 1 passed 2026-12-02** — owner: "Approve, start M1". Decisions:
- Mikoy, enemies, animals: **built in code now, GLB swap later** (Option A).
- Collectibles: **yes, glowing gems**, count shown only at the stage end.
- Sound: **effects now (synthesized), music later** (M4).
- Gameplay rules in Decision 3 accepted as proposed.
Work continues on branch `milestone/m1-foundation`.

---

## Revision 1 — owner requirements of 2026-12-02 (draft, waiting for approval)

### What changed
1. **Stage length:** at least **2 minutes** of play between checkpoints at the fastest; 5 checkpoints →
   at least **10 minutes per stage** (was 3-5 minutes).
2. **Colours:** retro arcade palettes like the owner's reference sheet (bold, saturated 4-6 colour schemes).
3. **Shooting:** if Mikoy faces an enemy, the shot always hits.
4. **Art:** the owner supplies a 360° turnaround of Mikoy and enemy drawings; the team makes the 3D assets.

### How the team will handle each
**1. Length.** At sprint speed that is roughly 300-500 m of path per checkpoint once jumps and enemies
slow you down, so about 1.5-2.5 km per stage — 7-10x today's grey-box. Needed for that:
- **Set-piece library:** stages are assembled from reusable sections (gap run, stepping stones, moving
  platform, winding path, enemy clearing, ramp climb, bridge, side area with gems), each written once.
- **Chunk streaming:** only the sections near Mikoy are built and drawn, so a long stage still runs
  smoothly on a phone.
- **Length check test:** the speed-run bot (sprint + jump, no detours) must take **≥ 120 s per checkpoint
  segment**; the test fails if a segment is too short.
- **Gentle falls (proposal):** with checkpoints 2 minutes apart, a fall respawning at the checkpoint would
  cost up to 2 minutes of replay. Proposal: **a fall puts Mikoy back on the last safe ground she stood on**
  (costs 1 heart); only losing all hearts sends her back to the checkpoint.

**2. Palette.** One palette per stage, applied by a theme system (ground, walls, props, sky, enemies,
UI accents). Proposed picks from the sheet:
| Stage | Palette | Why |
|---|---|---|
| Magical forest | "Polybius" (black, mint, pale mint, aqua) + magenta accents from "Fizzy Drink" | Glowing mystical greens |
| Magic snow mountain | "Claw Machine" (ice white, cyan, blue, lilac, deep grey) | Icy and bright |
| Candyland | "Sugar Rush" (pinks, blue, teal, lemon) | Sweet and bold |
| Menus / hearts | "Neon Hearts" (purple → hot pink) | Friendly UI |
Calm rule kept: bold colours, but no flashing or strobing.

**3. Shooting.** Aim assist becomes **guaranteed-hit homing**: if an enemy is within 16 m and within
±45° of where Mikoy faces, the bolt locks on and steers until it hits. Nothing in front → bolt flies
straight. A small marker over the locked enemy shows who will be hit.

**4. Art from your drawings.** When the turnaround and enemy drawings arrive, options:
| Option | Result | Cost |
|---|---|---|
| **A. Rebuild in code from your drawings** (recommended first) | Faithful in shapes and colours, stylised, animated in code like today | Free; the team can do it all |
| B. AI image-to-3D tool (e.g. Tripo, Meshy) + auto-rig | Closer likeness, real 3D mesh (GLB) | You create an account on the tool and run it; we import the GLB |
| C. Artist / Blender | Best | Money or Blender skills |
The game already lets a GLB replace the code-built model later, so A can be upgraded to B or C.
Every design is checked to stay original (no resemblance to licensed characters).

### Milestones (revised)
| Milestone | Contents |
|---|---|
| **M1 Foundation** (built, awaiting first cloud build + your play test) | unchanged |
| **M2a Systems** | palette/theme system, homing shot + lock marker, safe-ground fall respawn, chunk streaming, set-piece library, length-check test, camera closer + back light |
| **M2b Magical forest** | full ≥10-minute forest from set pieces in the Polybius palette, Mikoy and enemies rebuilt from your drawings, forest animals, gems, sound effects, stage-clear with gems |
| M3 Snow + candy | two more ≥10-minute stages |
| M4 Polish | tuning after watching Mikoy play, music, settings, iPhone check |

### Approval
**Approved by the owner 2026-12-03 ("Approved").** Work continues with M2a Systems on branch `milestone/m2a-systems` (cut from `milestone/m1-foundation`). Decided:
- **Falls:** back to the last safe ground, costs 1 heart; all hearts lost → checkpoint.
- **Palettes:** as proposed (Polybius + Fizzy Drink accents / Claw Machine / Sugar Rush / Neon Hearts).
- **3D assets:** owner will attach a turnaround image reference first; the method is decided after the team sees it.

---

## M2b decisions (owner, 2026-12-03)
- **Gate 2 for M1 + M2a deferred** ("not good enough for APK release, continue development first"): no push yet.
- **Enemies:** team designs them (original). **At least 3 enemy variants per stage.** Forest: **all walkers, 3 looks**
  (same gentle patrol behaviour, three different designs and sizes).
- **Animals (decorative, never in the way):** bunnies, fawn/deer, owls, butterflies & fireflies.
- **Challenges to fill the >= 2 min segments:** gem side paths, rolling hazards (slow, clearly warned), moving platforms.
  (Bouncy mushrooms: not chosen.)
- **Gems:** counted and shown only on the stage-clear screen (as planned).
- **Sound:** soft magical chimes (bells, sparkles, soft pops), synthesized; music still in M4.
- **Decor:** giant trees, glowing mushrooms, crystal flowers (never blocking the path).
- **Mist:** soft mint mist from ~40 m to hide pop-in.

## M2b decisions, part 2 (owner, 2026-12-04)
- Path edges: **natural edging** (mossy logs, roots, rocks, low hedges) with invisible barriers where a fall would be unfair; no cyan walls.
- Path surface: **earth & grass textures** (procedural, our own).
- **Bends curve naturally** (arcs), no 90-degree corners.
- **More enemies** along the path, all 3 kinds.
- **Natural terrain elevation and slopes**, not square/blocky steps.
- Earlier the same day: Mikoy **free to jump off moving platforms**; **hide the floating sky** (done in T31b);
  **mix 3D near / 2D far** for decor (done in T31b).
These need a smooth-path model (curved, sloped walkable strips) instead of axis-aligned boxes: tasks T33-T36, then T32.

## Gate 2 feedback (owner, 2026-12-04)
Sent back with changes: painted 2D texture on the ground/islands outside the path; textured, rounded moving
platforms; fix the unreliable Shoot button; >= 10 enemies per checkpoint segment; **on-screen gem counter
(collected / available)** - this replaces the earlier "gem count only at the stage end" decision.
Next: a proposal for natural lighting and shadows on the map and Mikoy (owner approval before building).
- Lighting: owner approved the phased, phone-friendly plan (team/analysis/lighting-proposal.md), tasks T42-T45 after T37-T41.

## Owner feedback, round 3 (2026-12-05) - "good", plus:
1. Remove the Sprint button; default movement uses the sprinting motion but at the original walking speed (4 m/s). No sprint at all.
2. Rivers with a 2D water texture in the gaps under ledges/cliffs, so gaps are easy to see.
3. Checkpoints become a crystal totem pole (reference `team/art/refs/checkpoint-totem-ref.webp`, recreated as our own design): crystal pale blue, glowing blue once active.
4. Universal 2D wood texture (reference `team/art/refs/wood-ref.png`, recreated): rolling logs, branches/trunks, stumps, edging logs, raft, bridge.
5. Universal 2D foliage texture (reference `team/art/refs/foliage-ref.png`, recreated): tree canopies, bushes/hedges.
6. A fixed path/filename for forest BGM and 7. for a looping forest ambience (birds, crickets), which the owner supplies.
Tasks T50-T55 (after T49).
- Round 3b (2026-12-05): gaps must be obvious -> T56 (crossing stream, broken bridge, gem arc, bright lip, angled gaps, same jump difficulty).

## Story scenes before each stage (owner request 2026-12-05) - APPROVED by the owner 2026-12-05
Still pictures with scripted dialog, shown between pressing Start and the stage loading. Goal: the owner edits the
text in a plain file and refreshes; no code change and almost no testing per edit.
- **Owner decisions:** plays every time a stage is started from the title (Start or the Stages panel), no Skip button;
  tapping the dialog box shows the rest of the line at once, the next tap goes on. The owner writes all dialog.
  Official names with alias: Mikha (Super Koy), Andi (Papa), Dea (Mama), Akamin (Penyihir Jahat). Story music track
  per story part, mapped in the script with `[music <name>]` (owner 2026-12-05: e.g. forest_scene01-05 = track A, continuous; end-of-stage scenes = track B). Format must cover every stage intro, end-of-stage scenes and the ending; the owner adds images + text later.
- **Files:** script `public/story/<id>.txt` (forest-intro, forest-outro, snow-intro, snow-outro, candy-intro, candy-outro, ending); cast `public/story/cast.txt`
  (short key -> name shown, alias, tag colour); pictures `public/keyarts/<stage>_sceneNN.jpeg` (originals kept, web
  copies made by a script); music `public/audio/story/<name>.mp3` chosen by `[music <name>]` in the script; it plays continuously across scene changes until the next `[music]`, `[music off]` or the script ends (fade out); a missing file = silence, no error.
- **Script format:** `[scene forest_scene01]` picture; `mikha: text` one dialog box (one tap); `# note` ignored;
  optional `[music name]`, `[wait 2]`, `[shake]`. A file that is missing or empty means no scenes for that stage.
- **Look:** full-screen picture with a slow gentle pan, cross-fade between pictures; gold/purple dialog box at the
  bottom; gold name tag ("Mikha" with a small "Super Koy" alias), colour per character; text appears word by word
  with a soft blip.
- **Fast editing:** `?story=forest-intro` plays a script directly, `&line=N` starts at a line; one automatic test checks
  every script (picture exists, speaker is in the cast, line fits the box).
- **Flow:** Start -> fade to black -> `<stage>-intro` scenes -> fade to black -> loading screen (stage + BGM) -> stage. At the goal: stage music fades -> `<stage>-outro` scenes (if any) -> the stage-clear screen. Restarting from
  a checkpoint or after stage clear never replays the scenes.
- Task: T59 (Sonnet).

## Web release via GitHub Pages (owner decision 2026-12-06)
Owner has no GitHub Pro -> free option. Commander choice: keep the code repo private and publish only the built game
(`dist/`) to a separate **public** repo `mikapao/super-koy-play` (Pages from its `gh-pages` branch) ->
https://mikapao.github.io/super-koy-play/ . Published by a local script (`npm run publish:web`: build, then push dist
to that repo with the owner's existing gh login), so no access token secret is needed. Only on the owner's request.
- **2026-12-06 update:** owner changed their mind: do not push or publish to GitHub yet. Nothing created; plan kept for later.
- **2026-12-06 final:** owner made `mikapao/super-koy-adventure` itself public and turned Pages on, and asked to push to
  main. So no separate repo: `.github/workflows/pages.yml` builds `dist/` on every push to main and deploys it with
  GitHub Actions (Pages source switched from "branch main /" to "GitHub Actions", because the raw source cannot run
  without the Vite build). Play: https://mikapao.github.io/super-koy-adventure/

## Forest boss: skull-helmet bear (owner decision 2026-12-07)
- **Phone check of T66/T67:** owner reports all worked (tap to play, full screen, title music, Continue).
- **Flow:** reaching the forest end zone -> short story scene -> gentle boss fight -> closing story scene.
- **Fight (owner's words, summarised):** the bear stands behind a **sharp wooden fence** and **throws rocks** at Mikoy.
  Each rock's landing spot is shown first as a **pulsing red zone**; the player moves out of it. In this phase the bear
  cannot be hit. Mikoy breaks the fence with magic shots (**about 20-30 shots**). When the fence breaks, the bear is
  **vulnerable for 20 shots**. Then back to the throwing phase (fence back up); the cycle happens **3 times in total**.
- **Owner answers 2026-12-07:** a rock hit costs **1 heart** (like any hit). Losing all hearts in the fight **restarts
  the fight from round 1** at the arena entrance (no story replay). After round 3 the **skull helmet falls off and the
  bear becomes a friend** (closing story scene). Progress is shown with a **small bar** over the fence (then over the
  bear) **plus cracks and hit flashes**.
- Commander defaults (owner may change): rocks come a little faster each round; the fence grows back between rounds;
  the bear is a dynamic import (keeps the player bundle small).
- **Owner 2026-12-08:** no animated helmet-falls-off ending: once the bear's HP hits zero the screen fades to black and
  fades in to a **key art picture** (owner supplies it). **Before the fight the bear and the fence are hidden**; they
  appear after the boss story scene (key art), when the fight starts. Commander choice: the key art plays as the start of
  `forest-outro` (the end-of-stage scenes), so defeat -> fade -> outro scenes -> stage clear; the portal walk is dropped.
- **Owner 2026-12-08 (gate):** the goal portal becomes an ancient stone gate monument (`team/art/gate-sheet.jpg`), no
  purple ring; an interaction button appears in front of it and opens the Next / Back to title menu. Forest: after the
  bear's end scenes the game returns to play and Mikoy walks to the gate; the gate stands at the far end of the clearing,
  visible all the time. Task T76.

## Snow winter village (owner request 2026-12-09) - PARKED, plan not written yet (weekly usage 98%)
Owner: "a closed-boundary snow winter village (circular area) with one bridge entry, 4-5 houses and a central town hall.
Later some NPCs with predefined dialog and 1-2 key NPCs with scenario-based dialog that move the story on and unlock the
Snow Mountain stage." To do after the usage reset: write the plan (options, recommendation) for Gate 1. Known technical
point to cover: the camera and movement follow the stage rail today (`cameraTarget(stage.rail, ...)` in main.js), so a
free-roam round village needs a non-rail camera mode; also NPC talk interaction (reuse the T76 interact button), how the
village fits the stage order (forest -> village -> snow), and saving story progress.

### Village stack (Commander proposal 2026-12-09, for review by another agent before the full plan)
No new libraries; the village reuses the game's existing stack and patterns.
- **Engine / build:** Babylon.js (deep `@babylonjs/core/...` imports, no top-level await) + Vite (web build -> GitHub
  Pages) + Capacitor (Android APK). Same as `CLAUDE.md` "Status".
- **Models:** procedural low-poly geometry in code, vertex colours, as done for the stone gate (`src/world/pieces.js`
  `gateGeometry`, T76), the boss fence/vines (`src/actors/boss/arena.js`, `vines.js`) and the sculpted bear
  (`scripts/boss/`). No model files to buy/download. Owner reference sheets (like `team/art/gate-sheet.jpg`) are matched
  with a `compare.png` (reference on top, 8 renders below) reviewed against the reference.
  Pieces: 4-5 houses, central town hall, bridge, circular boundary (fence/wall/snow bank), snowy ground, decor (pines,
  lamps, snow piles). Render rules T48/T49: never `.clone()` a material, light plugin `seeThrough` at creation, warm
  every material before play (0 shader compiles in play, checked with `team/reports/T49-shots/tools/drive.mjs`).
- **Layout data:** a stage file `public/stages/village.json` (positions of houses, hall, bridge, boundary radius, NPC
  spots, spawn). Open question: the assembler (`src/world/assemble.js`) builds rail-based ribbons; a round free area
  probably needs a new "area" stage type (flat disc ground + boundary collision) rather than sections.
- **Movement / camera (main new work):** today the camera follows the stage rail (`cameraTarget(stage.rail, ...)` in
  `src/main.js`, `src/logic/rail.js`). The village needs a **free-roam camera mode** (follows Mikoy at any heading, soft
  turn, no rail) chosen by the stage type; pure camera maths in `src/logic/` with Node tests. Controls stay the same
  (stick/keys/pad).
- **Collision:** existing `src/world/collision.js` boxes/oboxes/discs for houses, hall, bridge rails and the ring
  boundary (a ring of oboxes or a disc-inside test); one entry gap at the bridge.
- **NPCs:** simple low-poly villagers (code-built like Mikoy's style), idle animation; talk via the T76 **interact
  button** (touch button / E / pad Y) when near. NPC actor code in `src/actors/npcs/`, pure "who is near / which line"
  logic in `src/logic/npc.js`.
- **Dialog:** plain-text scripts in `public/story/` using the existing story format and cast (`src/logic/story.js`
  parser, `src/ui/story.js` dialog box): fixed lines for normal NPCs, and for the 1-2 key NPCs a small **scenario**
  layer (story step -> which script plays) so talking to them advances the story. Owner writes all dialog text.
- **Progress:** story step and "Snow Mountain unlocked" saved in the existing progress save (`src/logic/progress.js`,
  localStorage, validated on load like the T80 checkpoint gems). Stage order becomes forest -> village (hub) -> snow ->
  candy (`STAGE_ORDER`; the village is not a stage to "clear", it unlocks Snow Mountain from a key NPC).
- **Tests / checks:** Node tests for the pure parts (camera, NPC proximity, scenario steps, save), headless Chrome
  checks (`CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska`) for screenshots and shader compiles.
- **Review questions for the reviewing agent:** (1) new "area" stage type vs. faking a ring path with the assembler;
  (2) free camera inside the existing camera code vs. a separate camera module; (3) scenario dialog as extra commands in
  the story format (e.g. `[if step 2]`, `[set step 3]`) vs. a separate small JSON per key NPC; (4) performance budget on
  phones for 5-6 buildings + decor in one view.

## Snow Mountain boss: Ice Wolf Guardian trial (owner decisions 2026-12-12)
- **Model:** T124 (`src/actors/boss/wolf.js`, 1,128 tris, 6 m, rigged), owner kept pass 3.
- **Idea:** a trial of patience and creativity, not a shoot-fest; the wolf is a benevolent guardian testing Mikha.
- **Owner answers 2026-12-12:**
  - Phases: **2 x "matador on the ice"** and **2 x "moonlight mirrors"**.
    - Matador: big ice pillars on a frozen lake; a glowing lane shows the wolf's charge; Mikha stands in front of a
      pillar, steps aside at the last moment, the wolf slides into the pillar and is dizzy; she shoots its forehead
      frost crystal. Moving too early makes it re-aim; broken pillars are gone.
    - Mirrors: the wolf wears ice armour (shots bounce off); crystal mirrors around the arena turn a step per shot; she
      guides the moonbeam from mirror to mirror onto the wolf to melt the armour; frost breath sometimes frosts a mirror
      (a shot clears it).
  - Getting hit: **-1 heart, like the bear** (losing all hearts: restart rule to confirm).
  - Ending: **fade to black -> owner key art of Mikha and the friendly wolf -> stage clear at the gate**, like the forest.
  - Arena: **frozen lake on the summit** under the moon (open round ice field).
- **Owner answers 2026-12-12 (second batch):**
  - Order: **matador, matador, mirrors, mirrors**.
  - **3 crashes per matador phase** (6 in all): about 6 pillars on the lake (broken ones are gone; Commander default:
    they grow back between the two matador phases).
  - Mirror phases: **light, telegraphed attacks**: a slow frost breath with a red warning zone (-1 heart) now and then,
    and it frosts one mirror (a shot clears it). The second mirror phase has one more mirror in the light path.
  - All hearts lost: **restart from phase 1** at the arena entrance (no story replay), like the bear.
- **Commander defaults (owner may change):** a small progress bar over the wolf like the bear's; a boss story before the
  fight (`snow-boss.txt`) and the friend key art in `snow-outro.txt` (owner pictures; placeholders until then); boss
  music `public/audio/story/snow-boss.mp3` if the owner gives one, else the forest boss music.
- **Build order (proposed):** T125 fight rules (pure logic `src/logic/wolfBoss.js` + Node tests: phases, charge aim/lane,
  pillar hits, dizzy window, crystal shots, mirror rotation + beam path, frost breath, restart) -> T126 summit arena on
  the frozen lake (snow.json end section, pillars, mirrors, moonbeam, fence/hidden until the fight) + wolf poses (crouch,
  charge, slide, dizzy, breath, friendly sit) -> T127 wiring in main.js (story, music, bar, hearts, restart, outro,
  gate) -> owner phone check.

### Change 2026-12-12 (owner, after the T128 phone test): moonlight rounds = light the lamps
> The moonlight reflecting stage was too hard, every breath attack resetted the stone. Lets think of a way to keep the
> phase mechanism more simple and easily understood.

Cause: the breath froze the first mirror on the beam, so the whole beam went dark at the moonstone (looked like a reset).
Owner decisions: **light the lamps** (no mirror angles): shoot 3 moon-crystal lamps round the lake (4 in round 4); when all
are lit the moonbeam shines on the wolf and melts the armour. **Breath = dodge only** (never touches lamps). **All hearts
lost -> round 1, as now.** Task T130.

## Dessert Town castle boss: Magic Puppupping's Magic Show (owner decisions 2026-12-26)
- Owner: "A+B+D, and act 1, act 3. replace act 2 with the send it back tricks".
- Bridge: sky zone end -> castle stage `candy-castle`; A arrival scene (she ties the balloon with ribbon magic), B the 5 candy
  keys open the castle door, D the poison cauldron in the arena (clean on defeat -> `dessert.riverClean`). No trick-castle walk.
- Fight: Act 1 "Which one is real?" (copies, the real one has a tell), Act 2 "Send it back" (shoot her moon ball back; sour
  balls cannot be sent back), Act 3 "The puppet show" (shoot the strings of 3 candy puppets, then she is tangled).
- Full design, defaults, proposed tasks T159-T163 and open questions: `team/plans/castle-boss.md`.
- Owner answers 2026-12-26: all hearts lost -> restart from Act 1; arena = indoor theatre hall; Act 1 tell = shadow only;
  ending = walk to the balloon, fly home to the clean hub.

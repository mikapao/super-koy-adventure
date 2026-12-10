# CLAUDE.md — Super Koy Adventure

Handover notes for Claude Code. Read this first, then **`team/HANDOVER.md`** (full handover briefing of 2026-12-07:
objective, status, pending work, team lessons, Ubuntu setup).

## What this is
A Crash Bandicoot-style 3D platformer for a 7-year-old: hero **Mikoy** (original chibi magical girl),
3 stages (magical forest, magic snow mountain, candyland), walk/sprint/jump/magic shot, gentle
difficulty. Android phone/tablet (APK) and iPhone (Home-Screen web app). Public repo (since 2026-12-06):
github.com/mikapao/super-koy-adventure. Live web build: https://mikapao.github.io/super-koy-adventure/ Full brief: `team/00_brief.md`.

The owner worked on **Windows** until 2026-12-07 and now runs sessions on an **Ubuntu server**, edits in VS Code, and is comfortable with simple terminal commands
but appreciates plain-language explanations. Do not anchor decisions on the owner's other project
(World of Mikha); judge this game on its own needs.

## Team
Agent team rules are in `.claude/rules/team-charter.md`; roles in `.claude/agents/`
(analyst, coder, tester). The main session is the Commander. Memory lives in `team/`.
All paths in this project are relative to the repository root.

## Status
Stack: **Babylon.js + Vite + Capacitor** (APK) + Home-Screen web app (decided 2026-12-02).
Game v1 plan approved (`team/01_plan.md`): milestones M1 Foundation → M2 Forest → M3 Snow + Candy → M4 Polish.
Current: **M2b Magical Forest** on branch `milestone/m2b-forest` (= `main` on GitHub at the 2026-12-07 handover). Round 3 owner feedback done (T49-T56, incl. T54 foliage texture and T56 obvious angled gaps with streams, posts, pale lips and 3-gem arcs; forest now 70 gems). Stage development paused by the owner for the title screen: T57 key-art title (public/keyarts/title-screen-1920.jpg, gold Start/Stages buttons, black fades + loading screen that waits for stage + BGM) done. NEXT: see `team/HANDOVER.md` section 3 (owner phone check of T66/T67, then the boss scene). Gem arcs: owner kept 3 per gap (70 gems). T58 done: title music, smaller pause buttons, gold gems 0.7x. T59 done: story scenes (scripts public/story/<stage>-intro|outro.txt + cast.txt, music `[music name]` -> public/audio/story/<name>.mp3, preview `?story=<id>&line=N`, picture copies via scripts/story-art.ps1); owner writes the dialog. T60 narrator lines. T61: 178 forest enemies (>=24 per segment), 4 shots each, gold star shot.  T62: boss asset, low-poly skull-helmet bear (src/actors/boss/, public/models/boss-bear.glb, 3,100 tris sculpted rebuild T65, 3.56 m, dev viewer `?model=bear`), not in a stage yet. T66: Continue from the last checkpoint + `?dev` test panel. T67: tap-to-play boot screen. Ubuntu server since 2026-12-07 (gh logged in as mikapao). Forest boss fight designed by the owner (end of team/01_plan.md); T68 code map team/analysis/boss-map.md; T69 fight rules src/logic/boss.js + tests done; T70 arena + wiring done (src/actors/boss/arena.js, forest.json arena entry; browser-checked, team/reports/T70-shots/). Headless Chrome on the server: CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska. T71: bear + fence hidden until the fight starts; defeat -> fade -> forest-outro (owner's helmet key art) -> stage clear, no portal. T72: icon touch buttons (stick figure jump, star wand shoot). T73: bear throw motion, faces Mikoy, sits dizzy with stars (src/actors/boss/bearPose.js; viewer ?model=bear&bearpose=guard|windup|launch|sit). NEXT: T75: owner key art in forest-boss.txt (forest_boss01-03) and forest-outro.txt (forest_outro01-03), dialog still to be written by the owner. T76: stone gate monument replaces the goal portal in all stages (src/logic/gate.js, pieces.js gateGeometry, viewer ?model=gate); interact button (touch, E/Enter, pad Y) opens the clear menu; forest: after the end scenes back to play, walk to the gate. T77: trees behind the path end. T78: boss music public/audio/story/forest-boss.mp3 (src/audio/bossMusic.js, starts at forest_boss02, plays through the fight), sfx roar + rockCrush. T79: boss story plays the first time the fight starts in every stage load (also after Continue); Stages panel has Start + checkpoint 1..n buttons per unlocked stage, gems before that checkpoint count as collected. T80: a checkpoint save keeps the collected gem list; Continue restores exactly those gems. T81: Snow Village V1 greybox at ?stage=village (src/world/area.js assembleArea + clampToArea, src/logic/camera.js fixed 3/4 area camera, src/world/village/greybox.js; plan team/plans/village-build.md). T82: village camera lower + turnable (touch drag right half, mouse, Q/R, pad). T83: log cabins src/world/village/houseGeo.js (variants a-e, viewer ?model=house&variant=a&view=...), sheet team/art/house-sheet.jpg. T84: cabin polish (snow drips, round logs, muted log ends, sill beams, smaller chimney). T85: clock-tower town hall src/world/village/hallGeo.js + hall.js (3,398 tris, colliders from hallColliders, hall at z 7, viewer ?model=hall&view=...), sheet team/art/hall-sheet.jpg. T86-T88: village V4 (owner spec team/tasks/T86-V4-owner-spec.md, ref team/art/village-v4-ref.jpg); T86 sky/fog/mountains/terrain/bluffs/river (src/world/village/terrainGeo.js + environment.js), camera 8.5/6.2/look +3.0. T87 stake palisade + 69 snow pines (treeGeo.js, palisadeGeo.js). T88 paths, bridge/gate arches, well, hearth, 8 lamps, cozy props (propsGeo.js, props.js, village.json area.props). Village tri budget 65,000 (owner 2026-12-10). T89 snow clearing with pine ring before the bridge + arched plank bridge (bridgeGeo.js, deck = 14 ramps, crest 1.0 m). T90 V4.1 polish (mountains, haze, smooth river + boulders, palisade curb, clearing fences, paths, fire pit, handcart; groundGeo.js).. T91 dusk: village.json light block (0.35, cool), dusk sky/fog, warm glow pools (glow.js), no village shadows. T92 river to both edges (faceted, matVillageWater with specular), 128 lean pines, jagged dusk mountains, no bluffs. T93 painted wood texture matVillageWood (woodTex.js) on arches/fences/bridge, looping snowfall (snowfall.js). T94 12 solid snow mounds (area.props type "mound", disc colliders, >= 1 m off paths). T95 5 NPC models (npcGeo.js, npcs.js: one rigidly skinned mesh per NPC, 7 bones, npcPose idle/walk/nod; viewer ?model=npc&type=...&view=...&pose=; sheets team/art/npc-*.jpg). T96 villagers patrol npcRoutes (src/logic/npcPatrol.js, villagers.js), yield + solid, Talk opens story.talk() with public/story/village-<npc>.txt; pines trimmed to 68. T97 12 villagers (1+1+3+3+4) with colour variants, one skinned mesh per type, tri limit 74,000. T98 Snow Mountain = the village (Stages panel "Village" button, resolveStageId snow->village until progress.snowMapUnlocked + stages/snow.json). Owner dialog in forest-boss.txt / forest-outro.txt (cast: monster_bear). Web release LIVE (2026-12-06): repo is public, every push to main builds and deploys https://mikapao.github.io/super-koy-adventure/ (.github/workflows/pages.yml); main = milestone/m2b-forest at release. Rules from T48/T49: never clone materials; every new material gets the light plugin at creation and is warmed before play (0 shader compiles in play, check with team/reports/T49-shots/tools/drive.mjs).
`proto/` is the earlier movement prototype, kept as reference only (don't edit).

## Commands (repo root, from T05 on)
```
npm install          # once
npm run dev          # Vite dev server (--host); phone on same Wi-Fi uses the Network URL
                     # Ubuntu server: team uses :5180 (.claude/launch.json); ufw allows 5180 from 192.168.18.0/24 (2026-12-09)
                     # -> http://192.168.18.231:5180/?stage=village&dev on the home Wi-Fi
npm run build        # production build into dist/
npm test             # fast suite (~1 min): node --test "tests/*.test.mjs"
npm run test:stages  # long full-stage bot runs (~4 min): tests/stages/
```
Boot: "Tap to play" splash (T67: unlocks audio + full screen on touch; manifest for Home Screen install). URL options: `?dev` test panel (T66: go to any checkpoint or end zone, skip story, cannot get hurt, reset save; `&cp=<n|end>` with `?stage=`), `?stats` fps overlay, `?stage=<id>` load a stage, `?pose=<state>` freeze Mikoy's pose, `?gfx=high|low` graphics (not saved).

## Rules
- No top-level `await`. Babylon imports are deep (`@babylonjs/core/...`) to keep the bundle small.
- Pure game logic lives in `src/core/loop.js` and `src/logic/*` (no Babylon/DOM) so it can be tested in Node.
- Original character designs only; never recreate licensed characters.
- Calm for a 7-year-old: no score or timer pressure on screen, no game over, gentle feedback.
- `dist/`, `node_modules/`, `android/` and other build output are generated — never commit them.
- `signing/debug.p12` (PKCS12, alias superkoydebug, password android) is committed on purpose (stable APK signature so updates install over).

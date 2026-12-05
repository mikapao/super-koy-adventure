# Handoff - M1 + M2a + M2b (Magical Forest)

Status: **Waiting for GATE 2** (owner play test), 2026-12-04. Earlier M1 + M2a Gate 2 was deferred by the owner.
Branches (local, not pushed): `milestone/m1-foundation` -> `milestone/m2a-systems` -> `milestone/m2b-forest` (latest, contains all).
Impact checks: `team/analysis/impact-m1-m2a.md`, `team/analysis/impact-m2b.md`.

## What M2b added
- The real **magical forest** (`?stage=forest`): 5.75 km, 5 checkpoints, about 2.5 min per stretch at full sprint
  (about 4 min walking, ~24 min total), curves and S-bends, smooth slopes, small gaps, stepping stones, bridges,
  8 moving platforms (Mikoy may step off), 6 rolling-log lanes, 28 gems, 64 enemies (3 kinds), 54 animals.
- Look: earth & grass trail, mossy logs/stumps/rocks/hedges along the edges, forest floor and ravines (no floating
  sky), dense natural tree scatter with 2D faraway trees and misty treelines, mint mist, closer camera.
- Sounds: soft magical chimes; mute toggle in the pause menu. Gems counted only on the stage-clear screen.
- The old grey-box forest is kept as `?stage=forest-greybox`; demo stages: `m2b-demo`, `sections-demo`, `m2a-test`.

## How to run it
- PC: `npm run dev` -> http://localhost:5180/?stage=forest (add `&stats` for fps/draw calls).
- Phone on home Wi-Fi: http://192.168.18.130:5180/?stage=forest (touch works; gamepad/fullscreen need the APK).
- APK: only after a push (cloud build has never run yet).

## Play-test checklist (owner)
1. Title -> Play starts the new forest; Mikoy faces along the path.
2. Trail, edging, forest floor and trees look natural; no floating sky, no blue walls, no square corners.
3. Controls feel good on the S23+ (touch); jumps forgiving; `?stats` fps >= 30 while sprinting.
4. Load time at the start is acceptable on the phone (sprite atlas and textures are made at load).
5. Moving platforms: easy to time; stepping off mid-gap costs a heart and returns to safe ground.
6. Rolling logs warn clearly; jump or shoot them.
7. Enemies: the lock ring shows; the shot always hits when facing one; enough but not too many.
8. Gems on side paths are fun to find; "You found N of 28 gems!" at the end.
9. Animals and sounds feel calm; nothing flashes harshly (brief 0.2 s hit tint).
10. Length feels right for a 7-year-old (checkpoints about every 2.5-4 minutes, ~24 min walking in total).

## Known open items
- Phone fps and load time unmeasured (only headless numbers: 45-70 draw calls, 21-37k triangles).
- `npm test` now takes ~2+ minutes (forest bots); fine for CI, slower locally.
- Demo stages ship inside the app (harmless; can be hidden later).
- Snow and candy show "Coming soon!" (M3).

## Owner decision
**2026-12-04, owner: sent back with changes** (Gate 2 not passed yet):
1. Simple painted 2D texture on the island/ground surfaces outside the path.
2. Moving platforms: not textured yet and still a sharp rectangle.
3. Shoot button often doesn't work.
4. At least 10 enemies between each checkpoint.
5. A gem collection counter on screen (collected / available) - changes the earlier 'count only at stage end' decision.
Then: think of a way to add natural lighting and shadow effects to the map and the character (proposal first).
Tasks T37-T41 (fixes) and T42 (lighting proposal).

## Round 2 (2026-12-04): what changed after the send-back
T37 painted ground texture; T38 rounded mossy log raft platforms; T39 Shoot taps never lost; T40 >= 10 enemies per
segment; T41 gem counter "N / M"; T46 fast tests (~1 min) + `npm run test:stages`; lighting T42 sky light + warmer sun,
T43 contact shading + tree shade, T44 real-time soft shadows near Mikoy + Graphics High/Low in the pause menu,
T45 dappled leaf light + faint glade light shafts (High only); T47 see-through dither so Mikoy is never hidden.

## Round 2 play-test checklist (owner)
1. Shoot: every tap fires, also while steering and jumping.
2. Gem counter visible and readable; counts up with a soft pop.
3. Ground, banks and mounds look painted; rafts look rounded and mossy.
4. At least 10 enemies per stretch feels right (not too many for a 7-year-old).
5. Graphics High on the S23+: `?stats` fps >= 30? If not, try Low (pause menu) and tell me the numbers.
6. Shadows: Mikoy and nearby enemies cast soft shadows; tree shade and darker tree bases look natural.
7. Dappled light on the trail and the occasional faint light beam in glades: calm, not distracting.
8. On curves, logs/stumps/trunks between the camera and Mikoy fade so she stays visible.
9. Load: how long until the forest appears, and does it look washed out for the first seconds?

## Round 3 (2026-12-05): what changed
T49 phone lighting profile (freeze fix); T50 no sprint button (sprint motion at walk speed); T51 water in gaps; T52 crystal
totem checkpoints (pale -> glowing blue); T53 wood texture; T54 leaf texture on canopies/hedges/far trees; T55 forest BGM +
ambience (public/audio/forest/); T56 obvious gaps: angled 16-22 degrees, a stream crossing the forest at each gap, pale stone
lips, broken bridge posts, 3-gem arc over each jump (forest gems 28 -> 70). Jump distance along the path unchanged (1.2-1.6 m).

## Round 3 play-test checklist (owner)
1. Gaps are obvious from a distance (stream, pale edges, posts) and the jump feels the same as before.
2. The middle arc gem needs a jump; collecting arc gems feels fun, not fiddly. Is 3 per gap (70 total) right?
3. Leaves and wood look good up close; no shimmering at a distance.
4. Music and ambience loop without a gap; pause fades them out.
5. Crystal totems light up when reached.
6. Phone: no freeze, fps on High (`?stats`), load time.

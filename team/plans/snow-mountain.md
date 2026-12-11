# Snow Mountain stage - plan (approved by the owner 2026-12-10)
Owner request 2026-12-10: "plan the snow mountain stage map. I want a different challenge from the magic forest."
Owner picked ideas **1 slippery ice, 3 climbing, 2 sled ride, 5 wind gusts, 8 crystal light puzzles, 9 falling icicles**
(in that order). Not picked: melting ice blocks, thin cracking ice, bouncy drifts, bunny rescue.

## 1. Goal
A second full stage (brief: >= 10 minutes, 5 checkpoints, >= 2 minutes between checkpoints at the fastest) that feels
different from the forest run: the forest is "run forward, jump gaps, ride platforms, dodge rollers, shoot enemies"; Snow
Mountain is "slide, climb up, ride down, cross in the wind, solve light puzzles, watch the ceiling". Calm for a 7-year-old:
no timers, no game over, gentle feedback; the same hearts / checkpoint / gem rules as the forest.

## 2. The journey (one stage, 5 checkpoint sections)
Mikha steps out of the village cave (T107) onto the mountain: the snow-intro story plays (`public/story/snow-intro.txt`),
then the run starts on a ledge above the valley (the village visible far below as a backdrop picture/low-poly hint).

| # | Section | Main idea | Feel | What else |
|---|---|---|---|---|
| 1 | **Frozen Lake** | Slippery ice (1) | flat, wide, gliding | snowball-puff enemies, gems on ice curves, soft snow edges |
| 2 | **Cliff Climb** | Climbing up (3) | upward, switchbacks | ledges, ramps, short gaps, the view grows, wind first hint at the top |
| 3 | **Sled Run** | Sled ride (2) | fast, fun, downhill | a sled pad at the summit ridge; ride 60-90 s down a winding run, gems, snowmen to steer around |
| 4 | **Windy Bridges** | Wind gusts (5) + crystal bridges (8) | careful, timing | rope bridges over chasms with gusts and rock shelters; crystal puzzles build ice bridges over the widest gaps |
| 5 | **Crystal Ice Cave** | Falling icicles (9) + crystals (8) | glowing, quiet | icicles that warn then drop, crystal puzzle to light the cave and open the way out -> stage end (boss later) |

Checkpoint pads at the start of sections 2-5 and at the cave exit (5 in total, like the forest). Gems: about 70 (like the
forest), placed to reward the new skills (ice curves, climb side ledges, sled lines, sheltered spots, behind crystal bridges).

## 3. The six mechanics (how each works for the player)
1. **Slippery ice.** Blue, shiny ice floors. On ice Mikha keeps sliding when the stick is released (low friction, slower
   turning, about 60-70 % of normal acceleration); jumping still works. Snow areas between ice patches let her stop. Ice
   lanes have soft snow banks so she does not slide off; a few open ice patches over safe ground teach stopping.
2. **Climbing up.** The path climbs a cliff face in switchbacks (the route turns back on itself every 20-30 m), with steps,
   ramps and narrow ledges (wide enough, low edge stones). The stage gains about 40-60 m of height in section 2; the camera
   looks a little up so the next ledge is visible. No ladders in v1 (would need a climbing animation; possible later).
3. **Sled ride.** At a sled pad the interact button puts Mikha on a sled (a short sit pose). The sled runs downhill on its
   own along a wide winding lane at a calm-fast speed (~8 m/s); the stick/touch steers left-right only; jump = a small hop
   over bumps. Gems in lines and curves; snowmen and small rocks to steer around - bumping one only slows the sled and makes
   a soft "poof" (no heart lost). At the bottom she hops off automatically at the next checkpoint. No falling off.
4. **Wind gusts.** On high bridges and ridges the wind blows in a calm cycle: visible snow streaks and a whoosh build up
   for 1 s, a gust pushes Mikha sideways for ~2 s, then 3-4 s of calm. T116 (owner 2026-12-11): no rails and no walls; the
   wind blows over the bridge decks only, the landings are the calm safe spots. Being blown off =
   the normal fall rule (back to the last safe spot).
5. **Crystal light puzzles.** 3-4 ice crystals near a chasm or a sealed door. A signpost/light show plays the order (the
   crystals glow one after another, e.g. blue, pink, yellow); Mikha shoots them in the same order. Right: each one lights up
   with a chime; all right -> a shining ice bridge grows across the gap (or the cave door opens). Wrong: the crystals dim
   softly and the order shows again (no penalty). Order length grows from 3 to 4 across the stage.
6. **Falling icicles.** In the ice cave big icicles hang above the path. When Mikha comes near, an icicle shakes and a
   pulsing ring appears on the floor below it (like the bear's red rock zones, but icy blue) for ~1.2 s, then it drops and
   shatters. Hit = lose 1 heart (same as the bear's rocks). Rhythm sections with several icicles; some can be knocked down
   early with a magic shot.

## 4. How we build it (technical)
- **Stage file `public/stages/snow.json`** in the same section format as `forest.json` (v2 sections: straight, curve,
  bend, rampUp/Down, stepsUp/Down, bridge, gapRun, checkpointPad, ...) assembled by `src/world/assemble.js`, rail camera,
  chunk streaming, gems, enemies, animals, checkpoints, Continue, Stages panel checkpoint buttons - all reused.
  Once `snow.json` exists and `snowMapUnlocked` is set (T98/T107), the village cave leads into it.
- **New set pieces** (pure, Node-tested, in `src/world/setpieces/`): `icePatch` / `iceLane` (floors with
  `surface: "ice"`), `switchback` (a 180-degree climbing turn), `ledgeRun`, `sledRun` (the downhill lane + sled pad),
  `windBridge` (bridge + wind zone + shelters), `crystalGate` (crystals + a hidden bridge/door), `icicleRow`.
- **Physics:** `surface: "ice"` read by the movement code (`src/core/loop.js` / logic): lower friction and acceleration,
  slide on release; wind zones add a timed push vector (pure `src/logic/wind.js`); sled = a new movement mode (auto-forward
  along the rail, lateral steering, hop) in pure logic `src/logic/sled.js`; icicles reuse the boss zone/rock timing ideas
  (`src/logic/icicles.js`); crystals reuse the shot hit test (`src/logic/crystals.js`).
- **Theme:** the plan's "Claw Machine" snow palette (ice white, cyan, blue, lilac, deep grey) and the village's snow look
  (pines, rocks, snow drifts, mountains) adapted to a rail stage; snow theme sky/fog/lights; snowfall from the village.
- **Actors:** enemies = snowball puffs (01_plan: "snow: snowball puff"); animals = penguins, snow bunnies, a fox (roaming,
  like the forest animals); sled + Mikha's sit pose.
- **Budget:** the forest's rail-stage rules (chunk streaming, T48/T49 render rules, 0 shader compiles after the first play
  frame, phone fps checks with the T49 tools).
- **Story:** `snow-intro.txt` (at the cave exit) and `snow-outro.txt` exist as owner files; the owner writes them and sends
  key art later.

## 5. Build order (tasks, one at a time, each with shots + tests)
1. **T108 Greybox stage:** `snow.json` with the 5 sections in plain set pieces (no new mechanics yet), start at the cave exit,
   5 checkpoints, snow theme colours, gems placeholder, playable start to end; the village cave switches into it.
2. **T109 Slippery ice** (surface flag, physics, ice look, section 1 pieces).
3. **T110 Climbing** (switchback / ledge pieces, camera look-up, section 2).
4. **T111 Sled ride** (sled mode, sled model + pose, sledRun piece, section 3). Biggest task; may split model and mode.
5. **T112 Wind gusts** (wind zones, streak effect, shelters, section 4 bridges).
6. **T113 Crystal puzzles** (crystals, order show, ice bridge / door, sections 4-5).
7. **T114 Ice cave + icicles** (cave look, icicle hazard, section 5).
8. **T115 Solid ground** (added 2026-12-11 after the owner's phone check: the climb ledges looked like floating islands;
   owner picked option A, one solid mountain with a valley floor, plus horizon mountains and mist; see `team/tasks/T115.md`).
9. **T116 Owner fixes** (2026-12-11: rolling snowballs on the climb, wind bridges without rails/walls, slower crystal show 2 s / 4 s, two sign posts with dialog; see `team/tasks/T116.md`).
10. **T117 Sled run** (2026-12-11: sled only past a barrier, 4 pits with jump ramps, air gems; see `team/tasks/T117.md`).
11. **T118 Organic pit edges** (2026-12-11: broken rock lips + snow cornices at every gap; see `team/tasks/T118.md`).
12. **T119 Snow enemies, penguins, seals** (2026-12-11 owner: puff + frost enemies at double density (~36), decorative penguins, seals on the lake; music folder public/audio/snow/ prepared, the owner sends the BGMs later; see `team/tasks/T119.md`).
13. **T120 Snowball red warning lane + faster snowballs + sled sign** (owner 2026-12-11).
14. **T121 Terrain fixes** (owner 2026-12-11: overflowing sheets on the ice lane, floating cliff rocks, invisible slopes on the climb).
15. **T122 Gems, tuning and 10-minute check** (bot run times per section, fps on phone).
16. Later, own plan: the Snow Mountain boss and the snow-outro.

## 6. Owner answers (2026-12-10)
- Falling anywhere (incl. blown off a bridge): back to the last safe spot, **no heart lost**.
- Sled bumps (snowman / rock): **slow down + poof only**, no heart lost.
- Boss: planned **after the stage works** (like the bear).

## Approval
**Approved by the owner 2026-12-10** ("Approve, start T108").

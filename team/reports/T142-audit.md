# T142 structure audit (Dessert Town hub + spokes S1-S5)

Tool: `team/reports/T142-shots/tools/audit.mjs` (test: `tests/dessert-structure.test.mjs`). Checks: floating / gap (foot samples within 0.05 m of a surface or held by a touching piece), pathClip (drawing inside her walking volume 0.12-1.2 m over a floor, no collider there), zfight (coplanar same-facing overlap within 4 mm), sliver (closed upright plate < 0.03 m), wallGap (a wall end not closed up its height), sink (the drawn top over a standable collider top off by > 0.03 m).

## Left out by design (counted apart, listed per stage)

- **actor-drawn colliders**: the bounce drums (S2, the hub's Jelly Bounce Drum) and the seal medallions (S4) are drawn by their actors (actors/hazards.js, seals), not by the static look; their tops are covered by the hub / S2 / S4 actor tests.
- **hub slide (a ride)**: the Syrup Spiral Slide's thin candy-cane posts and the chute's lips at its run-out stand on Tier 1 without colliders by design (T134: the Tier 1 ring walk passes between the posts); colliders there would change the ride and the ring walk.

## T142b: the T142 exceptions fixed (2026-12-24)

After its fixes T142 counted 235 findings apart: 216 outside its files (stone gates 148, S3 summit ridge 34, checkpoint totems 17, S1 stones 14, hub macaron step 2, S3 frosting 1) and 19 left out by design (the hub slide 10, actor-drawn colliders 9). T142b fixed the 216 and removed them from the exception list (the test checks them again); `audit-t142b.json` is the run after.

- **Stone gate** (pieces.js gateGeometry, every stage's end gate and the 5 hub gates): the slabs and pillar stones are drawn inside their colliders (logic/gate.js GATE; corners only pulled in, tops within 0.03 m), the lower slab has a 0.42 m foundation (GATE_FOOT: it meets the ground where the path ends or slopes under the 5 x 3.4 m base, and stays inside a sky-bridge deck), the paving is inlaid (0.02 m proud), the loose tiles on the ground are gone and the leaf fans moved from the slabs to the arch's shoulders and keystone (over her head).
- **Checkpoint totems** (main.js placeCheckpointPillars): solid now (pieces.js totemSpot / totemPiece: a turned box round the stone, its buried foot to the cup's rim, added to the stage's pieces, so every world rebuild keeps it); same spot and look as before on every stage.
- **S1 stepping stones and rock-candy pillars**: trail.js stoneGeometry draws a `tight` or `pillar` stone fitted (rim on the disc's edge, centre 0.015 m proud, no bevel past the rim); the macaron shells are as wide as where she stands (radius + 0.12 m tight pad, was 1.04 r + 0.15) and their top is 0.02 m over the stone (was 0.05 m); the pillars' crystal column has 18 facets on the collider's edge (was 1.1 r + 0.14, 0.28 m past it).
- **S3 summit ridge** (make-s3.mjs): each tight slab is split: the inset upper slab from 1.25 m over the plaza to the rim, and a full-width `tight` foot (the drawn ridge exactly) from the plaza up to 1.25 m; from the plaza her side stops at the drawn face.
- **S3 frosting over the tunnel's holes**: it was one drip of the summit cupcake's cap hanging 1.0 m over the rim walk's bank where the walk comes in (no tunnel hole there): cliffs.js leaves out a cap drip whose tip would hang over a path or its banks within 1.5 m (2 drips).
- **Hub drum's macaron step**: a stack of two flat macarons, each a flat disc collider (tops 0.12 and 0.24 m, then the drum at 0.35 m: every rise under the 0.15 m walk-on ledge), drawn exactly (hubPlan MACARON_STACK, hubGeo).
- **The audit itself**: a collider top counts as a floor only when she can reach it through a chain from the paths and movers (two tops out of reach no longer make each other reachable: the gate's pillar tops, 2.1 m over its slab); a ramp up to collision.js SLOPE_SNAP (0.4 m, was 0.2 m) over a top takes her up; every ramp she walks is now sampled too (the drawn top within 0.03 m; this found the hub drawbridge's chocolate pieces 0.05 m proud, now 0.025 m).

## Before the fixes (T142)

| stage | findings | floating | gap | pathClip | zfight | sliver | wallGap | sink |
|---|---|---|---|---|---|---|---|---|
| candy | 204 | 1 | 36 | 153 | 6 | 0 | 0 | 8 |
| candy-s1 | 108 | 8 | 33 | 53 | 8 | 0 | 0 | 6 |
| candy-s2 | 480 | 53 | 82 | 254 | 80 | 0 | 0 | 11 |
| candy-s3 | 346 | 89 | 56 | 45 | 156 | 0 | 0 | 0 |
| candy-s4 | 55 | 42 | 3 | 2 | 8 | 0 | 0 | 0 |
| candy-s5 | 62 | 0 | 0 | 33 | 29 | 0 | 0 | 0 |

### candy: 204 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): hub slide (a ride) 10, stone gates 46, hub drum's macaron step (a ramp) 2, actor-drawn colliders 1.

Checked 3133 standing pieces (3344 parts, 32415 triangles; 18952 foot samples, 219 pieces held by another), 4789 collider-top samples. Hover-tagged (skipped): lollipopDisc 7.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| pathClip | bits | 99 | 2.925 | (0.18, 28.24, -7.6) | 2.93 m into her walking room (from the walk edge or the nearest collider), 0.24 m over the floor |
| gap | bits | 26 | 0.172 | (-1.71, 1.86, -46.77) | 2/6 foot samples off (over bridge) |
| pathClip | lamps | 17 | 0.67 | (-10.92, 28.12, -1.76) | 0.67 m into her walking room (from the walk edge or the nearest collider), 0.12 m over the floor |
| pathClip | lampGlobe | 17 | 0.623 | (-10.97, 29.03, -1.76) | 0.62 m into her walking room (from the walk edge or the nearest collider), 1.03 m over the floor |
| pathClip | border | 8 | 0.1 | (28.73, 0.16, 12.2) | 0.10 m into her walking room (from the walk edge or the nearest collider), 0.16 m over the floor |
| pathClip | lollipops | 7 | 0.18 | (8.7, 0.3, -25.37) | 0.18 m into her walking room (from the walk edge or the nearest collider), 0.30 m over the floor |
| gap | props | 6 | 0.822 | (-102.88, 2.31, 127.05) | 40/48 foot samples off (over terrain) |
| sink | collider-tier3 | 6 | 0.24 | (4.73, 28, 5.21) | drawn 0.24 m over her feet (bits); collider obox 23.18221983093764x6.211657082460498 h 16 tier3 |
| pathClip | lift | 5 | 0.13 | (12.6, 12.87, -5.71) | 0.13 m into her walking room (from the walk edge or the nearest collider), 0.87 m over the floor |
| gap | hills | 4 | 0.998 | (-86.15, -0.87, -51.36) | 43/247 foot samples off (over terrain) |
| zfight | steps | 4 | 0.004 | (-30.42, -0.34, -3.55) | steps / steps, 0.3080 m2 |
| zfight | bridge | 2 | 0.004 | (-2.2, 0, -50.7) | bridge / portal, 0.1445 m2 |
| floating | props | 1 | 0.158 | (107.27, -0.37, 58.89) | 12/12 foot samples off (over terrain) |
| sink | collider-tier2 | 1 | 0.928 | (12.48, 12, -4.01) | drawn 0.93 m over her feet (lift); collider obox 38.63703305156273x10.35276180410083 h 12 tier2 |
| sink | collider-portal-pad | 1 | 2.56 | (2.28, 0, -50.35) | nothing drawn at her feet (terrain 2.56 m under); collider disc 4.4x h 2.5 portal-pad |

### candy-s1: 108 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 21, S1 stepping stones and rock-candy pillars 31, checkpoint totem 2.

Checked 3662 standing pieces (4271 parts, 64703 triangles; 27141 foot samples, 262 pieces held by another), 1752 collider-top samples. Hover-tagged (skipped): streak 183, checkpointCrystal 1, key 1, sugarDrop 12.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| pathClip | curb | 26 | 0.63 | (-16.04, 1.42, 224.55) | 0.63 m into her walking room (from the walk edge or the nearest collider), 0.42 m over the floor |
| pathClip | crystalWall | 22 | 0.388 | (-21.94, 2.96, 248.22) | 0.39 m into her walking room (from the walk edge or the nearest collider), 0.76 m over the floor |
| gap | crystalWall | 16 | 1 | (-4.32, 0.25, 250.15) | 3/24 foot samples off (over ground) |
| floating | log | 8 | 0.23 | (-11.3, -0.72, 128.16) | 2/2 foot samples off (over water) |
| gap | bits | 7 | 0.107 | (-28.82, 0.77, 185.83) | 3/4 foot samples off (over path) |
| gap | curb | 6 | 0.607 | (-27.41, -1.08, 87.52) | 1/12 foot samples off (over ground) |
| sink | collider-obox | 6 | 0.782 | (-95.84, 10.6, 260.11) | drawn 0.78 m over her feet (crystalWall); collider obox 5x8.207835 h 1.6 stair |
| zfight | floodgate | 4 | 0 | (-27.85, 2.6, 183.81) | floodgate / floodgate, 0.3383 m2 |
| gap | log | 3 | 0.303 | (-1.05, 1.88, 228.54) | 1/2 foot samples off (over log) |
| pathClip | bits | 3 | 2.997 | (-29.45, 1, 187.21) | 3.00 m into her walking room (from the walk edge or the nearest collider), 0.13 m over the floor |
| zfight | bits | 3 | 0.004 | (-27.92, 0.01, 149.31) | waferLip / bits, 0.0077 m2 |
| gap | macaron | 1 | 0.89 | (-25.93, -1.39, 127.45) | 2/24 foot samples off (over ground, under piece-disc) |
| pathClip | floodgate | 1 | 0.82 | (-28.93, 0.93, 183.16) | 0.82 m into her walking room (from the walk edge or the nearest collider), 0.82 m over the floor |
| pathClip | log | 1 | 0.177 | (-2.74, 1.66, 245.31) | 0.18 m into her walking room (from the walk edge or the nearest collider), 0.66 m over the floor |
| zfight | crystalWall | 1 | 0.001 | (-97.81, 11.59, 267.1) | crystalWall / crystalWall, 0.2102 m2 |

### candy-s2: 480 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 21, checkpoint totem 2, actor-drawn colliders 5.

Checked 2740 standing pieces (2802 parts, 62141 triangles; 17045 foot samples, 180 pieces held by another), 1225 collider-top samples. Hover-tagged (skipped): ripple 6, checkpointCrystal 1, key 1, sugarDrop 12.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| pathClip | curb | 244 | 0.115 | (18.78, 0.34, 121.75) | 0.11 m into her walking room (from the walk edge or the nearest collider), 0.34 m over the floor |
| floating | pillar | 42 | 11.1 | (50.02, 10.2, 322.87) | 1/1 foot samples off (over groundWater) |
| zfight | jelly | 33 | 0.004 | (8.91, -0.29, 29.29) | jelly / jelly, 0.0213 m2 |
| gap | stack | 27 | 0.361 | (51.06, 2.8, 130.35) | 14/32 foot samples off (over ground) |
| zfight | cane | 27 | 0 | (-17.6, 5.42, 21.2) | cane / cane, 0.0072 m2 |
| gap | island | 24 | 0.27 | (23.29, -0.58, 167.93) | 2/3 foot samples off (over groundWater) |
| gap | jelly | 22 | 0.362 | (2.12, -0.4, 154) | 7/8 foot samples off (over ground) |
| zfight | curb | 20 | 0 | (2.15, 0.34, 12.41) | curb / curb, 0.0083 m2 |
| floating | spire | 11 | 2.593 | (53.44, 19.87, 309.65) | 2/2 foot samples off (over spire) |
| gap | pier | 8 | 0.8 | (52.11, -0.1, 291.93) | 4/8 foot samples off (over groundWater) |
| pathClip | pier | 7 | 0.22 | (40.2, 14.14, 316.31) | 0.22 m into her walking room (from the walk edge or the nearest collider), 0.14 m over the floor |
| sink | collider-disc | 7 | 0.45 | (40.27, 1.8, 188.1) | drawn 0.45 m over her feet (lantern); collider disc 0.28x h 2.2 barrier barrier |
| sink | collider-obox | 4 | 1.66 | (1.32, 2, 90.86) | nothing drawn at her feet (curb 1.66 m under); collider obox 8.8x2.5 h 2.6 barrier barrier |
| pathClip | lantern | 3 | 0.28 | (20.06, 2.25, 165.22) | 0.28 m into her walking room (from the walk edge or the nearest collider), 0.45 m over the floor |
| gap | cone | 1 | 0.923 | (36.59, 13.1, 311.74) | 6/70 foot samples off (over path) |

### candy-s3: 346 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): S3 frosting over the tunnel's holes 1, stone gates 21, S3 summit ridge (tight walls) 34, checkpoint totem 2.

Checked 3748 standing pieces (4082 parts, 54563 triangles; 26196 foot samples, 298 pieces held by another), 1044 collider-top samples. Hover-tagged (skipped): lights 180, checkpointCrystal 1, key 1, sugarDrop 12.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| zfight | rimRoll | 124 | 0 | (-157.36, 21.2, 119.53) | rimRoll / rimRoll, 0.0188 m2 |
| pathClip | rimRoll | 38 | 0.071 | (-152.65, 21.8, 118.5) | 0.07 m into her walking room (from the walk edge or the nearest collider), 0.50 m over the floor |
| gap | frosting | 31 | 20.54 | (-101.92, 20.45, 104.54) | 8/9 foot samples off (over ground) |
| zfight | body | 28 | 0 | (-116.72, 7.77, 139.96) | body / slot, 0.0617 m2 |
| floating | cone | 24 | 10.01 | (-62.3, 9.29, 197.89) | 1/1 foot samples off (over ground) |
| floating | swirl | 19 | 1.039 | (-167.05, 24.12, 93) | 2/2 foot samples off (over swirl) |
| floating | sundae | 18 | 0.88 | (-216.14, 11.24, 89.3) | 1/1 foot samples off (over sundae) |
| floating | frosting | 15 | 21.954 | (-164.73, 20.97, 70.51) | 11/11 foot samples off (over ground) |
| gap | bits | 15 | 0.113 | (-112.43, 16.02, 136.88) | 2/4 foot samples off (over path) |
| floating | cherry | 8 | 2.784 | (-140.04, 30.82, 81.69) | 1/1 foot samples off (over cherry) |
| pathClip | bits | 6 | 2.551 | (-107.8, 14.19, 126.95) | 2.55 m into her walking room (from the walk edge or the nearest collider), 0.12 m over the floor |
| floating | bits | 5 | 0.142 | (-134.63, 19.83, 141.37) | 4/4 foot samples off (over path) |
| gap | bench | 4 | 0.37 | (-105.4, 13.44, 112) | 2/31 foot samples off (over path, under tunnel) |
| gap | wrapper | 3 | 0.318 | (-101.58, -0.6, 37.26) | 19/21 foot samples off (over ground) |
| gap | swirl | 3 | 1.096 | (-158.56, 30.41, 93.32) | 1/2 foot samples off (over swirl) |
| zfight | bits | 2 | 0.003 | (-143.71, 31.91, 86.41) | bits / pedestal, 0.0077 m2 |
| zfight | cone | 2 | 0.004 | (-192.46, -0.31, 57.64) | cone / cone, 0.0077 m2 |
| pathClip | valve | 1 | 0.114 | (-129.57, 19.22, 143.11) | 0.11 m into her walking room (from the walk edge or the nearest collider), 0.32 m over the floor |

### candy-s4: 55 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 21, checkpoint totem 2, actor-drawn colliders 3.

Checked 2765 standing pieces (2823 parts, 46558 triangles; 17795 foot samples, 223 pieces held by another), 5229 collider-top samples. Hover-tagged (skipped): checkpointCrystal 1, key 1, sugarDrop 12.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| floating | column | 42 | 2.8 | (152.26, 8.2, 89.39) | 1/1 foot samples off (over crumbs) |
| zfight | arch | 6 | 0 | (189, 18.01, 76.25) | arch / arch, 0.0081 m2 |
| pathClip | choc | 2 | 0.421 | (174.39, 12.86, -31.69) | 0.42 m into her walking room (from the walk edge or the nearest collider), 0.86 m over the floor |
| gap | column | 1 | 1.104 | (185.32, 10.7, 15.2) | 1/3 foot samples off (over column, under column) |
| gap | ruinArch | 1 | 0.058 | (114.63, -0.4, -41.99) | 1/16 foot samples off (over ground) |
| gap | tower | 1 | 0.14 | (-52.82, 0.62, -48.38) | 13/60 foot samples off (over ground) |
| zfight | choc | 1 | 0 | (173.98, 12, -30.53) | choc / path, 1.1281 m2 |
| zfight | bits | 1 | 0.003 | (172.68, 12.01, -42.03) | bits / pedestal, 0.0096 m2 |

### candy-s5: 62 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 15, checkpoint totem 9.

Checked 1035 standing pieces (1145 parts, 45639 triangles; 11502 foot samples, 319 pieces held by another), 1151 collider-top samples. Hover-tagged (skipped): cloud 20, floatCloud 55, checkpointCrystal 3, sugarDrop 12.

| check | kind | count | worst error (m) | at (x, y, z) | note |
|---|---|---|---|---|---|
| pathClip | arena | 20 | 0.071 | (-71.19, 36.89, 277.03) | 0.07 m into her walking room (from the walk edge or the nearest collider), 0.89 m over the floor |
| zfight | step | 14 | 0.001 | (-62.99, 31.88, 232.08) | step / step, 0.0070 m2 |
| zfight | deck | 12 | 0 | (-3.67, 27.55, 26.57) | deck / deck, 0.0132 m2 |
| pathClip | deck | 10 | 0.689 | (-78.69, 37.03, 274.19) | 0.69 m into her walking room (from the walk edge or the nearest collider), 1.03 m over the floor |
| pathClip | gumMachine | 3 | 0.25 | (-5.36, 28.24, 66.73) | 0.25 m into her walking room (from the walk edge or the nearest collider), 0.24 m over the floor |
| zfight | arena | 3 | 0.004 | (-72.93, 36.02, 267.43) | arena / arena, 0.0123 m2 |

## After the fixes (T142)

| stage | findings | floating | gap | pathClip | zfight | sliver | wallGap | sink |
|---|---|---|---|---|---|---|---|---|
| candy | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### candy: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): hub slide (a ride) 10, stone gates 48, hub drum's macaron step (a ramp) 2, actor-drawn colliders 1.

Checked 3099 standing pieces (3310 parts, 32075 triangles; 18900 foot samples, 195 pieces held by another), 4789 collider-top samples. Hover-tagged (skipped): lollipopDisc 7.

No findings.

### candy-s1: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 22, S1 stepping stones and rock-candy pillars 14, checkpoint totem 2.

Checked 3426 standing pieces (4038 parts, 63808 triangles; 25086 foot samples, 52 pieces held by another), 1752 collider-top samples. Hover-tagged (skipped): streak 187, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s2: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 21, checkpoint totem 2, actor-drawn colliders 5.

Checked 2674 standing pieces (2736 parts, 61507 triangles; 17118 foot samples, 223 pieces held by another), 1225 collider-top samples. Hover-tagged (skipped): ripple 6, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s3: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): S3 frosting over the tunnel's holes 1, stone gates 21, S3 summit ridge (tight walls) 34, checkpoint totem 2.

Checked 3703 standing pieces (4037 parts, 53643 triangles; 25580 foot samples, 377 pieces held by another), 1044 collider-top samples. Hover-tagged (skipped): lights 180, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s4: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 21, checkpoint totem 2, actor-drawn colliders 3.

Checked 2745 standing pieces (2803 parts, 46362 triangles; 17765 foot samples, 237 pieces held by another), 5229 collider-top samples. Hover-tagged (skipped): checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s5: 0 findings

Outside T142's files at the time (not counted; T142b fixed all but the two left out by design): stone gates 15, checkpoint totem 9.

Checked 1029 standing pieces (1139 parts, 45399 triangles; 11388 foot samples, 319 pieces held by another), 1151 collider-top samples. Hover-tagged (skipped): cloud 20, floatCloud 55, checkpointCrystal 3, sugarDrop 12.

No findings.

## After T142b (the exceptions fixed and checked)

| stage | findings | floating | gap | pathClip | zfight | sliver | wallGap | sink |
|---|---|---|---|---|---|---|---|---|
| candy | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| candy-s5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### candy: 0 findings

Left out by design (not counted, see the list at the top): hub slide (a ride) 10, actor-drawn colliders 1.

Checked 3117 standing pieces (3328 parts, 32467 triangles; 19138 foot samples, 226 pieces held by another), 6227 collider-top samples. Hover-tagged (skipped): lollipopDisc 7.

No findings.

### candy-s1: 0 findings

Checked 3422 standing pieces (4034 parts, 63212 triangles; 25074 foot samples, 47 pieces held by another), 1734 collider-top samples. Hover-tagged (skipped): streak 187, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s2: 0 findings

Left out by design (not counted, see the list at the top): actor-drawn colliders 5.

Checked 2670 standing pieces (2732 parts, 61403 triangles; 17061 foot samples, 223 pieces held by another), 1206 collider-top samples. Hover-tagged (skipped): ripple 6, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s3: 0 findings

Checked 3697 standing pieces (4031 parts, 53537 triangles; 25501 foot samples, 376 pieces held by another), 1648 collider-top samples. Hover-tagged (skipped): lights 180, checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s4: 0 findings

Left out by design (not counted, see the list at the top): actor-drawn colliders 3.

Checked 2741 standing pieces (2799 parts, 46258 triangles; 17708 foot samples, 237 pieces held by another), 5211 collider-top samples. Hover-tagged (skipped): checkpointCrystal 1, key 1, sugarDrop 12.

No findings.

### candy-s5: 0 findings

Checked 1025 standing pieces (1135 parts, 45295 triangles; 11331 foot samples, 314 pieces held by another), 1132 collider-top samples. Hover-tagged (skipped): cloud 20, floatCloud 55, checkpointCrystal 3, sugarDrop 12.

No findings.


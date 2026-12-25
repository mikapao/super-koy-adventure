# Story scenes (for the owner)

Each stage can show pictures with dialog before it starts (`forest-intro.txt`) and after the goal
(`forest-outro.txt`). Files: `forest-intro`, `forest-outro`, `snow-intro`, `snow-outro`, `candy-intro`,
`candy-outro`, `ending`. A file that is missing or has no lines shows nothing.
Dessert Town (T135): `candy-intro` plays only the **first** time Mikoy enters the hub (a saved flag; later visits and every
spoke gate play no story).
Dessert Town story chain (T152): the owner's 7 pictures are split over 4 scenes and a saved story step (0..4):
`candy-intro` (picture 01, the first hub visit: step 0 -> 1), `candy-story-baker` (02-03, talking to the Gingerbread Baker at step 1 -> 2),
`candy-story-guard` (04-05, talking to `guard-3` at the top of the chocolate drawbridge on Tier 2 at step 2 -> 3) and `candy-story-elder`
(06-07, talking to the Wafer Elder by the giant cherry at step 3 -> 4). A small gold star floats over the one to talk to next (none after the
elder). Talking to them at another step gives their normal lines. The villain who poisoned the river is Magic Puppupping (cast key `puppupping`).
T154: step 5. Once all 5 spokes are done the star is back over the Wafer Elder at step 4; talking to her plays `candy-story-balloon` (pictures
`dessert-town-balloon01` + `02`, placeholders for now: the owner's key art replaces them with the same names) and the step is 5: the giant
cotton-candy balloon now stands on Tier 3 (and on every later visit; the fresh start removes it again). An old save at step 4 stays at 4.
The `?dev` panel's "Dessert story" row sets the step (0-5) for testing. The spokes (`candy-s1` ... `candy-s5`) have no intro or outro: their end gate goes straight back to the hub.
`forest-boss` (T70) plays once when Mikoy reaches the bear at the end of the forest, before the fight (pictures forest_boss01-03; dialog to come).

## Writing a script
    [music forest-a]            music: public/audio/story/forest-a.mp3 (loops, keeps going over scenes)
    [scene forest_scene01]      show the picture public/keyarts/forest_scene01-1920.jpg
    mikha: Hello there!         one dialog box. "mikha" must be in cast.txt
    narrator: Dark clouds came.  a line with no name tag, in italics (built in, not in cast.txt)
    [wait 2]                    pause 2 seconds        [shake]  small shake
    [music off]                 fade the music out
    # a note                    ignored

Rules: at most 140 characters per dialog line. Put a `[scene]` before the first dialog line. A missing
music file just means silence. There is no Skip button; a tap finishes the line, the next tap goes on.

## Try it quickly
Open the game with `?story=forest-intro` (for example `http://localhost:5173/?story=forest-intro`) and refresh after
each edit. `&line=12` starts at line 12. Typos are shown on screen with the line number.
`npm test` also checks every script (picture exists, speaker in the cast, line length).

## New pictures
Put the original in `public/keyarts/` (named like `snow_scene01.jpeg`), then run
`powershell -File scripts/story-art.ps1` (Windows) or `python3 scripts/story-art.py` (Ubuntu) from the repo root: it makes the smaller `snow_scene01-1920.jpg` the game uses.

## Characters
`cast.txt`: `key = Name | Alias | #colour`.

## Village maths quiz (`village-maths.txt`)
The questions of the child villager's quiz. Open the file, change it, save, reload the game. Lines starting with `#` are notes.

    count: 5          questions one quiz visit asks (1-20; the quest needs 5 right answers in all)
    max: 10           random questions: the biggest number (1-20)
    ops: + -          random questions: + , - or both
    3 + 4             your own question (the game works out the answer and 2 wrong options)
    9 - 5 = 4 | 3, 6  your own question with your own 2 wrong options (the number after = must be the right answer)

If you write any question lines the quiz uses only those (mixed order; with fewer than 5 they repeat) and ignores `max` / `ops`.
With no question lines the quiz makes random ones from the settings. Answers must be 0-20 and never below 0; a line that does
not fit is skipped. The shipped file has no question lines (random, 5 questions, numbers up to 10, plus and minus).

## Cooking game (Masak)
Three rounds, each a fresh board of 6 pairs (round 1 soup vegetables, round 2 bread and baking, round 3 fruit and cake). The
counter "Masak n/3" counts finished rounds; Selesai keeps the finished rounds and the round in progress starts again.

## Sign posts (`snow-sign-*.txt`, `candy-s1-sign-*.txt`, `candy-s2-sign-*.txt`, `candy-s3-sign-*.txt`, `candy-s4-sign-*.txt`, `candy-s5-sign-*.txt`)
A sign post is a short script of one or two `narrator:` lines (keep each under 140 characters); the `[scene ...]` line is not shown, it only keeps
the script checker happy. Stand next to a post and press the talk button. Dessert Town (T137e): Spoke 1 raft crossing `candy-s1-sign-raft`,
the soggy raft + second rafts `candy-s1-sign-soggy`, the broken canal `candy-s1-sign-canal`, the rolling biscuits `candy-s1-sign-logs`, the pillar
hops `candy-s1-sign-pillars`, the crystal lift `candy-s1-sign-lift`; Spoke 2 bounce drum `candy-s2-sign-drum`, drum court `candy-s2-sign-court`, pond
islands `candy-s2-sign-pond`, drifting islands `candy-s2-sign-drift`, bounce pad `candy-s2-sign-pad`, turntable `candy-s2-sign-turntable`.
Spoke 3 (T138): the cave's stepping ledges `candy-s3-sign-ledges`, the turning liner pads `candy-s3-sign-liners`, the cracks `candy-s3-sign-cracks`,
the sliding drips `candy-s3-sign-drips`, the moving wafer `candy-s3-sign-wafer`, the stepped ledges round the cream swirl `candy-s3-sign-climb`, the
cream lift `candy-s3-sign-lift`.
Spoke 4 (T139): the crumble tiles `candy-s4-sign-tiles`, the peppermint pinwheel `candy-s4-sign-pinwheel` (on the column top before it), the
courtyard's three seals `candy-s4-sign-seals` (at its entrance), the pillar hops to seal 1 `candy-s4-sign-pillars`, the crumble tiles to seal 2
`candy-s4-sign-crumble`, the moving biscuit slab to seal 3 `candy-s4-sign-slab`, the closed arch gate `candy-s4-sign-gate`, the collapse run
`candy-s4-sign-collapse`. T139b: the courtyard is an open square; its signs stand on its floor beside the way to each seal (left side, right
side, the raised back terrace; any order) and the gate's sign points at the seal ring over the gate (one gem lights per seal).
Spoke 5 (T140): the marshmallow cloud hops `candy-s5-sign-clouds`, the gumball lanes on the patrol deck `candy-s5-sign-gumballs`, crosswind
bridge 1 `candy-s5-sign-wind1` (on its calm landing, never on the wind planks), the crumbling planks and the cookie island `candy-s5-sign-island`,
crosswind bridge 2 `candy-s5-sign-wind2`, the peppermint pinwheel `candy-s5-sign-pinwheel`, the marshmallow cloud ferry `candy-s5-sign-ferry`, the
frosting stairs up to the (still empty) arena deck `candy-s5-sign-arena`.
Hub name signs (T137f), one in front of each spoke gate: `candy-hub-sign-1` ... `candy-hub-sign-5` (line 1 = the spoke's name, line 2 = what waits inside; the name
painted on the board itself is in `src/world/dessert/hubPlan.js` / `dessertKeys.js` SPOKES).

## Dessert Town residents (T151, `candy-<who>[-n].txt`)
The 13 residents of the hub talk from their own file (stand near one and press the talk button). The lines are a team DRAFT: rewrite them freely.
T152: what they say follows the story step. `candy-<who>-step1.txt` (steps 0-1: Mikha is a stranger, they point to the baker by the fountain),
`candy-<who>-step2.txt` (step 2: still a stranger, they point to guard-3 at the top of the chocolate drawbridge), `candy-<who>-step3.txt`
(step 3: still a stranger, they point up to the Wafer Elder) and `candy-<who>.txt` (step 4: everybody knows Super Koy and cheers her on).
The baker has no step-1 talk at step 1, guard-3 none at step 2 and the elder none at step 3: those talks are the story scenes (so there is no
`candy-guard-3-step2` or `candy-elder-step3`; `candy-baker-step1` is used at step 0). At step 4 five residents have one more file for when "their"
spoke is finished: `candy-messenger-1-done` (Caramel Riverbank), `candy-guard-2-done` (Marshmallow Meadow), `candy-guard-4-done` (Cupcake Cliffs),
`candy-messenger-2-done` (Crumbly Biscuit Ruins), `candy-guard-5-done` (Candy Cane Sky-Bridge). A missing file falls back to `candy-<who>.txt`.
T154: at step 5 (the balloon) the elder says `candy-elder-step5` (she points to the balloon); everybody else keeps their step-4 talk.
Tier 1: `candy-baker` (the Gingerbread Baker at his baking table by the fountain), `candy-guard-1` (at the end of the entry bridge), `candy-guard-2`
(beside the gate to Marshmallow Meadow), `candy-messenger-1` (walks between the bridge and the east gate), `candy-child-1` and `candy-child-2` (playing
tag on the north side), `candy-child-3` (with her pinwheel beside the baker), `candy-child-4` (sad, by the fountain). Tier 2: `candy-guard-3` (at the top
of the drawbridge), `candy-guard-4` (beside the gate to Cupcake Cliffs), `candy-messenger-2` (walks the north terrace). Tier 3: `candy-elder` (the Wafer
Elder by the giant cherry), `candy-guard-5` (at the Sundae Lift's gangplank). Speakers: `baker`, `mallow_guard`, `messenger`, `candy_elder`,
`candy_girl` (cast.txt). Where they stand / walk: `public/stages/candy.json` "residents".

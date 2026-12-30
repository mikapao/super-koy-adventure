# Castle boss: Magic Puppupping's Magic Show

Owner brainstorm 2026-12-26 ("let's brainstorm the boss fight: 1. bridging ideas between balloon challenge completion and boss
fight, 2. mechanism of the Magic Puppupping fight, something along trickeries and puzzles").

**Owner decision 2026-12-26:** "A+B+D, and act 1, act 3. replace act 2 with the send it back tricks".
- Bridge: **A** arrival scene, **B** the 5 candy keys open the castle door, **D** the poison cauldron (no C trick-castle walk).
- Fight: **Act 1** "Which one is real?", **Act 2** "Send it back", **Act 3** "The puppet show".

Everything marked *(default)* is a Commander default the owner may change. Open questions are at the end.

---

## 1. From the dock to the arena

### 1.1 The sky zone end (change to T156)
Today the flight ends at the dock -> coming-soon menu -> hub. New: the balloon glides in to the dock -> fade -> the castle stage
`candy-castle` loads (like the village cave -> Snow Mountain). `progress.dessert.skyDone` is still saved. The balloon stays
moored at the castle dock in the castle stage.

### 1.2 A: arrival scene (story `candy-castle-arrival.txt`, placeholder pictures until the owner's key art)
- Plays the first time Koy arrives at the dock.
- Puppupping pops up on a balcony, laughs, waves the crescent wand: "Hihihi! A guest! Welcome to my Magic Show!"
- Her ribbon magic ties the balloon to the dock (gentle: nothing is popped), so Koy stays until the show is over.
- She vanishes in purple-green smoke (the T145 / T153 smoke look).
- Draft dialog by the team; the owner rewrites it.

### 1.3 B: the castle door with 5 keyholes
- A short candy pier from the dock to a big castle door with 5 keyholes, one per spoke key (the keys' colours / shapes from
  `dessertKeys.js`).
- Interact in front of the door: the 5 keys fly out of Koy one by one into their holes, each with a chime; the door swings open.
  Controls are locked for those few seconds. Saved as `progress.dessert.castleDoor` *(default)*; later visits find it open.
- Behind the door: a short candy hallway into the theatre (owner 2026-12-26: indoor theatre). A checkpoint at the dock and
  one at the theatre entrance.

### 1.4 D: the poison cauldron
- The hub river's purple-green smoke rises up into the castle. In the arena's middle (or at the back of the stage) stands a
  bubbling sour-candy cauldron: the source of the pollution.
- On her defeat the cauldron clears (the smoke stops, sweet pink steam) and `progress.dessert.riverClean` is set (T145 flag).
- Home: the outro scenes, then the balloon (untied) flies Koy home to a clean, happy hub (see 3).

## 2. The fight: "Puppupping's Magic Show"

### 2.1 The stage
- **Owner 2026-12-26: an indoor theatre hall** inside the castle: a round stage floor, a big curtain at the back, spotlights,
  the cauldron, and rows of seats with an audience of candy puppets (the T149 gummy / cupcake / candycorn walker models
  sitting). Koy fights on the stage floor; the hall must stay bright enough to read every warning zone.
- Puppupping and her copies are hidden until the fight starts (like the bear); the boss story (`candy-castle-boss.txt`) plays
  the first time the fight starts in every stage load (T79 rule).
- Music: `public/audio/story/castle-boss.mp3` if the owner adds one, else the forest boss music *(default)*.
- A small progress bar over her (bear / wolf style) shows how the show goes.

### 2.2 Shared rules
- Seeing through a trick makes her **dizzy** (stars over her head, like the bear). While dizzy she waits until Koy lands
  **5 shots** *(default)*; no time limit, calm.
- A wrong guess costs nothing: a giggle ("Hihihi!"), confetti, and the trick goes on.
- Only her clearly marked attacks cost **1 heart**: always with a red warning zone first.
- All hearts lost: **restart from Act 1** at the theatre entrance (owner 2026-12-26, like the bear and the wolf; no story
  replay).
- After the last act: fade to black -> owner key art (`candy-castle-outro.txt`): she becomes a friend, like the bear and the
  wolf. Draft reason: nobody ever came to her magic shows, she wanted the town to notice her.
  **Owner change 2026-12-30 (T166): replaced.** Magic Puppupping (he) stays a villain: no friendship, no apology. He escapes
  and flies away (section 3).

### 2.3 Act 1: Which one is real?
- She splits into copies that shuffle round the stage (slow, readable moves), then stop and pose.
- The real one's tell (**owner 2026-12-26: shadow only**): only she casts a shadow on the stage floor; the copies have none.
  All of them glow the same. The shadow must read clearly under the spotlights (a dark round shadow under her, none under
  the copies), checked on the phone.
- Shooting a copy: it pops into confetti ("Hihihi, wrong one!"). Shooting the real one: she is dizzy -> 5 shots.
- 3 rounds *(default)*: 3 copies, 3 copies with a longer shuffle, 4 copies.
- No attacks in Act 1 *(default)*: it teaches "look closely".

### 2.4 Act 2: Send it back
- She floats above the stage and throws a slow glowing moon ball at Koy. Its target shows as a ring on the floor.
- Koy shoots the ball: it flies back at her. If it reaches Koy instead: -1 heart.
- Rallies get longer *(default)*: rally 1 = she is hit by the first return; rally 2 = she bats it back once more; rally 3 =
  twice more. Each time the returned ball finally hits her: dizzy -> 5 shots. 3 rallies in all.
- The trick *(default, from rally 2)*: now and then she throws a **sour ball** instead (green, wobbly, a different sound). It
  cannot be sent back (a shot just bounces off); it lands on a red warning circle, so Koy steps out of it.

### 2.5 Act 3: The puppet show
- She pulls glowing strings attached to 3 big candy puppets (a giant gummy, cupcake and candycorn: the T149 walker models
  scaled up). They stomp slowly round the stage; every stomp shows a red zone first (-1 heart).
- Each puppet has 2 glowing strings, 3 shots each *(default)*. A puppet with both strings cut sits down in the audience and
  cheers for Koy.
- When all 3 are free, the loose strings snap back and tangle Puppupping: the last dizzy -> the final shots -> the end.
- **Owner change 2026-12-30 (T167): a little harder.** It gets harder as puppets are freed, and he shoots too:
  - the pace goes by the puppets still walking (3 / 2 / 1): walk speed about 0.8 / 1.0 / 1.2 m/s, stomp gap about 4.5 / 3.5 /
    2.6 s; the stomp wind-up (red zone) stays 1.6 s, the first stomp as before;
  - while he pulls the strings at his home spot he now and then shoots the Act 1 star bolt at Koy (the same wand glow, a red zone
    fixed where Koy stood, the quick flight, -1 heart): the first about 5 s into the act, then about 7 / 5.5 / 4.5 s between
    bolts by the same count; the strings stay attached and shootable while he shoots;
  - fair: one attack at a time (a bolt never winds up during a stomp and back; the one that is due waits until the other ends
    + about 0.6 s), so only one red zone at a time; nothing while he is tangled or dizzy; a calm of about 1.5 s after a puppet
    is freed;
  - the Act 3 clue box gets the line "Magic Puppupping juga menembakkan bintang. Lihat lingkaran merah dan menghindar!".
  - Not picked: swaying strings, shock-wave stomps.

### 2.6 Model notes
- Puppupping is T158 (`src/actors/boss/puppupping.js`, 3,291 tris, 2.15 m). Act 1's copies = 3-4 more of her (instances or
  extra meshes sharing her material; about 13,000 tris for 4, fine). The copies move in step, which helps the trick.
- Poses needed: float idle, laugh, wave, throw, bat back, dizzy, pull strings, tangled, friendly. New `puppuppingPose.js`.
  (T166: "friendly" is no longer used in the game; the escape uses tangled, idle + laugh, float.)
- Never clone materials; every new material (moon ball, sour ball, strings, confetti, cauldron steam) gets the light plugin at
  creation and is warmed before play: 0 shader compiles in play.

## 3. After the fight (owner 2026-12-26: walk to the balloon; owner change 2026-12-30: he escapes, no friend)
- **Owner change 2026-12-30 (T166):** "no friendship dialog with Magic Puppupping, as he is a villain. After the fight, the
  scene shows that he escapes and flies away outside." This replaces the friendly Puppupping on the stage and his talk.
- **Escape scene** (in game, `src/logic/puppuppingEscape.js` timeline, about 4.9 s + 0.9 s fade + 5.4 s): in the theatre
  Koy's controls lock and the camera eases to him; he shakes off the tangled strings (sparkles), laughs, floats up and zooms
  through the ceiling with a poof (the cauldron turns pink). Fade. Outside, the castle's spire from the sky: he pops out over
  its tip, laughs, flies away across the sky getting small, a last twinkle. A tap may skip it after 1 s.
- Outro key art (`candy-castle-outro.txt`: he flew off, his trick is broken, the cauldron turns sweet pink, the river is
  clean, Koy is happy the town is safe) -> back to play in the theatre: the stage is empty, the cauldron is clean; Koy walks
  back out to the dock.
- **Replay** (the owner replays the fight): a glowing gold star in the middle of the empty stage (after the fight and on later
  visits) = an interact point: "Main pertunjukan sulap lagi?" (Ya, main lagi! / Nanti dulu) -> the castle reloads at the
  theatre entrance with the fight from Act 1 (saved flags kept).
- Interact at the dock balloon: it flies Koy home (fade) -> the hub with the clean river and a banner
  ("Sungai cokelat bersih lagi!"); the residents' talks change to thank-you lines.

## 4. Proposed tasks
1. **T159** fight rules `src/logic/puppuppingBoss.js` + Node tests: acts, copies + shuffle + tell, ball rallies + sour ball,
   puppets + strings + stomps, dizzy hits, hearts, restart.
2. **T160** Puppupping poses (`puppuppingPose.js`) + copies, viewer `?model=puppupping&pose=...`.
3. **T161** the castle stage `public/stages/candy-castle.json`: dock, pier, keyhole door + key fly-in, stair, theatre stage,
   theatre hall, curtain, seats, cauldron; sky zone end -> castle; Stages panel "Castle"; dev `?stage=candy-castle&dev&cp=door|arena`.
4. **T162** fight props: moon ball, sour ball, puppets + strings, confetti, cauldron clean / polluted.
5. **T163** wiring: stories (arrival, boss, outro), music, bar, hearts / restart, ending -> `riverClean`, flight home, hub
   banner, dev `&act=2|3`.

## 5. Owner answers 2026-12-26
1. All hearts lost: **restart from Act 1**.
2. Arena: **indoor theatre hall**.
3. Act 1 tell: **shadow only**.
4. Ending: **walk to the balloon** and fly home to the clean hub. (2026-12-30, T166: he escapes and flies away first; no
   friend.)

### Owner change 2026-12-27: Act 1 harder (T164; replaces answer 3)
- **Tell: mirror copies** instead of the shadow. The copies are mirror images of her (the moon wand in the other hand, her one
  bangs lock on the other side); the real one always holds the wand in the same hand. Every figure has the same floor shadow.
- **Harder each round:** round 1 mirror copies (3 figures); round 2 mirror copies with more swaps; round 3 **follow her**: the
  copies are exact (not mirrored), she shows who is real only before the shuffle (a bow + a sparkle), then the eyes must follow her.
- **Wrong pick: she reshuffles.** A shot copy pops with a giggle, the popped copies come back and they all shuffle again (no heart
  lost). In round 3 she shows herself again (bow + sparkle) before each reshuffle, so it is never pure guessing.
- **Act 1 attack** (owner, same day): after each shuffle, while they pose, two figures shoot a star bolt at Koy, one after the
  other (wind-up, red zone, bolt lands; jump or step out to dodge), again every few seconds until Koy picks. Commander: the two
  shooters are drawn from all figures, the real one included, so the one that never shoots does not give the answer away.

Still open (owner, later): key art and dialog for the arrival, boss and outro scenes (placeholders and team drafts until
then); boss music.

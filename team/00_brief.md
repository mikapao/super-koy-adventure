# Brief — Milestone "concept"

Status: **Draft** (brainstorm 2026-12-02; waiting for the owner to confirm "Done when")
Type: **New app**

## The idea (owner's words, summarised)
A Crash Bandicoot-style 3D platformer for a 7-year-old. Linear stage progression, each stage has
obstacles. Purpose: improve eye-hand reflexes, so it must not be too challenging and the controls must
feel good.

1. Linear stages with obstacles (not an open world).
2. Core mechanics: walk, sprint, jump, magic shooting.
3. Each stage has its own environment biome plus non-playable moving assets (animals).
4. Simple enemies, beaten with simple magic shots.
5. Gentle difficulty; the goal is eye-hand reflexes with good controls.

## Decisions already made (2026-12-02)
| Topic | Decision |
|---|---|
| Platforms | Android tablet, Android phone, iPhone |
| Controls | **Touch first, Bluetooth gamepad optional.** Floating joystick left; jump, sprint, shoot buttons right; big forgiving targets |
| Camera | **Behind the character.** She must be able to turn and walk **backwards along the stage map**, so movement is free on the stage path, not a forced one-way scroll |
| Failure | **Hearts, then checkpoint.** She can take a few hits, then respawns at the last checkpoint. No game over |
| Hero | **Mikoy**, female, chibi style, cute magical-girl costume, small rabbit-ear hairband. Original design. **Reference (2026-12-02): `team/art/mikoy-turnaround.jpg`** by the owner — near-black hair with bangs, lavender bunny-ear hairband, pink two-tier dress, purple cape, blue leggings and shoes, star wand, low-poly flat-shaded |
| Version 1 size | **3 stages**: magical forest, magic snow mountain, candyland (see "Stage themes"), each with roaming animals. **Revised 2026-12-02: at least 2 minutes of play between checkpoints at the fastest; 5 checkpoints → at least 10 minutes per stage** (was 3-5 minutes) |
| Colours (2026-12-02) | **Retro arcade palettes**, like the owner's reference sheet "Arcade Themed Color Schemes" (by @Twisted_Rabbits): bold, saturated 4-6 colour schemes per stage |
| Shooting (2026-12-02) | **If Mikoy is facing an enemy, the magic shot always hits** (homing bolt) |
| 3D art source (2026-12-02) | Owner will supply a **360° turnaround of Mikoy and drawings of enemies**; the team turns them into 3D assets |
| Enemies | **One or two gentle kinds** in version 1, each beaten with 1-2 magic shots. No boss yet |
| Distribution | **Same as World of Mikha**: Android APK on GitHub Releases; iPhone as a Home-Screen web app on GitHub Pages. No app stores |

## Done when (each is checkable by a test or by clicking in a browser)
_Proposed by the Commander, to be confirmed by the owner:_
1. Mikoy can walk, sprint, jump and shoot a magic bolt using touch controls on an Android phone, an Android tablet and an iPhone.
2. A paired Bluetooth gamepad also controls all four actions (where the device supports it).
3. The game holds **>= 30 fps** on a mid-range Android phone while playing each stage.
4. She can turn around and walk back along the stage, and the camera follows without clipping through scenery.
5. There are 3 playable stages with distinct biomes, each with at least one kind of roaming non-playable animal, obstacles, and checkpoints.
6. At least one enemy kind can be defeated by 1-2 magic shots; touching an enemy or a hazard costs a heart.
7. Losing all hearts returns Mikoy to the last checkpoint; there is no game over screen.
8. Reaching the end of a stage opens the next one.
9. `npm run build` (or the chosen build) succeeds, and the cloud build produces an APK and a web version.

## Keep unchanged
- _Nothing yet (new project)._ Design principles carried over from World of Mikha: calm, no overstimulation, no ads, original characters only.

## Stage themes (decided 2026-12-02)
1. **Magical forest**
2. **Magic snow mountain**
3. **Candyland**

## Still open (owner, later)
- Sound and music approach; whether to include learning content (letters, numbers) or pure reflex play.
- Difficulty tuning: how many hearts, how forgiving jump timing is (coyote time, jump buffering).

## Open questions for the team
- Which stack gives a steady 30+ fps 3D game on a mid-range Android phone and an iPhone, with a free install path? (Analyst reviews options. Owner, 2026-12-02: judge stacks on their own merits, don't anchor on World of Mikha.)
- Camera design for free turning: how does a follow-behind camera avoid walls and keep the path readable?

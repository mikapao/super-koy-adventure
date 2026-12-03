# Design - M2a Systems

Status: **Draft** (2026-12-03). Plan: `team/01_plan.md` revision 1 (approved 2026-12-03).
Branch `milestone/m2a-systems` (cut from `milestone/m1-foundation`). M1 design: `team/archive/m1/02_design.md`.
Goal: the systems that M2b needs to build a full >= 10-minute forest. No new art in M2a except colours.

## 1. Palette / theme system
`src/world/themes.js` (pure data + helpers): named palettes from the owner's reference sheet
(`team/art/palette-reference.png`; hex values below are sampled by eye, adjust after looking at the sheet).
| Palette | Colours (approx.) |
|---|---|
| polybius | #000000, #80ff9c, #c8ffe0, #96f0dc, #55e8dc |
| fizzyDrink | #e010e0, #d84fd8, #d69ad6, #ccc0d0, #c9f5c9 |
| clawMachine | #e8ffff, #55ffff, #4a5cf0, #b77fff, #3a3540 |
| sugarRush | #ff6aa8, #ff88b8, #0088cc, #22d8d8, #f0e010 |
| neonHearts | #2d0a7a, #600080, #a00080, #d0007a, #ff0a78 |

A stage theme maps roles to colours: `ground, groundSide, wall, platform, hazard, sky[2], fog, checkpoint,
checkpointLit, portal, enemy, enemyAccent, gem, ui`. Themes: `forest` (polybius + fizzyDrink accents),
`snow` (clawMachine), `candy` (sugarRush). Menus/HUD use `neonHearts` via CSS variables.
Stage JSON: `"theme": "forest"` (string) or the old object form (still supported).
Calm rule: saturated colours allowed, no flashing; keep the overall brightness similar to M1
(the black of polybius is for accents/edges, not large floors).

## 2. Homing magic shot (owner: "if Mikoy faces an enemy, the shot always hits")
- `pickTarget` defaults: range **16 m**, cone **±45°**; nearest wins.
- A locked bolt **steers every frame toward the target's current position** (turn rate unlimited), so it
  cannot miss; if the target dies first the bolt fades out.
- **Lock marker**: a small rotating ring above the enemy that would be hit right now (updates each frame;
  hidden when no target). No flashing.
- Enemy tuning from M1 review: after leaving patrol an enemy waits its idle time before the first wobble.

## 3. Safe-ground fall respawn (owner decision)
`src/logic/safeGround.js` (pure): `createSafeGround()`, `noteGrounded(sg, pos, distToEdge, onMoving)`,
`safePoint(sg)`. A position counts as safe when grounded, >= 0.6 m from any edge, not on a moving
platform; stored every 0.25 s. Fall below killY: -1 heart, respawn at `safePoint` with 1.5 s invulnerability.
Hearts reach 0 (hit or fall): respawn at the last checkpoint with full hearts. `collision.js` gains
`distanceToEdge(pos)`.

## 4. Camera and light (M1 follow-ups)
Camera distance 7 -> **5 m**, height 3.5 -> **2.8 m**, look height slightly lower, so Mikoy reads bigger.
Add a soft **back/rim light** so she is not dark from behind. Walls: stage pieces may be `"barrier": true`
(invisible tall collision wall) along edges where a fall would feel unfair.

## 5. Set-piece library and stage assembly
`src/world/setpieces/` (pure, no Babylon): each set piece is a function `(params, cursor) ->
{ pieces, rail, checkpoints?, enemies?, gems?, exit }` where `cursor = {x, y, z, yaw}` is the entry point
and `exit` the cursor for the next piece. Library v1:
`straight, gapRun, steppingStones, stepsUp, stepsDown, bend (left/right), rampUp, rampDown, bridge,
enemyClearing, sideNook (gem spot off the path), checkpointPad`.
`src/world/assemble.js`: `assembleStage({ sections: [{type, ...params}], ... })` -> the existing stage JSON
shape (`pieces, rail, checkpoints, enemies, gems, goal, spawn`). Stage files may use `sections` instead of
raw `pieces`; raw pieces still work. Ramps in any direction (collision.js ramps currently only along x —
generalise to any yaw).

## 6. Chunk streaming
The assembled stage is cut into chunks of ~40 m of rail. Only chunks within **±80 m of rail distance**
from Mikoy have meshes built and enabled; others are disposed/disabled. Collision data for the whole
stage stays in memory (cheap). Static meshes merged per chunk per material. Target: draw calls and
active triangles stay at M1 levels on a 2 km stage.

## 7. Length check (owner: >= 2 min between checkpoints at the fastest)
Tester's speed-run bot (sprint + jump, follows the rail, no detours, enemies ignored/shot) must take
**>= 120 s per checkpoint segment**. A dev stage `public/stages/m2a-test.json` (assembled from sections,
5 checkpoints) proves the systems; M2b builds the real forest.

## Task list
| Task | What | Files | Model |
|---|---|---|---|
| T19 | Theme/palette system + CSS variables | `src/world/themes.js`, `src/world/stage.js`, `src/world/pieces.js`, `src/actors/enemyBlob.js`, `src/ui/ui.css`, `public/stages/forest.json` | Sonnet |
| T20 | Homing bolt + lock marker + enemy idle tuning | `src/logic/shot.js`, `src/logic/enemy.js`, `src/actors/bolt.js`, `src/actors/lockMarker.js`, `src/main.js` | Sonnet |
| T21 | Safe-ground respawn + edge distance | `src/logic/safeGround.js`, `src/world/collision.js`, `src/main.js` | Sonnet |
| T22 | Camera closer, rim light, barrier pieces | `src/config.json`, `src/core/engine.js`, `src/world/pieces.js`, `src/world/collision.js`, `src/main.js` | Sonnet |
| T23 | Set-piece library + assembler + ramps in any direction | `src/world/setpieces/**`, `src/world/assemble.js`, `src/world/collision.js`, `src/world/stage.js` | Opus (design-heavy) |
| T24 | Chunk streaming + `m2a-test.json` (5 segments) | `src/world/stage.js`, `src/world/chunks.js`, `src/main.js`, `public/stages/m2a-test.json` | Sonnet |
| T25 | Length-check bot test (Tester) | `tests/**` | Sonnet (tester) |
Each task: Tester runs after it; Commander reviews; one task at a time.

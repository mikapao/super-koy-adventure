# Design - M2b Magical Forest

Status: **Draft** (2026-12-03). Plan: `team/01_plan.md` (revision 1 + "M2b decisions").
Branch `milestone/m2b-forest` (cut from `milestone/m2a-systems`). Earlier designs: `team/archive/`.
Goal: the real magical forest, >= 10 minutes (5 checkpoints, >= 2 min each at full sprint), built from
set pieces, in the forest palette, with enemies, animals, decor, gems, sound and mist.

## Look and feel
- Palette: `THEMES.forest` (Polybius + Fizzy Drink accents). Soft **mint mist** from ~40 m to ~110 m
  (theme `fog`), matching the chunk streaming range so nothing pops in.
- Calm rules: no flashing, gentle feedback, no score/timer on screen.
- Low-poly, flat-shaded, built in code (like Mikoy); instanced where repeated.

## Sound (soft magical chimes)
`src/audio/sfx.js`: Web Audio synthesis, no files. Sounds: jump (soft rising chime), land (soft pop),
shot (sparkle), enemy hit (bell tick), enemy poof (bell + sparkle), gem (bright bell), checkpoint
(two-note chime), hurt (low soft "boop"), stage clear (short 4-note arpeggio), button (soft tick).
Master volume low (0.4); starts after the first user tap (browser rule). Mute toggle on the pause menu.

## Gems
Drawn from `gemDefs` (crystal shape, Fizzy Drink pink, slow spin + bob, lifted 0.8 m). Touch = collect
(sparkle + chime). Count shown **only** on the stage-clear screen ("You found 12 of 20 gems!") and saved
as best-per-stage in progress. Gems in side paths and nooks.

## New set pieces
- `movingPlatform`: a leaf/log platform sliding back and forth across a gap (period 4-6 s, speed <= 1.5 m/s,
  pauses 0.8 s at each end). Carries Mikoy. Safe-ground `onMoving` = true while standing on it.
- `rollingLane`: a lane where slow rolling acorns/logs (<= 3 m/s) come down the path one at a time with a
  1.5 s visual warning (shake + wobble at the top). Jump over or shoot (1 hit). Touch = -1 heart.
- `gemSidePath`: an optional short detour (10-25 m) off the main path with 2-4 gems, rejoining it.
Moving parts need time-based collision (`world` gains dynamic pieces) and pure logic in `src/logic/`.

## Forest enemies (all walkers, 3 looks)
Same patrol/wobble/hop behaviour as now (`enemy.js`), three original designs and sizes, all 1-2 hits:
1. **Grumpy mushroom** (medium, 2 hits) - red-capped walker with a frown.
2. **Pebble sprout** (small, 1 hit) - round stone with a leaf sprout on top.
3. **Mossy stump** (large, 2 hits, slower) - tree stump with moss and tiny feet.
Stage enemy defs gain `kind: "mushroom" | "sprout" | "stump"`.

## Animals (decorative, never in the way)
Bunnies (hop in clearings), fawn (stands/grazes beside the path, turns head), owls (on branches,
turn heads), butterflies (flutter near flowers), fireflies (slow glowing dots, at most a few dozen,
mostly in shaded areas). No collision with Mikoy; never on the path; stream with chunks.

## Decor
Giant trees (trunk + layered faceted canopy, some with glowing leaf tips), glowing mushroom clusters,
crystal flowers (faceted petals, Fizzy Drink pinks). Placed beside the path by a pure scatter function
(seeded, deterministic), never on walkable path area; instanced per chunk.

## The forest stage
`public/stages/forest.json` becomes the real stage (the M1 grey box is kept as `forest-greybox.json`).
5 checkpoints; each segment mixes straight runs, gaps, stepping stones, bends, ramps, moving platforms,
rolling lanes, enemy clearings, gem side paths and nooks; ~20-30 gems; 3 enemy kinds; animals and decor
throughout. Must pass `tests/stage-length.test.mjs` (>= 120 s per segment) and walk/sprint bots with no
falls. Performance target: >= 30 fps on the S23+ (`?stats`).

## Task list
| Task | What | Main files | Model |
|---|---|---|---|
| T26 | Sound effects (chimes) + mint mist | `src/audio/sfx.js`, `src/world/themes.js`, `src/world/stage.js`, `src/ui/hud.js`, `src/main.js` | Sonnet |
| T27 | Gems: draw, collect, count on stage clear, save best | `src/actors/gems.js`, `src/logic/progress.js`, `src/ui/stageClear.js`, `src/main.js` | Sonnet |
| T28 | Moving platforms + rolling lanes + gem side paths | `src/world/setpieces/**`, `src/world/collision.js`, `src/logic/movers.js`, `src/actors/hazards.js`, `src/main.js` | Opus |
| T29 | 3 forest enemy looks | `src/actors/enemyBlob.js` -> `src/actors/enemies/**`, `src/main.js` | Opus |
| T30 | Forest animals | `src/actors/animals/**`, `src/main.js`, `src/world/stage.js` | Sonnet |
| T31 | Forest decor + scatter | `src/world/decor/**`, `src/world/chunks.js`, `src/world/stage.js` | Opus |
| T32 | Build the real >= 10-minute forest | `public/stages/forest.json`, `public/stages/forest-greybox.json` | Opus |
Tester after each task; Commander review; one task at a time; screenshots for anything visual.

## Addendum (2026-12-04): natural path v2 (owner decisions part 2)
**Path model.** Main path sections become **ribbons**: a smooth centreline (dense samples), a width, and an
elevation along the centreline that changes smoothly (max slope ~0.3, eased in/out; no square steps).
Bends are **arcs** (radius >= 6 m, any angle) so yaw is continuous, not quarter turns. Gaps are breaks
between ribbons. Stepping stones become round/irregular stone discs; moving platforms and rolling lanes
work at any yaw. Old box/ramp pieces stay supported (proto/forest-greybox and tests).
**Collision v2** (`collision.js`, pure): ribbon floors (height = centreline elevation at the closest point,
walkable while lateral distance <= half width), oriented boxes, discs; ribbon edges act as invisible walls
unless the edge is marked open (gaps, side-path openings); `distanceToEdge` for all of them.
**Look.** Ribbon mesh with a procedural **earth & grass** texture (worn earth in the middle, grass and moss
toward the edges, UVs along the length). **Natural edging** placed along closed edges: mossy logs, roots,
rocks, low hedges (3D near, from the T31 model set). Ground/banks (T31b) follow the ribbon edges smoothly.
**Enemies.** All 3 kinds mixed in clearings, plus roadside patrols on wider stretches; target ~8-12 enemies
per checkpoint segment (gentle spacing, never two telegraphs at once near a jump).

| Task | What | Model |
|---|---|---|
| T33 | Collision v2: ribbons (curved, smooth elevation), oriented boxes, discs, edge walls | Opus |
| T34 | Set pieces + assembler v2: arc bends, smooth slopes, stones as discs, movers at any yaw; migrate demo stages | Opus |
| T35 | Ribbon rendering with earth & grass texture; natural edging; ground follows ribbons; remove cyan walls | Opus |
| T36 | More enemies: mixed kinds in clearings, roadside patrols, density; lock marker follows enemy height | Sonnet |
| T32 | The real >= 10-minute forest (after T33-T36) | Opus |

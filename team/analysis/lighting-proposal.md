# Proposal: natural lighting and shadows (map + Mikoy)

Owner request 2026-12-04: "think of a way to put natural lighting & shadow effect to the map & character".
Constraint: must run well on a phone (S23+ today, mid-range later, iPhone web later), stay calm (no flashing),
and keep the flat-shaded low-poly look. Commander proposal, for owner approval before building.

## Today
One directional "sun" + one soft back/rim light; flat vertex colours; a round blob shadow under Mikoy;
no real shadows; trees and props are unlit by each other; mist fades the distance.

## Building blocks (cheap -> expensive)
| # | Effect | How | Phone cost | Look gain |
|---|---|---|---|---|
| A | **Sky + ground ambient** | Hemispheric light: mint sky colour from above, warm moss bounce from below, replaces the flat ambient | ~0 | Soft, natural base light |
| B | **Baked ambient occlusion** | Darken vertex colours where things meet: tree bases, under canopies, inside banks, trail edges, under bridges; done once when chunks are built | ~0 at runtime | Big: objects sit on the ground, depth |
| C | **Painted canopy shadows on the ground** | Soft dark blotches painted into the ground/trail textures (T37) under every tree, from the same scatter data | ~0 | Feels like shade under trees |
| D | **Dappled sunlight** | A slowly drifting "leaf light" pattern (light-cookie texture) multiplied onto the trail and ground near Mikoy | Low (one extra texture lookup) | Magical forest feel |
| E | **Real-time shadows for characters** | One shadow map (1024) that only covers ~15 m around Mikoy: Mikoy, enemies, animals and the nearest trees cast soft shadows on the trail; replaces the blob shadow up close (keep blob as low-quality fallback) | Medium (one extra render pass of a few meshes) | Mikoy and enemies clearly grounded, shadows move with the sun |
| F | **Light shafts** | A few soft, slowly fading "god ray" billboard beams in glades | Low | Atmosphere; calm if slow and faint |
| G | **Sun position + warm/cool tint** | Sun a bit lower and warmer (late morning), cooler mist in the distance; per-stage values in the theme | ~0 | Natural colour depth |
| H | Full scene shadow maps / SSAO / bloom | Engine post-effects | High on phones | Not recommended |

## Recommendation
Do **A + B + C + G** first (almost free, biggest gain), then **E** (character/enemy shadows near Mikoy with a
quality switch that falls back to the blob shadow on slow phones), then **D + F** as gentle extras.
Skip H. Add a "Graphics: High / Low" toggle in the pause menu (Low = no real-time shadows, no dappled light).

## Tasks (after T37-T41)
| Task | What | Model |
|---|---|---|
| T42 | A + G: hemispheric light, sun angle/warmth per theme, tuned for the forest | Sonnet |
| T43 | B + C: baked AO in vertex colours for decor, banks, trail edges; painted canopy shade on ground/trail | Opus |
| T44 | E: near shadow map for Mikoy, enemies, animals, nearest trees; blob fallback; Graphics High/Low toggle | Opus |
| T45 | D + F: dappled leaf light near Mikoy, faint light shafts in glades | Sonnet |
Each with before/after screenshots and `?stats` (draw calls, fps on the S23+ when possible).

## Owner decision (2026-12-04)
**Approved: phased, phone-friendly** (A+B+C+G, then E with a High/Low graphics switch, then D+F). Tasks T42-T45 after T37-T41.

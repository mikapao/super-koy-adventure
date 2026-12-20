# Dessert Town (Stage 3): environment build plan

Status: **approved by the owner 2026-12-19** ("Ok, but make sure the mentioned mechanisms to get to upper tiers should be designed as cute & thematic as possible, especially ladders/staircases/escalators/elevators"). Written 2026-12-19 by the Commander. The 5 defaults below were accepted with the plan.

## Owner decisions (2026-12-19)
- **Hub scale (after T133):** the hub is **2× wider** than the flow map drawing: Tier 1 r 32, Tier 2 r 20, Tier 3 r 12. Heights stay at Y 0 / +12 / +28. The flow map stays a schematic for layout and order; the hub numbers live in `public/stages/candy.json` (T133b). The NPC TDD's `HUB` constants and patrol routes (§11.4-11.5) must be re-run at this scale when the NPCs are built.
- **Structure:** the 3-tier hub is one area (village tech, turnable 3/4 camera). Each spoke gate loads that spoke as its own linear run (forest/snow tech, follow camera). The end of a spoke returns Mikoy to the hub at that spoke's gate.
- **Scope of this milestone:** a walkable world first. It includes the hub tiers and all 5 spokes playable end to end, biome dressing, floor bits, checkpoints, sugar drops, key spots, light and fog. There are **no NPCs and no enemies**. Puzzle mechanics are static stand-ins and are built in a later milestone.
- **Order:** the hub first, then spokes 1 → 5.
- **Naming:** menus and story say **"Dessert Town"**. The save id stays `candy`.
- **NPC TDD defaults accepted:** JavaScript + JSDoc, TransformNode rig, reuse of the blob-shadow material. The NPCs are built after this milestone.

## References (master)
- **Flow:** `team/plans/dessert-town-flow-map.html` (v3). It defines the tiers at Y 0 / +12 / +28, the 5 spokes with A/B/C beats, the checkpoints, the 27-minute main path, the south portal and the entry bridge.
- **Biomes:** `team/plans/dessert-world-biome-list.html` (v5). It covers the 5 sub-zones, the 10-mesh kit, the palettes with surface share, the floor bits, the candy canes, sundaes and cones, and the fluid and spin loops.
- **Code map:** `team/analysis/dessert-map.md`. It covers reuse points, the `main.js` places tied to the village, the save whitelist, and phone budgets.

## Spoke maps (approved 2026-12-20)
Top and side views of the 5 spoke runs: `team/plans/dessert-spoke-maps.html` (artifact https://claude.ai/artifact/NgXUTaiW6cPawWeMFz6Tjw). Approved by the owner 2026-12-20 after one revision ("less straight path": gentle S-bends on runs of 20 m or more). T136-T140 follow these paths, heights, stations, checkpoints and key spots.

## The journey
| Part | Biome sheet row | Flow beats (A teach → B twist → C test) | Main path | Checkpoint |
| :--- | :--- | :--- | ---: | :--- |
| **Hub** (Tier 1 Wafer Courtyard, Tier 2 Frosting Terrace, Tier 3 Cherry Summit) | Row 1: Wafer Plains / Grand Sundae Plaza | Entry bridge from the south portal, bounce pad + drawbridge to Tier 2, wafer elevator to Tier 3 | 3.0 min | CP HUB, CP T2 (spawn spots) |
| **Spoke 1** Caramel Riverbank (Tier 1, west) | Row 2 | A raft crossing · B 2-plate floodgate + debris · C 90° grotto climb | 4.0 min | CP1 |
| **Spoke 2** Marshmallow Meadow (Tier 1, east) | Row 3 (+ tall candy canes) | A bounce warm-up · B 3 jelly lanterns (islands) · C ice-cream spire | 4.0 min | CP2 |
| **Spoke 3** Cupcake Cliffs (Tier 2) | Row 4 (+ sundaes and cones) | A wrapper cave · B switchbacks + valve · C updraft summit | 4.5 min | CP3 |
| **Spoke 4** Crumbly Biscuit Ruins (Tier 2) | Row 5 | A entry timing · B 3 seal switches · C collapse escape | 4.5 min | CP4 |
| **Spoke 5** Candy Cane Sky-Bridge (Tier 3) | Row 5 (sky-bridge) | A gate · B crosswind · C arena deck (empty in this milestone) | 3.5 min | CP5-A, CP5-B, CP BOSS |

In this milestone:
- The beats that need moving puzzle parts are **stand-ins** that can be walked:
  - rafts are moving platforms (these already work);
  - the floodgate, seals and valve are open static gates;
  - the collapse tiles are solid tiles;
  - the updraft is replaced by stepped ledges;
  - the pinwheels and the crosswind decor spin as decoration only.
- The crosswind reuses `windBridge`, which already works.
- The bounce pad and the elevator are needed to walk the hub, so they get minimal working versions.
- Key gating (2 keys → Tier 2, 4 keys → Tier 3, 5 keys → boss) is **recorded but not enforced yet**. All hub links are open.

## Defaults for the code-map questions (approve or change)
1. The hub gets its own `kind: "hub"` instead of `"area"`, so none of the village-only code paths in `main.js` run for it.
2. Leaving a spoke through its end gate returns to the hub at that spoke's gate, with a short "Key N found!" banner and no Stage Clear screen. Only the final boss gate (a later milestone) calls `completeStage("candy")`.
3. The game keeps **one** saved checkpoint, as now. Continue returns to the last checkpoint Mikoy touched, in a spoke or the hub.
4. The Stages panel's Dessert Town row gets **Hub** and **Spoke 1–5** buttons, plus the checkpoint buttons of each spoke. The dev panel can jump to every spoke.
5. The `candy-intro` story plays on the first entry only. Spoke gates play no story.

## Ways up and down: cute, thematic design spec (owner 2026-12-19)
Every way to change height is a **toy-like dessert machine or a dessert-made stair**. No plain ramps, no grey boxes, no generic lifts. Each one has an obvious "ride me" look, a soft idle wobble or spin, and a happy little sound when it is used. All are built from the 10-mesh kit, use flat vertex colours, and show a visible affordance from 15 m away.

| Link | Where (flow map) | Design | How it plays |
| :--- | :--- | :--- | :--- |
| **Jelly Bounce Drum** (Tier 1 → drawbridge) | Pad at (−6.2, −12.2), Tier 1 | A fat **gummy drum**: a lime gumdrop base (10-sided) with a wobbly magenta jelly top, a ring of 8 mini marshmallow bumpers and 2 up-chevrons floating above. Idle: the jelly top breathes (scale y 0.97 ↔ 1.03). | Step on it. The drum squashes (y 0.7), then springs. Mikoy is carried on a fixed, guaranteed arc (about 1.1 s, no input needed, collision off) that lands 0.6 m up the drawbridge deck from its lower end, which is 10 m up. Sound: "boing". |
| **Chocolate-Bar Drawbridge** (to Tier 2 at +12) | From its lower end above the drum (y 10.0) up to the Tier 2 rim (y 12.0), 2.8 m wide, slope about 25°. The flow map's 7.2 m lower end is raised to 10 m so the deck is not a 50° wall. | A **segmented chocolate bar** deck (the squares show as a vertex-colour grid) hung on two **licorice rope chains** from two **gumdrop towers** with cherry finials on the Tier 2 rim. Wafer-stick side rails. | A walkable ramp. Later (key gating): raised until 2 keys, then it lowers with a chain rattle. |
| **Sundae Lift** (Tier 2 ↔ Tier 3) | Shaft at (6.9, −2.2), y 12 → 29 | The shaft is an open **lattice of crossed wafer sticks** with a candy-cane spiral rail and **cookie cog wheels** at the top. The cabin is a giant **sundae glass cup** (frosted pink-and-cream pleats, the floor is a whipped-cream disc), roofed by an upside-down scoop with a cherry on top. A small bell hangs inside. | Stand in the cup for 0.6 s and the bell dings. The cup rises with a gentle bob (about 4 s), the cogs turn and the rail spiral scrolls. At the top she steps out onto Tier 3. Standing in it at the top sends it back down. Later: needs 4 keys. |
| **Syrup Spiral Slide** (Tier 2 → Tier 1, way down) | Starts at the Tier 2 rim at bearing −60°, then spirals ¾ turn counter-clockwise around the **outside of the Tier 2 cake drum** (chute between r 9.7 and 11.1) and runs out onto Tier 1 at bearing 210° | A **strawberry-syrup chute** with scalloped frosting edges, hugging the cake drum and held by **candy-cane posts**. A **sugar-cone canopy** with a scoop and sprinkle cap marks the top. The drum wall keeps the Tier 1 walkway (r > 11.1) free. | Interact at the canopy for an automatic slide down (sled sit pose, about 5 s, a wiggle and a "wheee"). It only goes down, so it never bypasses the key gates, and it passes well below the drawbridge. |
| **Macaron Stairs** (small heights everywhere) | Portal pad (−2.5) up to the bridge, the courtyard rim, the pedestal plinths | Steps made of **stacked macarons** (shell / cream / shell, pastel colours cycling pink → pistachio → lemon), a little wider than deep. | Normal stairs: each step ≤ 0.25 m, walked with no jump. |
| **Rock-Candy Crystal Steps** | Spoke 1 C, the 90° grotto climb | Steps cut from **faceted rock-candy crystals** (amber and clear-tinted vertex colours) set into the caramel cliff, with caramel drips under each tread. | Walkable switchback stairs. |
| **Scoop Spiral Stair** | Spoke 2 C, the ice-cream spire | A **spiral of ice-cream scoops** (each tread a flattened scoop, colours cycling) winding around a giant cone, with a cherry on top at the end. | Walkable spiral stair, about 0.3 m per tread. |
| **Piped-Frosting Switchbacks** | Spoke 3 B | Ramps that look like **piped frosting ribbons** (scalloped edges) with **wafer-stick railings** and sprinkle dots. | The existing `switchback` set piece, re-skinned. |
| **Wafer Escalator** | Spoke 3 C (stand-in for the later updraft) | A **rolling escalator of wafer slabs** climbing the cupcake summit, with chocolate side panels and candy-cane handrails. | Moving steps built from the existing moving-platform movers. Riding it is optional, because the steps also work as plain stairs. |
| **Licorice Rope Ladders** | Decor only, on the Sky-Bridge pillars and the gumdrop towers | Black-and-red **licorice ropes** with pretzel rungs. | **Not climbable in this milestone.** The game has no climbing animation, so climbable ladders would be a separate task (a climb pose + ladder logic). |

Rules for all of them:
- **Gentle and safe:** no timers, and no falling off a ride. Bounce and slide arcs are scripted and always land safely.
- **Readable:** every ride shows a soft idle motion (wobble, spin or bob) and a sound.
- **Budget:** each machine ≤ 1,500 tris. The lift and the slide together ≤ 3,000.
- **No new material:** all of them use the dessert kit material (§ Budgets and rules).

## Tasks (one Coder run each; the Tester runs after each)
| Task | What | Done when |
| :--- | :--- | :--- |
| **T133 Hub greybox** | New `kind: "hub"`. Pure builder `src/world/dessert/hubPlan.js`: 3 tier prisms, walkable ring edges, the south portal pad, the humped waffle entry bridge over the chocolate stream, the welcome arch, the tier links from the design spec above in their **final shapes** (Jelly Bounce Drum, Chocolate-Bar Drawbridge, Sundae Lift, Syrup Spiral Slide, Macaron Stairs), with working rides, 5 spoke gates with spawn spots, the key pedestals, clamp, `killY` + safe ground. Greybox meshes, area camera tuned for the 12 m tiers. `public/stages/candy.json`. Rename the display name to "Dessert Town". | `?stage=candy` loads. Mikoy can walk from the portal over the bridge, bounce to Tier 2 and ride to Tier 3, and reach all 5 gates. Hub ≤ 30,000 tris (test). `npm test` + build pass. |
| **T134 Dessert kit + hub dressing** | `matDessertOpaque` (vertex colour) + `matDessertGlaze`, each with `seeThrough` at creation and warmed. Pure geometry for the 10 base meshes. Floor bits (sprinkles, crumbs, mini mallows) on the tier floors. Row 1 props: checker wafer floor, swirl lollipop trees (spin loop), step and border blocks, the sundae fountain (syrup + ripple loop). Pastel dusk sky, fog and light. Biome palette for Tier 2 (frosting terrace) and Tier 3 (cherry summit). | The hub matches biome row 1 and the flow map's tier colours. 0 shader compiles in play. Hub still ≤ 30,000 tris. Owner screenshot check. |
| **T135 Spoke framework** | Spoke files `public/stages/candy-s1…s5.json` (`returnTo`). Hub gate trigger → `startStage("candy-sN")`. A `spawnAt` option. The spoke end gate returns to the hub. Progress: spoke ids whitelisted (`STAGE_ORDER` unchanged), a saved `dessert.keys[5]` field, the key pickup at each spoke end, a banner. Continue, the Stages panel and the dev panel get spoke buttons. Intro story on the first visit only. A `dessert` theme branch for decor. | A greybox spoke round trip works: hub → spoke → key → hub at the same gate. Save and Continue work. Tests for progress, keys and the gate trigger. |
| **T136 Spoke 1 Caramel Riverbank** | Section run with the 3 beats. Caramel river planes with a looping UV flow, rafts (moving platforms), a static open floodgate, the grotto climb north. Row 2 kit, crumbs on the banks, about 14 sugar drops, CP1. | Playable end to end in about 4 min. Looks like row 2. Budgets and 0 compiles. |
| **T137 Spoke 2 Marshmallow Meadow** | Bounce pads (reuse the T133 pad), lantern islands, the ice-cream spire. Row 3 kit: mini mallows, sprinkles, tall candy canes, jelly cubes. CP2 + drops. | Same checks as T136. |
| **T138 Spoke 3 Cupcake Cliffs** | Wrapper cave, `switchback` climb, static valve, stepped "updraft" summit. Row 4 kit: sponge tiers, frosting drips with sprinkles, wafer ledges, sundaes and cones. CP3 + drops. | Same checks as T136. |
| **T139 Spoke 4 Crumbly Biscuit Ruins** | Entry passage, sunken cookie courtyard with 3 static seal plinths, solid "collapse" tiles with the 90° right turn, the Key 4 platform, the chocolate-bar bridge. Row 5 kit with pinwheels spinning as decor. CP4 + drops. | Same checks as T136. |
| **T140 Spoke 5 Sky-Bridge** | Decks A–C high over a cloud floor, the patrol gate (static), crosswind with `windBridge`, the empty arena deck with its 3 phase pads marked, CP5-A, CP5-B and CP BOSS. Row 5 sky-bridge kit. | Same checks as T136. |
| **T141 Phone pass** | Budgets for the hub and every spoke. A load-loop test (hub ↔ spokes ×10: no leaks, 0 compiles). Owner phone check in portrait and landscape. | `npm test`, `npm run test:stages` and the build pass. The owner signs off on a phone. |

Later milestones (not this one): working puzzle mechanics (floodgate plates, seals, valve, collapse timing, updraft, key gating), sugar-drop tuning, enemies, the 5 hub NPCs (`team/plans/dessert-town-npc-tdd.md`), and the boss.

## Budgets and rules
- **Hub:** ≤ 30,000 tris, drawn whole.
- **Spokes:** existing chunk streaming (40 m chunks), with the decor cell budget like Snow Mountain.
- **Materials:** never cloned. Each new material gets `seeThrough` at creation and is warmed before play. 0 shader compiles in play (`team/reports/T49-shots/tools/drive.mjs`).
- **Look:** flat-diffuse vertex colours, hard facets, no PBR, no normal maps. Fluid and spin loops are cheap UV or transform loops.
- **Calm for a 7-year-old:** no timers, no game over, gentle feedback.

# Dessert Town (Stage 3): environment build plan

Status: **draft, waiting for owner approval (Gate 1)**. Written 2026-12-19 by the Commander.

## Owner decisions (2026-12-19)
- **Structure:** the 3-tier hub is one area (village tech, turnable 3/4 camera). Each spoke gate loads that spoke as its own linear run (forest/snow tech, follow camera). The end of a spoke returns Mikoy to the hub at that spoke's gate.
- **Scope of this milestone:** a walkable world first. It includes the hub tiers and all 5 spokes playable end to end, biome dressing, floor bits, checkpoints, sugar drops, key spots, light and fog. There are **no NPCs and no enemies**. Puzzle mechanics are static stand-ins and are built in a later milestone.
- **Order:** the hub first, then spokes 1 → 5.
- **Naming:** menus and story say **"Dessert Town"**. The save id stays `candy`.
- **NPC TDD defaults accepted:** JavaScript + JSDoc, TransformNode rig, reuse of the blob-shadow material. The NPCs are built after this milestone.

## References (master)
- **Flow:** `team/plans/dessert-town-flow-map.html` (v3). It defines the tiers at Y 0 / +12 / +28, the 5 spokes with A/B/C beats, the checkpoints, the 27-minute main path, the south portal and the entry bridge.
- **Biomes:** `team/plans/dessert-world-biome-list.html` (v5). It covers the 5 sub-zones, the 10-mesh kit, the palettes with surface share, the floor bits, the candy canes, sundaes and cones, and the fluid and spin loops.
- **Code map:** `team/analysis/dessert-map.md`. It covers reuse points, the `main.js` places tied to the village, the save whitelist, and phone budgets.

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

## Tasks (one Coder run each; the Tester runs after each)
| Task | What | Done when |
| :--- | :--- | :--- |
| **T133 Hub greybox** | New `kind: "hub"`. Pure builder `src/world/dessert/hubPlan.js`: 3 tier prisms, walkable ring edges, the south portal pad, the humped waffle entry bridge over the chocolate stream, the welcome arch, the bounce pad (launch → drawbridge deck → Tier 2), the drawbridge ramp, the elevator (moving platform Tier 2 → Tier 3), 5 spoke gates with spawn spots, the key pedestals, clamp, `killY` + safe ground. Greybox meshes, area camera tuned for the 12 m tiers. `public/stages/candy.json`. Rename the display name to "Dessert Town". | `?stage=candy` loads. Mikoy can walk from the portal over the bridge, bounce to Tier 2 and ride to Tier 3, and reach all 5 gates. Hub ≤ 30,000 tris (test). `npm test` + build pass. |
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

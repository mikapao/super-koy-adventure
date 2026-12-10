# V4 owner spec (verbatim, 2026-12-10; the "[span_n]" markers of the paste removed)
Reference image: `team/art/village-v4-ref.jpg` (the target look; its house count/positions are NOT the layout - our
layout from village.json stays).

# Task: Implement Snow Village V4 (Environment, River, Horizon, Perimeter Trees & Props)

Upgrade the Snow Village stage (`?stage=village`) from greybox perimeter/placeholders to final low-poly flat-shaded art matching `image_344588.jpg`, keeping total scene triangles `<= 55,000`, draw calls `< 100`, and strictly obeying all T48/T49 render rules (zero `.clone()` calls, `seeThrough` plugin on every lit material at creation, zero shader compiles after frame 1).

## 0. Camera Framing Adjustment (Fix Clock-Tower Clipping)
- In `src/logic/camera.js` (`areaCameraTarget`), adjust the elevated 3/4 village camera defaults to `distance: 8.5`, `height: 6.2` (with slightly higher look-at target `playerPos.y + 1.4`) so the full Town Hall clock face, spire, and distant Snow Mountain peak remain clearly visible in frame without clipping at the top edge.

## 1. Procedural Horizon Sky & Distant Mountain Ring (No External Textures)
- **Gradient Sky Dome (`r = 140 m`):** Build a pure procedural inverted hemisphere (`~250 tris`) centered on the village with vertex colors blending smoothly from pale ice-blue at the horizon (`#DDF2FF`) to crisp winter sky blue overhead (`#7AC5F8`), using `matVillageOpaque` (or a dedicated pre-warmed vertex-color sky material created before `warmShaders`).
- **Exponential Horizon Fog:** Enable `BABYLON.Scene.FOGMODE_EXP2` (`color: #DDF2FF`, `density: 0.0045`) so the outer terrain blends seamlessly into the sky dome.
- **3D Low-Poly Mountain Backdrop (`r = 95–125 m`, `~700 tris`):** Generate a closed ring of 28 overlapping faceted mountain prisms (`height: 18–38 m`) around the perimeter—slate-blue/lilac rock slopes (`#6B768A`) with snow-white peaks (`#F4F9FF`), placing one prominent extra-tall peak directly behind the North Gate (`angle = 0°`) to visually foreshadow the Snow Mountain stage.

## 2. Organic Winding River & Frosted Banks
- Replace the straight rectangular river strip with a subdivided sine-wave ribbon (`riverGeometry`, `x` from `-95 m` to `+95 m` in `3 m` steps, varying width `7–11 m`) following `z(x) = -38 + 4.5 * Math.sin(x * 0.09) + 2.0 * Math.cos(x * 0.21)` so it crosses perpendicularly under the South Entry Bridge at `x = 0, z = -38` without altering bridge collision.
- Vertex-color the center deep glacial teal (`#3E6E7C`) transitioning to frosted cyan shallows (`#9CC9D6`), flanked by raised (`y = -0.18 m`), irregular jagged snow-bank borders along both edges above the `y = -0.35 m` water surface.

## 3. Extended Snowfield & Sheltered Valley Cliffs (Eliminating the Grey Void)
- Expand the visual terrain mesh from `r = 33 m` out to `r = 135 m` while keeping the walkable ground collision `disc` strictly at `r = 32 m`.
- Outside `r = 34 m` (excluding the river channel and South Bridge approach), displace terrain vertices upward (`y = 0.5 m` to `6.5 m`) with seeded 2D noise.
- **Valley Rock Bluffs:** Add steep low-poly faceted grey rock cliff faces (`#6D7480` rock sides with `#F4F9FF` snow caps on top, matching `image_344588.jpg`) flanking the North Gate (`angles 300°–345°` and `15°–60°`) so the village sits inside a sheltered alpine basin.

## 4. Perimeter Palisade, Snowdrifts & Merged Snow Pines
- **Palisade + Snowbanks:** Replace the uniform brown perimeter wall panels with varied clusters of pointed timber stakes (`height: 1.8–2.4 m`, slight random tilt `±3°`), low stone wall sections, and mounded white snowdrifts banked along the base (`y = 0` to `0.9 m`).
- **3-Tier Low-Poly Snow Pines (`treeGeometry`, `~180 tris` per tree):** Three stacked octagonal cone tiers (`#2E4F4F` dark pine underneath, `#F4F9FF` drooping snow cap on top of each tier).
  - Place **18–22 pines** along and just outside the palisade (`r = 31.5–33.5 m`, skipping the South Bridge and North Gate gaps) to break up the circular wall silhouette.
  - Scatter **45–55 pines** across the outer snowfield and cliff terraces (`r = 38–85 m`).
  - **Merge all perimeter and outer pines into 1 single static mesh** (`~12,500 tris`, `1 draw call`).

## 5. Trodden Ground Paths & Interior Village Props (Replacing Placeholders)
- **Vertex-Painted Ground Pathways (`r <= 32 m`):** Blend compacted warm earth/cobble tones (`#9E958E`) into the `#F4F9FF` snow ground along: (a) South Bridge -> Central Plaza ring, (b) Central Plaza -> Town Hall steps, (c) Central Plaza -> North Gate arch, and (d) radial paths to each of the 5 house front stoops.
- **South Bridge & North Gate Arches:** Add a wooden post-and-beam entrance arch with a snow cap at the village end of the South Bridge (`z = -31 m`), and a stone/timber archway landmark at the North Gate (`z = +32 m`).
- **Replace Grey Placeholders & Scatter Interior Props (`~5,500 tris` total, merged into the 3 shared stage materials, keeping `>= 3.0 m` walkway clearance):**
  1. **Stone Village Well (`x: -3.5, z: -3`):** Circular masonry rim (`r = 1.0 m`), two timber posts, pitched snow-capped shingle roof, and suspended bucket.
  2. **Village Hearth (`x: 5.5, z: -2`):** Tapered stone chimney forge with glowing amber embers (`matVillageEmissive`), small anvil block, and stacked logs.
  3. **Wooden Street Lamps (6–8):** Timber posts with cross-arms and glowing amber lanterns (`matVillageEmissive`) around the plaza and bridge.
  4. **Cozy Village Details:** Stacked firewood piles tucked under house eaves, wooden barrels, snow-dusted benches, a directional wooden signpost near the bridge entrance, and 2–3 low-poly snowmen near the houses.

## 6. Verification & Render Compliance
- Keep total materials strictly to the pre-warmed shared stage materials (`matVillageOpaque`, `matVillageSnow`, `matVillageEmissive` + sky dome), all initialized before `warmShaders`.
- Run Node tests (`tests/area.test.js`) verifying `>= 3.0 m` walkway clearance around all new props and total triangle count `<= 55,000`.
- Capture headless Chrome screenshots (`?stage=village`) from bridge spawn, plaza, behind town hall, and elevated overview, confirming `0` post-start shader compiles and steady FPS on High and Low graphics presets.

# T91/T92 owner spec V4.2 (verbatim, 2026-12-10; "[span_n]" paste markers removed)
Reference image: `team/art/village-dusk-ref.jpg` (target dusk look; its HUD numbers are illustrative).

# Task: Snow Village V4.2 — Dusk Ambiance, River Overhaul, Dense Pine Forest & Cleanup

Update the Snow Village (`?stage=village`) to establish a cozy winter **dusk** atmosphere, overhaul the river surface into a continuous faceted glacial stream, surround the village with a dense alpine snow-pine forest, and fix the mountain/foreground geometry and shadow casters. Maintain `<= 54,000` total triangles and strict T48/T49 compliance (zero `.clone()` calls, `seeThrough` plugin on all lit materials at creation, zero post-start shader compiles).

## 1. Winter Dusk Lighting, Sky & Warm Light Pools
- **Twilight Sky Dome (`r = 140 m`):** Recolor sky dome vertex colors for dusk: deep twilight navy-indigo overhead (`#192542`), transitioning through dusky slate-violet (`#364970`) to a cool dusty blue-lavender horizon (`#687CA3`).
- **Dusk Fog & Scene Lights:**
  - Set `BABYLON.Scene.FOGMODE_EXP2` to `color: #56698F`, `density: 0.0052` so distant mountains and outer trees recede naturally into twilight haze.
  - Lower hemispheric/directional sunlight intensity (`~0.45–0.55`) and tint light cool moonlight blue (`#9BB6E8`, ground color `#3B4A6B`) so the snow reads as crisp twilight blue-white rather than blown-out midday white.
- **Boost Emissive Warmth & Baked Ground Glow:**
  - Increase `matVillageEmissive` intensity (`#FFB340`) on all cabin windows, Town Hall windows, street lanterns, and the outdoor hearth fire.
  - Bake soft, warm golden-amber radial light pools (`#D9A76A` blended smoothly into the `#8EA6CC` dusk snow) onto the ground vertices directly underneath each street lamp, on the bridge, in front of the Town Hall entrance, and around the outdoor hearth.

## 2. River Surface & Span Overhaul (Fixing Flat Stripes & Premature End)
- **Full-Valley Span (`x = -135 m` to `+135 m`):** Extend the river ribbon across the entire outer snowfield (`±135 m`) so it never terminates visibly in a pointed triangle inside the playable view.
- **Faceted Low-Poly Water/Ice Surface:**
  - Subdivide the river width into 6 strips (`1.5 m` longitudinal steps) with subtle random vertex height jitter (`±0.04 m`) and flat-shaded normals so light catches individual triangular water facets like low-poly glacial ice/water.
  - Replace the hard 3-band color stripes with a natural multi-tone gradient: deep twilight teal-navy in the center (`#24465C`), mid glacial blue (`#3A6A82`), and frosted ice-blue edges (`#7FA6BD`), bordered by irregular low-poly snow-capped river rocks (`y = -0.2 m` to `+0.3 m`).
  - Give `matVillageSnow` / river water a subtle cool specular highlight (`specularColor: #88B8E0`, `specularPower: 32`) so the dusk sky and lanterns glint across the faceted river surface.

## 3. Dense Surrounding Snow-Pine Forest (`~120–135` Merged Trees)
- **Lean 6-Sided Tree Geometry (`~115 tris` per tree):** Keep the 3-tier stacked cone silhouette (`#2E4F4F` dark pine underneath, `#F4F9FF` drooping snow cap on top of each tier) using 6-sided radial tiers so 130 trees cost only `~15,000 tris` total.
- **Three-Zone Forest Placement (Merged into 1 Single Static Mesh / 1 Draw Call):**
  1. **Palisade Huggers (`28–32` trees at `r = 31.5–34.5 m`):** Dense clusters hugging the entire perimeter wall (left, back/north, and right flanks), leaving clear gaps only at the South Bridge entrance (`angle = 180° ± 12°`) and North Gate (`angle = 0° ± 10°`).
  2. **Mid-Valley & Riverbank Woods (`55–65` trees at `r = 36–75 m`):** Natural multi-scale clusters (`scale: 0.85–1.35x`, varied yaw) flanking both sides of the winding river, lining the wooden paddock fences, and framing the foreground snowfield without blocking the camera's sightline to the bridge or Town Hall.
  3. **Hillside & Cliff-Base Pines (`35–40` trees at `r = 75–105 m`):** Scattered along the lower slopes and cliff terraces in front of the distant mountain ring to create a continuous forested valley backdrop.
- **Clearance Rules:** Exclude all trees from inside the village (`r < 31.5 m`), the river channel (`±5.5 m` from river centerline), and the South Bridge approach corridor (`|x| < 4.5 m` for `z < -31 m`).

## 4. Mountain Horizon & Foreground Bluff Cleanup
- **Remove Foreground Camera-Blocking Bluff:** Delete the oversized grey rock cliff in the south-east foreground (`z < -35 m, x > 25 m`) that obstructs the bottom-right corner of the camera view.
- **Natural Snow-Capped Alpine Peaks (`r = 100–135 m`):**
  - Remove the flat horizontal terrace step on the right-hand mountain.
  - Use irregular triangular ridge peaks (`height: 20–42 m`) with a jagged/diagonal snow-line transition (blending `#485673` twilight rock into `#B8CBE6` dusk snow based on both height and ridge normal) so peaks look crisp and organic.

## 5. Shadow Caster & Triangle Budget Enforcement
- Restrict `shadowGenerator` casters from `28` down to **`<= 8` meshes** (Town Hall, 5 Houses, Bridge Gate Arch, and the merged Pine Trees mesh) so frame time drops sharply.
- Verify total scene triangles are **`<= 54,000`** in `tests/area.test.js` and capture headless Chrome screenshots (`?stage=village`) from both bridge spawn and elevated overview to confirm the dusk lighting, glowing lamps, faceted river, and dense surrounding pine forest.

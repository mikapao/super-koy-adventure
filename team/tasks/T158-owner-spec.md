# T158 owner spec (verbatim, 2026-12-26)

Reference sheet: `team/art/puppupping-ref.jpg` ("MAGIC PUPPUPPING — 2.15M | 8-VIEW 3D TURNAROUND", 8 views + "PROP: CRESCENT MOON WAND", swatch bar).

Owner: "Lets prepare the 3d model for Magic Puppupping."

# OBJECTIVE
Build **1 standalone, game-ready, low-poly procedural 3D character using **Babylon.js** for **Magic Puppupping**, matching the attached 8-perspective orthographic turnaround reference sheet:
- **Character Height:** **`2.15 m`** total (acceptable in-game range: `2.0–2.3 m`), measured from bottom of peg legs (`y = 0.0`) to top of the giant twin hair buns.
- **Weapon Prop:** **Crescent Moon Wand** (replaces the candy shooter completely — do NOT model any candy shooter).

---

## 1. HARD TECHNICAL CONSTRAINTS
- **Triangle Budget:** STRICT **≤ 2,500 triangles total**, counting **ALL enabled meshes combined** (body + head + twin buns + bangs + outfit + collar + chest gem + Crescent Moon Wand). Target **`2,280 tris`** (body `~1,428` + wand `~852`), reserving `220 tris` headroom for silhouette polish. Never exceed 2,500 tris.
- **Coordinate System & Orientation (Babylon.js Left-Handed Y-Up):**
  - `1 unit = 1 meter`.
  - Peg leg tips sit flat on `y = 0.0` (`|minY| <= 0.005`), centered at `x = 0, z = 0`.
  - Character **faces `+Z`**. **`+X` is character's RIGHT**, **`-X` is character's LEFT**.
- **Visual Style — Retro PS2 Low-Poly (Matching Turnaround):**
  - Hard-edged flat facets: call `mesh.convertToFlatShadedMesh()` on all curved/organic geometry or write split-normal `VertexData` buffers.
  - **NO dark ink outlines:** The fine contour lines on the 2D sheet are orthographic aids only. Do **NOT** add `enableEdgesRendering()` or inverted-hull outlines.
  - **Matte / Tactile Surface Finish (Zero Plastic Gloss):** Use `BABYLON.StandardMaterial` with `specularColor = new BABYLON.Color3(0, 0, 0)` (or `PBRMaterial` with `metallic = 0`, `roughness = 0.94`, `environmentIntensity = 0.15`).
  - **Exception (Wand Crystal Orb only):** Give the pale lavender crystal orb inside the crescent moon a subtle matte emissive glow (`emissiveColor = new BABYLON.Color3(0.75, 0.55, 0.95)` at low intensity) — still zero glossy plastic reflection.
- **Rigging-Ready Neutral A-Pose Hierarchy:**
  - Root `TransformNode`: `boss_magic_puppupping_root`.
  - Arms angled `~25°–30°` downward/outward, hands empty in default A-pose.
  - Required pivot children: `torso_pivot`, `head_pivot`, `bun_R_pivot`, `bun_L_pivot`, `arm_R_pivot`, `arm_L_pivot`, `leg_R_pivot`, `leg_L_pivot`, and `prop_crescent_wand_root` (positioned separately beside the character in QA mode; attaches cleanly to hand socket in-game).
- **Mandatory Triangle & Grounding Validator (`auditCharacter`):**
  - Sum `mesh.getTotalIndices() / 3` across all enabled child meshes. Fail/throw if `totalTris > 2500`.
  - Compute combined world bounding box excluding standalone QA prop. Uniformly scale `boss_magic_puppupping_root` so height equals **`2.15 m ± 0.02 m`** (strictly inside `2.0–2.3 m`) and shift `position.y -= min.y` so peg legs rest cleanly on `y = 0.0`.

---

## 2. MANDATORY 4-PASS ITERATIVE BUILD PROTOCOL
Execute **all 4 passes sequentially** and log per-part triangle counts, total tris, height, and bounding box after **every** pass.

### Pass 1 — Massing Blockout & 8-View Metric Proportions
- Build low-poly base primitives only: oversized oblate head, twin giant spherical buns, plump pear-shaped body, stubby tapered peg legs, stubby arms, wand shaft + crescent arc + orb silhouette.
- Verify overall proportions against the `0.0M`, `1.0M`, `2.0M`, `2.5M` lines (`2.15 m` bun peak) across front, profile, and rear views.
- **Target checkpoint:** `~55%–65%` of budget (`1,375–1,625 tris`).

### Pass 2 — Secondary Forms, Costuming & Faceted Topology
- Upgrade blockout into custom faceted `VertexData` / extruded low-poly geometry:
  - Asymmetric layered front bangs (thick magenta-pink upper swoosh sweeping over electric violet-purple lower swoosh from viewer-left to viewer-right).
  - Jagged pointed charcoal jester collar ringing the neck.
  - Faceted crimson bodice transitioning cleanly into the dark charcoal lower body via a sharp jagged zigzag waist edge.
  - Extruded center-chest purple teardrop gem protruding cleanly in `RIGHT (90°)` / `LEFT (270°)` profiles.
  - Wand upgrades: spiraling dark burgundy ribbon wrap around shaft, bottom dark cap, spiky 8-point charcoal star collar, sculpted charcoal bow with knot/loops/tails, 3 stacked candy spheres, beveled crescent moon arc, faceted lavender crystal orb.
- Remove occluded interior caps/faces (e.g., bun bases buried inside scalp cap, hidden leg tops) and apply `convertToFlatShadedMesh()`.
- **Target checkpoint:** `~88%–95%` of budget, **strictly `<= 2,500 tris`**.

### Pass 3 — Color Palette & Procedural `DynamicTexture` Maps
- Apply matte colors matching the turnaround swatch bar:
  - Crimson Red `#D42A32` · Deep Burgundy `#6D1624` · Magenta-Pink `#EB5A9C` · Electric Violet `#7F4CE0`
  - Charcoal Black `#2E2B33` · Pale Peach Skin `#F6DDD0` · Sunny Yellow `#F4D565` · Sky Blue `#84C4E8`
  - Wand Gold `#EBC44C` · Glowing Lavender Orb `#CBA2F5`
- Paint crisp procedural `DynamicTexture` maps (`256×256` RGBA):
  - **Front Face Overlay / Mapped Head UVs:** Huge stylized eyes (dark burgundy winged eyeliner, magenta-burgundy iris, pink crescent highlight, crisp white catchlights), angled dark crimson teardrop brows, violet-purple downward-pointing triangle cheek marks under outer eye corners, cheeky slight smile line.
  - **Twin Buns UV Map:** Repeating flat dark burgundy heart and 5-pointed star motifs evenly distributed on front, sides, and back of both crimson faceted bun spheres (zero geometry bloat!).
  - **Arm Gradient Texture:** Pale pinkish-peach upper arm fading smoothly into dark charcoal-black dipped tips/paws.
  - **Lower Belly Accent Markings:** Crisp small vertical teardrop markings painted across the front dark charcoal belly using the accent palette (sky blue, sunny yellow, magenta-pink, electric violet).

### Pass 4 — 8-Perspective Orthographic Visual QA Audit & Fix Loop
- Render `Magic Puppupping` on an off-white unlit studio stage (`#F7F3EC`) with metric lines at `0.0M`, `1.0M`, `2.0M`, `2.5M` and inspect all **8 angles** (`0°`, `45°`, `90°`, `135°`, `180°`, `225°`, `270°`, `315°`) plus a dedicated `PROP: CRESCENT MOON WAND` callout.
- Verify every checklist item:
  - [ ] **Total tris ≤ 2,500** (character + Crescent Moon Wand combined)
  - [ ] **Height = 2.15 m ± 0.02 m** (within `2.0–2.3 m`), grounded at `y = 0.0`
  - [ ] **Clean 360° continuity:** Hearts & stars visible on rear buns, jagged collar & red-to-black waist zigzag wrap seamlessly around `135°`, `180°`, `225°` views
  - [ ] **Profile accuracy:** Sweeping bangs protrude correctly from forehead, chest gem protrudes from torso, buns sit symmetrically high on `90°` & `270°` silhouettes
  - [ ] **Wand complete & candy shooter omitted:** Spiral ribbon, black bow + star collar, 3 candy beads (violet bottom → pink middle → yellow top), golden crescent cradling glowing lavender orb
  - [ ] **Matte flat-shaded facets intact** (zero dark ink outlines, zero glossy plastic highlights)
- If any item fails, run refinement pass 4b/4c and re-audit until **100% pass**. Output a final Markdown per-part triangle breakdown table.

---

## 3. TARGET PER-PART TRIANGLE BUDGET (`2,280 / 2,500 tris`)

| Part Group | Mesh Breakdown | Target Tris |
|---|---|---:|
| **Head & Hair (`752`)** | Oblate chibi head (`10×8` faceted spheroid) | 140 |
| | Crimson scalp hair shell | 116 |
| | Giant twin hair buns (`2 × 12×8` faceted spheres) | 336 |
| | Layered sweeping front bangs (magenta upper + violet lower wedges) | 160 |
| **Body & Outfit (`676`)** | Jagged charcoal pointed jester collar | 96 |
| | Crimson upper bodice w/ jagged zigzag lower hem | 140 |
| | Center-chest extruded violet teardrop gem | 40 |
| | Charcoal lower belly/hips + stubby tapered peg legs | 240 |
| | Stubby tapered arms w/ rounded paws (`2 × 8-seg`) | 160 |
| **Crescent Moon Wand (`852`)** | Crimson shaft (`8-seg`) + dark bottom cap | 72 |
| | Spiraling dark burgundy ribbon strip | 160 |
| | Spiky 8-point charcoal star collar | 48 |
| | Sculpted charcoal ribbon bow (knot + 2 loops + 2 tails) | 116 |
| | 3 stacked candy bead spheres (violet, pink, yellow) | 192 |
| | Golden beveled crescent moon head (`12-seg` curved C-arc) | 184 |
| | Faceted lavender crystal orb (`10×6` / icosahedron) | 80 |
| **TOTAL** | **Character (`1,428`) + Wand (`852`)** | **2,280** *(220 headroom)* |

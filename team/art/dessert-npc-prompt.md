# Dessert Town residents — owner build prompt (2026-12-25, verbatim)

Reference sheets: `team/art/dessert-npc-baker-sheet.jpg`, `-guard-sheet.jpg`, `-messenger-sheet.jpg`, `-elder-sheet.jpg`, `-child-sheet.jpg`.
How this prompt maps onto the repo (materials, rig, draw calls): see `team/tasks/T150.md` "Repo adaptations".

---

# ROLE & OBJECTIVE
You are a senior Technical 3D Artist and Babylon.js engineer. Build **5 standalone, game-ready, low-poly procedural 3D character modules** in TypeScript/JavaScript using **Babylon.js** matching the attached orthographic turnaround reference sheets:
1. `GingerbreadBaker` (`1.32 m` total height)
2. `MarshmallowGuard` (`1.45 m` total height)
3. `FrostingMessenger` (`1.28 m` total height)
4. `WaferElder` (`1.20 m` body/head reference, `~1.50 m` total height to cherry stem peak)
5. `MacaronChild` (`1.00 m` total height to top of pom-pom)

Deliver **one factory function per character** (e.g. `createGingerbreadBaker(scene): CharacterBuildResult`) returning `{ root, pivots, propRoot, triangleCount, boundingBox, qaReport }`.

---

## 1. HARD TECHNICAL CONSTRAINTS
- **Triangle Budget:** STRICT **≤ 1,300 triangles per character**, counting **ALL meshes combined** (body + head + hair/hat + outfit + armor/accessories + associated prop). Target **1,120–1,250 tris** to preserve optimization headroom. Never exceed 1,300 tris.
- **Coordinate System & Orientation (Babylon.js Left-Handed Y-Up):**
  - `1 unit = 1 meter`.
  - Character feet sit strictly flat on `y = 0.0` (`|minY| <= 0.005`), centered at `x = 0, z = 0`.
  - Character **faces `+Z`**. Therefore: **`+X` is character's RIGHT**, **`-X` is character's LEFT**.
    - Front orthographic camera sits at `(0, h/2, +4)` looking at `(0, h/2, 0)` (viewer left = `+X`, viewer right = `-X`).
    - Back orthographic camera sits at `(0, h/2, -4)` looking at `(0, h/2, 0)` (viewer left = `-X`, viewer right = `+X`).
- **Visual Style — Retro PS2 Low-Poly (Matching Turnarounds):**
  - Crisp hard-edged facets: call `mesh.convertToFlatShadedMesh()` on all curved/organic geometry or construct explicit split-normal `VertexData` buffers.
  - **NO dark ink outlines:** The contour lines on the 2D turnaround sheets are for orthographic readability only. Do **NOT** add `enableEdgesRendering()` or inverted-hull black outline meshes.
  - **Matte / Tactile Surface Finish (Zero Plastic Gloss):** Use `BABYLON.StandardMaterial` with `specularColor = new BABYLON.Color3(0, 0, 0)` (or `PBRMaterial` with `metallic = 0`, `roughness = 0.94`, `environmentIntensity = 0.15`).
  - Use small procedural `BABYLON.DynamicTexture`s (`128×128` or `256×256`) for embossed wafer grids, subtle baked cookie/cloth speckle, facial features (vertical dot eyes, brows, blush, mouth), and flat graphic emblems (e.g., skeleton key on Elder's stole) instead of burning triangles on micro-geometry.
- **Rigging-Ready Neutral A-Pose:**
  - Parent every character under a `TransformNode` named `npc_<snake_name>_root`.
  - Arms angled `~20°–25°` downward/outward from torso, hands empty in default A-pose so side armor/aprons/straps remain unobstructed.
  - Required child pivot nodes: `torso_pivot`, `head_pivot`, `arm_R_pivot`, `arm_L_pivot`, `leg_R_pivot`, `leg_L_pivot`, `prop_<item>_root` (parented to `npc_<snake_name>_root` or toggled off-hand slot so props render clearly side-by-side in QA mode and attach cleanly to hand sockets in-game).
- **Mandatory Triangle & Grounding Validator:**
  Implement and call `auditCharacter(root, targetHeight, maxTris = 1300)`:
  - Sum `mesh.getTotalIndices() / 3` across all `root.getChildMeshes(false)` (`mesh.isEnabled()` true).
  - Throw/fail the pass if `totalTris > 1300`.
  - Compute combined world bounding box (`min.y`, `max.y`, `height = max.y - min.y`). Normalize uniform root scale so `height` matches `targetHeight ± 0.01 m` and shift `root.position.y -= min.y` so feet rest cleanly at `y = 0.0`.
  - Ensure outward winding (`mesh.computeWorldMatrix(true)` + verify no unintended negative scales).

---

## 2. MANDATORY 4-PASS ITERATIVE BUILD PROTOCOL
Execute **all 4 distinct passes sequentially** for **each character**. Log structured console output (triangle count per sub-part, total tris, height, bounding box) at the end of **every** pass. Do **NOT** skip straight to final code in a single dump.

### Pass 1 — Massing Blockout, Proportions & Metric Grid Verification
- Build low-poly base volumes only (head, torso, limbs, hat/helmet silhouette, prop silhouette) at exact turnaround proportions.
- Lock left/right/front/back hierarchy pivots (`+X` = right, `-X` = left, `+Z` = front).
- Verify silhouette alignment against `0.0M`, `0.5M`, `1.0M`, `1.5M` guide lines.
- **Target budget checkpoint:** `~55%–68%` of budget (`700–880 tris`). Freeze major ratios before moving on.

### Pass 2 — Secondary Forms, Costume Layering & Faceted Topology
- Replace rough blockout meshes with custom faceted `VertexData` / sculpted lathe / lofted / extruded low-poly geometry: scalloped cuffs, pleated toque lobes, flared skirts/coats/robes, curved helmet cheek flaps, segmented horsehair crest, layered pauldrons, bevelled apron bib/bow/pocket, parted hair bangs/tufts/pigtails, scalloped capelet, twisted pretzel staff coils, and folded pinwheel blades.
- Delete hidden interior caps/faces (e.g., underside of hat rims, occluded waist/neck faces inside torso) to protect the triangle budget.
- Apply `convertToFlatShadedMesh()` across faceted parts; apply clean UV unwrapping on wafer armor, cookie body, face front patch, and stole panel.
- **Target budget checkpoint:** `~90%–98%` of budget, **strictly `<= 1,300 tris`**.

### Pass 3 — Color Palette, Procedural `DynamicTexture` Maps & Facial Expression
- Apply exact matte materials matching each character's swatch palette below.
- Paint crisp procedural `DynamicTexture` maps:
  - **Face overlay plane or mapped front head UVs** (`256×256` RGBA): vertical oval dark eyes, angled brows, soft pink oval cheek blush, exact mouth expression (sad frown vs gentle smile) — zero high-poly eye spheres.
  - **Surface tactile maps** (`128×128`–`256×256`): baked gingerbread edges + subtle crumb noise, diagonal embossed waffle-grid diffuse + `bumpTexture` (`level: 0.35`) for Guard armor/shield and Elder wafer robe texture, candy-cane diagonal red-white spiral stripes for Guard halberd shaft, skeleton key emblem on Elder's stole, faint cloth/frosting matte grain.
- Confirm zero specular plastic glare and zero black contour outlines.

### Pass 4 — Multi-Angle Visual QA Turnaround Audit & Fix Loop
- Place each finished character + prop on a clean off-white unlit studio stage (`#F7F3EC`) with faint horizontal metric lines at `0.0M`, `0.5M`, `1.0M`, `1.5M` and render/capture 4 orthographic views (`FRONT`, `RIGHT`, `BACK`, `LEFT`) + 1 `PROP` view.
- Compare side-by-side against the attached turnaround sheet using this exact QA checklist:
  - [ ] **Total tris ≤ 1,300** (body + outfit + prop combined)
  - [ ] **Grounded** (`min.y === 0.0 ± 0.005`), height within `±0.01 m` of spec
  - [ ] **Silhouette & proportions** match all 4 orthographic views
  - [ ] **Back & side details verified** (crossed apron straps & bow, diagonal strap direction, scarf tail on right back, satchel on left hip, backpack straps, helmet flared neck guard)
  - [ ] **Prop silhouette, scale, and colors match**
  - [ ] **Matte flat-shaded facets intact** (zero dark ink outlines, zero glossy plastic highlights)
- If **ANY** item fails, execute an extra targeted refinement pass (Pass 4b / 4c) and re-audit until **100% pass**. Output a final Markdown QA summary table with exact per-part triangle counts before emitting the clean exported modules.

---

## 3. PER-CHARACTER PRECISION SPECIFICATIONS

### A. Gingerbread Baker — `1.32 m` Total Height (Target: `~1,138 tris` / Max `1,300`)
- **Proportions & Pose:** Chibi cookie proportions; big rounded head (`~0.38 m` tall), squat torso, short stout arms/legs, feet flat on `0.0 m`. Pleated baker toque top reaches **`1.32 m`**.
- **Palette (Hex):** Cookie Golden-Brown `#B8783E` · Cream Icing `#F7EFE2` · Dark Cocoa Baked Edges/Boots `#5E3924` · Coral-Red Apron `#DE6658` · Tan Rolling Pin Wood `#C99A63` · Blush `#E8928C`.
- **Per-Part Triangle Budget (`1,138 tris` total):**
  - Head (8×6 faceted oblate spheroid): `80`
  - Forehead piped icing swirl (extruded S-curl ribbon, 6-seg): `44`
  - Torso (8-seg tapered cylinder, 3 rings): `64`
  - Limbs (2 arms w/ stubby thumbs + 2 legs + 2 rounded dark cookie feet): `220`
  - Scalloped white icing cuffs (2 wrists + 2 ankles, wavy low-poly collars): `144`
  - Baker toque (10-seg ribbed vertical-band cylinder + puffy scalloped dome crown): `190`
  - Coral-red apron (front bib + curved skirt wrap + front pouch pocket + 2 stacked white icing buttons): `180`
  - Crossed rear apron straps (X-cross over back) + rear tied bow (2 loops + knot + 2 tails): `136`
  - **Prop (`rolling_pin`):** 8-seg tan wood cylinder + 2 tapered end handles + caps: `80`
- **DynamicTexture Details:** Darkened cocoa gradient rim around head/limb edges + fine baked speckle; front face texture with worried upward-tilted white icing eyebrows, dark vertical dot eyes, pink oval blush, small raised cookie button nose, downturned sad frown mouth.

### B. Marshmallow Guard — `1.45 m` Total Height (Target: `~1,232 tris` / Max `1,300`)
- **Proportions & Pose:** Tall cylindrical off-white marshmallow head with slightly rounded crown and flat sides; Roman helmet black plume crest reaches **`1.45 m`**.
- **Palette (Hex):** Off-White Marshmallow `#EFE9DF` · Golden Wafer Tan `#D9AA64` · Sage-Teal Helmet `#6D9C89` · Candy-Cane Red `#CE474A` · Dark Leather/Gloves/Boots `#523E35` · Charcoal Crest/Near-Black `#2C2C2E` · Brass Buckle `#C8A04C` · Blush `#E8A0A0`.
- **Per-Part Triangle Budget (`1,232 tris` total):**
  - Marshmallow head (10-seg cylinder, beveled top/bottom): `60`
  - Roman helmet (shell + brow rim + flared neck guard + 2 curved cheek flaps + central crest bracket): `200`
  - Curved dark charcoal segmented horsehair plume crest (7–8 wedge segments arching front-to-back): `96`
  - Embossed wafer cuirass chest armor (tapered 8-seg faceted barrel) + off-white tunic skirt: `112`
  - Layered wafer shoulder pauldrons (2 sides × 2 overlapping curved plates): `96`
  - Diagonal leather chest strap (**runs from character's RIGHT shoulder `+X` down across chest to LEFT hip `-X`, wrapping continuously across back from `+X` shoulder to `-X` hip**) + waist belt + square brass buckle: `68`
  - Marshmallow arms/legs + dark espresso gloves + dark charcoal boots w/ folded grey-brown cuffs: `316`
  - **Prop 1 (`halberd`):** 8-seg striped candy-cane polearm + cream spear tip + red/cream crescent axe blade + rear spike: `156`
  - **Prop 2 (`wafer_shield`):** Beveled hexagonal wafer shield + raised perimeter rim + faceted oval center boss: `128`
- **DynamicTexture Details:** Crisp 45° diagonal embossed waffle-grid diffuse + bump map on cuirass, pauldrons, and shield; candy-cane spiral red/off-white stripe texture on halberd shaft; worried angled dark eyebrows, black vertical oval dot eyes, pink oval blush, small downturned mouth on marshmallow head front.

### C. Frosting Messenger — `1.28 m` Total Height (Target: `~1,240 tris` / Max `1,300`)
- **Proportions & Pose:** Cute rounded chibi proportions; normalize uniform root scale so the peak of the blue courier cap sits strictly at **`1.28 m`** (correcting any 2D drawing overshoot past the grid line).
- **Palette (Hex):** Courier Periwinkle Blue `#557EB5` · Cream-Blonde Hair `#EDE0B8` · Frosting Pink `#EDA5B8` · Dark Slate Visor/Boots/Belt `#4B392F` · Saddle Brown Pants/Satchel `#8C5A34` · Warm Peach Skin `#F2C6A0` · Brass Buckle `#C8A04C` · Blush `#E89292`.
- **Per-Part Triangle Budget (`1,240 tris` total):**
  - Chibi head (rounded spheroid + 2 small ear nubs): `92`
  - Cream-blonde hair (base cap + swooping curled front tuft peeking below visor + spiky nape tufts): `168`
  - Flat-topped courier cap (octagonal flared crown + cream trim band + dark slate forward brim visor): `120`
  - Frosting-pink neck scarf wrap + scalloped wavy shoulder capelet (8–10 waves around shoulders) + **single hanging scarf tail on back-right (`+X`)**: `204`
  - Flared periwinkle courier coat torso/hem + collar + 2 pink sleeve cuffs: `148`
  - Waist belt + square brass buckle + diagonal leather crossbody strap (character's RIGHT shoulder `+X` to LEFT hip `-X`): `72`
  - Warm brown leather satchel pouch + rounded flap on **character's LEFT hip (`-X`)**: `64`
  - Bare hands + cuffed saddle-brown pants + dark chocolate-brown boots w/ folded cuffs: `300`
  - **Prop (`message_scroll`):** Rolled cream parchment cylinder (open spiral edge cap) + brown center ribbon tie & knot tails: `72`
- **DynamicTexture Details:** Warm peach skin face texture with small blonde eyebrows, black vertical dot eyes, soft pink blush ovals, gentle upward smile; faint matte fabric weave on blue coat and frosting-pink capelet.

### D. Wafer Elder — `1.20 m` Body / `~1.50 m` Total w/ Cherry (Target: `~1,220 tris` / Max `1,300`)
- **Proportions & Pose:** Short stout elderly body (crown/shoulders anchored to `1.20 m` body scale); peaked plum mitre reaches `~1.36 m` and the dark-red cherry + curved stem reaches **`~1.50 m`**.
- **Palette (Hex):** Golden Wafer Tan `#D9AA64` · Cream-White Beard/Eyebrows `#F4ECE0` · Cherry Red `#B8293A` · Dark Brown Wood/Shoes `#5E3E26` · Pale Parchment Stole `#EFE4CC` · Deep Berry Plum Purple `#7D4566` · Warm Peach Skin `#E8BC98` · Brass Frames/Clasp `#9E7538`.
- **Per-Part Triangle Budget (`1,220 tris` total):**
  - Elder head (rounded spheroid + protruding rounded nose + 2 ears + bushy cream eyebrows): `120`
  - Round brass-rimmed eyeglasses (2 octagonal torus rings + bridge + 2 temple arms): `108`
  - Fluffy cream handlebar mustache (2 tapered curved lobes) + full pointed marshmallow beard reaching chest: `120`
  - Tall pointed plum-purple bishop mitre (twin peaked front/back panels + golden wafer border trim bands): `112`
  - Glossy-free matte faceted crimson cherry (6×4 sphere) + curved brown stem (4-seg tube): `68`
  - Flared floor-length golden wafer robe (8-seg bell silhouette + 2 wide purple-banded sleeves + hands + tiny peeking dark brown shoes): `268`
  - Short plum-purple shoulder mantle w/ golden trim edge + front circular brass clasp beneath beard: `92`
  - Center-front parchment cream stole/tabard bordered in plum purple (pointed bottom tip): `28`
  - **Prop (`pretzel_staff`):** Gnarled twisted wood shaft (6-seg spline/tube + 2 intertwined twist coils) + looped heart-shaped pretzel finial speckled with tiny salt-grain dots: `304`
- **DynamicTexture Details:** Vertical **dark brown/plum skeleton key emblem** (round bow + shaft + 2 side teeth) painted crisply on the front stole texture (saves ~120 tris); subtle matte wafer panel weave on robe; white salt grain flecks painted on the pretzel finial texture; warm black dot eyes visible inside the open eyeglass rings.

### E. Macaron Child — `1.00 m` Total Height (Target: `~1,200 tris` / Max `1,300`)
- **Proportions & Pose:** Adorable chibi child with large round head; normalize uniform root scale so the top of the coral-pink macaron hat pom-pom hits **`1.00 m`** strictly (correcting 2D drawing grid overshoot).
- **Palette (Hex):** Periwinkle-Lavender Sweater `#9E9CCF` · Cream Macaron Filling `#F3EBD8` · Coral-Pink Macaron/Shoes `#EA9195` · Mint Pistachio Backpack `#9BC69F` · Light Sage Filling Stripe `#C7D6BA` · Coral-Salmon Hair `#DF8270` · Warm Peach Skin `#F2C6A0` · Tan Shoe Soles `#C49F7A`.
- **Per-Part Triangle Budget (`1,200 tris` total):**
  - Large round chibi head + 2 tiny ear nubs: `92`
  - Coral-salmon hair (base cap + parted front bangs + side locks + 2 symmetric puffy teardrop low pigtails + 2 dark brown hair ties): `212`
  - Coral-pink macaron hat (lower dome rim + ruffled cream filling torus band + upper shell dome + small top pom-pom): `172`
  - Oversized periwinkle-lavender pullover tunic sweater (mid-thigh flared A-line torso + crew neck + 2 flared sleeves + darker trim cuffs): `168`
  - Arms/hands + bare short legs + cream ankle socks + coral-pink Mary Jane shoes w/ tan soles & instep strap: `268`
  - Mint pistachio macaron backpack (2 rounded shells + sandwiched cream filling ring + 2 green shoulder straps looping cleanly over shoulders to front torso): `164`
  - **Prop (`rainbow_pinwheel`):** Thin tan wooden stick + center pin button + 5 curved/folded triangular sail blades (yellow `#EED67E`, mint `#9ED0AD`, sky blue `#8DC6E2`, lavender `#B29ED6`, coral-pink `#EA9195`): `124`
- **DynamicTexture Details:** Shy angled salmon-brown eyebrows, large glossy-free vertical oval black dot eyes with subtle white specular highlight dot baked into the texture (NOT 3D specular), soft pink cheek blush ovals, tiny sad downturned frown mouth.

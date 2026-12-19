# Dessert Town Hub NPCs — Technical Design Document

**Super Koy Adventure · Stage 3: Dessert Town · 5 friendly hub NPCs, procedural low-poly Babylon.js models**

| | |
| :--- | :--- |
| Status | v1. Owner accepted D1 (JavaScript + JSDoc), D2 (TransformNode rig) and D4 (reuse the blob-shadow material) on 2026-12-19. Build is on hold until the Stage 3 environment exists. |
| Reader | The 3D model-builder coding agent (Coder) and the Tester. |
| Companion docs | `team/plans/dessert-town-flow-map.html` (hub tiers, landmarks), `team/plans/dessert-world-biome-list.html` (palettes, kit rules) |
| Precedent in the repo | Snow Village NPCs: `src/world/village/npcGeo.js` (pure geometry), `src/world/village/npcs.js` (Babylon side), `src/logic/npcPatrol.js` (pure patrol) |
| Hard limits | ≤ 750 tris per NPC incl. shadow disc (`MAX_NPC_TRIANGLES = 750`), 1 shared NPC material, 0 shadow casters, 2 dot eyes per NPC |

Every number in the per-NPC sheets (§5–§9) and the patrol tables (§11.5) was produced and checked by a generator script, not added by hand: all triangle subtotals sum to the totals in §4, every NPC touches the ground at `minY = 0.000 m`, every body top equals its target height within 0.001 m, and every waypoint and walking segment clears the hub keep-outs listed in §11.4.

---

## 0. Read first: how this TDD maps onto this repository

The task brief was written in generic TypeScript terms. This repository has fixed conventions that a builder must follow. Where the two differ, this table states what to do. Items marked **Decision** need the owner's or Commander's yes before coding starts. Everything else is a rule.

| # | Brief says | Repository fact | What to build |
| :--- | :--- | :--- | :--- |
| D1 **Accepted 2026-12-19** | TypeScript files (`npcPatrolCore.ts`), `vitest`/`jest` | Plain JavaScript ES modules with JSDoc, no TS toolchain. Tests are `node --test "tests/*.test.mjs"`. | Write `.js` files with JSDoc `@typedef`s that mirror the interfaces in this TDD one to one. The TS snippets here are the contract, and JSDoc is how it is written down. File map in §12.1. |
| D2 **Accepted 2026-12-19** | `TransformNode` hierarchy, one merged mesh per rigid bone (~9 draw calls per NPC) | Village NPCs are one rigidly skinned mesh with 7 bones, so 1 draw call each (`npcs.js`). | Follow this TDD (TransformNode rig). It is easier to inspect and to animate procedurally, and 47 draw calls for 5 NPCs is affordable in the hub. The skinned path stays a fallback if the hub's draw-call budget gets tight (§12.3). |
| D3 rule | `StandardMaterial`, freeze it | Every new material gets the light plugin `seeThrough(mat)` from `src/world/pieces.js` **at creation**, and is compiled by `warmShaders()` before play. Materials are **never cloned** (T48/T49). | Create `matDessertNpc` once, call `seeThrough` immediately, let `warmShaders` compile it with the scene, then `freeze()`. Check 0 shader compiles in play with `team/reports/T49-shots/tools/drive.mjs`. |
| D4 **Accepted 2026-12-19** | Shadow disc: vertex-coloured `#2E1E28`, or radial alpha on one `DynamicTexture` | Mikoy and the villagers use one shared blob-shadow material (`shadowMat` in `buildNpc`). | Default: reuse the existing blob-shadow material (it is the "one shared texture" option and adds no material). Fallback: a vertex-coloured `#2E1E28` disc on `matDessertNpc`. §2.B.3. |
| D5 rule | Dialogue arrays inside the TDD | The owner writes all dialogue. Village talk lines live in `public/story/village-<npc>.txt` and play through `story.talk()`. | The lines in §11.7 are placeholders. Ship them as `public/story/dessert-<short>.txt` so the owner can rewrite them without touching code. |
| D6 rule | "Realistic hub coordinates" | The Stage 3 hub is not built yet. The flow map fixes the tier shapes and landmark spots. | Use the `HUB` constants in §11.4. They are placeholders taken from the flow map, kept in one module so the final layout replaces them in one place. |
| D7 rule | — | No top-level `await`. Babylon imports are deep (`@babylonjs/core/...`). Pure logic has no Babylon or DOM import. | Same here. Every file under `src/logic/` must load in Node. |

---

## 1. Scope and non-goals (hard fence)

**In scope: exactly these 5 friendly hub NPCs.**

| # | ID | Display name | Home | Landmark anchor |
| ---: | :--- | :--- | :--- | :--- |
| 1 | `npc_gingerbread_baker` | Gingerbread Baker | Tier 1 · Wafer Courtyard (bakery plaza, west) | plaza oven corner, key pedestal T1 |
| 2 | `npc_marshmallow_guard` | Marshmallow Guard | Tier 1 ↔ Tier 2 gate | Bounce Pad + Drawbridge |
| 3 | `npc_frosting_messenger` | Frosting Messenger | Tier 2 · Frosting Terrace crossroads | spoke 3 / spoke 4 sign posts, drawbridge landing |
| 4 | `npc_wafer_elder` | Wafer Elder | Tier 3 · Cherry Summit | key-gate pedestal, sky-bridge view |
| 5 | `npc_macaron_child` | Macaron Child | Tier 1 ↔ Tier 2 roamer | rooftop secret pointer |

**Out of scope. Do not include, spec, rig or budget for any of these:**
- Stage enemies, monsters, hazards or bosses. No enemy IDs, rigs, hit- or hurtboxes, aggro radii, chase states, knockback or damage flashes.
- Combat interactions, health bars, loot drops, sound-effect synthesis.
- Hub architecture or terrain modelling. Only the landmark positions that anchor patrols and dialogue hooks are used (§11.4).
- Snow Village NPCs. Only their engineering standards are inherited (height band, dot eyes, rigid parts, blob shadow, pure patrol logic).

A test enforces the fence (§13.2, check G9): no file in the NPC modules may contain `enemy`, `monster`, `boss`, `damage`, `hp`, `hurt` or `attack` as an identifier.

---

## 2. Technical baseline

### 2.A Coordinate system, units, facing

- **Engine:** Babylon.js, **left-handed, Y-up** (`scene.useRightHandedSystem = false`, the default). **1.0 unit = 1.0 metre.**
- **NPC local frame** (same as the village NPCs and Mikoy):

| Axis | Meaning |
| :--- | :--- |
| origin `(0, 0, 0)` | Ground plane, centred between both feet. `minY = 0.00 ± 0.01 m`. |
| `+Y` | Up (head, hat). |
| `+Z` | Character forward (face, dot eyes, toes, chest emblem, held prop aim). |
| `+X` | **Character's right** side. In left-handed Y-up, `cross(up, forward) = (0,1,0) × (0,0,1) = (+1, 0, 0)`. |
| `−X` | Character's left side. |

- **Camera-facing check.** When you look at an NPC's face from `(0, y, +d)` toward `−Z`, its `+X` side (right arm, right eye) is on **your left**. Every "L/R" in this document means the character's own left and right, never the viewer's.
- **Yaw** (`npc_<id>_root.rotation.y`): yaw 0 faces world `+Z`. The NPC looks along `(sin yaw, 0, cos yaw)`. To face a point: `yaw = atan2(dx, dz)`. This is the same convention as `faceYaw` in `src/logic/npcPatrol.js`.

**Rotation signs in Babylon (row-vector matrices).** Use these when reading the rotation columns and the animation equations:

| Rotation | Positive value does this | Used for |
| :--- | :--- | :--- |
| `rotation.x > 0` | A part pointing down (−Y) swings its lower end **backward** (−Z). A part pointing up tilts **forward** (+Z), so a head nods. A part pointing forward (+Z) tips **down**. | Leg swing, arm swing, head nod, torso lean |
| `rotation.y > 0` | Forward (+Z) turns toward **+X** (the character's right). | Yaw, head glance |
| `rotation.z > 0` | A part pointing up tilts toward **−X**. A part pointing down swings toward **+X**. A part pointing +X tilts **up**. | Waddle roll, arm abduction (right arm `+`, left arm `−`), brow tilt |

Derivation: `Matrix.RotationX(θ)` maps `(0,−1,0)` to `(0, −cos θ, −sin θ)`. `RotationY(θ)` maps `(0,0,1)` to `(sin θ, 0, cos θ)`. `RotationZ(θ)` maps `(0,1,0)` to `(−sin θ, cos θ, 0)`. Check G7 in §13.2 asserts these three facts with `Vector3.TransformCoordinates`, so a wrong sign fails a test instead of a review.

**Height band:** `1.00 m` to `1.45 m` to the crown or hat peak (prompt markers excluded). This matches the Snow Village range (child 1.00, adult man 1.45 in `NPC_HEIGHT`). Mikoy is about 1.15 m to the top of her hair (1.30 m to the bunny-ear tips, per `src/actors/mikoy.js`).

```text
 Scale ruler (0.1 m per row; ▓ body, ░ hat / plume / hair / ears; a cell is filled when the figure reaches the row)
 y (m)  GUARD    BAKER    MESSNGR  ELDER    MIKOY    CHILD    
 1.50
 1.40   ░░
 1.30   ░░       ░░                         ░░
 1.20   ░░       ░░       ░░       ░░       ░░
 1.10   ▓▓       ▓▓       ░░       ░░       ▓▓
 1.00   ▓▓       ▓▓       ▓▓       ░░       ▓▓       ░░
 0.90   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ░░
 0.80   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.70   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.60   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.50   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.40   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.30   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.20   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.10   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 0.00   ▓▓       ▓▓       ▓▓       ▓▓       ▓▓       ▓▓
 ground ┴┴       ┴┴       ┴┴       ┴┴       ┴┴       ┴┴       
 top    1.45     1.32     1.28     1.20     1.30     1.00     
 (Mikoy: hair 1.15, bunny-ear tips 1.30. The Guard's top is its plume; the Elder's is the cherry finial)
```

**Protagonist clearance check.** Mikoy (about 1.0–1.2 m) can always see each NPC's face. The tallest eye line is the Guard's at 1.04 m. Her talk camera frames both faces without tilting more than 15°. Every NPC collider is a vertical capsule no taller than 1.45 m, so Mikoy's jump arc never snags on an NPC head.

### 2.B Retro PS2 look, material and shading

#### 2.B.1 Geometry look
- Chunky, crisp low-poly silhouettes. No smooth shading across hard edges.
- Every merged mesh is flat shaded. Either call `mesh.convertToFlatShadedMesh()` after merging, which unshares the vertices and gives each face its own normal, or bake `VertexData` with per-face vertices directly, as `npcGeo.js` does. Check G3 (§13.2) asserts flat normals.

#### 2.B.2 One shared material for all 5 NPCs

```js
// src/world/dessert/npcs/npcMaterials.js (built once per scene, never cloned)
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough } from "../../pieces.js";

export function createNpcMaterial(scene) {
  const mat = new StandardMaterial("matDessertNpc", scene);
  mat.diffuseColor = Color3.White();          // vertex colours carry all colour
  mat.specularColor = Color3.Black();         // no highlight
  mat.specularPower = 0;                      // spec is black, so the power is irrelevant (kept 0 per the brief)
  mat.ambientColor = Color3.Black();          // the scene ambient is not used for NPCs
  mat.emissiveColor = new Color3(0.19, 0.17, 0.20); // shadow floor: back faces read plum-tinted, never crushed black
  mat.backFaceCulling = true;
  seeThrough(mat);                            // D3: the light plugin at creation
  return mat;                                 // freeze() only after warmShaders() has compiled it
}
```

- **Forbidden:** `PBRMaterial`, metallic or roughness maps, normal maps, `GlowLayer`, specular highlights, a second NPC material, `material.clone()`.
- **How the floor works.** In the StandardMaterial shader the vertex colour multiplies the lit result: `final ≈ clamp(diffuse·light + emissive, 0, 1) · vertexColor`. With `emissive = 0.19 / 0.17 / 0.20`, a face that gets no light still shows about 18% of its own colour with a faint plum cast. So a cream marshmallow back face reads as dusky lilac, not black. Tune it in the range 0.16–0.22 under the final hub lighting, and keep the three channels within 0.03 of each other.
- **Vertex colours.** Write `VertexBuffer.ColorKind` as RGBA with A = 1. `mesh.useVertexColors` stays `true` (the default) and `mesh.hasVertexAlpha = false`.
- **sRGB conversion.** StandardMaterial lights in gamma space and the project uses no image-processing gamma pass. So hex colours go in **as they are**, with no linearisation. This is the same as `hx()` in `npcGeo.js`:

```js
// "#A96838" -> [0.663, 0.408, 0.220, 1]  (sRGB bytes / 255, NO toLinearSpace)
export const hexToRgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1);
```

Verification: render the showcase with one unlit test quad coloured `#808080` next to an NPC. Its pixel must read 128 ± 2. If it reads about 55, someone linearised the colours.

#### 2.B.3 Contact shadow discs (no shadow pass)
- NPCs are **never** added to any `ShadowGenerator` render list, and `receiveShadows = false` on every NPC mesh.
- Each NPC owns one `contact_shadow_disc`, a child of `npc_<id>_root` at `y = +0.015 m` (above the ground to avoid z-fighting). It is built with `MeshBuilder.CreateDisc({ radius, tessellation: 10 })`, which is **10 tris**. The radius is 0.9 × the collider radius (the values are in each sheet).
- `CreateDisc` builds in the XY plane, so set `rotation.x = Math.PI / 2` and bake. Assert that the baked normal has `y > 0.99`. If it is `−0.99`, use `−π/2`.
- `isPickable = false`, `receiveShadows = false`, `doNotSyncBoundingInfo = true`.
- **Material (D4):** default is the existing blob-shadow material, shared with Mikoy and the villagers. Fallback is `matDessertNpc` with vertex colour `#2E1E28` (opaque, matte).
- **Slopes:** the disc follows the root. On a ramp, the patrol ground callback (§11.3) may supply a ground normal, and the disc tilts to it, clamped to 20°. The bounce pad is the only non-flat surface in the hub.

### 2.C Triangle budget and primitive maths

- **Hard production cap:** `MAX_NPC_TRIANGLES = 750` per NPC, **including** the 10-tri shadow disc. It is enforced in the build (a console error plus refusing to spawn in `?dev`) and in tests (§13.2, G1).
- **Hub ceiling:** 5 × 750 = 3,750. The planned total is **3,110** (headroom 640).
- **Optional escalation tier (benchmark only, off by default):** `HIGH_DETAIL_SILHOUETTE` with 1,100–1,400 tris, the idea tried during the Snow Village iteration. It is documented only as a flag-gated fallback in case visual QA finds hats or props too blocky. The constant `MAX_NPC_TRIANGLES = 750` is what the code enforces, and the flag does not exist in the first build.

#### 2.C.1 Babylon.js `MeshBuilder` triangle reference

| Builder | Options used here | Triangles | Note |
| :--- | :--- | ---: | :--- |
| `CreateBox` | any size | **12** | 6 quads × 2 |
| `CreateCylinder` | `tessellation: N`, `subdivisions: 1`, both caps (default `cap: CAP_ALL`) | **4N** | N side quads (2N) + 2 fan caps (N each). N=4→16, 5→20, 6→24, 8→32, 10→40, 12→48. Holds for frustums (`diameterTop ≠ diameterBottom`). |
| `CreateCylinder` | `diameterTop: 0` | 4N, of which N are **degenerate** | The zero-radius top cap still emits N zero-area triangles. Do not use it for cones (below). |
| `createCleanCone(N)` (custom helper) | apex + base ring | **2N** | N side tris + N base tris, no degenerates. Not used by the five baselines (they use frustums with a small top diameter, 4N). Available if a refinement needs it. |
| `CreatePolyhedron` | `type: 0` tetrahedron | **4** | |
| `CreatePolyhedron` | `type: 1` octahedron | **8** | |
| `CreatePolyhedron` | `type: 2` dodecahedron | **36** | 12 pentagons × 3 (not used here) |
| `CreatePolyhedron` | `type: 3` icosahedron | **20** | |
| `CreateIcoSphere` | `subdivisions: 1, flat: true` | **20** | Babylon gives 20·s² faces |
| `CreateIcoSphere` | `subdivisions: 2, flat: true` | **80** | `subdivisions: 3` gives 180, not 320 |
| `CreateDisc` | `tessellation: 10` | **10** | fan |
| `createHexRim` (custom helper) | 6-sided open frame | **24** | front annulus (6 quads) + outer wall (6 quads). No lens, no inner wall, no back face. §8 spectacles. |

**Always verify at runtime.** Count triangles as `mesh.getTotalIndices() / 3` on the final merged meshes, and never trust this table alone. Babylon versions have changed cap and subdivision behaviour before. `convertToFlatShadedMesh()` keeps the index count, so the formula still holds after flattening.

**Polyhedron size.** Babylon's polyhedron `size` is a scale factor, not a radius. The sheets give a target circumradius `r`. Build each type once with `size: 1`, measure the largest vertex distance `r1`, then use `size = r / r1`. Cache `r1` per type.

#### 2.C.2 Face-forward yaw (`ff` in the rotation columns)
An N-sided prism should present a **flat side** to `+Z`, so that the eyes and emblems sit on a plane. With Babylon's ring order (vertex 0 on `+X`, stepping by 2π/N), the expected rule is `ffYaw(N) = (N % 4 === 0) ? π/N : 0` for even N. N = 6 and N = 10 already face forward, while N = 8 and N = 4 need π/N. **Do not trust the rule; verify it.** `assertFlatFront(mesh)` casts 3 rays from `(x, y, +1)` toward `−Z` at `x = −0.3r, 0, +0.3r`. The hit z values must agree within 0.001 m (a flat face), otherwise add π/N. The rotation column shows `ff` wherever this applies. Odd-N limb prisms (the child's N = 5) have no front face, so it does not matter for them.

### 2.D Dot eyes and face readability (P0)

Earlier builds shipped blank faces. **A missing or hidden eye is a P0 QA failure** and blocks the build.

| Rule | Value |
| :--- | :--- |
| Geometry | One thin `CreateBox` per eye (**12 tris**, 24 per NPC). Option: a 6-sided thin prism (24 tris per eye, 48 per NPC) for rounder eyes. Every NPC has the headroom, but the baseline uses boxes. |
| Colour | `#18141C` deep charcoal-plum, matte. **Never** `#000000`. |
| Forward protrusion | Outer eye face **+0.008 to +0.015 m** in front of the head surface at the eye's (x, y), measured by a `−Z` ray. Target +0.010. |
| Placement rule | Place eyes from the **measured** head surface, not from the nominal number: `eye.z = headFrontZ(x, y) + 0.010 − eyeDepth/2`. The sheets list the nominal value, which assumes `ff` is right. Faceted spheres (Messenger, Child) differ from the ideal sphere by up to 0.006 m, which is why the measurement wins. |
| Occlusion clearance | Hats, brims, visors, hair, icing brows, glasses bridges and beards keep **≥ 0.015 m** clearance from each eye at eye level, at 3/4 view, and from the gameplay camera at +15° to +25° elevation. The test for an overhang is `occluderBottomY − (eyeTopY + tan(25°)·Δz) ≥ 0.015`, where Δz is how far the occluder's front edge sits in front of the eye's outer face. |
| Macaron Child | Larger chibi eyes: 0.045 × 0.085 m (the adults use 0.034–0.040 × 0.058–0.070). |
| Wafer Elder | Eyes sit **inside** open sugar-glass rims. There is no lens polygon of any kind, so the eye is seen through an empty hexagonal hole. |

Per-NPC eye and clearance numbers are in each sheet, under "Face check".

---

## 3. Standard rig hierarchy and pivot rules

All five NPCs use exactly this hierarchy, so one animation driver (`npcAnimator.js`) runs every character. Optional nodes (`prop_socket_L`, `secondary_pivot`, `pinwheel_spin_pivot`) exist only where a sheet lists them. The driver checks for `null`.

```text
npc_<id>_root (TransformNode: world X, Y, Z + yaw; origin at the feet, Y = 0)
├── contact_shadow_disc (Mesh, 10 tris, y = +0.015, no shadows, not pickable)
├── collider_debug_capsule (debug only, wireframe, never created in production)
├── prompt_anchor (TransformNode: interact marker at y = totalHeight + 0.35 m)
└── pelvis_pivot (TransformNode: hip centre height; walk bob + waddle)
    ├── torso_pivot (TransformNode: base of the spine; breathing scale, lean)
    │   ├── torso_mesh (merged: torso + clothes + collar + belt + satchel)
    │   ├── head_pivot (TransformNode: neck socket; look, nod, tilt)
    │   │   └── head_mesh (merged: head + dot eyes + face + hair/hat/spectacles/beard)
    │   ├── arm_L_pivot (TransformNode: left shoulder socket, at −X)
    │   │   ├── arm_L_mesh (upper arm + pauldron or sleeve)
    │   │   └── forearm_L_pivot (TransformNode: left elbow socket)
    │   │       ├── forearm_L_mesh (forearm + hand or mitten + any left-hand prop)
    │   │       └── prop_socket_L (TransformNode: shield or accessory mount)
    │   ├── arm_R_pivot (TransformNode: right shoulder socket, at +X)
    │   │   ├── arm_R_mesh
    │   │   └── forearm_R_pivot (TransformNode: right elbow socket)
    │   │       ├── forearm_R_mesh (forearm + hand + the held prop, merged)
    │   │       └── prop_socket_R (TransformNode: primary held-prop mount)
    │   │           └── pinwheel_spin_pivot (Child only: spins about its local Z)
    │   └── secondary_pivot (Messenger only: capelet tails)
    ├── leg_L_pivot (TransformNode: left hip socket, at −X)
    │   └── leg_L_mesh (leg + boot or sneaker; Elder: foot only)
    └── leg_R_pivot (TransformNode: right hip socket, at +X)
        └── leg_R_mesh
```

**The pivot rule (mandatory).** A `TransformNode` pivot sits on the **anatomical joint** (shoulder socket, elbow, hip socket, neck), never at the centre of the limb's bounding box. A limb mesh is baked so that its vertices are expressed **in its pivot's space**, and the mesh is parented to the pivot with an identity transform. If you skip this, `rotation.x` makes a limb orbit in mid-air around its own centre instead of swinging from the joint.

**Baking procedure** (per pivot):
1. Build each part with its `MeshBuilder`. Set `position` to the sheet's "local centre" and `rotation` to the sheet's rotation (degrees → radians; `ff` per §2.C.2).
2. `part.bakeCurrentTransformIntoVertices()`, which brings the vertices into pivot space.
3. Write the part's vertex colour (RGBA from the sheet's palette).
4. Merge all parts that share a pivot with `Mesh.MergeMeshes(parts, true, true, undefined, false, false)`, or accumulate `VertexData` directly. Then `convertToFlatShadedMesh()`.
5. Parent the merged mesh to the pivot. `position = (0,0,0)`, `rotation = (0,0,0)`, `scaling = (1,1,1)`.
6. **Mirroring.** A row marked `±x` is built twice. The `+x` instance goes on the right-side pivot and the `−x` instance on the left. Rotations around Y and Z flip sign on the mirrored copy. For example, a brow at `(±0.09, …)` with rotation z `−20°` is `−20°` on the right and `+20°` on the left. Rows whose parent says `L/R` are built once per side on that side's pivot with the same local centre.
7. Parts whose parent is a `prop_socket_*` are baked into **socket space**, then into forearm space using the socket's offset. They are merged into `forearm_*_mesh`. The exception is anything under `pinwheel_spin_pivot`, which stays its own mesh because it spins.

**Merged mesh names:** `npc_<id>_torso`, `…_head`, `…_armL`, `…_armR`, `…_forearmL`, `…_forearmR`, `…_legL`, `…_legR`, `…_shadow`, plus `…_secondary` (Messenger) and `…_pinwheel` (Child).

---

## 4. Budget summary

| NPC ID | Height | Mesh tris | Shadow disc | Total tris | Headroom (< 750) | Held prop | Collider r / h | Walk speed |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: | :---: |
| `npc_gingerbread_baker` | 1.32 m | **608** | 10 | **618** | +132 | Wooden rolling pin (`prop_socket_R`) | 0.34 / 1.32 | 0.65 m/s |
| `npc_marshmallow_guard` | 1.45 m | **688** | 10 | **698** | +52 | Candy-cane halberd (`R`) + wafer buckler (`L`) | 0.36 / 1.45 | 0.85 m/s |
| `npc_frosting_messenger` | 1.28 m | **632** | 10 | **642** | +108 | Sugar scroll pennant (`prop_socket_R`) | 0.30 / 1.28 | 1.20 m/s |
| `npc_wafer_elder` | 1.20 m | **536** | 10 | **546** | +204 | Pretzel sugar staff (`prop_socket_R`) | 0.32 / 1.20 | 0.45 m/s |
| `npc_macaron_child` | 1.00 m | **596** | 10 | **606** | +144 | Spinning mini pinwheel (`prop_socket_R`) | 0.26 / 1.00 | 1.35 m/s |
| **Combined hub total** | — | **3,060** | **50** | **3,110** | **+640** | (vs. the 3,750 ceiling) | | |

**How to read the part tables.** Dimensions are in metres. `Ø` is a diameter (Babylon's `diameterTop` / `diameterBottom` / `diameter`). `N` is `tessellation`. "Local centre" is the part's centre in its parent pivot's space. "Rotation" is in degrees in Babylon's `rotation` (x, y, z) order. `ff` means the face-forward yaw from §2.C.2. Builder notes: cylinders use `subdivisions: 1` and both caps; IcoSpheres use `flat: true` and `radiusX/Y/Z`; polyhedra use a measured `size` (§2.C.1).

---

## 5. Sheet 1: Gingerbread Baker (`npc_gingerbread_baker`)

**Identity.** Display name "Gingerbread Baker". Height **1.32 m**. Silhouette archetype: a round cookie-faced baker with a tall puffy toque and a berry apron, wide at the hips and tapering up. Home: Tier 1 Wafer Courtyard, bakery plaza on the west side (around the 160° bearing). Anchor: the plaza oven corner and the Tier 1 key pedestal. Prop: a wooden rolling pin held forward like a baton. Collider capsule `r = 0.34 m`, `h = 1.32 m`. Walk 0.65 m/s, an unhurried artisan waddle.

**Blueprint (rest pose, metres; character's right = +X).**

```text
 y     FRONT (facing you: its right arm is on YOUR left)         SIDE (+Z →)
 1.32 ─            .-""-.        toque puff  rX 0.13 rY 0.09          .--.
 1.26 ─           [======]       toque band Ø0.30 (1.19–1.26)        [====]
 1.15 ─          /  ~~~~  \      icing brow ridge (3 boxes)           |  |
 1.05 ─         |  ▮    ▮  |     dot eyes  ±0.068 (z +0.09 outer)    |▮ |>  eye outer z 0.090
 1.01 ─         |    ◆     |     nose button                          |  |   cookie depth ±0.08
 0.97 ─         |  \___/   |     icing smile                          |  |
 0.85 ─          \________/      cookie Ø0.36, flat disc faces +Z     '--'
 0.84 ─ ─ ─ ─ ─ ─ neck / head_pivot ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.80 ─  o--.   /   ><   \   .--o  shoulders ±0.24, collar bow      ___
 0.77 ─  |  |  |    ●     |  |  |  icing buttons ×3                |   |)  apron front z 0.247
 0.65 ─  |  |  | [apron]  |  |  |  apron 0.30 × 0.26               |   |)
 0.41 ─  ▭==  ←pin (+Z)    \_____/     hands, prop_socket_R 0.41   |___|>> back bow z −0.247
 0.40 ─ ─ ─ ─ ─ ─ hips / pelvis_pivot (legs ±0.09) ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.24 ─          |  |   |  |      legs Ø0.11                        | |
 0.10 ─         [____] [____]     boots 0.12 × 0.10 × 0.20 (toe +0.03)[__>
 0.00 ═══════════════════════════ ground ════════════════════════════════════
```

**Palette.**

| Role | Hex | Used on |
| :--- | :--- | :--- |
| dough | `#A96838` | baked gingerbread body, head, arms, legs |
| frosting | `#FFF5E6` | icing brows, smile, buttons, hands, pocket |
| chef | `#F4EFEA` | toque band + puff |
| apron | `#C84B5B` | berry apron, collar bow, back bow |
| berry | `#D9606E` | nose button (lighter than apron so it reads on brown) |
| boot | `#5A3420` | toasted boots |
| wood | `#D49C62` | rolling pin barrel |
| woodDark | `#B07A45` | rolling pin handles |
| eye | `#18141C` | dot eyes |
| shadow | `#2E1E28` | contact shadow disc (fallback path, §2.B) |

**Pivots.**

| Pivot | Parent | Local offset (m) | Rest world position (m) |
| :--- | :--- | :--- | :--- |
| `pelvis_pivot` | `npc_gingerbread_baker_root` | (0, 0.4, 0) | (0, 0.4, 0) |
| `torso_pivot` | `pelvis_pivot` | (0, 0, 0) | (0, 0.4, 0) |
| `head_pivot` | `torso_pivot` | (0, 0.44, 0) | (0, 0.84, 0) |
| `arm_L_pivot` | `torso_pivot` | (-0.24, 0.4, 0) | (-0.24, 0.8, 0) |
| `arm_R_pivot` | `torso_pivot` | (0.24, 0.4, 0) | (0.24, 0.8, 0) |
| `forearm_L_pivot` | `arm_L_pivot` | (0, -0.2, 0) | (-0.24, 0.6, 0) |
| `forearm_R_pivot` | `arm_R_pivot` | (0, -0.2, 0) | (0.24, 0.6, 0) |
| `prop_socket_L` | `forearm_L_pivot` | (0, -0.19, 0.03) | (-0.24, 0.41, 0.03) |
| `prop_socket_R` | `forearm_R_pivot` | (0, -0.19, 0.03) | (0.24, 0.41, 0.03) |
| `leg_L_pivot` | `pelvis_pivot` | (-0.09, 0, 0) | (-0.09, 0.4, 0) |
| `leg_R_pivot` | `pelvis_pivot` | (0.09, 0, 0) | (0.09, 0.4, 0) |
| `prompt_anchor` | `npc_gingerbread_baker_root` | (0, 1.67, 0) | (0, 1.67, 0) |

**Part-by-part mesh builder table.**

| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| torso body | CreateCylinder | Frustum Øtop 0.4 · Øbot 0.5 · h 0.46 · N 8 | `torso_pivot` | (0, 0.21, 0) | (0, ff, 0) | dough | **32** |
| apron front | CreateBox | Box w 0.3 · h 0.26 · d 0.03 | `torso_pivot` | (0, 0.12, 0.232) | (0, 0, 0) | apron | **12** |
| apron pocket | CreateBox | Box w 0.12 · h 0.07 · d 0.02 | `torso_pivot` | (0, 0.06, 0.255) | (0, 0, 0) | frosting | **12** |
| collar bow wing | CreateBox | Box w 0.07 · h 0.05 · d 0.03 | `torso_pivot` | (±0.04, 0.42, 0.195) | (0, 0, -15) | apron | 2 × 12 = **24** |
| apron tie bow (back) | CreateBox | Box w 0.08 · h 0.05 · d 0.03 | `torso_pivot` | (±0.045, 0.12, -0.232) | (0, 0, -20) | apron | 2 × 12 = **24** |
| icing button | CreatePolyhedron | Octahedron (type 1) r 0.02 | `torso_pivot` | (0, 0.29, 0.2) | (0, 0, 0) | frosting | 3 × 8 = **24** |
| cookie head slab | CreateCylinder | Cylinder Ø 0.36 · h 0.16 · N 8 | `head_pivot` | (0, 0.19, 0) | (90, 0, 0) | dough | **32** |
| icing brow ridge (outer) | CreateBox | Box w 0.12 · h 0.03 · d 0.03 | `head_pivot` | (±0.09, 0.3, 0.095) | (0, 0, -20) | frosting | 2 × 12 = **24** |
| icing brow ridge (centre) | CreateBox | Box w 0.12 · h 0.03 · d 0.03 | `head_pivot` | (0, 0.32, 0.095) | (0, 0, 0) | frosting | **12** |
| dot eye | CreateBox | Box w 0.036 · h 0.062 · d 0.02 | `head_pivot` | (±0.068, 0.205, 0.08) | (0, 0, 0) | eye | 2 × 12 = **24** |
| icing smile | CreateBox | Box w 0.1 · h 0.018 · d 0.012 | `head_pivot` | (0, 0.125, 0.084) | (0, 0, 0) | frosting | **12** |
| nose button | CreatePolyhedron | Octahedron (type 1) r 0.022 | `head_pivot` | (0, 0.165, 0.088) | (0, 0, 0) | berry | **8** |
| toque band | CreateCylinder | Frustum Øtop 0.28 · Øbot 0.3 · h 0.07 · N 8 | `head_pivot` | (0, 0.385, -0.01) | (0, ff, 0) | chef | **32** |
| toque puff crown | CreateIcoSphere | IcoSphere rX 0.13 · rY 0.09 · rZ 0.13 · subdiv 2 · flat | `head_pivot` | (0, 0.39, -0.01) | (0, 0, 0) | chef | **80** |
| upper arm | CreateCylinder | Cylinder Ø 0.1 · h 0.2 · N 6 | `arm_L/R_pivot` | (0, -0.1, 0) | (0, 0, 0) | dough | 2 × 24 = **48** |
| forearm | CreateCylinder | Cylinder Ø 0.09 · h 0.16 · N 6 | `forearm_L/R_pivot` | (0, -0.08, 0) | (0, 0, 0) | dough | 2 × 24 = **48** |
| hand | CreateBox | Box w 0.1 · h 0.08 · d 0.1 | `forearm_L/R_pivot` | (0, -0.19, 0) | (0, 0, 0) | frosting | 2 × 12 = **24** |
| leg | CreateCylinder | Cylinder Ø 0.11 · h 0.32 · N 6 | `leg_L/R_pivot` | (0, -0.16, 0) | (0, 0, 0) | dough | 2 × 24 = **48** |
| boot | CreateBox | Box w 0.12 · h 0.1 · d 0.2 | `leg_L/R_pivot` | (0, -0.35, 0.03) | (0, 0, 0) | boot | 2 × 12 = **24** |
| rolling pin barrel | CreateCylinder | Cylinder Ø 0.07 · h 0.3 · N 8 | `prop_socket_R` | (0, 0, 0) | (90, 0, 0) | wood | **32** |
| rolling pin handle (front) | CreateCylinder | Cylinder Ø 0.03 · h 0.07 · N 4 | `prop_socket_R` | (0, 0, 0.185) | (90, 0, 0) | woodDark | **16** |
| rolling pin handle (back) | CreateCylinder | Cylinder Ø 0.03 · h 0.07 · N 4 | `prop_socket_R` | (0, 0, -0.185) | (90, 0, 0) | woodDark | **16** |
| **Mesh total** | | | | | | | **608** |
| contact_shadow_disc | CreateDisc | r 0.31 · tessellation 10 | `npc_gingerbread_baker_root` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |
| **NPC total** | | | | | | | **618** (headroom +132) |

Group subtotals: Torso 128 · Head 112 · Hat 112 · Limbs 192 · Prop 64 = **608**. Rest-pose bounds (generator): minY 0 m, body top 1.32 m, top incl. prop 1.32 m.

**Face check.** Eye centres at world (±0.068, 1.045, 0.08) m (rest pose), eye top at y 1.076, outer face at z 0.09. The head is a flat cookie disc whose front cap sits at local z +0.080, so protrusion is **+0.010** with no measurement error. Nearest occluder: the outer brow boxes, whose tilted bottom is at local y 0.265 (world 1.105), 0.029 m above the eye top. Their front edge sits 0.02 m ahead of the eye, so at 25° the margin is 0.029 − 0.009 = **0.020 ≥ 0.015** ✓. The toque band starts at world 1.19 ✓.

**Build notes.**
- The cookie head is a cylinder rotated x 90°, so its round face looks along +Z and its 8-sided outline reads as a cookie cutter shape. Keep the flat cap toward +Z. No `ff` is needed, because the cap is the front.
- The rolling pin's axis is **+Z** (forward), not across the body. With the rest pose `forearm_R_pivot.rotation.x = −0.9` (§10.2), the barrel points forward and down and never crosses the torso (torso radius 0.25 at the hip; the pin sits at x = 0.24 to 0.27 outside it).

---

## 6. Sheet 2: Marshmallow Guard (`npc_marshmallow_guard`)

**Identity.** "Marshmallow Guard". Height **1.45 m** (plume tip). Silhouette archetype: a stacked double-marshmallow soldier with a mint gumdrop helmet, a tall licorice plume, and a candy-cane halberd planted at its side. Home: Tier 1, between the Bounce Pad and the drawbridge landing (around the 117° bearing). Anchor: the bounce pad. Props: a candy-cane halberd in the right hand, and a wafer buckler on the outside of the left forearm. Collider `r = 0.36 m`, `h = 1.45 m`. Walk 0.85 m/s, a steady patrol march.

**Blueprint.**

```text
 y     FRONT                                                     SIDE (+Z →)
 1.45 ─            ▌▌▌         licorice plume (3 fins)             ▌▌▌
 1.35 ─          .-''''-.      gumdrop dome rX 0.22 rY 0.15       .-''-.
 1.18 ─        [==========]    brim ring Ø0.48 (bottom 1.16)     [======]>  brim front z 0.222
 1.04 ─         |  ▮    ▮  |   dot eyes ±0.075 (outer z 0.200)   |  ▮|>
 0.99 ─         | ◆      ◆ |   rosy cheek chips                   |   |
 0.87 ─ ─ ─ ─ ─ ─ ─ neck / head_pivot ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.85 ─ (▲)┌───────────────┐(▲)  pauldrons on shoulders ±0.30    ┌──┐ ║ halberd hook top 1.36
 0.74 ─  ║ │  [wafer] ╲    │ ▣   chestplate + cross-strap         │  │▌ chestplate z 0.28
 0.65 ─  ║ ├───────────────┤ ▣   upper / lower marshmallow drums  ├──┤ ║
 0.49 ─  ║ │ ═══[■]═══     │ ▣ ← wafer buckler on L forearm (−X)  │  │ ║
 0.44 ─ ─║─ ─ ─ hips / pelvis_pivot (legs ±0.11) ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─║─
 0.27 ─  ║    |  |   |  |      legs Ø0.13                          | | ║
 0.12 ─  ║   [____] [____]     licorice boots 0.15 × 0.12 × 0.23  [___>║
 0.02 ═══╩══════════════════════ ground (halberd butt at 0.02) ════════╩═
```

**Palette.**

| Role | Hex | Used on |
| :--- | :--- | :--- |
| marsh | `#FAF5F0` | marshmallow body, head, limbs |
| wafer | `#D29B5E` | chestplate, pauldrons, buckle, buckler, blade |
| pepper | `#D93D4E` | strap, belt, mittens, cane red, boss |
| pepperW | `#FFF8F4` | halberd white stripes (shaft + crown box) |
| mint | `#68C3A3` | gumdrop helmet |
| mintDark | `#4FA88A` | helmet brim ring |
| licorice | `#2B2530` | plume, boots |
| cheek | `#F2A7B5` | rosy cheek chips |
| eye | `#18141C` | dot eyes |
| shadow | `#2E1E28` | contact shadow disc (fallback path, §2.B) |

**Pivots.**

| Pivot | Parent | Local offset (m) | Rest world position (m) |
| :--- | :--- | :--- | :--- |
| `pelvis_pivot` | `npc_marshmallow_guard_root` | (0, 0.44, 0) | (0, 0.44, 0) |
| `torso_pivot` | `pelvis_pivot` | (0, 0, 0) | (0, 0.44, 0) |
| `head_pivot` | `torso_pivot` | (0, 0.43, 0) | (0, 0.87, 0) |
| `arm_L_pivot` | `torso_pivot` | (-0.3, 0.38, 0) | (-0.3, 0.82, 0) |
| `arm_R_pivot` | `torso_pivot` | (0.3, 0.38, 0) | (0.3, 0.82, 0) |
| `forearm_L_pivot` | `arm_L_pivot` | (0, -0.2, 0) | (-0.3, 0.62, 0) |
| `forearm_R_pivot` | `arm_R_pivot` | (0, -0.2, 0) | (0.3, 0.62, 0) |
| `prop_socket_L` | `forearm_L_pivot` | (-0.07, -0.08, 0) | (-0.37, 0.54, 0) |
| `prop_socket_R` | `forearm_R_pivot` | (0, -0.2, 0.02) | (0.3, 0.42, 0.02) |
| `leg_L_pivot` | `pelvis_pivot` | (-0.11, 0, 0) | (-0.11, 0.44, 0) |
| `leg_R_pivot` | `pelvis_pivot` | (0.11, 0, 0) | (0.11, 0.44, 0) |
| `prompt_anchor` | `npc_marshmallow_guard_root` | (0, 1.8, 0) | (0, 1.8, 0) |

**Part-by-part mesh builder table.**

| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| lower marshmallow drum | CreateCylinder | Cylinder Ø 0.52 · h 0.22 · N 8 | `torso_pivot` | (0, 0.11, 0) | (0, ff, 0) | marsh | **32** |
| upper marshmallow drum | CreateCylinder | Cylinder Ø 0.52 · h 0.22 · N 8 | `torso_pivot` | (0, 0.32, 0) | (0, ff, 0) | marsh | **32** |
| wafer chestplate | CreateBox | Box w 0.34 · h 0.22 · d 0.04 | `torso_pivot` | (0, 0.3, 0.26) | (0, 0, 0) | wafer | **12** |
| cross-strap | CreateBox | Box w 0.05 · h 0.46 · d 0.02 | `torso_pivot` | (0, 0.24, 0.29) | (0, 0, -35) | pepper | **12** |
| belt | CreateBox | Box w 0.46 · h 0.06 · d 0.03 | `torso_pivot` | (0, 0.05, 0.255) | (0, 0, 0) | pepper | **12** |
| belt buckle | CreateBox | Box w 0.08 · h 0.07 · d 0.02 | `torso_pivot` | (0, 0.05, 0.278) | (0, 0, 0) | wafer | **12** |
| pauldron (in arm mesh) | CreateCylinder | Frustum Øtop 0.12 · Øbot 0.2 · h 0.08 · N 6 | `arm_L/R_pivot` | (0, 0.03, 0) | (0, 0, 0) | wafer | 2 × 24 = **48** |
| marshmallow head | CreateCylinder | Cylinder Ø 0.4 · h 0.3 · N 10 | `head_pivot` | (0, 0.16, 0) | (0, ff, 0) | marsh | **40** |
| dot eye | CreateBox | Box w 0.04 · h 0.07 · d 0.02 | `head_pivot` | (±0.075, 0.17, 0.19) | (0, 0, 0) | eye | 2 × 12 = **24** |
| rosy cheek chip | CreatePolyhedron | Octahedron (type 1) r 0.025 | `head_pivot` | (±0.12, 0.115, 0.15) | (0, 0, 0) | cheek | 2 × 8 = **16** |
| gumdrop helmet dome | CreateIcoSphere | IcoSphere rX 0.22 · rY 0.15 · rZ 0.22 · subdiv 2 · flat | `head_pivot` | (0, 0.33, 0) | (0, 0, 0) | mint | **80** |
| helmet brim / chinstrap ring | CreateCylinder | Frustum Øtop 0.44 · Øbot 0.48 · h 0.04 · N 8 | `head_pivot` | (0, 0.31, 0) | (0, ff, 0) | mintDark | **32** |
| licorice plume fin (top) | CreateBox | Box w 0.03 · h 0.14 · d 0.1 | `head_pivot` | (0, 0.51, -0.02) | (0, 0, 0) | licorice | **12** |
| licorice plume fin (back) | CreateBox | Box w 0.03 · h 0.14 · d 0.1 | `head_pivot` | (0, 0.49, -0.1) | (-25, 0, 0) | licorice | **12** |
| licorice plume fin (front) | CreateBox | Box w 0.03 · h 0.12 · d 0.08 | `head_pivot` | (0, 0.48, 0.05) | (20, 0, 0) | licorice | **12** |
| upper arm | CreateCylinder | Cylinder Ø 0.12 · h 0.2 · N 6 | `arm_L/R_pivot` | (0, -0.1, 0) | (0, 0, 0) | marsh | 2 × 24 = **48** |
| forearm | CreateCylinder | Cylinder Ø 0.11 · h 0.16 · N 6 | `forearm_L/R_pivot` | (0, -0.08, 0) | (0, 0, 0) | marsh | 2 × 24 = **48** |
| mitten hand | CreateBox | Box w 0.12 · h 0.1 · d 0.12 | `forearm_L/R_pivot` | (0, -0.2, 0) | (0, 0, 0) | pepper | 2 × 12 = **24** |
| leg | CreateCylinder | Cylinder Ø 0.13 · h 0.34 · N 6 | `leg_L/R_pivot` | (0, -0.17, 0) | (0, 0, 0) | marsh | 2 × 24 = **48** |
| chunky boot | CreateBox | Box w 0.15 · h 0.12 · d 0.23 | `leg_L/R_pivot` | (0, -0.38, 0.03) | (0, 0, 0) | licorice | 2 × 12 = **24** |
| halberd shaft | CreateCylinder | Cylinder Ø 0.04 · h 1.2 · N 6 | `prop_socket_R` | (0, 0.2, 0) | (0, 0, 0) | pepperW | **24** |
| cane hook (rise) | CreateBox | Box w 0.04 · h 0.1 · d 0.04 | `prop_socket_R` | (0, 0.85, 0) | (0, 0, 0) | pepper | **12** |
| cane hook (crown) | CreateBox | Box w 0.04 · h 0.04 · d 0.12 | `prop_socket_R` | (0, 0.92, 0.05) | (0, 0, 0) | pepperW | **12** |
| cane hook (drop) | CreateBox | Box w 0.04 · h 0.1 · d 0.04 | `prop_socket_R` | (0, 0.87, 0.1) | (0, 0, 0) | pepper | **12** |
| blade tip | CreatePolyhedron | Octahedron (type 1) r 0.06 | `prop_socket_R` | (0, 0.83, -0.06) | (0, 0, 0) | wafer | **8** |
| wafer buckler | CreateCylinder | Cylinder Ø 0.36 · h 0.04 · N 8 | `prop_socket_L` | (-0.02, 0, 0) | (0, 0, 90) | wafer | **32** |
| buckler boss | CreatePolyhedron | Octahedron (type 1) r 0.04 | `prop_socket_L` | (-0.05, 0, 0) | (0, 0, 0) | pepper | **8** |
| **Mesh total** | | | | | | | **688** |
| contact_shadow_disc | CreateDisc | r 0.32 · tessellation 10 | `npc_marshmallow_guard_root` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |
| **NPC total** | | | | | | | **698** (headroom +52) |

Group subtotals: Torso 160 · Head 80 · Helmet 148 · Limbs 192 · Prop 108 = **688**. Rest-pose bounds (generator): minY 0 m, body top 1.45 m, top incl. prop 1.45 m.

**Face check.** Eye centres at world (±0.075, 1.04, 0.19) m (rest pose), eye top at y 1.075, outer face at z 0.2. Head: a 10-sided prism of Ø0.40. Its flat front sits at 0.20·cos 18° = **0.190**, so protrusion is +0.010 (N = 10 already faces forward). Helmet: the brim ring's bottom is at local 0.29 (world 1.16), **0.085** above the eye top. The brim front (z 0.222) is 0.022 ahead of the eye, so the 25° margin is 0.085 − 0.010 = **0.075** ✓. The dome surface above the eyes is at local y 0.274 (gap 0.069 ✓). The dome is seated: its lower half is buried inside the head prism, whose top is at local 0.31, so the brim ring hides the dome's open edge from every angle.

**Build notes.**
- The pauldrons are listed in the torso group because the brief budgets them there, but they are **baked into `arm_L/R_mesh`** so they move with the shoulder.
- Halberd: the shaft is vertical, held 0.40 m above its butt. The hook is three boxes curling toward +Z (red / white / red). The blade tip octahedron points back (−Z) so it never faces Mikoy. The butt rests at world y 0.02, just above the ground.
- Buckler: `prop_socket_L` sits at the **outer** side of the left forearm (x −0.07). The disc is rotated z 90°, so its face looks toward −X (outward). Its inner face stays 0.11 m outside the torso drum (radius 0.26) at rest.

---

## 7. Sheet 3: Frosting Messenger (`npc_frosting_messenger`)

**Identity.** "Frosting Messenger". Height **1.28 m** (swirl tip). Silhouette archetype: a slim courier in a blueberry tunic and strawberry capelet, with a peaked cap, a vanilla swirl poking out of it, and a satchel on the left hip. Home: Tier 2 Frosting Terrace crossroads, on the south arc where the drawbridge lands (from the 78° to the 200° bearing). Anchor: the spoke 3 and spoke 4 sign posts. Prop: a scroll rod with a pennant in the right hand. Collider `r = 0.30 m`, `h = 1.28 m`. Walk 1.20 m/s, a brisk courier trot.

**Blueprint.**

```text
 y     FRONT                                                     SIDE (+Z →)
 1.28 ─              ^         swirl tip (3 stepped frustums)        ^
 1.18 ─            (~~~)       swirl tufts                          (~~)
 1.11 ─          [=======]     courier cap Ø0.30 (1.03–1.11)       [====]=
 1.05 ─          ‾‾‾‾‾‾‾‾‾‾    visor (front z 0.25, tilted up 10°)       ‾‾‾‾  visor z 0.13…0.25
 0.95 ─          (  ▮   ▮ )    dot eyes ±0.062 (outer z 0.170)      ( ▮)
 0.89 ─          ( ◆     ◆)    cheek dots                           (  )
 0.77 ─ ─ ─ ─ ─ ─ ─ neck / head_pivot ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.75 ─        /▔▔▔▔▔▔▔▔\      capelet collar Ø0.38               /▔▔\\  tails swing back
 0.73 ─   o  |  ╲tunic   |  o  shoulders ±0.21 · satchel strap     |  | \\ (secondary_pivot)
 0.53 ─ [▭▭] |___[■]_____| ⚑   satchel on L hip (−X), pennant R    |  |
 0.42 ─ ─ ─ ─ hips / pelvis_pivot (legs ±0.085) ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.25 ─         |  |  |  |     legs Ø0.095                         | |
 0.09 ─       ◢[___] [___]◣    cuffed boots + butter wing tabs   ◢[__>
 0.00 ═══════════════════════════ ground ══════════════════════════════════
```

**Palette.**

| Role | Hex | Used on |
| :--- | :--- | :--- |
| tunic | `#5C8AD6` | blueberry tunic, sleeves |
| icing | `#F28FB0` | strawberry capelet, tails, cap, pennant |
| vanilla | `#FFF3DD` | swirl hair, legs, scroll rod, letter tube |
| leather | `#8E5730` | satchel body, belt band, boots |
| leatherDark | `#6B3F22` | satchel flap + strap |
| butter | `#F4C95D` | visor, buckle, wing tabs |
| skin | `#F3D3B8` | face, hands |
| cheek | `#F5A3B7` | cheek dots |
| eye | `#18141C` | dot eyes |
| shadow | `#2E1E28` | contact shadow disc (fallback path, §2.B) |

**Pivots.**

| Pivot | Parent | Local offset (m) | Rest world position (m) |
| :--- | :--- | :--- | :--- |
| `pelvis_pivot` | `npc_frosting_messenger_root` | (0, 0.42, 0) | (0, 0.42, 0) |
| `torso_pivot` | `pelvis_pivot` | (0, 0, 0) | (0, 0.42, 0) |
| `head_pivot` | `torso_pivot` | (0, 0.35, 0) | (0, 0.77, 0) |
| `arm_L_pivot` | `torso_pivot` | (-0.21, 0.31, 0) | (-0.21, 0.73, 0) |
| `arm_R_pivot` | `torso_pivot` | (0.21, 0.31, 0) | (0.21, 0.73, 0) |
| `forearm_L_pivot` | `arm_L_pivot` | (0, -0.17, 0) | (-0.21, 0.56, 0) |
| `forearm_R_pivot` | `arm_R_pivot` | (0, -0.17, 0) | (0.21, 0.56, 0) |
| `prop_socket_L` | `forearm_L_pivot` | (0, -0.175, 0.02) | (-0.21, 0.385, 0.02) |
| `prop_socket_R` | `forearm_R_pivot` | (0, -0.175, 0.02) | (0.21, 0.385, 0.02) |
| `secondary_pivot` | `torso_pivot` | (0, 0.33, -0.15) | (0, 0.75, -0.15) |
| `leg_L_pivot` | `pelvis_pivot` | (-0.085, 0, 0) | (-0.085, 0.42, 0) |
| `leg_R_pivot` | `pelvis_pivot` | (0.085, 0, 0) | (0.085, 0.42, 0) |
| `prompt_anchor` | `npc_frosting_messenger_root` | (0, 1.63, 0) | (0, 1.63, 0) |

**Part-by-part mesh builder table.**

| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| tapered tunic | CreateCylinder | Frustum Øtop 0.3 · Øbot 0.4 · h 0.36 · N 6 | `torso_pivot` | (0, 0.17, 0) | (0, ff, 0) | tunic | **24** |
| piped capelet collar | CreateCylinder | Frustum Øtop 0.26 · Øbot 0.38 · h 0.08 · N 6 | `torso_pivot` | (0, 0.33, 0) | (0, ff, 0) | icing | **24** |
| capelet tail (secondary) | CreateBox | Box w 0.07 · h 0.2 · d 0.02 | `secondary_pivot` | (±0.05, -0.1, -0.01) | (0, 0, -8) | icing | 2 × 12 = **24** |
| waist belt band | CreateCylinder | Cylinder Ø 0.41 · h 0.05 · N 6 | `torso_pivot` | (0, 0.04, 0) | (0, ff, 0) | leather | **24** |
| belt buckle | CreateBox | Box w 0.07 · h 0.06 · d 0.02 | `torso_pivot` | (0, 0.04, 0.19) | (0, 0, 0) | butter | **12** |
| satchel body (left hip) | CreateBox | Box w 0.16 · h 0.14 · d 0.07 | `torso_pivot` | (-0.25, 0.06, 0.03) | (0, 0, 0) | leather | **12** |
| satchel flap | CreateBox | Box w 0.17 · h 0.06 · d 0.08 | `torso_pivot` | (-0.25, 0.12, 0.035) | (0, 0, 0) | leatherDark | **12** |
| satchel strap | CreateBox | Box w 0.04 · h 0.46 · d 0.02 | `torso_pivot` | (-0.04, 0.2, 0.163) | (0, 0, -35) | leatherDark | **12** |
| letter tube | CreateCylinder | Cylinder Ø 0.04 · h 0.16 · N 6 | `torso_pivot` | (-0.25, 0.17, 0.03) | (0, 0, 90) | vanilla | **24** |
| round head | CreateIcoSphere | IcoSphere r 0.17 · subdiv 2 · flat | `head_pivot` | (0, 0.17, 0) | (0, 0, 0) | skin | **80** |
| dot eye | CreateBox | Box w 0.036 · h 0.064 · d 0.02 | `head_pivot` | (±0.062, 0.18, 0.16) | (0, 0, 0) | eye | 2 × 12 = **24** |
| rosy cheek dot | CreatePolyhedron | Octahedron (type 1) r 0.022 | `head_pivot` | (±0.1, 0.12, 0.125) | (0, 0, 0) | cheek | 2 × 8 = **16** |
| swirl tuft 1 | CreateCylinder | Frustum Øtop 0.16 · Øbot 0.22 · h 0.06 · N 6 | `head_pivot` | (0, 0.36, -0.01) | (0, 0, 0) | vanilla | **24** |
| swirl tuft 2 | CreateCylinder | Frustum Øtop 0.1 · Øbot 0.15 · h 0.05 · N 6 | `head_pivot` | (0, 0.415, -0.02) | (0, ff, 0) | vanilla | **24** |
| swirl tuft 3 (tip) | CreateCylinder | Frustum Øtop 0.02 · Øbot 0.09 · h 0.06 · N 6 | `head_pivot` | (0, 0.47, -0.03) | (-15, 0, 0) | vanilla | **24** |
| courier cap crown | CreateCylinder | Cylinder Ø 0.3 · h 0.08 · N 6 | `head_pivot` | (0, 0.3, -0.005) | (0, ff, 0) | icing | **24** |
| cap visor | CreateBox | Box w 0.22 · h 0.02 · d 0.12 | `head_pivot` | (0, 0.275, 0.19) | (-10, 0, 0) | butter | **12** |
| upper arm | CreateCylinder | Cylinder Ø 0.085 · h 0.17 · N 6 | `arm_L/R_pivot` | (0, -0.085, 0) | (0, 0, 0) | tunic | 2 × 24 = **48** |
| forearm | CreateCylinder | Cylinder Ø 0.08 · h 0.14 · N 6 | `forearm_L/R_pivot` | (0, -0.07, 0) | (0, 0, 0) | tunic | 2 × 24 = **48** |
| hand | CreateBox | Box w 0.085 · h 0.07 · d 0.085 | `forearm_L/R_pivot` | (0, -0.175, 0) | (0, 0, 0) | skin | 2 × 12 = **24** |
| leg | CreateCylinder | Cylinder Ø 0.095 · h 0.35 · N 6 | `leg_L/R_pivot` | (0, -0.175, 0) | (0, 0, 0) | vanilla | 2 × 24 = **48** |
| cuffed boot | CreateBox | Box w 0.11 · h 0.09 · d 0.19 | `leg_L/R_pivot` | (0, -0.375, 0.03) | (0, 0, 0) | leather | 2 × 12 = **24** |
| boot wing tab | CreatePolyhedron | Tetrahedron (type 0) r 0.035 | `leg_L/R_pivot` | (±0.065, -0.35, -0.03) | (0, 0, 0) | butter | 2 × 4 = **8** |
| scroll rod | CreateCylinder | Cylinder Ø 0.03 · h 0.34 · N 6 | `prop_socket_R` | (0, 0.12, 0) | (0, 0, 0) | vanilla | **24** |
| pennant ribbon | CreateBox | Box w 0.16 · h 0.1 · d 0.01 | `prop_socket_R` | (0.08, 0.24, 0) | (0, 0, 0) | icing | **12** |
| **Mesh total** | | | | | | | **632** |
| contact_shadow_disc | CreateDisc | r 0.27 · tessellation 10 | `npc_frosting_messenger_root` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |
| **NPC total** | | | | | | | **642** (headroom +108) |

Group subtotals: Torso 108 · Satchel 60 · Head 120 · Hair + cap 108 · Limbs 200 · Prop 36 = **632**. Rest-pose bounds (generator): minY 0 m, body top 1.281 m, top incl. prop 1.281 m.

**Face check.** Eye centres at world (±0.062, 0.95, 0.16) m (rest pose), eye top at y 0.982, outer face at z 0.17. The head is a subdivision-2 IcoSphere of r 0.17. The ideal sphere surface at the eye is z 0.158, but facets can sit up to 0.006 lower, so **place the eye from the measured surface** (§2.D). The nominal outer face at 0.170 is +0.012. Visor: its bottom at the front edge is at local about 0.265, 0.053 above the eye top (local 0.212). Its front edge is 0.08 ahead of the eye, so the 25° margin is 0.265 − (0.212 + 0.466·0.08) = **0.016 ≥ 0.015** ✓. That margin is the tightest in the cast, so do not lower or lengthen the visor. The cap crown's flat front (z 0.13) is behind the eyes ✓.

**Build notes.**
- Capelet tails hang from `secondary_pivot` (local (0, 0.33, −0.15) on the torso) and sway on their own (§10.3). They are the only parts on that pivot, so they form one extra mesh.
- Satchel, strap and letter tube are on the **left** hip, so the right (pennant) arm swings freely. The strap runs from the left hip up to the right shoulder (z rotation −35°, so the top leans toward +X).
- The pennant ribbon sticks out toward +X, away from the body, and never crosses the face.

---

## 8. Sheet 4: Wafer Elder (`npc_wafer_elder`)

**Identity.** "Wafer Elder". Height **1.20 m** (cherry finial). Silhouette archetype: a short, robed sage with a tall sugar-plum mitre, a three-tier marshmallow beard, open amber spectacles and a pretzel staff. The robe hides the legs, and only the feet peek out. Home: Tier 3 Cherry Summit, circling between the key-gate pedestal and the sky-bridge view. Prop: a pretzel sugar staff in the right hand. Collider `r = 0.32 m`, `h = 1.20 m`. Walk 0.45 m/s, a measured and dignified shuffle.

**Blueprint.**

```text
 y     FRONT                                                     SIDE (+Z →)
 1.20 ─              ◆          cherry finial                        ◆   ★ staff star 1.18
 1.16 ─             /‾\         mitre upper (Øbot 0.20 → 0.04)       /\  ╬ pretzel loop
 1.04 ─           /‾‾‾‾‾\       mitre lower (Øbot 0.30)             /‾‾\ ║
 0.92 ─          |▔▔▔▔▔▔▔|      wafer head block Ø0.32 (N8, ff)     |   |║
 0.89 ─          | ▬   ▬ |      icing brows (bottom 0.867)          | ▬ |║
 0.81 ─          |(▮)-(▮)|      eyes ±0.065 INSIDE open hex rims    |(▮|◁ rims z 0.173…0.181
 0.72 ─          | ▓▓▓▓▓ |      beard tier 1                        | ▓▓║
 0.66 ─ ─ ─ ─ ─ ─ ─neck / head_pivot ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─║─
 0.62 ─   /\    ▓▓▓    /\      wide sleeves from shoulders ±0.20  /  ▓  ║
 0.56 ─  /  \ |[⬡]|   /  \     stole panels, key medallion        |  ⬡  ║
 0.39 ─  ▭   \|   |  /   ▭     hands (prop_socket_R 0.385)        |    ▭║
 0.36 ─ ─ ─ ─ ─ hips / pelvis_pivot (feet ±0.07) ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─║─
 0.18 ─        /       \       flared robe skirt Øbot 0.56        /    \║
 0.06 ─         [_]   [_]      feet peek out 0.10 × 0.06 × 0.16    [__>  ║
 0.01 ─       /_________\      skirt hem at 0.01                 /______\
 0.00 ═══════════════════════════ ground (staff foot at 0.00) ════════════╩
```

**Palette.**

| Role | Hex | Used on |
| :--- | :--- | :--- |
| robe | `#E3BA78` | golden wafer robe, sleeves |
| stole | `#6E3E5C` | plum-cocoa stole, mantle, hood, feet |
| beard | `#F5EEE1` | beard + eyebrows |
| skin | `#E8C9A4` | wafer face, hands |
| mitre | `#8C4E78` | sugar-plum mitre |
| cherry | `#C9303E` | finial |
| amber | `#D99B38` | spectacle rims + bridge, medallion, star |
| pretzel | `#9C5A2E` | staff shaft + pretzel loop |
| eye | `#18141C` | dot eyes |
| shadow | `#2E1E28` | contact shadow disc (fallback path, §2.B) |

**Pivots.**

| Pivot | Parent | Local offset (m) | Rest world position (m) |
| :--- | :--- | :--- | :--- |
| `pelvis_pivot` | `npc_wafer_elder_root` | (0, 0.36, 0) | (0, 0.36, 0) |
| `torso_pivot` | `pelvis_pivot` | (0, 0, 0) | (0, 0.36, 0) |
| `head_pivot` | `torso_pivot` | (0, 0.3, 0) | (0, 0.66, 0) |
| `arm_L_pivot` | `torso_pivot` | (-0.2, 0.26, 0) | (-0.2, 0.62, 0) |
| `arm_R_pivot` | `torso_pivot` | (0.2, 0.26, 0) | (0.2, 0.62, 0) |
| `forearm_L_pivot` | `arm_L_pivot` | (0, -0.2, 0) | (-0.2, 0.42, 0) |
| `forearm_R_pivot` | `arm_R_pivot` | (0, -0.2, 0) | (0.2, 0.42, 0) |
| `prop_socket_L` | `forearm_L_pivot` | (0, -0.035, 0.03) | (-0.2, 0.385, 0.03) |
| `prop_socket_R` | `forearm_R_pivot` | (0, -0.035, 0.03) | (0.2, 0.385, 0.03) |
| `leg_L_pivot` | `pelvis_pivot` | (-0.07, 0, 0) | (-0.07, 0.36, 0) |
| `leg_R_pivot` | `pelvis_pivot` | (0.07, 0, 0) | (0.07, 0.36, 0) |
| `prompt_anchor` | `npc_wafer_elder_root` | (0, 1.55, 0) | (0, 1.55, 0) |

**Part-by-part mesh builder table.**

| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| robe skirt (flared) | CreateCylinder | Frustum Øtop 0.38 · Øbot 0.56 · h 0.35 · N 6 | `torso_pivot` | (0, -0.175, 0) | (0, ff, 0) | robe | **24** |
| robe upper | CreateCylinder | Frustum Øtop 0.28 · Øbot 0.38 · h 0.3 · N 6 | `torso_pivot` | (0, 0.15, 0) | (0, ff, 0) | robe | **24** |
| stole front panel | CreateBox | Box w 0.08 · h 0.34 · d 0.02 | `torso_pivot` | (±0.07, 0.12, 0.16) | (0, 0, 6) | stole | 2 × 12 = **24** |
| mantle shoulder panel | CreateBox | Box w 0.14 · h 0.03 · d 0.3 | `torso_pivot` | (±0.11, 0.29, 0) | (0, 0, 0) | stole | 2 × 12 = **24** |
| key medallion | CreateCylinder | Cylinder Ø 0.09 · h 0.015 · N 6 | `torso_pivot` | (0, 0.2, 0.175) | (90, 0, 0) | amber | **24** |
| back hood / shawl | CreateBox | Box w 0.26 · h 0.14 · d 0.06 | `torso_pivot` | (0, 0.27, -0.15) | (0, 0, 0) | stole | **12** |
| wafer head block | CreateCylinder | Cylinder Ø 0.32 · h 0.26 · N 8 | `head_pivot` | (0, 0.13, 0) | (0, ff, 0) | skin | **32** |
| dot eye | CreateBox | Box w 0.034 · h 0.058 · d 0.02 | `head_pivot` | (±0.065, 0.145, 0.148) | (0, 0, 0) | eye | 2 × 12 = **24** |
| spectacle rim (open hex) | createHexRim (custom) | Hex rim r_out 0.052 · r_in 0.04 · depth 0.008 | `head_pivot` | (±0.065, 0.145, 0.177) | (0, 0, 0) | amber | 2 × 24 = **48** |
| spectacle bridge | CreateBox | Box w 0.05 · h 0.012 · d 0.008 | `head_pivot` | (0, 0.16, 0.177) | (0, 0, 0) | amber | **12** |
| icing eyebrow | CreateBox | Box w 0.08 · h 0.025 · d 0.03 | `head_pivot` | (±0.065, 0.225, 0.16) | (0, 0, -8) | beard | 2 × 12 = **24** |
| beard tier 1 | CreateBox | Box w 0.24 · h 0.08 · d 0.06 | `head_pivot` | (0, 0.055, 0.15) | (0, 0, 0) | beard | **12** |
| beard tier 2 | CreateBox | Box w 0.18 · h 0.08 · d 0.05 | `head_pivot` | (0, -0.01, 0.15) | (0, 0, 0) | beard | **12** |
| beard tier 3 | CreateBox | Box w 0.1 · h 0.08 · d 0.04 | `head_pivot` | (0, -0.075, 0.14) | (0, 0, 0) | beard | **12** |
| sugar-cone mitre (lower) | CreateCylinder | Frustum Øtop 0.22 · Øbot 0.3 · h 0.12 · N 6 | `head_pivot` | (0, 0.32, -0.01) | (0, ff, 0) | mitre | **24** |
| sugar-cone mitre (upper) | CreateCylinder | Frustum Øtop 0.04 · Øbot 0.2 · h 0.12 · N 6 | `head_pivot` | (0, 0.44, -0.02) | (0, ff, 0) | mitre | **24** |
| cherry finial | CreatePolyhedron | Octahedron (type 1) r 0.025 | `head_pivot` | (0, 0.515, -0.02) | (0, 0, 0) | cherry | **8** |
| wide sleeve | CreateCylinder | Frustum Øtop 0.1 · Øbot 0.16 · h 0.2 · N 6 | `arm_L/R_pivot` | (0, -0.1, 0) | (0, 0, 0) | robe | 2 × 24 = **48** |
| hand | CreateBox | Box w 0.07 · h 0.06 · d 0.07 | `forearm_L/R_pivot` | (0, -0.035, 0) | (0, 0, 0) | skin | 2 × 12 = **24** |
| foot (peeking) | CreateBox | Box w 0.1 · h 0.06 · d 0.16 | `leg_L/R_pivot` | (0, -0.33, 0.06) | (0, 0, 0) | stole | 2 × 12 = **24** |
| staff shaft | CreateCylinder | Cylinder Ø 0.04 · h 1 · N 8 | `prop_socket_R` | (0, 0.115, 0) | (0, 0, 0) | pretzel | **32** |
| pretzel loop (base bar) | CreateBox | Box w 0.12 · h 0.03 · d 0.03 | `prop_socket_R` | (0, 0.63, 0) | (0, 0, 0) | pretzel | **12** |
| pretzel loop (side) | CreateBox | Box w 0.03 · h 0.1 · d 0.03 | `prop_socket_R` | (±0.05, 0.68, 0) | (0, 0, 15) | pretzel | 2 × 12 = **24** |
| sugar star | CreatePolyhedron | Octahedron (type 1) r 0.035 | `prop_socket_R` | (0, 0.76, 0) | (0, 0, 0) | amber | **8** |
| **Mesh total** | | | | | | | **536** |
| contact_shadow_disc | CreateDisc | r 0.29 · tessellation 10 | `npc_wafer_elder_root` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |
| **NPC total** | | | | | | | **546** (headroom +204) |

Group subtotals: Robe 132 · Head 176 · Hat 56 · Limbs 96 · Prop 76 = **536**. Rest-pose bounds (generator): minY 0 m, body top 1.2 m, top incl. prop 1.2 m.

**Face check.** Eye centres at world (±0.065, 0.805, 0.148) m (rest pose), eye top at y 0.834, outer face at z 0.158. The head is an 8-sided prism of Ø0.32 with `ff = π/8`. Its flat front is at 0.16·cos 22.5° = **0.148**, so protrusion is +0.010.
- **Spectacles:** `createHexRim` gives 24 tris per rim, as a front annulus (6 quads, 12 tris) plus an outer wall (6 quads, 12 tris). Two rims make 48, plus the 12-tri bridge box, for 60. Outer radius 0.052, inner radius 0.040, depth 0.008. The rim's back face is at z 0.173, which is **0.015** in front of the eye's outer face ✓.
- **No lens:** there is no polygon inside the inner radius. Test G6 casts a ray from the eye centre along +Z and requires the first hit to be nothing (§13.2).
- **Visibility at 45° yaw:** the hole moves (0.015 + 0.008)·tan 45° = 0.023 m relative to the eye. The eye's far corner then sits at 0.023 + 0.017 = **0.040 ≤ r_in 0.040**, so the whole eye stays visible ✓.
- **Brows:** the tilted bottom is at local 0.207, **0.033** above the eye top. They sit 0.017 ahead, so the 25° margin is 0.025 ✓.
- **Beard:** the top is at local 0.095, **0.021** below the eye bottom (0.116) ✓.

**Build notes.**
- The robe skirt hangs from `torso_pivot` (not the legs), so it never splits when the legs move. The breathing scale (§10.3) shortens the skirt by at most 0.005 m, keeping the hem at least 0.005 m above the ground.
- The legs are hidden. `leg_L/R_mesh` is just the peeking foot box. A reduced `A_leg` (§10.2) keeps the toes from poking through the hem.
- Sleeves are wide frustums, wider at the cuff. There is no forearm mesh: `forearm_*_pivot` carries only the hand (and the staff on the right).

---

## 9. Sheet 5: Macaron Child (`npc_macaron_child`)

**Identity.** "Macaron Child". Height **1.00 m** (beret pip). Silhouette archetype: a chibi kid with an oversized round head, a raspberry macaron beret, side hair puffs, a pistachio macaron backpack and big coral sneakers. Home: roams Tier 1 and Tier 2, crossing by the Bounce Pad (§11.5). Anchor: the rooftop secret it points at. Prop: a mini pinwheel that spins on its own pivot. Collider `r = 0.26 m`, `h = 1.00 m`. Walk 1.35 m/s, a bouncy skip-trot.

**Blueprint.**

```text
 y     FRONT                                                     SIDE (+Z →)
 1.00 ─              ◆          beret pip                            ◆
 0.95 ─          ▁▄██████▄▁     macaron beret shell Ø0.31, tilted back  ▄██▄
 0.88 ─         ▕▔▔cream▔▔▏     cream band Ø0.28 (head top 0.93)    ▔▔▔
 0.82 ─        .-''''''''-.     chibi head rX 0.21 rY 0.20        .-''-.
 0.72 ─  ()   |  ▮▮    ▮▮  |  () eyes ±0.075, 0.045 × 0.085 (chibi) |  ▮▮|  outer z 0.206
 0.67 ─        | ◆        ◆ |    blush chips, side puffs ±0.20     |    |
 0.53 ─ ─ ─ ─ ─ ─ ─ neck / head_pivot ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.50 ─   o  /▔▔▔▔▔▔\  o ✣    shoulders ±0.16 · pinwheel up front  (◉)|  |  macaron pack
 0.38 ─   ▭  |tunic |  ▭ |    tunic Øbot 0.32                      (◉)|  |  z −0.125…−0.255
 0.30 ─ ─ ─ ─ ─ hips / pelvis_pivot (legs ±0.07) ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
 0.18 ─         |  | |  |      legs Ø0.09 (N5)                      | |
 0.08 ─       [_____][_____]   oversized sneakers 0.12 × 0.08 × 0.19 [___>
 0.00 ═══════════════════════════ ground ═══════════════════════════════════
```

**Palette.**

| Role | Hex | Used on |
| :--- | :--- | :--- |
| pistachio | `#9BD18B` | macaron backpack shells |
| lemon | `#FFF0A8` | cream filling, beret band, straps, stick, hub |
| raspberry | `#E46B8C` | beret shell + pip, pinwheel blades |
| tunic | `#7D8CE0` | lavender-blue tunic, sleeves, legs |
| coral | `#E67A63` | sneakers |
| skin | `#F3D3B8` | face, forearms, hands |
| blush | `#F4A0A8` | blush chips |
| hair | `#8A5A3C` | side hair puffs |
| eye | `#18141C` | dot eyes |
| shadow | `#2E1E28` | contact shadow disc (fallback path, §2.B) |

**Pivots.**

| Pivot | Parent | Local offset (m) | Rest world position (m) |
| :--- | :--- | :--- | :--- |
| `pelvis_pivot` | `npc_macaron_child_root` | (0, 0.3, 0) | (0, 0.3, 0) |
| `torso_pivot` | `pelvis_pivot` | (0, 0, 0) | (0, 0.3, 0) |
| `head_pivot` | `torso_pivot` | (0, 0.23, 0) | (0, 0.53, 0) |
| `arm_L_pivot` | `torso_pivot` | (-0.16, 0.2, 0) | (-0.16, 0.5, 0) |
| `arm_R_pivot` | `torso_pivot` | (0.16, 0.2, 0) | (0.16, 0.5, 0) |
| `forearm_L_pivot` | `arm_L_pivot` | (0, -0.12, 0) | (-0.16, 0.38, 0) |
| `forearm_R_pivot` | `arm_R_pivot` | (0, -0.12, 0) | (0.16, 0.38, 0) |
| `prop_socket_L` | `forearm_L_pivot` | (0, -0.12, 0.02) | (-0.16, 0.26, 0.02) |
| `prop_socket_R` | `forearm_R_pivot` | (0, -0.12, 0.02) | (0.16, 0.26, 0.02) |
| `pinwheel_spin_pivot` | `prop_socket_R` | (0, 0.34, 0.02) | (0.16, 0.6, 0.04) |
| `leg_L_pivot` | `pelvis_pivot` | (-0.07, 0, 0) | (-0.07, 0.3, 0) |
| `leg_R_pivot` | `pelvis_pivot` | (0.07, 0, 0) | (0.07, 0.3, 0) |
| `prompt_anchor` | `npc_macaron_child_root` | (0, 1.35, 0) | (0, 1.35, 0) |

**Part-by-part mesh builder table.**

| Part | Builder | Dimensions (m) | Parent pivot | Local centre (x, y, z) | Rotation (°, x y z) | Colour role | Tris |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| short tunic | CreateCylinder | Frustum Øtop 0.26 · Øbot 0.32 · h 0.24 · N 6 | `torso_pivot` | (0, 0.11, 0) | (0, ff, 0) | tunic | **24** |
| macaron pack shell (inner) | CreateCylinder | Cylinder Ø 0.26 · h 0.05 · N 8 | `torso_pivot` | (0, 0.13, -0.15) | (90, 0, 0) | pistachio | **32** |
| macaron pack cream | CreateCylinder | Cylinder Ø 0.23 · h 0.03 · N 8 | `torso_pivot` | (0, 0.13, -0.19) | (90, 0, 0) | lemon | **32** |
| macaron pack shell (outer) | CreateCylinder | Cylinder Ø 0.26 · h 0.05 · N 8 | `torso_pivot` | (0, 0.13, -0.23) | (90, 0, 0) | pistachio | **32** |
| pack strap | CreateBox | Box w 0.04 · h 0.2 · d 0.02 | `torso_pivot` | (±0.07, 0.13, 0.135) | (0, 0, 0) | lemon | 2 × 12 = **24** |
| chibi head | CreateIcoSphere | IcoSphere rX 0.21 · rY 0.2 · rZ 0.21 · subdiv 2 · flat | `head_pivot` | (0, 0.2, 0) | (0, 0, 0) | skin | **80** |
| dot eye (chibi) | CreateBox | Box w 0.045 · h 0.085 · d 0.022 | `head_pivot` | (±0.075, 0.19, 0.195) | (0, 0, 0) | eye | 2 × 12 = **24** |
| blush chip | CreatePolyhedron | Octahedron (type 1) r 0.026 | `head_pivot` | (±0.12, 0.135, 0.158) | (0, 0, 0) | blush | 2 × 8 = **16** |
| beret cream band | CreateCylinder | Cylinder Ø 0.28 · h 0.03 · N 8 | `head_pivot` | (0, 0.345, -0.02) | (0, ff, 0) | lemon | **32** |
| beret macaron shell | CreateCylinder | Cylinder Ø 0.31 · h 0.06 · N 8 | `head_pivot` | (0, 0.39, -0.02) | (-12, ff, 0) | raspberry | **32** |
| beret pip | CreatePolyhedron | Octahedron (type 1) r 0.025 | `head_pivot` | (0, 0.445, -0.03) | (0, 0, 0) | raspberry | **8** |
| side hair puff | CreateCylinder | Cylinder Ø 0.1 · h 0.08 · N 6 | `head_pivot` | (±0.2, 0.22, -0.03) | (0, 0, 90) | hair | 2 × 24 = **48** |
| upper arm | CreateCylinder | Cylinder Ø 0.075 · h 0.12 · N 5 | `arm_L/R_pivot` | (0, -0.06, 0) | (0, 0, 0) | tunic | 2 × 20 = **40** |
| forearm | CreateCylinder | Cylinder Ø 0.07 · h 0.09 · N 5 | `forearm_L/R_pivot` | (0, -0.045, 0) | (0, 0, 0) | skin | 2 × 20 = **40** |
| hand | CreateBox | Box w 0.07 · h 0.06 · d 0.07 | `forearm_L/R_pivot` | (0, -0.12, 0) | (0, 0, 0) | skin | 2 × 12 = **24** |
| short leg | CreateCylinder | Cylinder Ø 0.09 · h 0.24 · N 5 | `leg_L/R_pivot` | (0, -0.12, 0) | (0, 0, 0) | tunic | 2 × 20 = **40** |
| oversized sneaker | CreateBox | Box w 0.12 · h 0.08 · d 0.19 | `leg_L/R_pivot` | (0, -0.26, 0.035) | (0, 0, 0) | coral | 2 × 12 = **24** |
| pinwheel stick | CreateCylinder | Cylinder Ø 0.02 · h 0.36 · N 5 | `prop_socket_R` | (0, 0.16, 0) | (0, 0, 0) | lemon | **20** |
| pinwheel blade (×4 at ±X, ±Y) | CreatePolyhedron | Tetrahedron (type 0) r 0.05 | `pinwheel_spin_pivot` | (0.05, 0, 0) | (0, 0, 0) | raspberry | 4 × 4 = **16** |
| pinwheel hub | CreatePolyhedron | Octahedron (type 1) r 0.018 | `pinwheel_spin_pivot` | (0, 0, 0.01) | (0, 0, 0) | lemon | **8** |
| **Mesh total** | | | | | | | **596** |
| contact_shadow_disc | CreateDisc | r 0.23 · tessellation 10 | `npc_macaron_child_root` | (0, 0.015, 0) | (90, 0, 0) | shadow | **10** |
| **NPC total** | | | | | | | **606** (headroom +144) |

Group subtotals: Torso 144 · Head 120 · Beret + hair 120 · Limbs 168 · Prop 44 = **596**. Rest-pose bounds (generator): minY 0 m, body top 1 m, top incl. prop 1 m.

**Face check.** Eye centres at world (±0.075, 0.72, 0.195) m (rest pose), eye top at y 0.762, outer face at z 0.206. The head is a subdivision-2 IcoSphere with rX 0.21 and rY 0.20. The ideal surface at the eye is z 0.196, so the nominal protrusion is +0.010. Place the eye from the measured surface (§2.D). The beret band's bottom is at local 0.33, **0.098** above the eye top. The shell's flat front (z 0.123) is behind the eyes ✓. The blush chips are 0.03 below the eyes and do not overlap them.

**Build notes.**
- **Pinwheel:** the 4 tetrahedron blades sit at `(±0.05, 0, 0)` and `(0, ±0.05, 0)` on `pinwheel_spin_pivot`, each turned so a face looks +Z. The hub octahedron sits at z +0.01. Together they are the separate mesh `npc_macaron_child_pinwheel`, parented to `pinwheel_spin_pivot`, which spins with `rotation.z += dt * ω` (§10.2). The stick stays in `forearm_R_mesh`.
- The backpack shells are cylinders rotated x 90°, stacked along −Z behind the back. The straps are on the **front** of the tunic (z +0.135).
- Side hair puffs are short 6-sided prisms rotated z 90° (axis along X), sticking out at x ±0.20.

---

## 10. Procedural animation (no external keyframes)

All formulas are pure maths in `src/logic/npcAnimCore.js`. It has no Babylon import and returns plain numbers. `npcAnimator.js` copies those numbers onto the pivots. The pose function can be tested in Node exactly like `npcPose` in `npcGeo.js`.

### 10.1 Inputs and gait weight

```js
const dt = Math.min(rawDt, 0.05);                          // clamp: a frame hitch never makes a limb jump
const speedRatio = clamp(state.speed / cfg.walkSpeed, 0, 1);
// gait weight w eases between standing (0) and walking (1) so starts and stops never pop
w += (speedRatio > 0.05 ? 1 - w : -w) * Math.min(1, 6 * dt);
phase = (phase + 2 * Math.PI * cfg.strideFreq * speedRatio * dt) % (2 * Math.PI);
const s = Math.sin(phase);
```

### 10.2 Walk cycle

The leg amplitude is derived from speed, so feet do not skate. A stance foot moves `2·L·sin A_leg` per stride cycle, so:

`A_leg = asin( min(0.9, v / (2 · L · strideFreq)) )`, where `L` = hip height (the leg pivot height above the ground).

| Equation (per frame) | Notes |
| :--- | :--- |
| `leg_L.rotation.x = +A_leg · w · g(s)`, `leg_R.rotation.x = −A_leg · w · g(s)` | `g(s) = s` by default. Guard: `g(s) = sign(s)·|s|^0.6` (stiff, stomping march). |
| `arm_L.rotation.x = −A_arm · w · s · (1 − stab_L) + rest.armLx`, `arm_R.rotation.x = +A_arm · w · s · (1 − stab_R) + rest.armRx` | The arm swings against the same-side leg (left leg back, so the left arm forward). `stab` holds prop arms steady. |
| `forearm_X.rotation.x = rest.foreX − A_elbow · w · max(0, ±s) · (1 − stab_X)` | The elbow flexes only on the forward swing (`+s` for the left, `−s` for the right). `A_elbow = 0.5 · A_arm`. |
| `pelvis.position.y = restHipY + A_bob · w · b(|s|)` | Double-frequency bob. `b(x) = x` by default. Child skip: `b(x) = x^0.5`, which gives a springier hop. |
| `pelvis.rotation.z = waddleRoll · w · s` | Baker waddle (largest), others small. |
| `torso.rotation.x = leanPitch · w` | Positive leans forward (Messenger trot). The Guard's negative value means chest up. |
| `pinwheel_spin_pivot.rotation.z += dt · (4.5 + 6 · speedRatio)` (Child) | Always spins: 4.5 rad/s standing, up to 10.5 rad/s skipping. Wrap at 2π. |

**Rest pose** (added to every state, so the props are held):

| NPC | `arm_L` (x, z) | `arm_R` (x, z) | `forearm_L.x` | `forearm_R.x` | Why |
| :--- | :--- | :--- | ---: | ---: | :--- |
| Baker | (0, −0.05) | (0, +0.05) | 0 | **−0.90** | Rolling pin held forward and down, clear of the belly |
| Guard | (0, **−0.12**) | (0, **+0.12**) | **−0.25** | **−0.35** | The bulky drums push the arms out; buckler raised; halberd planted |
| Messenger | (0, −0.04) | (0, +0.04) | 0 | **−0.50** | Pennant held up for show |
| Elder | (0, −0.06) | (0, +0.06) | 0 | **−0.30** | The staff leans a little forward |
| Child | (0, −0.05) | (0, +0.05) | 0 | **−0.70** | Pinwheel held up in front of the chest |

Negative `forearm.x` lifts the forearm forward (§2.A). Positive `arm_R.z` and negative `arm_L.z` move each arm outward.

**Per-NPC parameters.**

| Param | Baker | Guard | Messenger | Elder | Child | Unit |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| `walkSpeed` (max) | 0.65 | 0.85 | 1.20 | 0.45 | 1.35 | m/s |
| `L` (hip height) | 0.40 | 0.44 | 0.42 | 0.36 | 0.30 | m |
| `strideFreq` | 1.6 | 2.0 | 2.3 | 1.2 | 3.2 | cycles/s at full speed |
| `A_leg` (no-skate formula) | 0.53 | 0.50 | 0.67 | 0.55 × **0.35** = 0.19 | 0.78 | rad |
| `A_arm` | 0.35 | 0.25 | 0.55 | 0.15 | 0.60 | rad |
| `A_bob` | 0.025 | 0.018 | 0.030 | 0.008 | 0.060 | m |
| `waddleRoll` | 0.08 | 0.00 | 0.02 | 0.02 | 0.03 | rad |
| `leanPitch` | 0.02 | −0.03 | 0.08 | 0.06 | 0.04 | rad |
| `stab_R` / `stab_L` (propStabilizeFactor) | 0.70 / 0 | 0.85 / 0.85 | 0.50 / 0 | 0.80 / 0 | 0.40 / 0 | 0..1 |
| Personality | waddle | stomp `g(s)` | forward lean | glide (feet under robe) | skip `b(x)`, spinning pinwheel | |

The Elder's `A_leg` is deliberately 35% of the no-skate value. The feet slide a little under the robe, which reads as a glide and keeps the toes inside the hem. It is the only exception to the no-skate rule.

**Prop clipping guarantees** (checked by G8, §13.2, by sweeping one full cycle at full speed):
- Baker pin: it stays at least 0.02 m outside the torso.
- Guard halberd shaft: it stays at least 0.05 m outside the torso drums and boots.
- Guard buckler: it stays at least 0.05 m outside the torso.
- Child pinwheel blades: they stay at least 0.03 m from the head and torso.

### 10.3 Idle breathing and ambient life

```js
idlePhase += dt * 2 * Math.PI * 0.25;                                   // one breath every 4 s
torso.scaling.y = 1 + 0.015 * Math.sin(idlePhase);
head.rotation.y = 0.25 * (1 - w) * Math.sin(idlePhase * 0.37 + seed);   // slow glance, only while standing
secondary.rotation.x = 0.06 * Math.sin(idlePhase * 1.3) + 0.12 * speedRatio; // tails stream back while trotting
```

`seed` is a per-NPC constant (index × 1.7) so the five NPCs never glance in sync.

### 10.4 Dialogue / interaction pose (`TALK`)

```js
yaw = turnToward(yaw, faceYaw(npc, player), 4.5 * dt);   // shortest angle, maxTurnRate 4.5 rad/s (reuse src/logic/npcPatrol.js)
w  -= w * Math.min(1, 6 * dt);                           // the walk phase fades out smoothly; the legs settle into the rest pose
talkPhase += dt;
head.rotation.x = 0.08 * Math.max(0, Math.sin(talkPhase * 2 * Math.PI * 1.2)); // gentle nod (positive = forward)
freeForearm.rotation.x = rest - 0.5 * (0.5 + 0.5 * Math.sin(talkPhase * 2 * Math.PI * 0.8)); // talking-hand lift
```

The "free" forearm is the left one for the Baker, Messenger, Elder and Child. The Guard has none (both hands are busy), so it nods only.

---

## 11. Patrol logic and interaction hooks (pure, Node-testable)

### 11.1 Architecture rule

`src/logic/npcPatrolCore.js` (the brief's `src/npcs/npcPatrolCore.ts`, see D1) has **zero Babylon or DOM imports**. It reuses `wrapAngle`, `angleDiff`, `turnToward` and `faceYaw` from `src/logic/npcPatrol.js` instead of duplicating them.

### 11.2 Interfaces (the contract; written as JSDoc `@typedef` in the repo)

```ts
interface Vec2 { x: number; z: number }
interface Vec3 { x: number; y: number; z: number }

type SegmentMode = 'WALK' | 'HOP';            // HOP: scripted parabola between tiers (Child only)

interface NpcWaypoint {
  x: number; y: number; z: number;            // world metres (y = tier floor, or pad top for the bounce pad)
  dwellSec: number;                           // 0 = walk straight through
  lookYaw?: number;                           // yaw to face while dwelling (rad, 0 = +Z)
  tag?: string;                               // e.g. 'CROSSROADS', used by hints and tests
  mode?: SegmentMode;                         // how to travel FROM this waypoint to the next (default 'WALK')
}

interface NpcPatrolConfig {
  id: NpcId;                                  // one of the 5 ids, nothing else
  waypoints: NpcWaypoint[];                   // closed loop, 4–8 points, last → first
  walkSpeed: number;                          // m/s
  accel: number;                              // m/s², default 3
  decel: number;                              // m/s², default 6
  turnRate: number;                           // rad/s while walking, default 5
  talkTurnRate: number;                       // rad/s toward the player, 4.5
  arriveRadius: number;                       // default 0.4 m
  colliderRadius: number;
  hopSec?: number;                            // HOP duration (Child 1.1 s up, 0.9 s down)
  hopApex?: number;                           // HOP height above the straight line (Child 1.5 m)
}

interface NpcPatrolState {
  waypointIndex: number;                      // index of the waypoint being walked TO
  dwellRemaining: number;                     // s
  position: Vec3;
  yaw: number;                                // rad
  speed: number;                              // m/s (horizontal)
  animState: 'WALK' | 'DWELL' | 'TALK' | 'HOP';   // 'HOP' extends the brief's three states for the tier link
  hopT?: number;                              // 0..1 while hopping
  laps: number;
}

interface NpcStepContext {
  interactTarget?: Vec3 | null;               // the player, when THIS NPC has dialogue focus
  blockers?: Vec2[];                          // other NPCs + player, for yielding
  groundY?: (x: number, z: number, hintY: number) => number;  // tier-height snap hook
}

declare function stepNpcPatrol(state: NpcPatrolState, config: NpcPatrolConfig, dt: number, ctx?: NpcStepContext): NpcPatrolState;
```

### 11.3 `stepNpcPatrol` algorithm (deterministic, mutates and returns `state`)

1. `dt = min(dt, 0.05)`. If `dt ≤ 0`, return unchanged.
2. **TALK.** If `ctx.interactTarget` is set:
   - Set `animState = 'TALK'` and brake: `speed = max(0, speed − decel·dt)`.
   - Turn toward the target at `talkTurnRate`.
   - Position does not change except for the braking slide. `waypointIndex` and `dwellRemaining` are kept, so it resumes exactly where it stopped.
   - Return.
3. **HOP.** If `animState === 'HOP'`:
   - `hopT += dt / hopSec`, then `u = min(1, hopT)`.
   - Position: `xz = lerp(a, b, u)`, `y = lerp(a.y, b.y, u) + 4·hopApex·u·(1−u)`.
   - Yaw faces b.
   - At `u = 1`, snap to b, set `waypointIndex = next` and `animState = 'DWELL'` with b's `dwellSec`.
   - Return.
4. **DWELL.** If `dwellRemaining > 0`:
   - Set `animState = 'DWELL'`, brake, and turn toward `lookYaw` (if set) at `turnRate`.
   - `dwellRemaining −= dt`.
   - Return.
5. **Start of segment.** Let `prev = waypoints[(i−1+n)%n]`. If `prev.mode === 'HOP'` and the NPC stands on prev, set `animState = 'HOP'`, `hopT = 0`, and return.
6. **WALK.**
   - Desired yaw is `faceYaw(pos, wp)`. Turn at `turnRate`.
   - Target speed is `walkSpeed`, or 0 if any blocker is within 1.15 m in a ±60° cone ahead, or touching. This is the same rule as `mustYield` in `npcPatrol.js`, applied to the player **and** the other NPCs, so two NPCs never walk through each other. Accelerate or decelerate toward the target speed.
   - Move: `step = min(speed·dt, dist)`. Never overshoot the waypoint (this guarantees `|Δpos| ≤ speed·dt + ε`).
   - `y = ctx.groundY ? ctx.groundY(x, z, wp.y) : lerp(prevWp.y, wp.y, progress)`.
   - On arrival (`dist ≤ arriveRadius` and the move ends on it): `dwellRemaining = wp.dwellSec` and `waypointIndex = (i+1) % n`. Increment `laps` when wrapping to 0.
7. Guard rails: if any coordinate is non-finite, restore the last valid state and set `animState = 'DWELL'`. This never happens in tests and is asserted (§13.1).

### 11.4 Hub constants (placeholders from the Stage 3 flow map, `src/logic/dessertHub.js`)

> **Outdated scale (owner 2026-12-19, T133b):** the built hub is **2× wider** (Tier 1 r 32, Tier 2 r 20, Tier 3 r 12; same heights). Before the NPC build, regenerate these constants from `public/stages/candy.json` and re-run `team/plans/tools/dessert-npc-tdd-gen.mjs` for new routes.

All values are in metres. The flow map's `u` (east) is world `+X` and `v` (north) is world `+Z`. The hub centre is at the world origin. **Bearings** in this TDD are measured from +X toward +Z (east = 0°, north = 90°, south = −90°). They are **configurable against the final Stage 3 hub layout constants**.

| Constant | Value | Source in the flow map |
| :--- | :--- | :--- |
| `TIER1` | floor y 0. Walkable ring between the Tier-2 drum (12-gon, r 10, rotated 15°) and the octagon rim (r 16, rotated 22.5°). | Wafer Courtyard |
| `TIER2` | floor y +12. Ring between the summit column (12-gon, r 6) and the terrace rim (12-gon, r 10). | Frosting Terrace |
| `TIER3` | floor y +28. Disc inside the summit rim (12-gon, r 6). | Cherry Summit |
| `BOUNCE_PAD` | centre (−6.2, 0.35, −12.2), radius 2.0. Drum top y 0.35 (T133). | Jelly Bounce Drum + Chocolate-Bar Drawbridge |
| `KEY_PEDESTAL_T1` | (−12.6, 0, −6.2), radius 1.4 (moved in T133, clear of gate S1) | "2 keys → Tier 2" pedestal |
| `SPAWN_ARRIVAL` | (0, 0, −14.0), radius 2.0 | where the entry bridge enters the courtyard |
| `ELEVATOR_PEDESTAL` | (5.4, 12, −6.4), radius 1.1 | "4-key elevator" pedestal |
| `ELEVATOR_SHAFT` | box x 5.7…8.1, z −3.4…−1.0, y 12…29 | wafer elevator |
| `CHERRY_LANDMARK` | (0, 28, 0.5), radius 1.4 | summit cherry |
| `KEY_GATE_PEDESTAL_T3` | (−3.2, 28, 2.6), radius 0.9 (moved in T133, clear of gate S5) | summit key-gate pedestal |
| `ELEVATOR_LANDING` | (5.0, 28, −1.6), radius 1.2; gangplank x 5.15–5.96 at z −2.2 (T133) | where the Sundae Lift lets Mikoy off |
| `ROOFTOP_SECRET` | (6.9, 29, −2.2) | "rooftop secret" marker on the elevator roof |

**Clearance rules** (enforced by test P8, §13.1). Waypoints keep at least `colliderRadius + 0.6 m` from every tier edge. Walking segments, sampled at 20 points each, keep at least `colliderRadius + 0.3 m`. Waypoints and segments keep at least `keepOutRadius + colliderRadius + 0.4 m` from every landmark above. HOP segments are exempt while airborne. The Child's pad endpoints are the only points allowed on the bounce pad. Note: the Child's HOP and the pad top (0.6) in §11.5 predate T133; when the NPCs are built, use the drum top 0.35 and the T133 bounce arc, and route the Elder against the moved Tier 3 pedestal.

### 11.5 Patrol routes (closed loops)

**Baker** (Tier 1, bakery plaza, west). It dwells at the oven corner, then at a treat-hint spot looking south toward the spawn arrival.

| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |
| 0 | -10.9 | 0 | -2.4 | 3 | PLAZA_OVEN | 1.28 | WALK → 1 |
| 1 | -10.3 | 0 | -5.4 | 0 | — | — | WALK → 2 |
| 2 | -8.4 | 0 | -7.8 | 2 | TREAT_HINT | 2.21 | WALK → 3 |
| 3 | -9.6 | 0 | -9 | 0 | — | — | WALK → 4 |
| 4 | -11.6 | 0 | -1.2 | 0 | — | — | WALK → 0 |
Clearance (generator): nearest band edge 0.84 m, nearest landmark keep-out 0.56 m (both measured from the collider surface).

**Guard** (Tier 1, inner side of the Bounce Pad). The pad nearly fills the walkway, so the Guard paces a lozenge between two "gate posts" beside the pad and turns to face it at each post.

| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |
| 0 | -8.23 | 0 | -9.14 | 2.5 | GATE_POST_W | 2.56 | WALK → 1 |
| 1 | -5.59 | 0 | -9.3 | 0 | — | — | WALK → 2 |
| 2 | -4.06 | 0 | -10.06 | 0 | — | — | WALK → 3 |
| 3 | -3.08 | 0 | -11.91 | 2.5 | GATE_POST_E | -1.66 | WALK → 4 |
| 4 | -4.1 | 0 | -10.15 | 0 | — | — | WALK → 5 |
| 5 | -5.96 | 0 | -9.18 | 0 | — | — | WALK → 0 |
Clearance (generator): nearest band edge 0.72 m, nearest landmark keep-out 0.43 m (both measured from the collider surface).

**Messenger** (Tier 2, south crossroads). An out-and-back loop: out along the rim (r 8.3), back along the inner ring (r 7.2). Dwells at the spoke 3 sign, the crossroads (facing the drawbridge landing) and the spoke 4 sign. It never passes the elevator pedestal or shaft.

| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |
| 0 | 1.73 | 12 | -8.12 | 1.5 | SPOKE3_SIGN | 2.93 | WALK → 1 |
| 1 | -3.77 | 12 | -7.4 | 3 | CROSSROADS | -2.67 | WALK → 2 |
| 2 | -7.8 | 12 | -2.84 | 1.5 | SPOKE4_SIGN | -1.92 | WALK → 3 |
| 3 | -7.52 | 12 | 2.74 | 0 | — | — | WALK → 4 |
| 4 | -7.17 | 12 | -0.63 | 0 | — | — | WALK → 5 |
| 5 | -5.09 | 12 | -5.09 | 0 | — | — | WALK → 6 |
| 6 | -0.63 | 12 | -7.17 | 0 | — | — | WALK → 0 |
Clearance (generator): nearest band edge 0.56 m, nearest landmark keep-out 2.65 m (both measured from the collider surface).

**Elder** (Tier 3, Cherry Summit). Re-routed after T133 moved the key-gate pedestal to (−3.2, 28, 2.6). It walks an east-side loop that never passes between the pedestal and the cherry. It dwells facing the pedestal (lore), then facing north toward the Sky-Bridge.

| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |
| 0 | -0.6 | 28 | 3.4 | 3 | PEDESTAL_LORE | -1.87 | WALK → 1 |
| 1 | 2.2 | 28 | 2.6 | 2 | SKYBRIDGE_VIEW | -0.19 | WALK → 2 |
| 2 | 2.9 | 28 | -1 | 0 | — | — | WALK → 3 |
| 3 | 0.6 | 28 | -3.1 | 0 | — | — | WALK → 4 |
| 4 | -2.6 | 28 | -1.8 | 0 | — | — | WALK → 5 |
| 5 | 0.9 | 28 | -3.9 | 0 | — | — | WALK → 6 |
| 6 | 3.4 | 28 | 0.4 | 0 | — | — | WALK → 7 |
| 7 | 2 | 28 | 3.4 | 0 | — | — | WALK → 0 |
Clearance (generator): nearest band edge 1.53 m, nearest landmark keep-out 0.66 m (both measured from the collider surface).

**Child** (Tier 1 ↔ Tier 2 roamer). A Tier-1 south arc, then the bounce pad, a **HOP** up to Tier 2, a dwell pointing at the rooftop secret, a **HOP** back down onto the pad, and a Tier-1 east arc to the shop window. The HOP segments are a placeholder tier link: when the final hub has stairs or awnings, replace them with WALK waypoints and keep the dwell spots.

| # | x | y | z | dwellSec | tag | lookYaw (rad) | segment mode → next |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: | :--- |
| 0 | 6.2 | 0 | -10.74 | 0 | — | — | WALK → 1 |
| 1 | 0.39 | 0 | -11.19 | 0 | — | — | WALK → 2 |
| 2 | -6.2 | 0.6 | -12.2 | 0.3 | PAD_BOUNCE | — | HOP → 3 |
| 3 | -4.24 | 12 | -6.78 | 2.5 | ROOFTOP_HINT | 1.18 | WALK → 4 |
| 4 | -1.28 | 12 | -7.29 | 0 | — | — | HOP → 5 |
| 5 | -6.2 | 0.6 | -12.2 | 0.3 | PAD_LAND | — | WALK → 6 |
| 6 | 2.01 | 0 | -11.42 | 0 | — | — | WALK → 7 |
| 7 | 9.35 | 0 | -7.84 | 1.5 | SHOP_WINDOW | -0.87 | WALK → 0 |
Clearance (generator): nearest band edge 1.07 m, nearest landmark keep-out 0.58 m (both measured from the collider surface).

`y` is the floor height. The bounce-pad points use the pad top (0.6). A tier change only happens on a HOP segment. Everywhere else, `groundY` keeps the NPC on its tier.

### 11.6 Interaction hook contract (`src/logic/npcInteract.js`, pure)

| NPC | Trigger radius | Exit radius (hysteresis +0.35) |
| :--- | ---: | ---: |
| Baker | 2.0 m | 2.35 m |
| Guard | 2.4 m | 2.75 m |
| Messenger | 2.0 m | 2.35 m |
| Elder | 2.2 m | 2.55 m |
| Child | 1.8 m | 2.15 m |

- **Focus resolver: one active NPC.** Candidates are the NPCs within their trigger radius, plus the currently focused NPC while it is still within its exit radius. This stops the prompt flickering at the boundary. Score = `distance − 0.6 · max(0, dot(playerForward, dirToNpc))`, and the lowest score wins (the nearest NPC that Mikoy faces). Ties go to the id order in §1. NPCs in `HOP` cannot be focused.
- **Prompt:** the interact marker shows at `prompt_anchor` (y = height + 0.35) of the focused NPC only. Use the existing talk speech-bubble icon (T99) and the existing interact button (touch, E/Enter, pad Y).
- **Non-blocking event:** `onInteract(npcId)` emits the event below. The game opens the dialog through `story.talk()`, as the villagers do. While the dialog is open, that NPC's `interactTarget` is the player, so it stands in `TALK`.

```ts
type NpcId = 'npc_gingerbread_baker' | 'npc_marshmallow_guard' | 'npc_frosting_messenger' | 'npc_wafer_elder' | 'npc_macaron_child';

interface NpcDialogueLine {
  speaker: NpcId;
  text: string;                    // short, kid-friendly, ≤ 90 characters
  mood?: 'happy' | 'curious' | 'proud' | 'sleepy';
  hintTag?: string;                // optional waypoint/landmark tag the HUD may ping (e.g. 'BOUNCE_PAD')
}

interface NpcInteractionEvent {
  type: 'NPC_INTERACT';
  npcId: NpcId;
  lines: NpcDialogueLine[];        // 2–4 lines
  hint?: { tag: string; position: Vec3 };   // where the clue points
}
// Explicitly absent: any enemy, monster, hp, damage, attack, reward-drop or combat field.
```

Dynamic tokens such as `{keysHave}` and `{keysNeeded}` are filled from `progress` by the game before display, not by the pure module.

### 11.7 Placeholder dialogue clues (D5: the owner rewrites these in `public/story/dessert-<short>.txt`)

| NPC | Lines (placeholders) | Points to |
| :--- | :--- | :--- |
| Baker | "Welcome to Dessert Town! Smell that? Fresh gingerbread!" · "Sugar drops sparkle all over the plaza. Grab them as you go!" · "Want to go up? The big jelly pad by the gate gives a super bounce!" | Tier 1 welcome, collectibles, Bounce Pad intro (`hintTag: BOUNCE_PAD`) |
| Guard | "Halt! Oh, it's you. Hello!" · "You have {keysHave} of 2 keys. Bring 2 and the drawbridge comes down." · "Paths to the river and the meadow start here on Tier 1." | Tier 1→2 progress, spokes 1–2 |
| Messenger | "Special delivery: directions!" · "Up here, one path climbs the Cupcake Cliffs and one crosses the Biscuit Ruins." · "Follow the sign posts and you can't get lost!" | Tier 2 crossroads, spokes 3–4 (`hintTag: CROSSROADS`) |
| Elder | "Ah, a young traveller. The Cherry Summit has waited for you." · "Place {keysNeeded} keys on the old pedestal and the sky-bridge will wake." · "Long ago, bakers built that bridge to reach the clouds." | Tier 3 key-gate pedestal, sky-bridge lore (`hintTag: KEY_GATE_PEDESTAL_T3`) |
| Child | "Psst! Wanna know a secret?" · "Way up on the roof by the tall lift, something shiny is hiding!" · "Hop along the awnings… if you can!" | Optional rooftop secret (`hintTag: ROOFTOP_SECRET`) |

---

## 12. Performance, draw calls and code layout

### 12.1 Module tree (brief name → repo file)

| Brief name | Repo file | Babylon? | Contents |
| :--- | :--- | :---: | :--- |
| `npcTypes.ts` | `src/logic/dessertNpcTypes.js` | no | JSDoc typedefs (§11.2), `NPC_IDS`, `MAX_NPC_TRIANGLES = 750`, `HUB_MAX_TRIANGLES = 3750` |
| — | `src/logic/dessertHub.js` | no | `HUB` constants (§11.4) |
| `npcPatrolCore.ts` | `src/logic/npcPatrolCore.js` | no | `createNpcPatrol`, `stepNpcPatrol`, route data (§11.5) |
| — | `src/logic/npcAnimCore.js` | no | pose maths (§10) returning plain numbers |
| — | `src/logic/npcInteract.js` | no | focus resolver, hysteresis, `buildInteractionEvent` |
| `npcGeometryUtils.ts` | `src/world/dessert/npcs/npcGeometryUtils.js` | yes | `bakePart`, `mergeForPivot`, `createHexRim`, `createCleanCone`, `assertFlatFront`, `hexToRgba`, `polySize` |
| `npcMaterials.ts` | `src/world/dessert/npcs/npcMaterials.js` | yes | `createNpcMaterial` (§2.B.2) |
| `builders/<npcId>.ts` | `src/world/dessert/npcs/builders/<short>.js` (`baker`, `guard`, `messenger`, `elder`, `child`) | yes | the part tables (§5–§9) as data plus a builder call |
| `npcRegistry.ts` | `src/world/dessert/npcs/npcRegistry.js` | yes | `spawnHubNpcs(scene, mats, hub)`, `disposeNpcInstance(npc)` |
| `npcAnimator.ts` | `src/world/dessert/npcs/npcAnimator.js` | yes | applies `npcAnimCore` output to the pivots |
| `npcShowcaseScene.ts` | viewer route in `src/main.js`: `?model=dessertnpc&id=<id|all>&view=<preset>` | yes | §13.3. It follows the existing `?model=npc` viewer pattern. |

The part tables are data. Each builder file exports `{ id, height, collider, pivots, parts, palette }` in exactly the shape of the tables, so a test can recompute every subtotal from the data (G1).

### 12.2 Merging and draw calls

| Per NPC | Baker | Guard | Messenger | Elder | Child |
| :--- | ---: | ---: | ---: | ---: | ---: |
| torso, head, armL, armR, forearmL, forearmR, legL, legR | 8 | 8 | 8 | 8 | 8 |
| shadow disc | 1 | 1 | 1 | 1 | 1 |
| extra (secondary / pinwheel) | 0 | 0 | 1 | 0 | 1 |
| **Draw calls** | **9** | **9** | **10** | **9** | **10** |

- **Hub total: 47 draw calls.** That is slightly above the brief's ~35–45 guide, because of the per-NPC shadow discs and the two extra animated parts. **Option** (only if the frame budget needs it): render the 5 discs as **thin instances of one disc mesh**, with 5 matrices updated per frame. That brings the total to **43**. This changes the disc from a child mesh to an instance, so it is off by default to match §2.B.3.
- **1 shared `StandardMaterial`** (`matDessertNpc`), plus the existing blob-shadow material (D4). `material.freeze()` after `warmShaders()`.
- **Never** call `freezeWorldMatrix()` on roots, pivots or any animated mesh. You may freeze the shadow disc's world matrix only when its NPC is in `DWELL` or `TALK`, and you must unfreeze it on `WALK` (an optional optimisation).
- **No shadow casters.** `receiveShadows = false`. `isPickable = false` on every NPC mesh. Interaction uses the pure distance resolver, not picking.
- `disposeNpcInstance(npc)` disposes the merged meshes, pivots and root, never the shared material, and removes the NPC from the registry. A test (§13.2, G10) spawns and disposes 5 NPCs 20 times. The scene's mesh and material counts must return to their baseline, and the material count must stay +1 throughout.

### 12.3 Optional `.glb` inspection

`GLTF2Export.GLBAsync(scene, "dessert-npcs", { shouldExportNode: (n) => n.name.startsWith("npc_") })` exports the lineup for checking in an external viewer:
- vertex colours appear as `COLOR_0`;
- the pivot hierarchy appears as glTF nodes;
- the triangle counts match `getTotalIndices() / 3`.

This is a debug aid. The game never loads NPC `.glb` files. If D2 is later switched to the skinned path, the same part tables feed a skinned bake like `npcGeo.js`.

---

## 13. Tests, showcase scene and visual QA gate

### 13.1 Pure Node unit tests: `tests/dessert-npc-patrol.test.mjs`

| # | Assertion |
| :--- | :--- |
| P1 | Closed loop: stepping any route for 3 laps at 1/60 s visits waypoints `0..N−1`, then `0` again, in order. `laps` counts 3. |
| P2 | Dwell accuracy: the time spent in `DWELL` at each waypoint is `dwellSec ± 1/60 s`. |
| P3 | No NaN or Infinity in `position`, `yaw` or `speed` after 10,000 random-dt steps (dt in [0, 0.2], which the clamp makes ≤ 0.05). |
| P4 | Max displacement: horizontal `|Δpos| ≤ speed·dt + 1e-6` on every WALK step. HOP steps follow the parabola within 1e-6. |
| P5 | Yaw wrap: `turnToward(3.1, −3.1, 0.1)` goes the short way through ±π. Yaw always stays in (−π, π]. |
| P6 | TALK pause and resume: an `interactTarget` mid-segment stops the NPC within `speed/decel + 0.01` m and turns it toward the target at ≤ 4.5 rad/s. Clearing it resumes toward the **same** waypoint. |
| P7 | Hysteresis: a player oscillating ±0.2 m around the 2.0 m trigger radius produces exactly 1 focus-on and 0 focus-off events. Leaving past 2.35 m produces 1 focus-off. |
| P8 | Route clearance: every route satisfies §11.4 against `HUB` (polygon tier edges, landmark circles, the elevator box). |
| P9 | Focus resolver: two NPCs at 1.5 m and 1.7 m, with Mikoy facing the farther one, means the farther one wins. With no facing, the nearer one wins. A hopping NPC is never focused. |
| P10 | NPC–NPC yield: two patrols whose paths cross never come closer than `r1 + r2` in a 120 s simulation. |

```js
// excerpt
test("P4: never moves further than speed * dt", () => {
  for (const cfg of HUB_NPC_CONFIGS) {
    const s = createNpcPatrol(cfg);
    for (let i = 0; i < 5000; i++) {
      const before = { ...s.position };
      const dt = 1 / 60;
      const v = s.speed;
      stepNpcPatrol(s, cfg, dt);
      if (s.animState === "WALK") assert.ok(Math.hypot(s.position.x - before.x, s.position.z - before.z) <= Math.max(v, s.speed) * dt + 1e-6);
    }
  }
});
```

### 13.2 Geometry validation: `tests/dessert-npc-geo.test.mjs` (NullEngine via `tests/babylon-node.mjs`)

| # | Check | Assertion |
| :--- | :--- | :--- |
| G1 | Budget | For each NPC, `Σ getTotalIndices()/3` over its meshes **equals** the §4 total (618 / 698 / 642 / 546 / 606) and is `≤ 750`. The all-NPC total is `3110 ≤ 3750`. The builder data's own subtotal equals the measured count. |
| G2 | Finite | No NaN or Infinity in any position or normal. Every normal has length `1 ± 1e-3`. |
| G3 | Flat shading | Every triangle's three vertex normals are identical (within 1e-4), or the mesh is unindexed per face. |
| G4 | Ground contact | World-space `minY ∈ [−0.01, +0.01]` in rest, idle, walk (sampled at 16 phases) and talk poses. For the Elder, the hem stays ≥ 0.003 above the ground. |
| G5 | Heights | Rest-pose body top (props excluded) equals the §4 height ± 0.005 m. `prompt_anchor.y = height + 0.35`. |
| G6 | Eyes (P0) | `eye_L` and `eye_R` bounds exist (built as separate parts and tagged before merging). Eye protrusion over the measured head surface is in `[0.008, 0.015]`. A ray from each eye centre along +Z, ignoring the eye itself, hits nothing within 0.5 m (this covers the Elder's rims having no lens). Occlusion margin ≥ 0.015 at eye level, at 3/4 view, and at +15° and +25° camera elevation. |
| G7 | Signs | `arm_L_pivot.x < 0 < arm_R_pivot.x`, `leg_L_pivot.x < 0 < leg_R_pivot.x`, `pelvis_pivot.y > 0`, `head_pivot.y > torso_pivot.y`. The three Babylon rotation facts in §2.A hold. The eyes' mean z is greater than the head centre's z (they face +Z). |
| G8 | Prop clipping | Sweep one walk cycle (32 samples) at full speed. Props keep the §10.2 margins to the torso and boots, measured as the minimum distance between their world-space vertex sets. |
| G9 | Fence | No identifier in `src/logic/{dessertNpcTypes,npcPatrolCore,npcAnimCore,npcInteract,dessertHub}.js` or `src/world/dessert/npcs/**` matches `/enemy|monster|boss|damage|\bhp\b|hurt|attack/i`. |
| G10 | Lifecycle | Spawn and dispose 5 NPCs 20 times: the scene's mesh count returns to baseline. The material count stays baseline + 1 throughout (`matDessertNpc` is created once and never cloned). |
| G11 | Shadows | No NPC mesh is in any `ShadowGenerator` render list. `receiveShadows === false`. The disc's normal is `y > 0.99`. |

```js
// excerpt: budget + ground contact
for (const id of NPC_IDS) {
  const npc = buildDessertNpc(scene, mats, id);
  const tris = npc.meshes.reduce((t, m) => t + m.getTotalIndices() / 3, 0);
  assert.equal(tris, EXPECTED_TRIS[id]);
  assert.ok(tris <= MAX_NPC_TRIANGLES, `${id}: ${tris} > ${MAX_NPC_TRIANGLES}`);
  npc.root.computeWorldMatrix(true);
  let minY = Infinity;
  for (const m of npc.meshes) { m.computeWorldMatrix(true); minY = Math.min(minY, m.getBoundingInfo().boundingBox.minimumWorld.y); }
  assert.ok(Math.abs(minY) <= 0.01, `${id}: minY ${minY}`);
}
```

### 13.3 Showcase viewer (`?model=dessertnpc`)

- **Lineup:** all 5 NPCs along X, 2.0 m apart (in the order Guard, Baker, Messenger, Elder, Child, at x = −4…+4), facing +Z. They stand on a neutral light-pastel checker floor (`#F6E3B4` / `#EBC47E`, 0.5 m tiles) at y 0, with 1.0 m scale ticks on a post at x = −5.5.
- **Camera presets** (`&view=`):

| Preset | Setup |
| :--- | :--- |
| `front` | Orthographic from +Z |
| `left` | Profile from the character's left (−X) |
| `right` | Profile from the character's right (+X) |
| `back` | From −Z |
| `q3` | 3/4 view at +20° elevation and 35° yaw: the gameplay angle |
| `eyes` | Eye-level close-up, 1.2 m away, 25° field of view, one NPC at a time |
| `lineup` | Overview of all five |

- **Live toggles** (dev panel):
  - wireframe overlay;
  - pivot axes (`AxesViewer`, 0.15 m);
  - collider capsule wireframes;
  - state selector Walk / Idle / Talk, plus a speed slider;
  - prompt anchor dot;
  - a per-NPC triangle HUD showing `PASS ≤ 750` in green or `FAIL > 750` in red.
- The viewer uses the same `matDessertNpc` and the same warm-up as the game, so it also proves 0 shader compiles after the first frame.

### 13.4 Visual QA sign-off

| # | Check | How | Baker | Guard | Msgr | Elder | Child |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| Q1 | Silhouette reads at gameplay distance (8 m, `q3`) | Screenshot, owner looks | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q2 | Both eyes visible: `front`, `q3`, `left`, `right` (one eye), `eyes` | Viewer + G6 | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q3 | Elder's eyes clearly inside open rims (no lens) | `eyes` view | — | — | — | ☐ | — |
| Q4 | No prop clipping through a full walk cycle | Viewer, Walk at max speed + G8 | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q5 | Palette contrast on the pastel courtyard floor and on frosting white (Tier 2) | Viewer floor swap | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q6 | Back faces read tinted (plum/warm), not black, under hub dusk light | `back` view | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q7 | Tri HUD shows PASS | Viewer HUD + G1 | ☐ | ☐ | ☐ | ☐ | ☐ |
| Q8 | Pinwheel spins; tails sway | Viewer | — | — | ☐ | — | ☐ |
| Q9 | 0 shader compiles after the first play frame | `drive.mjs` | ☐ (one run for all five) | | | | |
| Q10 | Zero enemy or monster assets leaked into the NPC modules | G9 | ☐ (one run for all five) | | | | |

**Gate:** `npm test` and `npm run build` pass, G1–G11 and P1–P10 pass, and every box in Q1–Q10 is ticked by the owner on a phone (portrait and landscape). Only then does the NPC task close.

---

## Appendix A. Sign and maths quick reference

- Closed cylinder or frustum with N sides is **4N** tris. Box **12**. IcoSphere subdivision 2 is **80**. Octahedron **8**. Tetrahedron **4**. `CreateDisc` with tessellation 10 is **10**. `createHexRim` is **24**.
- Flat-front distance of an N-gon prism of diameter D is `(D/2)·cos(π/N)`. N = 6 → 0.866·D/2, N = 8 → 0.924·D/2, N = 10 → 0.951·D/2.
- Yaw to face a point: `atan2(dx, dz)`. The forward vector is `(sin yaw, 0, cos yaw)`.
- A no-skate leg amplitude is `asin(v / (2·L·f))`.
- Occlusion margin: `occluderBottomY − (eyeTopY + tan(25°)·Δz) ≥ 0.015`, with `tan 25° = 0.466`.

## Appendix B. Where the numbers come from

The per-NPC tables (§5–§9, "Palette / Pivots / Part-by-part / Face check") and the route tables (§11.5) were generated from one data file. A script then checked them:
- triangle sums against the brief's totals (608 / 688 / 632 / 536 / 596; 3,060 + 50 = 3,110);
- the rest-pose ground contact (minY = 0.000 m for all five) and body tops (1.32 / 1.45 / 1.28 / 1.20 / 1.00 m);
- that every colour role used is in the palette;
- the route clearances against the polygon tier edges and the landmark keep-outs.

When a refinement changes a dimension, update the builder data. Test G1, G5 and P8 then re-check the same facts in the repository.

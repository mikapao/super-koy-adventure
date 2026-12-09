# T81 owner spec (verbatim, 2026-12-09)

# Task: Implement Snow Village V1 (Pure Area Layout, Camera & Greybox)

Implement Step V1 of `village-build.md` for **Super Koy Adventure** (`?stage=village`). Follow the architecture strictly—keep all layout, collision, and camera math in pure, Babylon-free Node-testable modules before wiring Babylon meshes.

## 1. Visual & Spatial Alignment (Reconciling Reference Art + Spec)
- **Playable Footprint:** Circular/rounded valley clearing of radius `R = 32 m` at `y = 0` (`disc` walkable ground, `r = 33 m`).
- **Entry & Exit Landmarks:**
  - **South Entry Bridge (`angle = 180°`):** `14 m` long, `4 m` wide walkable deck with `1.0 m` high solid side rails (`obox`) spanning over a recessed frozen river channel (`y = -0.35 m`). Spawn point (`bridgeStart`) sits on a walled snowy landing at the south end of the bridge (`z = -46 m`), facing North (`yaw = 0`) into the village.
  - **North Gate / Mountain Pass (`angle = 0°`):** Reserve a northern stone/timber archway or blocked second bridge landmark at `z = +32 m` (visually hints at the Snow Mountain stage, closed by solid collision for V1).
- **Buildings (Greybox Oboxes + Spawn Spots):**
  - **Central Town Hall:** `{ x: 0, z: 5, yaw: 180 }`, footprint `11 m × 8 m`, height `7.5 m`, with front porch steps facing South (`<= 0.15 m` step height per `LEDGE`).
  - **5 Houses** arranged in an arc around the plaza (`dist = 19–22 m`, skipping the `180°` South bridge sector and `0°` North gate sector):
    - House A (`angle: 45°`, `dist: 20`), House B (`angle: 115°`, `dist: 21`), House C (`angle: 245°`, `dist: 21`), House D (`angle: 315°`, `dist: 20`), House E (`angle: 78°`, `dist: 22` — slightly tucked east).
    - Each house greybox: `5.5 m × 4.5 m`, height `3.6 m`, facing inward toward the plaza center (`0, 0`).
  - **Plaza Landmarks (Greybox):** Central stone well (`x: -3.5, z: -3, r: 1.1 m`) and outdoor village hearth (`x: 5.5, z: -2, 2.2 m × 2.2 m`).
  - **NPC Reserved Spots (`npcSpots`):** Plaza elder (`x: 0, z: -1`), plus 1 door spot per house (`1.5 m` in front of each door).

## 2. Pure Modules to Create (`src/world/area.js` & `src/logic/camera.js`)
1. **`public/stages/village.json`:** Declarative config (`kind: "area"`, `theme: "snow"`, `area` block, `decor` block).
2. **`src/world/area.js` -> `assembleArea(json)`:**
   - Generates `{ kind: "area", pieces, rail, spawn, killY: -5, checkpoints, goal: null, npcSpots, buildings, areaBounds }`.
   - **Collision:** Uses a leak-proof radial/corridor boundary constraint (`dist <= 32 m` inside the village, or inside the South bridge corridor `|x| <= 1.65 m` for `-46 <= z <= -31`) instead of 40 segmented boundary oboxes, plus `obox` colliders for the Town Hall, 5 Houses, Well, Hearth, and Bridge Side Rails.
   - **Overlap Validation:** Run an automated clearance check verifying `>= 3.0 m` walkable clearance between all building `obox`es and the boundary.
   - **Spine Rail:** Generate a dummy polyline rail (`bridgeStart -> gateGap -> plazaCenter -> hallDoor`) so existing chunk streaming, decor scatter, and respawn orientation systems operate unchanged.
3. **`src/logic/camera.js` -> `areaCameraTarget(playerPos, prev, spec)`:**
   - Implement an elevated fixed-yaw 3/4 adventure camera (`yaw = 0` looking North, `distance = 7.2 m`, `height = 5.2 m`, `fov = 55`) with smooth exponential damping (`lerp`) and a soft center deadzone (`1.2 m`), matching the top-down/isometric village perspective and preventing wall/roof occlusion behind buildings.
   - Ensure movement input remains screen-relative (stick up = North/away from camera).

## 3. Babylon Greybox & Render Compliance (T48 / T49)
- Render greybox buildings, bridge, perimeter cliff/palisade ring, and recessed river using **at most 3 shared materials** created once at stage load with the `seeThrough` light plugin attached immediately. **Zero `.clone()` calls.**
- Ensure all meshes are instantiated before `warmShaders` (`0` shader compiles after frame 1).

## 4. Verification & Deliverables
- Add Node unit tests (`tests/area.test.js`) validating: building clearance (`>= 3.0 m`), boundary clamp + bridge corridor entry/exit, step heights (`<= 0.15 m`), and `areaCameraTarget` damping.
- Run headless Chrome capture (`?stage=village`) from 4 angles (bridge spawn, gate entrance, central plaza, behind town hall) and verify `0` post-start shader compiles.

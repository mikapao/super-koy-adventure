# V5 owner spec (verbatim, 2026-12-10; "[span_n]" paste markers removed)
Reference sheets (8 views each, row 1 = front, back, left, right; row 2 = two 3/4, top, bottom):
`team/art/npc-elder-man.jpg`, `npc-elder-woman.jpg`, `npc-adult-man.jpg`, `npc-adult-woman.jpg`, `npc-child.jpg`.

# Task: Snow Village V5 — 5 Procedural Low-Poly NPCs, Looping Patrol Paths & Interaction

Implement Step V5 of `village-build.md` for **Super Koy Adventure** (`?stage=village`): build the 5 procedural low-poly villager NPCs matching the attached 8-view turnaround sheets (`npc-elder-man.jpg`, `npc-elder-woman.jpg`, `npc-adult-man.jpg`, `npc-adult-woman.jpg`, `npc-child.jpg`), animate them along closed looping village paths with obstacle/player avoidance, and connect them to the T76 talk interaction system.

## 1. Procedural NPC Model Builder Architecture (`src/world/village/npcGeo.js` & `src/world/village/npcs.js`)
Build pure, Babylon-free, flat-shaded, vertex-colored low-poly geometry composed of articulated sub-meshes/pivot groups so limbs animate cleanly without skinning overhead:

- **Articulated Hierarchy (Per Character):**
  - `root` (positioned at `(x, 0, z)`, rotated by `yaw`):
    - `torsoGroup` (hip-pivoted at `y = 0.45 * height` for subtle breathing/walking bob + forward lean): pelvis, coat/tunic/dress torso, collar/scarf/vest trim, backpack/braid/axe/prop attachments.
    - `headGroup` (neck-pivoted at `y = 0.76 * height` for greeting nods and look-at): 8-sided faceted head prism, distinct dark eye facets (`#1E1E24`), brow ridges, nose prism, hair/beard/bun geometry, and headwear (flat cap, headscarf, or pom-pom beanie).
    - `leftArmGroup` & `rightArmGroup` (shoulder-pivoted at `y = 0.72 * height`, `±x = 0.18 * height`): upper sleeve prism, forearm/cuff prism, mitten/hand prism, plus held prop (crooked lantern staff, woven basket, firewood bundle, or snowball).
    - `leftLegGroup` & `rightLegGroup` (hip-pivoted at `y = 0.45 * height`, `±x = 0.08 * height` — omit or keep tucked inside skirt hem for skirted characters): thigh/trouser prism, boot shaft, and flat-soled boot foot prism.
  - **Contact Shadow:** Attach a simple ground contact shadow disc (`y = 0.01 m`, matching Mikoy's style) under each NPC. **Do NOT register NPCs as `shadowGenerator` casters** (`0` shadow-map overhead).

- **Strict Triangle & Material Budget (T48 / T49):**
  - **Triangle Budget:** **`1,100–1,400` triangles per NPC** (`<= 6,500` tris total across all 5 NPCs) — matching the clean 6-to-8-sided faceted PS2 aesthetic of the turnaround sheets without sacrificing facial features, hair/hat silhouettes, or handheld props.
  - **Materials (Zero New Materials / Zero Clones):** Partition indices strictly into the existing pre-warmed `matVillageOpaque` (all clothing, skin, hair, boots, wood, steel, snowballs) and `matVillageEmissive` (the glowing amber lantern core on the Elderly Man's staff). **Zero `.clone()` calls, zero shader compiles after `warmShaders`**.

## 2. Detailed 5-Character Structural Specs (From Turnaround Reference Sheets)
1. **`elder_man` (Village Elder, `height = 1.35 m`):**
   - **Head & Hat:** Peaked teal-slate flat cap (`#2E4F59`) with brim, 8-sided face (`#E5B89B`) with dark eye facets (`#1E1E24`), white eyebrows, prominent nose, white side hair, full sculpted white mustache and pointed beard (`#ECEFF4`).
   - **Body & Outfit:** Knee-length teal-slate winter coat (`#2E4F59`) with darker front placket/pocket trim, burgundy-red neck scarf (`#7D343B`) with hanging front tail, charcoal trousers (`#2B3038`), dark brown cuffed winter boots (`#4A3B32`), burgundy mittens (`#6E3036`).
   - **Held Prop (Right Hand):** Crooked wooden walking stick (`#6E4B32`) extending from ground (`y = 0`) to hand height (`y = 0.68 m`), with a small hanging square timber lantern frame (`#4A3525`) housing a glowing warm amber core (`matVillageEmissive`, `#FFB340`).
2. **`elder_woman` (`height = 1.30 m`):**
   - **Head & Headscarf:** Cream-white kerchief headscarf (`#DDD6C8`) tied in a front neck knot, grey hair peeking at the forehead and a faceted grey hair bun (`#C4C7CE`) protruding at the back, warm aged face with dark eye facets and subtle cheek/smile lines.
   - **Body & Outfit:** Plum-burgundy winter dress (`#6B424E`) flaring into an 8-sided mid-calf skirt (`y = 0.22 m` to `0.62 m`), cream front apron (`#DDD6C8`), mauve-pink cuffs (`#9E7580`), dark brown boots (`#4A3B32`), mauve mittens.
   - **Held Prop (Both Hands Front):** Both arms bent forward holding a tapered octagonal woven brown basket (`#7A5438`) with an arched handle at waist height (`y = 0.56 m`, `z = +0.24 m`).
3. **`adult_man` (Woodcutter, `height = 1.45 m`):**
   - **Head & Beard:** Short faceted dark brown hair (`#3D2B1F`), stern dark brow ridges and eye facets, thick full brown beard and mustache (`#4A3324`).
   - **Body & Outfit:** Rust-orange flannel tunic/shirt (`#A84A32`) layered under a brown leather vest (`#63432D`) with cream shearling collar and hem trim (`#DCD2BE`), dark slate-grey trousers (`#3A3F47`), black cuffed boots (`#23262B`), brown gloves.
   - **Held Prop (Right Shoulder):** Long wooden axe handle (`#8A6240`) gripped in his raised right hand with a flared silver-grey steel axe head (`#8C96A1`) resting over his right shoulder.
4. **`adult_woman` (`height = 1.38 m`):**
   - **Head & Hair:** Parted brown hair (`#5C3E2B`) with a long 4-segment faceted braided ponytail hanging down the center of her back to mid-torso, clean 8-sided face with dark eye facets and eyebrows.
   - **Body & Outfit:** Ochre-gold sleeveless vest (`#B58938`) over a deep teal long-sleeve blouse and flared mid-calf skirt (`#2B5863`), cream neck scarf (`#E3DCCB`), cream front apron (`#DDD6C8`) with cuffed sleeves, dark charcoal boots (`#2B2E33`), tan-gold mittens (`#A67B37`).
   - **Held Prop (Left Arm):** Bundle of 3–4 hexagonal split firewood logs (`#7D5436` bark, `#C9A478` cut ends) cradled under her left arm/hand.
5. **`child` (`height = 1.00 m` — shorter than `1.2 m` Mikoy):**
   - **Head & Beanie:** Round child proportions, bright red faceted knit beanie (`#B83B32`) with a gold folded cuff (`#C99A3E`) and gold pom-pom (`#D4A74A`) on top, brown hair fringe, large expressive dark eye facets.
   - **Body & Outfit:** Bright red winter parka (`#B83B32`) with cream zipper/hem/pocket trim (`#E3DCCB`), gold wrapped scarf (`#C99A3E`), dark brown trousers (`#4F3A2C`), brown winter boots (`#5E4433`), red mittens (`#9E3028`).
   - **Held Prop (Right Hand):** Faceted white low-poly snowball (`#F2F6FA`) held in his right mitten.

## 3. Looping Predetermined Patrol Paths (`src/logic/npcPatrol.js`)
Implement pure, Node-tested waypoint-following logic configured in `public/stages/village.json` (`npcRoutes`):
- **Closed Loop Waypoints (`closed: true`):** Every route runs strictly along clear walkways (`>= 3.0 m` clearance from all house `obox`es, Town Hall, well, hearth, and `r = 32 m` boundary):
  - **`elder_man` (Key Story NPC):** Slow circuit (`0.9 m/s`) across the central plaza in front of the Town Hall steps (`[ {x: -4, z: 0}, {x: 0, z: -1.5}, {x: 4, z: 0}, {x: 0, z: 2} ]`), pausing `2.5 s` at `{x: 0, z: -1.5}`.
  - **`elder_woman`:** Gentle loop (`1.0 m/s`) circling the Stone Well and western cabins (`[ {x: -4, z: -6}, {x: -10, z: -4}, {x: -11, z: 3}, {x: -5, z: 3} ]`).
  - **`adult_man`:** Steady patrol (`1.3 m/s`) between the Outdoor Hearth and eastern cabins (`[ {x: 6, z: -6}, {x: 13, z: -4}, {x: 13, z: 5}, {x: 7, z: 2} ]`).
  - **`adult_woman`:** Circuit (`1.2 m/s`) along the northern walkway behind the Town Hall (`[ {x: -9, z: 10}, {x: 0, z: 13}, {x: 9, z: 10}, {x: 7, z: 7}, {x: -7, z: 7} ]`).
  - **`child`:** Brisk playful loop (`1.7 m/s`, occasional `1.5 s` pause) circling the southern plaza between the Bridge Gate Arch and Well (`[ {x: -5, z: -16}, {x: 5, z: -16}, {x: 4, z: -8}, {x: -4, z: -8} ]`).
- **Walk Animation & Player Yield:**
  - Smoothly turn `yaw` toward the next waypoint (`turnRate = 5 rad/s`) and swing opposing legs/arms (`sin(walkPhase) * 0.45 rad`, keeping `elder_woman`'s basket-holding arms steady with subtle vertical bob).
  - **Dynamic Yielding:** When Mikoy (`radius = 0.35 m`) is within `1.15 m` ahead of an NPC, smoothly decelerate the NPC to `0 m/s` (idle stance) so NPCs never push or clip through Mikoy.

## 4. Interaction Hook (T76 Interact Button & Solid Collision)
- **Proximity & Facing:** When Mikoy enters `2.2 m` of any NPC, show the existing T76 `Talk` prompt above the nearest NPC. Pressing Interact pauses that NPC's patrol, smoothly rotates its `yaw` to face Mikoy, plays a gentle `headGroup` greeting nod, and opens the dialog panel (flagging `elder_man` with `isKeyStoryNpc: true` for the Snow Mountain stage unlock quest). Closing dialog resumes the patrol loop.
- **Collision:** Register each NPC's live `(x, z)` as a dynamic `0.32 m` radius obstacle in `physicsStep` so Mikoy cannot walk through villagers.

## 5. Verification & Deliverables
- Expose `?model=npc&type=elder_man|elder_woman|adult_man|adult_woman|child&view=front|back|left|right|iso1|iso2|top|bottom` in the dev viewer and generate `compare.png` sheets against all 5 turnaround references.
- Add Node unit tests (`tests/npc.test.js`) verifying:
  - Every NPC mesh is **`<= 1,400` triangles** (`<= 6,500` total across all 5 NPCs).
  - Every waypoint segment in `npcRoutes` maintains `>= 1.5 m` clearance from all building `obox`es, props, and the `r = 32 m` boundary.
  - Loop wrapping, player-yield stopping, and interaction face-target math.
- Run headless Chrome capture (`?stage=village`) verifying NPC patrol movement, T76 interact trigger, `0` shadow casters added, `0` post-start shader compiles, and steady FPS.

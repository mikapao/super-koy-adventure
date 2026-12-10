# T90 owner spec (verbatim, 2026-12-10; "[span_n]" paste markers removed)

# Task: Snow Village V4.1 Visual Polish & Shadow Optimization Pass

Refine the existing Snow Village (`?stage=village`) to close the visual gaps against our target concept art while keeping total triangles `<= 55,000` and improving frame rate (`frame ms` reduction) without violating T48/T49 render rules (zero `.clone()` calls, `seeThrough` plugin on all lit materials at creation, zero post-start shader compiles).

## 1. Alpine Mountain Peaks & Sky Horizon Depth
- **Faceted Snow-Capped Mountain Ring (`r = 95–130 m`):** Subdivide each mountain prism into peaked triangular facets with crisp ridge lines. Apply vertex-color elevation shading: slate-blue/lilac (`#5E6C82` / `#78869C`) on lower slopes and faceted shadow sides, transitioning sharply above `y = 14 m` to bright snow-white (`#F4F9FF`) peaks. Ensure the tall hero peak behind the North Gate (`angle = 0°`) has a dramatic asymmetric ridge silhouette.
- **Sky Gradient & Horizon Haze:** Deepen the zenith of the sky dome (`#6BB8F2`) blending down to a pale misty ice-blue horizon (`#D8EEFF`), and tune `BABYLON.Scene.FOGMODE_EXP2` (`color: #D8EEFF`, `density: 0.0055`) so distant mountains sit in atmospheric depth rather than looking like flat cutouts.

## 2. Smooth Organic River & Rocky Snow Banks
- **Higher-Resolution River Curve:** Increase `riverGeometry` longitudinal subdivision (`1.2 m` steps instead of `3 m`) and use a multi-frequency organic curve `z(x) = -38 + 4.8 * Math.sin(x * 0.085) + 2.2 * Math.cos(x * 0.19)` so the river bends smoothly without sharp polygon kinks.
- **Riverbank Rocks & Snow Ledges:** Scatter low-poly grey river boulders (`#6D7682`) topped with white snow caps (`#F4F9FF`) along both banks (`y = -0.25 m` to `+0.35 m`), merged into `matVillageOpaque` and `matVillageSnow`.

## 3. Palisade Stone Curb, Snowdrifts & Exterior Details
- **Stone Base & Snowbank Skirt:** Add a continuous low stone masonry curb (`0.45 m` high, `#7A828C`) beneath the perimeter palisade stakes (`r = 32 m`) and bank lumpy white snowdrifts (`y = 0` to `0.85 m`) along both the inside and outside base of the wall to eliminate floating stake edges.
- **Foreground Bridge Approach (`z = -46` to `-38 m`):** Frame the south spawn path with 2 short sections of rustic wooden post-and-rail fence, 3–4 snow-dusted boulders, and subtle dry grass tufts so the foreground snowfield feels grounded.

## 4. Crisp Village Pathways & Interior Readability
- **Sharper Dirt/Cobble Path Contrast:** Tighten the vertex-color transition between the `#968B82` packed earth/cobble paths and `#F4F9FF` snow (narrower blend falloff, plus subtle organic edge wobble) so the main path from the bridge through the central plaza to the Town Hall reads clearly from player camera height.
- **Interior Landmark Presence:** Slightly scale up (`1.15x`) the central Stone Well (`x: -3.5, z: -3`) and Outdoor Village Hearth (`x: 5.5, z: -2`) and add a small wooden handcart + barrel cluster near the plaza edge so the village center feels lively without encroaching on the `3.0 m` walkable clearance.

## 5. Shadow Caster Optimization (Fixing Frame Time)
- Reduce `shadowGenerator` casters from `28` down to **`<= 8` key meshes** (only the Town Hall, 5 Houses, Bridge Gate Arch, and the merged Pine Trees mesh). Disable `receiveShadows` / `castShadows` on the palisade wall, small props, rocks, river, and distant mountains so shadow-map rendering cost drops significantly while keeping the hero architectural shadows intact.

## 6. Verification
- Run Node tests (`tests/area.test.js`) confirming `<= 55,000` triangles and `>= 3.0 m` clearance around all props.
- Capture headless Chrome screenshots (`?stage=village`) from bridge spawn and plaza, verifying improved mountain/river silhouette, lower `frame ms`, and `0` post-start shader compiles.

// T88: pure geometry (no Babylon, no DOM) of the snow village's props and ground paths (V4c): stone well, hearth forge, street lamps,
// barrels, benches, firewood, signpost, snowmen, the two entrance arches, and the trodden paths painted on the ground.
// World frame: x east, z north (+z). Every prop is built in its own frame (x right, z facing, y up) and placed with { x, z, yaw }
// (yaw = Babylon rotation.y, the front faces (sin yaw, cos yaw)). All parts are small convex solids, flat shaded (three own
// vertices per triangle). Output buffers: { opaque, snow, emissive } = { positions, normals, colors (RGBA), indices }, merged by the caller
// into the three shared village materials. Deterministic.
import { hex, rng, SEED } from "./terrainGeo.js";
import { glowAt, applyGlow } from "./glow.js"; // T91: warm light pools

export const COL = {
  stone: "#8F8D96", stoneDark: "#6C6A76", stoneLight: "#A6A4AC", wood: "#7B5535", woodDark: "#55391F", woodLight: "#A87A4C",
  roof: "#5B4234", snow: "#B8CBE6", iron: "#3A3842", water: "#3E6E7C", glow: "#FFD27A", ember: "#FFB347",
  carrot: "#E8762C", coal: "#26262C", scarf: "#C8403C", path: "#968B82", snowGround: "#86A0C8",
};
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];
const C = Object.fromEntries(Object.entries(COL).map(([k, v]) => [k, hex(v)]));

const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
export const newAcc = () => ({ opaque: newBuf(), snow: newBuf(), emissive: newBuf(), wood: newBuf() }); // T93: wood = the painted-wood timber of the arches (woodTex.js UVs, matVillageWood)
export const trisOf = (a) => (a.opaque.indices.length + a.snow.indices.length + a.emissive.indices.length + a.wood.indices.length) / 3;

// One flat triangle, its normal toward `hint` (Babylon is left-handed: front faces go out as p0, p2, p1, as in terrainGeo.js).
export function tri(g, p0, p1, p2, col, hint) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}

// ---- convex solids: { pts, faces (index loops), centre, caps (face indices drawn in the cap colour) } ----
function xf(s, rot, dx, dy, dz) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  const f = (p) => [dx + p[0] * c + p[2] * sn, dy + p[1], dz - p[0] * sn + p[2] * c];
  return { ...s, pts: s.pts.map(f), centre: f(s.centre) };
}
export function box(cx, cy, cz, w, h, d, rot = 0, bottom = false) {
  const pts = [];
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (const sx of [-1, 1]) pts.push([sx * w / 2, sy * h / 2, sz * d / 2]);
  const faces = [[4, 5, 7, 6], [1, 5, 7, 3], [0, 4, 6, 2], [2, 3, 7, 6], [0, 1, 5, 4]];
  if (bottom) faces.push([0, 1, 3, 2]);
  return xf({ pts, faces, centre: [0, 0, 0], caps: [0] }, rot, cx, cy, cz);
}
// A tapered upright n-gon cylinder from y0 (radius r0) to y0 + h (radius r1); axis "x" or "z" lays it down, centred on (cx, cy, cz).
export function frustum(cx, y0, cz, r0, r1, h, n = 8, { rot = 0, axis = "y", bottom = true, phase = 0 } = {}) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; pts.push([Math.sin(a) * r0, 0, Math.cos(a) * r0]); }
  for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; pts.push([Math.sin(a) * r1, h, Math.cos(a) * r1]); }
  const faces = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, n + j, n + i]); }
  faces.push(Array.from({ length: n }, (_, i) => n + i)); // top = face index n
  if (bottom) faces.push(Array.from({ length: n }, (_, i) => i));
  let s = { pts, faces, centre: [0, h / 2, 0], caps: bottom ? [n, n + 1] : [n] };
  if (axis !== "y") { // lay the axis along x or z, centred on the origin
    const m = axis === "x" ? (p) => [p[1] - h / 2, p[0], p[2]] : (p) => [p[0], p[2], p[1] - h / 2];
    s = { ...s, pts: s.pts.map(m), centre: [0, 0, 0] };
    return xf(s, rot, cx, y0, cz);
  }
  return xf(s, rot, cx, y0, cz);
}
// A convex 2D polygon [[x, y]...] (in the x-y plane) extruded from z0 to z1.
export function prism(poly, z0, z1, rot = 0, cx = 0, cy = 0, cz = 0) {
  const n = poly.length, pts = [...poly.map((p) => [p[0], p[1], z0]), ...poly.map((p) => [p[0], p[1], z1])];
  const faces = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, n + j, n + i]); }
  faces.push(Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => n + i));
  const mx = poly.reduce((a, p) => a + p[0], 0) / n, my = poly.reduce((a, p) => a + p[1], 0) / n;
  return xf({ pts, faces, centre: [mx, my, (z0 + z1) / 2], caps: [n, n + 1] }, rot, cx, cy, cz);
}
export function sphere(cx, cy, cz, r, seg = 8, stk = 4, sy = 1) {
  const pts = [[0, -r * sy, 0]];
  for (let k = 1; k < stk; k++) {
    const lat = -Math.PI / 2 + (Math.PI * k) / stk;
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2 + (k % 2) * (Math.PI / seg); pts.push([Math.sin(a) * Math.cos(lat) * r, Math.sin(lat) * r * sy, Math.cos(a) * Math.cos(lat) * r]); }
  }
  pts.push([0, r * sy, 0]);
  const faces = [], ring = (k, i) => 1 + (k - 1) * seg + ((i + seg) % seg), top = pts.length - 1;
  for (let i = 0; i < seg; i++) faces.push([0, ring(1, i + 1), ring(1, i)]);
  for (let k = 1; k < stk - 1; k++) for (let i = 0; i < seg; i++) faces.push([ring(k, i), ring(k, i + 1), ring(k + 1, i + 1), ring(k + 1, i)]);
  for (let i = 0; i < seg; i++) faces.push([ring(stk - 1, i), ring(stk - 1, i + 1), top]);
  return xf({ pts, faces, centre: [0, 0, 0], caps: [] }, 0, cx, cy, cz);
}

// A placing context: put(key, solid, col, { top, cap }) adds a solid to acc[key] at the prop's frame.
export function ctxFor(acc, { x = 0, z = 0, yaw = 0, y = 0, scale = 1 } = {}) { // T90: scale = the prop's size factor (well, hearth 1.15)
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (p) => [x + (p[0] * c + p[2] * s) * scale, y + p[1] * scale, z + (-p[0] * s + p[2] * c) * scale];
  return {
    put(key, solid, col, { top = null, cap = null } = {}) {
      const g = acc[key], pts = solid.pts.map(P), ctr = P(solid.centre);
      solid.faces.forEach((f, fi) => {
        const cen = [0, 0, 0];
        for (const i of f) for (let k = 0; k < 3; k++) cen[k] += pts[i][k] / f.length;
        const hint = [cen[0] - ctr[0], cen[1] - ctr[1], cen[2] - ctr[2]];
        const hl = Math.hypot(hint[0], hint[1], hint[2]) || 1;
        let fc = col;
        if (cap && solid.caps.includes(fi)) fc = cap;
        else if (top && hint[1] / hl > 0.7) fc = top;
        else fc = shade(col, 0.94 + 0.06 * ((fi * 7) % 3) / 2);
        for (let i = 1; i < f.length - 1; i++) tri(g, pts[f[0]], pts[f[i]], pts[f[i + 1]], fc, hint);
      });
    },
  };
}

// ---- props (each: at the ground, local origin = the centre of its footprint, front = +z) ----
export const LANDMARK_SCALE = 1.15; // T90: the well and the hearth
export function addWell(acc, at) {
  const k = ctxFor(acc, { scale: LANDMARK_SCALE, ...at });
  k.put("opaque", frustum(0, 0, 0, 1.05, 1.0, 0.85, 10), C.stone, { top: C.stoneLight });
  k.put("opaque", frustum(0, 0.85, 0, 1.1, 1.1, 0.12, 10, { bottom: false }), C.stoneDark, { top: C.stoneLight });
  k.put("opaque", frustum(0, 0.965, 0, 0.72, 0.72, 0.02, 10, { bottom: false }), C.water, { top: C.water });
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.9, 1.87, 0, 0.16, 1.8, 0.16), C.wood);
  k.put("opaque", frustum(0, 1.9, 0, 0.075, 0.075, 1.9, 6, { axis: "x" }), C.woodDark);           // the winch axle
  k.put("opaque", box(0, 1.65, 0, 0.03, 0.55, 0.03), C.woodDark);                                   // rope
  k.put("opaque", frustum(0, 1.18, 0, 0.17, 0.21, 0.22, 8), C.woodDark, { top: C.iron });           // bucket
  const roof = [[-1.45, 2.7], [1.45, 2.7], [0, 3.4]];
  k.put("opaque", prism(roof, -0.95, 0.95), C.roof);
  k.put("snow", prism([[-1.3, 2.81], [1.3, 2.81], [0, 3.52]], -0.99, 0.99), C.snow);
}

export function addHearth(acc, at) {
  const k = ctxFor(acc, { scale: LANDMARK_SCALE, ...at });
  k.put("opaque", box(0, 0.08, -0.2, 1.85, 0.16, 1.45), C.stoneDark);
  k.put("opaque", box(0, 0.66, -0.2, 1.6, 1.0, 1.2), C.stone, { top: C.stoneLight });
  k.put("opaque", box(0, 0.5, 0.405, 0.74, 0.54, 0.04), C.iron);                                      // the mouth
  k.put("emissive", box(0, 0.46, 0.43, 0.56, 0.34, 0.03), C.ember);                                  // embers
  // T90: a fire pit in front of the mouth: a ring of stones round a bed of glowing embers with three flame tongues
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.put("opaque", box(Math.sin(a) * 0.5, 0.11, 1.1 + Math.cos(a) * 0.5, 0.3, 0.22, 0.26, a), i % 2 ? C.stoneDark : C.stone, { top: C.stoneLight }); }
  k.put("emissive", frustum(0, 0.06, 1.1, 0.42, 0.28, 0.16, 8), C.ember);
  k.put("emissive", frustum(0.06, 0.2, 1.1, 0.22, 0.02, 0.62, 5), C.glow);
  k.put("emissive", frustum(-0.2, 0.2, 1.17, 0.15, 0.02, 0.4, 5), C.ember);
  k.put("emissive", frustum(0.22, 0.2, 1.0, 0.14, 0.02, 0.34, 5), C.ember);
  // tapered chimney in three courses (alternating stone tones), then a cap
  const ch = [[1.16, 0.5, 0.42, 0.8, C.stone], [1.96, 0.42, 0.35, 0.05, C.stoneDark], [2.01, 0.38, 0.3, 0.75, C.stoneLight]];
  for (const [y0, r0, r1, h, c] of ch) k.put("opaque", frustum(0, y0, -0.35, r0, r1, h, 4, { phase: Math.PI / 4 }), c);
  k.put("opaque", box(0, 2.82, -0.35, 0.74, 0.12, 0.74), C.stoneDark);
  k.put("snow", box(0, 2.93, -0.35, 0.68, 0.12, 0.68), C.snow);
  k.put("opaque", box(0.75, 0.2, 0.62, 0.3, 0.4, 0.3), C.woodDark);                                    // anvil block
  k.put("opaque", box(0.75, 0.5, 0.62, 0.3, 0.18, 0.62), C.iron, { top: shade(C.iron, 1.3) });
  k.put("emissive", box(0.75, 0.6, 0.62, 0.16, 0.02, 0.2), shade(C.ember, 0.8));                     // a hot spot on the anvil
  const logs = [[-0.7, 0.1, 0.3], [-0.7, 0.1, 0.5], [-0.7, 0.1, 0.7], [-0.7, 0.27, 0.4], [-0.7, 0.27, 0.6], [-0.7, 0.44, 0.5]];
  for (const [lx, ly, lz] of logs) k.put("opaque", frustum(lx, ly, lz, 0.1, 0.1, 0.7, 6, { axis: "x" }), C.wood, { cap: C.woodLight });
  k.put("snow", box(-0.7, 0.57, 0.5, 0.7, 0.05, 0.4), C.snow);
}

export function addLamp(acc, at) {
  const k = ctxFor(acc, at);
  k.put("opaque", box(0, 0.12, 0, 0.32, 0.24, 0.32), C.stoneDark, { top: C.stone });
  k.put("opaque", frustum(0, 0.24, 0, 0.09, 0.065, 2.4, 6), C.wood);
  k.put("opaque", box(0, 2.6, 0, 0.84, 0.08, 0.08), C.woodDark);                                     // cross-arm
  k.put("snow", box(0, 2.67, 0, 0.8, 0.05, 0.1), C.snow);
  k.put("opaque", box(0.34, 2.5, 0, 0.03, 0.12, 0.03), C.iron);                                       // hook
  k.put("emissive", box(0.34, 2.28, 0, 0.2, 0.28, 0.2, 0, true), C.glow);                             // lantern
  k.put("opaque", frustum(0.34, 2.42, 0, 0.17, 0.05, 0.1, 4, { phase: Math.PI / 4, bottom: false }), C.iron);
  k.put("snow", box(0.34, 2.54, 0, 0.14, 0.03, 0.14), C.snow);
}

export function addBarrel(acc, at, { snow = true } = {}) {
  const k = ctxFor(acc, at);
  k.put("opaque", frustum(0, 0, 0, 0.34, 0.43, 0.45, 8, { bottom: false }), C.wood);
  k.put("opaque", frustum(0, 0.45, 0, 0.43, 0.34, 0.45, 8), C.wood, { cap: C.woodLight });
  k.put("opaque", frustum(0, 0.42, 0, 0.445, 0.445, 0.07, 8, { bottom: false }), C.iron);
  if (snow) k.put("snow", frustum(0, 0.9, 0, 0.3, 0.26, 0.05, 8, { bottom: false }), C.snow);
}

export function addBench(acc, at) {
  const k = ctxFor(acc, at);
  k.put("opaque", box(0, 0.5, 0, 1.6, 0.07, 0.46), C.woodLight);
  k.put("opaque", box(0, 0.82, -0.21, 1.6, 0.3, 0.05), C.wood);
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.65, 0.23, 0, 0.09, 0.46, 0.4), C.woodDark);
  k.put("snow", box(0, 0.56, 0, 1.45, 0.05, 0.38), C.snow);
  k.put("snow", box(0, 0.99, -0.21, 1.5, 0.04, 0.07), C.snow);
}

// A stack of 6 split logs lying against a wall: the wall is on the local -z side; the pile is 1 m long (along x).
export function addFirewood(acc, at) {
  const k = ctxFor(acc, at);
  const rows = [[0.12, [-0.5, 0, 0.5]], [0.33, [-0.25, 0.25]], [0.54, [0]]];
  for (const [y, zs] of rows) for (const z of zs) k.put("opaque", frustum(0, y, z, 0.12, 0.12, 1.0, 6, { axis: "x" }), C.wood, { cap: C.woodLight });
  k.put("snow", box(0, 0.76, 0, 0.95, 0.05, 0.4), C.snow);
  k.put("snow", box(0, 0.4, 0.2, 0.9, 0.04, 0.24), C.snow);
}

// T90: a small wooden handcart: a plank bed with side boards, two spoked-look wheels, two handles resting on the ground, a little snow on the load.
// Front = +z (the handles point toward -z); about 1.5 m x 0.9 m on the ground.
export function addHandcart(acc, at) {
  const k = ctxFor(acc, at);
  k.put("opaque", box(0, 0.62, 0.15, 1.1, 0.07, 1.0), C.woodLight);
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.52, 0.82, 0.15, 0.06, 0.36, 1.0), C.wood);
  k.put("opaque", box(0, 0.82, 0.63, 1.1, 0.36, 0.06), C.wood);
  k.put("opaque", box(0, 0.82, -0.33, 1.1, 0.36, 0.06), C.wood);
  for (const sx of [-1, 1]) {
    k.put("opaque", frustum(sx * 0.66, 0.36, 0.15, 0.36, 0.36, 0.08, 10, { axis: "x" }), C.woodDark, { cap: C.woodLight });
    k.put("opaque", box(sx * 0.4, 0.34, -0.95, 0.07, 0.07, 1.25, sx * 0.04), C.woodDark);   // handles, resting on the ground
  }
  k.put("opaque", box(0, 0.36, 0.15, 1.3, 0.05, 0.05), C.iron);                                 // axle
  k.put("opaque", box(-0.15, 1.05, 0.2, 0.55, 0.3, 0.45, 0.3), C.woodLight, { top: C.wood });   // a crate on the load
  k.put("snow", box(0, 1.01, 0.15, 1.0, 0.07, 0.9), C.snow);
  k.put("snow", box(-0.15, 1.22, 0.2, 0.5, 0.05, 0.4, 0.3), C.snow);
}

export function addSnowman(acc, at) {
  const k = ctxFor(acc, at);
  k.put("snow", sphere(0, 0.46, 0, 0.5, 8, 4, 0.92), C.snow);
  k.put("snow", sphere(0, 1.2, 0, 0.36, 8, 4, 0.92), C.snow);
  k.put("snow", sphere(0, 1.7, 0, 0.26, 8, 4, 0.95), C.snow);
  k.put("opaque", frustum(0, 1.92, 0, 0.32, 0.32, 0.03, 8, { bottom: false }), C.coal);              // hat
  k.put("opaque", frustum(0, 1.95, 0, 0.19, 0.17, 0.26, 8, { bottom: false }), C.coal);
  k.put("opaque", frustum(0, 1.99, 0, 0.2, 0.2, 0.05, 8, { bottom: false }), C.scarf);              // hat band
  k.put("opaque", frustum(0, 1.45, 0, 0.29, 0.29, 0.08, 8, { bottom: false }), C.scarf);            // scarf
  k.put("opaque", frustum(0, 1.7, 0.36, 0.045, 0.005, 0.26, 4, { axis: "z", phase: Math.PI / 4 }), C.carrot); // nose, pointing +z
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.18, 1.78, 0.22, 0.04, 0.04, 0.04), C.coal);
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.62, 1.3, 0, 0.5, 0.04, 0.04, sx * 0.4), C.woodDark); // stick arms
}

// boards: [{ toX, toZ }] world points the signboards point at (the prop is placed with yaw 0).
export function addSignpost(acc, at, boards = []) {
  const k = ctxFor(acc, at);
  k.put("opaque", box(0, 1.15, 0, 0.14, 2.3, 0.14), C.wood);
  k.put("snow", box(0, 2.33, 0, 0.2, 0.06, 0.2), C.snow);
  k.put("opaque", box(0, 0.1, 0, 0.5, 0.2, 0.5), C.stoneDark, { top: C.stone });
  boards.forEach((b, i) => {
    const dx = b.toX - at.x, dz = b.toZ - at.z, rot = Math.atan2(-dz, dx) - (at.yaw || 0);
    const y = 1.95 - i * 0.36;
    k.put("opaque", prism([[0.05, -0.12], [0.62, -0.12], [0.86, 0], [0.62, 0.12], [0.05, 0.12]], -0.03, 0.03, rot, 0, y, 0), C.woodLight);
    k.put("snow", prism([[0.1, 0.12], [0.6, 0.12], [0.6, 0.15], [0.1, 0.15]], -0.035, 0.035, rot, 0, y, 0), C.snow);
  });
}

// ---- the arches ----
// South bridge arch: a post-and-beam arch across the bridge mouth. `at` = { x, z, yaw } with local x across the bridge, +z outward
// (yaw = the bridge angle). The posts stand at +-halfSpan (outside the 4 m deck, so she walks through).
export const BRIDGE_ARCH = { halfSpan: 2.65, post: 0.5, height: 3.7 };
export function addBridgeArch(acc, at) {
  const k = ctxFor(acc, at);
  const { halfSpan: s, post, height: h } = BRIDGE_ARCH;
  for (const sx of [-1, 1]) {
    k.put("opaque", box(sx * s, 0.15, 0, post + 0.28, 0.3, post + 0.28), C.stoneDark, { top: C.stone });
    k.put("wood", box(sx * s, 0.3 + (h - 0.3) / 2, 0, post, h - 0.3, post), C.wood);
    k.put("snow", box(sx * s, h + 0.07, 0, post + 0.2, 0.14, post + 0.2), C.snow);
    // knee braces (parallelograms in the x-y plane)
    const bx = sx * s, dir = -sx;
    k.put("wood", prism([[bx, h - 1.15], [bx, h - 0.6], [bx + dir * 0.95, h - 0.1], [bx + dir * 0.95, h - 0.65]].map(([x, y]) => [x, y]), -0.1, 0.1), C.woodDark);
  }
  k.put("wood", box(0, h + 0.2, 0, s * 2 + 0.9, 0.5, 0.52), C.woodDark);                            // the beam
  k.put("wood", box(0, h + 0.62, 0, s * 2 + 0.2, 0.34, 0.42), C.wood);                              // upper beam
  k.put("snow", box(0, h + 0.88, 0, s * 2 + 0.6, 0.18, 0.7), C.snow);                                 // snow cap
  k.put("emissive", box(0, h - 0.35, 0, 0.18, 0.26, 0.18, 0, true), C.glow);                          // lantern in the middle
  k.put("opaque", box(0, h - 0.07, 0, 0.03, 0.3, 0.03), C.iron);
}

// North gate arch (closed): stone pillars, a timber lintel with a gabled snow roof and two plank doors, matching the collision boxes
// of area.js (pillars 1.4 m at +-2.8 m, lintel y 4.1..5.1, door slab 4.2 x 3.0 at t = R + 0.3). `at` = { x, z, yaw } with +z outward,
// the local origin on the village rim (t = 0 at r = R).
export function addGateArch(acc, at, R = 32) {
  const k = ctxFor(acc, { ...at, z: at.z, x: at.x });
  const t0 = R + 0.7, py = 5.1;
  for (const sx of [-1, 1]) {
    k.put("opaque", box(sx * 2.8, 0.45, t0, 1.7, 0.9, 1.7), C.stoneDark, { top: C.stone });
    k.put("opaque", box(sx * 2.8, 0.9 + 1.5, t0, 1.4, 3.0, 1.4), C.stone, { top: C.stoneLight });
    k.put("opaque", box(sx * 2.8, 4.45, t0, 1.6, 0.3, 1.6), C.stoneDark, { top: C.stoneLight });
    k.put("opaque", box(sx * 2.8, 4.85, t0, 1.2, 0.5, 1.2), C.stone);
    k.put("snow", box(sx * 2.8, py + 0.1, t0, 1.5, 0.2, 1.5), C.snow);
    k.put("emissive", box(sx * 2.8, 2.9, t0 - 0.86, 0.2, 0.3, 0.14, 0, true), C.glow);               // lanterns on the village face
  }
  k.put("wood", box(0, 4.6, t0, 7.0, 1.0, 1.4), C.woodDark);                                         // lintel beam
  k.put("opaque", prism([[-3.9, 5.1], [3.9, 5.1], [0, 6.2]], t0 - 0.8, t0 + 0.8), C.roof);            // gable above it
  k.put("snow", prism([[-3.6, 5.28], [3.6, 5.28], [0, 6.36]], t0 - 0.86, t0 + 0.86), C.snow);
  // T100: the two door leaves are not here any more: gateDoorLeaf() below builds them as separate swinging meshes (village/gateDoors.js)
  k.put("wood", box(0, 3.55, R + 0.3, 4.2, 1.1, 0.3), C.woodDark);                                   // timber above the doors
}

// T100: one door leaf of the north gate, local to its hinge (the hinge is the outer edge, at lateral sx * GATE_HINGE, t = R + 0.3; the leaf
// stands closed along the doorway, from the hinge toward the middle). sx = -1 (left) or +1 (right). Returns { positions, normals, colors, indices }
// (all in the wood material: the plank leaf and its two iron bands, which keep their own vertex colours).
export const GATE_HINGE = 2.1;
export function gateDoorLeaf(sx) {
  const acc = newAcc(), k = ctxFor(acc, { x: 0, z: 0, yaw: 0 }), cx = -sx * 1.05;
  k.put("wood", box(cx, 1.5, 0, 2.05, 3.0, 0.3), C.wood);
  k.put("wood", box(cx, 1.0, -0.18, 1.95, 0.12, 0.06), C.iron);
  k.put("wood", box(cx, 2.1, -0.18, 1.95, 0.12, 0.06), C.iron);
  k.put("wood", box(cx, 1.5, 0.18, 1.95, 0.12, 0.06), C.iron); // the outside bands too: the leaves swing outward and are seen from both sides
  k.put("wood", box(cx - sx * 0.98, 1.5, -0.18, 0.1, 3.0, 0.06), C.iron); // the edge at the seam
  return acc.wood;
}

// T94: a solid snow mound (in the "snow" group): a lumpy faceted dome, round or oval (w x d across, h high, the long axis along local x),
// 12 sides in three rings (a wide foot, a shoulder, a crown) and a crown point: 60 tris. `seed` varies the lumps; `rock` adds a small
// stone poking out of the shoulder, `twig` two bare twigs on top. The foot never reaches beyond the w x d ellipse (the colliders in
// area.js are discs of radius d / 2 along the long axis). Local origin = the centre; the ground is y = 0.
export const MOUND = { sides: 12, tris: 60 };
const MOUND_SHADE = hex("#8EA4CC");
export function addMound(acc, at, { w = 2, d = 2, h = 0.7, seed = 1, rock = false, twig = false } = {}) {
  const g = acc.snow, rnd = rng(SEED + 940 + seed * 7), N = MOUND.sides;
  const x0 = at.x || 0, z0 = at.z || 0, yaw = at.yaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
  const W = (p) => [x0 + p[0] * c + p[2] * sn, p[1], z0 - p[0] * sn + p[2] * c];
  const dirW = (m, up) => [m[0] * c + m[2] * sn, up, -m[0] * sn + m[2] * c]; // a local outward direction as a world hint
  const a = w / 2, b = d / 2, ph = rnd() * 0.5;
  const ring = (kk, y, jit, lo) => Array.from({ length: N }, (_, i) => {
    const t = (i / N) * Math.PI * 2 + ph, r = kk * (lo + jit * rnd());
    return [Math.cos(t) * a * r, y * (0.92 + 0.16 * rnd()), Math.sin(t) * b * r];
  });
  const foot = ring(1, 0, 0.08, 0.92).map((p) => [p[0], -0.04, p[2]]), mid = ring(0.74, 0.62 * h, 0.2, 0.9), high = ring(0.4, 0.92 * h, 0.2, 0.85);
  const top = [(rnd() - 0.5) * 0.12 * a, h, (rnd() - 0.5) * 0.12 * b];
  const side = (t) => mix(C.snow, MOUND_SHADE, t);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, f = 0.95 + 0.05 * (i % 2);
    const quad = (A, B, E, D, col, up) => {
      const m = [(A[0] + B[0] + E[0] + D[0]) / 4, 0, (A[2] + B[2] + E[2] + D[2]) / 4], hint = dirW(m, up);
      tri(g, W(A), W(B), W(E), col, hint);
      tri(g, W(A), W(E), W(D), col, hint);
    };
    quad(foot[i], foot[j], mid[j], mid[i], shade(side(0.34), f), 0.5);
    quad(mid[i], mid[j], high[j], high[i], shade(side(0.12), f), 1.2);
    const m = [(high[i][0] + high[j][0]) / 2, 0, (high[i][2] + high[j][2]) / 2];
    tri(g, W(high[i]), W(high[j]), W(top), shade(C.snow, 1.0 + 0.03 * (i % 2)), dirW(m, 1.5));
  }
  const spot = (t, rr) => ({ x: x0 + Math.cos(t) * a * rr * c + Math.sin(t) * b * rr * sn, z: z0 - Math.cos(t) * a * rr * sn + Math.sin(t) * b * rr * c, yaw });
  if (rock) ctxFor(acc, spot(ph + 2.2, 0.55)).put("opaque", frustum(0, 0.62 * h * 0.8, 0, 0.26, 0.15, 0.3, 5, { phase: seed }), C.stone, { top: C.stoneLight });
  if (twig) {
    const tk = ctxFor(acc, spot(ph + 4.1, 0.2));
    tk.put("opaque", frustum(0, h * 0.9, 0, 0.03, 0.012, 0.5, 3), C.woodDark);
    tk.put("opaque", frustum(0.12, h * 0.88, 0.05, 0.025, 0.01, 0.36, 3), C.wood);
  }
}

// ---- layout + merge ----
// list: [{ type, x, z, yaw?, boards? }] (lamp, barrel, bench, firewood, snowman, signpost). Returns { opaque, snow, emissive, tris, counts }.
export function propsGeometry({ well = null, hearth = null, list = [], bridge = null, gate = null } = {}) {
  const acc = newAcc(), counts = {};
  const count = (name, before) => { counts[name] = (counts[name] || 0) + trisOf(acc) - before; };
  const run = (name, fn) => { const b = trisOf(acc); fn(); count(name, b); };
  if (well) run("well", () => addWell(acc, { x: well.x, z: well.z, yaw: 0 }));
  if (hearth) run("hearth", () => addHearth(acc, { x: hearth.x, z: hearth.z, yaw: hearth.yaw || 0 }));
  if (bridge) run("bridgeArch", () => addBridgeArch(acc, bridge));
  if (gate) run("gateArch", () => addGateArch(acc, gate, gate.R || 32));
  const fns = { mound: addMound, lamp: addLamp, handcart: addHandcart, barrel: addBarrel, bench: addBench, firewood: addFirewood, snowman: addSnowman };
  for (const p of list) {
    const at = { x: p.x, z: p.z, yaw: p.yaw || 0 };
    if (p.type === "signpost") run("signpost", () => addSignpost(acc, at, p.boards || []));
    else if (fns[p.type]) run(p.type, () => fns[p.type](acc, at, p));
  }
  return { ...acc, tris: trisOf(acc), counts };
}

// ---- trodden ground paths ----
// pathPolylines({ ring: { cx, cz, r, from, to } (degrees from north, clockwise), bridge: { x, z } (the village end of the deck),
// hallDoor: { x, z }, doors: [{ x, z }] (house stoops), gate: { x, z } }) -> [{ name, pts: [[x, z]...], join: { start, end } }]
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
function spline(ps, perSeg = 8) { // Catmull-Rom through the points
  const out = [];
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[Math.max(0, i - 1)], p1 = ps[i], p2 = ps[i + 1], p3 = ps[Math.min(ps.length - 1, i + 2)];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(ps[ps.length - 1]);
  return out;
}
export function pathPolylines({ ring, bridge, hallDoor, doors = [], gate }) {
  const { cx, cz, r, from, to } = ring, paths = [];
  const onRing = (deg) => [cx + r * Math.sin((deg * Math.PI) / 180), cz + r * Math.cos((deg * Math.PI) / 180)];
  const arc = [];
  const steps = Math.ceil((to - from) / 6);
  for (let i = 0; i <= steps; i++) arc.push(onRing(from + ((to - from) * i) / steps));
  paths.push({ name: "ring", pts: arc, join: { start: false, end: false } });
  const bottom = [cx, cz - r];
  paths.push({ name: "bridge", width: 3.5, pts: spline([[bridge.x, bridge.z], [bridge.x * 0.6, bridge.z * 0.6 + bottom[1] * 0.4], [bottom[0] * 0.6, bridge.z * 0.2 + bottom[1] * 0.8], bottom], 6), join: { start: false, end: true } });
  paths.push({ name: "hall", width: 3.3, pts: [[hallDoor.x, hallDoor.z], [hallDoor.x, hallDoor.z - 1.5], [hallDoor.x * 0.8, cz + 1], [hallDoor.x * 0.6, cz]], join: { start: false, end: false } });
  // the gate path forks off at the north end of the ring (with the path to house a), swings round the hall and the east houses and comes back to the gate
  paths.push({ name: "gate", pts: spline([onRing(from + 2), [7.6, 6.5], [8.0, 13], [5.6, 21], [2.0, 27.5], [gate.x, gate.z]], 7), join: { start: true, end: false } });
  doors.forEach((d, i) => {
    const ang = Math.atan2(d.x - cx, d.z - cz) * 180 / Math.PI, a = ((ang % 360) + 360) % 360;
    const clamped = Math.max(from + 2, Math.min(to - 2, a));
    const e = onRing(clamped), mid = [(d.x + e[0]) / 2, (d.z + e[1]) / 2];
    const nx = -(e[1] - d.z), nz = e[0] - d.x, nl = Math.hypot(nx, nz) || 1;
    const bend = 0.07 * (((i * 5) % 3) - 1);
    paths.push({ name: `stoop${i}`, pts: bez([d.x, d.z], [mid[0] + (nx / nl) * bend * nl, mid[1] + (nz / nl) * bend * nl], e, Math.max(4, Math.round(Math.hypot(e[0] - d.x, e[1] - d.z) / 1.5))), join: { start: false, end: true } });
  });
  return paths;
}

// One path as a ribbon laid just above the ground: 5 points across (snow tone at the edges, trodden earth in the middle), soft edges
// from the vertex colours, a little noise along the length. Returns triangle count added to `g`.
export function addPath(g, path, { y = 0.03, width = 2.7, seed = 1, pools = [] } = {}) {
  width = path.width || width; // T90: the main line is wider
  const pts = [path.pts[0]];
  for (const p of path.pts.slice(1)) { const q = pts[pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3) pts.push(p); }
  if (pts.length < 2) return 0;
  // resample to ~1.5 m
  const dense = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.5));
    for (let s = 1; s <= n; s++) dense.push([a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]);
  }
  const rnd = rng(SEED + 880 + seed);
  // T90: a narrow soft edge (the last ~12 % of the half width blends to snow) that wobbles along the path, so the trodden earth reads clearly
  const lat = [-1, -0.88, 0, 0.88, 1], edgeMix = [0, 1, 1, 1, 0];
  const total = dense.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - dense[i - 1][0], p[1] - dense[i - 1][1]) : 0), 0);
  const rows = [];
  let run = 0;
  dense.forEach((p, i) => {
    if (i) run += Math.hypot(p[0] - dense[i - 1][0], p[1] - dense[i - 1][1]);
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = tz, nz = -tx;
    const jitter = 0.9 + 0.2 * rnd();
    // free ends fade out; joined ends flare into the path they meet
    const fadeS = path.join.start ? 0 : Math.min(1, run / 2.2), fadeE = path.join.end ? 0 : Math.min(1, (total - run) / 2.2);
    const fade = Math.min(1, Math.max(0.05, fadeS === 0 && path.join.start ? 1 : fadeS), Math.max(0.05, fadeE === 0 && path.join.end ? 1 : fadeE));
    const flareS = path.join.start ? Math.max(0, 1 - run / 2.2) : 0, flareE = path.join.end ? Math.max(0, 1 - (total - run) / 2.2) : 0;
    const flare = Math.max(flareS, flareE);
    const wob = [0.1 * Math.sin(run * 0.9 + seed) + 0.07 * (rnd() - 0.5), 0.1 * Math.sin(run * 0.8 + seed * 2.3 + 2) + 0.07 * (rnd() - 0.5)]; // left, right edge wobble
    rows.push(lat.map((t0, j) => {
      const t = j === 0 ? t0 * (1 + wob[0]) : j === 1 ? t0 * (1 + wob[0] * 0.85) : j === 3 ? t0 * (1 + wob[1] * 0.85) : j === 4 ? t0 * (1 + wob[1]) : t0;
      const m = Math.max(edgeMix[j] * fade, edgeMix[j] > 0 ? 0 : flare * 0.8);
      const px = p[0] + nx * t * (width / 2), pz = p[1] + nz * t * (width / 2);
      let col = mix(C.snowGround, shade(C.path, jitter), Math.min(1, m));
      if (pools.length) col = applyGlow(col, glowAt(pools, px, pz)); // T91: the lamp pools reach the paths too
      return { p: [px, y, pz], col };
    }));
  });
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < lat.length - 1; j++) {
      const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1];
      // smooth colours: one indexed quad with per-vertex colours
      const base = g.positions.length / 3;
      for (const v of [a, b, c, d]) { g.positions.push(...v.p); g.normals.push(0, 1, 0); g.colors.push(...v.col); }
      // winding: front face = counter-clockwise seen from above in a left-handed system -> compute from the geometry
      const e1 = [b.p[0] - a.p[0], b.p[2] - a.p[2]], e2 = [c.p[0] - a.p[0], c.p[2] - a.p[2]];
      const cross = e1[0] * e2[1] - e1[1] * e2[0];
      if (cross > 0) g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else g.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  return (rows.length - 1) * (lat.length - 1) * 2;
}
export function pathGeometry(paths, opts = {}) {
  const g = newBuf();
  let tris = 0;
  paths.forEach((p, i) => { tris += addPath(g, p, { y: 0.03 + 0.005 * i, seed: i + 1, ...opts }); });
  return { snow: g, tris };
}

// ---- everything for one area (area = assembleArea output) ----
export const PLAZA_RING = { cx: 0, cz: -3.5, r: 8, from: 52, to: 308 };
export function areaPaths(area) {
  const R = area.areaBounds.radius, a = area.areaBounds.angle, g = area.areaBounds.gateAngle;
  const hall = area.buildings.find((b) => b.kind === "hall");
  const doors = area.buildings.filter((b) => b.kind === "house").map((b) => b.door);
  const bridge = { x: Math.sin(a) * (R - 1.4), z: Math.cos(a) * (R - 1.4) };
  const gate = { x: Math.sin(g) * (R - 0.6), z: Math.cos(g) * (R - 0.6) };
  return pathPolylines({ ring: PLAZA_RING, bridge, hallDoor: hall.door, doors, gate });
}
// -> { props: { opaque, snow, emissive, tris, counts }, paths: { snow, tris }, tris }
export function areaPropsGeometry(area, { pools = [] } = {}) {
  const R = area.areaBounds.radius, a = area.areaBounds.angle, g = area.areaBounds.gateAngle;
  const f = area.furnishing || { well: null, hearth: null, list: [] };
  const hearth = f.hearth && { ...f.hearth, yaw: Math.atan2(-f.hearth.x, -f.hearth.z) }; // its mouth faces the plaza centre
  const props = propsGeometry({
    well: f.well, hearth, list: f.list,
    bridge: { x: Math.sin(a) * (R - 1), z: Math.cos(a) * (R - 1), yaw: a },
    gate: { x: 0, z: 0, yaw: g, R },
  });
  const paths = pathGeometry(areaPaths(area), { pools });
  return { props, paths, tris: props.tris + paths.tris };
}

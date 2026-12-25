// T150: the five Dessert Town residents as pure geometry (no Babylon, no DOM: tested in Node), from the owner's build prompt
// (team/art/dessert-npc-prompt.md) and turnaround sheets (team/art/dessert-npc-<type>-sheet.jpg).
//
// residentGeometry(type, { variant = 0, props = "hand", pass = 4 }) -> {
//   type, name ("npc_<snake>_root"), target (m), height (m), mesh, propMeshes, tris, bodyTris, propTris, parts { name: tris }, partOrder,
//   open [part names that are open shells by design], triPart (part index per triangle), bones [names], parents, pivots [[x, y, z]],
//   bounds { min, max } (the mesh), bodyBounds (without props), scale (sheet -> metres), passLog }
// mesh = { positions, normals, colors, uvs, indices, bones } plain arrays: every triangle has its own 3 vertices (flat facets), `bones[i]`
// is the ONE bone of vertex i (rigid skinning, weight 1). props: "hand" = the props sit in the hands on their prop bones (the game),
// "apart" = the body only; `propMeshes[k]` (always built) is prop k in its own frame (the QA view's PROP column), `propMeshes[k].bone` its bone.
// pass (the prompt's 4-pass protocol, for the viewer's logs): 1 = the massing parts only (grey), 2 = every form (grey, no atlas),
// 3 / 4 = colours + the atlas (4 = the final model; same as 3).
//
// Model frame: feet on y = 0, centred on x = z = 0, the resident faces +Z; +X is the character's RIGHT (Babylon is left-handed: it is on
// the left of the picture when the resident faces the viewer). The shapes are built in "sheet metres" (measured off the owner's sheet,
// whose drawings overshoot the grid) and then scaled uniformly so the top (toque / crest / cap / cherry stem / pom-pom) is the target height.
// Bones (the prompt's pivots): 0 root (npc_<snake>_root), 1 torso_pivot (waist), 2 head_pivot (neck, child of the torso), 3 arm_L_pivot /
// 4 arm_R_pivot (shoulders, children of the torso), 5 leg_L_pivot / 6 leg_R_pivot (hips, children of the root), 7.. prop_<item>_root
// (the grip in the hand, child of the arm that holds it).
// Rotation convention (Babylon, like the village npcPose): +x about x swings a hanging part's lower end backwards (head: nods forward).
import { ATLAS_REGIONS, regionUV, tileUV, PLAIN_UV } from "./residentTex.js";

export const RESIDENT_TYPES = ["baker", "guard", "messenger", "elder", "child"];
export const RESIDENT_HEIGHT = { baker: 1.32, guard: 1.45, messenger: 1.28, elder: 1.5, child: 1.0 };
export const RESIDENT_NAMES = { baker: "gingerbread_baker", guard: "marshmallow_guard", messenger: "frosting_messenger", elder: "wafer_elder", child: "macaron_child" };
export const RESIDENT_LIMIT = 1300;
export const BASE_BONES = ["root", "torso_pivot", "head_pivot", "arm_L_pivot", "arm_R_pivot", "leg_L_pivot", "leg_R_pivot"];
export const BASE_PARENTS = [-1, 0, 1, 1, 1, 0, 0];
// the props: [item, the arm bone that holds it]
export const RESIDENT_PROPS = {
  baker: [["rolling_pin", 4]],
  guard: [["halberd", 4], ["wafer_shield", 3]],
  messenger: [["message_scroll", 4]],
  elder: [["pretzel_staff", 4]],
  child: [["rainbow_pinwheel", 4]],
};
// the prompt's per-part triangle budgets (for the QA table)
export const PART_BUDGET = {
  baker: { head: 80, icing_swirl: 44, torso: 64, limbs: 220, cuffs: 144, toque: 190, apron: 180, straps_bow: 136, prop_rolling_pin: 80 },
  guard: { head: 60, helmet: 200, crest: 96, cuirass_tunic: 112, pauldrons: 96, strap_belt: 68, limbs: 316, prop_halberd: 156, prop_wafer_shield: 128 },
  messenger: { head: 92, hair: 168, cap: 120, scarf_capelet: 204, coat: 148, belt_strap: 72, satchel: 64, limbs: 300, prop_message_scroll: 72 },
  elder: { head: 120, glasses: 108, beard: 120, mitre: 112, cherry: 68, robe: 268, mantle: 92, stole: 28, prop_pretzel_staff: 304 },
  child: { head: 92, hair: 212, hat: 172, sweater: 168, limbs: 268, backpack: 164, prop_rainbow_pinwheel: 124 },
};
// massing parts (pass 1)
const MASS = { baker: ["head", "torso", "limbs", "toque", "prop_rolling_pin"], guard: ["head", "helmet", "cuirass_tunic", "limbs", "prop_halberd", "prop_wafer_shield"],
  messenger: ["head", "cap", "coat", "limbs", "prop_message_scroll"], elder: ["head", "mitre", "robe", "prop_pretzel_staff"], child: ["head", "hat", "sweater", "limbs", "prop_rainbow_pinwheel"] };

// Colour variants (same shapes, other colours; variant 0 = the sheet). Keys are each type's palette keys (see PALETTE).
export const PALETTE = {
  baker: { cookie: "#B8783E", icing: "#F7EFE2", cocoa: "#5E3924", apron: "#DE6658", wood: "#C99A63", blush: "#E8928C" },
  guard: { mallow: "#EFE9DF", wafer: "#D9AA64", helmet: "#6D9C89", red: "#CE474A", leather: "#523E35", crest: "#2C2C2E", brass: "#C8A04C", cuff: "#7A6A60", tunic: "#EFE9DF" },
  messenger: { coat: "#557EB5", hair: "#EDE0B8", pink: "#EDA5B8", slate: "#4B392F", brown: "#8C5A34", skin: "#F2C6A0", brass: "#C8A04C", cream: "#EFE4CC", visor: "#2F3E5E", boot: "#5A3A26", paper: "#F1E6CC" },
  elder: { wafer: "#D9AA64", beard: "#F4ECE0", cherry: "#B8293A", wood: "#5E3E26", parch: "#EFE4CC", plum: "#7D4566", skin: "#E8BC98", brass: "#9E7538", gold: "#E2B96A" },
  child: { sweater: "#9E9CCF", sweaterd: "#8786BC", cream: "#F3EBD8", pink: "#EA9195", mint: "#9BC69F", sage: "#C7D6BA", hair: "#DF8270", skin: "#F2C6A0", sole: "#C49F7A", tie: "#6A4636", sock: "#F3EBD8",
    stick: "#C9A06A", b1: "#EED67E", b2: "#9ED0AD", b3: "#8DC6E2", b4: "#B29ED6", b5: "#EA9195" },
};
export const RESIDENT_VARIANTS = {
  baker: [{}],
  guard: [{}, { helmet: "#6F8FB5" }, { helmet: "#9C7FA8", crest: "#5A2E3A" }, { helmet: "#C9A24E", crest: "#3A2E26" }, { helmet: "#8DB07A", crest: "#2C3A2E" }],
  messenger: [{}, { coat: "#4F9A86", pink: "#F2C27A", visor: "#2E4A40", hair: "#8A5A3A" }],
  elder: [{}],
  child: [{}, { sweater: "#F0B27A", sweaterd: "#D9965E", pink: "#9ED0AD", mint: "#EA9195", hair: "#7A4A32" }, { sweater: "#8DC6E2", sweaterd: "#6FAACA", pink: "#EED67E", mint: "#B29ED6", hair: "#2E2622" },
    { sweater: "#9ED0AD", sweaterd: "#7EB890", pink: "#B29ED6", mint: "#F2C27A", hair: "#E8C870" }],
};
export const residentVariantCount = (type) => (RESIDENT_VARIANTS[type] || [{}]).length;
export const residentBones = (type) => [...BASE_BONES, ...RESIDENT_PROPS[type].map(([item]) => "prop_" + item + "_root")];
export const residentParents = (type) => [...BASE_PARENTS, ...RESIDENT_PROPS[type].map(([, arm]) => arm)];

// ---------------------------------------------------------------- vector helpers ----------------------------------------------------------------
const hx = (s) => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const avg = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
const D2R = Math.PI / 180;
// 3x3 rotation matrices (rows), applied as R * p
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const mv = (R, p) => [R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2], R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2], R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]];
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const newMesh = () => ({ positions: [], normals: [], colors: [], uvs: [], indices: [], bones: [], tp: [] }); // tp: the part index of each triangle

// ---------------------------------------------------------------- the builder ----------------------------------------------------------------
// One builder per resident. State: the current bone, part, uv mode and transform. tri() writes one flat triangle (outward normal by the
// hint, Babylon's left-handed order a, c, b like village/npcGeo.js) with its uv from the uv mode.
function makeBuilder(type, rng) {
  let M = newMesh();
  const st = { bone: 0, part: "misc", uv: { m: "plain" }, R: I3, t: [0, 0, 0], bake: 0, grey: false, nb: null };
  const parts = {}, order = [], open = new Set();
  const WHITE = [1, 1, 1];
  function part(name, o = {}) { st.part = name; if (!(name in parts)) { parts[name] = 0; order.push(name); } if (o.open) open.add(name); }
  function uvOf(a, b, c, n) {
    const U = st.uv;
    if (U.m === "plain") return { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV] };
    if (U.m === "face" || U.m === "stole") {
      if (dot(n, U.dir || [0, 0, 1]) < (U.min ?? 0.3)) return { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV], col: U.offCol };
      const f = (p) => U.m === "face" ? regionUV(U.region, 0.5 - (p[0] - U.cx) / (2 * U.r), 0.5 + (p[1] - U.cy) / (2 * U.r)) // (a facet past the box takes the margin's skin)
        : regionUV(U.region, 0.5 - (p[0] - U.cx) / (2 * U.hw), (p[1] - U.y0) / (U.y1 - U.y0));
      return { uv: [f(a), f(b), f(c)], white: true };
    }
    if (U.m === "stripe") { // round the axis (A, d): u = angle / 2pi, v = along / length
      const e1 = norm(cross(U.d, Math.abs(U.d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(U.d, e1);
      const q = [a, b, c].map((p) => { const w = sub(p, U.A); return [Math.atan2(dot(w, e2), dot(w, e1)) / (2 * Math.PI), dot(w, U.d) / U.L]; });
      for (let i = 1; i < 3; i++) { while (q[i][0] - q[0][0] > 0.5) q[i][0] -= 1; while (q[i][0] - q[0][0] < -0.5) q[i][0] += 1; }
      const mn = Math.min(q[0][0], q[1][0], q[2][0]), sh = -Math.floor(mn);
      return { uv: q.map(([u, v]) => regionUV("stripe", u + sh, Math.max(0, Math.min(1, v)))), white: true };
    }
    // tileable: box projection on the dominant normal axis, `k` tiles per metre, shifted to start in tile 0..1 (and squeezed into 2 tiles)
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const pr = (p) => (ay >= ax && ay >= az ? [p[0], p[2]] : ax >= az ? [p[2], p[1]] : [p[0], p[1]]).map((v) => v * U.k);
    let q = [a, b, c].map(pr);
    const m0 = Math.min(q[0][0], q[1][0], q[2][0]), m1 = Math.min(q[0][1], q[1][1], q[2][1]);
    const o0 = Math.floor(m0), o1 = Math.floor(m1);
    q = q.map(([s, t]) => [s - o0, t - o1]);
    const x0 = Math.max(q[0][0], q[1][0], q[2][0]), x1 = Math.max(q[0][1], q[1][1], q[2][1]);
    if (x0 > 1.98) { const k = 1.98 / x0; q = q.map(([s, t]) => [s * k, t]); } // a facet larger than a tile: squeezed (non-seamless, rare)
    if (x1 > 1.98) { const k = 1.98 / x1; q = q.map(([s, t]) => [s, t * k]); }
    return { uv: q.map(([s, t]) => tileUV(U.region, s, t)), white: !!ATLAS_REGIONS[U.region].full };
  }
  function tri(a, b, c, col, hint) {
    if (st.only && !st.only.has(st.part)) return;
    a = add(mv(st.R, a), st.t); b = add(mv(st.R, b), st.t); c = add(mv(st.R, c), st.t);
    if (hint) hint = mv(st.R, hint);
    let n = cross(sub(b, a), sub(c, a));
    const l = len(n);
    if (l < 1e-12) return;
    n = mul(n, 1 / l);
    if (hint && dot(n, hint) < 0) { const t = b; b = c; c = t; n = mul(n, -1); }
    const U = st.grey ? { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV] } : uvOf(a, b, c, n);
    let base = U.white ? WHITE : (U.col || col);
    if (st.grey) base = [0.78, 0.78, 0.78];
    const j = 1 + (rng() - 0.5) * 0.05; // a hair of per-facet variation (the rng runs the same for every variant)
    let k = j;
    if (st.bake && !U.white) k *= 1 - st.bake * Math.pow(1 - Math.abs(n[2]), 2); // the baker's baked cookie edges (side-facing facets darker)
    const cc = [Math.min(1, base[0] * k), Math.min(1, base[1] * k), Math.min(1, base[2] * k), 1];
    const k0 = M.positions.length / 3;
    const ns = st.nb ? norm(add(n, mv(st.R, st.nb))) : n; // heads: the stored normal leans up / forward a little, so the lower face is not dark
    [[a, U.uv[0]], [c, U.uv[2]], [b, U.uv[1]]].forEach(([p, uv]) => {
      M.positions.push(p[0], p[1], p[2]); M.normals.push(ns[0], ns[1], ns[2]); M.colors.push(cc[0], cc[1], cc[2], cc[3]); M.uvs.push(uv[0], uv[1]); M.bones.push(st.bone);
    });
    M.indices.push(k0, k0 + 1, k0 + 2);
    parts[st.part]++;
    M.tp.push(order.indexOf(st.part));
  }
  const quad = (a, b, c, d, col, hint) => { tri(a, b, c, col, hint); tri(a, c, d, col, hint); };
  // ---- primitives ----
  // ring of n points round centre c (half sizes rx, rz), angle a_i = (i + ph) * 2pi / n from +x towards +z; f(i) scales the radius, fy(i) moves y
  const ring = (c, rx, rz, n, o = {}) => { const ph = o.ph ?? 0.5, P = []; for (let i = 0; i < n; i++) { const a = ((i + ph) * 2 * Math.PI) / n, s = o.f ? o.f(i) : 1; P.push([c[0] + Math.cos(a) * rx * s, c[1] + (o.fy ? o.fy(i) : 0), c[2] + Math.sin(a) * rz * s]); } return P; };
  // loft through rings of points (same count). cols: one colour or one per section. capA / capB: colour (fan from the ring centre), apexA / apexB: [point, colour]
  function loft(P, col, o = {}) {
    const n = P[0].length, cs = P.map(avg), per = Array.isArray(col[0]);
    const closed = o.closed !== false;
    for (let k = 0; k < P.length - 1; k++) {
      const cl = per ? col[k] : col;
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const j = (i + 1) % n, q = [P[k][i], P[k][j], P[k + 1][j], P[k + 1][i]];
        const mid = lerp(cs[k], cs[k + 1], 0.5), h = o.inward ? sub(mid, avg(q)) : sub(avg(q), mid);
        tri(q[0], q[1], q[2], cl, h); tri(q[0], q[2], q[3], cl, h);
      }
    }
    const last = P.length - 1;
    const fan = (ring, cen, cl, h) => { for (let i = 0; i < n; i++) tri(cen, ring[i], ring[(i + 1) % n], cl, h); };
    const axis = P.length > 1 ? sub(cs[last], cs[0]) : o.apexB ? sub(o.apexB[0], cs[0]) : o.apexA ? sub(cs[0], o.apexA[0]) : (o.axis || [0, 1, 0]);
    if (o.capA) fan(P[0], cs[0], o.capA, mul(axis, -1));
    if (o.capB) fan(P[last], cs[last], o.capB, axis);
    if (o.apexA) fan(P[0], o.apexA[0], o.apexA[1], add(sub(o.apexA[0], cs[0]), mul(axis, -0.01)));
    if (o.apexB) fan(P[last], o.apexB[0], o.apexB[1], add(sub(o.apexB[0], cs[last]), mul(axis, 0.01)));
  }
  // lathe: profile [[y, rx, rz?, cz?]] round the vertical axis at x = cx
  const lathe = (prof, n, col, o = {}) => loft(prof.map(([y, rx, rz, cz, cx]) => ring([cx ?? o.cx ?? 0, y, cz ?? o.cz ?? 0], rx, rz ?? rx * (o.kz ?? 1), n, o)), col, o);
  // ellipsoid: nLon x nLat (pole fans): 2 * nLon + 2 * nLon * (nLat - 2) triangles
  function ellipsoid(c, rx, ry, rz, nLon, nLat, col, o = {}) {
    const P = [];
    for (let k = 1; k < nLat; k++) { const t = (k / nLat) * Math.PI, y = -Math.cos(t), s = Math.sin(t); P.push(ring([c[0], c[1] + y * ry, c[2]], rx * s, rz * s, nLon, o)); }
    loft(P, col, { apexA: [[c[0], c[1] - ry, c[2]], col], apexB: [[c[0], c[1] + ry, c[2]], col] });
  }
  // tube from A to B (radii rA, rB, n sides); az = depth / width; o.capA / capB (default: col), o.ph
  function frame(d) { const ref = Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1]; const u = norm(cross(ref, d)), v = cross(d, u); return [u, v]; }
  function tube(A, B, rA, rB, n, col, o = {}) {
    const d = norm(sub(B, A)), [u, v] = o.frame || frame(d), az = o.az ?? 1, ph = o.ph ?? 0.5;
    const rg = (C, r) => { const P = []; for (let i = 0; i < n; i++) { const a = ((i + ph) * 2 * Math.PI) / n; P.push(add(C, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r * az)))); } return P; };
    loft([rg(A, rA), rg(B, rB)], col, { capA: o.capA === undefined ? col : o.capA, capB: o.capB === undefined ? col : o.capB, apexB: o.apexB });
  }
  // sweep a polygon cross-section along a polyline (parallel transport). radii: number or per point; o.ups: per-point "up" for flat sections
  function sweep(pts, radii, n, col, o = {}) {
    const R = (i) => (Array.isArray(radii) ? radii[i] : radii);
    const T = pts.map((p, i) => norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])));
    let u = o.ups ? null : frame(T[0])[0];
    const P = pts.map((p, i) => {
      let uu, vv;
      if (o.ups) { vv = norm(sub(o.ups[i], mul(T[i], dot(o.ups[i], T[i])))); uu = cross(vv, T[i]); }
      else { if (i > 0) { u = norm(sub(u, mul(T[i], dot(u, T[i])))); } uu = u; vv = cross(T[i], uu); }
      const r = R(i), az = o.az ?? 1, ph = o.ph ?? 0.5, ring2 = [];
      for (let k = 0; k < n; k++) { const a = ((k + ph) * 2 * Math.PI) / n; ring2.push(add(p, add(mul(uu, Math.cos(a) * r), mul(vv, Math.sin(a) * r * az)))); }
      return ring2;
    });
    loft(P, col, { capA: o.capA === undefined ? col : o.capA, capB: o.capB === undefined ? col : o.capB });
  }
  // a flat strap along a polyline on a surface: width w (sideways), thickness th (along the surface normal ups[i])
  function strap(pts, ups, w, th, col) {
    const T = pts.map((p, i) => norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])));
    const P = pts.map((p, i) => { const nn = norm(sub(ups[i], mul(T[i], dot(ups[i], T[i])))), sd = norm(cross(T[i], nn)); return [add(add(p, mul(sd, w / 2)), mul(nn, th / 2)), add(add(p, mul(sd, -w / 2)), mul(nn, th / 2)), add(add(p, mul(sd, -w / 2)), mul(nn, -th / 2)), add(add(p, mul(sd, w / 2)), mul(nn, -th / 2))]; });
    loft(P, col, { capA: col, capB: col });
  }
  // a prism: a star-shaped polygon (2D points in the plane (ex, ey) round origin o) extruded by depth along ez (centred)
  function prism(poly, o, ex, ey, ez, depth, col, side) {
    const at = (p, s) => add(o, add(add(mul(ex, p[0]), mul(ey, p[1])), mul(ez, s * depth / 2)));
    const front = poly.map((p) => at(p, 1)), back = poly.map((p) => at(p, -1));
    loft([back, front], side || col, { capA: col, capB: col });
  }
  // a box (centre, half sizes) / oriented box (centre, three half-axis vectors) / hexahedron (8 corners, bit order x + 2y + 4z)
  const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
  function hexa(c, col, faces = [0, 1, 2, 3, 4, 5]) { const mid = avg(c); for (const fi of faces) { const q = FACES[fi].map((i) => c[i]); quad(q[0], q[1], q[2], q[3], col, sub(avg(q), mid)); } }
  const obox = (c0, ax, ay, az, col, faces) => { const c = []; for (let i = 0; i < 8; i++) c.push(add(c0, add(add(mul(ax, i & 1 ? 1 : -1), mul(ay, i & 2 ? 1 : -1)), mul(az, i & 4 ? 1 : -1)))); hexa(c, col, faces); };
  const box = (c, sx, sy, sz, col, faces) => obox(c, [sx, 0, 0], [0, sy, 0], [0, 0, sz], col, faces);
  // a wavy band round an axis (scalloped icing cuffs, capelet edges): 3 rings, open (the limb fills it)
  function wavyBand(C, d, r, h, n, amp, col, o = {}) {
    const [u, v] = frame(norm(d)), dd = norm(d), P = [];
    for (const [t, rr] of [[-0.5, r * 1.0], [0, r * (o.bulge ?? 1.18)], [0.5, r * 1.0]]) {
      const rg = [];
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) * 2 * Math.PI) / n, w = (i % 2 ? 1 : -1) * amp * (t === 0 ? 0 : 1) * (t < 0 ? -1 : 1) * (o.oneSide && t < 0 ? 0 : 1); rg.push(add(add(C, mul(dd, t * h + w)), add(mul(u, Math.cos(a) * rr), mul(v, Math.sin(a) * rr)))); }
      P.push(rg);
    }
    loft(P, col, {});
  }
  // place a finished mesh (props) with rotation R and offset t on bone b
  function append(src, R, t, b) {
    const k0 = M.positions.length / 3;
    for (let i = 0; i < src.positions.length; i += 3) {
      const p = add(mv(R, [src.positions[i], src.positions[i + 1], src.positions[i + 2]]), t), nn = mv(R, [src.normals[i], src.normals[i + 1], src.normals[i + 2]]);
      M.positions.push(p[0], p[1], p[2]); M.normals.push(nn[0], nn[1], nn[2]); M.bones.push(b);
    }
    M.colors.push(...src.colors); M.uvs.push(...src.uvs); M.tp.push(...src.tp);
    for (const i of src.indices) M.indices.push(i + k0);
  }
  const into = (m) => { const old = M; M = m; return old; };
  const pivotXf = (R, c, fn) => withXf(R, sub(c, mv(R, c)), fn); // rotate a block about the point c
  const withXf = (R, t, fn) => { const R0 = st.R, t0 = st.t; st.R = mm(R0, R); st.t = add(mv(R0, t), t0); fn(); st.R = R0; st.t = t0; };
  return { st, part, tri, quad, ring, loft, lathe, ellipsoid, tube, sweep, strap, prism, hexa, obox, box, wavyBand, append, into, withXf, pivotXf, frame,
    get M() { return M; }, parts, order, open, hx };
}

// ---------------------------------------------------------------- per type ----------------------------------------------------------------
const BUILD = {};
const HEAD_NB = [0, 0.42, 0.22]; // the heads' normal lean (see tri)

// A. Gingerbread Baker (sheet: the toque top at 1.44 m; scaled to 1.32 m)
BUILD.baker = (B, C, P) => {
  const { st, part } = B;
  // pivots (sheet metres)
  P.torso = [0, 0.36, 0]; P.head = [0, 0.775, 0]; P.armL = [-0.2, 0.665, 0]; P.armR = [0.2, 0.665, 0]; P.legL = [-0.12, 0.33, 0]; P.legR = [0.12, 0.33, 0];
  const bake = 0.16;
  // ---- legs + rounded dark cookie boots (limbs), icing ankle cuffs (cuffs) ----
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 6 : 5; const x = s * 0.122;
    part("limbs"); st.uv = { m: "tile", region: "speck", k: 9 }; st.bake = bake;
    B.lathe([[0.115, 0.078], [0.35, 0.086]], 6, C.cookie, { capA: C.cookie, capB: C.cookie, cx: x });
    st.uv = { m: "plain" }; st.bake = 0;
    B.lathe([[0.0, 0.106, 0.138, 0.035], [0.075, 0.112, 0.138, 0.03], [0.135, 0.095, 0.098, 0.0]], 6, C.cocoa, { capA: C.cocoa, capB: C.cocoa, cx: x });
    part("cuffs", { open: true });
    B.wavyBand([x, 0.14, 0], [0, 1, 0], 0.093, 0.036, 9, 0.009, C.icing);
  }
  // ---- torso (8-seg tapered cylinder, 3 rings) ----
  st.bone = 1; part("torso"); st.uv = { m: "tile", region: "speck", k: 9 }; st.bake = bake;
  const TR = [[0.3, 0.2, 0.15], [0.5, 0.205, 0.152], [0.69, 0.18, 0.135], [0.8, 0.1, 0.085]];
  B.lathe(TR, 8, C.cookie, { capA: C.cookie, capB: C.cookie, cz: 0.005 });
  st.bake = 0;
  const tz = (y, x = 0, back = false) => { // the torso's surface z at (x, y)
    let i = 0; while (i < TR.length - 2 && y > TR[i + 1][0]) i++;
    const a = TR[i], b = TR[i + 1], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), rx = a[1] + (b[1] - a[1]) * t, rz = a[2] + (b[2] - a[2]) * t;
    return (back ? -1 : 1) * rz * 1.06 * Math.sqrt(Math.max(0.05, 1 - (x / (rx * 1.06)) ** 2)) + 0.005;
  };
  // ---- arms: shoulder -> wrist -> mitten hand (limbs), stubby thumb, icing wrist cuffs ----
  const hands = {};
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 4 : 3;
    const S = s > 0 ? P.armR : P.armL, a = 25 * D2R, d = [s * Math.sin(a), -Math.cos(a), 0];
    const at = (t) => add(S, mul(d, t));
    part("limbs"); st.uv = { m: "tile", region: "speck", k: 9 }; st.bake = bake;
    const [u, v] = B.frame(d); // u ~ sideways in the arm plane, v ~ forward
    const rg = (t, r, rv = r) => { const C0 = at(t), Pp = []; for (let i = 0; i < 6; i++) { const an = ((i + 0.5) * 2 * Math.PI) / 6; Pp.push(add(C0, add(mul(u, Math.cos(an) * r), mul(v, Math.sin(an) * rv)))); } return Pp; };
    B.loft([rg(-0.02, 0.068), rg(0.09, 0.072), rg(0.17, 0.064), rg(0.205, 0.08, 0.066), rg(0.275, 0.068, 0.056)], C.cookie, { capA: C.cookie, apexB: [at(0.3), C.cookie] });
    const th = add(at(0.215), add(mul(v, 0.06), mul(u, -s * 0.02))); // thumb: a little pyramid forward
    const tb = [add(at(0.205), mul(v, 0.03)), add(at(0.235), add(mul(v, 0.03), mul(u, 0.02))), add(at(0.235), add(mul(v, 0.03), mul(u, -0.02)))];
    B.tri(tb[0], tb[1], tb[2], C.cookie, mul(v, -1)); for (let i = 0; i < 3; i++) B.tri(tb[i], tb[(i + 1) % 3], th, C.cookie, sub(avg([tb[i], tb[(i + 1) % 3], th]), avg(tb)));
    st.bake = 0; st.uv = { m: "plain" };
    part("cuffs", { open: true });
    B.wavyBand(at(0.175), d, 0.068, 0.034, 9, 0.008, C.icing);
    hands[s] = at(0.245);
  }
  const place = { rolling_pin: { R: rotY(90 * D2R), t: add(hands[1], [0, 0, 0.19]) } }; // held by the right handle, the roller pointing forward
  // ---- head (8 x 6 faceted oblate spheroid) with the face, a raised cookie button nose ----
  st.bone = 2; part("head");
  const HC = [0, 0.985, 0.01], HR = [0.245, 0.215, 0.205];
  st.uv = { m: "face", region: "face_baker", cx: 0, cy: HC[1], r: 0.245, offCol: C.cookie }; st.bake = bake; st.nb = HEAD_NB;
  B.ellipsoid(HC, HR[0], HR[1], HR[2], 8, 6, C.cookie);
  st.uv = { m: "plain" }; st.bake = 0; st.nb = null;
  { const ny = 0.92, nz = HC[2] + HR[2] * Math.sqrt(1 - ((ny - HC[1]) / HR[1]) ** 2) - 0.002; B.ellipsoid([0, ny, nz], 0.026, 0.022, 0.02, 4, 3, hx("#9A5C2E")); } // the raised cookie button nose
  // forehead piped icing swirl: an S-curl ribbon over the brow (3-sided section, 6 segments)
  part("icing_swirl");
  const hz = (x, y) => HC[2] + HR[2] * Math.sqrt(Math.max(0.02, 1 - (x / HR[0]) ** 2 - ((y - HC[1]) / HR[1]) ** 2)) + 0.012;
  { const pts = [[-0.1, 1.115], [-0.07, 1.14], [-0.035, 1.12], [0.0, 1.14], [0.035, 1.12], [0.07, 1.14], [0.1, 1.115]].map(([x, y]) => [x, y, hz(x, y)]);
    B.sweep(pts, 0.011, 3, C.icing, { ph: 0.25 }); }
  // ---- baker toque: ribbed band (10 ribs) + puffy scalloped crown (10 lobes) ----
  part("toque");
  const rib = (i) => (i % 2 ? 0.93 : 1.0), lobe = (i) => (i % 2 ? 0.86 : 1.05), R16 = (y, r, f) => B.ring([0, y, 0.0], r, r * 0.95, 16, { f });
  B.loft([R16(1.17, 0.163, rib), R16(1.26, 0.168, rib), R16(1.29, 0.228, lobe), R16(1.335, 0.252, lobe), R16(1.395, 0.236, lobe), R16(1.437, 0.155, lobe)], C.icing, { capA: C.icing, apexB: [[0, 1.462, 0], C.icing] });
  // ---- apron: bib, curved skirt wrap, pocket, 2 icing buttons ----
  st.bone = 1; part("apron"); st.uv = { m: "tile", region: "grain", k: 14 };
  const zt = tz(0.74) + 0.004, zb = tz(0.5) + 0.012, bibZ = (y) => zb + 0.006 + ((zt - zb) * (y - 0.5)) / 0.255;
  { // bib (a thin plate following the chest)
    B.hexa([[-0.145, 0.5, zb - 0.014], [0.145, 0.5, zb - 0.014], [-0.13, 0.755, zt - 0.014], [0.13, 0.755, zt - 0.014], [-0.145, 0.5, zb + 0.006], [0.145, 0.5, zb + 0.006], [-0.13, 0.755, zt + 0.006], [0.13, 0.755, zt + 0.006]], C.apron); }
  { // skirt: an arc (-62..+62 deg round the front) from the waist down to 0.215 m, flaring, with thickness
    const N = 6, arc = (y, r, rz, th) => { const P2 = []; for (let i = 0; i <= N; i++) { const an = (-62 + (124 * i) / N) * D2R; P2.push([Math.sin(an) * (r + th), y, Math.cos(an) * (rz + th) + 0.005]); } return P2; };
    const O = [arc(0.215, 0.24, 0.19, 0.012), arc(0.5, 0.205, 0.155, 0.012)], In = [arc(0.215, 0.24, 0.19, -0.004), arc(0.5, 0.205, 0.155, -0.004)];
    for (let i = 0; i < N; i++) {
      B.quad(O[0][i], O[0][i + 1], O[1][i + 1], O[1][i], C.apron, [O[0][i][0] + O[0][i + 1][0], 0, O[0][i][2] + O[0][i + 1][2]]);
      B.quad(In[0][i], In[0][i + 1], In[1][i + 1], In[1][i], C.apron, [-(In[0][i][0] + In[0][i + 1][0]), 0, -(In[0][i][2] + In[0][i + 1][2])]);
      B.quad(O[0][i], O[0][i + 1], In[0][i + 1], In[0][i], C.apron, [0, -1, 0]);
      B.quad(O[1][i], O[1][i + 1], In[1][i + 1], In[1][i], C.apron, [0, 1, 0]);
    }
    for (const i of [0, N]) B.quad(O[0][i], O[1][i], In[1][i], In[0][i], C.apron, [Math.sign(O[0][i][0]) * Math.cos(62 * D2R), 0, -Math.sin(62 * D2R) * 0.3]);
    st.uv = { m: "plain" };
    B.box([0, 0.315, 0.2], 0.085, 0.055, 0.012, mul(C.apron, 0.9)); // pocket on the skirt front
    for (const by of [0.66, 0.585]) B.withXf(rotX(90 * D2R), [0, by, bibZ(by) - 0.004], () => B.lathe([[0, 0.021], [0.01, 0.021]], 6, C.icing, { capA: C.icing, apexB: [[0, 0.02, 0], C.icing] })); // 2 icing buttons on the bib
  }
  // ---- crossed rear straps (X over the back) + waist band + tied bow (2 loops, knot, 2 tails) ----
  part("straps_bow"); st.uv = { m: "tile", region: "grain", k: 14 };
  for (const s of [-1, 1]) { // from the bib corner over the shoulder, crossing the back to the other hip
    const pts = [[s * 0.13, 0.75, tz(0.75, 0.13)], [s * 0.135, 0.8, 0.0], [s * 0.12, 0.74, tz(0.74, 0.12, true)], [s * 0.0, 0.615, tz(0.615, 0, true) - 0.006 * s], [-s * 0.13, 0.485, tz(0.485, 0.13, true)]];
    const ups = [[0, 0.3, 1], [0, 1, 0], [0, 0.3, -1], [0, 0, -1], [0, 0, -1]];
    B.strap(pts, ups, 0.042, 0.012, C.apron);
  }
  B.strap([[-0.19, 0.47, 0.05], [-0.15, 0.47, tz(0.47, 0.15, true)], [0, 0.47, tz(0.47, 0, true)], [0.15, 0.47, tz(0.47, 0.15, true)], [0.19, 0.47, 0.05]], [[-1, 0, 0], [-0.6, 0, -1], [0, 0, -1], [0.6, 0, -1], [1, 0, 0]], 0.04, 0.012, C.apron);
  { const bz = tz(0.47, 0, true) - 0.012, b = [0, 0.47, bz];
    B.box(b, 0.022, 0.024, 0.016, C.apron);
    for (const s of [-1, 1]) {
      B.hexa([[s * 0.02, 0.45, bz - 0.01], [s * 0.09, 0.43, bz - 0.012], [s * 0.02, 0.49, bz - 0.01], [s * 0.09, 0.515, bz - 0.012], [s * 0.02, 0.45, bz + 0.004], [s * 0.09, 0.43, bz - 0.002], [s * 0.02, 0.49, bz + 0.004], [s * 0.09, 0.515, bz - 0.002]].map((p, i) => (i & 1 ? p : p)), C.apron);
      B.hexa([[s * 0.008, 0.45, bz - 0.006], [s * 0.03, 0.45, bz - 0.006], [s * 0.035, 0.36, bz - 0.006], [s * 0.065, 0.37, bz - 0.006], [s * 0.008, 0.45, bz + 0.006], [s * 0.03, 0.45, bz + 0.006], [s * 0.035, 0.36, bz + 0.006], [s * 0.065, 0.37, bz + 0.006]].map((p) => p), C.apron);
    }
  }
  st.uv = { m: "plain" };
  return { place };
};
BUILD.baker.props = {
  // the rolling pin along +x, centred (the sheet's PROP view): 8-seg roller + 2 tapered handles with knobs. grip: the right handle
  rolling_pin: (B, C) => {
    B.part("prop_rolling_pin"); B.st.uv = { m: "tile", region: "wood", k: 12 };
    B.tube([-0.15, 0, 0], [0.15, 0, 0], 0.045, 0.045, 8, C.wood, { capA: C.wood, capB: C.wood });
    for (const s of [-1, 1]) B.withXf(rotZ(-s * 90 * D2R), [s * 0.15, 0, 0], () => B.lathe([[0, 0.016], [0.075, 0.025]], 6, C.wood, { capA: C.wood, apexB: [[0, 0.095, 0], C.wood] }));
    B.st.uv = { m: "plain" };
  },
};

// ---- shared helpers for the four other residents ----
// the surface z of a lathe profile TR ([[y, rx, rz], ...] round x = 0, z = cz) at (x, y), front or back, pushed out by `off`
const surfZ = (TR, cz = 0) => (y, x = 0, back = false, off = 0.006) => {
  let i = 0; while (i < TR.length - 2 && y > TR[i + 1][0]) i++;
  const a = TR[i], b = TR[i + 1], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), rx = a[1] + (b[1] - a[1]) * t, rz = (a[2] ?? a[1]) + ((b[2] ?? b[1]) - (a[2] ?? a[1])) * t;
  return cz + (back ? -1 : 1) * (rz * Math.sqrt(Math.max(0.05, 1 - (x / (rx * 1.04)) ** 2)) + off);
};
// a limb along d from S: rings [t, ru, rv, colour] (6 sides, ru sideways in the limb's plane, rv front-back); capA at the first ring, apex at tApex
function limb(B, S, d, rings, o = {}) {
  const [u, v] = B.frame(d), at = (t) => add(S, mul(d, t)), n = o.n ?? 6;
  const rg = (t, ru, rv) => { const C0 = at(t), P = []; for (let i = 0; i < n; i++) { const an = ((i + 0.5) * 2 * Math.PI) / n; P.push(add(C0, add(mul(u, Math.cos(an) * ru), mul(v, Math.sin(an) * rv)))); } return P; };
  const cols = rings.slice(0, -1).map((r) => r[3]);
  B.loft(rings.map(([t, ru, rv]) => rg(t, ru, rv ?? ru)), cols, { capA: rings[0][3], apexB: o.apex !== undefined ? [at(o.apex), rings[rings.length - 1][3]] : undefined, capB: o.apex === undefined ? rings[rings.length - 1][3] : undefined });
  return { at, u, v };
}
// a little 3-sided pyramid (thumbs, ear nubs, tufts): base centre c, tip, base radius r
function pyramid(B, c, tip, r, col, n = 3) {
  const d = norm(sub(tip, c)), [u, v] = B.frame(d), base = [];
  for (let i = 0; i < n; i++) { const a = ((i + 0.25) * 2 * Math.PI) / n; base.push(add(c, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r)))); }
  B.loft([base], col, { capA: col, apexB: [tip, col] });
}
// a chibi head: 8 sides x 5 rings + 2 pole fans (80 triangles, like an 8 x 6 spheroid) with full cheeks (wider low down than a spheroid)
function chibiHead(B, c, rx, ry, rz, col) {
  const prof = [[-0.9, 0.46], [-0.55, 0.88], [0.0, 1.0], [0.5, 0.92], [0.85, 0.56]];
  B.loft(prof.map(([t, k]) => B.ring([c[0], c[1] + t * ry, c[2]], rx * k, rz * k, 8)), col, { apexA: [[c[0], c[1] - ry, c[2]], col], apexB: [[c[0], c[1] + ry, c[2]], col] });
}
// B. Marshmallow Guard (sheet: the crest top at 1.51 m; scaled to 1.45 m)
BUILD.guard = (B, C, P) => {
  const { st, part } = B;
  P.torso = [0, 0.47, 0]; P.head = [0, 0.87, 0]; P.armL = [-0.205, 0.8, 0]; P.armR = [0.205, 0.8, 0]; P.legL = [-0.11, 0.36, 0]; P.legR = [0.11, 0.36, 0];
  // ---- legs: marshmallow legs, dark boots with folded grey-brown cuffs ----
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 6 : 5; const x = s * 0.11; part("limbs");
    B.lathe([[0.17, 0.056], [0.38, 0.06]], 6, C.mallow, { capA: C.mallow, capB: C.mallow, cx: x });
    B.lathe([[0.0, 0.074, 0.115, 0.035], [0.07, 0.078, 0.112, 0.03], [0.2, 0.07, 0.075, 0.0]], 6, C.leather, { capA: C.leather, capB: C.leather, cx: x });
    B.lathe([[0.168, 0.086, 0.088], [0.232, 0.092, 0.094]], 6, C.cuff, { capA: C.cuff, capB: C.cuff, cx: x });
  }
  // ---- cuirass (8-seg wafer barrel) + tunic skirt ----
  st.bone = 1; part("cuirass_tunic");
  const TR = [[0.47, 0.19, 0.15], [0.6, 0.212, 0.165], [0.76, 0.218, 0.168], [0.885, 0.165, 0.13]];
  st.uv = { m: "tile", region: "wafer", k: 4.6 };
  B.lathe(TR, 8, C.wafer, { capA: C.wafer, capB: C.wafer, cz: 0.01 });
  st.uv = { m: "plain" };
  B.lathe([[0.32, 0.218, 0.176], [0.48, 0.186, 0.148]], 8, C.tunic, { capA: C.tunic, capB: C.tunic, cz: 0.01 });
  const tz = surfZ(TR, 0.01);
  // ---- diagonal strap: character's RIGHT shoulder (+x) across the chest to the LEFT hip (-x), and the same across the back; belt + buckle ----
  part("strap_belt"); st.uv = { m: "plain" };
  { // sampled on the barrel's surface (front: x from +0.16 to -0.2, then round the left side and up the back to the right shoulder)
    const F = [0.16, 0.07, -0.03, -0.12], pts = [], ups = [];
    for (const x of F) { const y = 0.86 - ((0.16 - x) / 0.36) * 0.36; pts.push([x, y, tz(y, x, false, 0.012)]); ups.push([x * 1.6, 0.25, 1]); }
    pts.push([-0.205, 0.5, 0.045]); ups.push([-1, 0, 0.5]); pts.push([-0.205, 0.5, -0.05]); ups.push([-1, 0, -0.5]);
    for (const x of F.slice().reverse()) { const y = 0.86 - ((0.16 - x) / 0.36) * 0.36; pts.push([x, y, tz(y, x, true, 0.012)]); ups.push([x * 1.6, 0.25, -1]); }
    pts.push([0.185, 0.9, 0.0]); ups.push([0.3, 1, 0]);
    B.strap(pts, ups, 0.045, 0.012, C.leather); }
  B.lathe([[0.452, 0.198, 0.158], [0.497, 0.2, 0.16]], 8, C.leather, { capA: C.leather, capB: C.leather, cz: 0.01 });
  B.box([0, 0.475, tz(0.475) + 0.012], 0.04, 0.03, 0.01, C.brass);
  // ---- layered wafer pauldrons: 2 curved plates per shoulder (arc over the shoulder, extruded front-back) ----
  part("pauldrons"); st.uv = { m: "tile", region: "wafer", k: 5 };
  for (const s of [-1, 1]) for (const [c, ang, rx, rz, h] of [[[s * 0.235, 0.835, 0.0], 40, 0.11, 0.13, 0.085], [[s * 0.3, 0.75, 0.0], 70, 0.09, 0.11, 0.065]]) {
    B.withXf(rotZ(-s * ang * D2R), c, () => B.lathe([[0, rx, rz], [h * 0.6, rx * 0.86, rz * 0.86]], 6, C.wafer, { capA: C.wafer, apexB: [[0, h, 0], C.wafer] })); // a faceted dome plate
  }
  // ---- arms: marshmallow sleeve -> flared dark glove gauntlet -> glove hand, thumb ----
  const hands = {}, fore = {};
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 4 : 3; part("limbs"); st.uv = { m: "plain" };
    const a = 24 * D2R, d = [s * Math.sin(a), -Math.cos(a), 0], S = s > 0 ? P.armR : P.armL;
    const L = limb(B, S, d, [[-0.02, 0.058, 0.058, C.mallow], [0.19, 0.052, 0.052, C.leather], [0.2, 0.074, 0.07, C.leather], [0.27, 0.056, 0.052, C.leather], [0.3, 0.06, 0.05, C.leather], [0.37, 0.054, 0.045, C.leather]], { apex: 0.405 });
    pyramid(B, add(L.at(0.3), mul(L.v, 0.035)), add(L.at(0.33), add(mul(L.v, 0.075), mul(L.u, -s * 0.0))), 0.022, C.leather);
    hands[s] = L.at(0.33); fore[s] = { p: L.at(0.24), u: L.u, d };
  }
  // ---- marshmallow head (8-seg prism, bevelled) with the face ----
  st.bone = 2; part("head");
  st.uv = { m: "face", region: "face_guard", cx: 0, cy: 1.06, r: 0.16, offCol: C.mallow }; st.nb = HEAD_NB;
  B.lathe([[0.87, 0.125, 0.115], [0.895, 0.15, 0.14], [1.27, 0.15, 0.14], [1.3, 0.12, 0.11]], 8, C.mallow, { capA: C.mallow, capB: C.mallow, cz: 0.01 });
  st.uv = { m: "plain" }; st.nb = null;
  // ---- Roman helmet: shell, brow rim, flared neck guard, 2 cheek flaps with rivets, crest bracket ----
  part("helmet", { open: true });
  B.lathe([[1.19, 0.205, 0.215], [1.28, 0.2, 0.208], [1.345, 0.16, 0.168], [1.385, 0.09, 0.095]], 10, C.helmet, { apexB: [[0, 1.4, 0.0], C.helmet], cz: 0.0 });
  B.lathe([[1.165, 0.214, 0.226], [1.205, 0.216, 0.228]], 10, C.helmet, { capA: C.helmet, capB: C.helmet, cz: 0.005 });
  { // neck guard: an arc round the back (200..340 deg) flaring down and out
    const N = 5, arc = (y, r, th) => { const Q = []; for (let i = 0; i <= N; i++) { const an = (200 + (140 * i) / N) * D2R; Q.push([Math.cos(an) * (r + th), y, Math.sin(an) * (r + th) * 1.06]); } return Q; };
    const O = [arc(1.18, 0.21, 0.006), arc(1.06, 0.26, 0.006)], In = [arc(1.18, 0.21, -0.008), arc(1.06, 0.26, -0.008)];
    for (let i = 0; i < N; i++) {
      const mid = [O[0][i][0] + O[0][i + 1][0], 0, O[0][i][2] + O[0][i + 1][2]];
      B.quad(O[0][i], O[0][i + 1], O[1][i + 1], O[1][i], C.helmet, mid);
      B.quad(In[0][i], In[0][i + 1], In[1][i + 1], In[1][i], C.helmet, mul(mid, -1));
      B.quad(O[1][i], O[1][i + 1], In[1][i + 1], In[1][i], C.helmet, [0, -1, 0]);
    }
    for (const i of [0, N]) B.quad(O[0][i], O[1][i], In[1][i], In[0][i], C.helmet, [Math.sign(O[0][i][0]), 0, 0.3]);
  }
  for (const s of [-1, 1]) { // cheek flaps: curved plates down the sides of the face, a rivet boss at the top
    const fp = [[0.07, 0.0], [0.065, -0.14], [0.0, -0.21], [-0.075, -0.15], [-0.07, 0.0]]; // (z, y) outline
    B.prism(fp, [s * 0.172, 1.18, 0.03], [0, 0, 1], [0, 1, 0], [s, 0, 0], 0.016, C.helmet);
    pyramid(B, [s * 0.18, 1.15, 0.02], [s * 0.2, 1.15, 0.02], 0.03, mul(C.helmet, 0.84), 6); // the round rivet boss
  }
  B.box([0, 1.41, 0.03], 0.018, 0.02, 0.05, mul(C.helmet, 0.85));
  // ---- the segmented horsehair crest: 8 wedges arching front (z+) to back, bristle tips out ----
  part("crest");
  { const O = [0, 1.225, -0.035], rIn = 0.165, rOut = 0.29, N = 8, th0 = 50 * D2R, th1 = -128 * D2R;
    const at = (th, r, x) => [x, O[1] + Math.cos(th) * r, O[2] + Math.sin(th) * r];
    for (let k = 0; k < N; k++) { // each tuft: a wedge whose outer edge leans back (a jagged, segmented brush)
      const a = th0 + ((th1 - th0) * k) / N, b = th0 + ((th1 - th0) * (k + 1)) / N, w = 0.04 - 0.014 * Math.abs(k - 3.5) / 3.5, ro = rOut * (k === 0 || k === N - 1 ? 0.88 : 1);
      B.hexa([at(a, rIn, -w), at(a, rIn, w), at(a + (b - a) * 0.15, ro, -w * 0.55), at(a + (b - a) * 0.15, ro, w * 0.55),
        at(b, rIn, -w), at(b, rIn, w), at(b, ro * 0.84, -w * 0.6), at(b, ro * 0.84, w * 0.6)], C.crest);
    }
  }
  const place = {
    halberd: { R: rotY(Math.PI), t: [hands[1][0], 0.0, hands[1][2]] }, // butt on the ground, through the right hand, blade outward
    wafer_shield: { R: rotY(-62 * D2R), t: add(fore[-1].p, [-0.07, 0, 0.03]) }, // on the left forearm, facing out and a little forward
  };
  return { place };
};
BUILD.guard.props = {
  // the halberd standing on its butt (y 0) to the spear tip (1.47 sheet m): candy-cane shaft, red collar, cream spear tip, red / cream axe blade on -x, spike on +x
  halberd: (B, C) => {
    B.part("prop_halberd");
    B.st.uv = { m: "stripe", A: [0, 0, 0], d: [0, 1, 0], L: 1.3 };
    B.tube([0, 0, 0], [0, 1.3, 0], 0.016, 0.016, 8, C.red, { capA: C.red, capB: C.red });
    B.st.uv = { m: "plain" };
    B.lathe([[1.2, 0.026], [1.27, 0.026]], 4, C.red, { capA: C.red, capB: C.red, ph: 0 });
    const cream = C.mallow;
    B.loft([B.ring([0, 1.3, 0], 0.028, 0.012, 4, { ph: 0 })], cream, { apexA: [[0, 1.27, 0], cream], apexB: [[0, 1.47, 0], cream] });
    pyramid(B, [0.02, 1.235, 0], [0.11, 1.235, 0], 0.018, C.red, 4); // rear spike (+x)
    // crescent axe blade on -x: red body + cream edge
    const blade = [[-0.02, 1.27], [-0.06, 1.29], [-0.11, 1.32], [-0.16, 1.33], [-0.19, 1.24], [-0.2, 1.15], [-0.17, 1.06], [-0.11, 1.08], [-0.06, 1.12], [-0.02, 1.15]];
    B.prism(blade.map(([x, y]) => [x + 0.08, y - 1.2]), [-0.08, 1.2, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.014, C.red);
    B.strap([[-0.172, 1.335, 0], [-0.2, 1.245, 0], [-0.208, 1.15, 0], [-0.178, 1.058, 0]], [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]], 0.026, 0.012, cream); // the cream edge
  },
  // the wafer shield facing +z, centred: an elongated octagon, raised rim, recessed waffle field, faceted oval boss
  wafer_shield: (B, C) => {
    B.part("prop_wafer_shield"); B.st.uv = { m: "tile", region: "wafer", k: 5 };
    const oct = (s) => { const Q = []; for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * 2 * Math.PI) / 8; Q.push([Math.cos(a) * 0.215 * s, Math.sin(a) * 0.29 * s]); } return Q; };
    const L3 = (q, z) => [q[0], q[1], z];
    const o = oct(1), m = oct(0.84);
    B.st.uv = { m: "plain" };
    B.loft([o.map((q) => L3(q, -0.015)), o.map((q) => L3(q, 0.03))], mul(C.wafer, 0.9), { capA: mul(C.wafer, 0.9) }); // the side wall + the back
    for (let i = 0; i < 8; i++) { // the raised rim top (+z) and its inner wall down to the field (facing the centre)
      const j = (i + 1) % 8, rad = [(o[i][0] + o[j][0]) / 2, (o[i][1] + o[j][1]) / 2, 0];
      B.quad(L3(o[i], 0.03), L3(o[j], 0.03), L3(m[j], 0.03), L3(m[i], 0.03), C.wafer, [0, 0, 1]);
      B.quad(L3(m[i], 0.03), L3(m[j], 0.03), L3(m[j], 0.018), L3(m[i], 0.018), mul(C.wafer, 0.9), mul(rad, -1));
    }
    B.st.uv = { m: "tile", region: "wafer", k: 5 };
    B.loft([m.map((q) => L3(q, 0.018))], mul(C.wafer, 0.98), { capB: mul(C.wafer, 0.98), axis: [0, 0, 1] }); // the waffle field
    B.st.uv = { m: "plain" };
    B.ellipsoid([0, 0, 0.022], 0.062, 0.088, 0.045, 6, 4, [0.93, 0.74, 0.43]); // the faceted golden boss
    B.st.uv = { m: "plain" };
  },
};

// C. Frosting Messenger (sheet: the cap top at 1.44 m; scaled to 1.28 m)
BUILD.messenger = (B, C, P) => {
  const { st, part } = B;
  P.torso = [0, 0.4, 0]; P.head = [0, 0.9, 0]; P.armL = [-0.18, 0.74, 0]; P.armR = [0.18, 0.74, 0]; P.legL = [-0.115, 0.36, 0]; P.legR = [0.115, 0.36, 0];
  // ---- legs: saddle-brown pants, dark chocolate boots with folded cuffs ----
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 6 : 5; const x = s * 0.115; part("limbs"); st.uv = { m: "tile", region: "grain", k: 14 };
    B.lathe([[0.15, 0.074], [0.38, 0.08]], 6, C.brown, { capA: C.brown, capB: C.brown, cx: x });
    st.uv = { m: "plain" };
    B.lathe([[0.0, 0.074, 0.112, 0.035], [0.065, 0.078, 0.11, 0.03], [0.165, 0.07, 0.072, 0.0]], 6, C.boot, { capA: C.boot, capB: C.boot, cx: x });
    B.lathe([[0.12, 0.086, 0.086], [0.172, 0.092, 0.092]], 6, mul(C.brown, 0.85), { capA: mul(C.brown, 0.85), capB: mul(C.brown, 0.85), cx: x });
  }
  // ---- flared periwinkle courier coat + 2 pink sleeve cuffs (on the arms) ----
  st.bone = 1; part("coat"); st.uv = { m: "tile", region: "grain", k: 14 };
  const TR = [[0.33, 0.228, 0.175], [0.47, 0.19, 0.142], [0.62, 0.188, 0.14], [0.74, 0.168, 0.122], [0.82, 0.095, 0.085]];
  B.lathe(TR, 8, C.coat, { capA: C.coat, capB: C.coat, cz: 0.01 });
  const tz = surfZ(TR, 0.01);
  // ---- belt + buckle + the crossbody strap (RIGHT shoulder +x -> LEFT hip -x) ----
  part("belt_strap"); st.uv = { m: "plain" };
  B.lathe([[0.445, 0.198, 0.15], [0.49, 0.196, 0.148]], 8, C.slate, { capA: C.slate, capB: C.slate, cz: 0.01 });
  B.box([0, 0.467, tz(0.467) + 0.01], 0.034, 0.028, 0.008, C.brass);
  { const pts = [[0.15, 0.76, tz(0.76, 0.15)], [-0.04, 0.6, tz(0.6, 0.04)], [-0.2, 0.47, 0.04], [-0.17, 0.52, -0.1], [0.0, 0.64, tz(0.64, 0, true)], [0.155, 0.76, tz(0.76, 0.155, true)]];
    const ups = [[0.2, 0.3, 1], [0, 0, 1], [-1, 0, 0.4], [-0.5, 0, -1], [0, 0, -1], [0.2, 0.3, -1]];
    B.strap(pts, ups, 0.036, 0.012, C.brown); }
  // ---- the leather satchel on the LEFT hip (-x): pouch + rounded flap + brass clasp ----
  part("satchel");
  B.withXf(rotY(-40 * D2R), [-0.22, 0.41, 0.08], () => { // turned half way between the front and the left side (its face looks out at -x / +z)
    B.box([0, 0, 0], 0.095, 0.09, 0.04, C.brown);
    const flap = [[0.098, 0.0], [0.098, -0.07], [0.055, -0.115], [-0.055, -0.115], [-0.098, -0.07], [-0.098, 0.0]];
    B.prism(flap, [0, 0.088, 0.046], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.012, mul(C.brown, 0.86));
    B.box([0, -0.025, 0.054], 0.016, 0.014, 0.004, C.brass); });
  // ---- arms: periwinkle sleeves, pink cuffs, bare hands ----
  const hands = {};
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 4 : 3; part("limbs"); st.uv = { m: "tile", region: "grain", k: 14 };
    const a = 24 * D2R, d = [s * Math.sin(a), -Math.cos(a), 0], S = s > 0 ? P.armR : P.armL;
    const L = limb(B, S, d, [[-0.02, 0.058, 0.058, C.coat], [0.12, 0.054, 0.054, C.coat], [0.22, 0.05, 0.05, C.coat]], {});
    st.uv = { m: "plain" };
    limb(B, S, d, [[0.215, 0.045, 0.045, C.skin], [0.25, 0.048, 0.038, C.skin], [0.3, 0.04, 0.032, C.skin]], { apex: 0.32 });
    pyramid(B, add(L.at(0.25), mul(L.v, 0.025)), add(L.at(0.27), mul(L.v, 0.06)), 0.015, C.skin);
    part("coat"); st.uv = { m: "tile", region: "grain", k: 14 };
    limb(B, S, d, [[0.15, 0.064, 0.064, C.pink], [0.215, 0.066, 0.066, C.pink]], {});
    hands[s] = L.at(0.265);
  }
  // ---- chibi head + 2 ear nubs, with the face ----
  st.bone = 2; part("head"); st.uv = { m: "face", region: "face_messenger", cx: 0, cy: 1.08, r: 0.225, offCol: C.skin };
  const HC = [0, 1.1, 0.0], HR = [0.225, 0.205, 0.21];
  st.nb = HEAD_NB; chibiHead(B, HC, HR[0], HR[1], HR[2], C.skin); st.nb = null;
  st.uv = { m: "plain" };
  for (const s of [-1, 1]) pyramid(B, [s * 0.212, 1.08, -0.01], [s * 0.258, 1.09, -0.02], 0.032, C.skin);
  // ---- cream-blonde hair: cap (lower at the back), a swooping front tuft under the visor, side locks, spiky nape tufts ----
  part("hair", { open: true }); // the cap's lower rim sits on the head
  { const f = (i) => { const a = ((i + 0.5) * 2 * Math.PI) / 10; return Math.sin(a); }; // +1 front, -1 back
    B.loft([B.ring([0, 1.06, 0], 0.235, 0.222, 10, { fy: (i) => 0.11 * f(i) }), B.ring([0, 1.2, 0], 0.24, 0.228, 10, { fy: (i) => 0.035 * f(i) }), B.ring([0, 1.27, 0], 0.205, 0.195, 10)], C.hair, { apexB: [[0, 1.305, 0], C.hair] });
    pyramid(B, [0.03, 1.245, 0.18], [-0.03, 1.15, 0.228], 0.042, C.hair); // front tuft: a swoop out from under the visor down over the brow
    pyramid(B, [0.075, 1.235, 0.18], [0.08, 1.17, 0.215], 0.03, C.hair);
    pyramid(B, [-0.065, 1.235, 0.18], [-0.115, 1.18, 0.205], 0.03, C.hair);
    for (const s of [-1, 1]) { pyramid(B, [s * 0.21, 1.17, 0.03], [s * 0.228, 1.05, 0.075], 0.036, C.hair); pyramid(B, [s * 0.21, 1.15, -0.07], [s * 0.238, 1.02, -0.06], 0.036, C.hair); }
    for (const x of [-0.11, -0.04, 0.04, 0.11]) pyramid(B, [x, 1.04, -0.18], [x * 1.1, 0.95, -0.215], 0.04, C.hair); }
  // ---- flat-topped courier cap: cream trim band, octagonal flared crown, dark slate visor ----
  part("cap");
  B.pivotXf(rotX(-8 * D2R), [0, 1.27, 0], () => { // the cap sits tilted back a little
  B.lathe([[1.262, 0.228, 0.218], [1.305, 0.234, 0.222], [1.33, 0.255, 0.245], [1.385, 0.29, 0.277], [1.438, 0.266, 0.253], [1.458, 0.17, 0.162]], 8, [C.cream, C.coat, C.coat, C.coat, C.coat], { capA: C.cream, capB: C.coat, cz: -0.012 });
  { const vz = [[-0.17, 0.0], [-0.13, 0.09], [0.0, 0.12], [0.13, 0.09], [0.17, 0.0]];
    B.withXf(rotX(14 * D2R), [0, 1.282, 0.165], () => B.prism(vz, [0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.024, C.visor)); } // tilted down a little
  });
  // ---- frosting-pink scarf wrap + scalloped capelet (10 waves) + ONE scarf tail hanging back-right (+x) ----
  part("scarf_capelet", { open: true });
  B.lathe([[0.82, 0.13, 0.12], [0.86, 0.145, 0.135], [0.915, 0.125, 0.118]], 10, C.pink, { capA: C.pink, capB: C.pink, cz: 0.0 });
  { const sc = (i) => (i % 2 ? -0.03 : 0.0); // the scalloped hem: every other point hangs lower
    B.loft([B.ring([0, 0.83, 0.0], 0.15, 0.14, 20), B.ring([0, 0.77, 0.0], 0.25, 0.19, 20), B.ring([0, 0.71, 0.0], 0.28, 0.21, 20, { fy: sc, f: (i) => (i % 2 ? 1.04 : 1) })], C.pink, {}); }
  { const pts = [[0.07, 0.85, -0.13], [0.09, 0.76, -0.215], [0.1, 0.65, -0.225], [0.105, 0.57, -0.215]], ups = [[0.3, 0, -1], [0.2, 0, -1], [0.2, 0, -1], [0.2, 0, -1]];
    B.strap(pts, ups, 0.075, 0.016, C.pink); }
  const place = { message_scroll: { R: mm(rotX(-0.35), rotZ(0.25)), t: add(hands[1], [0, 0.0, 0.03]) } }; // held up in the right hand
  return { place };
};
BUILD.messenger.props = {
  // the rolled parchment scroll along y (centred): 6-seg roll, the open spiral edge, a brown ribbon band with a knot and 2 tails
  message_scroll: (B, C) => {
    B.part("prop_message_scroll"); B.st.uv = { m: "tile", region: "grain", k: 14 };
    B.tube([0, -0.21, 0], [0, 0.21, 0], 0.045, 0.045, 6, C.paper, { capA: mul(C.paper, 0.88), capB: mul(C.paper, 0.88) });
    B.prism([[0, 0], [0.065, 0.012], [0.065, -0.014]], [0.034, 0, 0.025], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.4, C.paper); // the loose spiral edge
    B.st.uv = { m: "plain" };
    B.lathe([[-0.02, 0.05], [0.02, 0.05]], 6, C.brown, { capA: C.brown, capB: C.brown });
    B.box([0, 0, 0.056], 0.018, 0.02, 0.012, C.brown);
    B.strap([[0.008, -0.008, 0.06], [0.03, -0.05, 0.067], [0.045, -0.09, 0.063]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]], 0.016, 0.005, C.brown);
  },
};

// D. Wafer Elder (sheet: the cherry stem peak at 1.555 m; scaled to 1.50 m, the mitre peak ~1.33 m)
BUILD.elder = (B, C, P) => {
  const { st, part } = B;
  P.torso = [0, 0.42, 0]; P.head = [0, 0.78, 0]; P.armL = [-0.19, 0.68, 0]; P.armR = [0.19, 0.68, 0]; P.legL = [-0.1, 0.3, 0]; P.legR = [0.1, 0.3, 0];
  // ---- tiny dark shoes peeking under the robe (robe part, on the leg bones) ----
  part("robe");
  for (const s of [-1, 1]) { st.bone = s > 0 ? 6 : 5; B.lathe([[0.0, 0.06, 0.085, 0.06], [0.05, 0.055, 0.07, 0.05]], 6, C.wood, { capA: C.wood, capB: C.wood, cx: s * 0.1 }); }
  // ---- the flared floor-length wafer robe (8-seg bell, a pale hem band) ----
  st.bone = 1; st.uv = { m: "tile", region: "weave", k: 3.2 };
  const TR = [[0.025, 0.29, 0.27], [0.1, 0.282, 0.262], [0.4, 0.225, 0.195], [0.62, 0.2, 0.17], [0.75, 0.15, 0.13]];
  B.lathe(TR, 8, [mul(C.wafer, 1.12), C.wafer, C.wafer, C.wafer], { capA: C.wafer, capB: C.wafer, cz: -0.02 });
  const tz = surfZ(TR, -0.02);
  // ---- wide wafer sleeves with purple bands + peach hands ----
  const hands = {};
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 4 : 3; st.uv = { m: "tile", region: "weave", k: 3.2 };
    const a = 23 * D2R, d = [s * Math.sin(a), -Math.cos(a), 0.0], S = s > 0 ? P.armR : P.armL;
    const L = limb(B, S, d, [[-0.02, 0.072, 0.072, C.wafer], [0.19, 0.096, 0.092, C.plum], [0.235, 0.104, 0.098, C.wafer], [0.27, 0.11, 0.1, C.wafer]], {});
    st.uv = { m: "plain" };
    limb(B, S, d, [[0.25, 0.042, 0.035, C.skin], [0.32, 0.042, 0.03, C.skin]], { apex: 0.355 });
    hands[s] = L.at(0.31);
  }
  // ---- short plum shoulder mantle with a golden trim edge + the round brass clasp under the beard ----
  st.bone = 1; part("mantle", { open: true }); st.uv = { m: "tile", region: "grain", k: 14 };
  B.lathe([[0.785, 0.135, 0.115], [0.735, 0.245, 0.2], [0.655, 0.29, 0.235]], 10, C.plum, { cz: -0.02 });
  B.lathe([[0.665, 0.282, 0.228], [0.64, 0.3, 0.244]], 10, C.gold, { cz: -0.02 });
  st.uv = { m: "plain" };
  B.tube([0, 0.62, tz(0.62) + 0.002], [0, 0.62, tz(0.62) + 0.022], 0.03, 0.03, 6, C.brass, {});
  // ---- the centre-front parchment stole with the plum border and the key (atlas), pointed bottom ----
  part("stole"); st.uv = { m: "stole", region: "stole", cx: 0, hw: 0.075, y0: 0.13, y1: 0.6, offCol: C.plum };
  { const z0 = tz(0.36) + 0.006, poly = [[0.075, 0.6], [-0.075, 0.6], [-0.075, 0.2], [0, 0.13], [0.075, 0.2]];
    const at = (x, y, dz) => [x, y, tz(y, x) + 0.004 + dz];
    const F = poly.map(([x, y]) => at(x, y, 0.012)), Bk = poly.map(([x, y]) => at(x, y, 0));
    B.loft([Bk, F], C.plum, { capB: C.plum, capA: C.plum }); void z0; }
  // ---- head + protruding nose + ears + bushy cream eyebrows, with the face ----
  st.bone = 2; part("head"); st.uv = { m: "face", region: "face_elder", cx: 0, cy: 0.96, r: 0.18, offCol: C.skin };
  const HC = [0, 0.945, 0.0], HR = [0.178, 0.175, 0.17];
  st.nb = HEAD_NB; B.ellipsoid(HC, HR[0], HR[1], HR[2], 8, 6, C.skin); st.nb = null;
  st.uv = { m: "plain" };
  const hz = (x, y) => HC[2] + HR[2] * Math.sqrt(Math.max(0.02, 1 - (x / HR[0]) ** 2 - ((y - HC[1]) / HR[1]) ** 2));
  B.ellipsoid([0, 0.925, hz(0, 0.925) + 0.012], 0.032, 0.03, 0.03, 4, 3, mul(C.skin, 0.95));
  for (const s of [-1, 1]) pyramid(B, [s * 0.17, 0.94, -0.01], [s * 0.205, 0.945, -0.02], 0.032, C.skin);
  for (const s of [-1, 1]) B.obox([s * 0.068, 1.035, hz(s * 0.068, 1.035) + 0.004], [0.042, s * 0.008, 0], [0, 0.016, 0], [0, 0, 0.014], C.beard);
  // ---- round brass eyeglasses: 2 octagonal rings, bridge, 2 temple arms ----
  part("glasses", { open: true }); // two wire loops whose ends meet (no caps)
  const gz = hz(0.065, 0.975) + 0.022;
  for (const s of [-1, 1]) {
    const c = [s * 0.066, 0.975, gz], pts = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * 2 * Math.PI; pts.push([c[0] + Math.cos(a) * 0.05, c[1] + Math.sin(a) * 0.05, c[2]]); }
    B.sweep(pts, 0.007, 3, C.brass, { capA: null, capB: null, ph: 0.25 }); // a closed loop (first ring = last ring): no caps needed
    B.sweep([[s * 0.116, 0.98, gz - 0.005], [s * 0.176, 0.97, -0.06]], 0.005, 3, C.brass, {});
  }
  B.sweep([[-0.017, 0.984, gz + 0.004], [0.017, 0.984, gz + 0.004]], 0.006, 3, C.brass, {});
  // ---- fluffy handlebar mustache (2 tapered curled lobes) + the full pointed beard down to the chest + the hair round the back ----
  part("beard", { open: true });
  B.loft([B.ring([0, 0.915, 0.07], 0.172, 0.12, 8), B.ring([0, 0.835, 0.1], 0.17, 0.115, 8), B.ring([0, 0.75, 0.13], 0.13, 0.085, 8)], C.beard, { capA: C.beard, apexB: [[0, 0.655, 0.155], C.beard] });
  for (const s of [-1, 1]) B.sweep([[s * 0.005, 0.893, hz(0, 0.893) + 0.03], [s * 0.05, 0.883, hz(0.05, 0.883) + 0.026], [s * 0.095, 0.868, hz(0.095, 0.868) + 0.012], [s * 0.115, 0.893, hz(0.11, 0.893) + 0.005]], [0.024, 0.021, 0.014, 0.006], 3, C.beard, { ph: 0.25 });
  { // the white hair round the back and sides of the head below the mitre: an open arc (the face stays clear)
    const arc = (y, rx, rz) => { const Q = []; for (let i = 0; i <= 8; i++) { const a = (165 + (210 * i) / 8) * D2R; Q.push([Math.cos(a) * rx, y, -0.02 + Math.sin(a) * rz]); } return Q; };
    B.loft([arc(0.84, 0.16, 0.16), arc(0.94, 0.182, 0.176), arc(1.07, 0.18, 0.172)], C.beard, { closed: false }); }
  // ---- the tall plum bishop mitre: gold base band, twin peaked front / back panels with gold trims ----
  part("mitre");
  B.lathe([[1.065, 0.19, 0.18], [1.13, 0.207, 0.197]], 8, C.gold, { capA: C.gold, capB: C.gold, cz: -0.01 });
  B.lathe([[1.12, 0.19, 0.15], [1.255, 0.19, 0.15]], 8, C.plum, { capA: C.plum, capB: mul(C.plum, 0.8), cz: -0.01 }); // the body between the panels (its top = the floor of the side V notch)
  const pan = [[0.205, 0.0], [0.2, 0.13], [0.15, 0.2], [0.0, 0.25], [-0.15, 0.2], [-0.2, 0.13], [-0.205, 0.0]];
  for (const fz of [1, -1]) { // the twin peaked panels, leaning apart; their faces carry the gold border (atlas "mitre")
    const R1 = rotX(fz * 13 * D2R), t1 = [0, 1.12, fz * 0.125 - 0.01];
    st.uv = { m: "stole", region: "mitre", cx: 0, hw: 0.205, y0: 1.12, y1: 1.364, dir: [0, 0, fz], min: 0.5, offCol: C.plum };
    B.withXf(R1, t1, () => B.prism(pan, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.055, C.plum));
    st.uv = { m: "plain" };
    if (fz > 0) B.withXf(R1, t1, () => B.box([0, 0.12, 0.03], 0.022, 0.11, 0.004, C.gold)); // the gold band up the front
  }
  // ---- the matte crimson cherry (6 x 4) on the peak + a curved brown stem (4-sided, 3 segments) ----
  part("cherry");
  B.ellipsoid([0, 1.41, 0.0], 0.062, 0.058, 0.062, 6, 4, C.cherry);
  B.sweep([[0, 1.455, 0], [0.01, 1.495, 0.0], [0.032, 1.528, 0.0], [0.062, 1.545, 0.0]], 0.007, 4, C.wood, { capA: C.wood, capB: C.wood });
  const place = { pretzel_staff: { R: I3, t: [hands[1][0] + 0.02, 0.0, hands[1][2] + 0.01] } }; // butt on the ground, through the right hand
  return { place };
};
BUILD.elder.props = {
  // the pretzel staff standing on its butt (y 0): a gnarled 6-seg shaft, 2 thin strands twisting round it, a heart-shaped pretzel finial (salt atlas)
  pretzel_staff: (B, C) => {
    B.part("prop_pretzel_staff"); B.st.uv = { m: "tile", region: "wood", k: 8 };
    const sh = []; for (let i = 0; i <= 5; i++) { const y = 0.004 + (i / 5) * 1.066; sh.push([0.012 * Math.sin(i * 1.9), y, 0.01 * Math.cos(i * 2.3)]); }
    B.sweep(sh, sh.map((_, i) => 0.03 - 0.005 * (i / 5)), 6, C.wood, {});
    for (const ph of [0, Math.PI]) { const st2 = []; for (let i = 0; i <= 5; i++) { const t = i / 5, a = ph + t * Math.PI * 3.2, y = 0.42 + t * 0.66; st2.push([Math.cos(a) * 0.031, y, Math.sin(a) * 0.031]); } B.sweep(st2, 0.012, 4, mul(C.wood, 1.12), {}); }
    // the pretzel: one closed loop through 12 points (a heart: two lobes crossing at the bottom twist), 5-sided tube
    B.st.uv = { m: "tile", region: "salt", k: 16 };
    const pr = [[0, 1.07], [0.1, 1.14], [0.17, 1.23], [0.17, 1.32], [0.1, 1.37], [0.02, 1.31], [-0.1, 1.37], [-0.17, 1.32], [-0.17, 1.23], [-0.1, 1.14], [0, 1.07]];
    B.sweep(pr.map(([x, y], i) => [x, y, 0.018 * Math.sin(i * 1.3)]), 0.026, 5, C.wood, {});
    B.sweep([[-0.11, 1.15, 0.02], [0.0, 1.235, 0.03], [0.11, 1.15, 0.02]], 0.022, 5, C.wood, {}); // the twist crossing the middle
    B.st.uv = { m: "plain" };
  },
};

// E. Macaron Child (sheet: the pom-pom top at 1.20 m; scaled to 1.00 m)
BUILD.child = (B, C, P) => {
  const { st, part } = B;
  P.torso = [0, 0.3, 0]; P.head = [0, 0.655, 0]; P.armL = [-0.15, 0.575, 0]; P.armR = [0.15, 0.575, 0]; P.legL = [-0.085, 0.29, 0]; P.legR = [0.085, 0.29, 0];
  // ---- bare short legs, cream ankle socks, coral Mary Janes with tan soles and an instep strap ----
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 6 : 5; const x = s * 0.085; part("limbs");
    B.lathe([[0.12, 0.048], [0.31, 0.052]], 6, C.skin, { capA: C.skin, capB: C.skin, cx: x });
    B.lathe([[0.05, 0.054], [0.135, 0.056]], 6, C.sock, { capA: C.sock, capB: C.sock, cx: x });
    B.lathe([[0.012, 0.06, 0.09, 0.03], [0.06, 0.056, 0.08, 0.025]], 6, C.pink, { capA: C.pink, capB: C.pink, cx: x });
    B.box([x, 0.008, 0.03], 0.062, 0.008, 0.092, C.sole);
    B.box([x, 0.064, 0.06], 0.058, 0.007, 0.012, mul(C.pink, 0.85));
  }
  // ---- the oversized periwinkle pullover: A-line to mid-thigh, darker hem trim, crew neck; flared sleeves with darker cuffs ----
  st.bone = 1; part("sweater"); st.uv = { m: "tile", region: "grain", k: 14 };
  const TR = [[0.255, 0.2, 0.165], [0.29, 0.195, 0.16], [0.45, 0.178, 0.148], [0.6, 0.152, 0.128], [0.65, 0.095, 0.085]];
  B.lathe(TR, 8, [C.sweaterd, C.sweater, C.sweater, mul(C.sweater, 1.08)], { capA: C.sweaterd, capB: C.sweater, cz: 0.0 });
  const tz = surfZ(TR, 0);
  const hands = {};
  for (const s of [-1, 1]) {
    st.bone = s > 0 ? 4 : 3; const a = 25 * D2R, d = [s * Math.sin(a), -Math.cos(a), 0], S = s > 0 ? P.armR : P.armL;
    part("sweater"); st.uv = { m: "tile", region: "grain", k: 14 };
    const L = limb(B, S, d, [[-0.02, 0.06, 0.06, C.sweater], [0.17, 0.07, 0.068, C.sweater]], {});
    limb(B, S, d, [[0.165, 0.072, 0.07, C.sweaterd], [0.205, 0.07, 0.068, C.sweaterd]], {});
    part("limbs"); st.uv = { m: "plain" };
    limb(B, S, d, [[0.2, 0.034, 0.032, C.skin], [0.235, 0.038, 0.028, C.skin], [0.27, 0.03, 0.024, C.skin]], { apex: 0.29 });
    hands[s] = L.at(0.245);
  }
  // ---- big round head + 2 ear nubs, with the face ----
  st.bone = 2; part("head"); st.uv = { m: "face", region: "face_child", cx: 0, cy: 0.83, r: 0.215, offCol: C.skin };
  const HC = [0, 0.85, 0.0], HR = [0.215, 0.19, 0.2];
  st.nb = HEAD_NB; chibiHead(B, HC, HR[0], HR[1], HR[2], C.skin); st.nb = null;
  st.uv = { m: "plain" };
  for (const s of [-1, 1]) pyramid(B, [s * 0.203, 0.83, -0.01], [s * 0.243, 0.84, -0.02], 0.03, C.skin);
  // ---- coral-salmon hair: cap, parted bangs, side locks, 2 puffy teardrop low pigtails, 2 dark ties ----
  part("hair", { open: true }); // the cap's lower rim sits on the head
  { const f = (i) => Math.sin(((i + 0.5) * 2 * Math.PI) / 10);
    B.loft([B.ring([0, 0.8, -0.005], 0.226, 0.21, 10, { fy: (i) => 0.1 * f(i) }), B.ring([0, 0.92, -0.005], 0.23, 0.214, 10, { fy: (i) => 0.03 * f(i) }), B.ring([0, 0.99, 0], 0.195, 0.185, 10)], C.hair, { apexB: [[0, 1.03, 0], C.hair] });
    for (const [x0, x1] of [[0.01, -0.09], [-0.01, 0.08], [0.1, 0.145], [-0.1, -0.15]]) pyramid(B, [x0 * 0.6, 0.965, 0.165], [x1, 0.905, hz(x1, 0.905) + 0.012], 0.045, C.hair);
    for (const s of [-1, 1]) pyramid(B, [s * 0.205, 0.9, 0.04], [s * 0.215, 0.76, 0.07], 0.04, C.hair);
    for (const s of [-1, 1]) {
      B.ellipsoid([s * 0.262, 0.72, -0.06], 0.055, 0.075, 0.05, 6, 3, C.hair);
      pyramid(B, [s * 0.262, 0.67, -0.06], [s * 0.292, 0.615, -0.065], 0.035, C.hair);
      B.lathe([[0.755, 0.03], [0.785, 0.03]], 6, C.tie, { capA: C.tie, capB: C.tie, cx: s * 0.23, cz: -0.06 });
    } }
  function hz(x, y) { return HC[2] + HR[2] * Math.sqrt(Math.max(0.02, 1 - (x / HR[0]) ** 2 - ((y - HC[1]) / HR[1]) ** 2)); }
  // ---- the coral-pink macaron hat: lower shell rim, ruffled cream filling, upper shell dome, pom-pom ----
  part("hat", { open: true });
  B.pivotXf(rotX(-7 * D2R), [0, 1.0, 0], () => { // worn tilted back a little (the front edge higher)
  B.lathe([[0.955, 0.23, 0.22], [0.997, 0.256, 0.246], [1.04, 0.25, 0.24]], 10, C.pink, { cz: -0.005 });
  B.loft([B.ring([0, 1.04, -0.005], 0.255, 0.245, 20, { f: (i) => (i % 2 ? 0.985 : 1.015) }), B.ring([0, 1.075, -0.005], 0.255, 0.245, 20, { f: (i) => (i % 2 ? 1.015 : 0.985) })], C.cream, {});
  B.lathe([[1.075, 0.246, 0.236], [1.125, 0.224, 0.214], [1.165, 0.152, 0.146]], 10, C.pink, { apexB: [[0, 1.185, -0.005], C.pink], cz: -0.005 });
  B.ellipsoid([0, 1.195, -0.005], 0.042, 0.03, 0.042, 6, 4, C.pink);
  });
  // ---- the mint macaron backpack: 2 rounded shells, cream filling, 2 green straps over the shoulders to the front ----
  part("backpack");
  { const bc = [0, 0.515, -0.215];
    for (const sy of [-1, 1]) B.lathe([[bc[1] + sy * 0.014, 0.15, 0.085], [bc[1] + sy * 0.04, 0.148, 0.084], [bc[1] + sy * 0.11, 0.108, 0.062]], 8, [C.sage, C.mint], { capA: C.mint, apexB: [[0, bc[1] + sy * 0.145, bc[2]], C.mint], cz: bc[2] }); // the two tall shells
    B.lathe([[bc[1] - 0.016, 0.14, 0.078], [bc[1] + 0.016, 0.14, 0.078]], 8, C.cream, { capA: C.cream, capB: C.cream, cz: bc[2] });
    for (const s of [-1, 1]) {
      const pts = [[s * 0.09, 0.58, -0.15], [s * 0.105, 0.63, tz(0.63, 0.105, true) - 0.005], [s * 0.112, 0.66, 0.0], [s * 0.11, 0.6, tz(0.6, 0.11) + 0.003], [s * 0.12, 0.48, tz(0.48, 0.12) + 0.004]];
      B.strap(pts, [[0, 0.3, -1], [0, 0.6, -1], [0, 1, 0], [0, 0.3, 1], [0.2, 0, 1]], 0.032, 0.012, mul(C.mint, 0.9));
    } }
  const PW = mm(rotZ(-24 * D2R), rotX(12 * D2R)); // held up in the right hand, the stick leaning out to her right so the wheel is beside her head
  const place = { rainbow_pinwheel: { R: PW, t: add(hands[1], mv(PW, [0, -0.07, 0])) } };
  return { place };
};
BUILD.child.props = {
  // the rainbow pinwheel: a thin tan stick (y 0..0.58), the wheel at y 0.54 facing +z: 5 folded triangular sails + the centre pin button
  rainbow_pinwheel: (B, C) => {
    B.part("prop_rainbow_pinwheel"); B.st.uv = { m: "plain" };
    B.tube([0, 0, 0], [0, 0.56, 0], 0.008, 0.008, 4, C.stick, { capA: C.stick, capB: C.stick });
    const cy = 0.54, cz = 0.02, R = 0.23, cols = [C.b1, C.b2, C.b3, C.b4, C.b5];
    for (let k = 0; k < 5; k++) { // a sail: from the hub out to a tip, folded: the tip edge lifts toward +z
      const a = Math.PI / 2 + (k * 2 * Math.PI) / 5, b = a + (2 * Math.PI) / 5 * 0.62;
      const hub = [0, cy, cz], p1 = [Math.cos(a) * R, cy + Math.sin(a) * R, cz], p2 = [Math.cos(b) * R * 0.62, cy + Math.sin(b) * R * 0.62, cz + 0.05], mid = lerp(p1, p2, 0.5), fold = [mid[0] * 0.55, cy + (mid[1] - cy) * 0.55, cz + 0.012];
      const col = cols[k], back = mul(col, 0.82);
      B.tri(hub, p1, fold, col, [0, 0, 1]); B.tri(fold, p1, p2, col, [0, 0, 1]); B.tri(hub, fold, p2, col, [0, 0, 1]);
      const off = [0, 0, -0.004], h2 = add(hub, off), q1 = add(p1, off), q2 = add(p2, off), f2 = add(fold, off);
      B.tri(h2, q1, f2, back, [0, 0, -1]); B.tri(f2, q1, q2, back, [0, 0, -1]); B.tri(h2, f2, q2, back, [0, 0, -1]);
      const hubC = [0, cy, cz], side = (u, w) => B.quad(u, w, add(w, off), add(u, off), back, sub(lerp(u, w, 0.5), lerp(hubC, fold, 0.5)));
      side(hub, p1); side(p1, p2); side(p2, hub);
    }
    B.withXf(rotX(90 * D2R), [0, cy, cz + 0.004], () => B.lathe([[0, 0.02], [0.012, 0.02]], 6, C.b1, { capA: C.b1, apexB: [[0, 0.024, 0], C.b1] })); // the centre pin button
  },
};

// ---------------------------------------------------------------- assembly ----------------------------------------------------------------
export function residentGeometry(type, { variant = 0, props = "hand", pass = 4 } = {}) {
  if (!BUILD[type]) throw new Error("unknown resident type " + type);
  const pal = (RESIDENT_VARIANTS[type] || [{}])[variant];
  if (!pal) throw new Error(`unknown variant ${variant} of ${type}`);
  const C = {};
  for (const [k, v] of Object.entries(PALETTE[type])) C[k] = hx(pal[k] || v);
  const B = makeBuilder(type, rngOf(15000 + RESIDENT_TYPES.indexOf(type) * 977));
  if (pass <= 1) B.st.only = new Set(MASS[type]);
  if (pass <= 2) B.st.grey = true;
  const P = {};
  const { place } = BUILD[type](B, C, P);
  const body = B.M;
  const bodyTris = body.indices.length / 3;
  // the props, each in its own frame (the PROP column), then (props = "hand") placed in the hand on its prop bone
  const propMeshes = RESIDENT_PROPS[type].map(([item], k) => {
    const m = newMesh(), old = B.into(m);
    B.st.bone = 7 + k; B.st.R = I3; B.st.t = [0, 0, 0];
    BUILD[type].props[item](B, C);
    B.into(old);
    m.bone = 7 + k; m.item = item;
    return m;
  });
  const bodyBox = boundsOf(body.positions);
  if (props === "hand") propMeshes.forEach((m) => B.append(m, place[m.item].R, place[m.item].t, m.bone));
  // normalise: feet on y = 0, the body's top at the target height (uniform scale about the feet centre)
  // (pass 1 has no crest / cherry / pom-pom on top: it takes the final model's scale, so its metric check is the real one)
  const target = RESIDENT_HEIGHT[type], y0 = bodyBox.min[1], s = pass <= 1 ? residentGeometry(type, { variant, props: "apart" }).scale : target / (bodyBox.max[1] - y0);
  const fix = (p) => [p[0] * s, (p[1] - y0) * s, p[2] * s];
  const scaleMesh = (m, shift) => { for (let i = 0; i < m.positions.length; i += 3) { m.positions[i] *= s; m.positions[i + 1] = (m.positions[i + 1] - (shift ? y0 : 0)) * s; m.positions[i + 2] *= s; } };
  scaleMesh(body, true);
  propMeshes.forEach((m) => scaleMesh(m, false));
  const bones = residentBones(type), parents = residentParents(type);
  const pivots = [[0, 0, 0], fix(P.torso), fix(P.head), fix(P.armL), fix(P.armR), fix(P.legL), fix(P.legR), ...RESIDENT_PROPS[type].map(([item]) => fix(place[item].t))];
  const propTris = propMeshes.reduce((n, m) => n + m.indices.length / 3, 0);
  const bounds = boundsOf(body.positions);
  const bodyBounds = { min: fix(bodyBox.min), max: fix(bodyBox.max) };
  return { type, name: "npc_" + RESIDENT_NAMES[type] + "_root", target, height: bounds.max[1] - bounds.min[1], mesh: body, propMeshes, tris: bodyTris + propTris, bodyTris, propTris,
    parts: { ...B.parts }, partOrder: B.order.slice(), open: [...B.open], bones, parents, pivots, bounds, bodyBounds, scale: s, variant, pass, props };
}
function boundsOf(p) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  return { min, max };
}

// The prompt's validator, on the pure buffers: triangle budget, grounding (|minY| <= 0.005), height (target +- 0.01 m), outward winding
// (every triangle's index order a, b, c has cross(b - a, c - a) opposite its flat normal: Babylon's left-handed front faces, as in npcGeo),
// finite numbers. Returns { ok, tris, maxTris, minY, maxY, height, target, grounded, heightOk, badWinding, issues[] }.
export function auditCharacter(g, target = g.target, maxTris = RESIDENT_LIMIT) {
  const m = g.mesh, issues = [];
  const b = boundsOf(m.positions), minY = b.min[1], maxY = b.max[1], height = maxY - minY;
  let badWinding = 0, nonFinite = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [i0, i1, i2] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    const p = (i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
    const n = [m.normals[i0 * 3], m.normals[i0 * 3 + 1], m.normals[i0 * 3 + 2]];
    if (dot(cross(sub(p(i1), p(i0)), sub(p(i2), p(i0))), n) >= 0) badWinding++;
  }
  for (const v of m.positions) if (!Number.isFinite(v)) nonFinite++;
  const grounded = Math.abs(minY) <= 0.005, heightOk = Math.abs(height - target) <= 0.01;
  if (g.tris > maxTris) issues.push(`tris ${g.tris} > ${maxTris}`);
  if (!grounded) issues.push(`minY ${minY.toFixed(4)}`);
  if (!heightOk) issues.push(`height ${height.toFixed(3)} vs ${target}`);
  if (badWinding) issues.push(`${badWinding} triangles wound inward`);
  if (nonFinite) issues.push(`${nonFinite} non-finite numbers`);
  return { ok: !issues.length, tris: g.tris, maxTris, minY, maxY, height, target, grounded, heightOk, badWinding, issues };
}

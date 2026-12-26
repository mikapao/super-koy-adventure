// T158: Magic Puppupping, the Dessert Town villain (a cheeky chibi magician, not scary), as pure geometry (no Babylon, no DOM: tested in
// Node), from the owner's prompt (team/tasks/T158-owner-spec.md) and turnaround sheet (team/art/puppupping-ref.jpg). Same pipeline as the
// T150 residents (world/dessert/residentGeo.js).
//
// puppuppingGeometry({ props = "hand", pass = 4 }) -> {
//   name ("boss_magic_puppupping_root"), target (2.15 m), height, mesh, orbMesh, wandMesh, wandOrbMesh, tris, bodyTris, wandTris, parts { name: tris },
//   partOrder, bones [names], parents, pivots [[x, y, z]], bounds (mesh + orb), bodyBounds (without the wand), scale (sheet -> metres), props, pass }
// mesh / orbMesh = { positions, normals, colors, uvs, indices, bones, tp } plain arrays: every triangle has its own 3 vertices (flat facets),
// `bones[i]` is the ONE bone of vertex i (rigid skinning, weight 1), `tp[t]` the part index of triangle t (partOrder).
// props: "hand" = the Crescent Moon Wand in her RIGHT hand (+X) on prop_crescent_wand_root, a child of arm_R_pivot (the game);
//        "apart" = the wand standing on the floor beside her right side (QA), its bone a child of the root;
//        "none" = the body only (the sheet's 8 views; the wand callout uses wandMesh / wandOrbMesh, the wand in its own frame).
// The orb is its own buffer (orbMesh, on the prop bone) because it wears the soft glow material. `tris` always counts body + wand + orb.
// pass (the prompt's 4-pass protocol): 1 = the massing parts only (grey), 2 = every form (grey), 3 / 4 = palette colours + the atlas
// (4 = the final model after the QA fix loop; the same buffers as 3).
//
// Model frame: feet on y = 0, centred on x = z = 0, she faces +Z; +X is her RIGHT (Babylon is left-handed: on the left of the picture
// when she faces the viewer). The body is built in "sheet metres" (measured off the owner's sheet, whose drawing reaches 2.49 on its own
// metric grid) and scaled uniformly so the top of the buns is 2.15 m; the wand is built in real metres (1.30 m long) and never scaled.
// Bones (the prompt's pivots): 0 boss_magic_puppupping_root, 1 torso_pivot (the hips: the whole upper body sways over the legs), 2 head_pivot
// (neck), 3 bun_R_pivot / 4 bun_L_pivot (where each bun meets the head; children of the head), 5 arm_R_pivot / 6 arm_L_pivot (shoulders,
// children of the torso), 7 leg_R_pivot / 8 leg_L_pivot (hips, children of the root), 9 prop_crescent_wand_root (the grip).
// Rotation convention (Babylon, like the residents): +x about x swings a hanging part's lower end backwards (head: nods forward).
import { regionUV, PLAIN_UV, BUN_U_SPAN, PALETTE } from "./puppuppingTex.js";

export const PUPPUPPING_NAME = "boss_magic_puppupping_root";
export const PUPPUPPING_HEIGHT = 2.15;
export const PUPPUPPING_HEIGHT_TOL = 0.02;
export const PUPPUPPING_LIMIT = 2500;
export const PUPPUPPING_TARGET = 2280;
export const WAND_LENGTH = 1.3;
export const PUPPUPPING_BONES = [PUPPUPPING_NAME, "torso_pivot", "head_pivot", "bun_R_pivot", "bun_L_pivot", "arm_R_pivot", "arm_L_pivot", "leg_R_pivot", "leg_L_pivot", "prop_crescent_wand_root"];
export const BONE = Object.fromEntries(PUPPUPPING_BONES.map((n, i) => [n, i]));
export const puppuppingParents = (props = "hand") => [-1, 0, 1, 2, 2, 1, 1, 0, 0, props === "hand" ? 5 : 0];
// the prompt's per-part triangle budget (section 3: 2,280 of 2,500)
export const PART_BUDGET = {
  head: 140, hair_shell: 116, buns: 336, bangs: 160,
  collar: 96, bodice: 140, chest_gem: 40, lower_body_legs: 240, arms: 160,
  wand_shaft: 72, wand_ribbon: 160, wand_star_collar: 48, wand_bow: 116, wand_beads: 192, wand_crescent: 184, wand_orb: 80,
};
export const WAND_PARTS = Object.keys(PART_BUDGET).filter((p) => p.startsWith("wand_"));
// pass 1: the massing blockout (oblate head + hair, the twin buns, the pear body, peg legs, stubby arms, the wand's shaft + crescent + orb)
export const MASS_PARTS = ["head", "hair_shell", "buns", "bodice", "lower_body_legs", "arms", "wand_shaft", "wand_crescent", "wand_orb"];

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
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const D2R = Math.PI / 180;
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const mv = (R, p) => [R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2], R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2], R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]];
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const newMesh = () => ({ positions: [], normals: [], colors: [], uvs: [], indices: [], bones: [], tp: [] });
const COL = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, hx(v)]));
const GREY = [0.78, 0.78, 0.78];

// ---------------------------------------------------------------- the builder ----------------------------------------------------------------
// State: the current bone, part and uv mode. tri() writes one flat triangle (outward normal by the hint; Babylon's left-handed order a, c, b
// like the residents) with its uv from the uv mode. uv modes:
//   plain; front (planar front projection into a full-colour region: { region, cx, cy, r, min, offCol } for facets facing +z, else plain
//   with offCol); wrap (the face since T158b: like front, but u from the angle round the head, see uvOf); grad ({ A, d, L }: v = along the axis, the arm gradient); bun ({ C, A, e1 }: spherical round the axis A, periodic u).
function makeBuilder(rng, parts, order, st) {
  let M = newMesh();
  const WHITE = [1, 1, 1];
  function part(name) { st.part = name; if (!(name in parts) && (!st.only || st.only.has(name))) { parts[name] = 0; order.push(name); } }
  function uvOf(a, b, c, n) {
    const U = st.uv;
    if (U.m === "front") {
      if (n[2] < (U.min ?? 0.25)) return { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV], col: U.offCol };
      const f = (p) => regionUV(U.region, 0.5 - (p[0] - U.cx) / (2 * U.r), 0.5 + (p[1] - U.cy) / (2 * U.r));
      return { uv: [f(a), f(b), f(c)], white: true };
    }
    if (U.m === "wrap") { // T158b, the face: wrapped round the head (u from the angle round the vertical axis through U.c, v from the height): even
      // texel density on the round face, so the features stay crisp on the cheeks and in profile instead of smearing across the side facets
      if (n[2] < (U.min ?? 0.25)) return { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV], col: U.offCol };
      const f = (p) => regionUV(U.region, 0.5 - (U.R * Math.atan2(p[0] - U.c[0], p[2] - U.c[2])) / (2 * U.r), 0.5 + (p[1] - U.cy) / (2 * U.r));
      return { uv: [f(a), f(b), f(c)], white: true };
    }
    if (U.m === "grad") { const f = (p) => regionUV("arm", 0.5, clamp01(dot(sub(p, U.A), U.d) / U.L)); return { uv: [f(a), f(b), f(c)], white: true }; }
    if (U.m === "bun") { // spherical round the (tilted) axis A: u = angle / 2pi (BUN_REPEATS painted per turn), v = polar 0 (bottom) .. 1 (top)
      const e2 = cross(U.A, U.e1);
      const q = [a, b, c].map((p) => { const w = norm(sub(p, U.C)); return [Math.atan2(dot(w, e2), dot(w, U.e1)) / (2 * Math.PI), 1 - Math.acos(Math.max(-1, Math.min(1, dot(w, U.A)))) / Math.PI]; });
      for (let i = 1; i < 3; i++) { while (q[i][0] - q[0][0] > 0.5) q[i][0] -= 1; while (q[i][0] - q[0][0] < -0.5) q[i][0] += 1; }
      const span = Math.max(q[0][0], q[1][0], q[2][0]) - Math.min(q[0][0], q[1][0], q[2][0]);
      if (span > 0.2) { const u0 = q[0][0]; q.forEach((p) => { p[0] = u0; }); } // a facet round the mapping pole: one colour (the poles are plain)
      const mn = Math.min(q[0][0], q[1][0], q[2][0]), sh = -Math.floor(mn);
      return { uv: q.map(([u, v]) => regionUV("bun", (u + sh) / BUN_U_SPAN, v)), white: true };
    }
    return { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV] };
  }
  function tri(a, b, c, col, hint) {
    if (st.only && !st.only.has(st.part)) return;
    let n = cross(sub(b, a), sub(c, a));
    const l = len(n);
    if (l < 1e-10) return;
    n = mul(n, 1 / l);
    if (hint && dot(n, hint) < 0) { const t = b; b = c; c = t; n = mul(n, -1); }
    const U = st.grey ? { uv: [PLAIN_UV, PLAIN_UV, PLAIN_UV] } : uvOf(a, b, c, n);
    let base = U.white ? WHITE : (U.col || col);
    if (st.grey) base = GREY;
    const k = 1 + (rng() - 0.5) * 0.05; // a hair of per-facet variation
    const cc = [Math.min(1, base[0] * k), Math.min(1, base[1] * k), Math.min(1, base[2] * k), 1];
    const k0 = M.positions.length / 3;
    const ns = st.nb ? norm(add(n, st.nb)) : n; // the head: the stored normal leans up / forward a little so the lower face is not dark
    [[a, U.uv[0]], [c, U.uv[2]], [b, U.uv[1]]].forEach(([p, uv]) => {
      M.positions.push(p[0], p[1], p[2]); M.normals.push(ns[0], ns[1], ns[2]); M.colors.push(cc[0], cc[1], cc[2], cc[3]); M.uvs.push(uv[0], uv[1]); M.bones.push(st.bone);
    });
    M.indices.push(k0, k0 + 1, k0 + 2);
    parts[st.part]++;
    M.tp.push(order.indexOf(st.part));
  }
  const quad = (a, b, c, d, col, hint) => { tri(a, b, c, col, hint); tri(a, c, d, col, hint); };
  // ring of n points round centre c (half sizes rx, rz), angle a_i = (i + ph) * 2pi / n from +x towards +z; o.f(i) scales, o.fy(i) moves y
  const ring = (c, rx, rz, n, o = {}) => { const ph = o.ph ?? 0.5, P = []; for (let i = 0; i < n; i++) { const a = ((i + ph) * 2 * Math.PI) / n, s = o.f ? o.f(i) : 1, kb = Math.sin(a) < 0 && o.kzB ? o.kzB : 1; P.push([c[0] + Math.cos(a) * rx * s, c[1] + (o.fy ? o.fy(i) : 0), c[2] + Math.sin(a) * rz * s * kb]); } return P; }; // (o.kzB: the back half shallower)
  // loft through rings of points (same count); col: one colour or one per section; capA / capB: fan colour; apexA / apexB: [point, colour]
  function loft(P, col, o = {}) {
    const n = P[0].length, cs = P.map(avg), per = Array.isArray(col[0]);
    for (let k = 0; k < P.length - 1; k++) {
      const cl = per ? col[k] : col;
      for (let i = 0; i < (o.open ? n - 1 : n); i++) {
        const j = (i + 1) % n, q = [P[k][i], P[k][j], P[k + 1][j], P[k + 1][i]];
        const mid = lerp(cs[k], cs[k + 1], 0.5), h = o.hint ? o.hint(q, mid) : sub(avg(q), mid);
        tri(q[0], q[1], q[2], cl, h); tri(q[0], q[2], q[3], cl, h);
      }
    }
    const last = P.length - 1;
    const fan = (rg, cen, cl, h) => { for (let i = 0; i < n; i++) tri(cen, rg[i], rg[(i + 1) % n], cl, h); };
    const axis = P.length > 1 ? sub(cs[last], cs[0]) : o.apexB ? sub(o.apexB[0], cs[0]) : o.apexA ? sub(cs[0], o.apexA[0]) : (o.axis || [0, 1, 0]);
    if (o.capA) fan(P[0], cs[0], o.capA, mul(axis, -1));
    if (o.capB) fan(P[last], cs[last], o.capB, axis);
    if (o.apexA) fan(P[0], o.apexA[0], o.apexA[1], add(sub(o.apexA[0], cs[0]), mul(axis, -0.01)));
    if (o.apexB) fan(P[last], o.apexB[0], o.apexB[1], add(sub(o.apexB[0], cs[last]), mul(axis, 0.01)));
  }
  // lathe: profile [[y, rx, rz?]] round the vertical axis at (cx, cz)
  const lathe = (prof, n, col, o = {}) => loft(prof.map(([y, rx, rz]) => ring([o.cx ?? 0, y, o.cz ?? 0], rx, rz ?? rx, n, o)), col, o);
  // a faceted sphere / spheroid: nLon x nLat (pole fans): 2 nLon + 2 nLon (nLat - 2) triangles. prof: optional [[t (-1..1 of ry), k]] rings
  function spheroid(c, rx, ry, rz, nLon, nLat, col, o = {}) {
    const P = [];
    if (o.prof) for (const [t, k] of o.prof) P.push(ring([c[0], c[1] + t * ry, c[2]], rx * k, rz * k, nLon, o));
    else for (let k = 1; k < nLat; k++) { const t = (k / nLat) * Math.PI, y = -Math.cos(t), s = Math.sin(t); P.push(ring([c[0], c[1] + y * ry, c[2]], rx * s, rz * s, nLon, o)); }
    loft(P, col, { apexA: [[c[0], c[1] - ry, c[2]], col], apexB: [[c[0], c[1] + ry, c[2]], col] });
  }
  function frame(d) { const ref = Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1]; const u = norm(cross(ref, d)), v = cross(d, u); return [u, v]; }
  // a limb along d from S: rings [t, r] (n sides); capA at the first ring, apex at tApex
  function limb(S, d, rings, n, col, apex) {
    const [u, v] = frame(d), at = (t) => add(S, mul(d, t));
    const rg = (t, r) => { const C0 = at(t), P = []; for (let i = 0; i < n; i++) { const an = ((i + 0.5) * 2 * Math.PI) / n; P.push(add(C0, add(mul(u, Math.cos(an) * r), mul(v, Math.sin(an) * r)))); } return P; };
    loft(rings.map(([t, r]) => rg(t, r)), col, { capA: col, apexB: [at(apex), col] });
    return { at, u, v };
  }
  // an oriented box: centre, three half-axis vectors (12 triangles)
  const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
  function obox(c0, ax, ay, az, col) {
    const c = []; for (let i = 0; i < 8; i++) c.push(add(c0, add(add(mul(ax, i & 1 ? 1 : -1), mul(ay, i & 2 ? 1 : -1)), mul(az, i & 4 ? 1 : -1))));
    for (const fi of FACES) { const q = fi.map((i) => c[i]); quad(q[0], q[1], q[2], q[3], col, sub(avg(q), c0)); }
  }
  const into = (m) => { const old = M; M = m; return old; };
  return { part, tri, quad, ring, loft, lathe, spheroid, limb, obox, frame, into, get M() { return M; } };
}

// ---------------------------------------------------------------- the body (sheet metres) ----------------------------------------------------------------
// Measured off the sheet's FRONT and RIGHT views (96.5 px per sheet metre, ground row 350): bun tops 2.49, bun centres x +-0.64 y 2.09 z -0.30
// (r 0.40), hair crown 2.16, chin 0.95, head 1.26 wide, collar 0.75-0.9, crimson bodice to a zigzag hem at 0.48-0.57, charcoal pear 0.13-0.64
// (0.71 wide, 0.63 deep), peg legs 0.25 wide at x +-0.19 below 0.15, arm tips at x +-0.64 y 0.52 (about 30 deg below horizontal).
// T158b: the head is no longer a plain spheroid with a flat front. HEAD.rings = [t (-1..1 of ry), k (the horizontal size: the FRONT view's
// silhouette, as in T158), F (the front's depth on the centre line, fading out by cos^2 toward the sides: the side profile)], so the profile
// runs forehead -> brow -> a slightly recessed eye band -> the nose bump (HEAD.nose, its own little faceted button) -> mouth -> a full
// cheek / chin curving back under to the neck. cols = the column angles from the front (mirrored; dense on the face, sparse at the back
// under the hair). plan = the front half's depth goes as cos(a)^plan (a rounder face in plan, so the eyes sit round the curve in profile);
// cheek = a round bulge on the cheeks for the 3/4 views (0 at the front centre and at the sides: the front silhouette stays); eye = the
// shallow eye sockets under the brow (k deep, over the angles a and the heights t).
export const HEAD = { c: [0, 1.5, 0], rx: 0.54, ry: 0.555, rz: 0.5, kzB: 0.86,
  rings: [[-0.97, 0.42, 1.3], [-0.88, 0.72, 1.2], [-0.74, 0.87, 1.11], [-0.58, 0.935, 1.045], [-0.4, 0.97, 0.985], [-0.2, 0.995, 1.01], [0.05, 0.99, 1.0], [0.38, 0.92, 1.0], [0.72, 0.7, 1.0]],
  cols: [0, 24, 48, 72, 100, 140, 180], plan: 1.3, cheek: { k: 0.07, t: [-0.85, -0.35] }, eye: { k: 0.07, a: [8, 60], t: [-0.6, -0.2] },
  nose: { y: 1.158, base: [0.056, 0.05], front: [0.043, 0.037], out: 0.042, tip: 0.064, drop: 0.01 } };
// T158b: the rim of the hair shell (degrees from the front -> height): high round the face back to 75 deg (the hood opening reaches
// mid-depth), then the hood edge drops behind the cheek to the jaw (105 deg) and stays low round the nape, as on the sheet's RIGHT / LEFT
// views. lip: the shell's rim folds in to the skin (a hood edge with thickness; it also closes the gap so the hidden skull can be skipped).
export const HAIR = { c: [0, 1.53, 0], rx: 0.645, ry: 0.63, gap: 0.025, rzF: 0.57, rzB: 0.64, cols: 12, rows: 4, crown: 22, rim: [[0, 1.53], [15, 1.53], [45, 1.56], [75, 1.5], [105, 1.03], [135, 1.0], [180, 0.99]], lip: 0.012 };
export const BUN = { x: 0.64, y: 2.09, z: -0.3, r: 0.4 };
export const FACE_BOX = { cx: 0, cy: 1.27, r: 0.5, R: 0.48 }; // (R: the wrapped mapping u = R x the angle from the front; a little under the face's 0.53 radius so the eyes keep their T158 places from the front)
export const BELLY_BOX = { cx: 0, cy: 0.39, r: 0.38 };
const PIV = { torso: [0, 0.2, 0], head: [0, 0.93, 0], armR: [0.27, 0.74, 0], armL: [-0.27, 0.74, 0], legR: [0.19, 0.2, 0], legL: [-0.19, 0.2, 0] };
const ARM = { down: 30, len: 0.455, rings: [[-0.04, 0.085], [0.1, 0.092], [0.22, 0.09], [0.32, 0.085], [0.4, 0.07]] };
export const HAND_T = 0.34; // the grip along the arm (sheet metres from the shoulder)

function buildBody(B, st, C) {
  const { part } = B;
  let headPt = null; // the head's surface (set with the head below; the hair shell keeps its gap from it)
  const bunC = (s) => [s * BUN.x, BUN.y, BUN.z];
  // ---- legs (lower_body_legs): 8-sided tapered pegs, flat feet on y 0 ----
  part("lower_body_legs");
  for (const s of [1, -1]) {
    st.bone = s > 0 ? BONE.leg_R_pivot : BONE.leg_L_pivot; st.uv = { m: "plain" };
    B.lathe([[0.0, 0.105, 0.11], [0.05, 0.122, 0.125], [0.13, 0.125, 0.125], [0.24, 0.112, 0.112]], 8, C.charcoal, { capA: C.charcoal, cx: s * 0.19 });
  }
  // ---- the charcoal pear (lower belly / hips, 14 sides) with the belly teardrops painted on its front ----
  st.bone = BONE.torso_pivot;
  st.uv = { m: "front", region: "belly", ...BELLY_BOX, min: 0.15, offCol: C.charcoal };
  B.lathe([[0.13, 0.2, 0.175], [0.2, 0.31, 0.275], [0.31, 0.35, 0.31], [0.47, 0.355, 0.315], [0.64, 0.29, 0.265]], 14, C.charcoal, { capA: C.charcoal });
  st.uv = { m: "plain" };
  // ---- crimson bodice: 24 sides, zigzag hem (12 points, one at the front), a lip folding in under the hem ----
  part("bodice");
  {
    const n = 24, zig = (i) => i % 2 === 0; // even vertices = the hem's points
    const R0 = B.ring([0, 0.88, 0], 0.19, 0.165, n, { ph: 0 }), R1 = B.ring([0, 0.7, 0], 0.315, 0.29, n, { ph: 0 });
    const hem = B.ring([0, 0, 0], 1, 1, n, { ph: 0 }).map((p, i) => zig(i) ? [p[0] * 0.375, 0.475, p[2] * 0.34] : [p[0] * 0.345, 0.565, p[2] * 0.315]);
    B.loft([R0, R1, hem], C.crimson, {});
    const lip = hem.map((p) => [p[0] * 0.86, p[1] + 0.006, p[2] * 0.86]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(hem[i], hem[j], lip[j], lip[i], C.crimson, [0, -1, 0]); }
  }
  // ---- jagged charcoal jester collar: 8 points (valleys at the front for the gem knot and at the back), top, underside and edge ----
  part("collar");
  {
    const n = 16, top = B.ring([0, 0.97, 0], 0.17, 0.15, n, { ph: 0 }), topIn = B.ring([0, 0.94, 0], 0.16, 0.14, n, { ph: 0 });
    // vertex i at angle i * 22.5 deg from +x: the front (+z, 90 deg) is i = 4: valleys at even i / 2 ... points where (i % 2 === 1)
    // points: short beside the gem (+-22.5 deg from the front), long over the shoulders, medium at the back; valleys tight round the neck
    const edge = B.ring([0, 0, 0], 1, 1, n, { ph: 0 }).map((p, i) => {
      if (!(i % 2)) return [p[0] * 0.3, 0.86, p[2] * 0.275];
      const front = Math.abs(p[2]) > 0.9 && p[2] > 0, back = p[2] < -0.9, [r, y] = front ? [0.335, 0.815] : back ? [0.4, 0.775] : [0.45, 0.75];
      return [p[0] * r, y, p[2] * r * 0.91];
    });
    const edgeLo = edge.map((p) => [p[0] * 0.97, p[1] - 0.028, p[2] * 0.97]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const out = [(edge[i][0] + edge[j][0]) / 2, 0.6, (edge[i][2] + edge[j][2]) / 2];
      B.quad(top[i], top[j], edge[j], edge[i], C.charcoal, out); // the top (outer) face
      B.quad(topIn[i], topIn[j], edgeLo[j], edgeLo[i], C.charcoal, [-out[0], -1, -out[2]]); // the underside
      B.quad(edge[i], edge[j], edgeLo[j], edgeLo[i], C.charcoal, [out[0], -0.2, out[2]]); // the jagged edge
    }
  }
  // ---- the violet chest gem: a knot under the collar's front valley, a little stem, the teardrop standing out from the bodice ----
  part("chest_gem");
  {
    const kc = [0, 0.825, 0.3], r = 0.05;
    const P6 = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r * 0.8], [0, 0, -r * 0.8]].map((p) => add(kc, p));
    for (const [a, b] of [[0, 2], [2, 1], [1, 3], [3, 0]]) for (const z of [4, 5]) B.tri(P6[a], P6[b], P6[z], mul(C.violet, 1.08), sub(avg([P6[a], P6[b], P6[z]]), kc));
    const zc = (y) => 0.285 + (0.745 - y) * 0.45; // the teardrop leans out at the bottom (it rests on the bodice's bulge)
    const sq = (y, rr) => [0, 1, 2, 3].map((i) => { const a = ((i + 0.5) * Math.PI) / 2; return [Math.cos(a) * rr, y, zc(y) + Math.sin(a) * rr]; });
    B.loft([sq(0.795, 0.017), sq(0.735, 0.014)], C.violet, {});
    const hex = (y, rr, rz) => [0, 1, 2, 3, 4, 5].map((i) => { const a = ((i + 0.5) * Math.PI) / 3; return [Math.cos(a) * rr, y, zc(y) + Math.sin(a) * rz]; });
    B.loft([hex(0.665, 0.048, 0.03), hex(0.605, 0.058, 0.034)], C.violet, { apexA: [[0, 0.752, zc(0.752)], C.violet], apexB: [[0, 0.552, zc(0.552)], C.violet] });
  }
  // ---- stubby arms: peach fading to charcoal paws (the gradient is painted: uv along the arm) ----
  part("arms");
  const hands = {};
  for (const s of [1, -1]) {
    st.bone = s > 0 ? BONE.arm_R_pivot : BONE.arm_L_pivot;
    const S = s > 0 ? PIV.armR : PIV.armL, a = ARM.down * D2R, d = [s * Math.cos(a), -Math.sin(a), 0];
    st.uv = { m: "grad", A: S, d, L: ARM.len };
    const L = B.limb(S, d, ARM.rings, 8, C.peach, ARM.len);
    hands[s] = L.at(HAND_T);
  }
  st.uv = { m: "plain" };
  // ---- crimson hair shell rim + the skin's radius (needed by the head: the skull hidden under the shell is skipped) ----
  const H = HAIR, rimY = (phi) => { const a = Math.abs(phi) / D2R; for (let i = 1; i < H.rim.length; i++) if (a <= H.rim[i][0]) { const [a0, y0] = H.rim[i - 1], [a1, y1] = H.rim[i]; return y0 + ((y1 - y0) * (a - a0)) / (a1 - a0); } return H.rim[H.rim.length - 1][1]; };
  // the shell's rim between its columns (its bottom edge is straight from column to column): linear in the angle between the column rims
  const shellRimAt = (phi) => {
    const step = (2 * Math.PI) / H.cols, u = (phi + Math.PI) / step - 0.5, i0 = Math.floor(u), f = u - i0;
    const colPhi = (i) => (((i % H.cols) + H.cols) % H.cols + 0.5) * step - Math.PI;
    return rimY(colPhi(i0)) * (1 - f) + rimY(colPhi(i0 + 1)) * f;
  };
  // ---- the head: 12 columns x 9 rings (HEAD), the painted face on its front, a little faceted button nose ----
  st.bone = BONE.head_pivot; part("head");
  {
    const Hd = HEAD, lerpTab = (tab, t, col, end) => { const P = [[-1, end], ...tab.map((r) => [r[0], r[col]]), [1, end]]; for (let i = 1; i < P.length; i++) if (t <= P[i][0]) return P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * (t - P[i - 1][0])) / (P[i][0] - P[i - 1][0]); return end; };
    const hump = (v, [v0, v1]) => (v <= v0 || v >= v1 ? 0 : Math.sin((Math.PI * (v - v0)) / (v1 - v0)) ** 2), bump = (t) => hump(t, Hd.cheek.t);
    const socket = (a, t) => 1 - Hd.eye.k * hump(Math.abs(a) / D2R, Hd.eye.a) * hump(t, Hd.eye.t); // the eyes sit a little recessed under the brow
    headPt = (a, t) => { // a = the angle from the front (+z) toward +x (her right), t = -1 (the bottom of the chin) .. 1 (the crown)
      const k = lerpTab(Hd.rings, t, 1, 0), F = lerpTab(Hd.rings, t, 2, 1), ca = Math.cos(a), sa = Math.sin(a);
      const fz = ca > 0 ? (1 + (F - 1) * ca * ca) * ca ** (Hd.plan - 1) : Hd.kzB, ch = (1 + Hd.cheek.k * Math.sin(2 * a) ** 2 * bump(t) * (ca > 0 ? 1 : 0)) * socket(a, t);
      return [Hd.c[0] + sa * Hd.rx * k * ch, Hd.c[1] + t * Hd.ry, Hd.c[2] + ca * Hd.rz * k * fz * ch];
    };
    const A = [...Hd.cols, ...Hd.cols.slice(1, -1).reverse().map((d) => -d)].map((d) => d * D2R); // round the head: 0, 24 .. 180, -140 .. -24
    const R = Hd.rings.map(([t]) => A.map((a) => headPt(a, t)));
    const bot = [Hd.c[0], Hd.c[1] - Hd.ry, Hd.c[2]], top = [Hd.c[0], Hd.c[1] + Hd.ry, Hd.c[2]];
    // skip the facets hidden under the hair (every corner above the shell's rim + a margin: the lip closes the gap below it)
    const hidden = (...P) => P.every((p) => p[1] > shellRimAt(Math.atan2(p[0] - Hd.c[0], p[2] - Hd.c[2])) + 0.06);
    const out = (a, b, c) => sub(avg([a, b, c]), Hd.c);
    const T = (a, b, c) => { if (!hidden(a, b, c)) B.tri(a, b, c, C.peach, out(a, b, c)); };
    st.uv = { m: "wrap", region: "face", ...FACE_BOX, c: Hd.c, min: 0.2, offCol: C.peach }; st.nb = [0, 0.4, 0.22];
    const n = A.length;
    for (let i = 0; i < n; i++) T(bot, R[0][i], R[0][(i + 1) % n]);
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; T(R[k][i], R[k][j], R[k + 1][j]); T(R[k][i], R[k + 1][j], R[k + 1][i]); }
    for (let i = 0; i < n; i++) T(top, R[R.length - 1][i], R[R.length - 1][(i + 1) % n]);
    // the button nose on the centre line between the eyes and the smile: a buried hexagon, a smaller front hexagon and a low faceted tip; its
    // front takes the painted face (skin), its underside / sides a slightly darker skin and the real light (no normal lean): a soft shadow
    const N = Hd.nose, tN = (N.y - Hd.c[1]) / Hd.ry, zs = headPt(0, tN)[2];
    const hex = (cy, z, rx, ry) => [0, 1, 2, 3, 4, 5].map((i) => { const an = (i * Math.PI) / 3; return [Math.cos(an) * rx, cy + Math.sin(an) * ry, z]; });
    const P0 = hex(N.y, zs - 0.025, N.base[0], N.base[1]), P1 = hex(N.y - N.drop * 0.5, zs + N.out, N.front[0], N.front[1]), tip = [0, N.y - N.drop, zs + N.tip];
    st.uv = { m: "wrap", region: "face", ...FACE_BOX, c: Hd.c, min: 0.6, offCol: mul(C.peach, 0.94) }; st.nb = null;
    const nc = [0, N.y, zs];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; B.quad(P0[i], P0[j], P1[j], P1[i], C.peach, sub(avg([P0[i], P0[j], P1[j], P1[i]]), nc)); B.tri(P1[i], P1[j], tip, C.peach, sub(avg([P1[i], P1[j], tip]), nc)); }
  }
  st.uv = { m: "plain" }; st.nb = null;
  // ---- crimson hair shell: 12 columns x 4 rows from a crown ring down to a rim that frames the face (high round the face, the hood edge
  // dropping behind the cheek, low at the nape), its rim folding in to the skin ----
  part("hair_shell");
  // the skin's horizontal radius toward phi at height y (the head above, between its rings); the shell keeps H.gap outside it,
  // so the round dome curves in to the nape without the face poking through
  const skinR = (y, phi) => { const p = headPt(phi, Math.max(-1, Math.min(1, (y - HEAD.c[1]) / HEAD.ry))); return Math.hypot(p[0] - HEAD.c[0], p[2] - HEAD.c[2]); };
  const shellPt = (theta, phi) => {
    const cz = Math.cos(phi), y = H.c[1] + H.ry * Math.cos(theta);
    let x = H.rx * Math.sin(theta) * Math.sin(phi), z = (cz >= 0 ? H.rzF : H.rzB) * Math.sin(theta) * cz;
    const r = Math.hypot(x, z), need = skinR(y, phi) / Math.cos(Math.PI / H.cols) + H.gap; // (a facet's middle is cos(pi / n) of its corners)
    if (r < need) { x *= need / r; z *= need / r; }
    return [H.c[0] + x, y, H.c[2] + z];
  };
  {
    const n = H.cols, th1 = H.crown * D2R, rows = H.rows, cols = [];
    for (let i = 0; i < n; i++) { // phi from the front (+z) toward +x, column i at (i + 0.5) / n of a turn
      const phi = ((i + 0.5) / n) * 2 * Math.PI - Math.PI, thr = Math.acos(Math.max(-1, Math.min(1, (rimY(phi) - H.c[1]) / H.ry)));
      const c = []; for (let k = 0; k <= rows; k++) c.push(shellPt(th1 + ((thr - th1) * k) / rows, phi)); cols.push(c);
    }
    const rings = []; for (let k = 0; k <= rows; k++) rings.push(cols.map((c) => c[k]));
    B.loft(rings, C.crimson, { apexA: [[H.c[0], H.c[1] + H.ry, H.c[2]], C.crimson], hint: (q) => sub(avg(q), [H.c[0], H.c[1] - 0.15, H.c[2]]) });
    // the lip: from each rim point in to just inside the skin a hair above it (the hood edge's thickness, seen from below / the 3/4 views)
    const rim = rings[rows], inner = rim.map((p, i) => { const phi = ((i + 0.5) / n) * 2 * Math.PI - Math.PI, y = p[1] + H.lip, r = skinR(y, phi) * 0.95; return [H.c[0] + Math.sin(phi) * r, y, H.c[2] + Math.cos(phi) * r]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = avg([rim[i], rim[j]]); B.quad(rim[i], rim[j], inner[j], inner[i], C.crimson, [m[0] * 0.3, -1, 0.35 + m[2] * 0.3]); }
  }
  // ---- giant twin buns: 12 x 8 faceted spheres high on the head, hearts / stars painted round them ----
  part("buns");
  for (const s of [1, -1]) {
    st.bone = s > 0 ? BONE.bun_R_pivot : BONE.bun_L_pivot;
    // the pattern's axis (crimson pole -> burgundy pole) as on the sheet: the zigzag runs diagonally across each bun's front, the
    // burgundy half up-outward on her right bun and down-inward on her left one (the sheet's buns are not mirror images)
    const c = bunC(s), A = s > 0 ? norm([-1, -1, 0.15]) : norm([-1, 1, 0.15]);
    st.uv = { m: "bun", C: c, A, e1: norm(cross(A, [0, 0, -1])) };
    B.spheroid(c, BUN.r, BUN.r, BUN.r, 12, 8, C.crimson);
  }
  st.uv = { m: "plain" };
  // ---- layered bangs: a thick magenta upper swoosh over an electric violet lower swoosh, sweeping from viewer-left (+x) to viewer-right ----
  part("bangs"); st.bone = BONE.head_pivot;
  {
    const shellZ = (x, y) => H.c[2] + H.rzF * Math.sqrt(Math.max(0.02, 1 - (x / H.rx) ** 2 - ((y - H.c[1]) / H.ry) ** 2));
    const skinZ = (x, y) => HEAD.c[2] + HEAD.rz * Math.sqrt(Math.max(0.02, 1 - (x / HEAD.rx) ** 2 - ((y - HEAD.c[1]) / HEAD.ry) ** 2));
    const baseZ = (x, y) => { const s = clamp01((1.56 - y) / 0.14); return shellZ(x, y) * (1 - s) + (skinZ(x, y) + 0.015) * s; };
    const nrm = (p) => norm([(p[0] - H.c[0]) / H.rx ** 2, (p[1] - H.c[1]) / H.ry ** 2, (p[2] - H.c[2]) / H.rzF ** 2]);
    const swoosh = (P0, P1, P2, W, TH, lift, col) => {
      const N = 10, bz = (t) => { const u = 1 - t; return [u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]]; };
      const pts = [], ups = [];
      for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = bz(t), p = [x, y, baseZ(x, y) + lift * (1 - t * 0.7) - 0.07 * clamp01(1 - t / 0.25)]; pts.push(p); ups.push(nrm(p)); } // (the root tucks under the hair shell)
      const rings = [];
      for (let i = 0; i < N; i++) {
        const t = i / N, T = norm(sub(pts[i + 1], pts[Math.max(0, i - 1)])), up = ups[i], sd = norm(cross(T, up));
        const w = W * (0.55 + 0.7 * Math.sin(Math.PI * t)) * (1 - t ** 3), th = TH * (0.7 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * (1 - 0.5 * t); // narrow, thin root under the hair
        rings.push([add(pts[i], mul(sd, w / 2)), add(pts[i], mul(up, th)), add(pts[i], mul(sd, -w / 2)), add(pts[i], mul(up, -0.025))]);
      }
      B.loft(rings, col, { capA: col, apexB: [add(pts[N], mul(ups[N], 0.01)), col] });
    };
    swoosh([0.41, 1.9], [0.33, 1.47], [-0.1, 1.38], 0.27, 0.075, 0.0, C.violet);
    swoosh([0.22, 2.02], [0.0, 1.88], [-0.45, 1.62], 0.3, 0.075, 0.03, C.magenta);
  }
  return { hands };
}

// ---------------------------------------------------------------- the Crescent Moon Wand (real metres, own frame) ----------------------------------------------------------------
// y up the wand from its dark bottom cap (y 0) to the crescent's top (1.30); the front of the crescent faces +z, its opening -x (the callout's
// viewer-right). Fractions measured off the sheet's PROP column: cap 0-0.04, shaft to 0.57, bow 0.54, beads 0.60 / 0.65 / 0.70, crescent 0.72-1.
export const WAND = { capTop: 0.06, shaftR: 0.026, shaftTop: 0.745, bowY: 0.7, starY: 0.742, beads: [[0.787, "violet"], [0.851, "magenta"], [0.915, "yellow"]], beadR: 0.033,
  moon: { o: [0, 1.12], R: 0.18, i: [-0.075, 1.15], r: 0.138, half: 0.03 }, orb: { c: [-0.055, 1.13, 0], r: 0.085 } };
function buildWand(B, st, C, orbInto) {
  const { part } = B;
  const W = WAND;
  // ---- shaft (8 sides) + dark bottom cap ----
  part("wand_shaft");
  B.lathe([[W.capTop - 0.008, W.shaftR], [W.shaftTop, W.shaftR]], 8, C.crimson, {});
  B.lathe([[0.0, 0.022], [0.012, 0.033], [0.048, 0.033], [W.capTop, W.shaftR * 1.05]], 8, C.charcoal, { capA: C.charcoal });
  // ---- spiral burgundy ribbon: a thin double-sided band, 3.5 turns, 40 steps ----
  part("wand_ribbon");
  {
    const N = 40, y0 = 0.1, y1 = 0.66, turns = 3.5, ro = W.shaftR + 0.0065, ri = W.shaftR + 0.0025, hw = 0.014;
    const at = (k, r, dy) => { const t = k / N, a = t * turns * 2 * Math.PI, y = y0 + (y1 - y0) * t; return [Math.cos(a) * r, y + dy, Math.sin(a) * r]; };
    for (let k = 0; k < N; k++) {
      const oa = at(k, ro, -hw), ob = at(k + 1, ro, -hw), oc = at(k + 1, ro, hw), od = at(k, ro, hw);
      const out = [(oa[0] + ob[0]) / 2, 0, (oa[2] + ob[2]) / 2];
      B.quad(oa, ob, oc, od, C.burgundy, out);
      B.quad(at(k, ri, -hw), at(k + 1, ri, -hw), at(k + 1, ri, hw), at(k, ri, hw), C.burgundy, mul(out, -1));
    }
  }
  // ---- 8-point charcoal star collar: a flat bipyramid star + a band round the shaft ----
  part("wand_star_collar");
  {
    const y = W.starY, P = []; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? 0.036 : 0.068; P.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    for (let i = 0; i < 16; i++) { const j = (i + 1) % 16; B.tri([0, y + 0.014, 0], P[i], P[j], C.charcoal, [0, 1, 0]); B.tri([0, y - 0.014, 0], P[i], P[j], C.charcoal, [0, -1, 0]); }
    B.lathe([[y - 0.022, 0.032], [y + 0.012, 0.032]], 8, C.charcoal, {});
  }
  // ---- charcoal ribbon bow: knot + 2 loops (rising out) + 2 tails (hanging), on the front of the shaft ----
  part("wand_bow");
  {
    const y = W.bowY, z = 0.03;
    B.obox([0, y, z], [0.022, 0, 0], [0, 0.024, 0], [0, 0, 0.02], C.charcoal);
    const sec = (x, yc, hh, hd, zc) => [[x, yc - hh, zc - hd], [x, yc + hh, zc - hd], [x, yc + hh, zc + hd], [x, yc - hh, zc + hd]];
    for (const s of [1, -1]) {
      const loopR = [sec(s * 0.016, y, 0.016, 0.011, z), sec(s * 0.045, y + 0.008, 0.03, 0.012, z - 0.004), sec(s * 0.075, y + 0.018, 0.045, 0.012, z - 0.01), sec(s * 0.1, y + 0.026, 0.05, 0.011, z - 0.016), sec(s * 0.113, y + 0.03, 0.036, 0.009, z - 0.02)];
      B.loft(loopR, C.charcoal, { capB: C.charcoal, hint: (q, mid) => sub(avg(q), mid) });
      const tail = [sec(s * 0.012, y - 0.016, 0.012, 0.006, z), sec(s * 0.042, y - 0.06, 0.018, 0.006, z - 0.004), sec(s * 0.066, y - 0.1, 0.024, 0.005, z - 0.008)].map((r) => r.map((p) => [p[0] + (p[1] - y) * -s * 0.0, p[1], p[2]]));
      B.loft(tail, C.charcoal, { capB: C.charcoal });
    }
  }
  // ---- 3 stacked candy beads (8 x 5 spheres): violet bottom, pink middle, yellow top ----
  part("wand_beads");
  for (const [y, c] of W.beads) B.spheroid([0, y, 0], W.beadR, W.beadR, W.beadR, 8, 5, C[c]);
  // ---- golden bevelled crescent moon: 12-segment arc between the outer and inner circles, a 7-sided bevelled section, pointed tips ----
  part("wand_crescent");
  {
    const m = W.moon, O = m.o, I = m.i;
    const innerR = (a) => { const u = [Math.cos(a), Math.sin(a)], oi = [O[0] - I[0], O[1] - I[1]], b = u[0] * oi[0] + u[1] * oi[1], cc = oi[0] ** 2 + oi[1] ** 2 - m.r ** 2, disc = b * b - cc; return disc < 0 ? 0 : -b + Math.sqrt(disc); };
    // the tips: where the inner circle meets the outer one (scan round from the thick side, +x)
    let a0 = 0, a1 = 0;
    for (let a = 0; a < Math.PI; a += 0.002) if (innerR(a) >= m.R) { a1 = a; break; }
    for (let a = 0; a > -Math.PI; a -= 0.002) if (innerR(a) >= m.R) { a0 = a; break; }
    const N = 12, secs = [];
    for (let k = 0; k <= N; k++) {
      const a = a0 + ((a1 - a0) * (k + 0.5)) / (N + 1), u = [Math.cos(a), Math.sin(a)], ri = Math.max(0, innerR(a)), w = m.R - ri, h = Math.min(m.half, w * 0.55);
      const P = (r, z) => [O[0] + u[0] * r, O[1] + u[1] * r, z];
      secs.push([P(m.R, 0), P(m.R - w * 0.22, h), P(m.R - w * 0.5, h * 1.3), P(ri + w * 0.22, h), P(ri, 0), P(ri + w * 0.25, -h), P(m.R - w * 0.25, -h)]);
    }
    const tip = (a) => [O[0] + Math.cos(a) * m.R, O[1] + Math.sin(a) * m.R, 0];
    B.loft(secs, C.gold, { apexA: [tip(a0), C.gold], apexB: [tip(a1), C.gold], hint: (q) => { const c = avg(q); return [c[0] - O[0] - (I[0] - O[0]) * 0.5, c[1] - O[1] - (I[1] - O[1]) * 0.5, c[2] * 4]; } });
  }
  // ---- the faceted lavender crystal orb (10 x 5): its own buffer (the glow material) ----
  part("wand_orb");
  const old = B.into(orbInto);
  B.spheroid(W.orb.c, W.orb.r, W.orb.r, W.orb.r, 10, 5, C.lavender);
  B.into(old);
}

// ---------------------------------------------------------------- assembly ----------------------------------------------------------------
export function puppuppingGeometry({ props = "hand", pass = 4 } = {}) {
  if (!["hand", "apart", "none"].includes(props)) throw new Error("props must be hand, apart or none");
  const C = COL;
  const parts = {}, order = [];
  const st = { bone: 0, part: "misc", uv: { m: "plain" }, grey: pass <= 2, nb: null, only: pass <= 1 ? new Set(MASS_PARTS) : null };
  for (const p of Object.keys(PART_BUDGET)) if (!st.only || st.only.has(p)) { parts[p] = 0; order.push(p); }
  const B = makeBuilder(rngOf(15800), parts, order, st);
  const { hands } = buildBody(B, st, C);
  const body = B.M;
  const bodyTris = body.indices.length / 3;
  // the wand in its own frame (real metres) on the prop bone
  const wandMesh = newMesh(), wandOrbMesh = newMesh();
  const old = B.into(wandMesh);
  st.bone = BONE.prop_crescent_wand_root;
  buildWand(B, st, C, wandOrbMesh);
  B.into(old);
  const wandTris = (wandMesh.indices.length + wandOrbMesh.indices.length) / 3;
  // normalise the body: feet on y = 0, the top of the buns at 2.15 m (uniform scale about the feet centre)
  const bb = boundsOf(body.positions), y0 = bb.min[1], s = PUPPUPPING_HEIGHT / (bb.max[1] - y0);
  const fix = (p) => [p[0] * s, (p[1] - y0) * s, p[2] * s];
  for (let i = 0; i < body.positions.length; i += 3) { body.positions[i] *= s; body.positions[i + 1] = (body.positions[i + 1] - y0) * s; body.positions[i + 2] *= s; }
  // where the wand goes: in the right hand (gripped 0.42 m up the wand, leaning 18 deg out so the crescent clears her hair), or standing beside her
  const grip = 0.42;
  const place = props === "hand" ? { R: rotZ(-18 * D2R), t: fix(hands[1]), g: grip } : { R: rotZ(0), t: [1.05, grip, 0.0], g: grip };
  const orbMesh = newMesh();
  const put = (src, dst) => {
    const k0 = dst.positions.length / 3;
    for (let i = 0; i < src.positions.length; i += 3) {
      const p = add(mv(place.R, [src.positions[i], src.positions[i + 1] - place.g, src.positions[i + 2]]), place.t), nn = mv(place.R, [src.normals[i], src.normals[i + 1], src.normals[i + 2]]);
      dst.positions.push(p[0], p[1], p[2]); dst.normals.push(nn[0], nn[1], nn[2]); dst.bones.push(BONE.prop_crescent_wand_root);
    }
    dst.colors.push(...src.colors); dst.uvs.push(...src.uvs); dst.tp.push(...src.tp);
    for (const i of src.indices) dst.indices.push(i + k0);
  };
  if (props !== "none") { put(wandMesh, body); put(wandOrbMesh, orbMesh); }
  const pivots = [[0, 0, 0], fix(PIV.torso), fix(PIV.head), fix(bunPivot(1)), fix(bunPivot(-1)), fix(PIV.armR), fix(PIV.armL), fix(PIV.legR), fix(PIV.legL), place.t];
  const all = body.positions.concat(orbMesh.positions);
  const bounds = boundsOf(all.length ? all : [0, 0, 0]);
  const bodyBounds = { min: [bb.min[0] * s, 0, bb.min[2] * s], max: [bb.max[0] * s, (bb.max[1] - y0) * s, bb.max[2] * s] };
  return { name: PUPPUPPING_NAME, target: PUPPUPPING_HEIGHT, height: bodyBounds.max[1] - bodyBounds.min[1], mesh: body, orbMesh, wandMesh, wandOrbMesh,
    tris: bodyTris + wandTris, bodyTris, wandTris, parts: { ...parts }, partOrder: order.slice(), bones: PUPPUPPING_BONES.slice(), parents: puppuppingParents(props),
    pivots, bounds, bodyBounds, scale: s, props, pass, handSocket: fix(hands[1]) };
}
function bunPivot(s) { // where the bun meets the head: 70 % of the way from the hair shell's centre to the bun's centre
  return lerp(HAIR.c, [s * BUN.x, BUN.y, BUN.z], 0.7);
}
function boundsOf(p) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  return { min, max };
}

// The prompt's validator, on the pure buffers: the triangle budget (body + wand + orb <= 2,500), the height without the QA prop
// (2.15 +- 0.02 m), grounding (|minY| <= 0.005, nothing under the floor), outward winding (every triangle's index order a, b, c has
// cross(b - a, c - a) opposite its flat normal: Babylon's left-handed front faces, as in the residents), finite numbers.
// Returns { ok, tris, maxTris, minY, height, target, grounded, heightOk, badWinding, issues[] }.
export function auditCharacter(g, target = PUPPUPPING_HEIGHT, maxTris = PUPPUPPING_LIMIT) {
  const issues = [];
  const minY = g.bodyBounds.min[1], height = g.bodyBounds.max[1] - g.bodyBounds.min[1];
  let badWinding = 0, nonFinite = 0, under = 0;
  for (const m of [g.mesh, g.orbMesh]) {
    for (let t = 0; t < m.indices.length; t += 3) {
      const [i0, i1, i2] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
      const p = (i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
      const n = [m.normals[i0 * 3], m.normals[i0 * 3 + 1], m.normals[i0 * 3 + 2]];
      if (dot(cross(sub(p(i1), p(i0)), sub(p(i2), p(i0))), n) >= 0) badWinding++;
    }
    for (const v of m.positions) if (!Number.isFinite(v)) nonFinite++;
    for (let i = 1; i < m.positions.length; i += 3) if (m.positions[i] < -0.005) under++;
  }
  const grounded = Math.abs(minY) <= 0.005 && under === 0, heightOk = Math.abs(height - target) <= PUPPUPPING_HEIGHT_TOL && height >= 2.0 && height <= 2.3;
  if (g.tris > maxTris) issues.push(`tris ${g.tris} > ${maxTris}`);
  if (!grounded) issues.push(`minY ${minY.toFixed(4)} (${under} vertices under the floor)`);
  if (!heightOk) issues.push(`height ${height.toFixed(3)} vs ${target}`);
  if (badWinding) issues.push(`${badWinding} triangles wound inward`);
  if (nonFinite) issues.push(`${nonFinite} non-finite numbers`);
  return { ok: !issues.length, tris: g.tris, maxTris, minY, height, target, grounded, heightOk, badWinding, issues };
}

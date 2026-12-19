// T133: greybox meshes of the Dessert Town hub (world/dessert/hubPlan.js assembleHub output). Flat vertex colours in the biome-sheet row-1
// palette (wafer cream, toasted tan, strawberry, mint, cherry) plus frosting white and chocolate for Tier 2 and the drum.
// The top half is pure geometry (hubGeometry, no Babylon calls; tested in Node for the triangle budget). buildHubLook makes the meshes:
// matDessertOpaque (white diffuse, emissive 0.4, vertex colours, like matVillageOpaque) and, T134, matDessertGlaze (the syrup / stream /
// fountain / lamp / cherry surfaces with a flow texture), each with the light plugin (seeThrough) at creation and a warm sample; never cloned.
// T134: the builder is kit.js; the dressing (floor bits, plaza props, rim lamps) is hubDecor.js.
// Meshes: the static hub (one merged mesh), the drum's jelly top (breathes, squashes at a launch), the lift's sundae cup (rides the shaft)
// and its two cookie cogs (turn). The rides already have their final silhouettes (simple prisms and frusta).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { seeThrough, warmSample, gateGeometry } from "../pieces.js";
import { regularPoly, polar, bearingOf } from "./hubPlan.js";
import { PALETTE, shade, newGeo, tri, quad, UP, DOWN, prism, frustum, box, stick, caneStick, ball, slab, drips, clipPoly, fanTop, appendGeo, frustumOval, KIT } from "./kit.js";
import { hubDecor, glazeImage, GLAZE } from "./hubDecor.js";
export { newGeo };

// The palette and the flat-shaded builder live in kit.js (T134); DESSERT is the palette (names -> [r, g, b]).
export const DESSERT = PALETTE;
const C = DESSERT;

// ---- the stone gate in dessert colours (pieces.js gateGeometry, recoloured; its buried slabs and loose tiles dropped) ----
let gateCache = null;
function dessertGate() {
  if (gateCache) return gateCache;
  const src = gateGeometry(), out = { positions: [], normals: [], colors: [] };
  const recol = (r, gg, b) => {
    if (gg > r) return shade(C.mint, Math.min(1.25, gg / 0.64)); // the leaf fans -> mint
    const k = r / b, lum = r / 0.8;
    const base = k < 1.3 ? C.frost : k < 1.63 ? C.straw : C.wafer; // pale tiles -> frosting, sand stone -> strawberry, tan -> wafer cream
    return shade(base, Math.min(1.15, Math.max(0.8, lum)));
  };
  for (let t = 0; t < src.indices.length; t += 3) {
    const ids = [src.indices[t], src.indices[t + 1], src.indices[t + 2]];
    if (Math.max(...ids.map((i) => src.positions[i * 3 + 1])) < 0.8) continue; // sunk 0.72 m: everything lower is under the floor
    for (const i of ids) {
      out.positions.push(src.positions[i * 3], src.positions[i * 3 + 1], src.positions[i * 3 + 2]);
      out.normals.push(src.normals[i * 3], src.normals[i * 3 + 1], src.normals[i * 3 + 2]);
      const c = recol(src.colors[i * 4], src.colors[i * 4 + 1], src.colors[i * 4 + 2]);
      out.colors.push(c[0], c[1], c[2]);
    }
  }
  return (gateCache = out);
}
function addGate(g, goal) {
  const src = dessertGate(), c = Math.cos(goal.yaw), s = Math.sin(goal.yaw);
  const k0 = g.positions.length / 3, n = src.positions.length / 3;
  for (let i = 0; i < n; i++) {
    const lx = src.positions[i * 3], ly = src.positions[i * 3 + 1], lz = src.positions[i * 3 + 2];
    g.positions.push(goal.x + lx * c + lz * s, goal.y + ly, goal.z - lx * s + lz * c);
    const nx = src.normals[i * 3], ny = src.normals[i * 3 + 1], nz = src.normals[i * 3 + 2];
    g.normals.push(nx * c + nz * s, ny, -nx * s + nz * c);
    g.colors.push(src.colors[i * 3], src.colors[i * 3 + 1], src.colors[i * 3 + 2], 1);
    if (i % 3 === 2) g.indices.push(k0 + i - 2, k0 + i, k0 + i - 1); // gateGeometry winds its triangles outward-CCW; Babylon (left-handed) wants a, c, b
  }
  g.counts[g.part] = (g.counts[g.part] || 0) + n / 3;
}

// T134: the Sundae Lift's candy-cane spiral rail: radius round the shaft axis (outside its corners), rise per turn, segments per turn
export const HELIX = { r: 1.95, pitch: 5, seg: 14 };

// ---- the whole hub ----
// hub = assembleHub(json).hub. Returns { static, glaze, jelly, cabin, cogA, cogB, helix, lollies, bits, lamps, pivots, counts, tris }. jelly is
// local to the drum's top centre (x, z = 0, y = 0 at the jelly's foot), cabin local to the cabin floor's top centre, the cogs local to their
// axles (axis = z), helix local to the shaft axis (y = world y). T134: glaze (with uvs) = the glaze material's surfaces; lollies = the
// spinning lollipop discs ({ geo, pivot, yaw, phase, spin }); bits = the floor bits; lamps = the Tier 3 rim lamps (hubDecor.js).
export function hubGeometry(hub) {
  const counts = {};
  const g = newGeo(counts);
  const glaze = newGeo(counts, { uv: true }); // T134: the glaze surfaces (syrup, the stream, the pool and jets, the lamps, the cherry)
  const T1 = hub.tiers[1], T2 = hub.tiers[2], T3 = hub.tiers[3];

  // Tier 1: the Wafer Courtyard (checker wafer tiles, toasted sides, a strawberry trim band)
  g.part = "tier1";
  const oct = regularPoly(T1.r, T1.n, T1.rot), dodeca = regularPoly(T2.r, T2.n, T2.rot);
  const insideT2 = (x, z) => clipPoly([[x, z]], dodeca).length === 1;
  for (let x = -T1.r; x < T1.r; x += 2) for (let z = -T1.r; z < T1.r; z += 2) {
    if ([[x, z], [x + 2, z], [x + 2, z + 2], [x, z + 2]].every(([a, b]) => insideT2(a, b))) continue; // under the cake drum
    const p = clipPoly([[x, z], [x + 2, z], [x + 2, z + 2], [x, z + 2]], oct);
    if (p.length >= 3) fanTop(g, p, T1.top, Math.abs((x + z) / 2) % 2 === 0 ? C.wafer : C.waferL);
  }
  prism(g, oct, T1.bottom, T1.top - 0.35, null, C.waferTan);
  prism(g, oct, T1.top - 0.35, T1.top, null, C.straw);

  // Tier 2: the cake drum (chocolate-cake layers with vanilla cream stripes, a pink frosting band with drips over the edge, the frosting
  // terrace top and a strawberry ring path)
  g.part = "tier2";
  const bands = [[T2.bottom, 3.8, C.cocoa], [3.8, 4.4, C.van], [4.4, 8, C.cocoa], [8, 8.6, C.van], [8.6, T2.top - 0.7, C.cocoa], [T2.top - 0.7, T2.top, C.straw]];
  for (const [y0, y1, col] of bands) prism(g, dodeca, y0, y1, null, col);
  prism(g, dodeca, T2.top, T2.top, C.frost, null);
  dodeca.forEach((a, i) => { const b = dodeca[(i + 1) % dodeca.length], m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; drips(g, a, b, T2.top - 0.7, Math.round(1.5 * T2.r / 5), 1.1, C.straw, m); });
  { const n = 32, r0 = regularPoly(T2.r * 0.8, n, 0), r1 = regularPoly(T2.r * 0.83, n, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, [r0[i][0], T2.top + 0.01, r0[i][1]], [r0[j][0], T2.top + 0.01, r0[j][1]], [r1[j][0], T2.top + 0.01, r1[j][1]], [r1[i][0], T2.top + 0.01, r1[i][1]], C.straw, UP); } }

  // Tier 3: the summit column (dark chocolate, a frosting cap with drips) and the cherry
  g.part = "tier3";
  const twelve = regularPoly(T3.r, T3.n, T3.rot);
  prism(g, twelve, T3.bottom, T3.top - 1.5, null, C.cocoaD);
  prism(g, twelve, T3.top - 1.5, T3.top, C.frost, C.frost);
  twelve.forEach((a, i) => { const b = twelve[(i + 1) % twelve.length], m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; drips(g, a, b, T3.top - 1.5, Math.round(T3.r / 3), 0.8, C.frost, m); });
  const ch = hub.cherry;
  const cs = ch.r / 1.4; // the cherry landmark scales with its radius (1.4 m = the original size)
  // T134: the cherry is glaze (a soft shine) with a little white glint facing the portal side; the stem and leaf stay matte
  glaze.part = "tier3"; glaze.uvAt = null;
  ball(glaze, ch.x, ch.y + 0.9 * ch.r, ch.z, ch.r, 12, C.cherry, { sy: 0.9 });
  { const d = [-0.38, 0.62, -0.69], l = Math.hypot(...d), k = (ch.r * 0.97) / l;
    ball(glaze, ch.x + d[0] * k, ch.y + 0.9 * ch.r + d[1] * k * 0.9, ch.z + d[2] * k, ch.r * 0.2, 6, C.pepW, { sy: 0.55 }); }
  stick(g, [ch.x, ch.y + 1.72 * ch.r, ch.z], [ch.x + 0.5 * cs, ch.y + 2.57 * ch.r, ch.z + 0.3 * cs], 0.14 * cs, C.cocoaD);
  ball(g, ch.x + 0.75 * cs, ch.y + 2.46 * ch.r, ch.z + 0.3 * cs, 0.3 * cs, 6, C.mint, { sy: 0.4 });

  // the ground round the hub (biscuit), the chocolate stream under the bridge
  g.part = "ground";
  { const disc = regularPoly(130, 24, 0); fanTop(g, disc, hub.stream.y - 0.06, C.biscuit); }
  { // T134: the chocolate stream is glaze and flows east (a looping UV scroll): u = -x * k, v across the stream
    const S = hub.stream, x = S.w / 2, kS = GLAZE.k.stream, V = GLAZE.v;
    glaze.part = "ground";
    glaze.uvAt = (p) => [-p[0] * kS, V.streamA + ((p[2] - S.z0) / (S.z1 - S.z0)) * (V.streamB - V.streamA)];
    quad(glaze, [-x, S.y, S.z0], [x, S.y, S.z0], [x, S.y, S.z1], [-x, S.y, S.z1], C.choc, UP);
    glaze.uvAt = null; }

  // the south portal: a stone pad and an ancient stone arch with pink icing
  g.part = "portal";
  const P = hub.portal;
  frustum(g, P.x, P.z, P.r, P.r, P.bottom, P.top, 12, C.stoneD, { top: C.stone, rot: 15 });
  [-1, 1].forEach((sd) => box(g, sd * 3, P.top + 1.8, P.archZ, 1.2, 3.6, 1.2, 0, C.stone));
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI - (i * Math.PI) / 6, a1 = Math.PI - ((i + 1) * Math.PI) / 6;
    const p0 = [3 * Math.cos(a0), 3.6 + 3 * Math.sin(a0) * 0.75, P.archZ], p1 = [3 * Math.cos(a1), 3.6 + 3 * Math.sin(a1) * 0.75, P.archZ];
    stick(g, p0, p1, 1.0, i % 2 ? C.stoneD : C.stone);
    tri(g, [p0[0], p0[1] + 0.5, P.archZ - 0.52], [p1[0], p1[1] + 0.5, P.archZ - 0.52], [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 0.1, P.archZ - 0.52], C.straw, [0, 0, -1]);
    tri(g, [p0[0], p0[1] + 0.5, P.archZ + 0.52], [p1[0], p1[1] + 0.5, P.archZ + 0.52], [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 0.1, P.archZ + 0.52], C.straw, [0, 0, 1]);
  }
  // T134: pink icing caps with drips on both arch posts (kit 09 drip cap)
  for (const sd of [-1, 1]) {
    const x0 = sd * 3 - 0.62, x1 = sd * 3 + 0.62, z0 = P.archZ - 0.62, z1 = P.archZ + 0.62, y = P.top + 3.6;
    box(g, sd * 3, y + 0.08, P.archZ, 1.32, 0.16, 1.32, 0, C.straw);
    KIT.dripCap(g, { a: [x0, z0], b: [x1, z0], y, n: 3, len: 0.6, colour: "straw", out: [0, 0, -1] });
    KIT.dripCap(g, { a: [x0, z1], b: [x1, z1], y, n: 3, len: 0.5, colour: "straw", out: [0, 0, 1] });
    KIT.dripCap(g, { a: [sd > 0 ? x1 : x0, z0], b: [sd > 0 ? x1 : x0, z1], y, n: 3, len: 0.55, colour: "straw", out: [sd, 0, 0] });
  }
  for (const sd of [-1, 1]) stick(g, [sd * 2.35, P.top, P.archZ + 0.62], [sd * 2.35, 3.6, P.archZ + 0.62], 0.14, C.lav); // a lavender glow trim inside the arch (the camera looks through it at the spawn)

  // the humped waffle + chocolate bridge with chocolate rails, and the welcome arch
  g.part = "bridge";
  const BR = hub.bridge, hw = BR.w / 2, X = { x: 1, z: 0 };
  BR.segs.forEach((s, i) => slab(g, { x: 0, y: s.ya, z: s.za }, { x: 0, y: s.yb, z: s.zb }, X, BR.w, 0.5, i % 2 ? C.waffle : C.waffle2, C.choc));
  // T134: the waffle grid: two toasted grooves along the deck and one across each plank (1 cm proud of the top)
  BR.segs.forEach((s) => {
    const yz = (z) => s.ya + ((s.yb - s.ya) * (z - s.za)) / (s.zb - s.za) + 0.01;
    for (const gx of [-0.75, 0.75]) quad(g, [gx - 0.07, yz(s.za), s.za], [gx + 0.07, yz(s.za), s.za], [gx + 0.07, yz(s.zb), s.zb], [gx - 0.07, yz(s.zb), s.zb], C.waferTan, UP);
    const zm = (s.za + s.zb) / 2;
    quad(g, [-hw + 0.25, yz(zm - 0.07), zm - 0.07], [hw - 0.25, yz(zm - 0.07), zm - 0.07], [hw - 0.25, yz(zm + 0.07), zm + 0.07], [-hw + 0.25, yz(zm + 0.07), zm + 0.07], C.waferTan, UP);
  });
  for (const sd of [-1, 1]) {
    const x = sd * (hw - 0.1);
    const pts = [BR.segs[0].za, ...BR.segs.map((s) => s.zb)].map((z) => [x, BR.y(z), z]);
    pts.forEach((p) => stick(g, p, [p[0], p[1] + 1.0, p[2]], 0.18, C.cocoaD));
    for (let i = 0; i < pts.length - 1; i++) stick(g, [pts[i][0], pts[i][1] + 1.0, pts[i][2]], [pts[i + 1][0], pts[i + 1][1] + 1.0, pts[i + 1][2]], 0.16, C.choc);
  }
  { const A = hub.arch;
    [-1, 1].forEach((sd) => box(g, sd * A.postX, (hub.stream.y + 4.4) / 2, A.z, 1, 4.4 - hub.stream.y, 1, 0, C.choc));
    const arc = []; for (let i = 0; i <= 8; i++) { const t = i / 8; arc.push([A.postX * (2 * t - 1), 4.4 + 3.0 * Math.sin(Math.PI * t), A.z]); }
    for (let i = 0; i < 8; i++) { stick(g, arc[i], arc[i + 1], 0.85, C.cocoa); stick(g, [arc[i][0], arc[i][1], A.z - 0.45], [arc[i + 1][0], arc[i + 1][1], A.z - 0.45], 0.4, i % 2 ? C.waffle : C.waffle2); }
    ball(g, 0, 7.75, A.z, 0.42, 8, C.cherry); }

  // the Jelly Bounce Drum (static part: the lime gumdrop base, marshmallow bumpers, two up-chevrons) and its macaron step
  g.part = "drum";
  const D = hub.drum;
  frustum(g, D.x, D.z, D.r, D.r - 0.05, 0, 0.2, 10, C.lime);
  for (let i = 0; i < 8; i++) { const p = polar(D.r + 0.14, i * 45 + 22.5); frustum(g, D.x + p.x, D.z + p.z, 0.16, 0.14, 0.02, 0.3, 6, i % 2 ? C.straw : C.stick, { top: i % 2 ? C.straw : C.stick }); }
  for (const [y, col] of [[2.6, C.lime], [3.3, C.stick]]) for (const yaw of [0, Math.PI / 2]) {
    const c = Math.cos(yaw), s = Math.sin(yaw), A = (lx, ly) => [D.x + lx * c, y + ly, D.z - lx * s];
    stick(g, A(-0.55, -0.45), A(0, 0), 0.16, col); stick(g, A(0, 0), A(0.55, -0.45), 0.16, col);
  }
  g.part = "macaron";
  { const sA = D.stepA, sB = D.stepB, cx = (sA.x + sB.x) / 2, cz = (sA.z + sB.z) / 2, rot = Math.atan2(D.stepDir.z, D.stepDir.x) * 180 / Math.PI;
    const sx = D.step.depth / 2, sz = D.step.w / 2; // an oval macaron: a little wider than deep
    const ov = (r0, r1, y0, y1, col, top) => frustumOval(g, cx, cz, r0, r1, y0, y1, 12, col, rot, sx, sz, top);
    ov(0.95, 1.0, 0, 0.07, C.straw); ov(0.9, 0.9, 0.07, 0.11, C.frost); ov(1.0, 0.85, 0.11, 0.175, C.straw, C.straw); }

  // the Chocolate-Bar Drawbridge: a segmented chocolate bar deck, gumdrop towers with cherry finials, licorice chains, wafer-stick rails
  g.part = "drawbridge";
  const DK = hub.deck, F = DK.frame;
  const dp = (s, t = 0, dy = 0) => { const p = F.at(s, t); return { x: p.x, y: F.yAt(s) + dy, z: p.z }; };
  slab(g, dp(DK.lowS), dp(F.sKnee), F.lat, DK.w, 0.3, C.choc, C.cocoaD);
  slab(g, dp(F.sKnee), dp(F.sTop), F.lat, DK.w, 0.3, C.choc, C.cocoaD);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const s0 = DK.lowS + (F.run * (i + 0.08)) / 5, s1 = DK.lowS + (F.run * (i + 0.92)) / 5, t = (j - 1) * (DK.w / 3);
    slab(g, dp(s0, t, 0.05), dp(s1, t, 0.05), F.lat, DK.w / 3 - 0.12, 0.05, C.cocoa, C.cocoa);
  }
  DK.towers.forEach((tw, i) => {
    const col = i ? C.mint : C.straw;
    frustum(g, tw.x, tw.z, tw.r, tw.r * 0.8, tw.y, tw.y + 1.6, 8, col);
    frustum(g, tw.x, tw.z, tw.r * 0.8, 0.12, tw.y + 1.6, tw.y + 2.3, 8, col, { top: col });
    ball(g, tw.x, tw.y + 2.55, tw.z, 0.25, 6, C.cherry);
  });
  DK.towers.forEach((tw, i) => { // licorice chains from the tower tops to the deck's lower corners (visual only; T134: thicker links)
    const end = dp(DK.lowS + 0.1, (i ? 1 : -1) * (DK.w / 2 - 0.05), 0.05), top = [tw.x, tw.y + 2.0, tw.z], n = 8;
    for (let k = 0; k < n; k++) {
      const f0 = k / n, f1 = (k + 1) / n, sag = (f) => -0.6 * Math.sin(Math.PI * f);
      const P0 = [top[0] + (end.x - top[0]) * f0, top[1] + (end.y - top[1]) * f0 + sag(f0), top[2] + (end.z - top[2]) * f0];
      const P1 = [top[0] + (end.x - top[0]) * f1, top[1] + (end.y - top[1]) * f1 + sag(f1), top[2] + (end.z - top[2]) * f1];
      stick(g, P0, P1, 0.22, k % 2 ? C.licRed : C.licorice);
    }
    ball(g, end.x, end.y + 0.05, end.z, 0.2, 6, C.licorice); // the chain's anchor on the deck
  });
  for (const sd of [-1, 1]) {
    const t = sd * (DK.w / 2 + 0.08), posts = [0, 1, 2, 3].map((k) => dp(DK.lowS + 0.1 + ((F.run - 0.2) * k) / 3, t));
    posts.forEach((p) => stick(g, [p.x, p.y, p.z], [p.x, p.y + 0.75, p.z], 0.09, C.waferB));
    stick(g, [posts[0].x, posts[0].y + 0.75, posts[0].z], [posts[3].x, posts[3].y + 0.75, posts[3].z], 0.1, C.waferTan);
  }
  { const a = dp(DK.lowS - 0.05, -DK.w / 2 - 0.1, 0.3), b = dp(DK.lowS - 0.05, DK.w / 2 + 0.1, 0.3); stick(g, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.12, C.waferTan); }

  // the Sundae Lift: candy-cane corner posts, crossed wafer-stick lattice, the gangplank, the opening's pink frame
  g.part = "lift";
  const L = hub.lift, sh = L.shaft;
  const corners = [[sh.x0, sh.z0], [sh.x1, sh.z0], [sh.x1, sh.z1], [sh.x0, sh.z1]];
  corners.forEach(([x, z]) => caneStick(g, [x, L.y0, z], [x, L.wallTop, z], 0.16, [C.stick, C.cherry], 1.5));
  const faces = [ // [corner a, corner b, y from, y to]
    [corners[2], corners[3], L.y0, L.wallTop], [corners[1], corners[2], L.y0, L.wallTop], [corners[3], corners[0], L.y0, L.topTop], [corners[0], corners[1], L.y0 + L.openH, L.wallTop],
  ];
  for (const [a, b, y0, y1] of faces) {
    const n = Math.max(1, Math.round((y1 - y0) / 2.9));
    for (let k = 0; k < n; k++) {
      const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n;
      stick(g, [a[0], ya, a[1]], [b[0], yb, b[1]], 0.09, C.waferB);
      stick(g, [b[0], ya, b[1]], [a[0], yb, a[1]], 0.09, C.waferB);
    }
  }
  for (const y of [L.y0 + L.openH, (L.y0 + L.wallTop) / 2 + 1, L.wallTop]) for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4]; stick(g, [a[0], y, a[1]], [b[0], y, b[1]], 0.12, C.waferTan); }
  { const pl = L.gangplank; box(g, (pl.x0 + pl.x1) / 2, pl.y - 0.1, pl.z, pl.x1 - pl.x0, 0.2, pl.w, 0, C.waferB, { top: C.wafer });
    for (const sd of [-1, 1]) stick(g, [pl.x0, pl.y, pl.z + sd * pl.w / 2], [pl.x1, pl.y, pl.z + sd * pl.w / 2], 0.08, C.straw); }
  { const y = L.y0 + L.openH, z = sh.z0 - 0.06; stick(g, [sh.x0 + 0.1, L.y0, z], [sh.x0 + 0.1, y, z], 0.14, C.straw); stick(g, [sh.x1 - 0.1, L.y0, z], [sh.x1 - 0.1, y, z], 0.14, C.straw); stick(g, [sh.x0 + 0.1, y, z], [sh.x1 - 0.1, y, z], 0.18, C.straw); }
  // T134: the candy-cane spiral rail round the shaft (its own mesh, local to the shaft axis: it turns with the cogs, so its stripes scroll)
  const helix = newGeo(counts); helix.part = "lift";
  { const y0 = L.y0 + L.openH + 0.6, y1 = L.topTop - 0.8, turns = (y1 - y0) / HELIX.pitch, n = Math.round(turns * HELIX.seg);
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns * 2 * Math.PI, p = [HELIX.r * Math.cos(a), y0 + ((y1 - y0) * i) / n, HELIX.r * Math.sin(a)];
      if (prev) stick(helix, prev, p, 0.16, i % 2 ? C.cherry : C.stick, 3);
      prev = p;
    } }

  // the Syrup Spiral Slide: a strawberry-syrup chute with scalloped frosting lips, candy-cane posts, the sugar-cone canopy at the top
  g.part = "slide";
  const SL = hub.slide, sw = SL.w / 2;
  glaze.part = "slide";
  { const kL = GLAZE.k.slide, V = GLAZE.v, DEGR = Math.PI / 180; // u = -(arc length) * k (it flows toward the larger bearing), v across
    glaze.uvAt = (p) => [-bearingOf(p[0], p[2]) * DEGR * SL.r * kL, V.slideA + ((Math.hypot(p[0], p[2]) - (SL.r - sw)) / (2 * sw)) * (V.slideB - V.slideA)]; }
  const chute = [];
  for (let b = SL.b0; b <= SL.b1 + SL.runout + 1e-9; b += 3) chute.push(b);
  if (chute[chute.length - 1] < SL.b1 + SL.runout) chute.push(SL.b1 + SL.runout);
  for (let i = 0; i < chute.length - 1; i++) {
    const b0 = chute[i], b1 = chute[i + 1], y0 = SL.yAt(b0), y1 = SL.yAt(b1);
    const pin = (b, y, r) => { const p = polar(r, b); return [p.x, y, p.z]; };
    const i0 = pin(b0, y0, SL.r - sw), o0 = pin(b0, y0, SL.r + sw), i1 = pin(b1, y1, SL.r - sw), o1 = pin(b1, y1, SL.r + sw);
    quad(glaze, i0, o0, o1, i1, C.syrup, UP); // T134: the syrup is glaze and flows down the chute
    const lift = (p, dy) => [p[0], p[1] + dy, p[2]];
    quad(g, lift(i0, -0.15), lift(o0, -0.15), lift(o1, -0.15), lift(i1, -0.15), C.straw, DOWN);
    const mo = polar(1, (b0 + b1) / 2), outN = [mo.x, 0, mo.z], inN = [-mo.x, 0, -mo.z];
    quad(g, lift(o0, -0.15), lift(o1, -0.15), lift(o1, 0.3), lift(o0, 0.3), C.straw, outN);
    quad(g, lift(o0, 0), lift(o1, 0), lift(o1, 0.3), lift(o0, 0.3), C.straw, inN);
    quad(g, lift(i0, -0.15), lift(i1, -0.15), lift(i1, 0.25), lift(i0, 0.25), C.straw, inN);
    const om = pin((b0 + b1) / 2, (y0 + y1) / 2, SL.r + sw);
    tri(g, lift(o0, 0.3), lift(o1, 0.3), lift(om, 0.48), C.frost, outN); // a frosting scallop on the outer lip
  }
  glaze.uvAt = null;
  for (let b = SL.b0 + 15; b <= SL.b1 - 5; b += 15) { const p = polar(SL.r, b), y = SL.yAt(b) - 0.15; caneStick(g, [p.x, 0, p.z], [p.x, y, p.z], 0.18, [C.stick, C.cherry], Math.max(0.8, y / 4)); }
  { const cp = SL.canopy, side = polar(1, SL.b0 + 90);
    const posts = [-1, 1].map((sd) => [cp.x + side.x * sd * 0.95, cp.z + side.z * sd * 0.95]);
    posts.forEach(([x, z]) => caneStick(g, [x, cp.y, z], [x, cp.y + 2.4, z], 0.14, [C.stick, C.cherry], 0.6));
    frustum(g, cp.x, cp.z, 1.25, 0.05, cp.y + 2.35, cp.y + 3.4, 8, C.waferB, { bottom: C.waferTan, alt: [C.waferB, C.waferTan] });
    ball(g, cp.x, cp.y + 3.6, cp.z, 0.45, 8, C.straw);
    ball(g, cp.x, cp.y + 4.1, cp.z, 0.16, 6, C.cherry); }

  // the 5 spoke gates (dessert colours) and the key pedestals (cherries on top show the key count)
  g.part = "gates";
  hub.gates.forEach((gt) => addGate(g, gt.goal));
  g.part = "pedestals";
  hub.pedestals.forEach((q) => {
    frustum(g, q.x, q.z, q.r, q.r * 0.88, q.y, q.y + q.h, 10, C.cyanD, { top: C.cyan });
    const n = Number(q.label) || 0;
    for (let i = 0; i < n; i++) { const p = polar(n > 1 ? q.r * 0.45 : 0, (i * 360) / n); ball(g, q.x + p.x, q.y + q.h + 0.2, q.z + p.z, 0.2, 6, C.cherry); }
    if (!n) frustum(g, q.x, q.z, q.r * 0.5, q.r * 0.3, q.y + q.h, q.y + q.h + 0.25, 8, C.lav, { top: C.mint }); // the summit key gate's socket
  });

  // -- moving parts (own meshes) --
  const jelly = newGeo(counts); jelly.part = "drum"; // local: the jelly's foot at y 0 (world y 0.2), the drum centre at x = z = 0
  frustum(jelly, 0, 0, D.r - 0.05, D.r - 0.2, 0, D.top - 0.2, 10, C.mag, { top: C.mag });
  frustum(jelly, 0, 0, 1.0, 0.8, D.top - 0.2, D.top - 0.2 + 0.004, 10, null, { top: shade(C.mag, 1.15) });

  const cabin = newGeo(counts); cabin.part = "lift"; // local: the cup floor's top at y 0, the shaft centre at x = z = 0
  const R = L.cupR;
  frustum(cabin, 0, 0, R, R, -0.02, 0, 10, null, { top: C.frost });
  frustum(cabin, 0, 0, R * 0.55, R, -0.32, -0.02, 10, C.straw);
  frustum(cabin, 0, 0, 0.3, R * 0.55, -0.62, -0.32, 8, C.frost);
  frustum(cabin, 0, 0, R + 0.02, R + 0.1, 0, 1.0, 10, C.straw, { alt: [C.straw, C.frost] });
  { const inner = newGeo(counts); inner.part = "lift"; frustum(inner, 0, 0, R - 0.02, R + 0.06, 0, 0.98, 10, C.frost); // inside of the glass: the same frustum, faces turned inward
    for (let i = 0; i < inner.indices.length; i += 3) { const a = inner.indices[i + 1]; inner.indices[i + 1] = inner.indices[i + 2]; inner.indices[i + 2] = a; }
    for (let i = 0; i < inner.normals.length; i++) inner.normals[i] = -inner.normals[i];
    appendGeo(cabin, inner); }
  for (let i = 0; i < 3; i++) { const p = polar(R + 0.04, i * 120 + 30); stick(cabin, [p.x, 1.0, p.z], [p.x * 0.85, 2.35, p.z * 0.85], 0.07, C.stick); }
  ball(cabin, 0, 2.3, 0, 1.05, 12, C.mint, { sy: 0.55, half: true });
  frustum(cabin, 0, 0, 1.05, 1.05, 2.29, 2.3, 10, null, { bottom: shade(C.mint, 0.85) });
  ball(cabin, 0, 2.95, 0, 0.24, 6, C.cherry);
  frustum(cabin, 0, 0, 0.16, 0.05, 1.85, 2.29, 6, C.lemon, { bottom: C.lemon }); // the little bell

  const cog = (r, teeth, col) => { const k = newGeo(counts); k.part = "lift"; const pts = []; for (let i = 0; i < teeth * 2; i++) { const rr = i % 2 ? r * 0.78 : r; const a = (i * Math.PI) / teeth; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length];
      for (const zz of [-0.09, 0.09]) tri(k, [0, 0, zz], [a[0], a[1], zz], [b[0], b[1], zz], col, [0, 0, zz]);
      quad(k, [a[0], a[1], -0.09], [b[0], b[1], -0.09], [b[0], b[1], 0.09], [a[0], a[1], 0.09], shade(col, 0.85), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]); }
    for (const zz of [-0.1, 0.1]) for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 + 0.4, x = r * 0.45 * Math.cos(a), y = r * 0.45 * Math.sin(a); tri(k, [x - 0.07, y - 0.05, zz], [x + 0.07, y - 0.05, zz], [x, y + 0.08, zz], C.cocoaD, [0, 0, zz]); }
    return k; };
  const cogA = cog(0.7, 10, C.biscuit), cogB = cog(0.48, 7, C.waferB);
  // T134: the dressing (floor bits, plaza props, the Tier 3 lamps; hubDecor.js)
  const decor = hubDecor(hub, { g, glaze, counts });

  const pivots = { helix: { x: L.x, y: 0, z: L.z }, jelly: { x: D.x, y: 0.2, z: D.z }, cabin: { x: L.x, z: L.z }, cogA: { x: L.x - 0.45, y: L.wallTop + 0.75, z: sh.z1 + 0.08 }, cogB: { x: L.x + 0.62, y: L.wallTop + 0.75, z: sh.z1 + 0.08 } };

  const tris = [g, glaze, jelly, cabin, cogA, cogB, helix, ...decor.lollies.map((l) => l.geo)].reduce((n, b) => n + b.indices.length / 3, 0);
  return { static: g, glaze, jelly, cabin, cogA, cogB, helix, lollies: decor.lollies, bits: decor.bits, lamps: decor.lamps, pivots, counts, tris };
}

// ---- Babylon: the hub's meshes ----
// stage = the hub stage (assembleHub output). Returns { meshes, materials, tris, counts, setJelly(scaleY), setCabin(y), setCogs(angle), dispose() }.
// Two materials, each made once here with the light plugin (seeThrough) at creation and a warm sample, never cloned:
//   matDessertOpaque  flat vertex colours (white diffuse, emissive 0.4): the static hub, the rides, the lollipop discs, the lift's spiral rail;
//   matDessertGlaze   (T134) the same plus a soft shine and the small flow texture (hubDecor.js glazeImage) whose u offset loops: the
//                     chocolate stream, the slide syrup, the fountain pool and jets, the Tier 3 lamps (a brighter emissive: they glow) and
//                     the cherry.
// The loops (T134) run on the scene's frame clock (onBeforeRenderObservable): the glaze scroll and the lollipop spins; the spiral rail
// turns with the lift's cogs (setCogs). All are transform / texture-offset changes, no mesh is rebuilt.
export function buildHubLook(scene, stage) {
  const geo = hubGeometry(stage.hub);
  const mat = new StandardMaterial("matDessertOpaque", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  const img = glazeImage();
  const glazeTex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  glazeTex.wrapU = glazeTex.wrapV = Texture.WRAP_ADDRESSMODE;
  glazeTex.anisotropicFilteringLevel = 4;
  glazeTex.uOffset = 0.25; // never the identity matrix (Babylon would pick another shader for that); the loop keeps it off 0
  const glazeMat = new StandardMaterial("matDessertGlaze", scene);
  glazeMat.diffuseTexture = glazeTex;
  glazeMat.diffuseColor = Color3.White();
  glazeMat.emissiveColor = new Color3(0.62, 0.62, 0.62);
  glazeMat.specularColor = new Color3(0.42, 0.4, 0.4);
  glazeMat.specularPower = 28;
  seeThrough(glazeMat);
  const meshOf = (name, gb, frozen, track, material = mat) => {
    const mesh = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = gb.positions; vd.normals = gb.normals; vd.colors = gb.colors; vd.indices = gb.indices;
    if (gb.uvs) vd.uvs = gb.uvs;
    vd.applyToMesh(mesh, !frozen);
    mesh.material = material;
    mesh.isPickable = false;
    if (track) mesh.metadata = { track: true }; // Mikoy's blob shadow ray lands on it
    // no shadow-map receiver (like the village, T91 pass 2: the map left grey blotches on the big flat tops); Mikoy keeps her blob shadow
    if (frozen) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
    return mesh;
  };
  const P = geo.pivots;
  const main = meshOf("dessert-hub", geo.static, true, true);
  const glaze = meshOf("dessert-glaze", geo.glaze, true, true, glazeMat);
  const jelly = meshOf("dessert-jelly", geo.jelly, false, true);
  jelly.position.set(P.jelly.x, P.jelly.y, P.jelly.z);
  const cabin = meshOf("dessert-lift-cup", geo.cabin, false, true);
  cabin.position.set(P.cabin.x, stage.hub.lift.bottomTop, P.cabin.z);
  const cogA = meshOf("dessert-cog-a", geo.cogA, false, false), cogB = meshOf("dessert-cog-b", geo.cogB, false, false);
  cogA.position.set(P.cogA.x, P.cogA.y, P.cogA.z); cogB.position.set(P.cogB.x, P.cogB.y, P.cogB.z);
  const helix = meshOf("dessert-lift-rail", geo.helix, false, false);
  helix.position.set(P.helix.x, P.helix.y, P.helix.z);
  // the lollipop discs: each turns about its own axis (local z), the disc facing along the ring (yaw)
  const lollies = geo.lollies.map((l, i) => {
    const m = meshOf(`dessert-lollipop-${i}`, l.geo, false, false);
    m.position.set(l.pivot.x, l.pivot.y, l.pivot.z);
    m.rotation.set(0, l.yaw, l.phase * 2 * Math.PI);
    return { mesh: m, phase: l.phase, spin: l.spin };
  });
  const warm = meshOf("dessert-warm", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], indices: [0, 1, 2] }, false, false);
  warm.setEnabled(false);
  warmSample(warm); // warmShaders compiles it (then disposes it)
  const warmG = meshOf("dessert-warm-glaze", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0.5, 0.15, 0.5, 0.15, 0.5, 0.15], indices: [0, 1, 2] }, false, false, glazeMat);
  warmG.setEnabled(false);
  warmSample(warmG);
  // the loops: one u offset for every glaze surface, the lollipops' spin (7 s a turn, staggered)
  let clock = 0;
  const loop = scene.onBeforeRenderObservable.add(() => {
    clock += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    const u = (clock * GLAZE.rate) % 1;
    glazeTex.uOffset = u < 1e-4 ? 1e-4 : u;
    for (const l of lollies) l.mesh.rotation.z = (l.phase + clock / l.spin) * 2 * Math.PI;
  });
  const meshes = [main, glaze, jelly, cabin, cogA, cogB, helix, ...lollies.map((l) => l.mesh)];
  return {
    meshes, materials: [mat, glazeMat], tris: geo.tris, counts: geo.counts,
    setJelly(sy) { jelly.scaling.y = sy; },
    setCabin(y) { cabin.position.y = y; },
    setCogs(a) { cogA.rotation.z = a; cogB.rotation.z = -a * (0.7 / 0.48); helix.rotation.y = -a * 0.6; },
    dispose() {
      scene.onBeforeRenderObservable.remove(loop);
      meshes.forEach((m) => m.dispose());
      for (const w of [warm, warmG]) if (!w.isDisposed()) w.dispose();
      mat.dispose(); glazeMat.dispose(); glazeTex.dispose();
    },
  };
}

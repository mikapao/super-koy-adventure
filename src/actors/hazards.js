import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { WOOD_U, WOOD_V, WOOD_NEUTRAL_UV } from "../world/textures/wood.js";
import { geo, rgb, mix, frustum, capDisc } from "../world/decor/models.js";
import { EDGING_COLORS } from "../world/decor/edging.js";
import { flatMaterial, shadowCaster, seeThrough, woodTexture } from "../world/pieces.js";
import { platformAt, platformProgress, createRoller, stepRoller, hitRoller, rollerTouches, ROLL, orbitAngle } from "../logic/movers.js";
import { newGeo as kitGeo, frustum as kitFrustum, prism as kitPrism, tri as kitTri, quad as kitQuad, col as kitCol, UP as KIT_UP } from "../world/dessert/kit.js"; // T137
import { drumBreath, drumSquash } from "../logic/hubRides.js"; // T137: the spoke drums wobble like the hub's Jelly Bounce Drum

// Visuals for the moving set pieces (T28). The motion rules live in logic/movers.js and collision.js; this
// file only draws them.
//
// createMovingPlatforms(scene, defs, theme) -> { update(t), dispose() }
//   A log raft (T38, T53): rounded corners, bevelled top edge, the shared wood texture (grain along the raft's length), all inside def.w x def.d. Call update(gameTime) each frame (same time as world.update()).
//   T136b: a def with look "candyLog" is drawn as a striped candy log rolling as it drifts (logic/movers.js drift); a def with a live soggy
//   state (def.sog, logic/soggy.js) shakes and darkens with it (its sinking is in platformAt).
//   T137: look "mallow" = a marshmallow island (a bobbing / drifting Spoke 2 pad: rounded, inside the footprint, glossy; lavender when it
//   drifts), look "coneCap" = a cone-cap turntable pad (an ice-cream cone with a flat strawberry top and an arm to the pivot; the arm turns
//   with the orbit, logic/movers.js orbit). Both share one material (made with the first one, the light plugin at creation).
// createDrums(scene, defs) -> { update(t), boing(def, t), dispose() }   T137: the spoke bounce drums (`drum: true` disc pieces, logic/hubRides.js
//   padBounce): a gumdrop base with mini marshmallow bumpers, a jelly cushion that breathes and squashes on a bounce, up-chevrons over it.
// createRollers(scene, defs, theme, sparkles) -> { list, update(dt, feet), touching(feet, player), damage(r), dispose() }
//   One log per rolling lane (T53: the shared wood texture, grain along the log, end caps with growth rings). list = logic logs (shot targets: { x, y, z, alive, radius }).

// A rolling log (T53): one faceted mesh along local y (the node turns it to lie across the lane), sides on the shared wood
// texture (grain along the log), both end caps as growth rings (neutral uv + ring vertex colours). The tint is in the
// vertex colours (divided by the texture mean, times LOG_GAIN because the lit sum stays below 1 so the warning glow can pulse).
const LOG_GAIN = 1.3, LOG_SIDES = 14;
function logGeometry(radius, length, tint, mean) {
  const g = geo(WOOD_NEUTRAL_UV, 0);
  frustum(g, { r0: radius, r1: radius, y0: -length / 2, y1: length / 2, sides: LOG_SIDES, c0: tint, wood: true });
  const rings = [rgb(EDGING_COLORS.logEnd), rgb(EDGING_COLORS.logRing)];
  for (let j = 0; j < LOG_SIDES; j++) {
    const a0 = (Math.PI * 2 * j) / LOG_SIDES, a1 = (Math.PI * 2 * (j + 1)) / LOG_SIDES;
    for (const sgn of [-1, 1]) {
      const y = sgn * length / 2, c = [0, y, 0];
      capDisc(g, c, [radius * Math.sin(a0), y, radius * Math.cos(a0)], [radius * Math.sin(a1), y, radius * Math.cos(a1)], rings, [0, sgn, 0]);
    }
  }
  for (let i = 0; i < g.c.length; i += 4) { g.c[i] *= LOG_GAIN / mean[0]; g.c[i + 1] *= LOG_GAIN / mean[1]; g.c[i + 2] *= LOG_GAIN / mean[2]; }
  return g;
}

// A mossy log raft (T38): a rounded rectangle slab with a softly bevelled top edge and a painted log texture.
// Everything stays inside the collision footprint (|x| <= w/2, |z| <= d/2 in the platform's own turned frame), so
// at any yaw the visible edge is never beyond where Mikoy can stand. The top is flat at y = 0 (the walking
// surface); the rounded corners and the bevel only ever take away from the footprint.
const RAFT_RADIUS = 0.5, RAFT_BEVEL = 0.1, CORNER_SEGS = 5;

function roundedRect(a, b, r) { // outline points, counter-clockwise from +x side, closed (first point repeated)
  const pts = [];
  const corners = [[a - r, b - r, 0], [-(a - r), b - r, Math.PI / 2], [-(a - r), -(b - r), Math.PI], [a - r, -(b - r), Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) {
    for (let s = 0; s <= CORNER_SEGS; s++) {
      const t = a0 + (s / CORNER_SEGS) * (Math.PI / 2);
      pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]);
    }
  }
  pts.push(pts[0]);
  return pts;
}

// Vertex data for the raft: rings of the outline at (inset, y); planar uvs on the top and bevel, perimeter uvs on the sides.
function raftData(w, d, h) {
  const a = w / 2, b = d / 2, r = Math.min(RAFT_RADIUS, a * 0.5, b * 0.5);
  const positions = [0, 0, 0], uvs = [0, 0], indices = [];
  const rings = []; // first vertex index of each ring
  const addRing = (inset, y, planar) => {
    const pts = roundedRect(a - inset, b - inset, Math.max(r - inset, 0.02));
    rings.push(positions.length / 3);
    let run = 0;
    pts.forEach((p, k) => {
      if (k) run += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]);
      positions.push(p[0], y, p[1]);
      uvs.push(planar ? p[1] / WOOD_U : run / WOOD_U, planar ? p[0] / WOOD_V : y / WOOD_V); // T53: grain along the raft's length (z)
    });
    return pts.length;
  };
  const n = addRing(RAFT_BEVEL, 0, true);
  addRing(0, -RAFT_BEVEL, true);       // bevel bottom (planar uvs)
  addRing(0, -RAFT_BEVEL, false);      // side top (perimeter uvs)
  addRing(0, -h + 0.08, false);
  addRing(RAFT_BEVEL * 0.6, -h, false);
  // top fan
  for (let k = 0; k < n - 1; k++) indices.push(0, rings[0] + k + 1, rings[0] + k);
  // bands: ring0 -> ring1 (bevel), ring2 -> ring3 -> ring4 (sides)
  const band = (r0, r1) => {
    for (let k = 0; k < n - 1; k++) {
      const p = rings[r0] + k, q = rings[r1] + k;
      indices.push(p, p + 1, q, p + 1, q + 1, q);
    }
  };
  band(0, 1); band(2, 3); band(3, 4);
  return { positions, uvs, indices };
}

function raftMaterial(scene, tint) {
  const m = new StandardMaterial("raft-mat", scene);
  m.diffuseTexture = woodTexture(scene).tex; // the one shared wood texture (T53): never disposed with the raft
  m.diffuseColor = tint ? Color3.FromHexString(tint) : Color3.White();
  m.emissiveColor = new Color3(0.45, 0.45, 0.45);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false; // robust to winding; the shape is closed anyway
  return m;
}

function raftMesh(scene, name, w, d, h, material) {
  const g = raftData(w, d, h);
  const normals = [];
  VertexData.ComputeNormals(g.positions, g.indices, normals);
  if (normals[1] < 0) { // top faces down: wrong winding, flip it
    for (let k = 0; k < g.indices.length; k += 3) { const t = g.indices[k + 1]; g.indices[k + 1] = g.indices[k + 2]; g.indices[k + 2] = t; }
    VertexData.ComputeNormals(g.positions, g.indices, normals);
  }
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.indices = g.indices; vd.uvs = g.uvs; vd.normals = normals;
  vd.applyToMesh(mesh);
  mesh.material = material;
  mesh.metadata = { track: true }; // the blob shadow lands on it
  return mesh;
}

// T136b: a drifting candy log (def.look "candyLog"): a round log along the platform's local z (def.d long, def.radius), bright pink / cream
// stripes in vertex colours so it reads from far upstream, cream end caps. One mesh per log, all logs share one material.
const CANDY_SIDES = 12, CANDY_BANDS = 8;
export function candyLogData(R, L, stripeHex, creamHex = "#FFF6E8") { // (T136d: creamHex, the second band colour: a biscuit log)
  const a = Color3.FromHexString(stripeHex), b = Color3.FromHexString(creamHex);
  const positions = [], colors = [], indices = [];
  const ring = (z, c) => { // CANDY_SIDES + 1 vertices (the seam repeated), around local z
    const start = positions.length / 3;
    for (let k = 0; k <= CANDY_SIDES; k++) { const t = (k / CANDY_SIDES) * Math.PI * 2; positions.push(Math.cos(t) * R, Math.sin(t) * R, z); colors.push(c.r, c.g, c.b, 1); }
    return start;
  };
  for (let j = 0; j < CANDY_BANDS; j++) { // each band its own two rings: hard stripe edges
    const z0 = -L / 2 + (j * L) / CANDY_BANDS, z1 = -L / 2 + ((j + 1) * L) / CANDY_BANDS, c = j % 2 ? b : a;
    const r0 = ring(z0, c), r1 = ring(z1, c);
    // T136c: wound so the face normal (b - a) x (c - a) points OUT of the log (the first version was inside out: the owner saw open curled sheets)
    for (let k = 0; k < CANDY_SIDES; k++) indices.push(r0 + k, r0 + k + 1, r1 + k, r0 + k + 1, r1 + k + 1, r1 + k);
  }
  // T136c: both end caps are solid candy swirls: a centre fan of alternating wedges, then an outer ring of wedges (offset by one colour, the inner ring
  // twisted a little) that meets the side ring vertex for vertex, so the log is a closed solid
  const step = (Math.PI * 2) / CANDY_SIDES;
  for (const sgn of [-1, 1]) {
    const z = (sgn * L) / 2, innerR = R * 0.5, twist = step * 0.45;
    const vert = (r, t, c) => { positions.push(Math.cos(t) * r, Math.sin(t) * r, z); colors.push(c.r, c.g, c.b, 1); return positions.length / 3 - 1; };
    const face = (i0, i1, i2) => { if (sgn > 0) indices.push(i0, i1, i2); else indices.push(i0, i2, i1); }; // counter-clockwise seen from +z for the +z cap
    for (let k = 0; k < CANDY_SIDES; k++) {
      const c = k % 2 ? b : a, o = (k + 1) % 2 ? b : a, t0 = k * step, t1 = (k + 1) * step;
      face(vert(0, 0, c), vert(innerR, t0 + twist, c), vert(innerR, t1 + twist, c)); // the centre wedge
      const i0 = vert(innerR, t0 + twist, o), i1 = vert(innerR, t1 + twist, o), o0 = vert(R, t0, o), o1 = vert(R, t1, o); // the outer wedge (a twisted quad)
      face(i0, o0, o1); face(i0, o1, i1);
    }
  }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, colors, indices, normals };
}

// T136d: a crystal lift (def.look "crystalLift", a lift mover: setpieces/natural.js movingPlatform `lift`): a chamfered rock-candy slab inside
// the def.w x def.d footprint, its top flat at y = 0 (pale ice with a lilac diamond inlay and a white rim, so the edge reads), lavender sides
// 0.4 m deep, and a faceted crystal point hanging under it (cyan / mint), flat shaded in vertex colours. One shared material that glows
// softly (its emissive pulses: a colour change, never a new shader).
export function crystalLiftData(w, d, h = 0.4) {
  const positions = [], colors = [], indices = [];
  const hex = (s) => Color3.FromHexString(s);
  const C = { top: hex("#DDF0F6"), rim: hex("#FFF6E8"), inlay: hex("#C9B6F0"), side: hex("#B9A2EA"), under: [hex("#8ED8E8"), hex("#A6E3CC")] };
  const face = (pts, c) => { // a flat polygon (fan) facing away from the slab's centre (outward / up): stored like kit.js / trail.js faces, (b - a) x (c - a)
    // pointing INTO the slab (the side Babylon draws from outside; ComputeNormals then gives the outward normal)
    const i0 = positions.length / 3;
    for (const p of pts) { positions.push(p[0], p[1], p[2]); colors.push(c.r, c.g, c.b, 1); }
    const a = pts[0], b = pts[1], q = pts[2], n = [(b[1] - a[1]) * (q[2] - a[2]) - (b[2] - a[2]) * (q[1] - a[1]), (b[2] - a[2]) * (q[0] - a[0]) - (b[0] - a[0]) * (q[2] - a[2]), (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])];
    const m = [0, 1, 2].map((k) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length), out = [m[0], m[1] + h / 2, m[2]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0;
    for (let k = 1; k < pts.length - 1; k++) { if (flip) indices.push(i0, i0 + k + 1, i0 + k); else indices.push(i0, i0 + k, i0 + k + 1); }
  };
  const a = w / 2, b = d / 2, cut = Math.min(0.45, a * 0.3, b * 0.3);
  const ring = (inset, y) => [[a - cut - inset, y, b - inset], [-(a - cut - inset), y, b - inset], [-(a - inset), y, b - cut - inset], [-(a - inset), y, -(b - cut - inset)],
    [-(a - cut - inset), y, -(b - inset)], [a - cut - inset, y, -(b - inset)], [a - inset, y, -(b - cut - inset)], [a - inset, y, b - cut - inset]];
  const top = ring(0, 0), inner = ring(0.16, 0), bot = ring(0, -h);
  face(inner, C.top);
  for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; face([top[k], top[j], inner[j], inner[k]].map((p) => [p[0], p[1], p[2]]), C.rim); } // the white rim
  const dia = [[0, 0.004, b * 0.55], [-a * 0.55, 0.004, 0], [0, 0.004, -b * 0.55], [a * 0.55, 0.004, 0]];
  face(dia, C.inlay);
  for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; face([top[k], bot[k], bot[j], top[j]], C.side); }
  const tip = [0, -h - Math.min(1.1, 0.45 * Math.max(w, d)), 0];
  for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; face([bot[k], tip, bot[j]], C.under[k % 2]); }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, colors, indices, normals };
}
const LIFT_GLOW = { base: 0.5, amp: 0.16, rate: 2.2 };

// T136d: the same geometry wound the other way round (every triangle's last two corners swapped) with its normals recomputed. The biscuit logs
// use candyLogData through it: candyLogData stores (b - a) x (c - a) pointing OUT of the log, but Babylon draws the faces whose (b - a) x (c - a)
// points away from the viewer (kit.js tri and trail.js face store them that way), so as it is the log shows its inside (the far cap's swirl
// seen through the open near end). The T136b / T136c drifting candy logs are drawn through flipWinding too (Commander fix after T136d).
export function flipWinding(g) {
  const indices = g.indices.slice();
  for (let k = 0; k < indices.length; k += 3) { const t = indices[k + 1]; indices[k + 1] = indices[k + 2]; indices[k + 2] = t; }
  const normals = [];
  VertexData.ComputeNormals(g.positions, indices, normals);
  return { ...g, indices, normals };
}

// ---- T137: the Spoke 2 pieces (pure geometry in the dessert kit's format: flat facets, vertex colours, palette colours only; every part
// a closed solid drawn from outside, kit.js tri) ----
const kitData = (g) => ({ positions: g.positions, normals: g.normals, colors: g.colors, indices: g.indices });
// A closed square beam from a to b ([x, y, z]), t thick (a chevron arm, the turntable arm).
function beam(g, a, b, t, colour) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1e-6) return;
  const u = d.map((v) => v / L), ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]];
  const pl = Math.hypot(...p); p = p.map((v) => (v / pl) * (t / 2));
  const q = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]].map((v) => v / (t / 2) * (t / 2));
  const C = (o, i, j) => [o[0] + p[0] * i + q[0] * j, o[1] + p[1] * i + q[1] * j, o[2] + p[2] * i + q[2] * j];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4], m = [p[0] * (i0 + i1) + q[0] * (j0 + j1), p[1] * (i0 + i1) + q[1] * (j0 + j1), p[2] * (i0 + i1) + q[2] * (j0 + j1)];
    kitQuad(g, C(a, i0, j0), C(a, i1, j1), C(b, i1, j1), C(b, i0, j0), colour, m);
  }
  kitQuad(g, ...ring.map(([i, j]) => C(a, i, j)), colour, u.map((v) => -v));
  kitQuad(g, ...ring.map(([i, j]) => C(b, i, j)), colour, u);
}
// An up-chevron (two closed beams meeting at the tip) centred at (0, y, 0), s wide, in the x-y plane turned by yaw.
function chevron(g, y, s, yaw, colour) {
  const c = Math.cos(yaw), sn = Math.sin(yaw), A = (lx, ly) => [lx * c, y + ly, -lx * sn];
  beam(g, A(-s / 2, -s * 0.35), A(0.02, 0.02), 0.09, colour);
  beam(g, A(-0.02, 0.02), A(s / 2, -s * 0.35), 0.09, colour);
}
export const DRUM_LOOKS = { // base / cushion / bumpers / chevrons (palette names): a plain drum, the berry super drum, the spire's bounce pad
  plain: { base: "limeB", baseTop: "lime", jelly: "mag", jellyTop: "straw", bump: "marsh", chev: "lemon", chevrons: 2 },
  super: { base: "lemon", baseTop: "lemon", jelly: "magB", jellyTop: "mag", bump: "meadow", chev: "magB", chevrons: 3 },
  pad: { base: "mint", baseTop: "pista", jelly: "mag", jellyTop: "straw", bump: "marsh", chev: "lemon", chevrons: 2 },
};
/** A drum's three parts (local frame: y = 0 is the drum top, where she lands): `base` (the gumdrop body down to -h, a ring of mini marshmallow
 *  bumpers round its foot), `jelly` (the cushion: y 0 .. jellyH, placed at -jellyH: it scales about its foot), `chev` (the floating
 *  up-chevrons). r = the drum's radius (the collision disc), h = its height. */
export function drumData(r, h, kind = "plain") {
  const L = DRUM_LOOKS[kind] || DRUM_LOOKS.plain, jellyH = Math.min(0.2, h * 0.5), n = 10;
  const base = kitGeo(), jelly = kitGeo(), chev = kitGeo();
  kitFrustum(base, 0, 0, r * 0.98, r * 0.94, -h, -jellyH - 0.02, n, kitCol(L.base), { top: kitCol(L.baseTop), bottom: kitCol(L.base), rot: 18 });
  kitFrustum(base, 0, 0, r * 1.02, r * 1.0, -h, -h + Math.min(0.1, h * 0.3), n, kitCol(L.baseTop), { top: kitCol(L.baseTop), bottom: kitCol(L.baseTop), rot: 18 }); // a foot band
  for (let k = 0; k < 8; k++) { // the mini marshmallow bumpers (half in the base)
    const a = (k / 8) * Math.PI * 2 + 0.2, x = Math.sin(a) * (r * 0.97), z = Math.cos(a) * (r * 0.97), bh = Math.min(0.24, h * 0.6);
    kitFrustum(base, x, z, 0.13, 0.12, -h + 0.01, -h + bh, 7, kitCol(L.bump), { top: kitCol(L.bump), bottom: kitCol(L.bump) });
  }
  kitFrustum(jelly, 0, 0, r * 0.95, r * 0.92, 0, jellyH * 0.55, n, kitCol(L.jelly), { bottom: kitCol(L.jelly), rot: 18 });
  kitFrustum(jelly, 0, 0, r * 0.92, r * 0.62, jellyH * 0.55, jellyH, n, kitCol(L.jelly), { top: kitCol(L.jellyTop), rot: 18 });
  const s = Math.min(0.8, r * 0.75);
  for (let k = 0; k < L.chevrons; k++) chevron(chev, 0.75 + k * 0.32, s * (1 - k * 0.12), 0, kitCol(L.chev));
  return { base: kitData(base), jelly: kitData(jelly), chev: kitData(chev), jellyH };
}
// A rounded rectangle outline (convex, counter-clockwise in x/z), half sizes a / b, corner radius rr, `seg` steps a corner.
function roundRect(a, b, rr, seg = 3) {
  const pts = [], corners = [[a - rr, b - rr, 0], [-(a - rr), b - rr, 90], [-(a - rr), -(b - rr), 180], [a - rr, -(b - rr), 270]];
  for (const [cx, cz, a0] of corners) for (let s = 0; s <= seg; s++) { const t = ((a0 + (s / seg) * 90) * Math.PI) / 180; pts.push([cx + Math.cos(t) * rr, cz + Math.sin(t) * rr]); }
  return pts;
}
export const MALLOW_LOOKS = { bob: { side: "marsh", top: "meadow", band: "marsh" }, drift: { side: "lavB", top: "lav", band: "marsh" } };
/** A marshmallow island (look "mallow"): a puffy rounded block inside the w x d footprint (local x / z), its top flat at y = 0 (the walking
 *  surface), a pale soft-edged top, sides down to -depth (into the syrup), a glossy band. kind "bob" (white / pink) or "drift" (lavender). */
export function mallowPadData(w, d, kind = "bob", depth = 1.0) {
  const L = MALLOW_LOOKS[kind] || MALLOW_LOOKS.bob, g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.6, a * 0.45, b * 0.45);
  const out = (i) => roundRect(a - i, b - i, Math.max(0.05, rr - i));
  kitPrism(g, out(0.02), -depth, -0.16, kitCol(L.band), kitCol(L.side), kitCol(L.side));
  kitPrism(g, out(0.12), -0.16, -0.06, kitCol(L.band), kitCol(L.band), kitCol(L.band)); // the soft upper edge (a little inset)
  kitPrism(g, out(0.2), -0.06, 0, kitCol(L.top), kitCol(L.band), kitCol(L.band));
  // a few sprinkles on the top (closed little bars)
  const spr = ["lemon", "mint", "straw", "lav", "cherry"];
  for (let k = 0; k < 5; k++) { const x = (((k * 37) % 10) / 10 - 0.5) * (w - 1.0), z = (((k * 61) % 10) / 10 - 0.5) * (d - 1.0), an = k * 1.3; beam(g, [x - Math.cos(an) * 0.1, 0.012, z - Math.sin(an) * 0.1], [x + Math.cos(an) * 0.1, 0.012, z + Math.sin(an) * 0.1], 0.04, kitCol(spr[k])); }
  return kitData(g);
}
/** A cone-cap turntable pad (look "coneCap"), local frame: y = 0 its walking top, the arm toward the pivot along local +z (`arm` m long; the
 *  pad's node turns with the orbit so it always points at the pivot): a strawberry-scoop top (octagon, inside the w x w footprint near its
 *  corners) with cream drips, a wafer cone below it down to its tip, the arm (a candy stick) from the cone to the pivot. */
export function coneCapData(w, arm) {
  const g = kitGeo(), r = w * 0.6, n = 8;
  kitFrustum(g, 0, 0, r * 0.96, r, -0.18, 0, n, kitCol("straw"), { top: kitCol("meadow"), bottom: kitCol("straw"), rot: 22.5 });
  kitFrustum(g, 0, 0, r * 1.02, r * 1.04, -0.32, -0.18, n, kitCol("frost"), { top: kitCol("frost"), bottom: kitCol("frost"), rot: 22.5 }); // the cream rim
  kitFrustum(g, 0, 0, 0.02, r * 0.98, -1.9, -0.32, n, kitCol("waferL"), { top: kitCol("waferTan"), bottom: kitCol("waferTan"), rot: 22.5, alt: [kitCol("waferL"), kitCol("waferTan")] }); // the wafer cone (tip down)
  for (let k = 0; k < n; k += 2) { // cream drips down the rim
    const a0 = ((k * 45 + 22.5) * Math.PI) / 180, a1 = (((k + 1) * 45 + 22.5) * Math.PI) / 180, R = r * 1.05;
    const A = [Math.sin(a0) * R, -0.3, Math.cos(a0) * R], B = [Math.sin(a1) * R, -0.3, Math.cos(a1) * R], M = [(A[0] + B[0]) / 2 * 0.98, -0.62, (A[2] + B[2]) / 2 * 0.98], o = [(A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2];
    kitTri(g, A, B, M, kitCol("frost"), o);
    kitTri(g, A, M, B, kitCol("frost"), o.map((v) => -v)); // its back (a thin closed sheet)
  }
  beam(g, [0, -0.7, r * 0.5], [0, -0.7, arm], 0.16, kitCol("caneR"));
  beam(g, [0, -0.55, r * 0.5], [0, -0.55, arm], 0.06, kitCol("pepW"));
  return kitData(g);
}

// T136b: the soggy raft's wet colour (it darkens while it wobbles and sinks, and dries back as it comes up).
const SOGGY_HEX = "#A8743E";

export function createMovingPlatforms(scene, defs, theme) {
  let logMat = null; // T136b: one material for every candy log (made with the first one, the light plugin at creation)
  let liftMat = null; // T136d: one material for every crystal lift (made with the first one, the light plugin at creation)
  let padMat = null; // T137: one material for every marshmallow island and turntable pad (made with the first one, the light plugin at creation)
  const items = defs.map((def, i) => {
    const root = new TransformNode(`mover-${i}`, scene);
    root.rotation.y = def.yaw || 0; // turned platforms (T32a): drawn like their rotated collision box
    if (def.look === "crystalLift") {
      if (!liftMat) {
        liftMat = new StandardMaterial("crystal-lift-mat", scene);
        liftMat.diffuseColor = Color3.White();
        liftMat.emissiveColor = new Color3(LIFT_GLOW.base, LIFT_GLOW.base, LIFT_GLOW.base);
        liftMat.specularColor = new Color3(0.3, 0.3, 0.34); liftMat.specularPower = 12;
        seeThrough(liftMat);
      }
      const g = crystalLiftData(def.w, def.d, def.h || 0.4);
      const slab = new Mesh(`mover-${i}-lift`, scene);
      const vd = new VertexData();
      vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
      vd.applyToMesh(slab);
      slab.parent = root;
      slab.material = liftMat;
      slab.metadata = { track: true }; // the blob shadow lands on it
      return { def, root, mat: null, meshes: [slab], nodes: [], glow: true };
    }
    if (def.look === "mallow" || def.look === "coneCap") { // T137: a Spoke 2 marshmallow island / a cone-cap turntable pad
      if (!padMat) {
        padMat = new StandardMaterial("mallow-pad-mat", scene); // the glossy sugar look (like matSpokeSugar: broad soft sheen, no hard dot)
        padMat.diffuseColor = Color3.White(); padMat.emissiveColor = new Color3(0.5, 0.5, 0.5);
        padMat.specularColor = new Color3(0.26, 0.22, 0.24); padMat.specularPower = 9;
        seeThrough(padMat);
      }
      const g = def.look === "mallow" ? mallowPadData(def.w, def.d, def.drifting ? "drift" : "bob") : coneCapData(def.w, def.orbit ? def.orbit.r : 2);
      const pad = new Mesh(`mover-${i}-${def.look}`, scene);
      const vd = new VertexData();
      vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
      vd.applyToMesh(pad);
      pad.parent = root;
      pad.material = padMat;
      pad.metadata = { track: true }; // the blob shadow lands on it
      shadowCaster(pad);
      return { def, root, mat: null, meshes: [pad], nodes: [], orbit: !!def.orbit };
    }
    if (def.look === "candyLog") {
      if (!logMat) {
        logMat = new StandardMaterial("candy-log-mat", scene);
        logMat.diffuseColor = Color3.White();
        logMat.emissiveColor = new Color3(0.42, 0.42, 0.42);
        logMat.specularColor = Color3.Black();
        seeThrough(logMat);
      }
      const spin = new TransformNode(`mover-${i}-spin`, scene);
      spin.parent = root;
      spin.position.y = -(def.logDrop || 0);
      const g = flipWinding(candyLogData(def.radius || 0.36, def.d, def.color || "#FF9EC7")); // (drawn from outside: Babylon front faces, see flipWinding)
      const log = new Mesh(`mover-${i}-log`, scene);
      const vd = new VertexData();
      vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
      vd.applyToMesh(log);
      log.parent = spin;
      log.material = logMat;
      log.isPickable = false;
      return { def, root, spin, mat: null, meshes: [log], nodes: [spin] };
    }
    const mat = raftMaterial(scene, def.color);
    const raft = raftMesh(scene, `mover-${i}-raft`, def.w, def.d, def.h || 0.4, mat);
    raft.parent = root;
    const it = { def, root, mat, meshes: [raft], nodes: [] };
    if (def.soggy) { const c = mat.diffuseColor; it.dry = new Color3(c.r, c.g, c.b); it.wet = Color3.FromHexString(SOGGY_HEX); } // colours (not materials): the one raft material is lerped
    return it;
  });

  function update(t) {
    if (liftMat) { const e = LIFT_GLOW.base + LIFT_GLOW.amp * (0.5 + 0.5 * Math.sin(t * LIFT_GLOW.rate)); liftMat.emissiveColor.set(e * 0.92, e * 0.95, e); } // T136d: a soft glow pulse
    for (const it of items) {
      const p = platformAt(it.def, t);
      it.root.position.set(p.x, p.y, p.z);
      if (it.orbit) it.root.rotation.y = orbitAngle(it.def, t) + Math.PI; // T137: the pad's arm points at the pivot
      if (it.spin) { // T136b: the log rolls as it drifts (local x = the drift direction)
        const dist = platformProgress(it.def, t) * Math.hypot(it.def.to.x - it.def.from.x, it.def.to.z - it.def.from.z);
        it.spin.rotation.z = -dist / (it.def.radius || 0.36);
      }
      const sog = it.def.sog;
      if (sog && it.dry) { // T136b: the soggy raft shakes and darkens (logic/soggy.js)
        const sh = sog.shake || 0;
        it.root.position.x += Math.sin(t * 37) * sh;
        it.root.position.z += Math.cos(t * 29) * sh * 0.6;
        it.root.rotation.x = Math.sin(t * 23) * sh * 0.9;
        it.root.rotation.z = Math.cos(t * 19) * sh * 0.9;
        Color3.LerpToRef(it.dry, it.wet, sog.soak || 0, it.mat.diffuseColor);
      }
    }
  }
  update(0);

  return {
    update,
    dispose() {
      for (const it of items) { it.meshes.forEach((m) => m.dispose()); it.nodes.forEach((n) => n.dispose()); it.root.dispose(); if (it.mat) it.mat.dispose(); }
      if (logMat) { logMat.dispose(); logMat = null; }
      if (liftMat) { liftMat.dispose(); liftMat = null; }
      if (padMat) { padMat.dispose(); padMat = null; }
    },
  };
}

// T137: the spoke bounce drums (`drum: true` disc pieces; their collision is the disc, the bounce is logic/hubRides.js padBounce in main.js).
// Each drum: its base (static), its jelly cushion (breathes 0.97 .. 1.03; squashes and springs back after a bounce: drumSquash) and the
// floating up-chevrons (they bob and lift a little after a bounce). One shared material (made here, before the shader warm-up, the light
// plugin at creation), vertex colours, a soft sheen. Every mesh is a blob-shadow surface and casts a near shadow.
export function createDrums(scene, defs) {
  if (!defs.length) return { update() {}, boing() {}, dispose() {} };
  const mat = new StandardMaterial("drum-jelly-mat", scene);
  mat.diffuseColor = Color3.White(); mat.emissiveColor = new Color3(0.5, 0.5, 0.5);
  mat.specularColor = new Color3(0.3, 0.26, 0.28); mat.specularPower = 10;
  seeThrough(mat);
  const meshOf = (name, g, parent) => {
    const m = new Mesh(name, scene), vd = new VertexData();
    vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
    vd.applyToMesh(m);
    m.parent = parent; m.material = mat; m.metadata = { track: true }; m.isPickable = false;
    if (!/-chev$/.test(name)) shadowCaster(m); // (the floating chevrons cast no shadow: their spiky shadow read as dirt)
    return m;
  };
  const items = defs.map((def, i) => {
    const top = def.y + def.h / 2, g = drumData(def.r, def.h, def.pad ? "pad" : def.super ? "super" : "plain");
    const root = new TransformNode(`drum-${i}`, scene);
    root.position.set(def.x, top, def.z);
    const base = meshOf(`drum-${i}-base`, g.base, root);
    const cush = new TransformNode(`drum-${i}-cushion`, scene);
    cush.parent = root; cush.position.y = -g.jellyH;
    const jelly = meshOf(`drum-${i}-jelly`, g.jelly, cush);
    const chevNode = new TransformNode(`drum-${i}-chev`, scene);
    chevNode.parent = root;
    const chev = meshOf(`drum-${i}-chev`, g.chev, chevNode);
    return { def, root, cush, chevNode, meshes: [base, jelly, chev], boingT: -99, seed: i * 0.77 };
  });
  return {
    update(t) {
      for (const it of items) {
        const since = t - it.boingT, sq = drumSquash(since);
        it.cush.scaling.y = sq < 1 ? sq : drumBreath(t + it.seed);
        it.cush.scaling.x = it.cush.scaling.z = sq < 1 ? 1 + (1 - sq) * 0.35 : 1;
        it.chevNode.position.y = 0.08 * Math.sin((t + it.seed) * 3.2) + (since >= 0 && since < 0.6 ? 0.35 * Math.sin((since / 0.6) * Math.PI) : 0);
        it.chevNode.rotation.y = (t + it.seed) * 0.9;
      }
    },
    /** Drum `def` just threw her (game time t): its cushion squashes and springs back. */
    boing(def, t) { const it = items.find((q) => q.def === def); if (it) it.boingT = t; },
    dispose() {
      for (const it of items) { it.meshes.forEach((m) => m.dispose()); it.chevNode.dispose(); it.cush.dispose(); it.root.dispose(); }
      mat.dispose();
    },
  };
}

export function createRollers(scene, defs, theme, sparkles) {
  const wood = woodTexture(scene);
  const glow = new Color3(0.3, 0.3, 0.3); // lit sum stays under 1, so the warning pulse shows (T53)
  const bright = new Color3(0.7, 0.7, 0.7);
  const logTint = mix(rgb("#9c6d4e"), rgb(theme.hazard), 0.5); // wood, leaning to the hazard colour so it still reads as danger
  // T136d: def.look "biscuit" (the Dessert Town debris lane): a closed biscuit roll (candyLogData: toasted / light-biscuit bands round it, a
  // swirl on both end caps), vertex colours, no wood texture, no stripe box (the bands show the roll); its own material like every log here
  // (the warning glow pulses per log), the light plugin at creation, built before the shader warm-up
  const BISCUIT = { band: "#D9A45B", cream: "#F3D9A8" };
  const items = defs.map((def, i) => {
    const r = createRoller(def);
    // root: on the lane at the log's position, local +z pointing the way it rolls; spin: turns about the log axis.
    const root = new TransformNode(`roller-${i}`, scene);
    root.rotation.y = Math.atan2(def.to.x - def.from.x, def.to.z - def.from.z);
    const spin = new TransformNode(`roller-${i}-spin`, scene);
    spin.parent = root;
    spin.position.y = def.radius;
    const biscuit = def.look === "biscuit";
    const mat = new StandardMaterial(`roller-${i}-bark`, scene); // own material: the warning glow pulses per log
    if (!biscuit) mat.diffuseTexture = wood.tex;
    mat.diffuseColor = biscuit ? new Color3(0.62, 0.62, 0.62) : new Color3(0.45, 0.45, 0.45);
    mat.emissiveColor = glow;
    mat.specularColor = Color3.Black();
    seeThrough(mat);
    const log = new Mesh(`roller-${i}-log`, scene);
    const vd = new VertexData();
    if (biscuit) {
      const g = flipWinding(candyLogData(def.radius, def.length, BISCUIT.band, BISCUIT.cream)); // (drawn from outside: see flipWinding)
      vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
    } else {
      const lg = logGeometry(def.radius, def.length, logTint, wood.mean);
      vd.positions = lg.p; vd.normals = lg.n; vd.colors = lg.c; vd.uvs = lg.uv;
      vd.indices = Array.from({ length: lg.p.length / 3 }, (_, k) => k);
    }
    vd.applyToMesh(log);
    log.parent = spin;
    if (biscuit) log.rotation.y = Math.PI / 2; // (candyLogData runs along local z) axis across the lane (local x)
    else log.rotation.z = Math.PI / 2; // axis across the lane (local x)
    log.material = mat;
    const meshes = [log];
    if (!biscuit) { // A stripe along the bark so the rolling shows.
      const stripe = CreateBox(`roller-${i}-stripe`, { width: def.length - 0.2, height: 0.08, depth: 0.16 }, scene);
      stripe.parent = spin;
      stripe.position.y = def.radius - 0.02;
      stripe.material = flatMaterial(scene, theme.platform);
      meshes.push(stripe);
    }
    meshes.forEach((m) => { m.isPickable = false; shadowCaster(m); }); // T44: rolling logs cast a near shadow
    root.setEnabled(false);
    return { def, r, root, spin, mat, meshes, popT: 0 };
  });

  function draw(it) {
    const { def, r, root, spin, mat } = it;
    if (r.phase === "rest") { root.setEnabled(false); return; }
    root.setEnabled(true);
    root.position.set(r.x, r.y, r.z);
    spin.position.x = 0;
    spin.position.y = def.radius;
    root.scaling.setAll(1);
    mat.emissiveColor = glow;
    if (r.phase === "warn") {
      // Shake side to side, rock back and forth and glow brighter in pulses: "here it comes".
      spin.position.x = Math.sin(r.t * 38) * 0.06;
      spin.position.y = def.radius + Math.abs(Math.sin(r.t * 9)) * 0.08;
      spin.rotation.x = Math.sin(r.t * 14) * 0.25;
      mat.emissiveColor = Color3.Lerp(glow, bright, 0.5 + 0.5 * Math.sin(r.t * 12));
    } else if (r.phase === "roll") {
      spin.rotation.x = r.s / def.radius; // rolling toward local +z: the top moves forward
    } else if (r.phase === "pop") {
      root.scaling.setAll(Math.max(0.01, 1 - r.t / ROLL.pop));
    }
  }

  return {
    list: items.map((it) => it.r),
    update(dt, feet) {
      for (const it of items) {
        const before = it.r.phase;
        stepRoller(it.r, it.def, dt, feet);
        if (before === "roll" && it.r.phase === "pop") sparkles.burst(it.r.x, it.r.y + it.def.radius, it.r.z, 6);
        draw(it);
      }
    },
    // True when a rolling log touches the player (feet = { x, y, z }, player = config.player).
    touching(feet, player) {
      for (const it of items) if (rollerTouches(it.r, it.def, feet, player)) return true;
      return false;
    },
    // A magic shot hit log r: it pops. Returns "defeated" | "ignored".
    damage(r) {
      const res = hitRoller(r);
      if (res === "defeated") sparkles.burst(r.x, r.y + 0.4, r.z, 10);
      return res;
    },
    dispose() {
      for (const it of items) {
        it.meshes.forEach((m) => m.dispose());
        it.spin.dispose(); it.root.dispose(); it.mat.dispose();
      }
    },
  };
}

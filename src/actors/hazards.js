import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { WOOD_U, WOOD_V, WOOD_NEUTRAL_UV } from "../world/textures/wood.js";
import { geo, rgb, mix, frustum, capDisc } from "../world/decor/models.js";
import { EDGING_COLORS } from "../world/decor/edging.js";
import { flatMaterial, shadowCaster, shadowReceiver, shadowDecorCaster, seeThrough, woodTexture, naturalMaterial, NATURAL } from "../world/pieces.js";
import { platformAt, platformProgress, createRoller, stepRoller, hitRoller, rollerTouches, ROLL, orbitAngle } from "../logic/movers.js";
import { newGeo as kitGeo, frustum as kitFrustum, prism as kitPrism, tri as kitTri, quad as kitQuad, col as kitCol, UP as KIT_UP } from "../world/dessert/kit.js"; // T137
import { drumBreath, drumSquash } from "../logic/hubRides.js"; // T137: the spoke drums wobble like the hub's Jelly Bounce Drum
import { biscuitUVs } from "../world/dessert/biscuitTex.js"; // T139b: the baked biscuit pads (crumble tiles, spans, the moving slab)
import { sealMedallionGeo, sealBeamGeo, sealCrystalsGeo, SEAL_GEO } from "../world/dessert/sealGeo.js"; // T139b: the seal medallions
import { SEALS, litCount } from "../logic/seals.js";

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
// createSealGlow(scene, defs, { ring }) -> { update(state, t), dispose() }   T139 / T139b: the seal look (Spoke 4; logic/seals.js): the candy
//   medallions (dark / lit, they sink when lit), the sparkle columns over the dark ones, the crystals round the lit ones, the gate's seal ring.
//   T139: looks "graham" / "span" (crumble tiles / collapse spans: they shake with their crumble state, def.sog), "pinwheel" (the pinwheel
//   pads), "biscuitSlab" (the moving slab), "archDoor" (the arch gate's doors: logic/movers.js gate) share the pad material too.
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

// ---- T138: the Spoke 3 Cupcake Cliffs pieces (pure geometry, kit format: flat facets, palette colours, closed solids drawn from outside;
// local frame: y = 0 the walking top, everything inside the w x d footprint, only sprinkles / wafer ridges up to 0.03 over the top) ----
// A closed band between two outlines at y0 (outline A) and y1 (outline B, same point count), alternating side colours (pleats), with a
// bottom (A) and a top (B) face: a pleated cup when B is wider.
function bandSolid(g, A, B, y0, y1, cols, top, bottom) {
  const n = A.length, cx = A.reduce((s, p) => s + p[0], 0) / n, cz = A.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, out = [(A[i][0] + A[j][0] + B[i][0] + B[j][0]) / 4 - cx, 0, (A[i][1] + A[j][1] + B[i][1] + B[j][1]) / 4 - cz];
    kitQuad(g, [A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]], cols[i % cols.length], out);
    if (top) kitTri(g, [cx, y1, cz], [B[i][0], y1, B[i][1]], [B[j][0], y1, B[j][1]], top, KIT_UP);
    if (bottom) kitTri(g, [cx, y0, cz], [A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], bottom, [0, -1, 0]);
  }
}
const SPRINKLES = ["lemon", "mint", "straw", "lav", "cherry", "pepW"];
function sprinkleTop(g, w, d, n, seed = 0) {
  for (let k = 0; k < n; k++) {
    const x = ((((k + seed) * 37) % 10) / 10 - 0.5) * (w - 0.9), z = ((((k + seed) * 61) % 10) / 10 - 0.5) * (d - 0.9), an = (k + seed) * 1.3;
    beam(g, [x - Math.cos(an) * 0.09, 0.014, z - Math.sin(an) * 0.09], [x + Math.cos(an) * 0.09, 0.014, z + Math.sin(an) * 0.09], 0.04, kitCol(SPRINKLES[(k + seed) % SPRINKLES.length]));
  }
}
/** T138: a moving wafer platform (look "wafer", the switchback crevasse): a rounded wafer slab, two cream filling layers in its sides, a grid of
 *  low wafer ridges on the top (0.02 m) and a frosting edge with short drips on the two long sides. */
export function waferPadData(w, d) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.3, a * 0.25, b * 0.25), out = (i) => roundRect(a - i, b - i, Math.max(0.05, rr - i));
  const layers = [[-0.55, -0.4, "waferB"], [-0.4, -0.33, "van"], [-0.33, -0.18, "waferB"], [-0.18, -0.11, "van"], [-0.11, 0, "waferL"]];
  layers.forEach(([y0, y1, c], k) => kitPrism(g, out(k % 2 ? 0.05 : 0.02), y0, y1, kitCol(c), kitCol(c), kitCol(c)));
  for (let k = 1; k < 4; k++) { // the wafer grid ridges (closed beams just over the top)
    const x = -a + (w * k) / 4, z = -b + (d * k) / 4;
    beam(g, [x, 0.012, -b + 0.25], [x, 0.012, b - 0.25], 0.05, kitCol("waferTan"));
    beam(g, [-a + 0.25, 0.012, z], [a - 0.25, 0.012, z], 0.05, kitCol("waferTan"));
  }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // pink frosting drips down the two long sides (thin closed sheets)
    const x0 = -a + 0.3 + ((w - 0.6) * k) / 4, x1 = x0 + (w - 0.6) / 4 * 0.7, z = s * (b + 0.012), o = [0, 0, s];
    const A = [x0, -0.02, z], B = [x1, -0.02, z], M = [(x0 + x1) / 2, -0.3 - 0.08 * (k % 2), z];
    kitTri(g, A, B, M, kitCol("straw"), o); kitTri(g, A, M, B, kitCol("straw"), o.map((v) => -v));
  }
  return kitData(g);
}
/** T138: a cupcake-liner turntable pad (look "liner", the wrapper cave): a pleated paper cup (16 stripes, pink / vanilla) narrowing down to a
 *  base, a frosting top flat at 0 with a soft rim and sprinkles, all inside the w x d footprint (a rounded square: the collision box). */
export function linerPadData(w, d) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.7, a * 0.5, b * 0.5), seg = 4;
  const rect = (i, s = 1) => roundRect((a - i) * s, (b - i) * s, Math.max(0.1, (rr - i) * s), seg);
  bandSolid(g, rect(0.02, 0.72), rect(0.02), -1.05, -0.24, ["straw", "van"].map(kitCol), kitCol("van"), kitCol("straw"));
  kitPrism(g, rect(0.06), -0.24, -0.1, kitCol("frost"), kitCol("frost"), kitCol("frost")); // the frosting rim
  kitPrism(g, rect(0.14), -0.1, 0, kitCol("meadow"), kitCol("meadow"), kitCol("meadow")); // the frosting top (pink)
  sprinkleTop(g, w, d, 6, 2);
  return kitData(g);
}
/** T138: the rising-and-falling cream lift (look "creamLift", the summit climb): a cocoa sponge slab with a vanilla cream layer and a pink
 *  frosting top (flat at 0), frosting drips round its rim, and a cream drip cone hanging under it (it reads as the thing to ride). */
export function creamLiftData(w, d) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.45, a * 0.3, b * 0.3), out = (i) => roundRect(a - i, b - i, Math.max(0.05, rr - i));
  kitPrism(g, out(0.04), -0.6, -0.26, kitCol("cocoa"), kitCol("cocoa"), kitCol("cocoaD"));
  kitPrism(g, out(0.02), -0.26, -0.16, kitCol("van"), kitCol("van"), kitCol("van"));
  kitPrism(g, out(0.02), -0.16, 0, kitCol("straw"), kitCol("straw"), kitCol("straw"));
  const R = out(0.02), n = R.length;
  for (let i = 0; i < n; i += 2) { // drips over the rim (thin closed sheets)
    const p = R[i], q = R[(i + 1) % n], o = [(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], ol = Math.hypot(o[0], o[2]) || 1, e = [o[0] / ol * 0.012, 0, o[2] / ol * 0.012];
    const A = [p[0] + e[0], -0.14, p[1] + e[2]], B = [q[0] + e[0], -0.14, q[1] + e[2]], M = [(p[0] + q[0]) / 2 + e[0], -0.42 - 0.1 * (i % 3), (p[1] + q[1]) / 2 + e[2]];
    kitTri(g, A, B, M, kitCol("straw"), o); kitTri(g, A, M, B, kitCol("straw"), o.map((v) => -v));
  }
  kitFrustum(g, 0, 0, Math.min(a, b) * 0.55, 0.02, -0.605, -0.6 - Math.min(1.0, 0.4 * Math.max(w, d)), 8, kitCol("van"), { top: kitCol("van"), bottom: kitCol("van"), rot: 22.5 }); // the hanging cream drip (a closed cone just under the slab)
  sprinkleTop(g, w, d, 5, 7);
  return kitData(g);
}
/** T138: a frosting drip sliding across a switchback ledge (roller look "drip"): a soft pink blob (length m along local x, the drip's width
 *  across its slide) with a white glaze cap and a short tail pointing back uphill (local -z), sitting on y = 0. A closed solid. */
export function dripBlobData(length, radius) {
  const g = kitGeo(), hx = length / 2, h = radius * 1.5;
  bandSolid(g, roundRect(hx, radius * 1.1, Math.min(hx, radius * 1.1) * 0.9, 3), roundRect(hx * 0.8, radius * 0.9, Math.min(hx * 0.8, radius * 0.9) * 0.9, 3), 0, h * 0.55, ["straw"].map(kitCol), null, kitCol("straw"));
  bandSolid(g, roundRect(hx * 0.8, radius * 0.9, Math.min(hx * 0.8, radius * 0.9) * 0.9, 3), roundRect(hx * 0.42, radius * 0.45, Math.min(hx * 0.42, radius * 0.45) * 0.9, 3), h * 0.55, h, ["frost"].map(kitCol), kitCol("frost"), null);
  const T = [[-hx * 0.5, 0.0, -radius * 0.6], [hx * 0.5, 0.0, -radius * 0.6], [0, 0.0, -radius * 2.6], [0, h * 0.42, -radius * 0.7]]; // the tail (a closed tetrahedron)
  const m = [0, 1, 2].map((k) => (T[0][k] + T[1][k] + T[2][k] + T[3][k]) / 4);
  for (const [p, q, r] of [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]) { const c = [0, 1, 2].map((k) => (T[p][k] + T[q][k] + T[r][k]) / 3 - m[k]); kitTri(g, T[p], T[q], T[r], kitCol("straw"), c); }
  return kitData(g);
}

// ---- T140: the Spoke 5 gumball (roller look "gumball", the patrol deck's lanes): a round gumball centred on its spin node (radius r), a white
// stripe ring through its rolling axis (local x) so the roll shows, a little white shine; kit format, palette colours, a closed solid ----
export const GUMBALL_COLS = ["cherry", "mint", "lemon"];
export function gumballData(r, colour = "cherry") {
  const g = kitGeo(), seg = 12, rings = 6, base = kitCol(colour), white = kitCol("pepW");
  const P = (i, k) => { const th = (Math.PI * i) / rings, ph = (2 * Math.PI * k) / seg; return [r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph)]; };
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k), m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
    const cc = Math.abs(m[2]) < r * 0.2 ? white : base; // the stripe ring in the local x-y plane (it turns as the ball rolls round local x)
    if (i === 0) kitTri(g, a, c, d, cc, m); else if (i === rings - 1) kitTri(g, a, b, c, cc, m); else kitQuad(g, a, b, c, d, cc, m);
  }
  return kitData(g);
}

const T138_PADS = { wafer: waferPadData, liner: linerPadData, creamLift: creamLiftData }; // T138: drawn with the shared pad material (glossy sugar)

// ---- T139: the Spoke 4 Crumbly Biscuit Ruins pieces (the same rules: kit format, palette colours, closed solids drawn from outside, the walking
// top flat at y = 0 inside the w x d footprint; dock holes / sprinkles only up to 0.03 over it) ----
// T139b: a baked biscuit block top: the sides of `out(0)` from y0 up to -drop, a toasted bevel ring (out(0) at -drop up to out(inset) at 0,
// darker), the flat top over out(inset) at y = 0 (the walking height) and the bottom at y0: one closed solid. out(i) = the outline inset by i
// (the same vertex count for every i). uvs: biscuitUVs in the piece's own frame (holes in neat rows along its edges).
function biscuitBlock(g, out, y0, cSide, cTop, cEdge, inset = 0.1, drop = 0.022) {
  const O = out(0), I = out(inset), n = O.length, cx = O.reduce((s, p) => s + p[0], 0) / n, cz = O.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const a = O[i], b = O[(i + 1) % n], ai = I[i], bi = I[(i + 1) % n], o = [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz];
    kitQuad(g, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], -drop, b[1]], [a[0], -drop, a[1]], cSide, o);
    kitQuad(g, [a[0], -drop, a[1]], [b[0], -drop, b[1]], [bi[0], 0, bi[1]], [ai[0], 0, ai[1]], cEdge, [o[0] * drop, inset, o[2] * drop]);
    kitTri(g, [cx, 0, cz], [ai[0], 0, ai[1]], [bi[0], 0, bi[1]], cTop, KIT_UP);
    kitTri(g, [cx, y0, cz], [a[0], y0, a[1]], [b[0], y0, b[1]], cSide, [0, -1, 0]);
  }
}
const withUVs = (g) => ({ ...kitData(biscuitUVs(g)), uvs: g.uvs }); // (local frame: the piece's own axes)
/** T139: a graham crumble tile (look "graham", a crumble mover: logic/soggy.js CRUMBLE): a rounded graham-cracker slab, a dark seam in its
 *  side, a crack. T139b: baked biscuit (matSpokeBiscuit: its uvs in the tile's frame, the docker holes in the texture), a toasted bevel. */
export function grahamTileData(w, d, h = 0.6) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.22, a * 0.2, b * 0.2), out = (i) => roundRect(a - i, b - i, Math.max(0.04, rr - i));
  kitPrism(g, out(0.06), -h, -0.4, kitCol("grahamD"), kitCol("graham"), kitCol("grahamD"));
  kitPrism(g, out(0.03), -0.4, -0.34, kitCol("grahamD"), kitCol("grahamD"), kitCol("grahamD"));
  biscuitBlock(g, out, -0.34, kitCol("graham"), kitCol("graham"), kitCol("grahamD"));
  const dk = kitCol("grahamD");
  beam(g, [-a * 0.55, 0.004, b * 0.15], [-a * 0.1, 0.004, b * 0.5], 0.025, dk); beam(g, [-a * 0.1, 0.004, b * 0.5], [a * 0.2, 0.004, b * 0.62], 0.025, dk); // a crack
  return withUVs(g);
}
/** T139: a broken bridge span of the collapse run (look "span", a crumble mover): a thick graham slab, a jagged graham wedge hanging under it
 *  (it reads as a piece broken out of a bridge). T139b: baked biscuit all through (a toasted band where the icing was, a toasted bevel). */
export function spanData(w, d, h = 0.7) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.25, a * 0.2, b * 0.2), out = (i) => roundRect(a - i, b - i, Math.max(0.04, rr - i));
  kitPrism(g, out(0.05), -h, -0.26, kitCol("grahamD"), kitCol("biscuit"), kitCol("grahamD"));
  kitPrism(g, out(0.02), -0.26, -0.1, kitCol("grahamD"), kitCol("grahamD"), kitCol("grahamD")); // the toasted band
  biscuitBlock(g, out, -0.1, kitCol("graham"), kitCol("graham"), kitCol("grahamD"));
  kitFrustum(g, 0, 0, Math.min(a, b) * 0.7, 0.05, -h - 0.005, -h - 1.1, 5, kitCol("grahamD"), { top: kitCol("grahamD"), bottom: kitCol("grahamD"), rot: 15 }); // the broken wedge under it
  return withUVs(g);
}
/** T139: a peppermint pinwheel pad (look "pinwheel", an orbit mover round the pinwheel post): a rounded-square peppermint candy, its top a
 *  red / white swirl (a fan of wedges, flat at 0), striped sides, a white underside. */
export function pinwheelPadData(w, d) {
  const g = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.5, a * 0.42, b * 0.42), R = roundRect(a - 0.01, b - 0.01, rr, 4), n = R.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, P = R[i], Q = R[j], o = [(P[0] + Q[0]) / 2, 0, (P[1] + Q[1]) / 2];
    kitQuad(g, [P[0], -0.5, P[1]], [Q[0], -0.5, Q[1]], [Q[0], 0, Q[1]], [P[0], 0, P[1]], kitCol(i % 2 ? "pepR" : "pepW"), o);
    const sw = (k) => Math.floor(((Math.atan2(R[k][1], R[k][0]) + Math.PI) / (2 * Math.PI)) * 12 + 0.5) % 2; // the swirl's wedges (12)
    kitTri(g, [0, 0, 0], [P[0], 0, P[1]], [Q[0], 0, Q[1]], kitCol(sw(i) ? "pepR" : "pepW"), KIT_UP);
    kitTri(g, [0, -0.5, 0], [P[0], -0.5, P[1]], [Q[0], -0.5, Q[1]], kitCol("pepW"), [0, -1, 0]);
  }
  return kitData(g);
}
/** T139: the moving biscuit slab (look "biscuitSlab", courtyard challenge 3): a sandwich biscuit (two golden biscuit layers, a cream filling
 *  between them, a little inset), sprinkles on its top. T139b: biscuitSlabParts -> { biscuit (the two layers: baked biscuit, uvs, a
 *  toasted bevel), cream (the filling and the sprinkles: the glossy pad material) }; biscuitSlabData = both in one (the tests). */
export function biscuitSlabParts(w, d) {
  const g = kitGeo(), c = kitGeo(), a = w / 2, b = d / 2, rr = Math.min(0.35, a * 0.25, b * 0.25), out = (i) => roundRect(a - i, b - i, Math.max(0.05, rr - i));
  kitPrism(g, out(0.02), -0.6, -0.36, kitCol("waffle2"), kitCol("waffle"), kitCol("waffle2"));
  kitPrism(c, out(0.12), -0.36, -0.24, kitCol("frost"), kitCol("frost"), kitCol("frost"));
  biscuitBlock(g, out, -0.24, kitCol("waffle"), kitCol("waffle"), kitCol("waffle2"));
  sprinkleTop(c, w, d, 7, 3);
  return { biscuit: withUVs(g), cream: kitData(c) };
}
export function biscuitSlabData(w, d) {
  const { biscuit, cream } = biscuitSlabParts(w, d), k = biscuit.positions.length / 3;
  return { positions: [...biscuit.positions, ...cream.positions], normals: [...biscuit.normals, ...cream.normals], colors: [...biscuit.colors, ...cream.colors], indices: [...biscuit.indices, ...cream.indices.map((i) => i + k)] };
}
/** T139: an arch-gate door slab (look "archDoor", a `gate` mover: logic/movers.js; the seals open it), local frame: y = 0 its top, down to
 *  -h; w along local x, d thick: graham slab bands, an icing cap with drips, half of the purple seal ring on both faces at its inner edge
 *  (local x = inner * w / 2: the two halves meet in the middle when the gate is shut). */
export const SEAL_HEX = { base: "#9B5DE5", light: "#C9B6F0" };
export function archDoorData(w, h, d, inner = -1) {
  const g = kitGeo(), a = w / 2, b = d / 2, rect = [[-a, -b], [a, -b], [a, b], [-a, b]], hx = (hex) => Color3.FromHexString(hex), sc = (c) => [c.r, c.g, c.b];
  let y = -h, k = 0;
  while (y < -0.3 - 1e-6) { const y1 = Math.min(-0.3, y + (k % 2 ? 0.18 : 1.1)); kitPrism(g, rect, y, y1, kitCol("grahamD"), kitCol(k % 2 ? "grahamD" : k % 4 === 2 ? "biscuit" : "graham"), kitCol("grahamD")); y = y1; k++; }
  kitPrism(g, rect, -0.3, 0, kitCol("frost"), kitCol("frost"), kitCol("frost"));
  const cx = inner * a, cy = -h * 0.55, R0 = 0.55, R1 = 0.95, ns = 6;
  for (const f of [1, -1]) for (let s2 = 0; s2 < ns; s2++) { // the seal's half ring: closed little blocks just out of each face
    const t0 = (s2 / ns) * Math.PI, t1 = ((s2 + 0.9) / ns) * Math.PI, sgn = -inner, P = (r, t) => [cx + sgn * Math.sin(t) * r, cy + Math.cos(t) * r];
    const A = P(R0, t0), B = P(R1, t0), C2 = P(R1, t1), D = P(R0, t1), z0 = f * b, z1 = f * (b + 0.03), c = sc(hx(s2 % 2 ? SEAL_HEX.light : SEAL_HEX.base));
    const q = (p, z) => [p[0], p[1], z];
    kitQuad(g, q(A, z1), q(B, z1), q(C2, z1), q(D, z1), c, [0, 0, f]);
    const tan = (t) => [sgn * Math.cos(t), -Math.sin(t), 0], rad = (t) => [sgn * Math.sin(t), Math.cos(t), 0], tm = (t0 + t1) / 2;
    kitQuad(g, q(A, z0), q(B, z0), q(B, z1), q(A, z1), c, tan(t0).map((v) => -v)); // the block's end at t0
    kitQuad(g, q(D, z0), q(C2, z0), q(C2, z1), q(D, z1), c, tan(t1)); // its end at t1
    kitQuad(g, q(A, z0), q(D, z0), q(D, z1), q(A, z1), c, rad(tm).map((v) => -v)); // the inner arc
    kitQuad(g, q(B, z0), q(C2, z0), q(C2, z1), q(B, z1), c, rad(tm)); // the outer arc
    kitQuad(g, q(A, z0), q(B, z0), q(C2, z0), q(D, z0), c, [0, 0, -f]);
  }
  return kitData(g);
}
const T139_PADS = { graham: (def) => grahamTileData(def.w, def.d, def.h || 0.6), span: (def) => spanData(def.w, def.d, def.h || 0.7), pinwheel: (def) => pinwheelPadData(def.w, def.d), biscuitSlab: (def) => biscuitSlabData(def.w, def.d), archDoor: (def) => archDoorData(def.w, def.h, def.d, -(def.door || 1)) }; // T139: drawn with the shared pad material
// T139b: the baked biscuit pads: drawn with the spoke look's one biscuit material (matSpokeBiscuit, made by world/dessert/spokeDecor.js with
// the stage, before these; never cloned, never disposed here); the moving slab's cream filling stays on the pad material
const BISCUIT_PADS = { graham: (def) => ({ biscuit: grahamTileData(def.w, def.d, def.h || 0.6) }), span: (def) => ({ biscuit: spanData(def.w, def.d, def.h || 0.7) }), biscuitSlab: (def) => biscuitSlabParts(def.w, def.d) };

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
      naturalMaterial(liftMat); shadowDecorCaster(slab); shadowReceiver(slab); // T143: the stage's self-light, casts (under the stage's decor-caster cap) and receives the near shadow
      return { def, root, mat: null, meshes: [slab], nodes: [], glow: true };
    }
    const biscuitMat = BISCUIT_PADS[def.look] ? scene.getMaterialByName("matSpokeBiscuit") : null;
    const mkPad = (name, g, mat) => { const m = new Mesh(name, scene), vd = new VertexData(); vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals; if (g.uvs) vd.uvs = g.uvs; vd.applyToMesh(m); m.parent = root; m.material = mat; m.metadata = { track: true }; shadowCaster(m); shadowReceiver(m); naturalMaterial(mat); return m; }; // (T143: receives too)
    if (biscuitMat) { // T139b: a baked biscuit pad (+ the slab's cream on the pad material)
      const parts = BISCUIT_PADS[def.look](def), meshes = [mkPad(`mover-${i}-${def.look}`, parts.biscuit, biscuitMat)];
      if (parts.cream) {
        if (!padMat) { padMat = new StandardMaterial("mallow-pad-mat", scene); padMat.diffuseColor = Color3.White(); padMat.emissiveColor = new Color3(0.5, 0.5, 0.5); padMat.specularColor = new Color3(0.26, 0.22, 0.24); padMat.specularPower = 9; seeThrough(padMat); }
        meshes.push(mkPad(`mover-${i}-${def.look}-cream`, parts.cream, padMat));
      }
      return { def, root, mat: null, meshes, nodes: [], orbit: false };
    }
    if (def.look === "mallow" || def.look === "coneCap" || T138_PADS[def.look] || T139_PADS[def.look]) { // T137: a Spoke 2 marshmallow island / a cone-cap turntable pad (T138: the Spoke 3 wafer platform, liner pads, cream lift; T139: the Spoke 4 crumble tiles, spans, pinwheel pads, biscuit slab, gate doors)
      if (!padMat) {
        padMat = new StandardMaterial("mallow-pad-mat", scene); // the glossy sugar look (like matSpokeSugar: broad soft sheen, no hard dot)
        padMat.diffuseColor = Color3.White(); padMat.emissiveColor = new Color3(0.5, 0.5, 0.5);
        padMat.specularColor = new Color3(0.26, 0.22, 0.24); padMat.specularPower = 9;
        seeThrough(padMat);
      }
      const g = T139_PADS[def.look] ? T139_PADS[def.look](def) : T138_PADS[def.look] ? T138_PADS[def.look](def.w, def.d) : def.look === "mallow" ? mallowPadData(def.w, def.d, def.drifting ? "drift" : "bob") : coneCapData(def.w, def.orbit ? def.orbit.r : 2);
      const pad = new Mesh(`mover-${i}-${def.look}`, scene);
      const vd = new VertexData();
      vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
      vd.applyToMesh(pad);
      pad.parent = root;
      pad.material = padMat;
      pad.metadata = { track: true }; // the blob shadow lands on it
      shadowCaster(pad);
      shadowReceiver(pad); naturalMaterial(padMat); // T143: her shadow on the pad (the blob fades there), the stage's self-light
      return { def, root, mat: null, meshes: [pad], nodes: [], orbit: !!def.orbit && def.look === "coneCap" }; // (T138: a liner pad keeps its yaw, like its collision box)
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
      shadowDecorCaster(log); shadowReceiver(log); naturalMaterial(logMat); // T143: a drifting candy log casts (under the stage's decor-caster cap) and receives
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
    if (liftMat) { const e = (LIFT_GLOW.base + LIFT_GLOW.amp * (0.5 + 0.5 * Math.sin(t * LIFT_GLOW.rate))) * NATURAL.selfLight; liftMat.emissiveColor.set(e * 0.92, e * 0.95, e); } // T136d: a soft glow pulse (T143: x the stage's self-light)
    for (const it of items) {
      const p = platformAt(it.def, t);
      it.root.position.set(p.x, p.y, p.z);
      if (it.orbit) it.root.rotation.y = orbitAngle(it.def, t) + Math.PI; // T137: the pad's arm points at the pivot
      if (it.spin) { // T136b: the log rolls as it drifts (local x = the drift direction)
        const dist = platformProgress(it.def, t) * Math.hypot(it.def.to.x - it.def.from.x, it.def.to.z - it.def.from.z);
        it.spin.rotation.z = -dist / (it.def.radius || 0.36);
      }
      const sog = it.def.sog;
      if (sog && !it.dry) { // T139: a crumble tile / span shakes before it drops (logic/soggy.js CRUMBLE; the shared pad material: no colour change)
        const sh = sog.shake || 0;
        it.root.position.x += Math.sin(t * 41) * sh;
        it.root.position.z += Math.cos(t * 33) * sh * 0.7;
        it.root.rotation.x = Math.sin(t * 27) * sh * 1.2;
        it.root.rotation.z = Math.cos(t * 21) * sh * 1.2;
      }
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

// T139 / T139b: the seal look of Spoke 4's courtyard (the seal state is logic/seals.js; the pedestals are decor, world/dessert/sealGeo.js).
// Per seal: its candy medallion (dark: muted dusky purple, the rune dim, a glossy candy material; lit: bright, glowing) on the medallion
// disc's top, the soft purple sparkle column over it while it is dark (findable from the courtyard's entrance), and when lit: the medallion
// sinks SEALS.sink m (the collision follows: main.js sealWorldPieces) and sugar crystals float slowly round it. The gate's seal ring: 3 small
// medallions in the plaque over the arch (sealRingSpots), the k-th lights when k + 1 seals are lit (the progress; no counter on screen).
// Two shared materials, made here at load before the shader warm-up, the light plugin at creation, never cloned: "seal-candy-mat" (the dark
// medallions: vertex colours, a soft sugar gloss) and "seal-glow-mat" (the lit parts, the columns, the crystals: nearly all emissive).
// defs = logic/seals.js sealDefs(stage.pieces); opts.ring = sealRingSpots(json.ruins.gate) or null. update(state, t): state = createSeals'.
const SINK_TIME = 0.3; // s: the medallion eases down when it lights
export function createSealGlow(scene, defs, opts = {}) {
  if (!defs || !defs.length) return { update() {}, dispose() {}, meshes: [] };
  const glow = new StandardMaterial("seal-glow-mat", scene);
  glow.diffuseColor = Color3.White(); glow.emissiveColor = new Color3(0.95, 0.95, 0.95); glow.specularColor = Color3.Black();
  seeThrough(glow);
  const candy = new StandardMaterial("seal-candy-mat", scene); // boiled candy: a soft broad gloss, a little self-light so the purple reads at dusk
  candy.diffuseColor = Color3.White(); candy.emissiveColor = new Color3(0.42, 0.42, 0.42); candy.specularColor = new Color3(0.42, 0.38, 0.48); candy.specularPower = 16;
  seeThrough(candy);
  naturalMaterial(candy); // T143: the stage's self-light (the glow stays lit)
  const all = [];
  const mk = (name, gd, parent, mat, recv = false) => { const m = new Mesh(name, scene), vd = new VertexData(); vd.positions = gd.positions; vd.colors = gd.colors; vd.indices = gd.indices; vd.normals = gd.normals; vd.applyToMesh(m); m.parent = parent; m.material = mat; m.isPickable = false; if (recv) { shadowReceiver(m); m.metadata = { track: true }; } all.push(m); return m; };
  const medDark = sealMedallionGeo({ lit: false }), medLit = sealMedallionGeo({ lit: true }), beamG = sealBeamGeo(), crysG = sealCrystalsGeo(1.7);
  const items = defs.map((def, i) => {
    const root = new TransformNode(`seal-${i}`, scene), med = new TransformNode(`seal-${i}-med`, scene), spin = new TransformNode(`seal-${i}-gems`, scene), beamN = new TransformNode(`seal-${i}-beam`, scene);
    root.position.set(def.x, def.top, def.z); med.parent = root; spin.parent = root; beamN.parent = root;
    const dark = mk(`seal-${i}-dark`, medDark, med, candy, true), lit = mk(`seal-${i}-lit`, medLit, med, glow, true);
    const beam = mk(`seal-${i}-column`, beamG, beamN, glow), gems = mk(`seal-${i}-crystals`, crysG, spin, glow);
    lit.setEnabled(false); gems.setEnabled(false);
    return { def, root, med, spin, beamN, dark, lit, beam, gems, on: false, t0: null };
  });
  const ringS = SEAL_GEO.ring.scale, ringDark = sealMedallionGeo({ lit: false, scale: ringS }), ringLit = sealMedallionGeo({ lit: true, scale: ringS });
  const ring = (opts.ring || []).map((sp, k) => { // (local +y = the medallion's face; turned to look out of the arch toward the courtyard)
    const node = new TransformNode(`seal-ring-${k}`, scene);
    node.position.set(sp.x, sp.y, sp.z); node.rotation.set(Math.PI / 2, sp.yaw, 0);
    const dark = mk(`seal-ring-${k}-dark`, ringDark, node, candy), lit = mk(`seal-ring-${k}-lit`, ringLit, node, glow);
    lit.setEnabled(false);
    return { node, dark, lit, on: false };
  });
  return {
    meshes: all,
    /** Shows the seals' state (state = logic/seals.js createSeals' state, t = game time). */
    update(state, t) {
      for (const it of items) {
        const s = state && state.list.find((q) => q.i === it.def.i), on = !!(s && s.lit);
        if (on !== it.on) { it.on = on; it.dark.setEnabled(!on); it.lit.setEnabled(on); it.beam.setEnabled(!on); it.gems.setEnabled(on); it.t0 = on ? t : null; if (!on) it.med.position.y = 0; }
        if (on) {
          const k = Math.min(1, Math.max(0, (t - it.t0) / SINK_TIME)), e = k * k * (3 - 2 * k);
          it.med.position.y = -SEALS.sink * e;
          it.spin.rotation.y = t * 0.6 + it.def.i;
          it.spin.position.y = 0.12 * Math.sin(t * 2.1 + it.def.i);
        } else it.beamN.rotation.y = t * 0.5 + it.def.i * 2;
      }
      const n = state ? litCount(state) : 0;
      ring.forEach((r, k) => { const on = k < n; if (on !== r.on) { r.on = on; r.dark.setEnabled(!on); r.lit.setEnabled(on); } });
    },
    dispose() { for (const m of all) m.dispose(); for (const it of items) { it.spin.dispose(); it.beamN.dispose(); it.med.dispose(); it.root.dispose(); } for (const r of ring) r.node.dispose(); glow.dispose(); candy.dispose(); },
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
    if (!/-chev$/.test(name)) { shadowCaster(m); shadowReceiver(m); } // (the floating chevrons cast no shadow: their spiky shadow read as dirt; T143: the drum receives)
    return m;
  };
  naturalMaterial(mat); // T143: the stage's self-light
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
    const biscuit = def.look === "biscuit", drip = def.look === "drip"; // T138: a frosting drip (Spoke 3 switchbacks): a soft blob that slides, no roll
    const gum = def.look === "gumball"; // T140: a Spoke 5 gumball (it rolls across the patrol deck)
    const mat = new StandardMaterial(`roller-${i}-bark`, scene); // own material: the warning glow pulses per log
    if (!biscuit && !drip && !gum) mat.diffuseTexture = wood.tex;
    mat.diffuseColor = drip || gum ? new Color3(0.7, 0.7, 0.7) : biscuit ? new Color3(0.62, 0.62, 0.62) : new Color3(0.45, 0.45, 0.45);
    if (gum) { mat.specularColor = new Color3(0.22, 0.2, 0.2); mat.specularPower = 10; } // (soft sugar gloss, set before the first render)
    mat.emissiveColor = glow;
    if (!gum) mat.specularColor = Color3.Black();
    seeThrough(mat);
    const log = new Mesh(`roller-${i}-log`, scene);
    const vd = new VertexData();
    if (gum) {
      const g = gumballData(def.radius, GUMBALL_COLS[(def.lane || 0) % GUMBALL_COLS.length]);
      vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
    } else if (drip) {
      const g = dripBlobData(def.length, def.radius);
      vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
    } else if (biscuit) {
      const g = flipWinding(candyLogData(def.radius, def.length, BISCUIT.band, BISCUIT.cream)); // (drawn from outside: see flipWinding)
      vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
    } else {
      const lg = logGeometry(def.radius, def.length, logTint, wood.mean);
      vd.positions = lg.p; vd.normals = lg.n; vd.colors = lg.c; vd.uvs = lg.uv;
      vd.indices = Array.from({ length: lg.p.length / 3 }, (_, k) => k);
    }
    vd.applyToMesh(log);
    log.parent = spin;
    if (drip) log.position.y = -def.radius; // T138: the blob sits on the ledge (dripBlobData: y = 0 its foot; the spin node is radius m up)
    else if (gum) { /* a ball: no turn (it rolls round local x like a log) */ }
    else if (biscuit) log.rotation.y = Math.PI / 2; // (candyLogData runs along local z) axis across the lane (local x)
    else log.rotation.z = Math.PI / 2; // axis across the lane (local x)
    log.material = mat;
    const meshes = [log];
    if (!biscuit && !drip && !gum) { // A stripe along the bark so the rolling shows.
      const stripe = CreateBox(`roller-${i}-stripe`, { width: def.length - 0.2, height: 0.08, depth: 0.16 }, scene);
      stripe.parent = spin;
      stripe.position.y = def.radius - 0.02;
      stripe.material = flatMaterial(scene, theme.platform);
      meshes.push(stripe);
    }
    meshes.forEach((m) => { m.isPickable = false; shadowCaster(m); }); // T44: rolling logs cast a near shadow
    root.setEnabled(false);
    return { def, r, root, spin, mat, meshes, popT: 0, drip };
  });

  function draw(it) {
    const { def, r, root, spin, mat } = it;
    if (r.phase === "rest") { root.setEnabled(false); return; }
    root.setEnabled(true);
    root.position.set(r.x, r.y, r.z);
    spin.position.x = 0;
    spin.position.y = def.radius;
    root.scaling.setAll(1);
    if (it.drip) spin.scaling.setAll(1);
    mat.emissiveColor = glow;
    if (r.phase === "warn") {
      // Shake side to side, rock back and forth and glow brighter in pulses: "here it comes".
      spin.position.x = Math.sin(r.t * 38) * 0.06;
      spin.position.y = def.radius + Math.abs(Math.sin(r.t * 9)) * 0.08;
      spin.rotation.x = Math.sin(r.t * 14) * 0.25;
      mat.emissiveColor = Color3.Lerp(glow, bright, 0.5 + 0.5 * Math.sin(r.t * 12));
    } else if (r.phase === "roll") {
      if (it.drip) { spin.rotation.x = 0; spin.scaling.x = 1 + 0.06 * Math.sin(r.s * 5); spin.scaling.y = 1 - 0.06 * Math.sin(r.s * 5); } // T138: a drip slides and wobbles
      else spin.rotation.x = r.s / def.radius; // rolling toward local +z: the top moves forward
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

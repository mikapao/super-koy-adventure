import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";

// Mikoy: an original chibi magical girl, rebuilt from the owner's turnaround (team/art/mikoy-turnaround.jpg).
// Low-poly, flat-shaded facets, coloured per face (vertex colours), with code animation.
// createMikoy(scene, { pose }?) -> { root, setState(name), update(dt, speed01), meshes }
//   root     TransformNode at her feet, facing +Z. The caller positions it and sets rotation.y (yaw).
//   setState idle | run | sprint | jump | fall | shoot | hurt (unknown names are ignored).
//   update   dt in seconds; speed01 = horizontal speed / sprint speed (0..1), scales the run cycle.
//            Non-finite or negative dt / speed are treated as 0.
//   pose     optional state name: freezes that pose (for screenshots, ?pose=<state>); setState is ignored.
// About 1.15 m to the top of the hair (1.3 m to the bunny-ear tips), 4 materials, ~2.9k triangles.

export const MIKOY_STATES = ["idle", "run", "sprint", "jump", "fall", "shoot", "hurt"];

const C = {
  skin: "#f2d3b5",
  hair: "#3e4457",
  hairIn: "#30343f",  // inside of the hair curtain
  band: "#d9c3df",    // hairband + ears
  earIn: "#e6b4cf",
  dress: "#e9a6c4",
  trim: "#f2bdd4",    // sleeve cuffs
  under: "#cf8cad",   // skirt underside
  cape: "#8a63b0",
  capeIn: "#6c4c92",
  legs: "#5f73a3",
  shoe: "#5b72b8",
  strap: "#4a5d9e",
  stick: "#7a5236",
  eye: "#2b2730",
  mouth: "#7a3b3e",
  blush: "#ee9a9e",
  blushSoft: "#f0b8ac", // blush edge, halfway to the skin
  white: "#ffffff",   // glow meshes: the colour comes from the material
  gold: "#e0b340",
};
const HEAD_SCALE = 1; // owner 2026-12-02: match the reference exactly

const rgb = (hex) => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b]; };
const COL = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, rgb(v)]));

// Baked facet shading (model space) so the low-poly facets read from any side, also away from the sun.
// Mostly "lit from above", a little from her right, so the back is not much darker than the front (the game camera sees her back).

// ---- Geometry: every triangle gets its own 3 vertices, its face normal and one colour (flat shading) ----
function geo() { return { p: [], n: [], c: [] }; }

// Adds triangle a,b,c. If `expect` is given, the winding is flipped when needed so the normal points along it.
function tri(g, a, b, c, col, expect) {
  // Babylon's face normal (left-handed): cross(a - b, c - b)
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return; // degenerate (apex rings)
  nx /= len; ny /= len; nz /= len;
  if (expect && nx * expect[0] + ny * expect[1] + nz * expect[2] < 0) {
    [b, c] = [c, b];
    nx = -nx; ny = -ny; nz = -nz;
  }
  const s = 0.82 + 0.16 * ny + 0.08 * nx + 0.03 * nz;
  for (const v of [a, b, c]) {
    g.p.push(v[0], v[1], v[2]);
    g.n.push(nx, ny, nz);
    g.c.push(col[0] * s, col[1] * s, col[2] * s, 1);
  }
}

const sp = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n); // superellipse: n = 2 ellipse, n > 2 boxier
// Soft pleats/ruffles: radius r that swells and dips smoothly `count` times around (a lathe radius function).
const pleat = (r, amp, count, phase = 0) => (th) => r * (1 + amp * Math.cos(count * th + phase));

// Lathe around the Y axis. List outer surfaces top to bottom (that is what makes their normals face out).
// rings: [{ y, r | rx+rz, k?, wave?, a0?, a1?, c? }] (y/rx/rz may be fn(theta)).
// theta is measured from +Z (front) towards +X. o: { sides, n, rot, a0, a1 (partial arc), x, z, c,
// capStart, capEnd, capColor, capStartColor, loop (close the profile back to ring 0), closeEnds (cap the arc ends) }.
function lathe(g, rings, o) {
  const S = o.sides, n = o.n || 2;
  const arc = o.a1 != null;
  const cols = arc ? S + 1 : S;
  const ox = o.x || 0, oz = o.z || 0;
  const list = o.loop ? [...rings, rings[0]] : rings;
  const pts = list.map((r) => {
    const row = [];
    const a0 = r.a0 ?? o.a0 ?? 0, a1 = r.a1 ?? o.a1 ?? Math.PI * 2;
    for (let j = 0; j < cols; j++) {
      const th = (o.rot || 0) + a0 + ((a1 - a0) * j) / S;
      const val = (v) => (typeof v === "function" ? v(th, j) : v);
      const k = (r.k ?? 1) * (r.wave ? 1 + (j % 2 ? r.wave : -r.wave) : 1);
      const rx = val(r.rx ?? r.r) * k, rz = val(r.rz ?? r.r) * k;
      row.push([ox + rx * sp(Math.sin(th), n), val(r.y), oz + rz * sp(Math.cos(th), n)]);
    }
    return row;
  });
  const rad = (v) => Math.hypot(v[0] - ox, v[2] - oz);
  for (let i = 0; i < pts.length - 1; i++) {
    const col = COL[list[i].c || o.c];
    for (let j = 0; j < S; j++) {
      const j2 = (j + 1) % cols;
      const A = pts[i][j], B = pts[i][j2], Cc = pts[i + 1][j2], D = pts[i + 1][j];
      const cx = (A[0] + B[0] + Cc[0] + D[0]) / 4 - ox, cz = (A[2] + B[2] + Cc[2] + D[2]) / 4 - oz;
      const cl = Math.hypot(cx, cz) || 1;
      const dy = (Cc[1] + D[1] - A[1] - B[1]) / 2;
      const dr = (rad(Cc) + rad(D) - rad(A) - rad(B)) / 2;
      const e = [(cx / cl) * -dy, dr, (cz / cl) * -dy];
      tri(g, A, B, Cc, col, e);
      tri(g, A, Cc, D, col, e);
    }
  }
  const cap = (i, other) => {
    const row = pts[i];
    const cy = row.reduce((s, v) => s + v[1], 0) / row.length;
    const ctr = [ox, cy, oz];
    const e = [0, Math.sign(cy - pts[other][0][1]) || 1, 0];
    const col = COL[(i === 0 && o.capStartColor) || o.capColor || list[i].c || o.c];
    for (let j = 0; j < S; j++) tri(g, ctr, row[j], row[(j + 1) % cols], col, e);
  };
  if (o.capStart) cap(0, 1);
  if (o.capEnd) cap(pts.length - 1, pts.length - 2);
  if (arc && o.closeEnds) {
    for (const [j, sgn] of [[0, -1], [S, 1]]) {
      const th = (o.rot || 0) + (j === 0 ? (rings[0].a0 ?? o.a0) : (rings[0].a1 ?? o.a1));
      const e = [sgn * Math.cos(th), 0, -sgn * Math.sin(th)];
      const col = COL[o.c];
      for (let i = 1; i < pts.length - 2; i++) tri(g, pts[0][j], pts[i][j], pts[i + 1][j], col, e);
    }
  }
  return g;
}

// A flat shape in the XY plane (star-shaped around (cx, cy)), extruded from z0 to z1. bulge puffs the faces.
// o.frontOnly: only the +Z face (decals on the face: eyes, blush).
function plate(g, pts2, z0, z1, colName, o = {}) {
  const col = COL[colName];
  const cx = o.cx || 0, cy = o.cy || 0, b = o.bulge || 0;
  const F = [cx, cy, z1 + b], Bk = [cx, cy, z0 - b];
  for (let i = 0; i < pts2.length; i++) {
    const a = pts2[i], c = pts2[(i + 1) % pts2.length];
    tri(g, F, [a[0], a[1], z1], [c[0], c[1], z1], col, [0, 0, 1]);
    if (o.frontOnly) continue;
    tri(g, Bk, [a[0], a[1], z0], [c[0], c[1], z0], col, [0, 0, -1]);
    const e = [(a[0] + c[0]) / 2 - cx, (a[1] + c[1]) / 2 - cy, 0];
    tri(g, [a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], col, e);
    tri(g, [a[0], a[1], z0], [c[0], c[1], z1], [a[0], a[1], z1], col, e);
  }
  return g;
}
const ellipse = (rx, ry, k = 8, cy = 0) =>
  Array.from({ length: k }, (_, i) => [rx * Math.sin((i * Math.PI * 2) / k), cy + ry * Math.cos((i * Math.PI * 2) / k)]);
const starPts = (r) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 === 0 ? r : r * 0.45;
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });

// Re-builds a Babylon builder mesh (e.g. a tube) as flat facets in one colour, then disposes it.
function fromMesh(g, src, colName) {
  const p = src.getVerticesData(VertexBuffer.PositionKind), idx = src.getIndices();
  const v = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  for (let i = 0; i < idx.length; i += 3) tri(g, v(idx[i]), v(idx[i + 1]), v(idx[i + 2]), COL[colName]);
  src.dispose();
  return g;
}

export function createMikoy(scene, opts = {}) {
  // ---- Materials: colours come from the vertices; the material sets how much self-light each part gets ----
  const material = (name, emissive) => {
    const m = new StandardMaterial("mikoy-" + name, scene);
    m.diffuseColor = Color3.White();
    m.emissiveColor = new Color3(emissive, emissive, emissive);
    m.specularColor = Color3.Black();
    return m;
  };
  const mat = {
    cloth: material("cloth", 0.8),
    skin: material("skin", 0.85),
    hair: material("hair", 0.95), // dark hair needs more self-light to keep its facets readable
    glow: material("glow", 0),
  };
  const GOLD = Color3.FromHexString(C.gold);
  mat.glow.diffuseColor = GOLD.clone();
  mat.glow.emissiveColor = GOLD.scale(0.75);

  const meshes = [];
  const node = (name, parent, x = 0, y = 0, z = 0) => {
    const n = new TransformNode("mikoy-" + name, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    return n;
  };
  // Turns a geometry into a mesh under `parent` at (x, y, z).
  const build = (name, g, parent, material, x = 0, y = 0, z = 0) => {
    const m = new Mesh("mikoy-" + name, scene);
    const vd = new VertexData();
    vd.positions = g.p;
    vd.normals = g.n;
    vd.colors = g.c;
    vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
    vd.applyToMesh(m);
    m.parent = parent;
    m.position.set(x, y, z);
    m.material = material;
    m.isPickable = false;
    meshes.push(m);
    return m;
  };

  // ---- Skeleton ----
  const NECK_Y = 0.76;
  const root = new TransformNode("mikoy", scene);
  const body = node("body", root);                   // bob, lean, squash (pivot at the feet)
  const head = node("head", body, 0, NECK_Y, 0);     // pivot at the neck
  head.scaling.setAll(HEAD_SCALE);
  const HAIR_PIVOT = [0, 0.27, -0.03];               // in head space: back of the crown
  const hairSway = node("hairSway", head, ...HAIR_PIVOT);
  const CAPE_PIVOT = [0, 0.76, -0.06];               // in body space: back of the neck
  const cape = node("cape", body, ...CAPE_PIVOT);
  const legL = node("legL", body, -0.075, 0.34, 0);
  const legR = node("legR", body, 0.075, 0.34, 0);
  const armL = node("armL", body, -0.15, 0.715, 0);
  const armR = node("armR", body, 0.15, 0.715, 0);   // her right hand (+X when facing +Z) holds the wand

  // ---- Body: bodice, two-tier ruffled skirt, collar ----
  const bodyCloth = geo();
  lathe(bodyCloth, [
    { y: 0.765, rx: 0.045, rz: 0.04 },
    { y: 0.748, rx: 0.075, rz: 0.062 },
    { y: 0.72, rx: 0.118, rz: 0.086 },
    { y: 0.66, rx: 0.12, rz: 0.088 },
    { y: 0.56, rx: 0.106, rz: 0.082 },
    { y: 0.5, rx: 0.106, rz: 0.082 },
  ], { sides: 12, n: 2.4, rot: Math.PI / 12, c: "dress", capStart: true, capEnd: true });
  // Upper tier: soft pleats that open into a gently scalloped hem (40 sides, 10 pleats, 4 facets each)
  const SK = 40, PL = 10;
  lathe(bodyCloth, [
    { y: 0.565, rx: 0.112, rz: 0.088 },
    { y: 0.525, rx: pleat(0.15, 0.015, PL), rz: pleat(0.13, 0.015, PL) },
    { y: 0.455, rx: pleat(0.19, 0.03, PL), rz: pleat(0.175, 0.03, PL) },
    { y: 0.403, rx: pleat(0.222, 0.042, PL), rz: pleat(0.207, 0.042, PL) },
  ], { sides: SK, c: "dress", capStart: true });
  // Lower tier: pleats offset half a pleat from the upper tier
  lathe(bodyCloth, [
    { y: 0.47, rx: pleat(0.16, 0.015, PL, Math.PI), rz: pleat(0.15, 0.015, PL, Math.PI) },
    { y: 0.37, rx: pleat(0.222, 0.03, PL, Math.PI), rz: pleat(0.212, 0.03, PL, Math.PI) },
    { y: 0.315, rx: pleat(0.25, 0.042, PL, Math.PI), rz: pleat(0.24, 0.042, PL, Math.PI) },
  ], { sides: SK, c: "dress", capEnd: true, capColor: "under" });
  // Cape collar around the neck, open at the front
  lathe(bodyCloth, [
    { y: 0.79, rx: 0.06, rz: 0.055 },
    { y: 0.738, rx: 0.145, rz: 0.12 },
    { y: 0.73, rx: 0.115, rz: 0.092 },
  ], { sides: 10, a0: 0.6, a1: Math.PI * 2 - 0.6, loop: true, closeEnds: true, c: "cape" });
  build("bodyCloth", bodyCloth, body, mat.cloth);
  build("neck", lathe(geo(), [{ y: 0.79, r: 0.038 }, { y: 0.73, r: 0.042 }], { sides: 6, c: "skin" }), body, mat.skin);
  // Small star brooch at the collar
  const gem = build("gem", plate(geo(), starPts(0.022), -0.006, 0.006, "white", { bulge: 0.006 }), body, mat.glow, 0, 0.735, 0.09);
  gem.rotation.x = -0.25;

  // ---- Cape: purple shell behind the arms, flaring out below the skirt; swings from the neck ----
  const capeRings = [
    { y: 0.775, rx: 0.095, rz: 0.08, a0: 2.2, a1: 4.08 },
    { y: 0.7, rx: 0.15, rz: 0.12, a0: 2.15, a1: 4.13 },
    { y: 0.56, rx: 0.2, rz: 0.15, a0: 1.95, a1: 4.33 },
    { y: 0.4, rx: 0.255, rz: 0.205, a0: 1.82, a1: 4.46 },
    { y: 0.29, rx: pleat(0.3, 0.025, 8), rz: pleat(0.255, 0.025, 8), a0: 1.72, a1: 4.56 },
  ];
  const inset = (v) => (typeof v === "function" ? (th) => v(th) - 0.012 : v - 0.012);
  const capeG = geo();
  lathe(capeG, [
    ...capeRings.map((r) => ({ ...r, c: "cape" })),
    ...capeRings.slice().reverse().map((r) => ({ ...r, rx: inset(r.rx), rz: inset(r.rz), c: "capeIn" })),
  ], { sides: 13, a0: 2.2, a1: 4.08, loop: true, closeEnds: true, c: "cape" });
  build("cape", capeG, cape, mat.cloth, -CAPE_PIVOT[0], -CAPE_PIVOT[1], -CAPE_PIVOT[2]);

  // ---- Legs: leggings, ankle, Mary-Jane shoe with a strap ----
  for (const leg of [legL, legR]) {
    const cloth = geo();
    lathe(cloth, [{ y: 0.02, r: 0.044 }, { y: -0.25, r: 0.039 }], { sides: 6, n: 2.6, rot: Math.PI / 6, c: "legs", capEnd: true });
    lathe(cloth, [
      { y: -0.28, rx: 0.044, rz: 0.075 },
      { y: -0.31, rx: 0.055, rz: 0.096 },
      { y: -0.333, rx: 0.054, rz: 0.094 },
      { y: -0.34, rx: 0.048, rz: 0.086 },
    ], { sides: 12, n: 2.3, rot: Math.PI / 12, z: 0.022, c: "shoe", capStart: true, capEnd: true, capColor: "shoe" });
    // the top of the foot shows skin (open shoe), with a strap across
    lathe(cloth, [{ y: -0.2775, rx: 0.034, rz: 0.05 }, { y: -0.2805, rx: 0.039, rz: 0.058 }], { sides: 12, n: 2.3, rot: Math.PI / 12, z: 0.035, c: "skin", capStart: true });
    plate(cloth, [[-0.047, -0.284], [0.047, -0.284], [0.047, -0.271], [-0.047, -0.271]], 0.03, 0.05, "strap", { cy: -0.2775 });
    build("leg", cloth, leg, mat.cloth);
    build("ankle", lathe(geo(), [{ y: -0.245, r: 0.034 }, { y: -0.282, r: 0.032 }], { sides: 6, c: "skin" }), leg, mat.skin);
  }

  // ---- Arms: puffy pleated sleeve with a frilled cuff, blocky arm, mitten hand ----
  const hands = [];
  for (const arm of [armL, armR]) {
    build("sleeve", lathe(geo(), [
      { y: 0.045, r: 0.03 },
      { y: 0.034, r: pleat(0.05, 0.03, 7) },
      { y: 0.012, r: pleat(0.064, 0.05, 7) },
      { y: -0.022, r: pleat(0.069, 0.05, 7) },
      { y: -0.05, r: pleat(0.06, 0.03, 7) },
      { y: -0.062, r: 0.054, c: "trim" },
      { y: -0.084, r: pleat(0.05, 0.06, 7, Math.PI), c: "trim" },
    ], { sides: 14, c: "dress", capStart: true, capEnd: true, capColor: "trim" }), arm, mat.cloth);
    build("arm", lathe(geo(), [{ y: -0.06, rx: 0.03, rz: 0.029 }, { y: -0.2, rx: 0.028, rz: 0.027 }], { sides: 6, n: 3, rot: Math.PI / 6, c: "skin", capEnd: true }), arm, mat.skin);
    hands.push(build("hand", lathe(geo(), [
      { y: 0.028, rx: 0.029, rz: 0.025 },
      { y: 0.0, rx: 0.034, rz: 0.028 },
      { y: -0.032, rx: 0.026, rz: 0.021 },
    ], { sides: 6, n: 3, rot: Math.PI / 6, c: "skin", capStart: true, capEnd: true }), arm, mat.skin, 0, -0.225, 0));
  }
  // Wand in the right hand: brown stick with a gold star. wand.rotation.x aims it (animated).
  const wand = node("wand", armR, 0, -0.225, 0.0);
  wand.rotation.z = -0.3; // fixed outward tilt; rotation.x is animated
  build("wandStick", lathe(geo(), [{ y: 0.19, r: 0.0095 }, { y: -0.035, r: 0.011 }], { sides: 6, c: "stick", capStart: true, capEnd: true }), wand, mat.cloth);
  const wandStar = build("wandStar", plate(geo(), starPts(0.062), -0.012, 0.012, "white", { bulge: 0.012 }), wand, mat.glow, 0, 0.235, 0);
  wandStar.rotation.y = 0.75; // turned towards her side, so the star shows its face in the side views too (as in the reference)

  // ---- Head (head space: y from the neck pivot, before HEAD_SCALE) ----
  const HEAD_RINGS = [
    { y: 0.008, rx: 0.09, rz: 0.112 },
    { y: 0.045, rx: 0.128, rz: 0.124 },
    { y: 0.085, rx: 0.143, rz: 0.128 },
    { y: 0.165, rx: 0.148, rz: 0.132 },
    { y: 0.25, rx: 0.14, rz: 0.125 },
    { y: 0.31, rx: 0.09, rz: 0.085 },
  ];
  const HEAD_N = 2.6, HEAD_SIDES = 10, HEAD_ROT = Math.PI / 10; // flat front facet
  build("headSkin", lathe(geo(), HEAD_RINGS.slice().reverse(), { sides: HEAD_SIDES, n: HEAD_N, rot: HEAD_ROT, c: "skin", capStart: true, capEnd: true }), head, mat.skin);
  // Point on the head surface (vertex ring) at angle th and height y, for placing face parts on a facet.
  const ringAt = (y) => {
    for (let i = 0; i < HEAD_RINGS.length - 1; i++) {
      const a = HEAD_RINGS[i], b = HEAD_RINGS[i + 1];
      if (y >= a.y && y <= b.y) { const t = (y - a.y) / (b.y - a.y); return [a.rx + (b.rx - a.rx) * t, a.rz + (b.rz - a.rz) * t]; }
    }
    return [HEAD_RINGS[2].rx, HEAD_RINGS[2].rz];
  };
  const headPt = (th, y) => { const [rx, rz] = ringAt(y); return [rx * sp(Math.sin(th), HEAD_N), y, rz * sp(Math.cos(th), HEAD_N)]; };
  const frontZ = (y) => headPt(HEAD_ROT, y)[2]; // the front facet plane
  const eyes = [];
  const EYE_Y = 0.128;
  for (const s of [-1, 1]) {
    // oval eye with a small highlight (upper outer side), as one mesh so the blink squashes both
    const eg = plate(geo(), ellipse(0.0135, 0.02, 12), -0.002, 0.002, "eye", { bulge: 0.001, frontOnly: true });
    const hx = s * 0.0035, hy = 0.0065;
    plate(eg, ellipse(0.0042, 0.0048, 6).map(([x, y]) => [x + hx, y + hy]), 0.002, 0.0035, "white", { cx: hx, cy: hy, frontOnly: true });
    eyes.push(build("eye", eg, head, mat.cloth, s * 0.05, EYE_Y, frontZ(EYE_Y) + 0.001));
    // blush on the next facet out (between the front facet edge and the next ring vertex)
    const p1 = headPt(s * HEAD_ROT, 0.1), p2 = headPt(s * 3 * HEAD_ROT, 0.1);
    const t = 0.3, bx = p1[0] + (p2[0] - p1[0]) * t, bz = p1[2] + (p2[2] - p1[2]) * t;
    let fx = -(p2[2] - p1[2]), fz = p2[0] - p1[0]; // facet normal in xz, pointing forward
    if (fz < 0) { fx = -fx; fz = -fz; }
    const fl = Math.hypot(fx, fz);
    fx /= fl; fz /= fl;
    // soft round blush: a pale outer ring under a stronger centre
    const bg = plate(geo(), ellipse(0.025, 0.018, 12), -0.001, 0.001, "blushSoft", { frontOnly: true });
    plate(bg, ellipse(0.017, 0.012, 10), 0.001, 0.0025, "blush", { frontOnly: true });
    const blush = build("blush", bg, head, mat.cloth, bx + fx * 0.001, 0.1, bz + fz * 0.001);
    blush.rotation.y = Math.atan2(fx, fz);
  }
  // Smile: a thin curved tube
  const smile = [];
  for (let i = 0; i <= 8; i++) {
    const x = -0.03 + 0.0075 * i;
    smile.push(new Vector3(x, 0.09 + 14 * x * x, frontZ(0.095) + 0.001));
  }
  build("mouth", fromMesh(geo(), CreateTube("mikoy-mouthSrc", { path: smile, radius: 0.0026, tessellation: 4 }, scene), "mouth"), head, mat.cloth);

  // ---- Hair: crown dome with a blunt, even fringe, plus a long curtain down the back (swings) ----
  const BANGS = 0.156;
  build("hairTop", lathe(geo(), [
    { y: 0.358, rx: 0.06, rz: 0.056 },
    { y: 0.348, rx: 0.112, rz: 0.104 },
    { y: 0.326, rx: 0.148, rz: 0.138 },
    { y: 0.29, rx: 0.168, rz: 0.156 },
    { y: 0.24, rx: 0.172, rz: 0.16 },
    { y: BANGS, rx: 0.168, rz: 0.152 },
  ], { sides: 24, n: 2.4, c: "hair", capStart: true, capEnd: true, capStartColor: "hair", capColor: "hairIn" }), head, mat.hair);
  const hairBottom = (th) => {
    const u = (1 - Math.cos(th)) / 2; // 0 front .. 1 back
    return -0.02 - 0.06 * Math.max(0, (u - 0.2) / 0.8) ** 1.3;
  };
  const curtain = geo();
  lathe(curtain, [
    { y: 0.26, rx: 0.165, rz: 0.155, c: "hair" },
    { y: 0.14, rx: 0.172, rz: 0.166, c: "hair" },
    { y: (th) => (0.14 + hairBottom(th)) / 2, rx: 0.172, rz: 0.171, c: "hair" },
    { y: hairBottom, rx: 0.168, rz: 0.17, c: "hairIn" },
    { y: hairBottom, rx: 0.145, rz: 0.15, c: "hairIn" },
    { y: 0.2, rx: 0.14, rz: 0.13, c: "hairIn" },
  ], { sides: 20, a0: 1.45, a1: Math.PI * 2 - 1.45, loop: true, closeEnds: true, c: "hair" });
  build("hairBack", curtain, hairSway, mat.hair, -HAIR_PIVOT[0], -HAIR_PIVOT[1], -HAIR_PIVOT[2]);

  // ---- Hairband over the crown with two upright bunny ears ----
  // The band follows a boxy (superellipse) arc so it hugs the flat-topped hair dome.
  const BAND = { yc: 0.18, zc: -0.01, h: 0.19, v: 0.182, tilt: 0.3 };
  const bandPoint = (a) => {
    const x = BAND.h * sp(Math.sin(a), 2.6), v = BAND.v * sp(Math.cos(a), 2.6);
    return [x, BAND.yc + v * Math.cos(BAND.tilt), BAND.zc - v * Math.sin(BAND.tilt)];
  };
  const bandPath = [];
  for (let i = 0; i <= 10; i++) bandPath.push(new Vector3(...bandPoint(-1.05 + (2.1 * i) / 10)));
  const bandG = fromMesh(geo(), CreateTube("mikoy-bandSrc", { path: bandPath, radius: 0.014, tessellation: 5 }, scene), "band");
  const earShape = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI * 2) / 10;
    const y = 0.068 - 0.068 * Math.cos(a);
    return [0.035 * Math.sin(a) * (0.7 + 0.3 * Math.min(1, y / 0.07)), y * 1.1];
  });
  const earInner = earShape.map(([x, y]) => [x * 0.55, 0.08 + (y - 0.075) * 0.7]);
  build("band", bandG, head, mat.cloth);
  for (const s of [-1, 1]) {
    const p = bandPoint(s * 0.24);
    const ear = node("ear", head, p[0], p[1] - 0.01, p[2]);
    ear.rotation.set(-0.12, 0, -s * 0.2);
    const eg = geo();
    plate(eg, earShape, -0.01, 0.01, "band", { cy: 0.075, bulge: 0.006 });
    plate(eg, earInner, 0.008, 0.014, "earIn", { cy: 0.08, frontOnly: true });
    build("ear", eg, ear, mat.cloth);
  }

  // ---- Animation ----
  const REST = {
    bodyY: 0, lean: 0, sqY: 1, sqXZ: 1, headX: 0, headZ: 0, hairX: 0.03, hairZ: 0, capeX: 0.04, capeZ: 0,
    legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -0.24, armRz: 0.24, wand: 0.75, glow: 0, eyeY: 1,
  };
  const J = { ...REST };     // current joint values (blended)
  const T = { ...REST };     // target pose this frame
  const frozen = MIKOY_STATES.includes(opts.pose) ? opts.pose : null;
  let state = frozen || "idle";
  let stateT = 0;   // time in the current state
  let t = 0;        // running clock
  let cycle = 0;    // run cycle phase
  let spring = 0, springV = 0; // squash (-) / stretch (+) impulse

  function setState(name) {
    if (frozen || name === state || !MIKOY_STATES.includes(name)) return;
    const wasAir = state === "jump" || state === "fall";
    if (name === "jump") { spring = -0.16; springV = 7; }
    else if (wasAir && name !== "fall") { spring = -0.14; springV = 0; } // landing squash
    state = name;
    stateT = 0;
  }

  function locomotion(speed01) {
    const on = Math.min(1, speed01 * 4);
    const amp = (0.3 + 0.6 * speed01) * Math.min(1, speed01 * 6);
    const s = Math.sin(cycle);
    T.legL = amp * s;
    T.legR = -amp * s;
    T.armLx = -amp * 0.9 * s;
    T.armRx = amp * 0.9 * s;
    T.bodyY = 0.035 * Math.abs(Math.cos(cycle)) * Math.min(1, speed01 * 3);
    T.lean = (0.1 + 0.15 * speed01) * Math.min(1, speed01 * 5);
    T.headX = -T.lean * 0.4;
    // hair and cape trail behind and flutter a little with the steps
    T.hairX = 0.03 + (0.1 + 0.12 * speed01) * on + 0.03 * Math.sin(cycle * 2);
    T.hairZ = 0.03 * Math.sin(cycle) * on;
    T.capeX = 0.04 + (0.15 + 0.3 * speed01) * on + 0.05 * Math.sin(cycle * 2 + 0.6);
    T.capeZ = 0.03 * Math.sin(cycle + 0.4) * on;
  }

  function pose(speed01) {
    Object.assign(T, REST);
    const breathe = Math.sin(t * 2.2);
    switch (state) {
      case "idle":
        T.bodyY = 0.006 * breathe;
        T.sqY = 1 + 0.012 * breathe;
        T.sqXZ = 1 - 0.006 * breathe;
        T.headZ = 0.04 * Math.sin(t * 1.1);
        T.hairZ = 0.02 * Math.sin(t * 1.3);
        T.hairX = 0.03 + 0.02 * Math.sin(t * 1.7);
        T.capeX = 0.04 + 0.02 * Math.sin(t * 1.5 + 1);
        T.armLx = 0.05 * breathe;
        T.armRx = -0.05 * breathe;
        break;
      case "run":
      case "sprint":
        locomotion(speed01);
        if (state === "sprint") { T.lean += 0.08; T.armLz = -0.34; T.armRz = 0.34; }
        break;
      case "jump":
        T.legL = -0.6; T.legR = 0.25;
        T.bodyY = 0.03; // tucked feet: lift a little so the back toe stays above the ground line
        T.armLx = -2.3; T.armRx = -2.3; T.armLz = -0.45; T.armRz = 0.45;
        T.headX = -0.1;
        T.hairX = -0.1;
        T.capeX = 0.2;
        T.wand = Math.PI;
        break;
      case "fall": {
        const f = Math.sin(t * 8);
        T.legL = -0.3; T.legR = 0.2;
        T.bodyY = 0.02;
        T.armLx = -1.5 + 0.15 * f; T.armRx = -1.5 - 0.15 * f; T.armLz = -0.9; T.armRz = 0.9;
        T.hairX = -0.18 + 0.04 * f;      // hair lifts while falling
        T.capeX = 0.45 + 0.06 * f;       // cape billows up behind
        T.sqY = 1.04; T.sqXZ = 0.98;
        T.wand = Math.PI;
        break;
      }
      case "shoot":
        locomotion(speed01);
        T.armRx = -1.5; T.armRz = 0.05;
        T.armLx = 0.35; T.armLz = -0.34;
        T.lean += 0.06;
        T.wand = Math.PI; // wand points straight ahead, along the arm
        T.glow = 1;
        break;
      case "hurt": {
        const wob = Math.sin(stateT * 18) * Math.exp(-stateT * 6);
        T.lean = -0.3;
        T.bodyY = 0.025; // small hop back, keeps the heels above the ground while leaning back
        T.headX = -0.2;
        T.headZ = 0.12 * wob;
        T.armLx = -0.8; T.armRx = -0.8; T.armLz = -0.9; T.armRz = 0.9;
        T.legL = -0.3;
        T.hairX = -0.08;
        T.capeX = -0.05;
        T.eyeY = 0.25; // eyes squeezed shut
        break;
      }
    }
    // Leaning forward tips the toes down: lift the body by a matching amount
    if (T.lean > 0) T.bodyY += 0.08 * Math.sin(T.lean);
    // Gentle blink every few seconds (not while hurt)
    if (state !== "hurt" && t % 3.7 < 0.12) T.eyeY = 0.15;
  }

  function apply() {
    const sq = spring;
    body.position.y = J.bodyY;
    body.rotation.x = J.lean;
    body.scaling.set(J.sqXZ * (1 - sq * 0.5), J.sqY * (1 + sq), J.sqXZ * (1 - sq * 0.5));
    head.rotation.set(J.headX, 0, J.headZ);
    hairSway.rotation.set(J.hairX, 0, J.hairZ);
    cape.rotation.set(J.capeX, 0, J.capeZ);
    legL.rotation.x = J.legL;
    legR.rotation.x = J.legR;
    armL.rotation.set(J.armLx, 0, J.armLz);
    armR.rotation.set(J.armRx, 0, J.armRz);
    wand.rotation.x = J.wand;
    const pulse = J.glow * (0.7 + 0.15 * Math.sin(t * 20));
    wandStar.scaling.setAll(1 + pulse);
    hands[1].scaling.setAll(1 + 0.25 * J.glow);
    const e = 0.75 + 0.35 * J.glow;
    mat.glow.emissiveColor.set(Math.min(1, GOLD.r * e), Math.min(1, GOLD.g * e), Math.min(1, GOLD.b * e + 0.2 * J.glow));
    for (const eye of eyes) eye.scaling.y = J.eyeY;
  }

  function update(dt, speed01 = 0) {
    if (frozen) {
      // Fixed moment of the frozen pose: mid-stride for run/sprint, stretched for jump.
      t = 0.6; stateT = 0.05;
      const sp01 = { run: 0.57, sprint: 1, shoot: 0 }[frozen] ?? 0;
      cycle = Math.PI / 2;
      pose(sp01);
      Object.assign(J, T);
      spring = frozen === "jump" ? 0.1 : 0;
      apply();
      return;
    }
    // NaN guard: bad inputs count as "no time passed" / "standing still"
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
    speed01 = Number.isFinite(speed01) ? Math.max(0, Math.min(1, speed01)) : 0;
    t += dt;
    stateT += dt;
    cycle = (cycle + dt * (7 + 6 * speed01) * (speed01 > 0.03 ? 1 : 0)) % (Math.PI * 200);
    pose(speed01);
    const k = 1 - Math.exp(-18 * dt);
    for (const key in J) J[key] += (T[key] - J[key]) * k;
    // Squash/stretch spring
    springV += (-180 * spring - 14 * springV) * dt;
    spring += springV * dt;
    apply();
  }

  update(0, 0);
  return { root, setState, update, meshes };
}

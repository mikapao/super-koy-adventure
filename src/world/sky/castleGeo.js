// T156: Magic Puppupping's flying castle on the sky zone's horizon (placeholder: the real castle comes with the castle stage), its landing
// dock, and the purple-green smoke round it and over the last section (design team/plans/balloon-sky-zone.md 2.1, 2.7 section 4, 2.10).
// Pure: no Babylon, no DOM, tested in Node (tests/balloon-sky-zone.test.mjs).
//   castlePlace(course, s)        where the castle is drawn from the balloon at s, in the COURSE frame: { s, u, v, scale } (the same rule as
//                                 balloonCourse.js castleView: its real place within castle.far, else at castle.far along the line of sight,
//                                 scaled by sqrt(far / real); it grows all the way and is readable from the start). Drawn without fog.
//   castleGeometry(course)        the castle in ITS OWN frame (x = u, y = v, z = s; 0 = castle { s, u, v }, scale 1 = castle.size m tall):
//                                 a floating rock-candy island with a mint frosting top, a purple wall ring with mint crenels, the keep and
//                                 six towers with swirled purple / mint roofs and flags, a dark licorice gate toward the balloon; and the
//                                 landing dock: a wafer pier from under the island toward the balloon, its deck at the basket's floor at the
//                                 end stop (dock.y), ending just in front of where the basket stops (the basket moors beside its end: it never
//                                 passes over the deck), candy-cane rail posts, a mooring post and a lollipop lamp at the end, a candy column
//                                 up to the island. { geo, tris, dock: { z, y, x, end }, size }
//   smokePlan(course)             the smoke puffs: `castle` (rising round the castle walls, in the castle's frame) and `wisp` (decor.smoke: slow
//                                 breathing puffs over section 4 in the course frame; decoration only, outside the flight box).
//   fillSmoke(plan, t, place, right, up, out, low)  fills the one smoke mesh's buffers (course frame, camera-facing quads; mistTex.js sprites)
import { newGeo, tri, quad, ball, lathe, frustum, box, stick, caneStick, PALETTE } from "../dessert/kit.js";
import { MIST_TEX } from "../dessert/mistTex.js";
import { GATE_SMOKE } from "../dessert/riverMist.js";
import { rng } from "./skyGeo.js";

const TAU = Math.PI * 2;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

export const CASTLE = {
  ref: 110, // the drawing below is made for a 110 m castle (island tip to the keep's flag); other sizes scale it
  island: { top: -8, r: 46, tip: -55 },
  smoke: { n: 26, life: [10, 15], ring: [30, 44], y0: [-14, 6], rise: [34, 52], r: [7, 15], a: [0.42, 0.56] },
  wisp: { per: 2, life: [11, 16], a: [0.36, 0.5] },
  dock: { w: 10, t: 1.4, gap: 1.75, rail: 1.6, post: 9 }, // m: deck width, thickness, its end in front of the basket's middle, rail height, post spacing
};

/** Course-frame placement of the castle seen from s (balloonCourse.js castleView in course coordinates). */
export function castlePlace(course, s) {
  const C = course.castle;
  if (!C) return null;
  const real = Math.max(1, C.s - s), far = C.far || 500;
  if (real <= far) return { s: C.s, u: C.u || 0, v: C.v || 0, scale: 1, dist: real };
  const k = far / real;
  return { s: s + far, u: (C.u || 0) * k, v: (C.v || 0) * k, scale: Math.sqrt(k), dist: real };
}

/** The dock in the castle's frame: z / y / x of the basket's middle at the end stop (y = its floor), from the json's dock and castle. */
export function dockLocal(course) {
  const C = course.castle, Dk = course.dock || { s: C.s - 120, u: 0, v: -2 }, line = (course.flight && course.flight.line) || course.line || { y: 0 };
  const k = (C.size || CASTLE.ref) / CASTLE.ref;
  const footY = Number.isFinite(Dk.y) ? Dk.y : (line.y || 0) + (Dk.v || 0) - 6;
  const castleY = Number.isFinite(C.y) ? C.y : (line.y || 0) + (C.v || 0);
  return { z: (Dk.s - C.s) / k, y: (footY - castleY) / k, x: ((Dk.u || 0) - (C.u || 0)) / k, k };
}

export function castleGeometry(course) {
  const counts = {}, g = newGeo(counts), I = CASTLE.island, rr = rng(5150), P = PALETTE;
  // ---- the floating island (rock candy, upside-down cone) with its mint frosting top and drips ----
  g.part = "island";
  const prof = [[0, I.tip], [9, I.tip + 9], [19, I.tip + 20], [30, I.tip + 32], [39, I.tip + 41], [I.r, I.top]];
  const rock = ["lav", "lavB", "magB", "lav"];
  lathe(g, 0, 0, prof, 14, null, { colour: (i, k) => (i >= prof.length - 1 ? "mint" : rock[(i + k) % rock.length]) });
  for (let k = 0; k < 28; k++) { // frosting drips over the rim
    const a = (k / 28) * TAU, a0 = a - 0.08, a1 = a + 0.08, L = 3 + rr() * 5, R = I.r + 0.15;
    tri(g, [Math.cos(a0) * R, I.top, Math.sin(a0) * R], [Math.cos(a1) * R, I.top, Math.sin(a1) * R], [Math.cos(a) * (R - 0.6), I.top - L, Math.sin(a) * (R - 0.6)], P.mint, [Math.cos(a), 0, Math.sin(a)]);
  }
  // ---- the wall ring with crenels ----
  g.part = "walls";
  frustum(g, 0, 0, 31, 30, I.top, 6, 14, P.lav, { alt: [P.lav, P.lavB] });
  for (let k = 0; k < 28; k++) { const a = (k / 28) * TAU; box(g, Math.cos(a) * 30, 7.4, Math.sin(a) * 30, 3.2, 2.8, 1.6, -a + Math.PI / 2, k % 2 ? P.mint : P.pista); }
  // ---- the keep and the towers with swirl roofs ----
  g.part = "towers";
  const roof = (x, z, r, y0, h, cols) => { // a swirled cone: rings of colour steps twisting round
    const n = 10, rings = 6, pr = [];
    for (let i = 0; i <= rings; i++) pr.push([r * (1 - i / rings), y0 + (h * i) / rings]);
    lathe(g, x, z, pr, n, null, { colour: (i, k) => cols[(i + k) % 2] });
    ball(g, x, y0 + h + 0.6, z, Math.max(0.6, r * 0.09), 6, P.lemon);
    stick(g, [x, y0 + h + 0.6, z], [x, y0 + h + 4.5, z], 0.22, P.stick);
    tri(g, [x, y0 + h + 4.4, z], [x, y0 + h + 2.6, z], [x + 2.6, y0 + h + 3.5, z], P.magB, [0, 0, -1]);
  };
  const tower = (x, z, r, y0, y1, body, cols, rh) => {
    frustum(g, x, z, r * 1.05, r, y0, y1, 10, P[body], { alt: [P[body], P.lavB] });
    frustum(g, x, z, r * 1.18, r * 1.18, y1 - 0.4, y1 + 1.2, 10, P.mint, { top: P.mint });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU - Math.PI / 2 + 0.3, y = y0 + (y1 - y0) * (0.45 + 0.2 * k); const p = [x + Math.cos(a) * (r + 0.05), z + Math.sin(a) * (r + 0.05)];
      quad(g, [p[0] - 0.9 * Math.sin(a), y, p[1] + 0.9 * Math.cos(a)], [p[0] + 0.9 * Math.sin(a), y, p[1] - 0.9 * Math.cos(a)], [p[0] + 0.9 * Math.sin(a), y + 2.6, p[1] - 0.9 * Math.cos(a)], [p[0] - 0.9 * Math.sin(a), y + 2.6, p[1] + 0.9 * Math.cos(a)], P.licorice, [Math.cos(a), 0, Math.sin(a)]); }
    roof(x, z, r * 1.3, y1 + 1.2, rh, cols);
  };
  tower(0, 2, 14, 6, 34, "lav", [P.lav, P.mint], 20); // the keep
  for (const [a, h] of [[45, 26], [135, 28], [225, 24], [315, 27]]) { const q = (a * Math.PI) / 180; tower(Math.cos(q) * 24, Math.sin(q) * 24, 6, -4, h, "mag", [P.mint, P.magB], 14); }
  for (const sx of [-1, 1]) tower(sx * 11, -27, 5, -2, 22, "lavB", [P.magB, P.mint], 12); // the gate towers (toward the balloon: -z)
  // the gate: a dark licorice arch on the front wall
  { const zf = -30.6, w = 5.5, y0 = I.top + 1.5, y1 = 3.5;
    quad(g, [-w, y0, zf], [w, y0, zf], [w, y1, zf], [-w, y1, zf], P.licorice, [0, 0, -1]);
    for (let k = 0; k < 8; k++) { const a0 = (k / 8) * Math.PI, a1 = ((k + 1) / 8) * Math.PI; tri(g, [0, y1, zf], [Math.cos(a0) * w, y1 + Math.sin(a0) * w, zf], [Math.cos(a1) * w, y1 + Math.sin(a1) * w, zf], P.licorice, [0, 0, -1]); } }
  // ---- the landing dock ----
  g.part = "dock";
  const D = dockLocal(course), K = CASTLE.dock, endZ = D.z + K.gap, farZ = -38, yT = D.y, x0 = D.x;
  box(g, x0, yT - K.t / 2, (endZ + farZ) / 2, K.w, K.t, farZ - endZ, 0, P.waferL, { top: P.wafer });
  for (const sx of [-1, 1]) box(g, x0 + sx * (K.w / 2 + 0.15), yT + 0.25, (endZ + farZ) / 2, 0.3, 0.5, farZ - endZ, 0, P.straw);
  for (let z = endZ + 1; z < farZ - 1; z += K.post) for (const sx of [-1, 1]) caneStick(g, [x0 + sx * (K.w / 2 - 0.4), yT, z], [x0 + sx * (K.w / 2 - 0.4), yT + K.rail, z], 0.3, [P.caneR, P.pepW], 0.4);
  for (const sx of [-1, 1]) stick(g, [x0 + sx * (K.w / 2 - 0.4), yT + K.rail, endZ + 1], [x0 + sx * (K.w / 2 - 0.4), yT + K.rail, farZ - 1], 0.22, P.pepR);
  // under the deck: candy-cane hangers up to the island (it floats with the castle)
  for (let z = endZ + 12; z < farZ; z += 22) for (const sx of [-1, 1]) caneStick(g, [x0 + sx * (K.w / 2 - 0.4), yT - K.t, z], [x0 + sx * (K.w / 2 - 0.4), yT - K.t - 3.5, z], 0.4, [P.pepW, P.caneR], 0.7);
  // the end: a mooring post (a striped bollard) on one side, a lollipop lamp on the other, a pink frosting edge
  caneStick(g, [x0 - K.w / 2 + 1, yT, endZ + 0.8], [x0 - K.w / 2 + 1, yT + 1.4, endZ + 0.8], 0.7, [P.caneR, P.pepW], 0.35);
  ball(g, x0 - K.w / 2 + 1, yT + 1.55, endZ + 0.8, 0.5, 6, P.lemon);
  stick(g, [x0 + K.w / 2 - 1, yT, endZ + 0.8], [x0 + K.w / 2 - 1, yT + 3.6, endZ + 0.8], 0.25, P.stick);
  ball(g, x0 + K.w / 2 - 1, yT + 4.2, endZ + 0.8, 0.8, 8, P.lampY);
  box(g, x0, yT + 0.12, endZ + 0.18, K.w, 0.24, 0.36, 0, P.meadow, { top: P.meadow });
  // the column from the deck's far end up into the island (its underside is at about y -14 there)
  caneStick(g, [x0, yT - K.t, farZ - 2], [x0, I.top - 4, farZ - 2], 2.4, [P.caneR, P.pepW], 2.2, 6);
  const tris = g.indices.length / 3;
  return { geo: g, tris, dock: { ...D, end: endZ, far: farZ }, size: course.castle.size || CASTLE.ref };
}

// ---- the smoke ----
export function smokePlan(course) {
  const S = CASTLE.smoke, W = CASTLE.wisp, rr = rng(15602), puffs = [], lerp = (r) => r[0] + rr() * (r[1] - r[0]);
  for (let k = 0; k < S.n; k++) {
    const a = (k / S.n) * TAU + rr() * 0.2;
    puffs.push({ kind: "castle", a, R: lerp(S.ring), y0: lerp(S.y0), rise: lerp(S.rise), r0: lerp(S.r), a0: lerp(S.a), life: lerp(S.life), phase: rr(), sprite: Math.floor(rr() * MIST_TEX.sprite.n), sway: rr() * TAU, onLow: k % 2 === 0 });
  }
  const list = (course.decor && course.decor.smoke) || [];
  list.forEach((d, i) => {
    for (let j = 0; j < W.per; j++) puffs.push({ kind: "wisp", s: d.s + (j ? d.r * 0.6 : 0), u: d.u + (j ? Math.sign(d.u || 1) * d.r * 0.5 : 0), v: d.v + (j ? d.r * 0.3 : 0), r0: d.r * (j ? 0.8 : 1.15), a0: lerp(W.a), life: lerp(W.life), phase: rr(), sprite: Math.floor(rr() * MIST_TEX.sprite.n), sway: rr() * TAU, onLow: j === 0, from: course.look && course.look.smokeFrom, i });
  });
  puffs.forEach((p, i) => { p.col = i % GATE_SMOKE.lilacEvery === 1 ? GATE_SMOKE.lilac : GATE_SMOKE.green; });
  const indices = [];
  for (let k = 0; k < puffs.length; k++) { const a = 4 * k; indices.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  return { puffs, nVerts: 4 * puffs.length, indices, tris: indices.length / 3, castle: puffs.filter((p) => p.kind === "castle").length, wisps: puffs.filter((p) => p.kind === "wisp").length };
}
export const smokeBuffers = (plan) => ({ positions: new Float32Array(plan.nVerts * 3), colors: new Float32Array(plan.nVerts * 4), uvs: new Float32Array(plan.nVerts * 2), normals: new Float32Array(plan.nVerts * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)) });
function spriteUV(p) { const T = MIST_TEX.sprite, u0 = p.sprite / T.n + T.pad, u1 = (p.sprite + 1) / T.n - T.pad; return [[u0, T.v0], [u1, T.v0], [u1, T.v1], [u0, T.v1]]; }

/** One smoke puff at time t: { s, u, v (course frame), r, a } given the castle's placement `place` (castlePlace). */
export function smokeAt(p, t, place) {
  const tt = t / p.life + p.phase, age = tt - Math.floor(tt), env = smooth(age / 0.25) * smooth((1 - age) / 0.4);
  if (p.kind === "castle") {
    const k = place ? place.scale * ((place.size || CASTLE.ref) / CASTLE.ref) : 1, a = p.a + 0.15 * Math.sin(TAU * age + p.sway);
    const lx = Math.cos(a) * p.R, lz = Math.sin(a) * p.R, ly = p.y0 + age * p.rise;
    return { s: (place ? place.s : 0) + lz * k, u: (place ? place.u : 0) + lx * k, v: (place ? place.v : 0) + ly * k, r: p.r0 * (0.6 + 0.6 * age) * k, a: p.a0 * env };
  }
  const br = 0.85 + 0.15 * Math.sin((TAU * t) / p.life + p.sway); // a wisp breathes and drifts a little; it never rises into the flight box
  return { s: p.s + 2 * Math.sin((TAU * t) / (p.life * 1.7) + p.sway), u: p.u + 1.5 * Math.cos((TAU * t) / (p.life * 2.1) + p.sway), v: p.v, r: p.r0 * br, a: p.a0 * (0.7 + 0.3 * Math.sin((TAU * t) / p.life + p.phase * TAU)) };
}

/** Fills the smoke mesh (course frame): right / up = the camera's unit vectors in the course frame; balloonS = the balloon's s (a wisp shows
 *  within 260 m ahead / 40 m behind it); low = Graphics Low (only the puffs marked onLow). */
export function fillSmoke(plan, t, place, right, up, out, balloonS = 0, low = false) {
  const Pp = out.positions, C = out.colors, U = out.uvs, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < plan.puffs.length; k++) {
    const p = plan.puffs[k], q = smokeAt(p, t, place), uv = spriteUV(p), v0 = 4 * k;
    const far = p.kind === "wisp" && (p.s - balloonS > 260 || balloonS - p.s > 40);
    const hide = (low && !p.onLow) || far || q.a <= 0.002 || !place && p.kind === "castle";
    const r = hide ? 0 : q.r;
    for (let j = 0; j < 4; j++) {
      const ax = corners[j][0] * r, ay = corners[j][1] * r * 0.8, v = v0 + j;
      // course frame -> mesh-local (x = u, y = v, z = s)
      Pp[v * 3] = q.u + right[0] * ax + up[0] * ay; Pp[v * 3 + 1] = q.v + right[1] * ax + up[1] * ay; Pp[v * 3 + 2] = q.s + right[2] * ax + up[2] * ay;
      C[v * 4] = p.col[0]; C[v * 4 + 1] = p.col[1]; C[v * 4 + 2] = p.col[2]; C[v * 4 + 3] = hide ? 0 : q.a;
      U[v * 2] = uv[j][0]; U[v * 2 + 1] = uv[j][1];
    }
  }
  return out;
}

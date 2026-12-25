// T156: the sky zone's candy obstacles (design team/plans/balloon-sky-zone.md 2.5) as drawn geometry. Pure: no Babylon, no DOM, tested in
// Node (tests/balloon-sky-zone.test.mjs: every drawing covers its hit shapes, balloonCourse.js localShapes, and reaches at most a little
// past them). look.js makes one instanced source mesh per (type, size, colour) and places the instances where obstacleMotion has them.
// Frame: the obstacle's own COURSE frame (x = u, y = v, z = s; the anchor at 0, before its motion). The hit shapes are the drawn shapes
// made OBSTACLE.give (0.3 m) smaller, so the drawings here follow `size` exactly (the wrapper twists of a candy and the cloud puffs round a
// wall's outer border are drawn past it and never hit).
// Every builder returns { opaque, glaze, cloud } geos (empty ones are left out by look.js): opaque = matSkyCandy (matte), glaze = matSkyGlaze
// (shiny candy), cloud = matSkyCloud (cotton puffs with the cloud texture).
//   candyGeometry(size, c)       a wrapped candy along x (angle 0; look.js turns it by size.angle and rolls it by `spin`)
//   gumballGeometry(size, c)     a big gumball (its roll is drawn by the instance)
//   blockGeometry(h, c)          one marshmallow block (half size h), rounded edges
//   windmillHubGeometry(size)    the lollipop hub + the stick down from it (fixed)
//   windmillBladeGeometry(size)  the blades (they turn about the hub: rotation about z by the motion's angle)
//   caneGeometry(size)           a candy-cane bar along y (axis "v"; look.js turns an axis "u" bar onto x)
//   wallGeometry(size)           a rock-candy cloud wall with its hole
//   gateBarGeometry(size)        one chocolate bar of a gate, centred (look.js puts the two at side x (gap / 2 + barW / 2))
//   swarmGeometry(size)          the jelly-bean ring (it turns as one: rotation about z)
//   gemGeometry(), sparkGeometry()  the sky gems and the sugar sparkles (matSkyGem)
import { newGeo, tri, quad, ball, lathe, PALETTE, col } from "../dessert/kit.js";
import { caneTube } from "../dessert/skybridge.js";
import { xform, ROT, shadeCotton, rng } from "./skyGeo.js";

const TAU = Math.PI * 2;
export const OBSTACLE_COLOURS = {
  candy: [["straw", "marsh"], ["mint", "marsh"], ["lemon", "marsh"], ["lav", "marsh"]],
  gumball: ["mag", "cyanD", "lemon"],
  block: ["marsh", "meadow"],
  hub: ["magB", "marsh"], blades: ["straw", "mint", "lemon", "lav"], stick: "stick",
  wall: ["lavB", "cyan", "meadow", "marsh", "lavB", "cyan"], rim: "lemon",
  choc: "choc", chocD: "cocoa", chocK: "cocoaD", foil: ["lav", "magB"],
  beans: ["pepR", "lemon", "mint", "lav", "mag", "caramelL", "limeB"],
};
const geos = () => { const counts = {}; return { opaque: newGeo(counts), glaze: newGeo(counts), cloud: newGeo(counts, { uv: true }), counts }; };
const done = (G) => { for (const k of ["opaque", "glaze", "cloud"]) G[k].tris = G[k].indices.length / 3; G.tris = G.opaque.tris + G.glaze.tris + G.cloud.tris; return G; };
const hashId = (s) => { let h = 7; for (const ch of String(s)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return Math.abs(h); };
/** A stable colour index for an obstacle id (look.js picks the source mesh with it). */
export const colourIndex = (id, n) => hashId(id) % n;

/** A capsule along y from -hl to +hl (the centres of its round ends), radius r, n sides, `cap` rings per round end. colour(i, k) or a name. */
export function capsuleY(g, hl, r, n, colour, cap = 3) {
  const prof = [[0, -hl - r]];
  for (let i = 1; i <= cap; i++) { const a = (Math.PI / 2) * (1 - i / cap); prof.push([r * Math.cos(a), -hl - r * Math.sin(a)]); }
  for (let i = 0; i <= cap; i++) { const a = (Math.PI / 2) * (i / cap); if (i === 0 && hl < 1e-6) continue; prof.push([r * Math.cos(a), hl + r * Math.sin(a)]); }
  prof.push([0, hl + r]);
  const clean = prof.filter((p, i) => i === 0 || Math.abs(p[1] - prof[i - 1][1]) > 1e-6 || Math.abs(p[0] - prof[i - 1][0]) > 1e-6);
  lathe(g, 0, 0, clean, n, typeof colour === "function" ? null : colour, typeof colour === "function" ? { colour } : {});
}
/** A capsule from a to b (points in the x-y plane, [x, y]) at depth z, radius r. */
function capsuleAB(g, a, b, z, r, n, colour, cap = 3) {
  const k0 = g.positions.length / 3, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  capsuleY(g, L / 2, r, n, colour, cap);
  xform(g, k0, ROT.z(Math.atan2(dy, dx) - Math.PI / 2), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z]);
}
/** A box with chamfered edges (chamfer c), centred at (cx, cy, cz), half sizes hx, hy, hz. colourOf(face normal) -> colour. */
export function roundBox(g, cx, cy, cz, hx, hy, hz, c, colourOf) {
  const H = [hx, hy, hz];
  const P = (s, inset) => [cx + s[0] * (H[0] - inset[0]), cy + s[1] * (H[1] - inset[1]), cz + s[2] * (H[2] - inset[2])];
  // 6 faces (inset by c in the other two axes)
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = sg;
    const q = (a, b) => { const s = [0, 0, 0], ins = [0, 0, 0]; s[ax] = sg; s[o1] = a; s[o2] = b; ins[o1] = c; ins[o2] = c; return P(s, ins); };
    quad(g, q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), colourOf(n), n);
  }
  // 12 edge bevels
  for (let ax = 0; ax < 3; ax++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, n = [0, 0, 0]; n[o1] = s1; n[o2] = s2;
    const q = (a, onA) => { const s = [0, 0, 0], ins = [0, 0, 0]; s[ax] = a; s[o1] = s1; s[o2] = s2; ins[ax] = c; if (onA) ins[o2] = c; else ins[o1] = c; return P(s, ins); };
    quad(g, q(-1, true), q(1, true), q(1, false), q(-1, false), colourOf(n), n);
  }
  // 8 corner triangles
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const s = [sx, sy, sz], n = s.slice();
    const v = (ax) => { const ins = [c, c, c]; ins[ax] = 0; return P(s, ins); };
    tri(g, v(0), v(1), v(2), colourOf(n), n);
  }
}

// ---- the types ----
export function candyGeometry(size, ci = 0) {
  const G = geos(), [main, white] = OBSTACLE_COLOURS.candy[ci % OBSTACLE_COLOURS.candy.length], r = size.r, hl = Math.max(0, size.len / 2 - r);
  const k0 = G.glaze.positions.length / 3;
  capsuleY(G.glaze, hl, r, 10, (i, k) => (k % 2 ? white : main), 3); // the body: swirl stripes round it
  // the wrapper twists at both ends (past the body: never hit): a pinch, then a crinkled fan
  for (const sg of [-1, 1]) {
    const y0 = sg * (hl + r * 0.8), y1 = sg * (hl + r + 0.9), y2 = sg * (hl + r + 3.4), rr = r * 0.82;
    const prof = sg > 0 ? [[r * 0.55, y0], [0.42, y1], [rr * 0.55, (y1 + y2) / 2], [rr, y2]] : [[rr, y2], [rr * 0.55, (y1 + y2) / 2], [0.42, y1], [r * 0.55, y0]];
    lathe(G.glaze, 0, 0, prof, 8, null, { colour: (i, k) => (k % 2 ? main : white) });
  }
  xform(G.glaze, k0, ROT.z(-Math.PI / 2)); // y -> x: the candy lies along u
  return done(G);
}
export function gumballGeometry(size, ci = 0) {
  const G = geos(), c = OBSTACLE_COLOURS.gumball[ci % OBSTACLE_COLOURS.gumball.length];
  ball(G.glaze, 0, 0, 0, size.r, 14, PALETTE[c]);
  ball(G.glaze, size.r * 0.42, size.r * 0.55, -size.r * 0.5, size.r * 0.2, 6, PALETTE.marsh, { sy: 0.6 }); // a soft shine spot (inside the ball's reach)
  return done(G);
}
export function blockGeometry(h, ci = 0) {
  const G = geos(), c = col(OBSTACLE_COLOURS.block[ci % OBSTACLE_COLOURS.block.length]), side = [c[0] * 0.97, c[1] * 0.95, c[2] * 0.96];
  roundBox(G.opaque, 0, 0, 0, h, h, h, h * 0.28, (n) => (n[1] > 0.5 ? c : n[1] < -0.5 ? [c[0] * 0.9, c[1] * 0.88, c[2] * 0.93] : side));
  return done(G);
}
export function windmillHubGeometry(size) {
  const G = geos(), [a, b] = OBSTACLE_COLOURS.hub;
  // the lollipop hub: a swirled ball, a little flat along s
  const k0 = G.glaze.positions.length / 3;
  ball(G.glaze, 0, 0, 0, size.hubR, 12, PALETTE[a], { alt: [PALETTE[a], PALETTE[b]] });
  for (let i = k0 * 3 + 2; i < G.glaze.positions.length; i += 3) G.glaze.positions[i] *= 0.8;
  if (size.post > 0) { // the stick straight down (a pale candy stick with faint rings)
    const pr = size.postR, yb = -size.post; // (the stick's round end: its hit capsule reaches postR - give past -post)
    lathe(G.opaque, 0, 0, [[0, yb - pr], [pr * 0.72, yb - pr * 0.72], [pr, yb], [pr, -size.hubR * 0.6]], 8, OBSTACLE_COLOURS.stick);
    for (let y = -size.hubR - 3; y > -size.post; y -= 6) lathe(G.opaque, 0, 0, [[size.postR * 1.06, y - 0.25], [size.postR * 1.06, y + 0.25]], 8, "waffle");
  }
  return done(G);
}
export function windmillBladeGeometry(size) {
  const G = geos(), C = OBSTACLE_COLOURS.blades;
  for (let i = 0; i < size.blades; i++) {
    const ang = (TAU * i) / size.blades, r0 = size.hubR * 0.5, r1 = size.len - size.bladeR, c = C[i % C.length];
    capsuleAB(G.glaze, [Math.cos(ang) * r0, Math.sin(ang) * r0], [Math.cos(ang) * r1, Math.sin(ang) * r1], 0, size.bladeR, 8, (k, j) => (j % 2 ? "marsh" : c), 3);
  }
  return done(G);
}
export function caneGeometry(size) {
  const G = geos(), r = size.r, hl = Math.max(0, size.len / 2 - r);
  caneTube(G.glaze, [[0, -hl, 0], [0, hl, 0]], r, { n: 8, pitch: 5, seg: 1.25 });
  ball(G.glaze, 0, -hl, 0, r * 0.995, 8, PALETTE.pepW); ball(G.glaze, 0, hl, 0, r * 0.995, 8, PALETTE.pepW); // the round ends (the hit capsule's ends)
  return done(G);
}
export function wallGeometry(size, seed = 1) {
  const G = geos(), z = size, Hh = z.hole, d = z.depth / 2, W2 = z.w / 2, H2 = z.h / 2, C = OBSTACLE_COLOURS.wall, rr = rng(9100 + seed);
  const hu0 = Hh.u - Hh.w / 2, hu1 = Hh.u + Hh.w / 2, hv0 = Hh.v - Hh.h / 2, hv1 = Hh.v + Hh.h / 2;
  const pick = () => PALETTE[C[Math.floor(rr() * C.length)]];
  // the four slabs round the hole (exactly the hit boxes + give), faceted crystal faces
  const slab = (u0, u1, v0, v1) => {
    if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    roundBox(G.opaque, cu, cv, 0, (u1 - u0) / 2, (v1 - v0) / 2, d, 0.35, (n) => { const c = pick(); return Math.abs(n[2]) > 0.5 ? c : [c[0] * 0.92, c[1] * 0.92, c[2] * 0.96]; });
    // crystal shards standing out of the front / back faces (inside the slab's u-v outline)
    const nShard = Math.max(1, Math.round(((u1 - u0) * (v1 - v0)) / 34));
    for (let k = 0; k < nShard; k++) for (const sg of [-1, 1]) {
      const su = u0 + 1.2 + rr() * Math.max(0, u1 - u0 - 2.4), sv = v0 + 1.2 + rr() * Math.max(0, v1 - v0 - 2.4), s = 0.9 + rr() * 1.3, tip = [su + (rr() - 0.5) * s, sv + (rr() - 0.5) * s, sg * (d + 0.6 + rr() * 1.2)];
      const base = [0, 1, 2].map((j) => { const a = (j / 3) * TAU + rr(); return [su + Math.cos(a) * s, sv + Math.sin(a) * s, sg * d]; }), c = pick();
      for (let j = 0; j < 3; j++) tri(G.glaze, base[j], base[(j + 1) % 3], tip, c, [0, 0, sg]);
    }
  };
  slab(-W2, hu0, -H2, H2); slab(hu1, W2, -H2, H2); slab(hu0, hu1, hv1, H2); slab(hu0, hu1, -H2, hv0);
  // the hole: a soft lemon sugar rim on both faces round it (on the wall, outside the hole) and rounded corners (drawn inside the hole:
  // the drawing is a little smaller than the hit hole there, never bigger)
  const rimW = 0.9, rimC = PALETTE[OBSTACLE_COLOURS.rim];
  for (const sg of [-1, 1]) {
    const zz = sg * (d + 0.05), q = (a, b, c2, e) => quad(G.glaze, [a[0], a[1], zz], [b[0], b[1], zz], [c2[0], c2[1], zz], [e[0], e[1], zz], rimC, [0, 0, sg]);
    q([hu0 - rimW, hv0 - rimW], [hu1 + rimW, hv0 - rimW], [hu1 + rimW, hv0], [hu0 - rimW, hv0]);
    q([hu0 - rimW, hv1], [hu1 + rimW, hv1], [hu1 + rimW, hv1 + rimW], [hu0 - rimW, hv1 + rimW]);
    q([hu0 - rimW, hv0], [hu0, hv0], [hu0, hv1], [hu0 - rimW, hv1]);
    q([hu1, hv0], [hu1 + rimW, hv0], [hu1 + rimW, hv1], [hu1, hv1]);
  }
  const fr = 1.6; // corner fillets (the corner square minus a quarter disc: their curved faces look into the hole)
  for (const [cu, cv, su, sv] of [[hu0, hv0, 1, 1], [hu1, hv0, -1, 1], [hu1, hv1, -1, -1], [hu0, hv1, 1, -1]]) {
    const ctr = [cu + su * fr, cv + sv * fr], cornerP = [cu, cv], c = pick(), mid = Math.atan2(cornerP[1] - ctr[1], cornerP[0] - ctr[0]);
    const pts = Array.from({ length: 5 }, (_, k) => { const ang = mid - Math.PI / 4 + (k / 4) * (Math.PI / 2); return [ctr[0] + Math.cos(ang) * fr, ctr[1] + Math.sin(ang) * fr]; });
    for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) tri(G.opaque, [cornerP[0], cornerP[1], sg * d], [pts[k][0], pts[k][1], sg * d], [pts[k + 1][0], pts[k + 1][1], sg * d], c, [0, 0, sg]);
    for (let k = 0; k < 4; k++) { const m = [ctr[0] - (pts[k][0] + pts[k + 1][0]) / 2, ctr[1] - (pts[k][1] + pts[k + 1][1]) / 2, 0]; quad(G.opaque, [pts[k][0], pts[k][1], -d], [pts[k + 1][0], pts[k + 1][1], -d], [pts[k + 1][0], pts[k + 1][1], d], [pts[k][0], pts[k][1], d], c, m); }
  }
  // cotton puffs along the outer border (past the wall: never in the flight window's reach)
  G.cloud.uvAt = (p) => [p[0] / 7, p[1] / 7];
  const k0 = G.cloud.positions.length / 3, per = 6;
  for (let k = 0; k < per * 4; k++) {
    const side = Math.floor(k / per), t = (k % per + 0.5) / per;
    const p = side === 0 ? [-W2 + t * z.w, H2] : side === 1 ? [W2, H2 - t * z.h] : side === 2 ? [W2 - t * z.w, -H2] : [-W2, -H2 + t * z.h];
    ball(G.cloud, p[0], p[1], (rr() - 0.5) * 1.5, 3.6 + rr() * 1.8, 7, PALETTE[k % 4 ? "marsh" : "lavB"], { sy: 0.85 });
  }
  shadeCotton(G.cloud, k0);
  return done(G);
}
export function gateBarGeometry(size) {
  const G = geos(), w = size.barW / 2, h = size.h / 2, d = size.depth / 2, C = OBSTACLE_COLOURS;
  roundBox(G.opaque, 0, 0, 0, w, h, d, 0.4, (n) => (Math.abs(n[2]) > 0.5 ? col(C.chocD) : col(C.choc)));
  // the squares of the bar on both faces (bevelled tiles standing 0.35 m out), the outer quarter in a foil wrapper band
  const cw = size.barW / 5, ch = size.h / 12;
  for (const sg of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) {
    const u0 = -w + i * cw + 0.35, u1 = -w + (i + 1) * cw - 0.35, v0 = -h + j * ch + 0.35, v1 = -h + (j + 1) * ch - 0.35;
    const foil = i === 4 && j >= 3 && j <= 8;
    const z0 = sg * d, z1 = sg * (d + 0.35), cc = foil ? col(C.foil[j % 2]) : col(C.choc), cs = foil ? col(C.foil[(j + 1) % 2]) : col(C.chocK);
    quad(G.opaque, [u0 + 0.2, v0 + 0.2, z1], [u1 - 0.2, v0 + 0.2, z1], [u1 - 0.2, v1 - 0.2, z1], [u0 + 0.2, v1 - 0.2, z1], cc, [0, 0, sg]);
    quad(G.opaque, [u0, v0, z0], [u1, v0, z0], [u1 - 0.2, v0 + 0.2, z1], [u0 + 0.2, v0 + 0.2, z1], cs, [0, -1, sg]);
    quad(G.opaque, [u1, v0, z0], [u1, v1, z0], [u1 - 0.2, v1 - 0.2, z1], [u1 - 0.2, v0 + 0.2, z1], cs, [1, 0, sg]);
    quad(G.opaque, [u1, v1, z0], [u0, v1, z0], [u0 + 0.2, v1 - 0.2, z1], [u1 - 0.2, v1 - 0.2, z1], cc, [0, 1, sg]);
    quad(G.opaque, [u0, v1, z0], [u0, v0, z0], [u0 + 0.2, v0 + 0.2, z1], [u0 + 0.2, v1 - 0.2, z1], cs, [-1, 0, sg]);
  }
  return done(G);
}
export function swarmGeometry(size) {
  const G = geos(), C = OBSTACLE_COLOURS.beans, hl = Math.max(0, size.beanLen / 2 - size.beanR);
  for (let i = 0; i < size.n; i++) {
    const a = (TAU * i) / size.n, cu = Math.cos(a) * size.R, cv = Math.sin(a) * size.R, tu = -Math.sin(a) * hl, tv = Math.cos(a) * hl;
    capsuleAB(G.glaze, [cu - tu, cv - tv], [cu + tu, cv + tv], 0, size.beanR, 8, C[i % C.length], 3);
  }
  return done(G);
}
/** The sky gem: a tall gold octahedron, 1.1 m wide x 1.7 m tall (bigger than a stage gem: it is seen from ~30 m). */
export function gemGeometry(w = 1.1, h = 1.7) {
  const counts = {}, g = newGeo(counts), c = [0.96, 0.77, 0.26], top = [0, h / 2, 0], bot = [0, -h / 2, 0];
  g.part = "gem";
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU, b = ((k + 1) / 4) * TAU, p = [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], q = [Math.cos(b) * w / 2, 0, Math.sin(b) * w / 2];
    const m = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2];
    tri(g, top, p, q, c, [m[0], 0.5, m[2]]); tri(g, bot, p, q, c, [m[0], -0.5, m[2]]);
  }
  g.tris = g.indices.length / 3;
  return g;
}
/** A sugar sparkle: a small white-gold octahedron (0.55 m). */
export function sparkGeometry() { const g = gemGeometry(0.55, 0.7); for (let i = 0; i < g.colors.length; i += 4) { g.colors[i] = 1; g.colors[i + 1] = 0.95; g.colors[i + 2] = 0.82; } return g; }

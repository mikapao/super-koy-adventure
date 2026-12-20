// T134c: the Dessert Town hub's own sky (pure geometry, no Babylon; tested in Node). hubGeo.js buildHubLook draws it with matDessertSky
// (unlit vertex colours, no fog, no depth write) on meshes that follow the camera (infiniteDistance), so the sky never depends on the
// page background (Android auto dark mode once turned the CSS gradient maroon).
//   hubSkyGeometry({ top, bottom, haze }) -> { dome, drift, tris, counts, clouds: { fixed, drift } }
//     dome  = the sky sphere (top colour overhead -> bottom colour near the horizon -> the fog haze at and under it), a pale sugar sun with
//             a soft glow, low cotton-candy clouds near the horizon, and the far range: cake mesas, ice-cream mountains with drips,
//             meringue peaks and candy-cane spires, coloured after the spoke world that lies that way (flow map) and hazed toward the fog;
//     drift = higher cotton-candy clouds (one mesh that turns slowly about the vertical axis: they drift).
// Everything is centred on the camera (it is drawn at the camera's position), so y is relative to the eye and the elevation of a point is
// fixed. No depth write: the meshes are painted back to front in buffer order (dome, sun, low clouds, the far range far -> near), and every
// world mesh drawn after them covers them. Colours are baked (an unlit material): facet light from the hub sun, then mixed toward the haze.
import { newGeo, tri, ball, frustum, caneStick, stick, PALETTE } from "./kit.js";

const DEG = Math.PI / 180;
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export const SKY = {
  R: 190,                         // the dome radius (inside the camera's far plane, 200 m)
  slices: 24,
  sunDir: [0.5, 0.7, 0.5],        // toward the sun (candy.json light.sunDir reversed), for the baked facet light
  sun: { bearing: 58, elev: 19, r: 3.2, glow: 8.5, dist: 186 },
  range: { dist: [164, 180], foot: -15, ridge: 158, ridgeSeg: 60 }, // the far range: distance band, foot elevation (deg; under the horizon, the land covers it)
  lowClouds: 7, driftClouds: 6,
  driftRate: (2 * Math.PI) / 2400, // rad/s: one turn in 40 minutes (a cloud 150 m away moves about 0.4 m/s)
};
// The spoke worlds (dessert-town-flow-map.html) by bearing (0 = east, 90 = north): the far range takes their palette that way.
export const SPOKE_LOOKS = [
  { id: "S1", bearing: 191, kind: "mesa", cols: ["caramel", "caramelL", "toasted"], top: "caramelL" },   // Caramel Riverbank (west)
  { id: "S2", bearing: -11, kind: "meringue", cols: ["marsh", "meadow", "lavB"], top: "marsh" },         // Marshmallow Meadow (east)
  { id: "S3", bearing: 149, kind: "mesa", cols: ["cocoa", "van", "straw"], top: "van" },                 // Cupcake Cliffs (north-west)
  { id: "S4", bearing: 31, kind: "ruin", cols: ["graham", "aged", "grahamD"], top: "aged" },             // Crumbly Biscuit Ruins (north-east)
  { id: "S5", bearing: 90, kind: "spire", cols: ["lavB", "meadow", "marsh"], top: "marsh" },             // Candy Cane Sky-Bridge (north)
];
const SCOOPS = ["straw", "mint", "van", "lemon", "meadow"];

const polarB = (r, deg) => ({ x: r * Math.cos(deg * DEG), z: r * Math.sin(deg * DEG) });
const angDiff = (a, b) => { let d = ((a - b) % 360 + 540) % 360 - 180; return Math.abs(d); };
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Bakes the facet light and the haze into a geo's colours (in place, from `from` on): lit = c * (0.72 + 0.34 * max(0, n . sun)), then
// mixed toward `haze` by hazeAt(y) (0..1).
function bake(g, from, haze, hazeAt) {
  const L = SKY.sunDir, ll = Math.hypot(...L);
  for (let i = from; i < g.positions.length / 3; i++) {
    const n = [g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]];
    const k = 0.72 + 0.34 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll) + 0.06 * Math.max(0, n[1]);
    const c = [g.colors[i * 4] * k, g.colors[i * 4 + 1] * k, g.colors[i * 4 + 2] * k].map((v) => Math.min(1, v));
    const out = mix(c, haze, clamp01(hazeAt(g.positions[i * 3 + 1])));
    g.colors[i * 4] = out[0]; g.colors[i * 4 + 1] = out[1]; g.colors[i * 4 + 2] = out[2];
  }
}

// Cotton-candy shading (unlit, baked): the sunny side lifts toward white, the underside toward lilac; a touch of haze.
function bakeCloud(g, from, haze, h) {
  const L = SKY.sunDir, ll = Math.hypot(...L), lil = PALETTE.lavB, W = [1, 0.98, 0.96];
  for (let i = from; i < g.positions.length / 3; i++) {
    const n = [g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]], lit = Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll);
    let c = [g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2]];
    c = mix(c, W, 0.35 * lit + 0.1 * Math.max(0, n[1]));
    c = mix(c, lil, 0.32 * Math.max(0, -n[1]));
    c = mix(c, haze, h);
    g.colors[i * 4] = c[0]; g.colors[i * 4 + 1] = c[1]; g.colors[i * 4 + 2] = c[2];
  }
}

// One smooth-coloured triangle (shared corners are not needed: the dome is drawn unlit). Indices written like kit.js tri (a, c, b) so the
// face is a front face from the `want` side.
function smoothTri(g, a, b, c, ca, cb, cc, want) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; n = n.map((v) => -v); }
  const l = Math.hypot(...n) || 1, k = g.positions.length / 3;
  for (const [p, q] of [[a, ca], [c, cc], [b, cb]]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / l, n[1] / l, n[2] / l); g.colors.push(q[0], q[1], q[2], 1); }
  g.indices.push(k, k + 1, k + 2);
  g.counts[g.part] = (g.counts[g.part] || 0) + 1;
}

// A cotton-candy cloud: 3-5 squashed low-poly puffs along its long axis (bottom puffs a little lilac), written far puff first.
function cloud(g, { x, y, z, s, colour, seed }) {
  const rnd = rng(seed), n = 3 + Math.floor(rnd() * 2), side = [-z, 0, x], sl = Math.hypot(side[0], side[2]) || 1;
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const f = (i - (n - 1) / 2) * 0.62 * s, r = s * (0.5 + 0.35 * (1 - Math.abs(i - (n - 1) / 2) / n) + 0.15 * rnd());
    puffs.push({ x: x + (side[0] / sl) * f, y: y + r * 0.25 * rnd(), z: z + (side[2] / sl) * f, r });
  }
  puffs.push({ x, y: y - s * 0.12, z, r: s * 0.55 }); // a flatter base puff under the middle
  puffs.sort((a, b) => Math.hypot(b.x, b.y, b.z) - Math.hypot(a.x, a.y, a.z));
  for (const p of puffs) ball(g, p.x, p.y, p.z, p.r, 6, PALETTE[colour], { sy: 0.62 });
}

// A far-range shape at bearing b, distance d (its foot at the range's foot elevation), height h (m over the eye), width w.
function rangeShape(g, look, b, d, h, w, rnd) {
  const c = polarB(d, b), foot = d * Math.tan(SKY.range.foot * DEG), C = (name) => PALETTE[name];
  const cols = look.cols, main = C(cols[0]), second = C(cols[1]), third = C(cols[2]);
  if (look.kind === "mesa") { // a layered cake mesa: cake with a cream filling stripe, a frosting top band, drips down the front
    const y1 = h, rot = rnd() * 60;
    frustum(g, c.x, c.z, w, w * 0.9, foot, h * 0.55, 6, main, { rot });
    frustum(g, c.x, c.z, w * 0.9, w * 0.88, h * 0.55, h * 0.66, 6, second, { rot });
    frustum(g, c.x, c.z, w * 0.88, w * 0.84, h * 0.66, y1 * 0.88, 6, main, { rot });
    frustum(g, c.x, c.z, w * 0.86, w * 0.8, y1 * 0.88, y1, 6, C(look.top), { rot, top: C(look.top) });
    dripRing(g, c, w * 0.865, y1 * 0.88, 6, rot, h * 0.12, C(look.top));
  } else if (look.kind === "ruin") { // crumbly biscuit ruins: a broken tower block beside a lower stump
    const rot = rnd() * 90;
    frustum(g, c.x, c.z, w * 0.75, w * 0.62, foot, h, 4, main, { rot, top: second });
    const o = polarB(w * 0.95, b + 90), lo = h * (0.45 + 0.2 * rnd());
    frustum(g, c.x + o.x, c.z + o.z, w * 0.5, w * 0.42, foot, lo, 4, third, { rot: rot + 20, top: second });
  } else if (look.kind === "spire") { // candy-cane spires among lavender meringue
    meringue(g, c, w, foot, h * 0.6, cols, rnd);
    const o = polarB(w * 0.4, b + 90);
    caneStick(g, [c.x + o.x, foot, c.z + o.z], [c.x + o.x, h, c.z + o.z], w * 0.16, [C("caneR"), C("pepW")], (h - foot) / 9);
    stick(g, [c.x + o.x, h, c.z + o.z], [c.x + o.x * 2.2, h + w * 0.2, c.z + o.z * 2.2], w * 0.16, C("caneR"));
  } else if (look.kind === "meringue") {
    meringue(g, c, w, foot, h, cols, rnd);
  } else { // an ice-cream mountain: a wafer-cone mountain with a big scoop on top and drips
    const rot = rnd() * 60, scoop = C(SCOOPS[Math.floor(rnd() * SCOOPS.length)]);
    frustum(g, c.x, c.z, w, w * 0.62, foot, h * 0.62, 7, C("waferB"), { rot, alt: [C("waferB"), C("waferTan")] });
    ball(g, c.x, h * 0.62, c.z, w * 0.7, 8, scoop, { sy: (h * 0.38) / (w * 0.7), half: true });
    dripRing(g, c, w * 0.64, h * 0.63, 7, rot, h * 0.16, scoop);
  }
}
function meringue(g, c, w, foot, h, cols, rnd) { // a swirled meringue peak: 3 stacked twisting frusta to a point
  const C = (name) => PALETTE[name], rot = rnd() * 60;
  frustum(g, c.x, c.z, w, w * 0.7, foot, h * 0.35, 6, C(cols[0]), { rot });
  frustum(g, c.x, c.z, w * 0.7, w * 0.38, h * 0.35, h * 0.7, 6, C(cols[1]), { rot: rot + 30 });
  frustum(g, c.x, c.z, w * 0.38, 0.01, h * 0.7, h, 6, C(cols[2]), { rot: rot + 60 });
}
function dripRing(g, c, r, y, n, rot, len, colour) { // drips on every face of an n-gon (radius r at height y), pointing down
  for (let k = 0; k < n; k++) {
    const a0 = (rot + (k * 360) / n) * DEG, a1 = (rot + ((k + 1) * 360) / n) * DEG, am = (a0 + a1) / 2;
    const P = (a, dy, rr = r) => [c.x + rr * Math.cos(a), y + dy, c.z + rr * Math.sin(a)];
    const out = [Math.cos(am), 0, Math.sin(am)], L = len * (0.6 + 0.4 * ((k * 5) % 3) / 2);
    for (const f of [0.3, 0.7]) {
      const q0 = a0 + (a1 - a0) * (f - 0.1), q1 = a0 + (a1 - a0) * (f + 0.1), qm = a0 + (a1 - a0) * f;
      tri(g, P(q0, 0.2, r * 1.01), P(q1, 0.2, r * 1.01), P(qm, -L * (f === 0.3 ? 1 : 0.7), r * 1.01), colour, out);
    }
  }
}

/** The hub sky. top / bottom = candy.json "sky" [top, bottom], haze = the fog colour (hex strings). */
export function hubSkyGeometry({ top = "#F3A6C6", bottom = "#FFDCC0", haze = "#F6D2C8" } = {}) {
  const counts = {};
  const T = hex(top), B = hex(bottom), H = hex(haze);
  const dome = newGeo(counts), drift = newGeo(counts);

  // ---- the dome (inside faces; smooth vertex colours) ----
  dome.part = "dome";
  const elevs = [-90, -20, -4, 0, 3, 8, 15, 26, 42, 62, 90];
  const colAt = (e) => {
    if (e <= 0) return H;
    if (e <= 8) return mix(H, B, Math.pow(e / 8, 0.8));
    const t = clamp01((e - 8) / 70);
    return mix(B, T, Math.pow(t, 0.75));
  };
  const P = (e, i) => { const a = (i / SKY.slices) * 2 * Math.PI, ce = Math.cos(e * DEG); return [SKY.R * ce * Math.cos(a), SKY.R * Math.sin(e * DEG), SKY.R * ce * Math.sin(a)]; };
  for (let r = 0; r < elevs.length - 1; r++) {
    const e0 = elevs[r], e1 = elevs[r + 1], c0 = colAt(e0), c1 = colAt(e1);
    for (let i = 0; i < SKY.slices; i++) {
      const a0 = P(e0, i), b0 = P(e0, i + 1), a1 = P(e1, i), b1 = P(e1, i + 1);
      const inward = [-(a0[0] + b1[0]) / 2, -(a0[1] + b1[1]) / 2, -(a0[2] + b1[2]) / 2];
      if (e0 > -90) smoothTri(dome, a0, b0, b1, c0, c0, c1, inward);
      if (e1 < 90) smoothTri(dome, a0, b1, a1, c0, c1, c1, inward);
    }
  }

  // ---- the pale sugar sun with a soft glow (smooth fans facing the eye) ----
  dome.part = "sun";
  { const S = SKY.sun, dir = [Math.cos(S.elev * DEG) * Math.cos(S.bearing * DEG), Math.sin(S.elev * DEG), Math.cos(S.elev * DEG) * Math.sin(S.bearing * DEG)];
    const ctr = dir.map((v) => v * S.dist), u0 = [-Math.sin(S.bearing * DEG), 0, Math.cos(S.bearing * DEG)];
    const v0 = [dir[1] * u0[2] - dir[2] * u0[1], dir[2] * u0[0] - dir[0] * u0[2], dir[0] * u0[1] - dir[1] * u0[0]];
    const ring = (ang) => Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * 2 * Math.PI, r = S.dist * Math.tan(ang * DEG); return [ctr[0] + (u0[0] * Math.cos(a) + v0[0] * Math.sin(a)) * r, ctr[1] + (u0[1] * Math.cos(a) + v0[1] * Math.sin(a)) * r, ctr[2] + (u0[2] * Math.cos(a) + v0[2] * Math.sin(a)) * r]; });
    const sky = colAt(S.elev), sunC = hex("#FFF8EA"), glowC = mix(sky, hex("#FFF1DC"), 0.55), toEye = dir.map((v) => -v);
    const g0 = ring(S.r * 1.05), g1 = ring(S.glow), disc = ring(S.r);
    for (let k = 0; k < 16; k++) { const j = (k + 1) % 16; smoothTri(dome, g0[k], g0[j], g1[j], glowC, glowC, sky, toEye); smoothTri(dome, g0[k], g1[j], g1[k], glowC, sky, sky, toEye); }
    for (let k = 0; k < 16; k++) smoothTri(dome, ctr, disc[k], disc[(k + 1) % 16], sunC, sunC, sunC, toEye); }

  // ---- low clouds near the horizon (behind the far range) ----
  dome.part = "clouds";
  const cloudCols = ["meadow", "marsh", "lavB", "van", "meadow", "marsh"];
  const fixed = [];
  { const rnd = rng(911);
    for (let i = 0; i < SKY.lowClouds; i++) {
      const b = (i * 360) / SKY.lowClouds + 17 + rnd() * 20, e = 6 + rnd() * 6, d = 183, s = 9 + rnd() * 5;
      const p = polarB(d * Math.cos(e * DEG), b);
      fixed.push({ x: p.x, y: d * Math.sin(e * DEG), z: p.z, s, colour: cloudCols[i % cloudCols.length], seed: 100 + i });
    }
    fixed.sort((a, b) => Math.hypot(b.x, b.y, b.z) - Math.hypot(a.x, a.y, a.z));
    const k0 = dome.positions.length / 3;
    for (const c of fixed) cloud(dome, c);
    bakeCloud(dome, k0, H, 0.22); }

  // ---- the far range (spoke palettes in their directions, ice-cream mountains between) ----
  dome.part = "range";
  { const rnd = rng(4242), shapes = [];
    for (let b = 0; b < 360; b += 13 + rnd() * 5) {
      const near = SPOKE_LOOKS.map((s) => ({ s, d: angDiff(b, s.bearing) })).sort((p, q) => p.d - q.d)[0];
      const look = near.d < 24 ? near.s : { kind: "scoop", cols: ["waferB", "waferTan", "van"], top: "van" };
      const d = SKY.range.dist[0] + rnd() * (SKY.range.dist[1] - SKY.range.dist[0]);
      const h = look.kind === "spire" ? 28 + rnd() * 6 : look.kind === "meringue" ? 18 + rnd() * 8 : look.kind === "scoop" ? 16 + rnd() * 8 : 14 + rnd() * 8;
      const w = look.kind === "spire" ? 12 + rnd() * 3 : 15 + rnd() * 8;
      shapes.push({ look, b, d, h, w, seed: Math.floor(rnd() * 1e6) });
    }
    shapes.sort((p, q) => q.d - p.d); // far first (no depth write: painter's order)
    const k0 = dome.positions.length / 3;
    for (const s of shapes) rangeShape(dome, s.look, s.b, s.d, s.h, s.w, rng(s.seed));
    const footY = SKY.range.dist[0] * Math.tan(SKY.range.foot * DEG);
    bake(dome, k0, H, (y) => 0.42 + 0.42 * clamp01((12 - y) / (12 - footY)));
    // the ridge: one continuous low range IN FRONT of the peaks (drawn after them: only their summits show over it, so even from
    // Tier 3 they read as a mountain range, not towers); smooth colours from the nearest spoke's palette, hazed
    { const Rr = SKY.range.ridge, n = SKY.range.ridgeSeg, footY = Rr * Math.tan(SKY.range.foot * DEG), rr = rng(77);
      const tops = Array.from({ length: n }, (_, k) => 3.5 + 5 * rr() + 2.5 * Math.sin((k / n) * 2 * Math.PI * 3 + 1.1));
      const colAtB = (b) => { const near = SPOKE_LOOKS.map((q) => ({ q, d: angDiff(b, q.bearing) })).sort((p, q) => p.d - q.d)[0];
        const c = near.d < 30 ? PALETTE[near.q.cols[1]] : PALETTE.waferB; return c; };
      const P2 = (k, y) => { const p = polarB(Rr, (k * 360) / n); return [p.x, y, p.z]; };
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n, b0 = (k * 360) / n, b1 = (k1 * 360) / n;
        const cTop0 = mix(colAtB(b0), H, 0.55), cTop1 = mix(colAtB(b1), H, 0.55), cFoot = mix(colAtB(b0), H, 0.85), cFoot1 = mix(colAtB(b1), H, 0.85);
        const a = P2(k, footY), b = P2(k1, footY), c = P2(k1, tops[k1]), d = P2(k, tops[k]), inward = [-(a[0] + b[0]) / 2, 0, -(a[2] + b[2]) / 2];
        smoothTri(dome, a, b, c, cFoot, cFoot1, cTop1, inward); smoothTri(dome, a, c, d, cFoot, cTop1, cTop0, inward);
      } } }

  // ---- the drifting clouds (higher: they never pass in front of the far range) ----
  drift.part = "clouds";
  const moving = [];
  { const rnd = rng(733);
    for (let i = 0; i < SKY.driftClouds; i++) {
      const b = (i * 360) / SKY.driftClouds + rnd() * 30, e = 22 + rnd() * 16, d = 135 + rnd() * 35, s = 8 + rnd() * 6;
      const p = polarB(d * Math.cos(e * DEG), b);
      moving.push({ x: p.x, y: d * Math.sin(e * DEG), z: p.z, s, colour: cloudCols[(i + 2) % cloudCols.length], seed: 300 + i });
    }
    moving.sort((a, b) => Math.hypot(b.x, b.y, b.z) - Math.hypot(a.x, a.y, a.z));
    for (const c of moving) cloud(drift, c);
    bakeCloud(drift, 0, H, 0.08); }

  const tris = (dome.indices.length + drift.indices.length) / 3;
  return { dome, drift, tris, counts, clouds: { fixed, drift: moving } };
}

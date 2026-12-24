// T139b: the seal object of Spoke 4's courtyard (pure geometry: no Babylon, no DOM; the kit format of kit.js: flat facets, palette colours
// + the seal purples). A cute, chunky thing worth walking to: a round stepped biscuit-stone pedestal (a plate with an icing collar and drips
// over a carved band and a fluted shaft) crowned by a big purple boiled-candy seal medallion (faceted, its face flat with an embossed star rune
// and a rune ring, a necklace of sugar pearls round its edge) and 4 peppermint knobs on the plate's rim.
//
//   drawSealPedestal(gB, gS, s)   the static part, into a cell's biscuit geo (plate, band, shaft: baked biscuit) and sugar geo (icing collar,
//                                 drips, the 4 knobs); s = json.ruins.seals[i] { x, z, rim, bottom, r, rCol, knobs: [[x, z]], knobR, knobH }.
//                                 The plate's top ring IS the rim disc's collision top (s.rim); the knobs' tops their discs' tops.
//   sealMedallionGeo({ lit, scale }) the medallion in its own frame: its flat face at y = 0 (= the medallion disc's collision top), radius
//                                 SEAL_GEO.rMed * scale; the actor (actors/hazards.js createSealGlow) places it and sinks it SEALS.sink when lit.
//                                 Dark: muted dusky purples, the rune dim. Lit: bright lilac, the rune and pearls near white (drawn glowing).
//   sealBeamGeo(h)                the soft purple sparkle column over an unlit seal (a slim light core and crystals spiralling up h m)
//   sealCrystalsGeo(r)            the sugar crystals that float round a lit seal (6 octahedra on a ring of radius r, at about 1 m)
//   sealRingSpots(gate)           the three sockets of the gate's seal ring (json.ruins.gate): [{ x, y, z, yaw (the way the face looks) }],
//                                 SEAL_GEO.ring.scale = the small medallions' scale; drawSealRingFrame(gB, gS, gate) draws its round frame.
// Budgets (tests/dessert-s4.test.mjs): pedestal + medallion + beam <= 900 triangles.
import { col, newGeo, tri, quad, frustum, drips, UP, DOWN } from "./kit.js";

export const SEAL_GEO = {
  rMed: 1.3,        // the medallion's radius (scale 1)
  n: 16,            // its facets round
  bevel: 0.86,      // its flat face reaches this share of the radius, then a faceted bevel 0.035 m down to the edge
  drop: 0.035,
  depth: 0.3,       // its body reaches 0.3 m under the face (into the plate: hidden even when sunk)
  rune: { out: 0.5, in: 0.22, h: 0.02 },     // the embossed star (share of the radius; m over the face)
  ring: { r0: 0.66, r1: 0.73, h: 0.012, n: 10, scale: 0.26, at: 0.56, plaque: 1.05 }, // the rune ring; the gate's ring (sockets at 0.56 m, plaque radius)
  pearls: 10,
  pearl: 0.065,
  plate: 0.32,      // the pedestal: plate thickness under the rim
  band: [1.85, 0.18], // the carved band under the plate (radius, height)
  shaft: 1.7,
  nPed: 16,
};
// The seal purples (the flow map's `seal` #9B5DE5, lighter / darker tones) and the dusky dark-state tones.
const hx = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const SEAL_COLS = {
  base: hx("#9B5DE5"), light: hx("#C9B6F0"), dark: hx("#6A3AA8"),
  dusk: hx("#5E4683"), duskD: hx("#47335F"), duskL: hx("#7D67A0"), runeDim: hx("#9C8BB8"),
  glow: hx("#E7D9FF"), glowW: hx("#FFFFFF"), glowP: hx("#C79BFF"),
};

// a closed octahedron (a sugar pearl / crystal) at c, half size s (y stretched by sy)
function octa(g, c, s, colour, sy = 1) {
  const V = [[c[0], c[1] + s * sy, c[2]], [c[0], c[1] - s * sy, c[2]], [c[0] + s, c[1], c[2]], [c[0] - s, c[1], c[2]], [c[0], c[1], c[2] + s], [c[0], c[1], c[2] - s]];
  for (const [i, j, m] of [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]]) {
    const C = [(V[i][0] + V[j][0] + V[m][0]) / 3 - c[0], (V[i][1] + V[j][1] + V[m][1]) / 3 - c[1], (V[i][2] + V[j][2] + V[m][2]) / 3 - c[2]];
    tri(g, V[i], V[j], V[m], colour, C);
  }
}
// a closed prism over a star / ring outline: top at y1, sides, bottom at y0 (outline [[x, z]] counter-clockwise or not: normals by centre)
function ringBand(g, r0, r1, y0, y1, n, colour) {
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, P = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r], m = (a0 + a1) / 2, out = [Math.cos(m), 0, Math.sin(m)];
    quad(g, P(r0, a0, y1), P(r1, a0, y1), P(r1, a1, y1), P(r0, a1, y1), colour, UP);
    quad(g, P(r0, a0, y0), P(r1, a0, y0), P(r1, a1, y0), P(r0, a1, y0), colour, DOWN);
    quad(g, P(r1, a0, y0), P(r1, a1, y0), P(r1, a1, y1), P(r1, a0, y1), colour, out);
    quad(g, P(r0, a0, y0), P(r0, a1, y0), P(r0, a1, y1), P(r0, a0, y1), colour, out.map((v) => -v));
  }
}

/** The medallion (see the header). Returns a kit geo ({ positions, normals, colors, indices, counts }). */
export function sealMedallionGeo(o = {}) {
  const S = o.scale || 1, lit = !!o.lit, G = SEAL_GEO, g = o.g || newGeo();
  const R = G.rMed * S, n = G.n, rb = R * G.bevel, drop = G.drop * S, depth = G.depth * S;
  const C = SEAL_COLS, face = lit ? C.glowP : C.dusk, faceL = lit ? C.glow : C.duskL, side = lit ? C.base : C.duskD, sideL = lit ? C.light : C.dusk;
  const P = (r, k, y) => { const a = (k / n) * 2 * Math.PI; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let k = 0; k < n; k++) {
    const hi = k === 2 || k === 3 || k === 10; // the sugar gloss: a few lighter facets
    tri(g, [0, 0, 0], P(rb, k, 0), P(rb, k + 1, 0), hi ? faceL : face, UP); // the flat face
    const m = ((k + 0.5) / n) * 2 * Math.PI, out = [Math.cos(m), 0, Math.sin(m)];
    quad(g, P(rb, k, 0), P(R, k, -drop), P(R, k + 1, -drop), P(rb, k + 1, 0), k % 2 ? faceL : face, [out[0] * drop, R - rb, out[2] * drop]); // the faceted bevel
    quad(g, P(R, k, -drop), P(R, k, -depth), P(R, k + 1, -depth), P(R, k + 1, -drop), k % 2 ? sideL : side, out); // the side
    tri(g, [0, -depth, 0], P(R, k, -depth), P(R, k + 1, -depth), side, DOWN); // the bottom
  }
  // the embossed star rune (closed: its bottom just under the face)
  const rs = G.rune, star = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI + Math.PI / 2, r = (k % 2 ? rs.in : rs.out) * R; star.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const rc = lit ? C.glowW : C.runeDim, ry = rs.h * S, rb0 = -0.01 * S;
  for (let k = 0; k < 10; k++) {
    const a = star[k], b = star[(k + 1) % 10];
    tri(g, [0, ry, 0], [a[0], ry, a[1]], [b[0], ry, b[1]], rc, UP);
    tri(g, [0, rb0, 0], [a[0], rb0, a[1]], [b[0], rb0, b[1]], rc, DOWN);
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ex = b[0] - a[0], ez = b[1] - a[1], nx = ez, nz = -ex, sg = nx * mx + nz * mz > 0 ? 1 : -1;
    quad(g, [a[0], rb0, a[1]], [b[0], rb0, b[1]], [b[0], ry, b[1]], [a[0], ry, a[1]], rc, [nx * sg, 0, nz * sg]);
  }
  // the rune ring round the star
  ringBand(g, G.ring.r0 * R, G.ring.r1 * R, -0.01 * S, G.ring.h * S, G.ring.n, lit ? C.glowW : C.duskL);
  // the sugar pearls set into its edge (their tops at the face's height; they stand 0.065 m out of its side, under the face)
  for (let k = 0; k < G.pearls; k++) { const a = ((k + 0.5) / G.pearls) * 2 * Math.PI, s = G.pearl * S, rr = R; octa(g, [Math.cos(a) * rr, -s, Math.sin(a) * rr], s, lit ? C.glowW : C.light); }
  return g;
}

/** The static pedestal (see the header): biscuit parts into gB, icing / knobs into gS. */
export function drawSealPedestal(gB, gS, s) {
  const G = SEAL_GEO, n = G.nPed, R = s.r, rim = s.rim, y0 = rim - G.plate, rr = R * 0.985, rin = G.rMed * 0.92; // (T142: its corners inside the collider (they reached 4-6 cm past it, into her way); the faces 1.5-3.5 cm in: the T138b standing rule holds)
  const [bandR, bandH] = G.band, yb = y0 - bandH;
  // the plate: its top ring (the walkable rim, flat at `rim`), its side, the underside of its overhang
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, P = (r, a, y) => [s.x + Math.cos(a) * r, y, s.z + Math.sin(a) * r];
    quad(gB, P(rin, a0, rim), P(rr, a0, rim), P(rr, a1, rim), P(rin, a1, rim), col("graham"), UP);
    quad(gB, P(bandR, a0, y0), P(rr, a0, y0), P(rr, a1, y0), P(bandR, a1, y0), col("grahamD"), DOWN);
    quad(gB, P(G.shaft, a0, yb), P(bandR, a0, yb), P(bandR, a1, yb), P(G.shaft, a1, yb), col("grahamD"), DOWN);
  }
  frustum(gB, s.x, s.z, rr, rr, y0, rim - 0.12, n, col("graham"), {});
  frustum(gS, s.x, s.z, rr * 1.004, rr * 1.004, rim - 0.12, rim - 0.015, n, col("frost"), {}); // the icing collar round the plate's top edge
  for (let k = 0; k < n; k += 2) { const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI; drips(gS, [s.x + Math.cos(a0) * rr * 1.004, s.z + Math.sin(a0) * rr * 1.004], [s.x + Math.cos(a1) * rr * 1.004, s.z + Math.sin(a1) * rr * 1.004], rim - 0.11, 1, 0.3 + 0.12 * (k % 3), col("frost"), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]); }
  // the carved band (two tones, a groove look) and the fluted shaft down to its bottom
  frustum(gB, s.x, s.z, bandR, bandR, yb, y0, n, col("grahamD"), { alt: [col("grahamD"), col("waffle2")] });
  const ym = Math.max(s.bottom, yb - 1.3); // (the fluted top of the shaft in two tones, plain toasted graham below it)
  frustum(gB, s.x, s.z, G.shaft, G.shaft, ym, yb, n, col("biscuit"), { alt: [col("biscuit"), col("graham")] });
  if (ym > s.bottom + 1e-6) frustum(gB, s.x, s.z, G.shaft, G.shaft, s.bottom, ym, n, col("grahamD"), {});
  // the 4 peppermint knobs on the rim (flat tops = their discs' tops): striped sides, a red / white swirl on top
  for (const [x, z] of s.knobs || []) {
    const kr = s.knobR, top = rim + s.knobH, nk = 8;
    for (let k = 0; k < nk; k++) {
      const a0 = (k / nk) * 2 * Math.PI, a1 = ((k + 1) / nk) * 2 * Math.PI, P = (r, a, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r], m = (a0 + a1) / 2;
      quad(gS, P(kr, a0, rim - 0.02), P(kr, a1, rim - 0.02), P(kr, a1, top), P(kr, a0, top), col(k % 2 ? "pepR" : "pepW"), [Math.cos(m), 0, Math.sin(m)]);
      tri(gS, [x, top, z], P(kr, a0 + 0.35, top), P(kr, a1 + 0.35, top), col(k % 2 ? "pepW" : "pepR"), UP);
    }
  }
}

/** The sparkle column over an unlit seal: a slim lilac core and 12 crystals spiralling up `h` m (its own frame, the medallion's face at 0). */
export function sealBeamGeo(h = 7.5) {
  const g = newGeo(), C = SEAL_COLS, t = 0.09;
  const sq = (y) => [[t, y, t], [-t, y, t], [-t, y, -t], [t, y, -t]];
  const a = sq(0.25), b = sq(h);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, m = [(a[k][0] + a[j][0]) / 2, 0, (a[k][2] + a[j][2]) / 2]; quad(g, a[k], a[j], b[j], b[k], C.glow, m); }
  quad(g, ...b, C.glow, UP); quad(g, ...a, C.glow, DOWN);
  for (let k = 0; k < 12; k++) { const f = (k + 0.5) / 12, an = k * 2.2, r = 0.38 + 0.3 * f, s = 0.16 + 0.16 * f; octa(g, [Math.cos(an) * r, 0.5 + f * (h - 0.6), Math.sin(an) * r], s, k % 3 === 2 ? C.glowW : k % 2 ? C.glowP : C.light, 1.6); }
  return g;
}

/** The sugar crystals that float round a lit seal (6 closed octahedra on a ring of radius r, about 1 m up). */
export function sealCrystalsGeo(r = 1.6) {
  const g = newGeo(), C = SEAL_COLS;
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI; octa(g, [Math.cos(a) * r, 1.0 + 0.15 * (k % 2), Math.sin(a) * r], 0.16, k % 2 ? C.glowW : C.glowP, 1.6); }
  return g;
}

/** The gate's seal ring: 3 sockets on a round plaque over the arch's keystone, on its courtyard side (gate = json.ruins.gate). */
export function sealRingSpots(gate) {
  const G = SEAL_GEO.ring, fx = Math.sin(gate.yaw), fz = Math.cos(gate.yaw), rx = fz, rz = -fx, cy = gate.y + gate.h + 0.6 + 2.3, off = gate.pier * 0.45 + 0.12;
  const c = { x: gate.x - fx * off, z: gate.z - fz * off };
  return [90, 210, 330].map((deg) => { const a = (deg * Math.PI) / 180; return { x: c.x + rx * Math.cos(a) * G.at, y: cy + Math.sin(a) * G.at, z: c.z + rz * Math.cos(a) * G.at, yaw: gate.yaw + Math.PI, centre: { x: c.x, y: cy, z: c.z } }; });
}
/** The round plaque of the gate's seal ring (biscuit, an icing rim, 3 dark sockets) standing on the arch's courtyard face. */
export function drawSealRingFrame(gB, gS, gate) {
  const G = SEAL_GEO.ring, fx = Math.sin(gate.yaw), fz = Math.cos(gate.yaw), rx = fz, rz = -fx, spots = sealRingSpots(gate), c = spots[0].centre, n = 16;
  const back = gate.pier * 0.45 - 0.02, front = gate.pier * 0.45 + 0.1; // (from just inside the arch's face out to 0.1 m in front of it)
  const P = (r, a, d) => [gate.x - fx * d + rx * Math.cos(a) * r, c.y + Math.sin(a) * r, gate.z - fz * d + rz * Math.cos(a) * r];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, m = (a0 + a1) / 2, out = [rx * Math.cos(m), Math.sin(m), rz * Math.cos(m)];
    tri(gB, P(0, 0, front), P(G.plaque, a0, front), P(G.plaque, a1, front), col("graham"), [-fx, 0, -fz]);
    quad(gS, P(G.plaque, a0, back), P(G.plaque, a1, back), P(G.plaque, a1, front + 0.02), P(G.plaque, a0, front + 0.02), col("frost"), out);
    quad(gS, P(G.plaque, a0, front + 0.02), P(G.plaque, a1, front + 0.02), P(G.plaque * 0.9, a1, front + 0.02), P(G.plaque * 0.9, a0, front + 0.02), col("frost"), [-fx, 0, -fz]);
  }
  for (const sp of spots) { // a dark round socket behind each small medallion
    const r = SEAL_GEO.rMed * G.scale * 1.12, ca = [(sp.x - c.x) * rx + (sp.z - c.z) * rz, sp.y - c.y];
    for (let k = 0; k < 10; k++) { const a0 = (k / 10) * 2 * Math.PI, a1 = ((k + 1) / 10) * 2 * Math.PI, Q = (a) => [gate.x - fx * (front + 0.006) + rx * (ca[0] + Math.cos(a) * r), c.y + ca[1] + Math.sin(a) * r, gate.z - fz * (front + 0.006) + rz * (ca[0] + Math.cos(a) * r)]; tri(gS, [gate.x - fx * (front + 0.006) + rx * ca[0], c.y + ca[1], gate.z - fz * (front + 0.006) + rz * ca[0]], Q(a0), Q(a1), SEAL_COLS.duskD, [-fx, 0, -fz]); }
  }
}

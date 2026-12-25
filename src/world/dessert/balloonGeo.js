// T154: the giant cotton-candy hot air balloon on the Dessert Town hub's Tier 3 (owner 2026-12-25). Pure geometry: no Babylon, no DOM,
// tested in Node (tests/dessert-balloon.test.mjs) and walked by the T142 structure audit. balloon.js makes the meshes.
//   basketGeometry(b)  -> { geo, glaze, counts }: the strawberry-cheesecake basket in WORLD coordinates (b = hub.balloon, hubPlan.js
//                         balloonPlan): a ring of flat segments with a door gap (a golden graham-cracker crust band at the foot, the creamy
//                         pale-yellow cheesecake wall, a glossy red strawberry glaze cap with drips down the outside, a whole strawberry with
//                         its green leaves on the rim over every segment), the crumb floor inside (0.025 m proud), the 3 mooring ropes and
//                         their candy pegs. geo = matDessertOpaque (flat vertex colours), glaze = matDessertGlaze (the glaze cap, its drips
//                         and the berries: they shine; uvs = kit FLAT_UV, the glaze texture's plain band, so nothing flows).
//   envelopeGeometry(door) -> { geo, counts, pivotY }: the envelope and its rig in the SWAY PIVOT's frame (the rim's centre: x / z world-aligned,
//                         y = 0 at the rim top): the classic onion envelope (smooth shaded, lumpy, 36 fluffy tufts on it, 3 spun-sugar wisps
//                         curling off the crown, a darker throat inside the mouth), pastel blue with lilac / pink swirl bands (vertex colours,
//                         times the cotton-candy texture: cloudTex.js), the red liquorice mouth ring, 4 candy-cane load ropes down to the rim,
//                         the burner (a liquorice cross, a hanging sugar crystal, a small candle flame). One material (matDessertCotton).
//   balloonSway(t), swayPoint(p, s): the calm sway (pitch / roll about the pivot, a slow breath in y), as balloon.js sets it on the mesh.
// Sizes: BALLOON in hubPlan.js. The basket stands on the Tier 3 top (its foot sink m under it); only the envelope mesh moves.
import { BALLOON, polar } from "./hubPlan.js";
import { newGeo, tri, quad, UP, DOWN, blob, stick, caneStick, tubeAlong, torus, ball, FLAT_UV } from "./kit.js";
import { cloudImage } from "./cloudTex.js";

const DEG = Math.PI / 180;
// the colours (the basket's from the kit palette; the cotton candy's own pastels)
export const BALLOON_COLOURS = {
  crust: "graham", crustD: "grahamD", floor: "waffle2", cheese: [1.0, 0.93, 0.72], cheeseIn: [0.97, 0.89, 0.68],
  glaze: "pepR", glazeD: "cherry", berry: ["pepR", "cherry"], leaf: "limeB", moor: "licRed", peg: ["caneR", "pepW"], knob: ["mint", "lav", "meadow"],
  blue: [0.6, 0.8, 0.97], lilac: [0.83, 0.78, 0.99], pink: [0.99, 0.84, 0.93], light: [0.86, 0.94, 1.0], throat: [0.43, 0.55, 0.86],
  ring: "licRed", cross: "licorice", crystal: "lemon", flame: "lampY", rope: ["caneR", "pepW"],
};
const BC = BALLOON_COLOURS;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- the basket (world coordinates) ----
export function basketGeometry(b) {
  const K = BALLOON.basket, Bm = BALLOON.berries, M = BALLOON.moor, counts = {};
  const g = newGeo(counts), glaze = newGeo(counts, { uv: true });
  glaze.uvAt = () => FLAT_UV;
  const half = 180 / K.n, sec = 1 / Math.cos(half * DEG);
  const yB = b.y - K.sink, yC = b.y + K.crust, yG = b.y + K.h - K.glazeH, yT = b.y + K.h, roC = K.ro + K.crustOut, gi = K.ri - K.over, go = K.ro + K.over;
  const V = (r, bear, y) => { const p = polar(r * sec, bear); return [b.x + p.x, y, b.z + p.z]; }; // a ring corner: apothem r, at a corner bearing
  const out = (bear) => { const p = polar(1, bear); return [p.x, 0, p.z]; };
  const inw = (bear) => { const p = polar(1, bear); return [-p.x, 0, -p.z]; };
  const moorAt = b.moors.map((m) => m.bearing);
  // the wall: crust band, cheesecake, the glaze cap (on the glaze geo) per segment
  for (const s of b.segs) {
    const { b0, b1, bearing: m } = s;
    g.part = "balloonBasket"; glaze.part = "balloonGlaze";
    quad(g, V(roC, b0, yB), V(roC, b1, yB), V(roC, b1, yC), V(roC, b0, yC), BC.crust, out(m));            // the crust's outer face
    quad(g, V(K.ro, b0, yC), V(K.ro, b1, yC), V(roC, b1, yC), V(roC, b0, yC), BC.crustD, UP);             // its ledge (toasted)
    quad(g, V(K.ro, b0, yC), V(K.ro, b1, yC), V(K.ro, b1, yG), V(K.ro, b0, yG), BC.cheese, out(m));       // the cheesecake's outer face
    quad(g, V(K.ri, b0, yB), V(K.ri, b1, yB), V(K.ri, b1, yC), V(K.ri, b0, yC), BC.crust, inw(m));        // inside: the crust band
    quad(g, V(K.ri, b0, yC), V(K.ri, b1, yC), V(K.ri, b1, yG), V(K.ri, b0, yG), BC.cheeseIn, inw(m));     // inside: the cheesecake
    quad(g, V(K.ri, b0, yB), V(K.ri, b1, yB), V(roC, b1, yB), V(roC, b0, yB), BC.crustD, DOWN);           // the foot (under the tier top)
    quad(glaze, V(gi, b0, yT), V(gi, b1, yT), V(go, b1, yT), V(go, b0, yT), BC.glaze, UP);                // the glaze's top
    quad(glaze, V(go, b0, yG), V(go, b1, yG), V(go, b1, yT), V(go, b0, yT), BC.glaze, out(m));            // its outer lip
    quad(glaze, V(gi, b0, yG), V(gi, b1, yG), V(gi, b1, yT), V(gi, b0, yT), BC.glaze, inw(m));            // its inner lip
    quad(glaze, V(K.ro, b0, yG), V(K.ro, b1, yG), V(go, b1, yG), V(go, b0, yG), BC.glazeD, DOWN);         // the overhangs' undersides
    quad(glaze, V(gi, b0, yG), V(gi, b1, yG), V(K.ri, b1, yG), V(K.ri, b0, yG), BC.glazeD, DOWN);
    // two glaze drips down the outside (from the lip onto the face; none where a mooring rope is tied)
    if (!moorAt.some((q) => Math.abs((((q - m) % 360) + 540) % 360 - 180) < half)) {
      for (const [f, L] of [[0.3, 0.2 + ((s.k * 7) % 5) * 0.05], [0.72, 0.14 + ((s.k * 3) % 4) * 0.06]]) {
        const fa = f - 0.09, fb = f + 0.09, P = (ff, r, y) => { const A = V(r, b0, y), Bq = V(r, b1, y); return [A[0] + (Bq[0] - A[0]) * ff, y, A[2] + (Bq[2] - A[2]) * ff]; }; // (on the flat face)
        const rTop = go - 0.004, rBody = K.ro + 0.008;
        quad(glaze, P(fa, rTop, yG + 0.002), P(fb, rTop, yG + 0.002), P(fb - 0.02, rBody, yG - L * 0.55), P(fa + 0.02, rBody, yG - L * 0.55), BC.glaze, out(m));
        tri(glaze, P(fa + 0.02, rBody, yG - L * 0.55), P(fb - 0.02, rBody, yG - L * 0.55), P(f, rBody, yG - L), BC.glaze, out(m));
      }
    }
  }
  { // the two ends of the wall at the door (radial caps)
    const eA = b.segs[0].b0, eB = b.segs[b.segs.length - 1].b1;
    for (const [e, sg] of [[eA, -1], [eB, 1]]) {
      const t = polar(1, e + 90 * sg), nrm = [t.x, 0, t.z]; // facing into the opening
      g.part = "balloonBasket"; glaze.part = "balloonGlaze";
      quad(g, V(K.ri, e, yB), V(roC, e, yB), V(roC, e, yC), V(K.ri, e, yC), BC.crust, nrm);
      quad(g, V(K.ri, e, yC), V(K.ro, e, yC), V(K.ro, e, yG), V(K.ri, e, yG), BC.cheese, nrm);
      quad(glaze, V(gi, e, yG), V(go, e, yG), V(go, e, yT), V(gi, e, yT), BC.glaze, nrm);
    }
  }
  // the crumb floor inside (and a sill across the door to the crust's outer face), K.floor over the tier top
  g.part = "balloonFloor";
  const yF = b.y + K.floor, step = 360 / K.n, C = [b.x, yF, b.z];
  for (let k = 0; k < K.n; k++) {
    const m = b.door + k * step, b0 = m - half, b1 = m + half, wall = b.segs.some((s) => Math.abs((((s.bearing - m) % 360) + 540) % 360 - 180) < 1e-6);
    const r = wall ? K.ri : roC;
    tri(g, C, V(r, b0, yF), V(r, b1, yF), BC.floor, UP);
    if (!wall) quad(g, V(roC, b0, b.y - K.sink), V(roC, b1, b.y - K.sink), V(roC, b1, yF), V(roC, b0, yF), BC.crustD, out(m)); // the sill's lip
  }
  // the strawberries on the rim (glossy: glaze geo) with their leaves (opaque)
  const rimR = (K.ri + K.ro) / 2;
  b.segs.forEach((s, i) => {
    const p = polar(rimR, s.bearing), cx = b.x + p.x, cz = b.z + p.z, cy = yT + Bm.lift, r = Bm.r, sy = 1.12;
    glaze.part = "balloonBerry";
    blob(glaze, cx, cy, cz, r, 6, 3, BC.berry[i % 2], sy, (th) => ({ m: th <= Math.PI / 2 ? 1 : 1 - 0.42 * ((th - Math.PI / 2) / (Math.PI / 2)), dy: 0 }));
    g.part = "balloonLeaf";
    const top = cy + r * sy + 0.004;
    for (let q = 0; q < 3; q++) {
      const a = s.bearing + q * 120 + 25, A = polar(r * 1.05, a - 22), Bq = polar(r * 1.05, a + 22), T = polar(r * 0.12, a);
      tri(g, [cx + T.x, top + 0.006, cz + T.z], [cx + A.x, top - 0.035, cz + A.z], [cx + Bq.x, top - 0.035, cz + Bq.z], BC.leaf, UP);
    }
  });
  // the mooring ropes (a slight sag) and their candy pegs (a striped stick with a gumdrop knob)
  b.moors.forEach((mo, i) => {
    g.part = "balloonMoor";
    const a = mo.a, e = mo.b, mid = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 - 0.05, (a[2] + e[2]) / 2];
    tubeAlong(g, [a, mid, e], M.ropeR, 5, BC.moor);
    g.part = "balloonPeg";
    const pg = b.pegs[i];
    caneStick(g, [pg.x, b.y - K.sink, pg.z], [pg.x, pg.top, pg.z], M.pegT, BC.peg.map((c) => c), M.pegH / 2, 4);
    ball(g, pg.knob.x, pg.knob.y, pg.knob.z, M.knobR, 6, BC.knob[i % BC.knob.length], { sy: 0.8 });
  });
  return { geo: g, glaze, counts, tris: (g.indices.length + glaze.indices.length) / 3 };
}

// ---- the envelope and its rig (the sway pivot's frame) ----
let whiteUV = null;
/** The uv of the cotton-candy texture's brightest, flattest texel (the rig's plain colours: ropes, ring, burner; cloudTex.js). */
export function cottonWhiteUV() {
  if (whiteUV) return whiteUV;
  const img = cloudImage(), S = img.w;
  let best = -1, at = [0.5, 0.5];
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x, h = img.height[i], flat = Math.abs(img.height[i + 1] - img.height[i - 1]) + Math.abs(img.height[i + S] - img.height[i - S]);
    const v = img.data[i * 4] + img.data[i * 4 + 1] + img.data[i * 4 + 2] + h * 10 - flat * 60;
    if (v > best) { best = v; at = [(x + 0.5) / S, (y + 0.5) / S]; }
  }
  return (whiteUV = at);
}
// the envelope's profile: s 0 (the mouth) .. 0.5 (the equator, radius R) .. 1 (the crown); returns { h (over the mouth), r }
export function envelopeProfile(s) {
  const E = BALLOON.envelope, hc = E.h - E.R;
  if (s <= 0.5) { const t = s / 0.5; return { h: hc * t, r: E.mouthR + (E.R - E.mouthR) * (1 - Math.pow(1 - t, 1.6)) }; } // (a near-straight cone up to the round top)
  const ph = ((s - 0.5) / 0.5) * (Math.PI / 2);
  return { h: hc + E.R * Math.sin(ph), r: E.R * Math.cos(ph) };
}
const LUMP = 0.18;
const lumpAt = (th, s) => LUMP * smooth(0.02, 0.22, s) * (1 - smooth(0.86, 1, s)) * (0.6 * Math.sin(3 * th + 1.1 + 5 * s) + 0.4 * Math.sin(5 * th - 0.7 - 7 * s));
/** A point of the envelope's surface (pivot frame): th = bearing (radians, from +x toward +z), s as envelopeProfile. */
export function envelopePoint(th, s) {
  const E = BALLOON.envelope, y0 = E.mouthY - BALLOON.basket.h, P = envelopeProfile(s), r = Math.max(0, P.r + lumpAt(th, s));
  return [r * Math.cos(th), y0 + P.h, r * Math.sin(th)];
}
function envelopeNormal(th, s) {
  if (s >= 1 - 1e-9) return [0, 1, 0];
  const e = 1e-3, p = envelopePoint(th, s), ps = envelopePoint(th, Math.min(1, s + e)), pt = envelopePoint(th + e, s);
  const a = [ps[0] - p[0], ps[1] - p[1], ps[2] - p[2]], c = [pt[0] - p[0], pt[1] - p[1], pt[2] - p[2]];
  let n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const out = [p[0], 0, p[2]];
  if (n[0] * out[0] + n[2] * out[2] + n[1] * 0.0001 < 0) n = n.map((v) => -v);
  const l = Math.hypot(...n) || 1;
  return n.map((v) => v / l);
}
function cottonColour(th, s) {
  let c = BC.blue;
  const w1 = smooth(0.25, 0.85, Math.sin(3 * th + 7 * s)), w2 = smooth(0.55, 0.95, Math.sin(5 * th - 9 * s + 1.3));
  c = mix(c, BC.lilac, 0.78 * w1);
  c = mix(c, BC.pink, 0.6 * w2);
  c = mix(c, BC.light, 0.3 * smooth(0.62, 1, s));
  return mix(c, BC.throat, 0.35 * (1 - smooth(0, 0.18, s)));
}
export const ENVELOPE_MESH = { around: 32, rings: 16, tufts: 20, wisps: 3, seed: 15405, uTiles: 7, vTiles: 4.5 }; // (the texture's tiles round / up the envelope: about 3.5 m each; finer tiling shows the repeat)
export function envelopeGeometry(door = 0) {
  const E = BALLOON.envelope, K = BALLOON.basket, EM = ENVELOPE_MESH, counts = {};
  const g = newGeo(counts, { uv: true }), W = cottonWhiteUV();
  const y0 = E.mouthY - K.h;
  // a smooth-shaded vertex list (shared vertices) appended to g
  const sv = (p, n, c, uv) => { const k = g.positions.length / 3; g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(c[0], c[1], c[2], 1); g.uvs.push(uv[0], uv[1]); return k; };
  const st = (a, b, c) => { g.indices.push(a, c, b); g.counts[g.part] = (g.counts[g.part] || 0) + 1; if (g.trace) g.trace.push(g.part); }; // (a, b, c) counter-clockwise seen from outside -> Babylon's a, c, b
  // the envelope's skin
  g.part = "balloonEnvelope";
  const NA = EM.around, NR = EM.rings, grid = [];
  for (let j = 0; j < NR; j++) {
    const s = j / NR, row = [];
    for (let i = 0; i <= NA; i++) { const th = (i / NA) * 2 * Math.PI; row.push(sv(envelopePoint(th, s), envelopeNormal(th, s), cottonColour(th, s), [(i / NA) * EM.uTiles, s * EM.vTiles])); }
    grid.push(row);
  }
  for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NA; i++) { const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]; st(a, d, c); st(a, c, b); }
  { const top = envelopePoint(0, 1), pole = sv(top, [0, 1, 0], cottonColour(0, 1), [EM.uTiles / 2, EM.vTiles]); for (let i = 0; i < NA; i++) st(grid[NR - 1][i], pole, grid[NR - 1][i + 1]); }
  // the throat: a shallow darker cone inside the mouth (no see-through hole from below)
  { const apex = sv([0, y0 + 1.0, 0], [0, -1, 0], BC.throat, [0.5, 0.2]), ring = [];
    for (let i = 0; i <= NA; i++) { const th = (i / NA) * 2 * Math.PI, p = envelopePoint(th, 0); ring.push(sv([p[0] * 0.985, p[1] + 0.01, p[2] * 0.985], [-Math.cos(th) * 0.6, -0.8, -Math.sin(th) * 0.6], BC.throat, [(i / NA) * EM.uTiles, 0])); }
    for (let i = 0; i < NA; i++) st(ring[i + 1], apex, ring[i]); }
  // the tufts: flattened fluffy balls half sunk in the skin (smooth), lighter
  const r = rng(EM.seed);
  for (let q = 0; q < EM.tufts; q++) {
    const s = 0.24 + 0.72 * Math.sqrt(r()), th = r() * 2 * Math.PI, rt = 0.5 + 0.4 * r(), tone = r();
    const p = envelopePoint(th, s), n = envelopeNormal(th, s);
    const t1 = (() => { const v = [-Math.sin(th), 0, Math.cos(th)]; return v; })(), t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
    const c0 = [p[0] - n[0] * rt * 0.3, p[1] - n[1] * rt * 0.3, p[2] - n[2] * rt * 0.4];
    const base = mix(cottonColour(th, s), tone < 0.5 ? BC.light : tone < 0.78 ? BC.lilac : BC.pink, 0.18);
    const seg = 8, rings = 4, ids = [], fl = 0.55; // (fl: flattened along the skin's normal)
    const at = (ti, pi) => {
      const a = (Math.PI * ti) / rings, ph = (2 * Math.PI * pi) / seg + q, wob = 1 + 0.14 * Math.sin(pi * 2.1 + q + ti);
      const ca = Math.cos(a) * fl, sa = Math.sin(a) * wob, cp = Math.cos(ph), sp = Math.sin(ph);
      const d = [n[0] * ca + (t1[0] * cp + t2[0] * sp) * sa, n[1] * ca + (t1[1] * cp + t2[1] * sp) * sa, n[2] * ca + (t1[2] * cp + t2[2] * sp) * sa];
      const nn = [n[0] * Math.cos(a) / fl + (t1[0] * cp + t2[0] * sp) * Math.sin(a), n[1] * Math.cos(a) / fl + (t1[1] * cp + t2[1] * sp) * Math.sin(a), n[2] * Math.cos(a) / fl + (t1[2] * cp + t2[2] * sp) * Math.sin(a)];
      const l = Math.hypot(...nn) || 1;
      return sv([c0[0] + d[0] * rt, c0[1] + d[1] * rt, c0[2] + d[2] * rt], nn.map((v) => v / l), mix(base, BC.light, 0.25 * Math.cos(a) * Math.cos(a) * (Math.cos(a) > 0 ? 1 : 0)), [(th / (2 * Math.PI)) * EM.uTiles + 0.1 * cp * sa, s * EM.vTiles + 0.1 * sp * sa]);
    };
    const pole = at(0, 0), south = at(rings, 0);
    for (let ti = 1; ti < rings; ti++) { const row = []; for (let pi = 0; pi < seg; pi++) row.push(at(ti, pi)); ids.push(row); }
    for (let pi = 0; pi < seg; pi++) {
      const pn = (pi + 1) % seg;
      st(pole, ids[0][pi], ids[0][pn]);
      for (let ti = 0; ti < rings - 2; ti++) { st(ids[ti][pi], ids[ti + 1][pi], ids[ti + 1][pn]); st(ids[ti][pi], ids[ti + 1][pn], ids[ti][pn]); }
      st(south, ids[rings - 2][pn], ids[rings - 2][pi]);
    }
  }
  // the spun-sugar wisps curling off the crown (kit tubes: flat, plain uv)
  g.uvAt = () => W;
  for (let q = 0; q < EM.wisps; q++) {
    const th = (q / EM.wisps) * 2 * Math.PI + 0.6, s = 0.9 - 0.04 * q, p = envelopePoint(th, s), n = envelopeNormal(th, s), t1 = [-Math.sin(th), 0, Math.cos(th)];
    const t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
    const pts = [];
    for (let i = 0; i < 7; i++) { const k = i / 6, a = k * 4.2 + q, rr = 0.28 * k; pts.push([0, 1, 2].map((c) => p[c] - n[c] * 0.08 + n[c] * (0.62 * k) + (t1[c] * Math.cos(a) + t2[c] * Math.sin(a)) * rr)); }
    tubeAlong(g, pts, (i) => 0.075 * (1 - i / 7.5), 4, q % 2 ? BC.pink : BC.lilac);
  }
  // the rig: the liquorice mouth ring, the candy-cane load ropes down to the rim, the burner
  g.part = "balloonRig";
  torus(g, 0, y0, 0, E.mouthR, E.ringT, 16, 4, BC.ring);
  const RS = BALLOON.ropes, rimR = (K.ri + K.ro) / 2;
  for (const rel of RS.at) {
    const bear = (door + rel) * DEG;
    const a = [rimR * Math.cos(bear), -RS.sink, rimR * Math.sin(bear)], e = [E.mouthR * Math.cos(bear), y0, E.mouthR * Math.sin(bear)];
    caneStick(g, a, e, RS.r * 2, BC.rope, 0.32, 4);
  }
  stick(g, [-E.mouthR, y0, 0], [E.mouthR, y0, 0], 0.07, BC.cross); stick(g, [0, y0, -E.mouthR], [0, y0, E.mouthR], 0.07, BC.cross);
  { const c = 0.14, yt = y0 - 0.03, ym = y0 - 0.24, yb = y0 - 0.58, eq = [[c, 0], [0, c], [-c, 0], [0, -c]];
    for (let k = 0; k < 4; k++) { const a = eq[k], b2 = eq[(k + 1) % 4], A = [a[0], ym, a[1]], Bq = [b2[0], ym, b2[1]], m = [(a[0] + b2[0]) / 2, 0, (a[1] + b2[1]) / 2];
      tri(g, [0, yt, 0], A, Bq, BC.crystal, [m[0], 0.5, m[2]]); tri(g, [0, yb, 0], A, Bq, BC.crystal, [m[0], -0.5, m[2]]); } }
  ball(g, 0, y0 + 0.2, 0, 0.12, 6, BC.flame, { sy: 1.7 });
  g.uvAt = null;
  return { geo: g, counts, tris: g.indices.length / 3, pivotY: K.h };
}
/** T154: the whole balloon's geometry for the audit / the tests: { basket, glaze, envelope (pivot frame), pivot, tris, counts }. */
export function balloonGeometry(b) {
  const bk = basketGeometry(b), env = envelopeGeometry(b.door);
  return { basket: bk.geo, glaze: bk.glaze, envelope: env.geo, pivot: b.pivot, tris: bk.tris + env.tris, basketTris: bk.tris, envelopeTris: env.tris, counts: { ...bk.counts, ...env.counts } };
}

// ---- the sway (the envelope mesh's rotation / scaling; the basket and its colliders never move) ----
export function balloonSway(t) {
  const S = BALLOON.sway, k = 2 * Math.PI;
  return { rx: S.deg * DEG * Math.sin((k * t) / S.tx), rz: S.deg * DEG * Math.sin((k * t) / S.tz + 1.3), sy: 1 + S.breathe * Math.sin((k * t) / S.tb) };
}
/** A pivot-frame point p moved by the sway s, as Babylon draws it (scaling, then roll about z, then pitch about x; left-handed row vectors). */
export function swayPoint(p, s) {
  let [x, y, z] = [p[0], p[1] * s.sy, p[2]];
  { const c = Math.cos(s.rz), sn = Math.sin(s.rz); [x, y] = [x * c - y * sn, x * sn + y * c]; }
  { const c = Math.cos(s.rx), sn = Math.sin(s.rx); [y, z] = [y * c - z * sn, y * sn + z * c]; }
  return [x, y, z];
}

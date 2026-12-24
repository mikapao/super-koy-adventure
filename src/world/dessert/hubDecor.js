// T134: the Dessert Town hub dressing (pure geometry, no Babylon; tested in Node). Built from the kit (kit.js) in palette colours only:
//   - floor bits (biome sheet sprinkles / crumbItems / mallowItems): strawberry / mint / cherry sprinkles on the Tier 1 checker, crumbs along
//     the bridge and the courtyard rim, vanilla / cocoa / wafer sprinkles on the Tier 2 frosting terrace, a few sprinkles and mini mallows on
//     the Tier 3 cream top. Merged into the static hub mesh (decor, not colliders); each stands on its floor and off every collider footprint.
//   - the plaza props on Tier 1 (spots and colliders from hubPlan.js plazaProps): the Grand Sundae Fountain (basin, scoops, cherry; its
//     syrup pool and jets are glaze), the swirl lollipop trees (the discs are their own small meshes that spin, 7 s a turn), the scoop
//     border blocks with candy-cane corner posts, the plaza step blocks at the S1 / S2 spokes.
//   - the Tier 3 rim lamps (posts static; the lamp balls glaze, so they glow softly).
// hubDecor(hub, { g, glaze, counts }) writes into g (the static opaque geo) and glaze (the glaze geo, with uvs) and returns
// { lollies: [{ geo, pivot, yaw, phase, spin }], bits: [{ x, y, z, r, kind, floor, colour }], lamps: [{ x, y, z, colour }] }.
//
// The glaze material (hubGeo.js) has one small flow texture (glazeImage) whose u offset scrolls at GLAZE.rate tiles per second. A flowing
// surface maps u = -(distance along its flow) * k, so its pattern moves along the flow at rate / k metres per second (GLAZE.k per surface);
// rows v 0..0.31 are plain white (kit.js FLAT_UV: the lamps shine but do not move).
import { KIT, col, newGeo, tri, quad, UP, DOWN, canePost, cross, lathe, torus, tubeAlong, blob, ball, insetPoly } from "./kit.js";
import { inradius, polar, polyEdgeDist, FOUNTAIN, fountainScale } from "./hubPlan.js";
import { SPONGE } from "./spongeTex.js";

const DEG = Math.PI / 180;
export const GLAZE = {
  rate: 0.25,                                  // texture tiles per second (the one u-offset loop of the glaze material)
  k: { stream: 0.5, slide: 0.25, jet: 0.18, pool: 0.62 }, // tiles per metre: the stream flows 0.5 m/s, the slide 1 m/s, jets 1.4 m/s, ripples 0.4 m/s
  v: { pool: 0.6, jet: 0.9, streamA: 0.36, streamB: 0.96, slideA: 0.42, slideB: 0.86 },
};
export const BITS = { sprinkleY: 0.006, gap: 0.04, ring: [0.8, 0.83], t1Sprinkles: 1300, t2Sprinkles: 620, t3Sprinkles: 70, t3Mallows: 18, rimCrumbs: 120, bridgeCrumbs: 48 };
// T134b: the rim cupcakes (wrapper foot radius / top radius), the cane stripes
export const CUPCAKE = { foot: 0.72 };
const CANE_BAND = 0.45;

// ---- T146: the Grand Sundae Fountain of the owner's key art (team/art/dessert-fountain-ref.jpg = the Dessert Town intro picture 02) ----
// Heights from Tier 1's floor, radii from the fountain's axis (m), for basinR 3.0: everything is drawn x fountainScale (basinR / 3.0); the
// solid parts (the ring's blocks, the column) are hubPlan.js FOUNTAIN.
//   cup: a faceted waffle cup (16 sides, the wafer emboss as its waffle grid: one groove per facet edge, uTiles repeats round, a square per
//     vTile / 4 m up) on a short foot, flaring in three bands (the key art's horizontal ridges) up to its rim (prof[rim]), closed by a low
//     vanilla mound under the scoops, with a rolled lip (a torus) round the rim;
//   scoops: strawberry and vanilla side by side in the cup (across the fountain's `face`: strawberry on the left as seen from the key art's
//     camera; each `wide` fatter across that line, so the two fill the round cup), mint on top; each a ball with a soft wavy drip edge (a
//     frill a little below its middle, lobes hanging down) and tucked in under it;
//   cherry: a glossy cherry (a small sun glint) on the mint scoop, a bent stem;
//   drizzle: four chocolate streams (glaze, flowing) from under the mint scoop out over the rim like a dome cage and down into the pool
//     (bearings face +- 45 / 135), each widening into the pool, a crown round its foot and a ripple ring on the pool;
//   pool: the chocolate (glaze, ripple glints running outward) from the cup's foot to under the ring; the polluted swirl over it is the
//     T145 tint (riverMist.js fountainTintGeometry, the mist material, off when the river is clean);
//   ring: the biscuit blocks (FOUNTAIN.ring) as rounded slabs (corners chamfered, the top edge in two bevels) on the sponge material: the
//     baked crumb (spongeTex.js) as their crumb texture, mapped flat on every face inside one sponge layer (no cream stripe).
export const FOUNT = {
  cup: { n: 16, uTiles: 4, vTile: 1.44, rim: 9, prof: [[0, 0], [0.56, 0], [0.57, 0.07], [0.48, 0.1], [0.58, 0.5], [0.63, 0.53], [0.74, 0.93], [0.79, 0.96], [0.92, 1.38], [0.92, 1.42], [0.84, 1.42], [0.62, 1.53], [0, 1.6]], lip: { t: 0.075, n: 16, m: 5 } },
  scoops: [
    { name: "strawberry", colour: "straw", side: -1, off: 0.42, y: 1.72, r: 0.48, sy: 0.92, phase: 0.3, wide: 0.25 },
    { name: "vanilla", colour: "van", side: 1, off: 0.42, y: 1.72, r: 0.48, sy: 0.92, phase: 1.1, wide: 0.25 },
    { name: "mint", colour: "mint", side: 0, off: 0, y: 2.12, r: 0.46, sy: 0.82, phase: 0.7 },
  ],
  scoop: { seg: 12, rings: 8, th: 0.62 * Math.PI, w: 0.3, amp: 0.1, lobes: 4, sag: 0.05, tuck: 0.2 },
  cherry: { r: 0.19, sink: 0.06, seg: 10, stem: { r: 0.026, pts: [[0, 0.16, 0], [0.03, 0.3, 0], [0.11, 0.42, 0.02], [0.17, 0.47, 0.03]] }, glint: 0.045 },
  drizzle: { n: 4, r: 0.052, rEnd: 0.068, sides: 6, sub: 2, path: [[0.3, 2.0], [0.62, 2.1], [0.92, 1.98], [1.1, 1.7], [1.12, 1.42], [1.08, 0.9], [1.05, 0.3], [1.05, -0.02]], crown: { R: 0.1, t: 0.035, sy: 0.6 }, ripple: [0.2, 0.3] },
  pool: { r0: 0.5, rOut: 2.52, n: 32, ripple: 0.008 },
  block: { chamfer: 0.05, bev: [0.035, 0.05], drop: [0.015, 0.06], vBase: [1.0, 2.0] },
  colour: { cup: "waferB", foot: "waferTan", lip: "waffle", cap: "van", pool: "choc", drizzle: "cocoa", cherry: "cherry", stem: "crust", glint: "pepW", block: [["biscuit", "graham"], ["graham", "grahamD"]] },
};
const smooth01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// Catmull-Rom through pts ([x, y, z]), `sub` points per span.
function spline(pts, sub) {
  const out = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sub; j++) {
    const t = j / sub, p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)));
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
/** T146: the stack the drawing uses (y from Tier 1's top `top`): { poolY, cup: { y0, y1, r0, r1 }, lipTop, scoops: [{ name, x, y, z, r, sy,
 *  colour }], cherry: { x, y, z, r }, drizzles: [{ bearing, pts: [[x, y, z], ...] }] }. FO = hub.props.fountain ({ x, z, face }). */
export function fountainStack(FO, top = 0) {
  const C = FOUNT, fx = FO.x, fz = FO.z, poolY = top + FOUNTAIN.pool.y, face = Number.isFinite(FO.face) ? FO.face : -61, k = fountainScale(FO);
  const prof = C.cup.prof.map(([r, y]) => [r * k, y * k]), rim = prof[C.cup.rim];
  // the scoops' side axis: across the line of sight from the `face` bearing (the viewer's right = the bearing face + 90)
  const side = polar(1, face + 90);
  const scoops = C.scoops.map((q) => ({ name: q.name, colour: q.colour, x: fx + side.x * q.side * q.off * k, y: top + q.y * k, z: fz + side.z * q.side * q.off * k, r: q.r * k, sy: q.sy, phase: q.phase, wide: q.wide || 0, sideAt: ((face + 90) * Math.PI) / 180 }));
  const mint = scoops[2], cherryY = mint.y + mint.r * mint.sy + (C.cherry.r - C.cherry.sink) * k;
  const drizzles = [];
  for (let j = 0; j < C.drizzle.n; j++) {
    const b = face + 45 + j * 90, u = polar(1, b);
    drizzles.push({ bearing: b, pts: spline(C.drizzle.path.map(([r, y]) => [fx + u.x * r * k, top + (y < 0 ? y : y * k), fz + u.z * r * k]), C.drizzle.sub) });
  }
  return {
    k, poolY, face, side, prof, cup: { y0: top, y1: top + rim[1], r0: prof[3][0], r1: rim[0] }, lipTop: top + rim[1] + C.cup.lip.t * k, lip: C.cup.lip.t * k,
    scoops, cherry: { x: fx, y: cherryY, z: fz, r: C.cherry.r * k }, drizzles, drizzleR: C.drizzle.r * k, drizzleREnd: C.drizzle.rEnd * k,
    pool: { r0: C.pool.r0 * k, rOut: C.pool.rOut * k },
  };
}
/** T146: the factor a scoop's radius is bent by at (th, ph) (the wavy drip edge; `wide` fatter across the side axis at angle sideAt), and the drop of its lobes. */
export function scoopShape(th, ph, phase = 0, wide = 0, sideAt = 0) {
  const S = FOUNT.scoop, wave = 0.5 + 0.5 * Math.cos(S.lobes * ph + phase);
  const frill = Math.exp(-(((th - S.th) / S.w) ** 2));
  const tuck = th > S.th ? -S.tuck * smooth01((th - S.th - 0.15) / (Math.PI - S.th - 0.15)) : 0;
  const across = 1 + wide * Math.sin(ph - sideAt) ** 2;
  return { m: (1 + S.amp * frill * (0.7 + 0.3 * wave) + tuck) * across, dy: -S.sag * frill * wave };
}

// the fountain drawing (hubDecor): into g (opaque), glaze, wafer (the cup) and sponge (the ring)
function drawFountain(FO, top, { g, glaze, wafer, sponge }) {
  const C = FOUNT, K = fountainStack(FO, top), fx = FO.x, fz = FO.z, CO = C.colour, k = K.k;
  g.part = glaze.part = wafer.part = sponge.part = "fountain";
  // the waffle cup on its foot (wafer: u round it, one square per facet; v up the profile), capped; its rolled lip
  { const prof = K.prof, len = [0];
    for (let i = 1; i < prof.length; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const n = C.cup.n, rot = 0;
    const uvAt = wafer.uvs ? (p, seg, i) => {
      const r = Math.hypot(p[0] - fx, p[2] - fz), y = p[1] - top;
      let a = Math.atan2(p[2] - fz, p[0] - fx) - rot; const am = ((seg + 0.5) * 2 * Math.PI) / n;
      while (a < am - Math.PI) a += 2 * Math.PI; while (a > am + Math.PI) a -= 2 * Math.PI;
      if (r < 1e-6) a = am;
      const i0 = Math.max(0, i), i1 = Math.min(prof.length - 1, i + 1), d0 = Math.hypot(r - prof[i0][0], y - prof[i0][1]), d1 = Math.hypot(r - prof[i1][0], y - prof[i1][1]);
      return [(a / (2 * Math.PI)) * C.cup.uTiles, (d0 <= d1 ? len[i0] : len[i1]) / (C.cup.vTile * k)];
    } : null;
    lathe(wafer, fx, fz, prof.map(([r, y]) => [r, top + y]), n, col(CO.cup), { rot, uvAt, colour: (i) => col(i < 3 ? CO.foot : i >= C.cup.rim ? CO.cap : CO.cup) });
    const rim = prof[C.cup.rim];
    torus(g, fx, top + rim[1], fz, rim[0], K.lip, C.cup.lip.n, C.cup.lip.m, col(CO.lip));
  }
  // the scoops (strawberry, vanilla, mint), each with its wavy drip edge
  for (const q of K.scoops) blob(g, q.x, q.y, q.z, q.r, C.scoop.seg, C.scoop.rings, col(q.colour), q.sy, (th, ph) => scoopShape(th, ph, q.phase, q.wide, q.sideAt));
  // the cherry (a sun glint: the hub's sun comes from the north-east, high) and its bent stem
  { const ch = K.cherry, sun = [0.51, 0.7, 0.51];
    ball(g, ch.x, ch.y, ch.z, ch.r, C.cherry.seg, col(CO.cherry));
    const gr = C.cherry.glint * k, gd = ch.r - gr * 0.55;
    ball(g, ch.x + sun[0] * gd, ch.y + sun[1] * gd, ch.z + sun[2] * gd, gr, 6, col(CO.glint), { sy: 0.7 });
    const st = C.cherry.stem, sd = K.side;
    tubeAlong(g, st.pts.map(([a, y, b]) => [ch.x + (sd.x * a - sd.z * b) * k, ch.y + y * k, ch.z + (sd.z * a + sd.x * b) * k]), st.r * k, 4, col(CO.stem)); }
  // the pool: a ring of chocolate from the cup's foot to under the blocks; u runs inward, so its glints travel outward (ripples)
  const kP = GLAZE.k.pool, poolY = K.poolY;
  glaze.uvAt = (p) => [-Math.hypot(p[0] - fx, p[2] - fz) * kP, GLAZE.v.pool];
  { const P = C.pool, Q = (r, j) => { const q = polar(r, (j * 360) / P.n); return [fx + q.x, poolY, fz + q.z]; };
    for (let j = 0; j < P.n; j++) quad(glaze, Q(K.pool.r0, j), Q(K.pool.rOut, j), Q(K.pool.rOut, j + 1), Q(K.pool.r0, j + 1), col(CO.pool), UP); }
  // the four drizzle streams (flowing glaze: u = -(m along the stream) * k), a crown and a ripple ring where each meets the pool
  for (const d of K.drizzles) {
    const cum = [0]; for (let i = 1; i < d.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(d.pts[i][0] - d.pts[i - 1][0], d.pts[i][1] - d.pts[i - 1][1], d.pts[i][2] - d.pts[i - 1][2]));
    const kJ = GLAZE.k.jet, n = d.pts.length, D = C.drizzle;
    const nearest = (p) => { let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const e = Math.hypot(p[0] - d.pts[i][0], p[1] - d.pts[i][1], p[2] - d.pts[i][2]); if (e < bd) { bd = e; b = i; } } return b; };
    tubeAlong(glaze, d.pts, (i) => (i >= n - 2 ? K.drizzleREnd : K.drizzleR), D.sides, col(CO.drizzle), { uvAt: (p) => [-cum[nearest(p)] * kJ, GLAZE.v.jet] });
    const end = d.pts[n - 1];
    glaze.uvAt = null;
    torus(glaze, end[0], poolY + 0.004, end[2], D.crown.R * k, D.crown.t * k, 8, 3, col(CO.drizzle), { sy: D.crown.sy });
    glaze.uvAt = (p) => [-Math.hypot(p[0] - end[0], p[2] - end[2]) * kP * 2, GLAZE.v.pool];
    const [r0, r1] = D.ripple.map((r) => r * k), Q = (r, j) => [end[0] + r * Math.cos((j * Math.PI) / 6), poolY + C.pool.ripple, end[2] + r * Math.sin((j * Math.PI) / 6)];
    for (let j = 0; j < 12; j++) quad(glaze, Q(r0, j), Q(r1, j), Q(r1, j + 1), Q(r0, j + 1), col(CO.pool), UP);
  }
  glaze.uvAt = null;
  // the ring of biscuit blocks (sponge: the crumb texture flat on every face)
  FO.ring.forEach((b) => biscuitBlock(sponge, b, top, C.colour.block[b.tone]));
  return K;
}
// One rounded biscuit block: the trapezoid footprint (FOUNTAIN.ring corners) with chamfered corners, straight sides up to the top's
// bevels, the flat top at exactly b.top (her standing height), a closed bottom on the floor.
function biscuitBlock(geo, b, top, [colTop, colSide]) {
  const B = FOUNT.block, ch = B.chamfer, y0 = top, y1 = top + b.top;
  const Q = [];
  for (let i = 0; i < 4; i++) { // each corner cut by `ch` along both of its edges (counter-clockwise in (x, z))
    const p = b.corners[i], a = b.corners[(i + 3) % 4], c = b.corners[(i + 1) % 4];
    const to = (q) => { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return [p[0] + (dx / l) * ch, p[1] + (dz / l) * ch]; };
    Q.push(to(a), to(c));
  }
  const rings = [{ poly: Q, y: y0 }, { poly: Q, y: y1 - B.drop[1] }, { poly: insetPoly(Q, B.bev[0]), y: y1 - B.drop[0] }, { poly: insetPoly(Q, B.bev[1]), y: y1 }];
  const c = [b.x, b.z], u = [Math.sin(b.yaw), Math.cos(b.yaw)], t = [u[1], -u[0]]; // the block's axis (outward) and its width direction
  const vb = B.vBase[0] + ((b.i * 0.37) % 1) * (B.vBase[1] - B.vBase[0]), uo = b.i * 0.83; // each block its own patch of crumb
  const keep = geo.uvAt, uv = geo.uvs ? (fn) => { geo.uvAt = fn; } : () => {};
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], Bq = rings[r + 1];
    for (let i = 0; i < Q.length; i++) {
      const j = (i + 1) % Q.length, e = [A.poly[j][0] - A.poly[i][0], A.poly[j][1] - A.poly[i][1]], el = Math.hypot(e[0], e[1]), en = [e[0] / el, e[1] / el];
      const out = [en[1], (r ? 0.6 * r : 0), -en[0]]; // (CCW in (x, z): the outside is to the right of the edge)
      uv((p) => [(uo + (p[0] - A.poly[i][0]) * en[0] + (p[2] - A.poly[i][1]) * en[1]) / SPONGE.m, (vb + p[1] - y0) / SPONGE.h]);
      quad(geo, [A.poly[i][0], A.y, A.poly[i][1]], [A.poly[j][0], A.y, A.poly[j][1]], [Bq.poly[j][0], Bq.y, Bq.poly[j][1]], [Bq.poly[i][0], Bq.y, Bq.poly[i][1]], col(r ? colTop : colSide), out);
    }
  }
  const topP = rings[rings.length - 1].poly;
  uv((p) => [(uo + (p[0] - c[0]) * t[0] + (p[2] - c[1]) * t[1]) / SPONGE.m, (vb + 0.7 + (p[0] - c[0]) * u[0] + (p[2] - c[1]) * u[1]) / SPONGE.h]);
  for (let i = 1; i < topP.length - 1; i++) tri(geo, [topP[0][0], y1, topP[0][1]], [topP[i][0], y1, topP[i][1]], [topP[i + 1][0], y1, topP[i + 1][1]], col(colTop), UP);
  for (let i = 1; i < Q.length - 1; i++) tri(geo, [Q[0][0], y0, Q[0][1]], [Q[i][0], y0, Q[i][1]], [Q[i + 1][0], y0, Q[i + 1][1]], col(colSide), DOWN);
  geo.uvAt = keep;
}
export const LAMPS = { step: 18, from: -171, inset: 0.45, post: 0.75, r: 0.2, clear: 1.6 };

// The glaze flow texture: 64 x 32 RGBA. Rows 0..9 white; rows 10..31 = 11 bands of 2 rows, each a few light dashes (1.0) on 0.78 with a
// darker trail (0.7) behind each dash, so a scrolled surface shows moving glints. The pool band (v 0.6) has 2 short dashes (= ripple rings),
// the jet band (v 0.9) 4 short ones (= droplets).
export function glazeImage() {
  const W = 64, H = 32, data = new Uint8Array(W * H * 4);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const bands = [];
  for (let b = 0; b < 11; b++) {
    const vMid = (10 + b * 2 + 1) / H;
    const special = Math.abs(vMid - GLAZE.v.pool) < 0.04 ? { n: 2, len: 5 } : Math.abs(vMid - GLAZE.v.jet) < 0.04 ? { n: 4, len: 6 } : null;
    const n = special ? special.n : 2 + Math.floor(rnd() * 2), len = special ? special.len : 9 + Math.floor(rnd() * 9), ph = Math.floor(rnd() * 64);
    bands.push({ n, len, ph });
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 1;
    if (y >= 10) {
      const B = bands[Math.floor((y - 10) / 2)], period = W / B.n, q = (((x + B.ph) % period) + period) % period;
      v = q < B.len ? (q < 1 || q > B.len - 1 ? 0.92 : 1) : q < B.len + 3 ? 0.7 : 0.78;
    }
    const i = (y * W + x) * 4, c = Math.round(v * 255);
    data[i] = c; data[i + 1] = c; data[i + 2] = c; data[i + 3] = 255;
  }
  return { data, w: W, h: H };
}

// Deterministic random (the biome sheet's rng).
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- collider footprints (the floor bits keep off them) ----
/** The vertical range [y0, y1] of a collider piece. */
export function pieceSpan(p) {
  if (p.type === "ramp") return [Math.min(p.from.y, p.to.y) - 0.5, Math.max(p.from.y, p.to.y)];
  return [p.y - p.h / 2, p.y + p.h / 2];
}
/** Distance from (x, z) to the piece's footprint (negative inside, for discs; 0 inside for boxes / ramps). */
export function footDist(p, x, z) {
  if (p.type === "disc") return Math.hypot(x - p.x, z - p.z) - p.r;
  let cx, cz, w, d, c, s;
  if (p.type === "obox") { cx = p.x; cz = p.z; w = p.w; d = p.d; c = Math.cos(p.yaw || 0); s = Math.sin(p.yaw || 0); }
  else if (p.type === "ramp") {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    cx = (p.from.x + p.to.x) / 2; cz = (p.from.z + p.to.z) / 2; w = p.w; d = L; c = Math.cos(yaw); s = Math.sin(yaw);
  } else return Infinity;
  const dx = x - cx, dz = z - cz, lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ex = Math.max(0, Math.abs(lx) - w / 2), ez = Math.max(0, Math.abs(lz) - d / 2);
  return Math.hypot(ex, ez);
}
/** True when a bit at (x, y, z) (radius r, height h) would touch a collider other than `ownFloor` tags. */
export function bitBlocked(pieces, x, y, z, r, h = 0.3, ownFloor = []) {
  for (const p of pieces) {
    if (ownFloor.includes(p.tag)) continue;
    const [y0, y1] = pieceSpan(p);
    if (!(y < y1 - 1e-6 && y + h > y0 + 1e-6)) continue;
    if (footDist(p, x, z) < r) return true;
  }
  return false;
}

// The bridge deck height at z (the highest of the ramps that reach there, like collision.js), or null off the bridge.
function bridgeY(hub, z) {
  let best = null;
  for (const s of hub.bridge.segs) {
    const k = (s.yb - s.ya) / (s.zb - s.za);
    if (z < s.za - 0.03 || z > s.zb + 0.03) continue;
    const y = s.ya + k * (z - s.za);
    best = best === null ? y : Math.max(best, y);
  }
  return best;
}

// A tilted crumb (kit 10, on a sloped floor): an irregular 4-sided chunk whose foot corners follow yAt(x, z).
function crumbOn(g, { x, z, s, h, a, colour, top, yAt }) {
  const w = s / 2;
  const F = [[-w, -w * 0.8], [w, -w * 0.6], [w * 0.8, w], [-w * 0.9, w * 0.7]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]);
  const yb = F.map(([px, pz]) => yAt(px, pz) - 0.02);
  const C = col(colour), T = col(top || colour);
  const cx = x, cz = z, cy = yAt(x, z) - 0.02 + h;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, A = F[i], B = F[j];
    const out = [(A[0] + B[0]) / 2 - cx, 0, (A[1] + B[1]) / 2 - cz];
    quad(g, [A[0], yb[i], A[1]], [B[0], yb[j], B[1]], [B[0], yb[j] + h, B[1]], [A[0], yb[i] + h, A[1]], C, out);
    tri(g, [cx, cy, cz], [A[0], yb[i] + h, A[1]], [B[0], yb[j] + h, B[1]], T, UP);
  }
}

export function hubDecor(hub, { g, glaze, wafer = null, sponge = null, counts }) {
  const T1 = hub.tiers[1], T2 = hub.tiers[2], T3 = hub.tiers[3];
  const pieces = hub.pieces || [];
  const props = hub.props;
  const bits = [];
  const keepOff = []; // extra round keep-off zones [{ x, z, r, y }] (gates, the drum, the fountain, the slide canopy, the lamps)
  hub.gates.forEach((gt) => keepOff.push({ x: gt.x, z: gt.z, r: 3.2, y: gt.y }));
  keepOff.push({ x: hub.drum.x, z: hub.drum.z, r: hub.drum.r + 1.4, y: 0 });
  keepOff.push({ x: hub.lift.x, z: hub.lift.z, r: hub.lift.w * 0.75 + 0.4, y: T2.top }); // T134b: the lift shaft (its cup is a mover)
  keepOff.push({ x: hub.slide.canopy.x, z: hub.slide.canopy.z, r: 2.6, y: T2.top }, { x: hub.slide.end.x, z: hub.slide.end.z, r: 1.6, y: 0 });
  if (props) {
    keepOff.push({ x: props.fountain.x, z: props.fountain.z, r: props.fountain.basinR + 0.6, y: 0 });
    props.trees.forEach((t) => keepOff.push({ x: t.x, z: t.z, r: 0.9, y: 0 }));
  }
  const offZone = (x, z, y) => keepOff.some((k) => Math.abs(k.y - y) < 1 && Math.hypot(x - k.x, z - k.z) < k.r);

  // ---- the Tier 3 rim lamps (spots first: the Tier 3 bits keep off them) ----
  const lamps = [];
  {
    const a3 = inradius(T3), pl = hub.lift.gangplank, avoid = [...hub.gates.filter((q) => q.tier === 3).map((q) => ({ x: q.x, z: q.z }))];
    const LC = ["lampY", "lampP", "lampC"];
    for (let b = LAMPS.from, i = 0; b < 180; b += LAMPS.step, i++) {
      // on the rim: LAMPS.inset in from the face at this bearing
      let best = -Infinity; const u = polar(1, b);
      for (let k = 0; k < T3.n; k++) { const nb = T3.rot + 180 / T3.n + (k * 360) / T3.n; best = Math.max(best, Math.cos((b - nb) * DEG)); }
      const R = (a3 - LAMPS.inset) / best, x = u.x * R, z = u.z * R;
      const nearGate = avoid.some((q) => Math.hypot(x - q.x, z - q.z) < 3.0);
      const nearPlank = x > pl.x0 - LAMPS.clear && Math.abs(z - pl.z) < pl.w / 2 + LAMPS.clear;
      if (nearGate || nearPlank) continue;
      lamps.push({ x, y: T3.top, z, colour: LC[i % 3], bearing: b });
    }
    g.part = "lamps"; glaze.part = "lamps";
    // T142: flush rim lights set into the frosting (a cocoa ring and a low glowing glaze dome, <= 0.03 m proud): the old post lamps stood on
    // the walkable top with no collider, she walked through their posts and globes
    for (const L of lamps) {
      KIT.cylinder(g, { x: L.x, z: L.z, y0: T3.top - 0.05, y1: T3.top + 0.012, r: LAMPS.r * 1.35, n: 8, side: "cocoaD", top: "cocoaD" });
      glaze.uvAt = null;
      KIT.ball(glaze, { x: L.x, y: T3.top + 0.012, z: L.z, r: LAMPS.r * 1.05, seg: 8, colour: L.colour, sy: 0.08, half: true });
      keepOff.push({ x: L.x, z: L.z, r: 0.5, y: T3.top });
    }
  }

  // ---- floor bits ----
  g.part = "bits";
  // T134b: two sprinkles never overlap (they lie in one plane, BITS.sprinkleY over the floor: an overlap would z-fight), so each keeps
  // BITS.gap from every other (a grid of 1 m cells); the Tier 2 strawberry ring path (1 cm over the frosting) is kept clear too.
  const taken = new Map(), cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  const crowded = (x, z, y, rr) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of taken.get(cell(x + i, z + j)) || []) if (Math.abs(q.y - y) < 0.5 && Math.hypot(q.x - x, q.z - z) < q.r + rr + BITS.gap) return true;
    return false;
  };
  const take = (x, z, y, rr) => { const k = cell(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push({ x, z, y, r: rr }); };
  const ringR = [T2.r * BITS.ring[0], T2.r * BITS.ring[1]];
  const onRing = (x, z, y, rr) => Math.abs(y - T2.top) < 0.5 && Math.hypot(x, z) > ringR[0] - rr - 0.08 && Math.hypot(x, z) < ringR[1] + rr + 0.08;
  const sprinkleField = (n, seed, colours, floor, y, inside, L, Wd, tags) => {
    const r = rng(seed), R = T1.r;
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 20; tries++) {
      const x = (r() * 2 - 1) * R, z = (r() * 2 - 1) * R, a = r() * Math.PI;
      if (!inside(x, z) || offZone(x, z, y) || bitBlocked(pieces, x, y, z, L / 2 + 0.15, 0.3, tags) || crowded(x, z, y, L / 2) || onRing(x, z, y, L / 2)) continue;
      const colour = colours[placed % colours.length];
      KIT.plane(g, { x, y: y + BITS.sprinkleY, z, w: L, d: Wd, yaw: a, colour });
      bits.push({ x, y, z, r: L / 2, kind: "sprinkle", floor, colour, top: y + BITS.sprinkleY });
      take(x, z, y, L / 2);
      placed++;
    }
  };
  // Tier 1 checker: strawberry / mint / cherry (row 1)
  sprinkleField(BITS.t1Sprinkles, 11, ["straw", "mint", "cherry"], "t1", T1.top,
    (x, z) => polyEdgeDist(T1, x, z) < -0.6 && polyEdgeDist(T2, x, z) > 0.5, 0.5, 0.14, []);
  // Tier 2 frosting terrace: vanilla / dark cocoa / wafer biscuit (row 4)
  sprinkleField(BITS.t2Sprinkles, 42, ["van", "cocoaD", "waferB"], "t2", T2.top,
    (x, z) => polyEdgeDist(T2, x, z) < -0.6 && polyEdgeDist(T3, x, z) > 0.5, 0.42, 0.13, []);
  // Tier 3 cream top: a few strawberry / cherry / mint sprinkles and mini mallows
  sprinkleField(BITS.t3Sprinkles, 44, ["straw", "cherry", "mint"], "t3", T3.top, (x, z) => polyEdgeDist(T3, x, z) < -0.7, 0.42, 0.13, []);
  {
    const r = rng(32); let placed = 0;
    for (let tries = 0; placed < BITS.t3Mallows && tries < 600; tries++) {
      const x = (r() * 2 - 1) * T3.r, z = (r() * 2 - 1) * T3.r, q = r() * 60;
      if (!(polyEdgeDist(T3, x, z) < -0.8) || offZone(x, z, T3.top) || bitBlocked(pieces, x, T3.top, z, 0.35, 0.3, [])) continue;
      KIT.cylinder(g, { x, z, y0: T3.top - 0.02, y1: T3.top + 0.025, r: 0.18, n: 6, side: "marsh", top: "marsh", rot: q }); // (T142: a flat mallow coin: <= 0.03 m proud, she walks over it)
      bits.push({ x, y: T3.top, z, r: 0.18, kind: "mallow", floor: "t3", colour: "marsh", top: T3.top + 0.025 });
      placed++;
    }
  }
  // crumbs round the courtyard rim (wafer / toasted tan / biscuit) between the border blocks
  {
    const r = rng(21), a1 = inradius(T1), cols = ["waferTan", "waferL", "biscuit"];
    let placed = 0;
    for (let tries = 0; placed < BITS.rimCrumbs && tries < 4000; tries++) {
      const b = r() * 360, d = 0.3 + r() * 1.3, u = polar(1, b);
      let best = -Infinity;
      for (let k = 0; k < T1.n; k++) { const nb = T1.rot + 180 / T1.n + (k * 360) / T1.n; best = Math.max(best, Math.cos((b - nb) * DEG)); }
      const R = (a1 - d) / best, x = u.x * R, z = u.z * R, s = 0.2 + r() * 0.16, h = 0.016 + (placed % 3) * 0.006 + 0 * r(); // (T142: thin chips <= 0.03 m proud (she walked through 0.1-0.27 m crumbs), three heights: overlapping chips never share a top)
      if (offZone(x, z, 0) || bitBlocked(pieces, x, 0, z, s * 0.7 + 0.08, 0.3, [])) continue;
      KIT.crumb(g, { x, y: T1.top, z, s, h, a: r() * 1.6, colour: cols[placed % 3], top: cols[(placed + 1) % 3] });
      bits.push({ x, y: T1.top, z, r: s * 0.7, kind: "crumb", floor: "t1", colour: cols[placed % 3], top: T1.top + h, foot: T1.top });
      placed++;
    }
  }
  // crumbs along the waffle bridge (both edges, inside its rails), following the deck's hump
  {
    const r = rng(23), B = hub.bridge, cols = ["waffle2", "waferTan", "biscuit"];
    const zLo = Math.min(B.z0, B.z1) + 0.6, zHi = Math.max(B.z0, B.z1) - 0.6;
    const yAt = (x, z) => bridgeY(hub, z);
    for (let i = 0; i < BITS.bridgeCrumbs; i++) {
      const z = zLo + ((i + r()) / BITS.bridgeCrumbs) * (zHi - zLo), x = (i % 2 ? 1 : -1) * (1.25 + r() * 0.6), s = 0.18 + r() * 0.12, h = 0.045 + 0 * r(); // (T142: thin: <= 0.03 m proud over its 2 cm sunk foot)
      const y = bridgeY(hub, z);
      if (y === null || bitBlocked(pieces, x, y, z, s * 0.7, 0.3, ["bridge"])) continue;
      crumbOn(g, { x, z, s, h, a: r() * 1.6, colour: cols[i % 3], top: cols[(i + 1) % 3], yAt });
      bits.push({ x, y, z, r: s * 0.7, kind: "crumb", floor: "bridge", colour: cols[i % 3] });
    }
  }

  // ---- the plaza props ----
  const lollies = [];
  if (props) {
    const top = T1.top;
    drawFountain(props.fountain, top, { g, glaze, wafer: wafer || g, sponge: sponge || g }); // T146 (the dressing test builds it without the textured geos)

    // swirl lollipop trees: wafer foot, white stick (static); the disc is its own mesh (spins about its axis, 7 s a turn)
    g.part = "lollipops";
    const discCols = [["straw", "pepW"], ["mint", "pepW"], ["straw", "van"], ["cherry", "pepW"], ["mint", "straw"], ["lemon", "pepW"], ["straw", "mint"]];
    props.trees.forEach((t, i) => {
      // T134b: the stick stands in a candy collar on the wafer foot (it starts inside the foot: no floating contact)
      KIT.cylinder(g, { x: t.x, z: t.z, y0: top, y1: top + 0.3, r: Math.min(0.58, t.r || 0.4), n: 6, side: "waferTan", top: "wafer", rot: i * 11 }); // (T142: inside its trunk collider: the 0.58 m foot stood in her way)
      KIT.frustum(g, { x: t.x, z: t.z, y0: top + 0.28, y1: top + 0.5, r0: 0.26, r1: 0.17, n: 6, side: discCols[i % discCols.length][0], top: "frost", rot: i * 11 + 30 });
      KIT.stick(g, { a: [t.x, top + 0.1, t.z], b: [t.x, t.discY, t.z], t: 0.2, colour: "stick" });
      const geo = newGeo(counts); geo.part = "lollipops";
      const [a, b] = discCols[i % discCols.length];
      KIT.swirl(geo, { r: t.discR, a, b, rim: a, n: 16, t: 0.16 });
      lollies.push({ geo, pivot: { x: t.x, y: t.discY, z: t.z }, yaw: t.yaw, phase: t.phase, spin: t.spin });
    });

    // scoop border blocks (wafer blocks, a strawberry scoop and a cherry: the flow map's pink rim bollards), candy-cane corner posts
    g.part = "border";
    // T134b: each border spot is a rim cupcake: an 8-sided pleated wafer wrapper narrow at the bottom, a frosting scoop, a cherry
    props.borders.forEach((bd, i) => {
      KIT.frustum(g, { x: bd.x, z: bd.z, y0: top, y1: top + bd.h, r0: bd.r * CUPCAKE.foot, r1: bd.r, n: 8, side: "waferB", alt: ["waferB", "waferTan"], top: "waferTan", rot: 0 }); // corners line up with the dome's (it stays inside)
      KIT.ball(g, { x: bd.x, y: top + bd.h - 0.02, z: bd.z, r: bd.r * 0.95, seg: 8, colour: i % 4 === 3 ? "mint" : "straw", sy: 0.62, half: true });
      KIT.ball(g, { x: bd.x, y: top + bd.h - 0.02 + bd.r * 0.95 * 0.62 + 0.1, z: bd.z, r: 0.14, seg: 6, colour: "cherry" });
    });
    // T134b: the corner candy canes: even stripes, the strong cane red, a toasted-wafer plinth; the hook curls outward
    props.canes.forEach((c) => {
      const out = Math.hypot(c.x, c.z), ux = c.x / out, uz = c.z / out, hy = top + c.h, n = Math.round(c.h / CANE_BAND);
      canePost(g, c.x, c.z, top, hy, 0.24, { band: c.h / n, plinth: false }); KIT.cylinder(g, { x: c.x, z: c.z, y0: top, y1: top + 0.12, r: Math.min(c.r, 0.2), n: 6, side: "toasted", top: "waffle", rot: 30 }); // (T142: the plinth inside its collider)
      let prev = [c.x, hy, c.z];
      for (let i = 1; i <= 5; i++) { const q = (i / 5) * Math.PI, p = [c.x + ux * 0.32 * (1 - Math.cos(q)), hy + 0.32 * Math.sin(q), c.z + uz * 0.32 * (1 - Math.cos(q))]; KIT.stick(g, { a: prev, b: p, t: 0.24, colour: (n + i) % 2 ? "pepW" : "caneR" }); prev = p; }
    });
    // plaza step blocks down from the rim at the S1 / S2 spokes (wafer, a strawberry edge strip)
    g.part = "steps";
    props.steps.forEach((st) => {
      KIT.slab(g, { x: st.x, y: T1.bottom, z: st.z, w: st.w, h: st.top - T1.bottom, d: st.d, yaw: st.yaw, side: "waferTan", top: "wafer" });
      const ex = st.x + st.nx * (st.d / 2 - 0.08), ez = st.z + st.nz * (st.d / 2 - 0.08);
      KIT.plane(g, { x: ex, y: st.top + 0.008, z: ez, w: st.w, d: 0.14, yaw: st.yaw, colour: "straw" }); // (T142: 8 mm over the top: at 4 mm it z-fought)
    });
  }
  return { lollies, bits, lamps };
}

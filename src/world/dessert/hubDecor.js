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
import { KIT, col, newGeo, tri, quad, UP, canePost, cross } from "./kit.js";
import { regularPoly, inradius, polar, polyEdgeDist } from "./hubPlan.js";

const DEG = Math.PI / 180;
export const GLAZE = {
  rate: 0.25,                                  // texture tiles per second (the one u-offset loop of the glaze material)
  k: { stream: 0.5, slide: 0.25, jet: 0.18, pool: 0.62 }, // tiles per metre: the stream flows 0.5 m/s, the slide 1 m/s, jets 1.4 m/s, ripples 0.4 m/s
  v: { pool: 0.6, jet: 0.9, streamA: 0.36, streamB: 0.96, slideA: 0.42, slideB: 0.86 },
};
export const BITS = { sprinkleY: 0.006, gap: 0.04, ring: [0.8, 0.83], t1Sprinkles: 1300, t2Sprinkles: 620, t3Sprinkles: 70, t3Mallows: 18, rimCrumbs: 120, bridgeCrumbs: 48 };
// T134b: the fountain jets (t = the tube's side, 20 % over T134's 0.13), the rim cupcakes (wrapper foot radius / top radius), the cane stripes
export const JET = { t: 0.156, n: 10 };
export const CUPCAKE = { foot: 0.72 };
const CANE_BAND = 0.45;
/** The (r, y) points of one fountain jet (from inside the cup under its rim, over the rim, into the pool), r from the fountain axis. */
export function fountainJet(FO, s, cupTop, poolY) {
  const A = [0.92 * s, cupTop - 0.1], Cc = [1.6 * s, cupTop + 1.25 * s], E = [FO.basinR - 0.55, poolY - 0.06];
  const out = [];
  for (let i = 0; i <= JET.n; i++) { const t = i / JET.n; out.push([(1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * Cc[0] + t * t * E[0], (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * Cc[1] + t * t * E[1]]); }
  return out;
}
// T134d: the fountain's cup, scoops and cherry stack (y values from Tier 1's top): the cup (capped), then each scoop (a ball squashed by sy)
// and the cherry rest on the part below. hubDecor() draws exactly this; tests/dessert-hub-look.test.mjs checks that nothing floats.
export function fountainStack(FO, top = 0) {
  const Rb = FO.basinR, s = Rb / 1.5 * 0.9, poolY = top + FO.h - 0.15, cupTop = poolY + 1.0 * s / 0.9;
  return {
    s, poolY, cupTop, cup: { y0: poolY - 0.02, y1: cupTop, r0: 0.5 * s, r1: 1.0 * s },
    scoops: [{ y: cupTop + 0.42 * s, r: 0.68 * s, sy: 0.85, name: "strawberry" }, { y: cupTop + 1.1 * s, r: 0.52 * s, sy: 0.85, name: "mint" }],
    cherry: { y: cupTop + 1.62 * s, r: 0.24 * s },
  };
}
// A square tube (4 flat sides of width t) through pts, with one fixed side vector (perpendicular to the curve's plane): every ring has the
// same size and turn, so the tube never pinches or twists.
function tube(g, pts, side, t, colour) {
  const h = t / 2, rings = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const dl = Math.hypot(...d); d = d.map((x) => x / dl);
    let nn = cross(d, side); const nl = Math.hypot(...nn); nn = nn.map((x) => x / nl);
    return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [p[0] + (side[0] * u + nn[0] * v) * h, p[1] + (side[1] * u + nn[1] * v) * h, p[2] + (side[2] * u + nn[2] * v) * h]);
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 4; k++) {
    const a0 = rings[i][k], a1 = rings[i][(k + 1) % 4], b0 = rings[i + 1][k], b1 = rings[i + 1][(k + 1) % 4], p = pts[i];
    const m = [(a0[0] + a1[0]) / 2 - p[0], (a0[1] + a1[1]) / 2 - p[1], (a0[2] + a1[2]) / 2 - p[2]];
    tri(g, a0, a1, b1, colour, m); tri(g, a0, b1, b0, colour, m);
  }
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

export function hubDecor(hub, { g, glaze, counts }) {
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
    const FO = props.fountain, fx = FO.x, fz = FO.z, top = T1.top, Rb = FO.basinR;
    const { s, poolY, cupTop: cupTop0 } = fountainStack(FO, top); // s: the sheet's fountain scaled up
    // the basin: strawberry sides, a vanilla rim, a strawberry inner wall down to the syrup pool
    g.part = "fountain";
    KIT.cylinder(g, { x: fx, z: fz, y0: top, y1: top + FO.h, r: Rb, n: 12, side: "straw" });
    { const n = 12, ro = regularPoly(Rb, n, 0), ri = regularPoly(Rb - 0.32, n, 0);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, [fx + ro[i][0], top + FO.h, fz + ro[i][1]], [fx + ro[j][0], top + FO.h, fz + ro[j][1]], [fx + ri[j][0], top + FO.h, fz + ri[j][1]], [fx + ri[i][0], top + FO.h, fz + ri[i][1]], col("van"), UP);
        const m = [-(ri[i][0] + ri[j][0]), 0, -(ri[i][1] + ri[j][1])];
        quad(g, [fx + ri[i][0], poolY, fz + ri[i][1]], [fx + ri[j][0], poolY, fz + ri[j][1]], [fx + ri[j][0], top + FO.h, fz + ri[j][1]], [fx + ri[i][0], top + FO.h, fz + ri[i][1]], col("straw"), m); } }
    // the cup and scoops (sheet: wafer cone, strawberry and mint scoops, the cherry), a wafer stick
    const cy0 = poolY, cupTop = cupTop0;
    KIT.frustum(g, { x: fx, z: fz, y0: cy0 - 0.02, y1: cupTop, r0: 0.5 * s, r1: 1.0 * s, n: 10, side: "waferB", alt: ["waferB", "waferTan"], top: "van" }); // T134d: the cup is capped (a vanilla top): the scoop sits on it, no see-through gap round its foot
    KIT.ball(g, { x: fx, y: cupTop + 0.42 * s, z: fz, r: 0.68 * s, seg: 10, colour: "straw", sy: 0.85 });
    KIT.ball(g, { x: fx, y: cupTop + 1.1 * s, z: fz, r: 0.52 * s, seg: 9, colour: "mint", sy: 0.85 });
    const cherryY = cupTop + 1.62 * s;
    KIT.stick(g, { a: [fx + 0.15, cherryY + 0.15 * s, fz], b: [fx + 0.32 * s, cherryY + 0.55 * s, fz + 0.1], t: 0.07, colour: "licorice" });
    KIT.stick(g, { a: [fx - 0.25 * s, cupTop + 0.3 * s, fz + 0.2 * s], b: [fx - 0.55 * s, cupTop + 1.3 * s, fz + 0.45 * s], t: 0.22, colour: "waferB" });
    KIT.ball(g, { x: fx, y: cherryY, z: fz, r: 0.24 * s, seg: 8, colour: "cherry" }); // T134b: flat (no specular dot), like the big cherry
    glaze.part = "fountain";
    // the syrup pool: a ring from the cup foot to the inner wall; u runs inward so the glints travel outward (ripple rings)
    const kP = GLAZE.k.pool;
    glaze.uvAt = (p) => [-Math.hypot(p[0] - fx, p[2] - fz) * kP, GLAZE.v.pool];
    { const n = 16, r0 = 0.5 * s - 0.05, r1 = Rb - 0.3; const P = (r, k) => { const q = polar(r, (k * 360) / n); return [fx + q.x, poolY, fz + q.z]; };
      for (let k = 0; k < n; k++) quad(glaze, P(r0, k), P(r1, k), P(r1, k + 1), P(r0, k + 1), col("straw"), UP); }
    // six syrup jets (T134b: 20 % thicker, one continuous square tube with a fixed frame, so it never pinches): each rises from inside the
    // wafer cup (below its rim, so it comes out of the bowl), arcs over the rim and ends under the pool surface (seated in the syrup)
    const kJ = GLAZE.k.jet;
    glaze.uvAt = (p) => [-(Math.hypot(p[0] - fx, p[2] - fz) * 1.0 + (cupTop + 1.0 * s - p[1]) * 0.6) * kJ, GLAZE.v.jet];
    for (let j = 0; j < 6; j++) {
      const b = j * 60 + 30, u = polar(1, b);
      const pts = fountainJet(FO, s, cupTop, poolY).map(([rr, yy]) => [fx + u.x * rr, yy, fz + u.z * rr]);
      tube(glaze, pts, [-u.z, 0, u.x], JET.t, col("straw"));
    }
    glaze.uvAt = null;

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

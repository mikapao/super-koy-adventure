// Pure ribbon geometry (T33, design "Addendum (2026-12-04)"). No Babylon, no DOM.
//
// A ribbon is a walkable path strip: a centreline polyline (dense samples), a width and a smoothly changing
// elevation along the centreline. Stage piece:
//   { type: "ribbon", points: [{ x, z }, ...], width,
//     elev?: [y per point]            -> linear between points by arc length (the assembler samples densely)
//     profile?: [{ s, y }, ...]       -> knots by arc length s (m), eased in/out (smoothstep) between knots
//     y?: number                      -> flat ribbon (used when neither elev nor profile is given; default 0)
//     openStart?, openEnd?: bool      -> ends are closed (walls) unless marked open (default false)
//     openEdges?: [{ from, to, side }] -> side openings; from/to = arc length (m); side "left" | "right" | "both"
//     startCut?, endCut?: radians       -> T56 angled OPEN ends (ignored on closed ends): the end line is turned this far
//                                          from square, so the walkable area runs from s = startK * t to
//                                          s = length + endK * t (k = tan(cut), t = signed lateral, + = left). The end
//                                          segments must be straight for at least hw * |k| m (gapRun platforms are). }
// Directions: travel runs from points[0] to the last point. "left" is to the left of the direction of travel
// seen from above with +y up in Babylon's frame (facing +z, left is -x). Local coordinates of a point:
//   s = arc length (m) of the closest centreline point (< 0 before the start, > length past the end, measured
//       along the straight extension of the first / last segment, so ends are flat, not rounded),
//   t = signed lateral distance (m, + = left), |t| = distance to the closest centreline point.

const smooth = (u) => u * u * (3 - 2 * u);

// Prepares a ribbon def. Returns null when it has fewer than 2 distinct points.
export function createRibbon(def) {
  const src = def.points || [];
  const pts = [];
  const ys = [];
  const perPoint = Array.isArray(def.elev) && def.elev.length === src.length;
  for (let i = 0; i < src.length; i++) {
    const p = src[i];
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) < 1e-9) continue; // drop repeated points
    pts.push({ x: p.x, z: p.z });
    ys.push(perPoint ? def.elev[i] : 0);
  }
  if (pts.length < 2) return null;
  const segs = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    segs.push({ ax: a.x, az: a.z, dx: dx / len, dz: dz / len, len, s0: acc, ya: ys[i], yb: ys[i + 1] });
    acc += len;
  }
  const profile = !perPoint && Array.isArray(def.profile) && def.profile.length
    ? def.profile.map((k) => ({ s: k.s, y: k.y })).sort((p, q) => p.s - q.s) : null;
  return {
    def, pts, segs, length: acc, hw: def.width / 2,
    perPoint, profile, y: typeof def.y === "number" ? def.y : 0,
    openStart: !!def.openStart, openEnd: !!def.openEnd,
    startK: def.openStart && def.startCut ? Math.tan(def.startCut) : 0,
    endK: def.openEnd && def.endCut ? Math.tan(def.endCut) : 0,
    openEdges: (def.openEdges || []).map((e) => ({ from: Math.min(e.from, e.to), to: Math.max(e.from, e.to), side: e.side || "both" })),
  };
}

// Index of the segment holding arc length s (clamped to the ribbon).
function segAt(rb, s) {
  const segs = rb.segs;
  if (s <= 0) return 0;
  if (s >= rb.length) return segs.length - 1;
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid].s0 <= s) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// Elevation (y of the walking surface) at arc length s; constant beyond the ends.
export function ribbonElevation(rb, s) {
  const c = Math.max(0, Math.min(rb.length, s));
  if (rb.perPoint) {
    const g = rb.segs[segAt(rb, c)];
    const f = Math.max(0, Math.min(1, (c - g.s0) / g.len));
    return g.ya + (g.yb - g.ya) * f;
  }
  const k = rb.profile;
  if (k) {
    if (c <= k[0].s) return k[0].y;
    for (let i = 0; i < k.length - 1; i++) {
      const a = k[i], b = k[i + 1];
      if (c <= b.s) return b.s > a.s ? a.y + (b.y - a.y) * smooth((c - a.s) / (b.s - a.s)) : b.y;
    }
    return k[k.length - 1].y;
  }
  return rb.y;
}

// Centreline point at arc length s (clamped): { x, z, y, tx, tz } with (tx, tz) the unit travel direction.
export function ribbonPointAt(rb, s) {
  const c = Math.max(0, Math.min(rb.length, s));
  const g = rb.segs[segAt(rb, c)];
  const u = c - g.s0;
  return { x: g.ax + g.dx * u, z: g.az + g.dz * u, y: ribbonElevation(rb, c), tx: g.dx, tz: g.dz };
}

// Centreline samples every `step` metres (always including both ends), for rendering and edging.
export function sampleCentreline(rb, step = 0.5) {
  const n = Math.max(1, Math.ceil(rb.length / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const s = (rb.length * i) / n;
    out.push({ s, ...ribbonPointAt(rb, s) });
  }
  return out;
}

// Local coordinates of (x, z). `cands` = segment indices to test (from a spatial grid); all when omitted.
// Returns { s, t, d, cx, cz, ux, uz } where (cx, cz) is the closest centreline point (on the extended end
// segment beyond an end), d = |t| and (ux, uz) the unit direction from that point to (x, z) (0, 0 when d = 0).
export function ribbonLocal(rb, x, z, cands) {
  const segs = rb.segs;
  const n = cands ? cands.length : segs.length;
  let best = null, bestD2 = Infinity;
  for (let k = 0; k < n; k++) {
    const i = cands ? cands[k] : k;
    const g = segs[i];
    const px = x - g.ax, pz = z - g.az;
    const raw = px * g.dx + pz * g.dz;
    const u = Math.max(0, Math.min(g.len, raw));
    const cx = g.ax + g.dx * u, cz = g.az + g.dz * u;
    const d2 = (x - cx) ** 2 + (z - cz) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { i, raw, u }; }
  }
  if (!best) return null;
  const g = segs[best.i];
  let u = best.u;
  // Flat ends: beyond the first / last point, measure along the straight extension of the end segment.
  if (best.i === 0 && best.raw < 0) u = best.raw;
  if (best.i === segs.length - 1 && best.raw > g.len) u = best.raw;
  const cx = g.ax + g.dx * u, cz = g.az + g.dz * u;
  const ox = x - cx, oz = z - cz;
  const d = Math.hypot(ox, oz);
  const side = ox * -g.dz + oz * g.dx; // > 0 on the left
  return {
    s: g.s0 + u, t: side >= 0 ? d : -d, d, cx, cz,
    ux: d > 1e-12 ? ox / d : 0, uz: d > 1e-12 ? oz / d : 0,
  };
}

// T56: arc length of the start / end line at lateral offset t (0 / length unless the open end is cut at an angle).
export const ribbonStartS = (rb, t) => (rb.startK ? rb.startK * t : 0);
export const ribbonEndS = (rb, t) => rb.length + (rb.endK ? rb.endK * t : 0);

// True when the ribbon's walkable area holds local point (s, t): between the end lines (0 <= s <= length on square
// ends) and |t| <= half width.
export function ribbonInside(rb, s, t) {
  return s >= ribbonStartS(rb, t) && s <= ribbonEndS(rb, t) && Math.abs(t) <= rb.hw;
}

// Is the side edge open at arc length s on side sign (+1 left, -1 right)?
export function ribbonEdgeOpen(rb, s, sign) {
  for (const e of rb.openEdges) {
    if (s < e.from || s > e.to) continue;
    if (e.side === "both" || (e.side === "left" && sign > 0) || (e.side === "right" && sign < 0)) return true;
  }
  return false;
}

// Distance (m, in x/z ribbon-local terms) from local point (s, t) inside the ribbon to its nearest OPEN edge
// or open end. Closed edges and ends are walls, so they do not count. Infinity when nothing is open.
export function ribbonDistanceToEdge(rb, s, t) {
  let best = Infinity;
  // distance to an (angled, T56) end line: the along-path distance times cos(cut)
  if (rb.openStart) best = Math.min(best, (s - ribbonStartS(rb, t)) / Math.hypot(1, rb.startK || 0));
  if (rb.openEnd) best = Math.min(best, (ribbonEndS(rb, t) - s) / Math.hypot(1, rb.endK || 0));
  for (const e of rb.openEdges) {
    const ds = s < e.from ? e.from - s : s > e.to ? s - e.to : 0;
    if (e.side !== "right") best = Math.min(best, Math.hypot(ds, Math.max(0, rb.hw - t)));
    if (e.side !== "left") best = Math.min(best, Math.hypot(ds, Math.max(0, rb.hw + t)));
  }
  return Math.max(0, best);
}

// Axis-aligned x/z bounds of segment i, grown by `pad` metres.
export function segmentBounds(rb, i, pad) {
  const g = rb.segs[i];
  const bx = g.ax + g.dx * g.len, bz = g.az + g.dz * g.len;
  return { x0: Math.min(g.ax, bx) - pad, x1: Math.max(g.ax, bx) + pad, z0: Math.min(g.az, bz) - pad, z1: Math.max(g.az, bz) + pad };
}

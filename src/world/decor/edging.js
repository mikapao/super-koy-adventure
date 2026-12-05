// Natural edging along the closed edges of the v2 path (T35): mossy logs, stumps with roots, rocks and low hedges,
// mixed in natural stretches, plus plank decks with rope rails for bridges. The invisible barrier is the ribbon's
// closed edge in collision.js; this is only its look. Pure (no Babylon, no DOM), flat-shaded vertex colours like
// the rest of the decor (models.js), one mesh per chunk (pieces.js / chunks.js).
//
//   createWalkTest(pieces) -> walkable(x, z, y): is there walkable ground (ribbon, disc, obox, box, ramp) at (x, z)
//     with its top within WALK_DY of y? Used so edging and deep end faces are left out where the path carries on
//     (joins, overlaps, side-path openings, bridge mouths).
//   edgingLayout(rb, side, walkable) -> [{ kind, s0, s1, ... }]  (cached per ribbon): where each element goes
//     along one side (+1 left, -1 right) of a prepared ribbon (world/ribbon.js); only along CLOSED edges
//     (not open in the ribbon def and with nothing walkable just outside)
//   edgingGeometry(part, { walkable, shade? }) -> { p, n, c }: the elements of one ribbon part (those starting inside
//     it) and, for a bridge part, its deck and rails. T43: baked contact AO at each element's foot, darker posts and
//     beams under a bridge, and the optional canopy shade (decor/shade.js) in the vertex colours.
//     T53: the geometry also carries uv (g.uv): logs, branch stubs, stumps, roots, bridge planks, beams and posts lie on the
//     shared wood texture (textures/wood.js, grain along the length, end caps drawn as growth rings); everything else
//     (hedges, rocks, moss, rope) points at WOOD_NEUTRAL_UV. T54: hedge puffs lie on the shared foliage texture instead
//     (uv.v + FOLIAGE_FLAG, textures/foliage.js; the light plugin samples it, pieces.js). pieces.js divides the vertex colours by the texture mean.
import { createRibbon, ribbonLocal, ribbonElevation, ribbonPointAt, ribbonEdgeOpen, ribbonInside } from "../ribbon.js";
import { mulberry32 } from "../../logic/animals.js";
import { tri, rgb, mix, blob, frustum, geo, wuv, capDisc, DECOR_COLORS } from "./models.js";
import { WOOD_V, WOOD_U, WOOD_NEUTRAL_UV } from "../textures/wood.js";
import { FOLIAGE_TILE_HEDGE } from "../textures/foliage.js";

export const WALK_DY = 0.45;  // walkable ground this close in height counts as "the path carries on"
export const PROBE = 0.45;    // probe this far outside an edge
export const EDGE_OUT = 0.3;  // element centre line sits this far outside the edge (the wall is at the edge)
export const CUT_ROOM = 0.55; // T56: edging stops this far before a gapRun gap's end line (room for the broken-bridge posts)

export const EDGING_COLORS = {
  log: "#9c6d4e", logDark: "#6f4a38", logEnd: "#e3c9a8", logRing: "#c9a487",
  hedge: ["#52d993", "#45ceb0", "#6be29c"], hedgeLight: ["#7fe8ad", "#74e6cc", "#9cefb0"], hedgeDark: ["#33ad80", "#2a9f90", "#43b473"],
  berry: ["#ff7fe0", "#fff6a8", "#c48bff"],
  rock: "#aaa3bb", rockDark: "#857e98", moss: "#4cc47e",
  plank: "#c79a74", plankDark: "#a87c5e", rope: "#efe0c4", post: "#7d5640",
};
const C = EDGING_COLORS;

// ---------------------------------------------------------------- walk test
export function createWalkTest(pieces = []) {
  const CELL = 8, grid = new Map();
  const put = (x0, z0, x1, z1, v) => {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = i + "," + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(v);
      }
  };
  for (const p of pieces) {
    if (p.wall || p.barrier || p.seam) continue;
    if (p.type === "ribbon") {
      const rb = createRibbon(p);
      if (!rb) continue;
      rb.segs.forEach((g, i) => {
        const bx = g.ax + g.dx * g.len, bz = g.az + g.dz * g.len, pad = rb.hw * Math.hypot(1, rb.startK, rb.endK) + 0.1; // T56: angled ends reach further
        put(Math.min(g.ax, bx) - pad, Math.min(g.az, bz) - pad, Math.max(g.ax, bx) + pad, Math.max(g.az, bz) + pad, { rb, i });
      });
    } else if (p.type === "disc") {
      put(p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r, { disc: p, top: p.y + (p.h || 0) / 2 });
    } else if (p.type === "obox") {
      const R = Math.hypot(p.w, p.d) / 2;
      put(p.x - R, p.z - R, p.x + R, p.z + R, { obox: p, top: p.y + p.h / 2, c: Math.cos(p.yaw || 0), s: Math.sin(p.yaw || 0) });
    } else if (p.type === "ramp") {
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      put(Math.min(p.from.x, p.to.x) - p.w / 2, Math.min(p.from.z, p.to.z) - p.w / 2, Math.max(p.from.x, p.to.x) + p.w / 2, Math.max(p.from.z, p.to.z) + p.w / 2, { ramp: p, ux: dx / len, uz: dz / len, len });
    } else if (p.w > 0 && p.d > 0) {
      put(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, { box: p, top: p.y + (p.h || 0) / 2 });
    }
  }
  return (x, z, y) => {
    const list = grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL));
    if (!list) return false;
    const seen = new Map(); // ribbon -> candidate segments
    for (const v of list) {
      if (v.rb) { if (!seen.has(v.rb)) seen.set(v.rb, []); seen.get(v.rb).push(v.i); continue; }
      let top = null;
      if (v.disc) { if (Math.hypot(x - v.disc.x, z - v.disc.z) <= v.disc.r) top = v.top; }
      else if (v.obox) {
        const dx = x - v.obox.x, dz = z - v.obox.z, lx = dx * v.c - dz * v.s, lz = dx * v.s + dz * v.c;
        if (Math.abs(lx) <= v.obox.w / 2 && Math.abs(lz) <= v.obox.d / 2) top = v.top;
      } else if (v.ramp) {
        const p = v.ramp, ox = x - p.from.x, oz = z - p.from.z, a = ox * v.ux + oz * v.uz, t = oz * v.ux - ox * v.uz;
        if (a >= 0 && a <= v.len && Math.abs(t) <= p.w / 2) top = p.from.y + ((p.to.y - p.from.y) * a) / v.len;
      } else if (v.box) {
        if (Math.abs(x - v.box.x) <= v.box.w / 2 && Math.abs(z - v.box.z) <= v.box.d / 2) top = v.top;
      }
      if (top !== null && Math.abs(top - y) <= WALK_DY) return true;
    }
    for (const [rb, cands] of seen) {
      const loc = ribbonLocal(rb, x, z, cands);
      if (!loc || !ribbonInside(rb, loc.s, loc.t)) continue; // T56: angled open ends
      if (Math.abs(ribbonElevation(rb, loc.s) - y) <= WALK_DY) return true;
    }
    return false;
  };
}

// ---------------------------------------------------------------- layout
const layoutCache = new WeakMap();
const KIND_LEN = { hedge: [1.8, 4.2], log: [2.0, 3.4], rocks: [1.0, 2.0], stump: [1.4, 2.2] };

// Edge frame of ribbon rb at arc length s on side sign (+1 left): point `off` m outside the edge.
function edgeAt(rb, s, side, off) {
  const q = ribbonPointAt(rb, s);
  const lx = -q.tz, lz = q.tx, t = side * (rb.hw + off);
  return { x: q.x + lx * t, y: q.y, z: q.z + lz * t, ox: lx * side, oz: lz * side, tx: q.tx, tz: q.tz };
}

function seedOf(rb, side) {
  const p = rb.pts[0];
  return ((Math.floor(p.x * 73.1) * 92821) ^ (Math.floor(p.z * 51.7) * 68917) ^ (side > 0 ? 0x9e37 : 0x7f4a) ^ Math.floor(rb.length * 31)) >>> 0;
}

export function edgingLayout(rb, side, walkable = null) {
  let entry = layoutCache.get(rb);
  if (!entry) { entry = {}; layoutCache.set(rb, entry); }
  const key = side > 0 ? "L" : "R";
  if (entry[key]) return entry[key];
  const def = rb.def || {};
  const L = rb.length;
  const rng = mulberry32(seedOf(rb, side));
  // T56: at a gapRun gap end (startCut / endCut in the def, even 0) the edge on this side ends at the cut line (s =
  // startK * t / length + endK * t at t = side * hw); leave CUT_ROOM before it.
  const lo = def.startCut !== undefined && rb.openStart ? Math.max(0, (rb.startK || 0) * side * rb.hw + CUT_ROOM) : -Infinity;
  const hi = def.endCut !== undefined && rb.openEnd ? Math.min(L, L + (rb.endK || 0) * side * rb.hw - CUT_ROOM) : Infinity;
  const closed = (s) => {
    if (s < lo - 1e-9 || s > hi + 1e-9) return false;
    const c = Math.max(0, Math.min(L, s));
    if (ribbonEdgeOpen(rb, c, side)) return false;
    if (!walkable) return true;
    const e = edgeAt(rb, c, side, PROBE);
    return !walkable(e.x, e.z, e.y);
  };
  // slowly changing preference along the edge, so kinds come in natural stretches but stay mixed
  const kinds = def.bridge ? ["rail"] : def.side ? ["hedge", "hedge", "rocks", "stump"] : ["hedge", "log", "rocks", "log", "stump", "hedge", "rocks"];
  const out = [];
  let s = 0, prev = null;
  while (s < L - 0.2) {
    if (!closed(s) || !closed(s + 0.25)) { s += 0.5; continue; }
    let kind = kinds[Math.floor(rng() * kinds.length)];
    if (kind === prev && rng() < 0.6) kind = kinds[Math.floor(rng() * kinds.length)];
    const [lo, hi] = def.bridge ? [L, L] : KIND_LEN[kind];
    const want = lo + rng() * (hi - lo);
    let e = s;
    // every 0.25 m sample over the element's full extent (both ends included) must be closed
    while (e < Math.min(L, s + want) && closed(Math.min(L, e + 0.25)) && closed(Math.min(L, e + 0.5))) e += 0.5;
    e = Math.min(e, L, s + want);
    while (e - s >= 0.5 && !closed(e)) e -= 0.25;
    if (e - s < 0.5) { s += 0.5; continue; }
    if (e - s < 1.2 && kind !== "rail") kind = "rocks";
    out.push({ kind, s0: s, s1: e, side, seed: Math.floor(rng() * 1e6) });
    prev = kind;
    s = e + (def.bridge ? 0 : 0.05 + rng() * 0.35);
  }
  entry[key] = out;
  return out;
}

// Elements across a closed END of the ribbon (start: end = 0, finish: end = 1), skipping where the path carries on.
function endLayout(rb, end, walkable) {
  let entry = layoutCache.get(rb);
  if (!entry) { entry = {}; layoutCache.set(rb, entry); }
  const key = "E" + end;
  if (entry[key]) return entry[key];
  const out = [];
  const def = rb.def || {};
  const open = end === 0 ? rb.openStart : rb.openEnd;
  if (!open && !def.bridge) {
    const s = end === 0 ? 0 : rb.length, dir = end === 0 ? -1 : 1;
    const q = ribbonPointAt(rb, s);
    const lx = -q.tz, lz = q.tx;
    const free = (t) => !walkable || !walkable(q.x + q.tx * dir * PROBE + lx * t, q.z + q.tz * dir * PROBE + lz * t, q.y);
    const rng = mulberry32(seedOf(rb, end ? 3 : 5));
    let t = -rb.hw;
    while (t < rb.hw - 0.3) {
      if (!free(t + 0.25)) { t += 0.5; continue; }
      let e = t;
      while (e < rb.hw && free(Math.min(rb.hw, e + 0.25))) e += 0.5;
      e = Math.min(e, rb.hw + 0.2);
      if (e - t >= 0.5) {
        const kind = e - t < 1.4 ? "rocks" : ["hedge", "log", "hedge", "rocks"][Math.floor(rng() * 4)];
        out.push({ kind, end, t0: t - (t <= -rb.hw + 1e-6 ? 0.2 : 0), t1: e, seed: Math.floor(rng() * 1e6) });
      }
      t = e + 0.5;
    }
  }
  entry[key] = out;
  return out;
}

// ---------------------------------------------------------------- shapes
// Tube from A to B (rings perpendicular to the axis), radii r0 -> r1, colours c0 -> c1 (rgb). Optional end caps
// ([light, dark] rgb: growth rings, T53). wood = true: shared wood texture, grain along the tube.
function tube(g, A, B, r0, r1, sides, c0, c1, caps = null, wood = false) {
  const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], len = Math.hypot(ax, ay, az);
  if (len < 1e-6) return;
  const d = [ax / len, ay / len, az / len];
  let u = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  // u = normalize(u - (u.d) d), w = d x u
  const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
  u = [u[0] - k * d[0], u[1] - k * d[1], u[2] - k * d[2]];
  const ul = Math.hypot(...u); u = u.map((v) => v / ul);
  const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const ring = (P, r, a) => [P[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * r, P[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * r, P[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * r];
  const around = Math.max(1, Math.round((Math.PI * (r0 + r1)) / WOOD_V)), uo = (A[0] * 1.7 + A[2] * 2.3) % WOOD_U; // whole repeats around; grain start by place
  for (let j = 0; j < sides; j++) {
    const a0 = (Math.PI * 2 * j) / sides, a1 = (Math.PI * 2 * (j + 1)) / sides, am = (a0 + a1) / 2;
    const out = [u[0] * Math.cos(am) + w[0] * Math.sin(am), u[1] * Math.cos(am) + w[1] * Math.sin(am), u[2] * Math.cos(am) + w[2] * Math.sin(am)];
    const p0 = ring(A, r0, a0), p1 = ring(A, r0, a1), q0 = ring(B, r1, a0), q1 = ring(B, r1, a1);
    const v0 = (j / sides) * around * WOOD_V, v1 = ((j + 1) / sides) * around * WOOD_V, W = (u, v) => wuv(g, uo + u, v);
    tri(g, p0, p1, q1, [c0, c0, c1], out, wood ? [W(0, v0), W(0, v1), W(len, v1)] : null);
    tri(g, p0, q1, q0, [c0, c1, c1], out, wood ? [W(0, v0), W(len, v1), W(len, v0)] : null);
    if (caps) {
      capDisc(g, A, p0, p1, caps, [-d[0], -d[1], -d[2]]);
      capDisc(g, B, q0, q1, caps, d);
    }
  }
}

// A point `along` m from frame f (tangent), `out` m further outward, `up` m above.
const at = (f, along, out, up = 0) => [f.x + f.tx * along + f.ox * out, f.y + up, f.z + f.tz * along + f.oz * out];

function hedge(g, frames, rng) {
  const v = Math.floor(rng() * 3);
  for (const f of frames) {
    const r = 0.36 + rng() * 0.14, h = 0.34 + rng() * 0.2;
    const leaf = rng() < 0.75 ? C.hedge[v] : C.hedge[(v + 1) % 3];
    const P = at(f, 0, EDGE_OUT + 0.12 + rng() * 0.12, 0.08);
    // a round puff, and often a smaller lighter one on top, so the hedge has a soft, lumpy outline
    blob(g, [r, h, r * (0.9 + rng() * 0.25)], P, leaf, { sides: 6, stacks: 3, yaw: rng() * 6.28, cBottom: C.hedgeDark[v], leaf: FOLIAGE_TILE_HEDGE, jitter: (a, b) => 0.1 * Math.sin(a * 5.1 + b * 3.7 + r * 40) });
    if (rng() < 0.6) blob(g, [r * 0.6, h * 0.55, r * 0.6], [P[0] + (rng() - 0.5) * r * 0.6, P[1] + h * 0.65, P[2] + (rng() - 0.5) * r * 0.6], C.hedgeLight[v], { sides: 5, stacks: 2, yaw: rng() * 6.28, cBottom: leaf, leaf: FOLIAGE_TILE_HEDGE });
    if (rng() < 0.35) { // a few berries / blossoms
      const a = rng() * 6.28;
      blob(g, [0.07, 0.07, 0.07], [f.x + f.ox * (EDGE_OUT + 0.15) + Math.sin(a) * r * 0.6, f.y + h * 0.75, f.z + f.oz * (EDGE_OUT + 0.15) + Math.cos(a) * r * 0.6], C.berry[Math.floor(rng() * 3)], { sides: 4, stacks: 2 });
    }
  }
}

function log(g, f0, f1, rng) {
  const r = 0.24 + rng() * 0.1, out = EDGE_OUT + r * 0.6;
  const A = at(f0, 0.1, out, r * 0.55), B = at(f1, -0.1, out, r * 0.55);
  tube(g, A, B, r, r * 0.92, 7, rgb(C.logDark), rgb(C.log), [rgb(C.logEnd), rgb(C.logRing)], true);
  // a moss blanket along the top
  const dx = B[0] - A[0], dz = B[2] - A[2], len = Math.hypot(dx, dz);
  blob(g, [r * 0.85, r * 0.4, len * 0.38], [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + r * 0.72, (A[2] + B[2]) / 2], C.moss, { sides: 6, stacks: 2, yaw: Math.atan2(dx, dz) });
  if (rng() < 0.5) { // a little branch stub
    const m = [(A[0] + B[0]) / 2 + dx * 0.2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2 + dz * 0.2];
    tube(g, m, [m[0] + f0.ox * 0.15, m[1] + r + 0.25, m[2] + f0.oz * 0.15], 0.07, 0.04, 4, rgb(C.log), rgb(C.log), null, true);
  }
}

function rocks(g, frames, rng) {
  for (const f of frames) {
    const r = 0.3 + rng() * 0.25, h = 0.22 + rng() * 0.25, P = at(f, (rng() - 0.5) * 0.3, EDGE_OUT + r * 0.5, 0);
    blob(g, [r, h, r * (0.8 + rng() * 0.4)], P, C.rock, { sides: 5, stacks: 2, yaw: rng() * 6.28, cBottom: C.rockDark, jitter: (a, b) => 0.22 * (Math.sin(a * 7.3 + b * 2.1 + r * 90) * 0.5) });
    if (rng() < 0.5) blob(g, [r * 0.7, h * 0.35, r * 0.6], [P[0], P[1] + h * 0.8, P[2]], C.moss, { sides: 5, stacks: 2, yaw: rng() * 6.28 });
    if (rng() < 0.4) { // a pebble beside it
      const q = at(f, 0.35, EDGE_OUT + 0.2, 0);
      blob(g, [0.16, 0.12, 0.14], q, C.rockDark, { sides: 5, stacks: 2, yaw: rng() * 6.28 });
    }
  }
}

// An old stump with roots running along the edge both ways.
function stump(g, f0, f1, rng) {
  const len = Math.hypot(f1.x - f0.x, f1.z - f0.z);
  const mid = { ...f0, x: (f0.x + f1.x) / 2, z: (f0.z + f1.z) / 2, y: (f0.y + f1.y) / 2 };
  const r = 0.3 + rng() * 0.12, P = at(mid, 0, EDGE_OUT + r * 0.8, 0);
  frustum(g, { r0: r * 1.15, r1: r, y0: P[1] - 0.25, y1: P[1] + 0.45 + rng() * 0.25, x0: P[0], z0: P[2], x1: P[0], z1: P[2], c0: C.logDark, c1: C.log, sides: 7, cap: true, wood: true, capRings: [rgb(C.logEnd), rgb(C.logRing)] });
  for (const dir of [-1, 1]) {
    const reach = len / 2 - 0.1;
    const A = [P[0], P[1] + 0.05, P[2]], M = at(mid, dir * reach * 0.55, EDGE_OUT + 0.05, 0.16), B = at(mid, dir * reach, EDGE_OUT + 0.25, -0.12);
    tube(g, A, M, 0.12, 0.09, 4, rgb(C.logDark), rgb(C.log), null, true);
    tube(g, M, B, 0.09, 0.05, 4, rgb(C.log), rgb(C.logDark), null, true);
  }
  blob(g, [0.3, 0.12, 0.26], at(mid, 0.5, EDGE_OUT + 0.7, -0.02), C.moss, { sides: 5, stacks: 2 });
}

// Rope rails on posts along a bridge edge.
function rail(g, frames) {
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const P = at(f, 0, 0.12, 0);
    // T43: the post darkens down into the shade under the bridge
    frustum(g, { r0: 0.09, r1: 0.07, y0: P[1] - 1.6, y1: P[1] + 0.85, x0: P[0], z0: P[2], x1: P[0], z1: P[2], c0: mix(rgb(C.post), [0, 0, 0], 0.4), c1: C.post, sides: 5, cap: true, wood: true });
    if (i > 0) {
      const Q = at(frames[i - 1], 0, 0.12, 0), M = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2 + 0.68, (P[2] + Q[2]) / 2];
      tube(g, [Q[0], Q[1] + 0.8, Q[2]], M, 0.035, 0.035, 3, rgb(C.rope), rgb(C.rope));
      tube(g, M, [P[0], P[1] + 0.8, P[2]], 0.035, 0.035, 3, rgb(C.rope), rgb(C.rope));
    }
  }
}

// Plank deck over a bridge part (planks across, two beams below).
function deck(g, part) {
  const S = part.samples, hw = part.width / 2;
  if (S.length < 2) return;
  const s0 = S[0].s, s1 = S[S.length - 1].s, rb = part.rb;
  const P = (s) => (rb ? ribbonPointAt(rb, s) : S.reduce((b, q) => (Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b)));
  const pitch = 0.5;
  for (let s = Math.ceil(s0 / pitch) * pitch; s < s1 - 1e-6; s += pitch) {
    const q = P(s + pitch / 2), lx = -q.tz, lz = q.tx, k = Math.sin(s * 12.9898) * 43758.5453;
    const n = k - Math.floor(k), col = mix(rgb(C.plank), rgb(C.plankDark), n * 0.8), top = q.y + 0.03 + (n - 0.5) * 0.02;
    const len = hw + 0.15 + (n - 0.5) * 0.12, half = pitch * 0.44;
    const corner = (a, b, y) => [q.x + q.tx * a + lx * b, y, q.z + q.tz * a + lz * b];
    const t0 = [corner(-half, len, top), corner(half, len, top), corner(half, -len, top), corner(-half, -len, top)];
    const b0 = t0.map((p) => [p[0], p[1] - 0.12, p[2]]);
    // T53: the grain runs along each plank (across the bridge), every plank starts somewhere else in the texture
    const ou = n * 7.3, ov = n * 3.1, top2 = [[len, half], [len, -half], [-len, -half], [-len, half]]; // [along the plank, across it]
    const T = (k) => wuv(g, top2[k][0] + ou, top2[k][1] + ov);
    tri(g, t0[0], t0[1], t0[2], col, [0, 1, 0], [T(0), T(1), T(2)]); tri(g, t0[0], t0[2], t0[3], col, [0, 1, 0], [T(0), T(2), T(3)]);
    const darker = mix(col, [0, 0, 0], 0.2);
    const side = (p) => wuv(g, p[0] + p[2] + ou, p[1] + ov);
    for (let j = 0; j < 4; j++) {
      const a = t0[j], b = t0[(j + 1) % 4], c = b0[(j + 1) % 4], d = b0[j];
      const m = [(a[0] + b[0]) / 2 - q.x, 0, (a[2] + b[2]) / 2 - q.z];
      tri(g, a, b, c, darker, m, [side(a), side(b), side(c)]); tri(g, a, c, d, darker, m, [side(a), side(c), side(d)]);
    }
  }
  const under = mix(rgb(C.post), [0, 0, 0], 0.3); // T43: the beams sit in the shade under the planks
  for (const side of [1, -1]) { // beams
    const A = P(s0), B = P(s1), off = side * (hw - 0.4);
    tube(g, [A.x - A.tz * off, A.y - 0.25, A.z + A.tx * off], [B.x - B.tz * off, B.y - 0.25, B.z + B.tx * off], 0.13, 0.13, 4, under, under, null, true);
  }
}

// ---------------------------------------------------------------- geometry
// Frames along [s0, s1] of side `side` every `step` m (centred in the stretch).
function framesAlong(rb, side, s0, s1, step) {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  const out = [];
  for (let i = 0; i < n; i++) out.push(edgeAt(rb, s0 + ((i + 0.5) * (s1 - s0)) / n, side, 0));
  return out;
}

// Frames across a closed end (t0 .. t1 laterally), facing outward along the travel direction.
function framesAcross(rb, end, t0, t1, step) {
  const s = end === 0 ? 0 : rb.length, dir = end === 0 ? -1 : 1;
  const q = ribbonPointAt(rb, s), lx = -q.tz, lz = q.tx;
  const n = Math.max(1, Math.round((t1 - t0) / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (i * (t1 - t0)) / n;
    // frame: "tangent" runs across the path (left), "out" points beyond the end
    out.push({ x: q.x + lx * t, y: q.y, z: q.z + lz * t, tx: lx, tz: lz, ox: q.tx * dir, oz: q.tz * dir });
  }
  return out;
}

function place(g, kind, frames, rng) {
  if (kind === "hedge") hedge(g, frames, rng);
  else if (kind === "rocks") rocks(g, frames, rng);
  else if (kind === "log") log(g, frames[0], frames[frames.length - 1], rng);
  else if (kind === "stump") stump(g, frames[0], frames[frames.length - 1], rng);
  else if (kind === "rail") rail(g, frames);
}

// Baked ambient occlusion (T43): every vertex of g from vertex `from` on is darkened by how close it is to the path
// level (the ground the element stands on), read along the chord A -> B (frames { x, y, z }) so slopes are followed.
// Logs, rocks, stumps and hedges then sit in their own contact shade instead of floating on the bank.
export const EDGING_AO = { LOW: 0.7, FROM: -0.15, TO: 0.4 };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function groundContact(g, from, A, B) {
  const dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz;
  for (let v = from; v < g.p.length / 3; v++) {
    const x = g.p[v * 3], y = g.p[v * 3 + 1], z = g.p[v * 3 + 2];
    const u = L2 > 1e-9 ? Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / L2)) : 0;
    const k = EDGING_AO.LOW + (1 - EDGING_AO.LOW) * smooth(EDGING_AO.FROM, EDGING_AO.TO, y - (A.y + (B.y - A.y) * u));
    g.c[v * 4] *= k; g.c[v * 4 + 1] *= k; g.c[v * 4 + 2] *= k;
  }
}

// opts.shade = decor/shade.js canopy shade (T43, optional): the elements and bridge planks take the trees' shade.
export function edgingGeometry(part, { walkable = null, shade = null } = {}) {
  const g = geo(WOOD_NEUTRAL_UV, 0);
  const rb = part.rb;
  if (!rb) return g;
  const s0 = part.s0 ?? 0, s1 = part.s1 ?? rb.length, lastPart = s1 >= rb.length - 1e-6;
  for (const side of [1, -1]) {
    for (const el of edgingLayout(rb, side, walkable)) {
      if (el.s0 < s0 - 1e-9 || (el.s0 >= s1 - 1e-9 && !lastPart)) continue; // each element belongs to the part it starts in
      const rng = mulberry32(el.seed);
      const from = g.p.length / 3;
      if (el.kind === "hedge") hedge(g, framesAlong(rb, side, el.s0, el.s1, 0.7), rng);
      else if (el.kind === "rocks") rocks(g, framesAlong(rb, side, el.s0, el.s1, 0.75), rng);
      else if (el.kind === "rail") {
        const n = Math.max(1, Math.round((el.s1 - el.s0) / 1.6));
        const fr = [];
        for (let i = 0; i <= n; i++) fr.push(edgeAt(rb, el.s0 + ((el.s1 - el.s0) * i) / n, side, 0));
        rail(g, fr);
        continue; // rail posts carry their own under-bridge darkening
      } else {
        const f0 = edgeAt(rb, el.s0, side, 0), f1 = edgeAt(rb, el.s1, side, 0);
        if (el.kind === "log") log(g, f0, f1, rng); else stump(g, f0, f1, rng);
      }
      groundContact(g, from, edgeAt(rb, el.s0, side, 0), edgeAt(rb, el.s1, side, 0));
    }
  }
  for (const end of [0, 1]) {
    if (end === 0 && s0 > 1e-6) continue;
    if (end === 1 && !lastPart) continue;
    for (const el of endLayout(rb, end, walkable)) {
      const rng = mulberry32(el.seed);
      const from = g.p.length / 3;
      const fr = framesAcross(rb, end, el.t0, el.t1, el.kind === "hedge" ? 0.7 : el.kind === "rocks" ? 0.75 : el.t1 - el.t0);
      if (el.kind === "hedge" || el.kind === "rocks") place(g, el.kind, fr.slice(0, -1).map((f, i) => ({ ...f, x: (f.x + fr[i + 1].x) / 2, z: (f.z + fr[i + 1].z) / 2 })), rng);
      else place(g, el.kind, fr, rng);
      groundContact(g, from, fr[0], fr[fr.length - 1]);
    }
  }
  if (part.bridge || (rb.def && rb.def.bridge)) deck(g, part);
  if (shade) {
    for (let v = 0; v < g.p.length / 3; v++) {
      const k = shade.at(g.p[v * 3], g.p[v * 3 + 2]);
      if (k !== 1) { g.c[v * 4] *= k; g.c[v * 4 + 1] *= k; g.c[v * 4 + 2] *= k; }
    }
  }
  return g;
}

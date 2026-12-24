// Natural path v2 render geometry (T35): the earth & grass trail along a ribbon, stone stepping stones and stone
// blocks. Pure (no Babylon, no DOM): returns plain arrays that pieces.js turns into meshes (normals are computed
// there). Texture coordinates follow textures/trail.js (TRAIL_U columns across, TRAIL_LEN metres per tile along)
// and STONE_LEN metres per stone tile.
//
//   trailGeometry(part, { walkable, shade? }) -> { positions, uvs, indices, colors }  (colors: baked AO and canopy
//     shade, T43; RGBA per vertex, grey, multiplied with the trail texture)
//     part = a ribbon part from chunks.js: { samples: [{ s, x, y, z, tx, tz }], width, rb?, s0?, s1?, clearing? }
//     Cross-section (8 columns): bank bottom, bank middle, edge, grass/earth line, earth/grass line, edge, bank
//     middle, bank bottom. The banks fall away outside each edge into the forest floor (decor/ground.js lifts the
//     floor to just under them), so the path never shows an underside. Where a ribbon end has nothing walkable
//     beyond it (a gap, a stepping-stone run, a bridge over a dip), the end gets a deep earth face and the banks
//     near it go deep too, so the gap reads as a ravine cliff.
//   stoneGeometry(disc, depth) -> { positions, uvs, indices }   irregular stone top + a column into the ravine
//   blockGeometry(obox) -> { positions, uvs, indices }            a turned box (stairs, stair side walls)
import { TRAIL_U, TRAIL_LEN, STONE_LEN } from "../textures/trail.js";
import { edgingLayout } from "./edging.js";

export const BANK = { MID_OUT: 0.6, MID_DROP: 0.35, OUT: 1.4, DROP: 2.6 }; // bank columns: metres out / down from the edge
export const CAP_DEPTH = 14;  // depth of an end face over a gap (m)
export const CAP_BLEND = 2.5; // the banks deepen over this many metres before such an end
export const STONE_DEPTH = 14;
export const NARROW_CAP_DEPTH = 0.9; // end faces over a narrow slot (gap <= NARROW_GAP m) stop just under the river (T51)
export const NARROW_GAP = 2.4;

const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Grass band width at each side of the walking strip (m) for a half width hw.
export const grassWidth = (hw, clearing) => Math.min(hw * (clearing ? 0.5 : 0.36), clearing ? 3.5 : 1.4);

// Adds triangle (a, b, c) (vertex indices) facing along `expect` ([x, y, z]).
function face(pos, idx, a, b, c, expect) {
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const A = P(a), B = P(b), C = P(c);
  const u = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], v = [C[0] - B[0], C[1] - B[1], C[2] - B[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * expect[0] + n[1] * expect[1] + n[2] * expect[2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
}

// Does the ribbon part's end at arc length `s` (with travel direction (tx, tz) pointing away from the ribbon when
// `out` = +1) have walkable ground right beyond its centre? Then no deep end face is needed.
// k (T56) = tan of the end's cut angle: the end line sits k * t further along at lateral offset t, so the probes
// start from it (on a square end k = 0, as before).
export function continues(q, out, hw, walkable, k = 0) {
  if (!walkable) return false;
  for (const f of [0, 0.5, -0.5]) {
    const a = out * 0.4 + k * f * hw;
    const x = q.x + q.tx * a - q.tz * f * hw, z = q.z + q.tz * a + q.tx * f * hw;
    if (walkable(x, z, q.y)) return true;
  }
  return false;
}

// Is the gap beyond this ribbon end narrow (walkable ground again within NARROW_GAP m)?
export function narrowBeyond(q, out, hw, walkable, k = 0) {
  for (let d = 0.8; d <= NARROW_GAP + 0.4; d += 0.4) {
    for (const f of [0, 0.5, -0.5]) {
      const a = out * d + k * f * hw;
      if (walkable(q.x + q.tx * a - q.tz * f * hw, q.z + q.tz * a + q.tx * f * hw, q.y)) return true;
    }
  }
  return false;
}

// T56: along-path shift of a trail vertex at arc length s and lateral offset t on a ribbon with angled open ends, so
// the end rows lie on the cut lines (s = startK * t, s = length + endK * t). The shear eases in over CUT_EASE m
// before each cut end (at most half the ribbon), so rows never fold over each other. 0 on square ends.
export const CUT_EASE = 3;
export function cutShift(rb, s, t) {
  if (!rb || (!rb.startK && !rb.endK)) return 0;
  const R = Math.max(1e-6, Math.min(CUT_EASE, rb.length / 2));
  const wS = Math.max(0, Math.min(1, (R - s) / R)), wE = Math.max(0, Math.min(1, (s - (rb.length - R)) / R));
  return t * ((rb.startK || 0) * wS + (rb.endK || 0) * wE);
}

// Baked ambient occlusion of the trail cross-section (T43), per column (bank bottom .. bank bottom): the bank sides
// darken as they run in under the forest floor; along a closed edge with edging (logs, rocks, hedges) the edge and
// the grass beside it sit in the edging's contact shade.
export const TRAIL_AO = { COL: [0.72, 0.9, 1, 1, 1, 1, 0.9, 0.72], EDGING: [0.92, 0.84, 0.88, 1], EDGING_FADE: 0.6 };

// How much edging stands beside arc length s on one side (0..1, soft at the element ends). layout = edgingLayout.
function edgingNear(layout, s) {
  let w = 0;
  for (const el of layout) {
    const out = Math.max(el.s0 - s, s - el.s1, 0);
    if (out < TRAIL_AO.EDGING_FADE) w = Math.max(w, 1 - smooth(0, TRAIL_AO.EDGING_FADE, out));
  }
  return w;
}

// opts.shade = decor/shade.js canopy shade (T43, optional). Returns { positions, uvs, indices, colors } (RGBA per vertex).
// T118: softEnds (the snow stage) = no flat end face and no deepened banks at an open ribbon end: decorSnowPlan.js draws a broken rock lip and a snow cornice there instead.
export function trailGeometry(part, { walkable = null, shade = null, softEnds = false } = {}) {
  const S = part.samples || [];
  const positions = [], uvs = [], indices = [], colors = [];
  if (S.length < 2) return { positions, uvs, indices, colors };
  const hw = part.width / 2, g = Math.min(grassWidth(hw, part.clearing), hw * 0.8);
  const rb = part.rb || null;
  const L = rb ? rb.length : S[S.length - 1].s;
  // deep end faces: only at the ribbon's real ends, and only where nothing walkable carries on
  const first = S[0], last = S[S.length - 1];
  const kS = rb ? rb.startK || 0 : 0, kE = rb ? rb.endK || 0 : 0; // T56: angled open ends
  const capStart = !softEnds && rb && first.s <= 1e-6 && !continues(first, -1, hw, walkable, kS);
  const capEnd = !softEnds && rb && last.s >= L - 1e-6 && !continues(last, 1, hw, walkable, kE);
  const depthStart = capStart && walkable && narrowBeyond(first, -1, hw, walkable, kS) ? NARROW_CAP_DEPTH : CAP_DEPTH;
  const depthEnd = capEnd && walkable && narrowBeyond(last, 1, hw, walkable, kE) ? NARROW_CAP_DEPTH : CAP_DEPTH;
  const U = [TRAIL_U.bankBottom, TRAIL_U.bankMid, TRAIL_U.edge, TRAIL_U.inner, 1 - TRAIL_U.inner, 1 - TRAIL_U.edge, 1 - TRAIL_U.bankMid, 1 - TRAIL_U.bankBottom];
  const COLS = U.length;
  // T43: edging along each side (the same cached layout edging.js draws; only known with a walk test, as there)
  const layouts = rb && walkable ? [edgingLayout(rb, 1, walkable), edgingLayout(rb, -1, walkable)] : null;
  const AO = TRAIL_AO, EDG = [...AO.EDGING, ...AO.EDGING.slice().reverse()];
  S.forEach((q, i) => {
    // how much the path turns here (1/m, + = left) -> limit the inner bank's reach so it never folds over
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
    const ds = Math.max(1e-6, b.s - a.s);
    const k = (a.tx * b.tz - a.tz * b.tx) / ds; // heading change per metre, > 0 = turning left (left = (-tz, tx))
    const inner = Math.abs(k) > 1e-6 ? Math.max(0, 1 / Math.abs(k) - hw) : Infinity; // room inside the turn
    // deepen the banks near an end with a deep face
    const toCap = Math.min(capStart ? q.s : Infinity, capEnd ? L - q.s : Infinity);
    const deep = 1 - smooth(0, CAP_BLEND, toCap);
    const capDepth = capStart && (!capEnd || q.s < L - q.s) ? depthStart : depthEnd;
    const lx = -q.tz, lz = q.tx; // unit left
    const cols = [];
    for (const side of [1, -1]) {
      const lim = side * k > 0 ? inner * 0.8 : Infinity; // the inner side of a turn
      const out = Math.min(BANK.OUT + (0.6 - BANK.OUT) * deep, lim), mid = Math.min(BANK.MID_OUT, lim * 0.5);
      const drop = BANK.DROP + (capDepth - BANK.DROP) * deep;
      const c = [[hw + out, -drop], [hw + mid, -BANK.MID_DROP], [hw, 0], [hw - g, 0]];
      cols.push(side > 0 ? c : c.slice().reverse());
    }
    const lat = [...cols[0].map(([t, dy]) => [t, dy]), ...cols[1].map(([t, dy]) => [-t, dy])];
    const near = layouts ? [edgingNear(layouts[0], q.s), edgingNear(layouts[1], q.s)] : [0, 0];
    for (let j = 0; j < COLS; j++) {
      const [t, dy] = lat[j];
      const sh = cutShift(rb, q.s, t); // T56: rows near an angled end are sheared onto the cut line
      const x = q.x + lx * t + q.tx * sh, z = q.z + lz * t + q.tz * sh;
      positions.push(x, q.y + dy, z);
      uvs.push(U[j], (q.s + sh) / TRAIL_LEN);
      const w = near[j < COLS / 2 ? 0 : 1];
      const k = AO.COL[j] * (1 - (1 - EDG[j]) * w) * (shade ? shade.at(x, z) : 1);
      colors.push(k, k, k, 1);
    }
    if (i > 0) {
      const p0 = (i - 1) * COLS, p1 = i * COLS;
      for (let j = 0; j < COLS - 1; j++) {
        const A = p0 + j, B = p1 + j, C = p0 + j + 1, D = p1 + j + 1;
        // outward-and-up facing: the strip's own orientation (checked against the top surface)
        const up = j === 0 ? [lx, 1, lz] : j === COLS - 2 ? [-lx, 1, -lz] : [0, 1, 0];
        face(positions, indices, A, C, B, up);
        face(positions, indices, C, D, B, up);
      }
    }
  });
  // deep end faces
  const cap = (q, row, out, depth) => {
    const base = positions.length / 3;
    for (let j = 0; j < COLS; j++) {
      const o = (row * COLS + j) * 3;
      const x = positions[o], y = positions[o + 1], z = positions[o + 2];
      const t = (j - (COLS - 1) / 2) * 0.7;
      const k = colors[(row * COLS + j) * 4]; // T43: the cliff face starts as lit as the trail edge, darkens downward
      positions.push(x, y, z); uvs.push(0.05, t / TRAIL_LEN); colors.push(k, k, k, 1);
      positions.push(x, q.y - depth, z); uvs.push(0.0, t / TRAIL_LEN + 0.3); colors.push(k * 0.6, k * 0.6, k * 0.6, 1);
    }
    const n = [q.tx * out, 0, q.tz * out];
    for (let j = 0; j < COLS - 1; j++) {
      const A = base + j * 2, B = base + j * 2 + 1, C = base + j * 2 + 2, D = base + j * 2 + 3;
      face(positions, indices, A, B, C, n);
      face(positions, indices, C, B, D, n);
    }
  };
  if (capStart) cap(first, 0, -1, depthStart);
  if (capEnd) cap(last, S.length - 1, 1, depthEnd);
  return { positions, uvs, indices, colors };
}

// ---- stepping stones ----
// T118: organic (the snow stage) = a faceted, uneven rock column that narrows to a ragged point instead of a straight 14 m shaft; the top is the same.
// T142b: a `tight` stone or a `pillar` stone (Dessert Town S1: the macaron stones and the rock-candy pillar hops) fits its collider: the top's
// centre only FIT_RISE m proud (the T138b 0.03 m standing rule), the rim exactly on the disc's edge (not 1.08 r) and the bevel and column
// tucked inside it (no 0.1 m bevel past the rim), so nothing drawn stands outside the collider and her feet meet the drawn top.
export const FIT_RISE = 0.015;
export function stoneGeometry(d, depth = STONE_DEPTH, organic = false) {
  const positions = [], uvs = [], indices = [];
  const top = d.y + (d.h || 0) / 2, seed = (d.seed || 0) * 13.7 + d.x * 0.31 + d.z * 0.17, fit = !!(d.tight || d.pillar);
  const n = (organic ? 12 : 9) + Math.floor(hash(seed) * 3);
  const rad = [], ang = [];
  for (let j = 0; j < n; j++) {
    ang.push(((j + 0.25 * (hash(seed + j * 3.1) - 0.5)) / n) * Math.PI * 2);
    rad.push(fit ? d.r : d.r * (1.0 + 0.08 * hash(seed + j * 7.3))); // never smaller than the walkable disc
  }
  const ring = (f, dy, ext = 0) => ang.map((a, j) => [d.x + Math.sin(a) * (rad[j] * f + ext), top + dy, d.z + Math.cos(a) * (rad[j] * f + ext)]);
  const add = (p, u, v) => { positions.push(p[0], p[1], p[2]); uvs.push(u, v); return positions.length / 3 - 1; };
  // top: a fan around a slightly raised centre
  const c = add([d.x, top + (fit ? FIT_RISE : 0.04), d.z], d.x / STONE_LEN, d.z / STONE_LEN);
  const rim = ring(1, 0).map((p) => add(p, p[0] / STONE_LEN, p[2] / STONE_LEN));
  for (let j = 0; j < n; j++) face(positions, indices, c, rim[j], rim[(j + 1) % n], [0, 1, 0]);
  // bevel and column, each its own vertices (so the top's normals stay flat)
  const rows = fit
    ? [[1, 0, 0], [0.97, -0.12, 0], [0.92, -1.2, 0], [0.8, -depth, 0]]
    : organic
    ? [[1, 0, 0, 0], [1, -0.2, 0.1, 0.03], [0.9, -0.8, 0, 0.12], [0.78, -2.2, -0.1, 0.18], [0.6, -4.5, -0.3, 0.22], [0.38, -8, -0.2, 0.22], [0.12, -12, 0, 0.08]]
    : [[1, 0, 0], [1, -0.18, 0.08], [0.92, -1.2, 0.05], [0.8, -depth, 0]];
  // organic rows: every vertex gets its own radius and depth wobble (the same value for the seam copy of vertex 0, so it closes)
  const wob = (r, j) => hash(seed * 1.3 + r * 17.1 + (j % n) * 5.7);
  const ringAt = (r, j) => {
    const [f, dy, ext, amp = 0] = rows[r], a = ang[j % n], k = rad[j % n] * f + ext + (amp ? (wob(r, j) - 0.5) * 2 * amp * d.r : 0), y = top + dy * (amp ? 0.8 + 0.4 * wob(r + 9, j) : 1);
    return [d.x + Math.sin(a) * Math.max(0.05, k), y, d.z + Math.cos(a) * Math.max(0.05, k)];
  };
  const verts = rows.map((_, r) => ang.map((a, j) => { const p = ringAt(r, j); return add(p, (a * d.r) / STONE_LEN, p[1] / STONE_LEN); }));
  // close the seam: repeat the first column with u continued
  const seamU = (Math.PI * 2 * d.r) / STONE_LEN;
  const seam = rows.map((_, r) => { const p = ringAt(r, 0); return add(p, seamU + (ang[0] * d.r) / STONE_LEN, p[1] / STONE_LEN); });
  for (let r = 0; r < rows.length - 1; r++) {
    for (let j = 0; j < n; j++) {
      const j2 = j + 1;
      const A = verts[r][j], B = verts[r + 1][j], C = j2 < n ? verts[r][j2] : seam[r], D = j2 < n ? verts[r + 1][j2] : seam[r + 1];
      const am = (ang[j] + (j2 < n ? ang[j2] : ang[0] + Math.PI * 2)) / 2, out = [Math.sin(am), 0, Math.cos(am)];
      face(positions, indices, A, B, C, out);
      face(positions, indices, C, B, D, out);
    }
  }
  return { positions, uvs, indices };
}

// ---- stone blocks (obox: x, y, z centre, w along local x, h, d along local z, yaw like Babylon rotation.y) ----
export function blockGeometry(o) {
  const positions = [], uvs = [], indices = [];
  const cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
  const W = (lx, ly, lz) => [o.x + lx * cy + lz * sy, o.y + ly, o.z - lx * sy + lz * cy];
  const hx = o.w / 2, hy = o.h / 2, hz = o.d / 2;
  // [normal (local), corner list (local), uv axes]
  const faces = [
    [[0, 1, 0], [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]], [0, 2]],
    [[0, -1, 0], [[-hx, -hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz]], [0, 2]],
    [[1, 0, 0], [[hx, -hy, -hz], [hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz]], [2, 1]],
    [[-1, 0, 0], [[-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, hz]], [2, 1]],
    [[0, 0, 1], [[-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz]], [0, 1]],
    [[0, 0, -1], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz]], [0, 1]],
  ];
  for (const [n, corners, [ua, va]] of faces) {
    const base = positions.length / 3;
    for (const c of corners) {
      const p = W(c[0], c[1], c[2]);
      positions.push(p[0], p[1], p[2]);
      const local = [c[0] + o.x, c[1] + o.y, c[2] + o.z];
      uvs.push(local[ua] / STONE_LEN, local[va] / STONE_LEN);
    }
    const wn = [n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy];
    face(positions, indices, base, base + 1, base + 2, wn);
    face(positions, indices, base, base + 2, base + 3, wn);
  }
  return { positions, uvs, indices };
}

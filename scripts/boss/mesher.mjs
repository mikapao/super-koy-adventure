// T65: offline meshing for the bear sculpt. Node only.
//   surfaceNetsHalf(field, box, h) -> { pos: number[] (xyz), tris: number[] (abc) }
//     The +x half (x >= 0) of a mirror-symmetric field as a surface-nets mesh. The cut at x = 0 is an open seam: every
//     vertex on it has x === 0 exactly. Faces are counter-clockwise from outside.
//   decimate(mesh, target, opts) -> mesh: quadric edge collapse (Garland-Heckbert) down to `target` faces. Seam
//     vertices (x === 0) only slide along the seam and stay on x = 0, so mirroring the half gives a closed, exactly
//     symmetric surface. A small edge-length term keeps the facets big and even (no slivers).
//   mirrorHalf(mesh) -> mesh: the half plus its mirror image (shared seam vertices welded).

export function surfaceNetsHalf(field, box, h) {
  // grid points at x = (i - 0.5) h (i = 0..nx), so cell 0 is centred on x = 0
  const nx = Math.ceil(box.max[0] / h) + 2;
  const y0 = box.min[1] - h, z0 = box.min[2] - h;
  const ny = Math.ceil((box.max[1] - y0) / h) + 2, nz = Math.ceil((box.max[2] - z0) / h) + 2;
  const gx = (i) => (i - 0.5) * h, gy = (j) => y0 + j * h, gz = (k) => z0 + k * h;
  const N = (nx + 1) * (ny + 1) * (nz + 1);
  const F = new Float32Array(N);
  const gi = (i, j, k) => (i * (ny + 1) + j) * (nz + 1) + k;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) F[gi(i, j, k)] = field(gx(i), gy(j), gz(k));

  // one vertex per cell that the surface crosses
  const cellV = new Int32Array(nx * ny * nz).fill(-1);
  const ci = (i, j, k) => (i * ny + j) * nz + k;
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    const v = corners.map(([a, b, c]) => F[gi(i + a, j + b, k + c)]);
    let neg = 0; for (const f of v) if (f < 0) neg++;
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      const A = corners[a], B = corners[b];
      sx += gx(i + A[0] + (B[0] - A[0]) * t); sy += gy(j + A[1] + (B[1] - A[1]) * t); sz += gz(k + A[2] + (B[2] - A[2]) * t);
      n++;
    }
    let p = [sx / n, sy / n, sz / n];
    if (i === 0) p[0] = 0;
    // pull the vertex onto the surface (two Newton steps along the gradient, staying inside the cell)
    for (let it = 0; it < 2; it++) {
      const e = h * 0.05, f0 = field(p[0], p[1], p[2]);
      const g = [i === 0 ? 0 : field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)].map((x) => x / (2 * e));
      const g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
      if (g2 < 1e-12) break;
      const q = [p[0] - (f0 * g[0]) / g2, p[1] - (f0 * g[1]) / g2, p[2] - (f0 * g[2]) / g2];
      const lo = [gx(i), gy(j), gz(k)], hi = [gx(i + 1), gy(j + 1), gz(k + 1)];
      for (let a = 0; a < 3; a++) q[a] = Math.min(hi[a], Math.max(lo[a], q[a]));
      if (i === 0) q[0] = 0;
      p = q;
    }
    cellV[ci(i, j, k)] = pos.length / 3;
    pos.push(p[0], p[1], p[2]);
  }

  // one quad per grid edge with a sign change, joining the 4 cells around the edge
  const tris = [];
  const quad = (a, b, c, d, dir) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const P = (q) => [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]];
    const pa = P(a), pb = P(b), pc = P(c), pd = P(d);
    const n = crossV(subV(pc, pa), subV(pd, pb));
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) { const t = b; b = d; d = t; }
    // split along the shorter diagonal
    if (dist2(P(a), P(c)) <= dist2(P(b), P(d))) tris.push(a, b, c, a, c, d);
    else tris.push(a, b, d, b, c, d);
  };
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) {
    const f0 = F[gi(i, j, k)];
    const cv = (a, b, c) => (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz ? -1 : cellV[ci(a, b, c)]);
    if (i < nx && j > 0 && k > 0 && j < ny && k < nz) { // x edge
      const f1 = F[gi(i + 1, j, k)];
      if ((f0 < 0) !== (f1 < 0)) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), [f0 < 0 ? 1 : -1, 0, 0]);
    }
    if (j < ny && i > 0 && k > 0 && i < nx && k < nz) { // y edge
      const f1 = F[gi(i, j + 1, k)];
      if ((f0 < 0) !== (f1 < 0)) quad(cv(i - 1, j, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i - 1, j, k), [0, f0 < 0 ? 1 : -1, 0]);
    }
    if (k < nz && i > 0 && j > 0 && i < nx && j < ny) { // z edge
      const f1 = F[gi(i, j, k + 1)];
      if ((f0 < 0) !== (f1 < 0)) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), [0, 0, f0 < 0 ? 1 : -1]);
    }
  }
  return { pos, tris };
}

const subV = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// ---- quadric edge collapse ----
class Heap { // min-heap of [cost, u, v, stamp]
  constructor() { this.a = []; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

export function decimate(mesh, target, opts = {}) {
  const lambda = opts.lambda ?? 0.02; // weight of the edge-length term (per m^2 of edge length squared)
  const minQ = opts.minQuality ?? 0.2; // reject collapses that make a triangle thinner than this (1 = equilateral)
  const locked = opts.locked || (() => false); // (x, y, z) -> true keeps a vertex where it is
  const P = mesh.pos.slice();
  const nv = P.length / 3;
  const T = mesh.tris.slice();
  const nf = T.length / 3;
  const alive = new Uint8Array(nf).fill(1);
  const seam = new Uint8Array(nv), lock = new Uint8Array(nv);
  for (let v = 0; v < nv; v++) { seam[v] = P[v * 3] === 0 ? 1 : 0; lock[v] = locked(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) ? 1 : 0; }
  const vf = Array.from({ length: nv }, () => []);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) vf[T[f * 3 + k]].push(f);
  const Q = new Float64Array(nv * 10);
  const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const faceN = (f, over = -1, at = null) => {
    const q = [0, 1, 2].map((k) => (T[f * 3 + k] === over ? at : pt(T[f * 3 + k])));
    return crossV(subV(q[1], q[0]), subV(q[2], q[0]));
  };
  const quality = (a, b, c) => {
    const n = crossV(subV(b, a), subV(c, a)), A = Math.hypot(n[0], n[1], n[2]) / 2;
    const s = dist2(a, b) + dist2(b, c) + dist2(c, a);
    return s > 0 ? (4 * Math.sqrt(3) * A) / s : 0;
  };
  for (let f = 0; f < nf; f++) {
    const n = faceN(f), l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-14) continue;
    const a = n[0] / l, b = n[1] / l, c = n[2] / l, p0 = pt(T[f * 3]), d = -(a * p0[0] + b * p0[1] + c * p0[2]);
    const w = l / 2; // area weight
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) { const v = T[f * 3 + k]; for (let i = 0; i < 10; i++) Q[v * 10 + i] += q[i] * w; }
  }
  const qerr = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const stamp = new Int32Array(nv);
  const nbrs = (v) => { const s = new Set(); for (const f of vf[v]) if (alive[f]) for (let k = 0; k < 3; k++) { const w = T[f * 3 + k]; if (w !== v) s.add(w); } return s; };
  const edgeFaces = (u, v) => vf[u].filter((f) => alive[f] && (T[f * 3] === v || T[f * 3 + 1] === v || T[f * 3 + 2] === v));

  // best position and cost for collapsing u-v (or null if not allowed)
  function plan(u, v) {
    if (lock[u] && lock[v]) return null;
    const ef = edgeFaces(u, v);
    if (ef.length === 0) return null;
    const boundary = ef.length === 1;
    if (seam[u] && seam[v] && !boundary) return null;
    if (boundary && !(seam[u] && seam[v])) return null; // only the seam is open
    const q = new Float64Array(10);
    for (let i = 0; i < 10; i++) q[i] = Q[u * 10 + i] + Q[v * 10 + i];
    const pu = pt(u), pv = pt(v);
    let cands;
    if (lock[u]) cands = [pu];
    else if (lock[v]) cands = [pv];
    else if (seam[u] && !seam[v]) cands = [pu];
    else if (seam[v] && !seam[u]) cands = [pv];
    else {
      cands = [pu, pv, [(pu[0] + pv[0]) / 2, (pu[1] + pv[1]) / 2, (pu[2] + pv[2]) / 2]];
      const opt = solve(q, seam[u] && seam[v]);
      if (opt && dist2(opt, cands[2]) < dist2(pu, pv) * 1.0) cands.push(opt);
      if (seam[u] && seam[v]) for (const c of cands) c[0] = 0;
    }
    let best = null, bc = Infinity;
    for (const c of cands) { const e = qerr(q, c[0], c[1], c[2]); if (e < bc) { bc = e; best = c; } }
    const L2 = dist2(pu, pv);
    return { pos: best, cost: Math.max(0, bc) + lambda * L2 * L2 };
  }
  function solve(q, onSeam) {
    if (onSeam) { // minimise in the plane x = 0 (2x2 in y, z)
      const a = q[4], b = q[5], c = q[7], det = a * c - b * b;
      if (Math.abs(det) < 1e-12) return null;
      const ry = -q[6], rz = -q[8];
      return [0, (ry * c - b * rz) / det, (a * rz - b * ry) / det];
    }
    const m = [[q[0], q[1], q[2]], [q[1], q[4], q[5]], [q[2], q[5], q[7]]], r = [-q[3], -q[6], -q[8]];
    const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    if (Math.abs(det) < 1e-12) return null;
    const D = (c) => { const mm = m.map((row, i) => row.map((x, j) => (j === c ? r[i] : x))); return mm[0][0] * (mm[1][1] * mm[2][2] - mm[1][2] * mm[2][1]) - mm[0][1] * (mm[1][0] * mm[2][2] - mm[1][2] * mm[2][0]) + mm[0][2] * (mm[1][0] * mm[2][1] - mm[1][1] * mm[2][0]); };
    return [D(0) / det, D(1) / det, D(2) / det];
  }
  // topology + shape checks for moving u and v to `pos`
  function valid(u, v, pos) {
    const ef = edgeFaces(u, v);
    const nu = nbrs(u), nv2 = nbrs(v);
    let common = 0; for (const w of nu) if (nv2.has(w)) common++;
    if (common !== ef.length) return false; // link condition
    for (const [x, y] of [[u, v], [v, u]]) {
      for (const f of vf[x]) {
        if (!alive[f] || ef.includes(f)) continue;
        const n0 = faceN(f);
        const n1 = faceN(f, x, pos);
        const l0 = Math.hypot(...n0), l1 = Math.hypot(...n1);
        if (l1 < 1e-12) return false;
        if ((n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) / (l0 * l1) < 0.3) return false; // no flips or folds
        const q = [0, 1, 2].map((k) => (T[f * 3 + k] === x ? pos : pt(T[f * 3 + k])));
        const qa = quality(q[0], q[1], q[2]);
        const qb = quality(pt(T[f * 3]), pt(T[f * 3 + 1]), pt(T[f * 3 + 2]));
        if (qa < minQ && qa < qb) return false; // no new slivers
      }
    }
    // a non-seam vertex must not become a seam-edge member through a face with two seam vertices that is not on it
    return true;
  }

  const heap = new Heap();
  const pushEdges = (u) => { for (const w of nbrs(u)) { const pl = plan(u, w); if (pl) heap.push([pl.cost, u, w, stamp[u] + stamp[w] * 1e6]); } };
  for (let u = 0; u < nv; u++) for (const w of nbrs(u)) if (w > u) { const pl = plan(u, w); if (pl) heap.push([pl.cost, u, w, stamp[u] + stamp[w] * 1e6]); }
  let faces = nf;
  const dead = new Uint8Array(nv);
  while (faces > target && heap.size) {
    const [, u, v, st] = heap.pop();
    if (dead[u] || dead[v] || st !== stamp[u] + stamp[v] * 1e6) continue;
    const pl = plan(u, v);
    if (!pl || !valid(u, v, pl.pos)) continue;
    // collapse v into u
    P[u * 3] = pl.pos[0]; P[u * 3 + 1] = pl.pos[1]; P[u * 3 + 2] = pl.pos[2];
    if (seam[v]) seam[u] = 1;
    if (lock[v]) lock[u] = 1;
    for (let i = 0; i < 10; i++) Q[u * 10 + i] += Q[v * 10 + i];
    for (const f of vf[v]) {
      if (!alive[f]) continue;
      const hasU = T[f * 3] === u || T[f * 3 + 1] === u || T[f * 3 + 2] === u;
      if (hasU) { alive[f] = 0; faces--; continue; }
      for (let k = 0; k < 3; k++) if (T[f * 3 + k] === v) T[f * 3 + k] = u;
      vf[u].push(f);
    }
    vf[u] = vf[u].filter((f) => alive[f]);
    dead[v] = 1;
    stamp[u]++;
    for (const w of nbrs(u)) stamp[w]++;
    pushEdges(u);
    for (const w of nbrs(u)) pushEdges(w);
  }
  // compact
  const map = new Int32Array(nv).fill(-1), pos = [], tris = [];
  for (let f = 0; f < nf; f++) {
    if (!alive[f]) continue;
    for (let k = 0; k < 3; k++) {
      const v = T[f * 3 + k];
      if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      tris.push(map[v]);
    }
  }
  return { pos, tris };
}

// The half plus its mirror (x -> -x, winding reversed). Seam vertices (x === 0) are shared.
export function mirrorHalf(mesh) {
  const nv = mesh.pos.length / 3;
  const pos = mesh.pos.slice(), map = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    if (mesh.pos[v * 3] === 0) { map[v] = v; continue; }
    map[v] = pos.length / 3;
    pos.push(-mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]);
  }
  const tris = mesh.tris.slice();
  for (let f = 0; f < mesh.tris.length / 3; f++) tris.push(map[mesh.tris[f * 3]], map[mesh.tris[f * 3 + 2]], map[mesh.tris[f * 3 + 1]]);
  return { pos, tris };
}

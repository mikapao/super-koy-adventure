// T65: signed distance helpers for the offline bear sculpt (scripts/boss/sculpt.mjs). Node only, never in the game bundle.
// A "shape" is a list of primitives { d(x, y, z) -> distance, label, k (blend radius into the union) }. The field is a
// smooth union (polynomial smin) of all primitives, then optional carves (smooth subtractions) and clips.

export const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Orthonormal frame from a main axis `w` (local y) and a hint for local z.
export function frame(w, hintZ = [0, 0, 1]) {
  const Y = norm(w);
  let X = cross(Y, hintZ);
  if (Math.hypot(X[0], X[1], X[2]) < 1e-6) X = cross(Y, [1, 0, 0]);
  X = norm(X);
  const Z = cross(X, Y);
  return [X, Y, Z];
}

// Ellipsoid with centre c and radii r = [rx, ry, rz]; optional frame F = [X, Y, Z] (radii along those axes).
export function ellipsoid(c, r, F = null) {
  return (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (F) { const p = [px, py, pz]; px = dot(p, F[0]); py = dot(p, F[1]); pz = dot(p, F[2]); }
    const ax = px / r[0], ay = py / r[1], az = pz / r[2];
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = px / (r[0] * r[0]), by = py / (r[1] * r[1]), bz = pz / (r[2] * r[2]);
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  };
}

// Round cone (tapered capsule) from a (radius ra) to b (radius rb). Exact (iq's sdRoundCone).
// squash: optional [sx, sz, F] to flatten the cross-section (scales the distance, so keep it near 1).
export function roundCone(a, b, ra, rb) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba), rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const pa = [x - a[0], y - a[1], z - a[2]];
    const yy = dot(pa, ba);
    const zz = yy - l2;
    const xv = [pa[0] * l2 - ba[0] * yy, pa[1] * l2 - ba[1] * yy, pa[2] * l2 - ba[2] * yy];
    const x2 = dot(xv, xv), y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
  };
}

// A round cone whose cross-section is an ellipse: space is scaled by `s` = [sx, sy, sz] in frame F before the test
// (distance corrected by the smallest scale, a fair approximation for mild squashes).
export function squashed(fn, centre, s, F = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const m = Math.min(s[0], s[1], s[2]);
  return (x, y, z) => {
    const p = [x - centre[0], y - centre[1], z - centre[2]];
    const lx = dot(p, F[0]) / s[0], ly = dot(p, F[1]) / s[1], lz = dot(p, F[2]) / s[2];
    const q = [centre[0] + lx * F[0][0] + ly * F[1][0] + lz * F[2][0], centre[1] + lx * F[0][1] + ly * F[1][1] + lz * F[2][1], centre[2] + lx * F[0][2] + ly * F[1][2] + lz * F[2][2]];
    return fn(q[0], q[1], q[2]) * m;
  };
}

export const sphere = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
// Half-space: points with dot(p - o, n) > 0 are outside.
export const plane = (o, n) => { const N = norm(n); return (x, y, z) => (x - o[0]) * N[0] + (y - o[1]) * N[1] + (z - o[2]) * N[2]; };

// A shape: smooth union of `prims` ({ d, label, k }), minus `carves` ({ d, k, label }), clipped by `clips` (hard max).
// The field is evaluated at (|x|, y, z): build the +x half only and the result is exactly mirror-symmetric.
// `post` primitives are added (smooth union) after the carves, so a carve does not cut them (the tongue in the mouth).
export function makeShape(prims, carves = [], clips = [], post = []) {
  const field = (x, y, z) => {
    const ax = Math.abs(x);
    let d = Infinity;
    for (const p of prims) {
      const v = p.d(ax, y, z);
      d = d === Infinity ? v : smin(d, v, p.k ?? 0.08);
    }
    for (const c of carves) d = smax(d, -c.d(ax, y, z), c.k ?? 0.02);
    for (const p of post) d = smin(d, p.d(ax, y, z), p.k ?? 0.02);
    for (const c of clips) d = Math.max(d, c(ax, y, z));
    return d;
  };
  // Label of a point: a post primitive it touches, else the carve it lies in (within `eps`), else the nearest primitive.
  const label = (x, y, z, eps = 0.02) => {
    const ax = Math.abs(x);
    for (const p of post) if (p.d(ax, y, z) < eps * 0.5) return p.label;
    for (const c of carves) if (c.label && c.d(ax, y, z) < eps) return c.label;
    let best = Infinity, lab = null;
    for (const p of prims) { const v = p.d(ax, y, z) - (p.bias || 0); if (v < best) { best = v; lab = p.label; } }
    return lab;
  };
  return { field, label, prims, carves };
}

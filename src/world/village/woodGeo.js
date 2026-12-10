// T101: pure geometry (no Babylon, no DOM) of the woodcutter quest's trees and wood bundles; the meshes are woodTrees.js.
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
export const WOOD_COLORS = { needle: "#2E5A4F", snow: "#C9D8EE", trunk: "#8A5A34", trunkDark: "#6B4527", cut: "#E2C08A", marker: "#FFD54A", bark: "#7A5230", end: "#E6C48E" };
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });

// One flat triangle, normal toward `hint` (the left-handed winding rule of treeGeo.js tri()).
function tri(g, p0, p1, p2, col, hint) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return;
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}

// One chopping tree at the origin. Trunk 6 sides (12 tris), two needle tiers with a snow cap each (6 + 6 tris a tier), the gold marker (8 tris).
// Returns { positions, normals, colors, indices, tris, markerFrom (first vertex of the marker), height }.
export function woodTreeLocal() {
  const g = newBuf(), N = 6, needle = hex(WOOD_COLORS.needle), snow = hex(WOOD_COLORS.snow), trunk = hex(WOOD_COLORS.trunk), dark = hex(WOOD_COLORS.trunkDark);
  const ring = (r, y, a0 = 0) => Array.from({ length: N }, (_, i) => { const a = a0 + (i / N) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  // chunky trunk: 0.42 m thick at the foot, 0.32 m at the top (1.9 m), pale cut-ring band near the base so it reads as "for chopping"
  const lo = ring(0.42, 0), hi = ring(0.3, 1.9);
  for (let i = 0; i < N; i++) {
    const k = (i + 1) % N, am = ((i + 0.5) / N) * Math.PI * 2, out = [Math.sin(am), 0, Math.cos(am)], c = i % 2 ? trunk : dark;
    tri(g, lo[i], hi[i], hi[k], c, out);
    tri(g, lo[i], hi[k], lo[k], shade(c, 1.12), out);
  }
  // tiers: [foot y, radius, height]
  for (const [y0, r0, h] of [[1.15, 1.25, 1.45], [2.1, 0.85, 1.35]]) {
    const apex = [0, y0 + h, 0], base = ring(r0, y0), cap = ring(r0 * 0.62, y0 + h * 0.4);
    for (let i = 0; i < N; i++) {
      const k = (i + 1) % N, am = ((i + 0.5) / N) * Math.PI * 2, out = [Math.sin(am) * h, r0 * 0.9, Math.cos(am) * h];
      tri(g, base[i], apex, base[k], shade(needle, 0.85 + 0.25 * (i % 3) / 2), out);
      tri(g, cap[i], apex, cap[k], shade(snow, 0.94 + 0.06 * (i % 2)), out); // the snow cap sits a hair outside the cone
    }
  }
  // the marker: a small gold diamond (octahedron, 8 tris) floating over the crown
  const markerFrom = g.positions.length / 3, my = 4.25, mr = 0.26, mh = 0.4, mc = hex(WOOD_COLORS.marker);
  const top = [0, my + mh, 0], bot = [0, my - mh, 0];
  const sq = [0, 1, 2, 3].map((i) => [Math.sin(0.4 + (i * Math.PI) / 2) * mr, my, Math.cos(0.4 + (i * Math.PI) / 2) * mr]);
  for (let i = 0; i < 4; i++) {
    const a = sq[i], b = sq[(i + 1) % 4], om = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2];
    tri(g, a, top, b, shade(mc, 1.0), [om[0], 0.8, om[2]]);
    tri(g, a, b, bot, shade(mc, 0.8), [om[0], -0.8, om[2]]);
  }
  return { ...g, tris: g.indices.length / 3, markerFrom, height: 3.45 };
}

// One bundle at the origin: three 5-sided logs (two below, one on top), 0.9 m long, light cut ends. 3 x 20 = 60 tris. Returns { ...buffers, tris }.
export function woodBundleLocal() {
  const g = newBuf(), N = 5, bark = hex(WOOD_COLORS.bark), end = hex(WOOD_COLORS.end), L = 0.45, r = 0.15;
  for (const [cz, cy] of [[-0.16, 0.15], [0.16, 0.15], [0, 0.41]]) {
    const ringAt = (x) => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return [x, cy + Math.cos(a) * r, cz + Math.sin(a) * r]; });
    const a = ringAt(-L), b = ringAt(L);
    for (let i = 0; i < N; i++) {
      const k = (i + 1) % N, am = ((i + 0.5) / N) * Math.PI * 2, out = [0, Math.cos(am), Math.sin(am)], c = shade(bark, 0.85 + 0.3 * (i % 2));
      tri(g, a[i], a[k], b[k], c, out);
      tri(g, a[i], b[k], b[i], c, out);
    }
    for (const [ring, sx] of [[a, -1], [b, 1]]) for (let i = 1; i < N - 1; i++) tri(g, ring[0], ring[i], ring[i + 1], end, [sx, 0, 0]);
  }
  return { ...g, tris: g.indices.length / 3 };
}


// T85: the clock-tower town hall of the snow village, as pure geometry (no Babylon, no DOM: testable in Node).
// hallGeometry(opts) -> { opaque, snow, emissive, tris, bounds, obox, steps, ... } where opaque / snow / emissive are plain
// { positions, normals, colors, indices } arrays for the three shared village materials (houses.js createVillageMaterials):
// opaque = timber, stone, chimneys, clock, bell, doors, frames; snow = roof snow, spire snow, icicles; emissive = window panes.
//
// Model frame (matches team/art/hall-sheet.jpg): origin at the centre of the main hall footprint, y = 0 is the bottom of the
// foundation, the entrance faces +Z. In Babylon (left-handed) "left as seen from the front" is +x: the clock tower stands at
// x = +1.1 (front-left), the cross-gable wing goes to the back and sits on the +x half, the veranda is right of the entrance (-x).
// Plan: main hall 11.5 x 6.0 m (x +-5.75, z +-3.0), back wing 6.0 x 2.0 m (x -1.2..4.8, z -5..-3), tower 3.0 x 3.0 m
// (x -0.4..2.6, z 1.5..4.5) with a gabled entry porch and a 3-step stair in front (z 4.5..5.7), veranda deck z 3.0..4.3.
// hallColliders() gives the same obox list the area uses for collision (pure, cheap).

const D2R = Math.PI / 180;
const hexc = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export const FOUNDATION_H = 0.45; // floor level (top of the foundation, the porch and the veranda deck)
export const STEP_RISE = 0.15;
const HW = 5.75, MD = 3.0; // main hall half width / half depth
const YW = 3.5; // top of the walls
const OH = 0.5, TAN = 0.8; // eave overhang, roof slope (39 deg)
const YE = YW + 0.12; // top of the deck at the wall line
const WING = { x0: -1.2, x1: 4.8, z0: -5.0 };
const TOWER = { x0: -0.4, x1: 2.6, z0: 1.5, z1: 4.5, cx: 1.1, cz: 3.0, body: 6.9, belfry: 8.5, spireBase: 8.65, tip: 12.5 };
const PORCH = { x0: 0.0, x1: 2.2, z0: 4.5, z1: 5.0 }; // floor; the two steps follow to z = 5.7
const VER = { x0: -5.4, x1: -0.4, z0: 3.0, z1: 4.3 };
const RIDGE = YE + (MD + OH) * TAN; // deck height at the main ridge (6.27)

// Collision boxes in the model frame: { x, z, w, d, y (centre), h, tag }. Steps (tag "step") rise 0.15 each: 0.15, 0.30, 0.45.
export function hallColliders() {
  const out = [];
  const add = (x0, x1, z0, z1, y0, y1, tag) => out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: (y0 + y1) / 2, h: y1 - y0, tag });
  add(-HW, HW, -MD, MD, 0, RIDGE, "hall"); // main body
  add(WING.x0, WING.x1, WING.z0, -MD + 0.01, 0, RIDGE, "hall"); // back wing
  add(TOWER.x0, TOWER.x1, TOWER.z0, TOWER.z1, 0, TOWER.belfry, "hall"); // tower
  add(PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, 0, 3 * STEP_RISE, "step"); // porch floor 0.45
  add(PORCH.x0, PORCH.x1, PORCH.z1, PORCH.z1 + 0.35, 0, 2 * STEP_RISE, "step"); // 0.30
  add(PORCH.x0, PORCH.x1, PORCH.z1 + 0.35, PORCH.z1 + 0.7, 0, STEP_RISE, "step"); // 0.15
  add(VER.x0, VER.x1, VER.z0, VER.z1, 0, FOUNDATION_H, "hall"); // veranda deck
  add(VER.x0, VER.x1, VER.z1 - 0.1, VER.z1, FOUNDATION_H, 1.35, "hall"); // veranda railing (front)
  add(VER.x0, VER.x0 + 0.1, VER.z0, VER.z1, FOUNDATION_H, 1.35, "hall"); // veranda railing (end)
  return out;
}

const C = {
  woodA: hexc("#8B5A2B"), woodB: hexc("#A06B38"), post: hexc("#4a2e17"), frameD: hexc("#3b2514"), trim: hexc("#5C3A1E"), trim2: hexc("#6d4524"), deck: hexc("#4a3020"), door: hexc("#7b4f2a"), doorDark: hexc("#5f3c20"),
  stoneLo: hexc("#79818b"), stoneHi: hexc("#b3bbc5"), mortar: hexc("#4c5259"), stoneTop: hexc("#b6bdc6"), cap: hexc("#6b727b"), floor: hexc("#7a828c"), plank: hexc("#9a6a3a"),
  snowTop: hexc("#F4F9FF"), snowUnder: hexc("#DCE8F5"), snowIce: hexc("#C6DAEE"),
  amber: hexc("#FFAE42"), glow: hexc("#FFE0A0"), cream: hexc("#FFFDF7"), dark: hexc("#2a2018"), bronze: hexc("#B8863B"),
};

function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const avg = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
const newMesh = () => ({ positions: [], normals: [], colors: [], indices: [] });
const tone = (n) => (n[1] >= 0 ? 0.92 + 0.1 * n[1] : 0.92 + 0.25 * n[1]) + 0.05 * n[2] - 0.04 * n[0];
const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]; // corner i = (i&1, i>>1&1, i>>2&1); faces -a, +a, -b, +b, -c, +c
const ALL = [0, 1, 2, 3, 4, 5];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function hallGeometry(opts = {}) {
  const rng = rngOf(((opts.seed ?? 85) * 7919 + 104729) >>> 0);
  const opaque = newMesh(), snow = newMesh(), glow = newMesh();

  // ---- primitives (same method as houseGeo) ----
  const jc = (c, a = 0.04) => { const k = 1 - a + 2 * a * rng(); return [c[0] * k, c[1] * k, c[2] * k]; };
  // One flat triangle with its own normal; `hint` is the outward direction (winding is flipped to match). col: one colour or three.
  function tri(m, a, b, c, col, hint, raw = false) {
    const u = sub(b, a), v = sub(c, a);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-9) return;
    n = [n[0] / l, n[1] / l, n[2] / l];
    let cols = Array.isArray(col[0]) ? col : [col, col, col];
    if (hint && dot(n, hint) < 0) { const t = b; b = c; c = t; n = [-n[0], -n[1], -n[2]]; cols = [cols[0], cols[2], cols[1]]; }
    const k0 = m.positions.length / 3, t = raw ? 1 : tone(n);
    // Babylon is left-handed: a front face has its (b-a)x(c-a) pointing inward, so the vertices go out as a, c, b (the normal stays outward)
    [[a, cols[0]], [c, cols[2]], [b, cols[1]]].forEach(([q, cc]) => {
      m.positions.push(q[0], q[1], q[2]); m.normals.push(n[0], n[1], n[2]);
      m.colors.push(Math.min(1, cc[0] * t), Math.min(1, cc[1] * t), Math.min(1, cc[2] * t), 1);
    });
    m.indices.push(k0, k0 + 1, k0 + 2);
  }
  const quad = (m, a, b, c, dd, col, hint, raw) => { tri(m, a, b, c, col, hint, raw); tri(m, a, c, dd, col, hint, raw); };
  function solid(m, c, col, faces = ALL, amt = 0.04) {
    const mid = avg(c);
    for (const fi of faces) {
      const q = FACES[fi].map((i) => c[i]);
      quad(m, q[0], q[1], q[2], q[3], jc(col, amt), sub(avg(q), mid));
    }
  }
  const corners = (P, a0, a1, b0, b1, c0, c1) => { const c = []; for (let i = 0; i < 8; i++) c.push(P(i & 1 ? a1 : a0, i & 2 ? b1 : b0, i & 4 ? c1 : c0)); return c; };
  const WP = (x, y, z) => [x, y, z];
  const box = (m, x0, x1, y0, y1, z0, z1, col, faces, amt) => solid(m, corners(WP, x0, x1, y0, y1, z0, z1), col, faces, amt);
  // Wall frames: face 'f' front (+z), 'b' back, 'r' +x, 'l' -x. P(a, y, o): a along the wall (world x on f/b, world z on r/l), o outward.
  const frame = (face, pos) => {
    const P = { f: (a, y, o) => [a, y, pos + o], b: (a, y, o) => [a, y, pos - o], r: (a, y, o) => [pos + o, y, a], l: (a, y, o) => [pos - o, y, a] }[face];
    return { P, n: sub(P(0, 0, 1), P(0, 0, 0)) };
  };
  const boxF = (m, F, a0, a1, y0, y1, o0, o1, col, faces, amt) => solid(m, corners(F.P, a0, a1, y0, y1, o0, o1), col, faces, amt);
  const FRONT_SIDES = [0, 1, 2, 3, 5];
  // A flat strip on a wall plane between two (a, y) points, `hw` half-width, sitting `o` outside the wall.
  function stripF(m, F, p0, p1, hw, o, col, raw) {
    const da = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(da, dy), na = -dy / l * hw, ny = da / l * hw;
    quad(m, F.P(p0[0] + na, p0[1] + ny, o), F.P(p1[0] + na, p1[1] + ny, o), F.P(p1[0] - na, p1[1] - ny, o), F.P(p0[0] - na, p0[1] - ny, o), col, F.n, raw);
  }

  // ---- stone: a block pattern on the side faces (2 rows, staggered columns), plain ledge on top ----
  function stoneSide(x0, z0, x1, z1, y0, y1, outward) { // a wall face from (x0,z0) to (x1,z1), outward = [nx, nz]
    const L = Math.hypot(x1 - x0, z1 - z0), nc = Math.max(1, Math.round(L / 0.85)), rows = 3, hy = (y1 - y0) / rows;
    for (let r = 0; r < rows; r++) {
      const cuts = [0];
      for (let i = 0; i < nc; i++) { const t = (i + (r % 2 ? 0.5 : 1)) / nc; if (t < 0.97 && t > 0.03) cuts.push(t); }
      cuts.push(1);
      for (let i = 0; i < cuts.length - 1; i++) {
        const ta = cuts[i], tb = cuts[i + 1], col = jc(mix(C.stoneLo, C.stoneHi, rng()), 0.08);
        const A = [x0 + (x1 - x0) * ta, z0 + (z1 - z0) * ta], B = [x0 + (x1 - x0) * tb, z0 + (z1 - z0) * tb];
        const dk = mix(col, C.mortar, 0.45), hn = [outward[0], 0, outward[1]], pa = [A[0], y0 + r * hy, A[1]], pb = [B[0], y0 + r * hy, B[1]], pc = [B[0], y0 + (r + 1) * hy, B[1]], pd = [A[0], y0 + (r + 1) * hy, A[1]];
        tri(opaque, pa, pb, pc, [dk, dk, col], hn); tri(opaque, pa, pc, pd, [dk, col, col], hn);
      }
    }
  }
  function stoneBox(x0, x1, z0, z1, y0, y1, sides = "fbrl", top = true) {
    if (sides.includes("f")) stoneSide(x0, z1, x1, z1, y0, y1, [0, 1]);
    if (sides.includes("b")) stoneSide(x0, z0, x1, z0, y0, y1, [0, -1]);
    if (sides.includes("r")) stoneSide(x1, z0, x1, z1, y0, y1, [1, 0]);
    if (sides.includes("l")) stoneSide(x0, z0, x0, z1, y0, y1, [-1, 0]);
    if (top) quad(opaque, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], jc(C.stoneTop, 0.03), [0, 1, 0]);
  }

  // ---- timber wall: two bands (darker boards below, lighter above a belt strip), corner posts ----
  function timberWall(x0, x1, z0, z1, y0, y1, ybelt, faces = "fbrl", tier = 0.46) {
    const bands = [[y0, ybelt, C.woodA], [ybelt, y1, C.woodB]];
    for (const [ya, yb, col] of bands) {
      const nt = Math.max(1, Math.round((yb - ya) / tier));
      for (const f of faces) {
        const F = { f: [x0, x1, z1], b: [x0, x1, z0], r: [z0, z1, x1], l: [z0, z1, x0] }[f];
        const fr = frame(f, F[2]);
        for (let k = 0; k < nt; k++) { // board / log tiers: dark lower edge, lit upper edge, alternating tint
          const t0 = ya + ((yb - ya) * k) / nt, t1 = ya + ((yb - ya) * (k + 1)) / nt, c = jc(k % 2 ? mix(col, C.woodB, 0.35) : col, 0.05);
          const lo = mix(c, C.post, 0.45), hi = c;
          const A = fr.P(F[0], t0, 0), B = fr.P(F[1], t0, 0), Cc = fr.P(F[1], t1, 0), D = fr.P(F[0], t1, 0);
          tri(opaque, A, B, Cc, [lo, lo, hi], fr.n); tri(opaque, A, Cc, D, [lo, hi, hi], fr.n);
        }
      }
    }
    for (const f of faces) {
      const a = { f: [x0, x1, z1], b: [x0, x1, z0], r: [z0, z1, x1], l: [z0, z1, x0] }[f], fr = frame(f, a[2]);
      boxF(opaque, fr, a[0] - 0.05, a[1] + 0.05, ybelt - 0.09, ybelt + 0.09, 0, 0.09, C.post, FRONT_SIDES, 0.03);
    }
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(opaque, px - 0.13, px + 0.13, y0, y1, pz - 0.13, pz + 0.13, C.post, [0, 1, 4, 5, 2, 3].filter((q) => q < 4), 0.03);
  }

  // ---- windows: a dark frame backing, glowing amber panes (emissive part), a cross of mullions, an optional sill ----
  function win(F, a, y0, w, h, sill = true) {
    const hw = w / 2;
    boxF(opaque, F, a - hw - 0.15, a + hw + 0.15, y0 - 0.15, y0 + h + 0.15, 0, 0.09, C.frameD, FRONT_SIDES, 0.03);
    quad(glow, F.P(a - hw, y0, 0.095), F.P(a + hw, y0, 0.095), F.P(a + hw, y0 + h, 0.095), F.P(a - hw, y0 + h, 0.095), jc(C.glow, 0.05), F.n, true);
    boxF(opaque, F, a - 0.035, a + 0.035, y0, y0 + h, 0.09, 0.115, C.frameD, [5], 0.02);
    boxF(opaque, F, a - hw, a + hw, y0 + h / 2 - 0.035, y0 + h / 2 + 0.035, 0.09, 0.115, C.frameD, [5], 0.02);
    if (sill) {
      boxF(opaque, F, a - hw - 0.2, a + hw + 0.2, y0 - 0.23, y0 - 0.15, 0, 0.2, C.trim2, [1, 0, 3, 5], 0.03);
      boxF(opaque, F, a - hw - 0.2, a + hw + 0.2, y0 + h + 0.15, y0 + h + 0.25, 0, 0.14, C.trim2, [5, 3, 0, 1], 0.03);
    }
  }

  // ---- gable end: vertical boards in a triangle, flat trim strips (tie beam, king post, rafters, struts) ----
  function gableEnd(F, cu, halfW, y0, apex, window) {
    const Aa = F.P(cu - halfW, y0, 0), Ab = F.P(cu + halfW, y0, 0), Ac = F.P(cu, apex, 0);
    tri(opaque, Aa, Ab, Ac, jc(C.woodB, 0.05), F.n);
    const o = 0.03, rise = apex - y0;
    stripF(opaque, F, [cu - halfW, y0 + 0.06], [cu + halfW, y0 + 0.06], 0.07, o, C.trim);
    stripF(opaque, F, [cu - halfW + 0.05, y0 + 0.08], [cu, apex - 0.1], 0.07, o, C.trim);
    stripF(opaque, F, [cu + halfW - 0.05, y0 + 0.08], [cu, apex - 0.1], 0.07, o, C.trim);
    stripF(opaque, F, [cu, y0 + 0.06], [cu, apex - 0.1], 0.06, o, C.trim);
    for (const f of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) stripF(opaque, F, [cu + halfW * f, y0 + 0.1], [cu + halfW * f, y0 + rise * (1 - Math.abs(f)) - 0.12], 0.022, 0.025, C.post);
    if (!window) {
      stripF(opaque, F, [cu, y0 + rise * 0.5], [cu - halfW * 0.5, y0 + rise * 0.1], 0.05, o, C.trim);
      stripF(opaque, F, [cu, y0 + rise * 0.5], [cu + halfW * 0.5, y0 + rise * 0.1], 0.05, o, C.trim);
    }
    if (window) win(F, cu, y0 + rise * 0.28, 0.7, 0.62, false);
  }

  // ---- roofs ----
  // Dark deck: two slopes + soffits. axis 'x': ridge along x (across = z); 'z': ridge along z (across = x). t = along, cu = ridge centre.
  const roofP = (axis) => (axis === "x" ? (t, u, v, cu) => [t, v, cu + u] : (t, u, v, cu) => [cu + u, v, t]);
  function deckRoof(axis, t0, t1, cu, hs, yE, tan, wallHs) {
    const P = roofP(axis), yR = yE + hs * tan;
    for (const sg of [-1, 1]) {
      quad(opaque, P(t0, sg * hs, yE, cu), P(t1, sg * hs, yE, cu), P(t1, 0, yR, cu), P(t0, 0, yR, cu), jc(C.deck, 0.04), [sg * tan * (axis === "z" ? 1 : 0), 1, sg * tan * (axis === "x" ? 1 : 0)]);
      if (wallHs) quad(opaque, P(t0, sg * wallHs, yE - 0.12, cu), P(t1, sg * wallHs, yE - 0.12, cu), P(t1, sg * hs, yE - 0.12, cu), P(t0, sg * hs, yE - 0.12, cu), C.trim, [0, -1, 0]);
    }
  }
  // Thick lumpy snow slab over a gable roof: a profile (drip, bulge, lip, slope, ridge, mirrored) extruded along the ridge in columns.
  function snowRoof(axis, t0, t1, cu, hs, yE, tan, o = {}) {
    const P = roofP(axis), dk = (u) => yE + (hs - Math.abs(u)) * tan;
    const colStep = o.step ?? 0.65, n = Math.max(2, Math.round((t1 - t0) / colStep));
    const prof = [ // [u, v offset from deck or absolute, colour]
      [-(hs + 0.03), yE - 0.26, C.snowIce], [-(hs + 0.2), yE + 0.02, C.snowUnder], [-(hs + 0.12), yE + 0.27, mix(C.snowUnder, C.snowTop, 0.6)],
      [-hs * 0.55, dk(hs * 0.55) + 0.26, C.snowTop], [0, dk(0) + 0.38, C.snowTop],
      [hs * 0.55, dk(hs * 0.55) + 0.26, C.snowTop], [hs + 0.12, yE + 0.27, mix(C.snowUnder, C.snowTop, 0.6)], [hs + 0.2, yE + 0.02, C.snowUnder], [hs + 0.03, yE - 0.26, C.snowIce],
    ];
    const along = axis === "x" ? [1, 0, 0] : [0, 0, 1];
    const rings = [];
    for (let i = 0; i <= n; i++) {
      const edge = i === 0 || i === n, t = t0 + ((t1 - t0) * i) / n + (edge ? (i === 0 ? 0.1 : -0.1) : (rng() - 0.5) * 0.12);
      const lump = 0.05 * Math.sin(i * 1.7 + cu) + (rng() - 0.5) * 0.06, shrink = edge ? 0.93 : 1;
      rings.push(prof.map(([u, v, c], k) => {
        const drip = k === 0 || k === 8 ? (rng() < 0.45 ? -0.14 * rng() : 0.03) : 0;
        const vv = (k >= 2 && k <= 6 ? v + lump : v) + drip + (edge && k > 1 && k < 7 ? -0.05 : 0);
        return { p: P(t, u * shrink + (rng() - 0.5) * 0.04, vv, cu), c: jc(c, 0.02) };
      }));
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
      const A = rings[i][k], B = rings[i + 1][k], A2 = rings[i][k + 1], B2 = rings[i + 1][k + 1];
      const d = [prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1]], nu = -d[1], nv = d[0];
      const hint = axis === "x" ? [0, nv, nu] : [nu, nv, 0];
      tri(snow, A.p, B.p, B2.p, [A.c, B.c, B2.c], hint);
      tri(snow, A.p, B2.p, A2.p, [A.c, B2.c, A2.c], hint);
    }
    const innerV = [yE - 0.02, yE - 0.02, yE + 0.0, dk(hs * 0.55), dk(0), dk(hs * 0.55), yE + 0.0, yE - 0.02, yE - 0.02];
    for (const [i, sg] of [[0, -1], [n, 1]]) { // end caps: only the slab's thickness (a band down to the deck), so the gable boards stay visible
      const hint = along.map((q) => q * sg), inn = rings[i].map((q, k) => [q.p[0], innerV[k], q.p[2]]);
      for (let k = 0; k < 8; k++) {
        const A = rings[i][k], B = rings[i][k + 1];
        tri(snow, A.p, B.p, inn[k + 1], [A.c, B.c, C.snowUnder], hint); tri(snow, A.p, inn[k + 1], inn[k], [A.c, C.snowUnder, C.snowUnder], hint);
      }
    }
    // icicles: small, few, along the eave lines
    if (o.icicles) {
      const cnt = Math.max(2, Math.round((t1 - t0) / o.icicles));
      for (const sg of [-1, 1]) for (let i = 0; i < cnt; i++) {
        if (rng() < 0.25) continue;
        const t = t0 + ((i + 0.5) / cnt) * (t1 - t0) + (rng() - 0.5) * 0.3, len = 0.22 + 0.22 * rng();
        icicle(P(t, sg * (hs + 0.05), yE - 0.15, cu), len);
      }
    }
  }
  function icicle(p, len) {
    const r = 0.06, ring = [0, 1, 2].map((k) => [p[0] + r * Math.cos((k * 120 + 30) * D2R), p[1], p[2] + r * Math.sin((k * 120 + 30) * D2R)]), tip = [p[0], p[1] - len, p[2]];
    for (let k = 0; k < 3; k++) tri(snow, ring[k], ring[(k + 1) % 3], tip, [C.snowUnder, C.snowUnder, C.snowIce], sub(avg([ring[k], ring[(k + 1) % 3]]), p), true);
  }
  // A small gable-roofed dormer: front wall at z = zf facing dir (+1 / -1), x centred on cx, depth `dep` into the roof.
  function dormer(cx, zf, dir, w, y0, y1, yr, dep, opts2 = {}) {
    const hw = w / 2, S = (x, y, s) => [x, y, zf - dir * s];
    const hint = [0, 0, dir];
    const wc = opts2.wall ?? C.woodB;
    // front wall (box front + sides) and gable triangle
    quad(opaque, S(cx - hw, y0, 0), S(cx + hw, y0, 0), S(cx + hw, y1, 0), S(cx - hw, y1, 0), jc(wc, 0.04), hint);
    tri(opaque, S(cx - hw, y1, 0), S(cx + hw, y1, 0), S(cx, yr, 0), jc(wc, 0.04), hint);
    for (const sg of [-1, 1]) quad(opaque, S(cx + sg * hw, y0, 0), S(cx + sg * hw, y0, dep), S(cx + sg * hw, y1, dep), S(cx + sg * hw, y1, 0), jc(C.woodA, 0.04), [sg, 0, 0]);
    win({ P: (a, y, o) => S(a, y, -o), n: hint }, cx, y0 + (y1 - y0) * 0.2, w * 0.45, (y1 - y0) * 0.6, false);
    for (const sg of [-1, 1]) { // roof slopes (dark deck) and a thick snow slab above
      const e = hw + 0.12;
      quad(opaque, S(cx + sg * e, y1 - 0.02, -0.12), S(cx + sg * e, y1 - 0.02, dep), S(cx, yr + 0.02, dep), S(cx, yr + 0.02, -0.12), jc(C.deck, 0.04), [sg * 0.8, 1, 0]);
      const th = 0.16;
      quad(snow, S(cx + sg * (e + 0.1), y1 - 0.04, -0.2), S(cx + sg * (e + 0.1), y1 - 0.04, dep), S(cx, yr + th, dep), S(cx, yr + th, -0.2), mix(C.snowTop, C.snowUnder, 0.25), [sg * 0.8, 1, 0]);
      quad(snow, S(cx + sg * (e + 0.1), y1 - 0.04, -0.2), S(cx + sg * (e + 0.1), y1 - 0.2, -0.2), S(cx, yr + th - 0.12, -0.2), S(cx, yr + th, -0.2), C.snowUnder, hint);
    }
  }
  function chimney(cx, cz, y0, y1) {
    const h = 0.38;
    for (const [sx0, sz0, sx1, sz1, nrm] of [[cx - h, cz + h, cx + h, cz + h, [0, 1]], [cx - h, cz - h, cx + h, cz - h, [0, -1]], [cx + h, cz - h, cx + h, cz + h, [1, 0]], [cx - h, cz - h, cx - h, cz + h, [-1, 0]]]) {
      const hgt = y1 - y0, rows = 4;
      for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
        const ta = c === 0 ? 0 : (r % 2 ? 0.4 : 0.55), tb = c === 0 ? (r % 2 ? 0.4 : 0.55) : 1, col = jc(mix(C.stoneLo, C.stoneHi, rng()), 0.05);
        const A = [sx0 + (sx1 - sx0) * ta, sz0 + (sz1 - sz0) * ta], B = [sx0 + (sx1 - sx0) * tb, sz0 + (sz1 - sz0) * tb];
        quad(opaque, [A[0], y0 + (hgt * r) / rows, A[1]], [B[0], y0 + (hgt * r) / rows, B[1]], [B[0], y0 + (hgt * (r + 1)) / rows, B[1]], [A[0], y0 + (hgt * (r + 1)) / rows, A[1]], col, [nrm[0], 0, nrm[1]]);
      }
    }
    box(opaque, cx - 0.5, cx + 0.5, y1, y1 + 0.14, cz - 0.5, cz + 0.5, C.cap, [0, 1, 2, 4, 5], 0.03); // crown
    box(snow, cx - 0.46, cx + 0.46, y1 + 0.14, y1 + 0.3, cz - 0.46, cz + 0.46, C.snowTop, [0, 1, 3, 4, 5], 0.02); // snow on the crown
  }

  // ======================== build ========================
  // -- foundation (stone ring) and the flagstone floor seen from below --
  const FM = 0.16;
  stoneBox(-HW - FM, HW + FM, -MD - FM, MD + FM, 0, FOUNDATION_H);
  stoneBox(WING.x0 - FM, WING.x1 + FM, WING.z0 - FM, -MD + 0.1, 0, FOUNDATION_H, "brl");
  stoneBox(TOWER.x0 - FM, TOWER.x1 + FM, TOWER.z0, TOWER.z1 + FM, 0, FOUNDATION_H, "frl");
  { // bottom view: a stone ring (0.5 m thick) following the plan outline, and flagstones with dark mortar inside, all facing down
    const outline = [[-HW, -MD], [WING.x0, -MD], [WING.x0, WING.z0], [WING.x1, WING.z0], [WING.x1, -MD], [HW, -MD], [HW, MD], [TOWER.x1, MD], [TOWER.x1, TOWER.z1], [TOWER.x0, TOWER.z1], [TOWER.x0, MD], [-HW, MD]];
    const T = 0.5;
    const area2 = outline.reduce((q, p0, i) => { const p1 = outline[(i + 1) % outline.length]; return q + p0[0] * p1[1] - p1[0] * p0[1]; }, 0), side = area2 > 0 ? 1 : -1;
    outline.forEach((p0, i) => {
      const p1 = outline[(i + 1) % outline.length], dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      const nx = -uz * side, nz = ux * side; // inward normal (left of the travel direction for a counter-clockwise outline)
      const y = 0.01 + 0.002 * i, e = 0;
      const A = [p0[0] - ux * e - nx * FM, y, p0[1] - uz * e - nz * FM], B = [p1[0] + ux * e - nx * FM, y, p1[1] + uz * e - nz * FM];
      const A2 = [A[0] + nx * (T + FM), y, A[2] + nz * (T + FM)], B2 = [B[0] + nx * (T + FM), y, B[2] + nz * (T + FM)];
      const n = Math.max(1, Math.round(l / 1.2));
      for (let k = 0; k < n; k++) { // blocks along the ring
        const t0 = k / n, t1 = (k + 1) / n, m = (a, b, t) => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
        const g0 = 0.04 / (n * l / n), lerp = (P, Q, t) => m(P, Q, t); // mortar gap round each block
        const a0 = lerp(A, B, t0 + g0), a1 = lerp(A, B, t1 - g0), b0 = lerp(A2, B2, t0 + g0), b1 = lerp(A2, B2, t1 - g0), sh = (q) => [q[0] - nx * 0.04, q[1], q[2] - nz * 0.04];
        quad(opaque, m(A, B, t0), m(A, B, t1), m(A2, B2, t1), m(A2, B2, t0), C.mortar, [0, -1, 0], true);
        quad(opaque, sh(a0).map((v, i) => (i === 1 ? y - 0.003 : v + (i === 0 ? nx : nz) * 0.08)), a1.map((v, i) => (i === 1 ? y - 0.003 : v + (i === 0 ? nx : nz) * 0.08)), b1.map((v, i) => (i === 1 ? y - 0.003 : v - (i === 0 ? nx : nz) * 0.04)), b0.map((v, i) => (i === 1 ? y - 0.003 : v - (i === 0 ? nx : nz) * 0.04)), jc(mix(C.stoneHi, C.stoneTop, rng()), 0.05), [0, -1, 0], true);
      }
    });
    for (const [x0, x1, z0, z1] of [[-HW, HW, -MD, MD], [WING.x0, WING.x1, WING.z0, -MD], [TOWER.x0, TOWER.x1, TOWER.z0, TOWER.z1]]) {
      quad(opaque, [x0, 0.05, z0], [x1, 0.05, z0], [x1, 0.05, z1], [x0, 0.05, z1], C.mortar, [0, -1, 0], true);
      const nx = Math.max(1, Math.round((x1 - x0) / 1.6)), nz = Math.max(1, Math.round((z1 - z0) / 1.6));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const xa = x0 + ((x1 - x0) * i) / nx, xb = x0 + ((x1 - x0) * (i + 1)) / nx, za = z0 + ((z1 - z0) * k) / nz, zb = z0 + ((z1 - z0) * (k + 1)) / nz, j = () => (rng() - 0.5) * 0.25;
        quad(opaque, [xa + 0.07 + j(), 0.03, za + 0.07 + j()], [xb - 0.07 + j(), 0.03, za + 0.07 + j()], [xb - 0.07 + j(), 0.03, zb - 0.07 + j()], [xa + 0.07 + j(), 0.03, zb - 0.07 + j()], jc(mix(C.stoneLo, C.stoneHi, rng()), 0.06), [0, -1, 0], true);
      }
    }
  }
  for (const z of [-1.5, 1.5]) box(opaque, -HW, HW, 0.02, 0.1, z - 0.1, z + 0.1, C.trim, [3, 2], 0.03); // floor beams (bottom view)
  box(opaque, -0.1, 0.1, 0.02, 0.1, -MD, MD, C.trim, [2, 3], 0.03);

  // -- timber walls --
  timberWall(-HW, HW, -MD, MD, FOUNDATION_H, YW, 2.2);
  timberWall(WING.x0, WING.x1, WING.z0, -MD, FOUNDATION_H, YW, 2.2, "brl");
  timberWall(TOWER.x0, TOWER.x1, TOWER.z0, TOWER.z1, FOUNDATION_H, TOWER.body, 4.3);
  // cornice at the top of the tower body, belt course under the clock window
  box(opaque, TOWER.x0 - 0.15, TOWER.x1 + 0.15, TOWER.body, TOWER.body + 0.2, TOWER.z0 - 0.15, TOWER.z1 + 0.15, C.trim, ALL, 0.03);

  // -- main roof (ridge along x), gable ends, wing roof (ridge along z, same height), snow --
  deckRoof("x", -HW - 0.4, HW + 0.4, 0, MD + OH, YE, TAN, MD);
  gableEnd(frame("r", HW), 0, MD, YW, RIDGE - 0.1, true);
  gableEnd(frame("l", -HW), 0, MD, YW, RIDGE - 0.1, true);
  const wcx = (WING.x0 + WING.x1) / 2, whs = (WING.x1 - WING.x0) / 2 + OH;
  const wtan = (RIDGE - YE) / whs;
  deckRoof("z", WING.z0 - 0.4, -0.2, wcx, whs, YE, wtan, whs - OH);
  gableEnd(frame("b", WING.z0), wcx, whs - OH, YW, RIDGE - 0.1, true);
  snowRoof("x", -HW - 0.45, HW + 0.45, 0, MD + OH, YE, TAN, { icicles: 1.3 });
  snowRoof("z", WING.z0 - 0.45, -0.1, wcx, whs, YE, wtan, { icicles: 1.6, step: 0.6 });

  // -- windows (ground floor, symmetric-ish) --
  const WY = 1.2, WH = 1.4;
  for (const a of [4.2, -1.9, -3.7]) win(frame("f", MD), a, WY, 0.95, WH);
  for (const a of [-4.6, -2.6]) win(frame("b", -MD), a, WY, 0.95, WH);
  for (const a of [0.4, 3.2]) win(frame("b", WING.z0), a, WY, 0.95, WH);
  win(frame("l", WING.x0), -4.0, WY, 0.95, WH);
  win(frame("r", WING.x1), -4.0, WY, 0.95, WH);
  win(frame("r", HW), 0, WY, 0.95, WH);
  win(frame("l", -HW), 0, WY, 0.95, WH);
  dormer(-3.4, -MD - 0.2, -1, 1.5, 4.05, 5.05, 5.8, 1.9);

  // -- chimneys: one on the front slope at the +x end, one on the back slope at the -x end --
  chimney(4.2, 1.1, YE + (MD + OH - 1.1) * TAN - 0.4, RIDGE + 1.1);
  chimney(-4.4, -1.3, YE + (MD + OH - 1.3) * TAN - 0.4, RIDGE + 0.9);

  // -- clock tower: belfry, bell, spire --
  const { cx, cz } = TOWER;
  box(opaque, cx - 1.0, cx + 1.0, TOWER.body + 0.2, TOWER.body + 0.3, cz - 1.0, cz + 1.0, C.trim2, [3], 0.03); // belfry floor (top)
  const belfryY0 = TOWER.body + 0.2, belfryY1 = TOWER.belfry;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(opaque, cx + sx * 0.9 - 0.12, cx + sx * 0.9 + 0.12, belfryY0, belfryY1, cz + sz * 0.9 - 0.12, cz + sz * 0.9 + 0.12, C.woodA, ALL, 0.04);
  // low balustrade (two rails per side), arch-topped openings on all four sides (spandrels above the springing line), top frame, bell beam
  for (const sg of [-1, 1]) {
    for (const yy of [belfryY0 + 0.12, belfryY0 + 0.66]) {
      box(opaque, cx - 0.9, cx + 0.9, yy, yy + 0.09, cz + sg * 0.9 - 0.05, cz + sg * 0.9 + 0.05, C.trim2, [2, 3, 4, 5], 0.03);
      box(opaque, cx + sg * 0.9 - 0.05, cx + sg * 0.9 + 0.05, yy, yy + 0.09, cz - 0.9, cz + 0.9, C.trim2, [0, 1, 2, 3], 0.03);
    }
  }
  const aY = 8.0, aTop = belfryY1 - 0.18, ra = 0.78, rb = aTop - aY;
  for (const [face, pos, mid] of [["f", cz + 0.9, cx], ["b", cz - 0.9, cx], ["r", cx + 0.9, cz], ["l", cx - 0.9, cz]]) {
    const F = frame(face, pos);
    for (const sg of [-1, 1]) {
      const pts = [0, 30, 60, 90].map((q) => [mid + sg * ra * Math.cos(q * D2R), aY + rb * Math.sin(q * D2R)]);
      for (let k = 0; k < 3; k++) tri(opaque, F.P(mid + sg * ra, aTop, 0.1), F.P(pts[k][0], pts[k][1], 0.1), F.P(pts[k + 1][0], pts[k + 1][1], 0.1), C.frameD, F.n);
    }
    for (let k = 0; k < 3; k++) { // arch band
      const e0 = [30 * k, 30 * (k + 1)].map((q) => [mid - ra * Math.cos(q * D2R), aY + rb * Math.sin(q * D2R)]), e1 = [30 * k, 30 * (k + 1)].map((q) => [mid + ra * Math.cos(q * D2R), aY + rb * Math.sin(q * D2R)]);
      stripF(opaque, F, e0[0], e0[1], 0.05, 0.12, C.trim); stripF(opaque, F, e1[0], e1[1], 0.05, 0.12, C.trim);
    }
  }
  box(opaque, cx - 1.0, cx + 1.0, belfryY1 - 0.18, belfryY1, cz - 1.0, cz + 1.0, C.trim, ALL, 0.03); // top frame
  box(opaque, cx - 0.97, cx + 0.97, belfryY1 - 0.32, belfryY1 - 0.22, cz - 0.05, cz + 0.05, C.trim, [2, 3, 0, 1], 0.03); // bell beam along x
  { // the bell: 8-sided bronze cone hanging from the beam
    const n = 8, by0 = 7.74, by1 = 8.12, r0 = 0.4, r1 = 0.2;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2, col = jc(C.bronze, 0.05);
      const p = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      quad(opaque, p(a0, r0, by0), p(a1, r0, by0), p(a1, r1, by1), p(a0, r1, by1), col, [Math.cos(am), 0.3, Math.sin(am)]);
      tri(opaque, [cx, by1 + 0.02, cz], p(a0, r1, by1), p(a1, r1, by1), col, [0, 1, 0]);
    }
    box(opaque, cx - 0.06, cx + 0.06, by1, by1 + 0.1, cz - 0.06, cz + 0.06, C.trim, [0, 1, 4, 5], 0.03);
  }
  // spire: wooden pyramid with a front gablet, thick faceted snow
  const sb = TOWER.spireBase, tip = TOWER.tip, hb = 1.7;
  box(opaque, cx - 1.3, cx + 1.3, belfryY1, sb, cz - 1.3, cz + 1.3, C.trim, [0, 1, 2, 4, 5], 0.03); // spire sill / eave
  for (let k = 0; k < 4; k++) {
    const a = k * 90 * D2R, b = (k + 1) * 90 * D2R, q = (ang) => [cx + Math.round(Math.sin(ang)) * hb, sb, cz + Math.round(Math.cos(ang)) * hb];
    const A = q(a), B = q(b), mid = [(A[0] + B[0]) / 2 - cx, 0.6, (A[2] + B[2]) / 2 - cz];
    tri(opaque, A, B, [cx, tip, cz], jc(C.deck, 0.05), mid);
  }
  { // snow cap (3 rings x 8 points: even k = the pyramid's face middles, odd k = its corners)
    const R = [], rows = [[8.72, 1.8, 0.12, C.snowIce], [8.98, 1.64, 0.1, C.snowUnder], [10.5, 0.98, 0.12, C.snowTop]];
    for (const [y, half, j, col] of rows) {
      const pts = [];
      for (let k = 0; k < 8; k++) {
        const a = k * 45 * D2R, face = k % 2 === 0, r = half, jt = 1 + (rng() - 0.5) * j;
        const px = face ? Math.sin(a) * r : Math.sign(Math.sin(a)) * half * 1.0, pz = face ? Math.cos(a) * r : Math.sign(Math.cos(a)) * half * 1.0;
        pts.push({ p: [cx + px * jt, y + (rng() - 0.5) * j * 0.6, cz + pz * jt], c: jc(col, 0.02) });
      }
      R.push(pts);
    }
    const apex = [cx, tip + 0.14, cz];
    for (let r = 0; r < R.length - 1; r++) for (let k = 0; k < 8; k++) {
      const A = R[r][k], B = R[r][(k + 1) % 8], A2 = R[r + 1][k], B2 = R[r + 1][(k + 1) % 8];
      const mid = avg([A.p, B.p]); const hint = [mid[0] - cx, 0.5, mid[2] - cz];
      tri(snow, A.p, B.p, B2.p, [A.c, B.c, B2.c], hint); tri(snow, A.p, B2.p, A2.p, [A.c, B2.c, A2.c], hint);
    }
    const top = R[R.length - 1];
    for (let k = 0; k < 8; k++) { const A = top[k], B = top[(k + 1) % 8]; tri(snow, A.p, B.p, apex, [A.c, B.c, C.snowTop], [(A.p[0] + B.p[0]) / 2 - cx, 0.6, (A.p[2] + B.p[2]) / 2 - cz]); }
  }
  dormer(cx, TOWER.cz + 1.6, 1, 0.8, 9.1, 9.85, 10.4, 0.6, { wall: C.woodA });

  // -- front: tower face (door, window, clock), entry porch, 3-step stair, veranda --
  const TF = frame("f", TOWER.z1);
  { // double doors
    const dx = cx, dw = 0.55, y0 = FOUNDATION_H, y1 = FOUNDATION_H + 2.0;
    boxF(opaque, TF, dx - dw - 0.16, dx + dw + 0.16, y0, y1 + 0.18, 0, 0.07, C.trim, FRONT_SIDES, 0.03);
    for (const sg of [-1, 1]) {
      const a0 = sg < 0 ? dx - dw : dx + 0.02, a1 = sg < 0 ? dx - 0.02 : dx + dw;
      quad(opaque, TF.P(a0, y0, 0.08), TF.P(a1, y0, 0.08), TF.P(a1, y1, 0.08), TF.P(a0, y1, 0.08), jc(C.door, 0.05), TF.n);
      boxF(opaque, TF, (a0 + a1) / 2 - 0.2, (a0 + a1) / 2 + 0.2, y0 + 0.2, y1 - 0.25, 0.08, 0.1, C.doorDark, [5], 0.04);
      boxF(opaque, TF, sg < 0 ? dx - 0.12 : dx + 0.06, sg < 0 ? dx - 0.06 : dx + 0.12, 1.1, 1.3, 0.08, 0.12, C.dark, [5], 0.02);
    }
  }
  win(TF, cx, 4.4, 0.6, 0.6, false); // small shuttered window under the clock
  { // clock: dark rim, cream dial, hands
    const ccx = cx, ccy = 6.0, n = 16;
    for (const [r, z, col, raw] of [[0.86, 0.045, C.trim, false], [0.72, 0.07, C.cream, true]]) {
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
        tri(opaque, TF.P(ccx, ccy, z), TF.P(ccx + Math.cos(a0) * r, ccy + Math.sin(a0) * r, z), TF.P(ccx + Math.cos(a1) * r, ccy + Math.sin(a1) * r, z), col, TF.n, raw);
      }
    }
    stripF(opaque, TF, [ccx, ccy], [ccx - 0.1, ccy + 0.55], 0.035, 0.085, C.dark, true); // minute hand
    stripF(opaque, TF, [ccx, ccy], [ccx + 0.36, ccy + 0.12], 0.045, 0.09, C.dark, true); // hour hand
    for (const k of [0, 3, 6, 9]) { const a = (k / 12) * Math.PI * 2; stripF(opaque, TF, [ccx + Math.sin(a) * 0.54, ccy + Math.cos(a) * 0.54], [ccx + Math.sin(a) * 0.66, ccy + Math.cos(a) * 0.66], 0.035, 0.08, C.dark, true); }
  }
  { // porch: stone floor and two steps, timber posts, gabled snow roof
    stoneBox(PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, 0, 3 * STEP_RISE, "frl", false);
    quad(opaque, [PORCH.x0, 3 * STEP_RISE, PORCH.z0], [PORCH.x0, 3 * STEP_RISE, PORCH.z1], [PORCH.x1, 3 * STEP_RISE, PORCH.z1], [PORCH.x1, 3 * STEP_RISE, PORCH.z0], jc(C.plank, 0.05), [0, 1, 0]);
    stoneBox(PORCH.x0, PORCH.x1, PORCH.z1, PORCH.z1 + 0.35, 0, 2 * STEP_RISE, "frl");
    stoneBox(PORCH.x0, PORCH.x1, PORCH.z1 + 0.35, PORCH.z1 + 0.7, 0, STEP_RISE, "frl");
    const pz = 5.55, pe = 2.9;
    for (const x of [PORCH.x0 + 0.1, PORCH.x1 - 0.1]) box(opaque, x - 0.1, x + 0.1, 2 * STEP_RISE, pe, pz - 0.1, pz + 0.1, C.woodA, ALL, 0.04);
    box(opaque, PORCH.x0, PORCH.x1, pe - 0.18, pe, pz - 0.1, pz + 0.1, C.trim, [2, 3, 4, 5, 0, 1], 0.03);
    const phs = 1.35, ptan = 0.7, pcx = cx;
    deckRoof("z", TOWER.z1, 5.95, pcx, phs, pe, ptan, 1.1);
    gableEnd(frame("f", 5.62), pcx, 1.1, pe, pe + 1.1 * ptan + 0.18, false);
    snowRoof("z", TOWER.z1 + 0.05, 6.0, pcx, phs, pe, ptan, { icicles: 0.9, step: 0.5 });
  }
  { // veranda: low deck, balustrade along the front and the end, two benches
    const y1 = FOUNDATION_H;
    box(opaque, VER.x0, VER.x1, 0, y1, VER.z0, VER.z1, C.plank, [1, 5, 4, 3, 0], 0.05);
    for (let i = 0; i < 5; i++) { const x = VER.x0 + ((VER.x1 - VER.x0) * (i + 0.5)) / 5; quad(opaque, [x - 0.5, y1 + 0.005, VER.z0], [x - 0.5, y1 + 0.005, VER.z1], [x + 0.5, y1 + 0.005, VER.z1], [x + 0.5, y1 + 0.005, VER.z0], jc(C.plank, 0.07), [0, 1, 0]); }
    const rail = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.9)), ex = (x1 - x0) / L, ez = (z1 - z0) / L;
      for (let i = 0; i <= n; i++) { const t = (L * i) / n, x = x0 + ex * t, z = z0 + ez * t; box(opaque, x - 0.07, x + 0.07, y1, y1 + 0.95, z - 0.07, z + 0.07, C.woodA, ALL, 0.04); }
      for (const yy of [y1 + 0.88, y1 + 0.35]) box(opaque, Math.min(x0, x1) - (ez ? 0.05 : 0), Math.max(x0, x1) + (ez ? 0.05 : 0), yy, yy + 0.08, Math.min(z0, z1) - (ex ? 0.04 : 0), Math.max(z0, z1) + (ex ? 0.04 : 0), C.trim2, ALL, 0.03);
      const nb = Math.round(L / 0.3);
      for (let i = 1; i < nb; i++) { const t = (L * i) / nb, x = x0 + ex * t, z = z0 + ez * t; if (Math.abs(((t / L) * n) % 1) < 0.12 || Math.abs(((t / L) * n) % 1) > 0.88) continue; box(opaque, x - 0.025, x + 0.025, y1 + 0.43, y1 + 0.88, z - 0.025, z + 0.025, C.trim2, [0, 1, 4, 5], 0.02); }
    };
    rail(VER.x0, VER.z1, VER.x1, VER.z1);
    rail(VER.x0, VER.z0 + 0.1, VER.x0, VER.z1);
  }
  for (const bx of [6.55, -6.55]) { // the two wooden benches in front of the hall corners, seats facing away from the wall (sheet front view)
    const z0 = 1.9, z1 = 3.1, dir = bx > 0 ? 1 : -1, xa = bx - 0.2, xb = bx + 0.2;
    box(opaque, xa, xb, 0.42, 0.5, z0, z1, C.woodB, [3, 5, 4, 0, 1], 0.04);
    box(opaque, dir > 0 ? xa - 0.06 : xb + 0.02, dir > 0 ? xa - 0.02 : xb + 0.06, 0.62, 1.0, z0, z1, C.woodA, [0, 1, 3], 0.04);
    for (const z of [z0 + 0.1, z1 - 0.1]) box(opaque, xa + 0.04, xb - 0.04, 0, 0.42, z - 0.04, z + 0.04, C.post, [0, 1, 4, 5], 0.03);
  }

  // ---- result ----
  const parts = { opaque, snow, emissive: glow };
  const tris = opaque.indices.length / 3 + snow.indices.length / 3 + glow.indices.length / 3;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of [opaque, snow, glow]) for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], m.positions[i + k]); max[k] = Math.max(max[k], m.positions[i + k]); }
  return {
    ...parts, tris, bounds: { min, max },
    obox: hallColliders(), steps: [STEP_RISE, STEP_RISE, STEP_RISE],
    towerTop: TOWER.belfry, spireTip: TOWER.tip, ridge: RIDGE,
    door: { x: TOWER.cx, z: PORCH.z1 - 0.3 }, // the spot on the porch in front of the doors
  };
}

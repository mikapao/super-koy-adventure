// T83: the alpine log cabin of the snow village, as pure geometry (no Babylon, no DOM: testable in Node).
// houseGeometry({ w, d, wallH, roofH, variant, seed }) -> { opaque, snow, emissive, tris, bounds, steps, ... }
// where opaque / snow / emissive are plain arrays { positions, normals, colors, indices } for the three shared village
// materials (houses.js): opaque = logs, stone, chimney, rafters, frames, door; snow = roof snow cap + chimney snow;
// emissive = the glowing window panes.
//
// Model frame: origin at the foundation's floor centre, y = 0 is the bottom of the foundation, the door faces +Z.
// The ridge runs left-right (along x), parallel to the front: the front and back show the roof slope, the gables (vertical
// plank triangles) are on the left (-x) and right (+x) walls. Matches team/art/house-sheet.jpg (Commander notes in T83).
// Flat-shaded and vertex-coloured, composed of boxes, hexagonal log prisms and a jittered snow slab (same method as gateGeometry).

const D2R = Math.PI / 180;
const hexc = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export const FOUNDATION_H = 0.45;
export const STEP_RISE = 0.15; // each stoop step (collision LEDGE is 0.15)

// Per-variant spread (owner: 5.0-6.2 x 4.4-5.4 m, warm cedar / honey pine / weathered oak, chimney left or right, woodpile).
// `chimney` / `windowSide`: +1 = the RIGHT as seen looking at the front (Babylon is left-handed: that is the -x side), -1 = the left
// (+x side). The woodpile stands on the wall without the window.
export const HOUSE_VARIANTS = {
  a: { w: 5.6, d: 4.8, wallH: 2.5, pitch: 40, tint: "cedar", chimney: 1, windowSide: 1, woodpile: false }, // the sheet as drawn
  b: { w: 6.2, d: 5.0, wallH: 2.5, pitch: 38, tint: "honey", chimney: -1, windowSide: -1, woodpile: true },
  c: { w: 5.0, d: 4.4, wallH: 2.5, pitch: 42, tint: "oak", chimney: 1, windowSide: 1, woodpile: false },
  d: { w: 5.8, d: 5.4, wallH: 2.5, pitch: 40, tint: "cedar", chimney: -1, windowSide: 1, woodpile: true },
  e: { w: 5.4, d: 4.6, wallH: 2.5, pitch: 41, tint: "honey", chimney: 1, windowSide: -1, woodpile: false },
};
const TINTS = {
  cedar: [hexc("#9A6431"), hexc("#B27640")],
  honey: [hexc("#C08A45"), hexc("#D19C58")],
  oak: [hexc("#8A7254"), hexc("#9F8463")],
};
const C = {
  stoneLo: hexc("#8c949e"), stoneHi: hexc("#a9b1bb"), mortar: hexc("#4c5259"),
  rafter: hexc("#5C3A1E"), deck: hexc("#6d4524"), barge: hexc("#80542c"), core: hexc("#5a3b22"), frame: hexc("#6a4426"), door: hexc("#7b4f2a"), doorDark: hexc("#5f3c20"),
  handle: hexc("#24190f"), dark: hexc("#17141a"), snowTop: hexc("#F4F9FF"), snowUnder: hexc("#DCE8F5"),
  endGrain: hexc("#B98A5A"), endRim: hexc("#94673F"), snowIce: hexc("#C6DAEE"), sill: hexc("#6a4426"),
  amber: hexc("#FFAE42"), glow: hexc("#FFE0A0"), floor: hexc("#8a5f34"),
};

function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const avg = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
const newMesh = () => ({ positions: [], normals: [], colors: [], indices: [] });
// Flat shading by normal on top of the lights (the look is mostly vertex colour): lit tops, darker undersides.
const tone = (n) => (n[1] >= 0 ? 0.92 + 0.1 * n[1] : 0.92 + 0.25 * n[1]) + 0.05 * n[2] - 0.04 * n[0];
const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]; // corner i = (i&1, i>>1&1, i>>2&1); faces -a, +a, -b, +b, -c, +c
const ALL = [0, 1, 2, 3, 4, 5];

export function houseGeometry(opts = {}) {
  const variant = HOUSE_VARIANTS[opts.variant] ? opts.variant : "a";
  const V = HOUSE_VARIANTS[variant];
  const w = opts.w ?? V.w, d = opts.d ?? V.d, wallH = opts.wallH ?? V.wallH;
  const tanP = opts.roofH != null ? opts.roofH / (d / 2) : Math.tan(V.pitch * D2R);
  const rng = rngOf(((opts.seed ?? 83) * 7919 + variant.charCodeAt(0) * 104729) >>> 0);
  const opaque = newMesh(), snow = newMesh(), glow = newMesh();
  const tint = TINTS[V.tint];

  // ---- primitives ----
  const jc = (c, a = 0.04) => { const k = 1 - a + 2 * a * rng(); return [c[0] * k, c[1] * k, c[2] * k]; };
  // One flat triangle with its own normal; `hint` is the outward direction (winding is flipped to match). col is one colour
  // or three (per vertex); `raw` skips the normal shading.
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
  // A hexahedron from 8 corners (bit order above); only the listed faces; hints from the centroid.
  function solid(m, c, col, faces = ALL, amt = 0.04) {
    const mid = avg(c);
    for (const fi of faces) {
      const q = FACES[fi].map((i) => c[i]);
      quad(m, q[0], q[1], q[2], q[3], jc(col, amt), sub(avg(q), mid));
    }
  }
  const corners = (P, a0, a1, b0, b1, c0, c1) => { const c = []; for (let i = 0; i < 8; i++) c.push(P(i & 1 ? a1 : a0, i & 2 ? b1 : b0, i & 4 ? c1 : c0)); return c; };
  const box = (m, x0, x1, y0, y1, z0, z1, col, faces, amt) => solid(m, corners((x, y, z) => [x, y, z], x0, x1, y0, y1, z0, z1), col, faces, amt);

  // Wall frames: side 0 front (+z), 1 back (-z), 2 right (+x), 3 left (-x). P(t, y, o): t along the wall, o outward from the
  // wall's ridge plane (the outer surface of the log ridge, at +-w/2 or +-d/2).
  const halfOf = (s) => (s < 2 ? d / 2 : w / 2), lenOf = (s) => (s < 2 ? w : d);
  const NORM = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];
  const frames = [0, 1, 2, 3].map((s) => ({
    n: NORM[s],
    P: (t, y, o) => [[t, y, halfOf(0) + o], [-t, y, -(halfOf(1) + o)], [halfOf(2) + o, y, -t], [-(halfOf(3) + o), y, t]][s],
  }));
  const boxW = (m, s, t0, t1, y0, y1, o0, o1, col, faces, amt) => solid(m, corners(frames[s].P, t0, t1, y0, y1, o0, o1), col, faces, amt);

  // ---- derived sizes ----
  const N = Math.max(5, Math.round(wallH / 0.3125));
  const p = wallH / N; // log pitch
  const r = p / (2 * Math.sin(Math.PI / 3)); // hexagon radius: flats touch the next log
  const Hw = FOUNDATION_H + wallH; // top of the log walls
  const yDeck = (z) => Hw + 0.12 + (d / 2 - Math.abs(z)) * tanP; // top of the dark roof deck
  const oh = 0.5, zEave = d / 2 + oh; // the deck's overhang at the front and back
  const oc = -0.5 * r; // the plane where the V grooves between logs bottom out: door slab, window panes
  const stub = 0.18; // log ends past the corner

  // ---- openings (cut out of the log walls, snapped to tier boundaries) ----
  const tierY = (k) => FOUNDATION_H + k * p;
  const winT0 = 2, winT1 = 5; // windows: tiers 2..4
  const winW = 0.95;
  const doorTiers = Math.min(N - 1, Math.ceil((2.3 - FOUNDATION_H) / p)); // tiers 0..doorTiers-1 are cut at the door
  const doorTop = tierY(doorTiers), doorW = 1.05, doorY0 = 2 * STEP_RISE, doorY1 = 2 * STEP_RISE + 2.0;
  const sd = V.windowSide; // the side wall with the window: +1 right (+x), -1 left
  const winSide = sd > 0 ? 3 : 2; // right as seen from the front = -x
  const openings = [
    { s: 0, t0: -(doorW / 2 + 0.17), t1: doorW / 2 + 0.17, k0: 0, k1: doorTiers },
    { s: 0, t0: -2.35, t1: -2.35 + winW, k0: winT0, k1: winT1 },
    { s: 0, t0: 2.35 - winW, t1: 2.35, k0: winT0, k1: winT1 },
    { s: 1, t0: -winW / 2, t1: winW / 2, k0: winT0, k1: winT1 },
    { s: winSide, t0: -winW / 2, t1: winW / 2, k0: winT0, k1: winT1 },
  ];
  // front windows flank the door: centre them between the door frame and the corner log ends
  const winGap = (w / 2 - 0.4 - (doorW / 2 + 0.17)) / 2;
  const fwx = doorW / 2 + 0.17 + winGap; // centre of the front windows
  openings[1].t0 = -fwx - winW / 2; openings[1].t1 = -fwx + winW / 2;
  openings[2].t0 = fwx - winW / 2; openings[2].t1 = fwx + winW / 2;

  // ---- walls: a dark core, hexagonal logs, corner log ends ----
  box(opaque, -(w / 2 + oc - 0.02), w / 2 + oc - 0.02, FOUNDATION_H, Hw, -(d / 2 + oc - 0.02), d / 2 + oc - 0.02, C.core, [0, 1, 4, 5]); // oc < 0: inside the ridge planes
  // T84: round logs: a 6-sided profile with a flat bulging front (3 visible facets, darker in the grooves between tiers) and muted end-grain caps
  const ANG = [-90, -30, 30, 90, 150, 210].map((q) => q * D2R);
  const hint6 = (s, k) => { const a = (ANG[k] + ANG[(k + 1) % 6]) / 2, n = frames[s].n; return [n[0] * Math.cos(a), Math.sin(a), n[2] * Math.cos(a)]; };
  const SHADE = [0.74, 1.04, 1.04, 0.74, 0.55, 0.55]; // per ring vertex: dark in the groove, bright on the bulge
  function logSeg(s, t0, t1, cy, col, o = {}) {
    const P = frames[s].P;
    const rad = o.rad ?? r, oCen = o.oCen ?? -r, hh = rad * Math.sin(Math.PI / 3), rx = rad / Math.cos(30 * D2R);
    const ring = (t) => ANG.map((q) => P(t, cy + hh * Math.sin(q), oCen + rx * Math.cos(q)));
    const A = ring(t0), B = ring(t1);
    const cl = (k) => col.map((q) => Math.min(1, q * SHADE[k]));
    for (const k of o.top ? [0, 1, 2, 3] : [0, 1, 2]) {
      const k2 = (k + 1) % 6, ck = cl(k), ck2 = cl(k2), h = hint6(s, k);
      tri(opaque, A[k], B[k], B[k2], [ck, ck, ck2], h); tri(opaque, A[k], B[k2], A[k2], [ck, ck2, ck2], h);
    }
    const capAt = (R, t, sg) => {
      const dirv = sub(P(1, 0, 0), P(0, 0, 0)), h = [dirv[0] * sg, 0, dirv[2] * sg], cen = P(t, cy, oCen);
      const k0 = 0.94 + 0.12 * rng(), cc = C.endGrain.map((q) => Math.min(1, q * k0)), rc = C.endRim.map((q) => Math.min(1, q * k0));
      for (let k = 0; k < 6; k++) tri(opaque, cen, R[k], R[(k + 1) % 6], [cc, rc, rc], h);
    };
    if (o.cap) o.cap > 0 ? capAt(B, t1, 1) : capAt(A, t0, -1);
    if (o.capBoth) { capAt(A, t0, -1); capAt(B, t1, 1); }
  }
  const freeRanges = (a, b, cuts) => {
    const out = []; let cur = a;
    for (const [c0, c1] of cuts.slice().sort((x, y) => x[0] - y[0])) { if (c0 > cur) out.push([cur, Math.min(c0, b)]); cur = Math.max(cur, c1); }
    if (cur < b) out.push([cur, b]);
    return out.filter((q) => q[1] - q[0] > 1e-3);
  };
  for (let k = 0; k < N; k++) {
    const cy = tierY(k) + p / 2;
    const base = tint[k % 2];
    for (let s = 0; s < 4; s++) {
      const L = lenOf(s), long = (s < 2) === (k % 2 === 0);
      const cuts = openings.filter((q) => q.s === s && k >= q.k0 && k < q.k1).map((q) => [q.t0, q.t1]);
      const inset = long ? 0 : 1.7 * r;
      for (const [a, b] of freeRanges(-L / 2 + inset, L / 2 - inset, cuts)) {
        // split long free ranges in two so the log tone changes along the wall
        const mid = (b - a) > 2.4 && k % 2 === 0 ? a + (b - a) * (0.4 + 0.2 * rng()) : null;
        const segs = mid === null ? [[a, b]] : [[a, mid], [mid, b]];
        for (const [x0, x1] of segs) logSeg(s, x0, x1, cy, jc(base, 0.09));
      }
      if (long) for (const e of [-1, 1]) logSeg(s, e > 0 ? L / 2 : -(L / 2 + stub), e > 0 ? L / 2 + stub : -L / 2, cy, jc(base, 0.06), { top: true, cap: e });
    }
  }

  // ---- foundation: stone course, stoop, floor ----
  const stoneCol = () => { const k = rng(); return [C.stoneLo[0] + (C.stoneHi[0] - C.stoneLo[0]) * k, C.stoneLo[1] + (C.stoneHi[1] - C.stoneLo[1]) * k, C.stoneLo[2] + (C.stoneHi[2] - C.stoneLo[2]) * k]; };
  const fx = w / 2 + 0.04, fz = d / 2 + 0.04, zDoor = d / 2 + oc;
  const zA = zDoor - 0.05;
  box(opaque, -fx, fx, 0, FOUNDATION_H, -fz, zA, C.mortar, [0, 1, 3, 4]);
  box(opaque, -fx, -0.66, 0, FOUNDATION_H, zA, fz, C.mortar, [0, 1, 3, 5]);
  box(opaque, 0.66, fx, 0, FOUNDATION_H, zA, fz, C.mortar, [0, 1, 3, 5]);
  box(opaque, -0.66, 0.66, 0, 2 * STEP_RISE, zA, fz, C.stoneHi, [3]);
  // floor planks (seen only from below) and a stone border of single stones
  const fy = 0.0, ib = 0.45;
  for (let i = 0; i < 6; i++) {
    const x0 = -(w / 2 - ib) + (i * (w - 2 * ib)) / 6, x1 = -(w / 2 - ib) + ((i + 1) * (w - 2 * ib)) / 6 - 0.02;
    quad(opaque, [x0, fy, -(d / 2 - ib)], [x1, fy, -(d / 2 - ib)], [x1, fy, d / 2 - ib], [x0, fy, d / 2 - ib], jc(C.floor, 0.1), [0, -1, 0], true);
  }
  const stoneQ = (xa, xb, za, zb) => quad(opaque, [xa + 0.012, fy, za + 0.012], [xb - 0.012, fy, za + 0.012], [xb - 0.012, fy, zb - 0.012], [xa + 0.012, fy, zb - 0.012], stoneCol(), [0, -1, 0], true);
  const ringRow = (xa, xb, za, zb, alongX) => {
    const len = alongX ? xb - xa : zb - za, n = Math.max(1, Math.round(len / 0.6));
    for (let i = 0; i < n; i++) { const t0 = (i * len) / n, t1 = ((i + 1) * len) / n; if (alongX) stoneQ(xa + t0, xa + t1, za, zb); else stoneQ(xa, xb, za + t0, za + t1); }
  };
  ringRow(-fx, fx, -fz, -(d / 2 - ib), true); ringRow(-fx, fx, d / 2 - ib, fz, true);
  ringRow(-fx, -(w / 2 - ib), -(d / 2 - ib), d / 2 - ib, false); ringRow(w / 2 - ib, fx, -(d / 2 - ib), d / 2 - ib, false);
  // stones: two rows on each wall, slightly proud (+0.05 m) of the log ridge plane
  function stoneRow(s, t0, t1, y0, y1) {
    const width = t1 - t0, n = Math.max(1, Math.round(width / 0.74));
    const cuts = [0]; let acc = 0;
    const ws = Array.from({ length: n }, () => 0.7 + 0.6 * rng());
    const sum = ws.reduce((a, b) => a + b, 0);
    for (const q of ws) { acc += q / sum; cuts.push(acc); }
    for (let i = 0; i < n; i++) {
      const a = t0 + cuts[i] * width + 0.012, b = t0 + cuts[i + 1] * width - 0.012;
      const bump = 0.05 + 0.025 * rng(), g = 0.012;
      const lo = stoneCol(), P = frames[s].P;
      const inY0 = y0 + g, inY1 = y1 - g;
      quad(opaque, P(a, inY0, bump), P(b, inY0, bump), P(b, inY1, bump), P(a, inY1, bump), lo, frames[s].n);
    }
  }
  const rowMid = FOUNDATION_H / 2;
  for (let s = 0; s < 4; s++) {
    const L = lenOf(s) + (s < 2 ? 0.1 : 0.1);
    stoneRow(s, -L / 2, L / 2, 0, rowMid);
    if (s === 0) { stoneRow(s, -L / 2, -0.66, rowMid, FOUNDATION_H); stoneRow(s, 0.66, L / 2, rowMid, FOUNDATION_H); } else stoneRow(s, -L / 2, L / 2, rowMid, FOUNDATION_H);
  }
  // stoop: two steps of 0.15 m each in front of the door (the second is the door sill at 0.30)
  const zs = d / 2 + 0.04;
  box(opaque, -0.9, 0.9, 0, STEP_RISE * 2, zs, zs + 0.42, C.stoneHi, [0, 1, 3, 5], 0.05);
  box(opaque, -1.05, 1.05, 0, STEP_RISE, zs + 0.42, zs + 0.86, C.stoneLo, [0, 1, 3, 5], 0.05);

  // T84: outer wooden sill beams around the foundation (seen from below), with a cross beam out of the back
  const sb = 0.22, sh = 0.1;
  const SB = [0, 1, 2, 3, 4], SF = [0, 1, 2, 3, 5];
  box(opaque, -fx - sb, fx + sb, 0, sh, -fz - sb, -fz, C.sill, SB, 0.07);
  box(opaque, fx, fx + sb, 0, sh, -fz, fz + sb, C.sill, [1, 2, 3, 5], 0.07);
  box(opaque, -fx - sb, -fx, 0, sh, -fz, fz + sb, C.sill, [0, 2, 3, 5], 0.07);
  box(opaque, -fx, -1.25, 0, sh, fz, fz + sb, C.sill, SF, 0.07);
  box(opaque, 1.25, fx, 0, sh, fz, fz + sb, C.sill, SF, 0.07);
  box(opaque, -0.3, 0.3, 0, sh, -fz - sb - 0.55, -fz - sb, C.sill, SB, 0.07);

  // ---- door (front centre), recessed, 2.0 m tall x 1.05 m wide, frame and a dark handle ----
  const bar = 0.12, fo = 0.07;
  boxW(opaque, 0, -(doorW / 2 + bar), -doorW / 2, doorY0, doorTop, oc - 0.02, fo, C.frame, [0, 1, 5]);
  boxW(opaque, 0, doorW / 2, doorW / 2 + bar, doorY0, doorTop, oc - 0.02, fo, C.frame, [0, 1, 5]);
  boxW(opaque, 0, -(doorW / 2 + bar), doorW / 2 + bar, doorY1, doorTop, oc - 0.02, fo + 0.02, C.frame, [0, 1, 2, 5]);
  const planks = 3, pw = doorW / planks;
  for (let i = 0; i < planks; i++) {
    const a = -doorW / 2 + i * pw, b = a + pw;
    const P = frames[0].P, oo = oc + 0.015 * (i % 2);
    quad(opaque, P(a, doorY0, oo), P(b, doorY0, oo), P(b, doorY1, oo), P(a, doorY1, oo), i % 2 ? C.doorDark : C.door, frames[0].n);
  }
  for (const by of [doorY0 + 0.4, doorY1 - 0.45]) boxW(opaque, 0, -doorW / 2, doorW / 2, by, by + 0.14, oc + 0.015, oc + 0.055, C.doorDark, [3, 5, 0, 1]);
  boxW(opaque, 0, 0.27, 0.35, 1.15, 1.35, oc + 0.015, oc + 0.1, C.handle, [3, 5, 0, 1]);

  // ---- windows: wooden frame with cross mullions, 4 glowing amber panes (emissive material) ----
  function windowAt(s, tc) {
    const y0 = tierY(winT0), y1 = tierY(winT1), h = winW / 2;
    boxW(opaque, s, tc - h - 0.02, tc - h + bar, y0, y1, oc - 0.02, fo, C.frame, [0, 1, 5]);
    boxW(opaque, s, tc + h - bar, tc + h + 0.02, y0, y1, oc - 0.02, fo, C.frame, [0, 1, 5]);
    boxW(opaque, s, tc - h - 0.03, tc + h + 0.03, y0, y0 + 0.14, oc - 0.02, fo + 0.04, C.frame, [0, 1, 3, 5]); // sill, a little proud
    boxW(opaque, s, tc - h - 0.02, tc + h + 0.02, y1 - 0.12, y1, oc - 0.02, fo, C.frame, [2, 5, 0, 1]);
    const iy0 = y0 + 0.14, iy1 = y1 - 0.12, it0 = tc - h + bar, it1 = tc + h - bar, tm = tc, ym = (iy0 + iy1) / 2, mu = 0.025;
    boxW(opaque, s, tm - mu, tm + mu, iy0, iy1, oc, oc + 0.04, C.frame, [0, 1, 5]);
    boxW(opaque, s, it0, it1, ym - mu, ym + mu, oc, oc + 0.04, C.frame, [2, 3, 5]);
    const P = frames[s].P, op = oc + 0.012, n = frames[s].n;
    // panes: bright at the middle of the window, amber toward the frame (a soft glow)
    const bright = jc(C.glow, 0.03);
    for (const [a, b, ya, yb] of [[it0, tm - mu, iy0, ym - mu], [tm + mu, it1, iy0, ym - mu], [it0, tm - mu, ym + mu, iy1], [tm + mu, it1, ym + mu, iy1]]) {
      const cs = (pt, py) => (Math.abs(pt - tm) < 0.05 + mu && Math.abs(py - ym) < 0.05 + mu ? bright : C.amber);
      const v = [[a, ya], [b, ya], [b, yb], [a, yb]].map(([pt, py]) => cs(pt, py));
      quad(glow, P(a, ya, op), P(b, ya, op), P(b, yb, op), P(a, yb, op), v, n, true);
    }
  }
  windowAt(0, -fwx); windowAt(0, fwx); windowAt(1, 0); windowAt(winSide, 0);

  // ---- roof: dark deck, rafter tails, bargeboards, gable planks ----
  const xh = w / 2 + 0.28; // deck half length
  for (const zsgn of [1, -1]) {
    const c = [];
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? xh : -xh, z = i & 4 ? zsgn * zEave : 0;
      c.push([x, yDeck(z) - (i & 2 ? 0 : 0.12), z]);
    }
    solid(opaque, c, C.deck, [0, 1, 2, 5], 0.05);
  }
  // rafter tails under the eaves
  const nT = Math.max(5, Math.floor((w - 0.1) / 0.72) + 1);
  for (const zsgn of [1, -1]) {
    for (let i = 0; i < nT; i++) {
      const x = -(w / 2 - 0.15) + (i * (w - 0.3)) / (nT - 1), z0 = d / 2 - 0.05, z1 = zEave + 0.04 + 0.03 * rng();
      const c = [];
      for (let q = 0; q < 8; q++) {
        const z = q & 4 ? z1 : z0, top = yDeck(z) - 0.12;
        c.push([x + (q & 1 ? 0.06 : -0.06), q & 2 ? top : top - 0.15, zsgn * z]);
      }
      solid(opaque, c, jc(C.rafter, 0.1), [0, 1, 2, 5]);
    }
  }
  // bargeboards along the gable edges
  for (const xsgn of [1, -1]) for (const zsgn of [1, -1]) {
    const c = [];
    for (let q = 0; q < 8; q++) {
      const x = xsgn * (q & 1 ? w / 2 + 0.31 : w / 2 + 0.12), z = q & 4 ? zsgn * zEave : 0;
      c.push([x, yDeck(z) - (q & 2 ? 0.1 : 0.46), z]);
    }
    solid(opaque, c, jc(C.barge, 0.08), [xsgn > 0 ? 1 : 0, 2, 5]);
  }
  // vertical plank triangles in the gables (left and right walls), on a dark backing so the gaps between planks read as lines
  for (const xsgn of [1, -1]) tri(opaque, [xsgn * (w / 2 - 0.1), Hw, -d / 2], [xsgn * (w / 2 - 0.1), Hw, d / 2], [xsgn * (w / 2 - 0.1), Hw - 0.01 + (d / 2) * tanP, 0], C.core, [xsgn, 0, 0]);
  const nP = Math.max(8, Math.round(d / 0.22 / 2) * 2);
  for (const xsgn of [1, -1]) {
    for (let i = 0; i < nP; i++) {
      const z0 = -d / 2 + (i * d) / nP, z1 = -d / 2 + ((i + 1) * d) / nP;
      const top = (z) => Hw - 0.01 + (d / 2 - Math.abs(z)) * tanP;
      const x = xsgn * (w / 2 - 0.05 + 0.025 * (i % 2)), g = 0.01;
      const col = jc(i % 2 ? [tint[1][0] * 0.85, tint[1][1] * 0.85, tint[1][2] * 0.85] : [tint[0][0] * 1.12, tint[0][1] * 1.12, tint[0][2] * 1.12], 0.06);
      quad(opaque, [x, Hw, z0 + g], [x, Hw, z1 - g], [x, top(z1 - g), z1 - g], [x, top(z0 + g), z0 + g], col, [xsgn, 0, 0]);
    }
  }

  // ---- snow cap: a thick faceted slab over the whole roof, overhanging all four eaves, lumpy edges ----
  const zS = zEave + 0.12, xs = w / 2 + 0.38;
  const prof = (() => { // [z, dy above deck top (negative = below), fraction of jitter]
    // T84: a thick rounded edge: a hanging drip row, an outer bulge, the lip top, then the slope up to a gentle rounded ridge
    const front = [[zS + 0.02, -0.13, 1.4], [zS + 0.07, 0.06, 1.3], [zS - 0.06, 0.28, 1.2], [zS * 0.74, 0.31, 1], [zS * 0.45, 0.35, 1], [zS * 0.2, 0.4, 0.9]];
    const ridge = [[0, 0.43, 0.7]];
    const back = front.slice().reverse().map(([z, dy, j]) => [-z, dy, j]);
    const top = [...front.slice(1), ...ridge, ...back.slice(0, -1)]; // from the front lip top to the back lip top
    // ring: front lip bottom, top points..., back lip bottom, ridge underside
    return [front[0], ...top, back[back.length - 1], [0, -0.01, 0.2]];
  })();
  const NC = Math.max(7, Math.round((2 * xs) / 0.62)), nr = prof.length;
  const grid = [];
  const jx = []; // x jitter per column
  for (let i = 0; i <= NC; i++) jx.push(i === 0 || i === NC ? 0.05 * (rng() - 0.5) : 0.22 * (rng() - 0.5));
  for (let i = 0; i <= NC; i++) {
    const row = [];
    for (let j = 0; j < nr; j++) {
      const [z0, dy, jt] = prof[j];
      const x = -xs + (2 * xs * i) / NC + jx[i];
      let z = z0 + (rng() - 0.5) * 0.09 * jt, y = yDeck(z0) + dy + (rng() - 0.5) * 0.1 * jt;
      const front = j <= 2, back = j >= nr - 4 && j <= nr - 2;
      if (front || back) { // the two edge rows (drip and bulge, lip top) undulate: lumps along the eave, drips hanging below
        const ph = front ? 0 : 2.1;
        y += 0.075 * Math.sin(i * 1.35 + ph) + 0.05 * (rng() - 0.5);
        z += (rng() - 0.5) * 0.1 + (front ? 1 : -1) * 0.05 * Math.sin(i * 1.9 + ph + j);
        if (j === 0 || j === nr - 2) y -= 0.1 * Math.max(0, Math.sin(i * 1.7 + ph + 0.6)) ** 2;
      }
      if (j === nr - 1) y = Math.min(y, yDeck(0) - 0.02); // underside stays tucked in
      row.push([x, y, z]);
    }
    if (i === 0 || i === NC) { // rounded gable edge: the end column is a smaller copy of the profile
      const c = avg(row);
      for (const q of row) { q[1] = c[1] + (q[1] - c[1]) * 0.8; q[2] = c[2] + (q[2] - c[2]) * 0.9; }
    }
    grid.push(row);
  }
  // outward 2D normal of ring edge j -> j+1 in the (z, y) plane
  let area2 = 0;
  for (let j = 0; j < nr; j++) { const a = prof[j], b = prof[(j + 1) % nr]; area2 += a[0] * (b[1] + yDeck(b[0])) - b[0] * (a[1] + yDeck(a[0])); }
  const ccw = area2 > 0;
  const snowCol = (n, f) => {
    // top #F4F9FF, side/edge band #DCE8F5, a little ice-blue on the lower and underside faces
    const t = Math.max(0, Math.min(1, (0.6 - n[1]) / 0.6)), u = Math.max(0, Math.min(1, (-0.1 - n[1]) / 0.6));
    const base = [0, 1, 2].map((q) => (C.snowTop[q] + (C.snowUnder[q] - C.snowTop[q]) * t) + (C.snowIce[q] - C.snowUnder[q]) * u * (t > 0 ? 1 : 0));
    const k = n[1] > 0.55 ? 0.95 + 0.05 * (0.5 + 0.5 * n[2]) + 0.04 * (f - 0.5) : 1 + 0.06 * (f - 0.5);
    return [Math.min(1, base[0] * k), Math.min(1, base[1] * k), Math.min(1, base[2] * k)];
  };
  const stri = (a, b, c, hint) => {
    const u = sub(b, a), v = sub(c, a);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-9) return;
    n = n.map((q) => q / l);
    if (dot(n, hint) < 0) n = n.map((q) => -q);
    tri(snow, a, b, c, snowCol(n, rng()), hint, true);
  };
  for (let i = 0; i < NC; i++) {
    for (let j = 0; j < nr; j++) {
      const j2 = (j + 1) % nr;
      const a = prof[j], b = prof[j2];
      const dz = b[0] - a[0], dy = (b[1] + yDeck(b[0])) - (a[1] + yDeck(a[0]));
      const nz = ccw ? dy : -dy, ny = ccw ? -dz : dz;
      const hh = [0, ny, nz];
      const p00 = grid[i][j], p10 = grid[i + 1][j], p11 = grid[i + 1][j2], p01 = grid[i][j2];
      stri(p00, p10, p11, hh); stri(p00, p11, p01, hh);
    }
  }
  for (const [i, sgn] of [[0, -1], [NC, 1]]) { // end caps
    const row = grid[i], mid = avg(row);
    for (let j = 0; j < nr; j++) stri(mid, row[j], row[(j + 1) % nr], [sgn, 0, 0]);
  }

  // ---- chimney: stacked stone, dark opening, stepped crown with a small snow cap (on the back slope, right or left) ----
  const cx = -V.chimney * 0.27 * w, cz = -0.22 * d, ch = 0.3;
  const yTop = yDeck(0) + 0.8;
  const yBase = yDeck(cz - ch);
  const nCourse = Math.max(4, Math.round((yTop - 0.2 - yBase) / 0.34)), cH = (yTop - 0.2 - yBase) / nCourse;
  for (let i = 0; i < nCourse; i++) {
    const g = 0.012 * (i % 2), y0 = yBase + i * cH, y1 = y0 + cH - 0.012, col = jc(i % 2 ? C.stoneLo : C.stoneHi, 0.07);
    box(opaque, cx - ch + g, cx + ch - g, y0, y1, cz - ch + g, cz + ch - g, col, [0, 1, 4, 5], 0.05);
  }
  box(opaque, cx - 0.36, cx + 0.36, yTop - 0.2, yTop - 0.1, cz - 0.36, cz + 0.36, C.stoneLo, [0, 1, 4, 5, 2]);
  const cw = 0.43, ci = 0.18;
  box(opaque, cx - cw, cx + cw, yTop - 0.1, yTop, cz - cw, cz + cw, C.stoneHi, [0, 1, 4, 5, 2]);
  const topF = (a0, a1, b0, b1) => quad(opaque, [cx + a0, yTop, cz + b0], [cx + a1, yTop, cz + b0], [cx + a1, yTop, cz + b1], [cx + a0, yTop, cz + b1], jc(C.stoneHi, 0.04), [0, 1, 0]);
  topF(-cw, cw, ci, cw); topF(-cw, cw, -cw, -ci); topF(-cw, -ci, -ci, ci); topF(ci, cw, -ci, ci);
  quad(opaque, [cx - ci, yTop - 0.06, cz - ci], [cx + ci, yTop - 0.06, cz - ci], [cx + ci, yTop - 0.06, cz + ci], [cx - ci, yTop - 0.06, cz + ci], C.dark, [0, 1, 0], true);
  // snow lumps on the crown rim
  const sl = (a0, a1, b0, b1) => {
    const hgt = 0.1 + 0.04 * rng();
    const c = [];
    for (let q = 0; q < 8; q++) {
      const x = q & 1 ? a1 : a0, z = q & 4 ? b1 : b0, y = q & 2 ? yTop + hgt * (0.75 + 0.5 * rng()) : yTop;
      c.push([cx + x, y, cz + z]);
    }
    const mid = avg(c);
    for (const fi of [0, 1, 3, 4, 5]) {
      const q = FACES[fi].map((i) => c[i]), n = sub(avg(q), mid);
      quad(snow, q[0], q[1], q[2], q[3], snowCol([0, fi === 3 ? 1 : 0.3, 0], rng()), n, true);
    }
  };
  sl(-cw - 0.03, cw + 0.03, ci - 0.02, cw + 0.03); sl(-cw - 0.03, cw + 0.03, -cw - 0.03, -ci + 0.02);
  sl(-cw - 0.03, -ci + 0.02, -ci + 0.02, ci - 0.02); sl(ci - 0.02, cw + 0.03, -ci + 0.02, ci - 0.02);

  // ---- woodpile against the wall without the window: hexagonal logs lying along the wall, stacked in a pyramid ----
  if (V.woodpile) {
    const side = sd, rr = 0.12, ws = side > 0 ? 2 : 3; // the wall opposite the window
    [4, 3, 2].forEach((cnt, ri) => {
      for (let i = 0; i < cnt; i++) {
        const oc2 = 0.4 + rr + (i + ri * 0.5) * 1.95 * rr, cy = rr + ri * 1.7 * rr + 0.02, len = 0.62 + 0.08 * rng();
        logSeg(ws, -len, len, cy, jc(tint[(i + ri) % 2], 0.08), { rad: rr, oCen: oc2, top: true, capBoth: true });
      }
    });
  }

  // ---- result ----
  const meshes = [opaque, snow, glow];
  const all = meshes.reduce((a, m) => a + m.indices.length / 3, 0);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], m.positions[i + k]); max[k] = Math.max(max[k], m.positions[i + k]); }
  return { opaque, snow, emissive: glow, tris: all, bounds: { min, max }, steps: [STEP_RISE, STEP_RISE], variant, size: { w, d, wallH }, wallTop: Hw };
}

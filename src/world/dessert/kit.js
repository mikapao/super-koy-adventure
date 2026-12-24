// T134: the shared Dessert World kit (team/plans/dessert-world-biome-list.html, "SHARED BASE KIT · 10 MESHES"). Pure geometry: no Babylon,
// no DOM, testable in Node. Flat vertex colours and hard facets: every triangle has its own 3 vertices and one normal (PS2 low-poly look).
//
// Two layers:
//  - the low-level builder (newGeo, tri, quad, prism, frustum, box, stick, ball, ...) that hubGeo.js (T133) already drew the hub with; colours
//    are [r, g, b] arrays here;
//  - the 10 base meshes of the biome sheet (KIT.slab ... KIT.crumb), which take PALETTE names ("wafer", "straw", ...) so that everything built
//    from them stays inside the biome palette (a name that is not in PALETTE throws).
// A geometry ("geo") is { positions, normals, colors (rgba), indices, counts, part, uvs?, uvAt? }. counts[part] counts its triangles (the
// tri budget per part). A geo made with newGeo(counts, { uv: true }) also gets uvs: each vertex takes g.uvAt([x, y, z]) (default FLAT_UV);
// hubGeo.js uses that for the glaze material's flow loops (u runs against the flow, so one texture scroll moves every surface its own way).
//
// World axes as in hubPlan.js: x = east, z = north, y = up. Babylon is left-handed: tri() writes the corners as a, c, b so that a face whose
// (b - a) x (c - a) points along `want` is a front face from that side.

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

// The biome palette: biome sheet rows 1-5 (MT, the light colour of each) plus the hub colours of the flow map (dessert-town-flow-map.html).
export const PALETTE_HEX = {
  // row 1 Wafer Plains / Grand Sundae Plaza
  wafer: "#F6E3B4", waferL: "#EBC47E", waferTan: "#D9A45B", straw: "#F49AB9", mint: "#A6E3CC", cherry: "#D9333F", stick: "#FFF6E8",
  // row 2 Caramel Riverbank
  caramel: "#E7A042", caramelL: "#F3C36B", toasted: "#C47A2C", crust: "#8A5530", biscuit: "#E0B57A",
  // row 3 Marshmallow Meadow / Jelly Canyon
  marsh: "#FFFDF8", meadow: "#F8C9DA", lavB: "#E4D3F2", limeB: "#A6DB52", magB: "#E25AB5",
  // row 4 Cupcake Cliffs
  cocoa: "#6B3E2A", cocoaD: "#4E2B1E", waferB: "#E2B370", van: "#FFF4E0",
  // row 5 Crumbly Biscuit Ruins
  graham: "#D8A066", grahamD: "#B07A45", aged: "#CDBFA6", pepR: "#E03B4B", pepW: "#FFFFFF",
  // the hub (flow map): frosting cream, chocolate, the jelly drum, the portal stone, licorice, the lamps, the pedestals
  frost: "#FFF6E6", choc: "#7E4C35", lime: "#C3EB86", mag: "#F08ACB", stone: "#CFCBD6", stoneD: "#A9A4B3", lav: "#C9B6F0",
  licorice: "#3A1F2A", licRed: "#B8323F", lemon: "#FFE58A", pista: "#CDE8A2", syrup: "#E4566F", waffle: "#F0CF8E", waffle2: "#E8C27C",
  cyan: "#DDF6FA", cyanD: "#8ED6E2", lampY: "#F6C445", lampP: "#F27BAA", lampC: "#5FD3E0",
  // T134b: the candy-cane red (a stronger red than cherry, so the canes read against the cream walls; the white stripe is pepW)
  caneR: "#C8102E",
  // T134f: the portal's chiselled stone (the owner's gate reference): cool grey faces, a lighter grey, the chip facets and the cracks
  slate: "#A8ACB3", slateL: "#C3C7CD", slateD: "#868B94", slateK: "#5A5F69",
  // T134g: the rocky river banks and the courtyard's side walls (the owner's key art). rockL / rock / rockD are drawn under the painted rock
  // texture (rockTex.js, a multiplier: mean about 0.78), so they are lighter than they look; the boulders along the waterline are plain
  // flat colours (lit top, side, shaded side)
  rockL: "#FADBA5", rock: "#EDC48C", rockD: "#D6A672", boulderL: "#DDB987", boulder: "#C89E6B", boulderD: "#A87D50",
};
export const PALETTE = Object.fromEntries(Object.entries(PALETTE_HEX).map(([k, v]) => [k, hex(v)]));
/** A palette colour by name ([r, g, b] 0..1); throws for a name that is not in the biome palette. */
export function col(name) {
  if (Array.isArray(name)) return name;
  const c = PALETTE[name];
  if (!c) throw new Error(`dessert kit: "${name}" is not a palette colour`);
  return c;
}
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---- the flat-shaded geometry builder ----
export const FLAT_UV = [0.5, 0.15]; // the glaze texture's plain white band (hubGeo.js): surfaces that shine but do not flow
// T142: the structure audit (team/reports/T142-shots/tools/audit.mjs) turns TRACE.on for a build: every geo made meanwhile then keeps
// g.trace = the part name of each triangle (so the merged hub geometry can be split back into its pieces). Off in the game.
export const TRACE = { on: false };
export function newGeo(counts = {}, o = {}) {
  const g = { positions: [], normals: [], colors: [], indices: [], counts, part: "misc" };
  if (TRACE.on) g.trace = [];
  if (o.uv) { g.uvs = []; g.uvAt = null; }
  return g;
}
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
export const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
export const UP = [0, 1, 0], DOWN = [0, -1, 0];
// One triangle whose outward normal (b - a) x (c - a) points along `want` (the corners are swapped when it does not).
export function tri(g, a, b, c, colour, want) {
  let n = cross(sub(b, a), sub(c, a));
  const l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-10) return;
  if (want && dot(n, want) < 0) { const t = b; b = c; c = t; n = [-n[0], -n[1], -n[2]]; }
  n = [n[0] / l, n[1] / l, n[2] / l];
  const k = g.positions.length / 3;
  const cc = col(colour);
  for (const q of [a, c, b]) {
    g.positions.push(q[0], q[1], q[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(cc[0], cc[1], cc[2], 1);
    if (g.uvs) { const uv = g.uvAt ? g.uvAt(q) : FLAT_UV; g.uvs.push(uv[0], uv[1]); }
  }
  g.indices.push(k, k + 1, k + 2);
  g.counts[g.part] = (g.counts[g.part] || 0) + 1;
  if (g.trace) g.trace.push(g.part); // T142
}
export const quad = (g, a, b, c, d, colour, want) => { tri(g, a, b, c, colour, want); tri(g, a, c, d, colour, want); };

/** dst += src (same attribute layout; a geo without uvs appended to one with uvs gets FLAT_UV). */
export function appendGeo(dst, src) {
  const k0 = dst.positions.length / 3;
  for (const key of ["positions", "normals", "colors"]) for (const v of src[key]) dst[key].push(v);
  if (dst.uvs) { if (src.uvs) for (const v of src.uvs) dst.uvs.push(v); else for (let i = 0; i < src.positions.length / 3; i++) dst.uvs.push(FLAT_UV[0], FLAT_UV[1]); }
  for (const i of src.indices) dst.indices.push(i + k0);
  if (dst.trace) for (let t = 0; t < src.indices.length / 3; t++) dst.trace.push(src.trace && src.trace[t] !== undefined ? src.trace[t] : src.part || "misc"); // T142
}

const DEG = Math.PI / 180;
const polarXZ = (r, deg) => ({ x: r * Math.cos(deg * DEG), z: r * Math.sin(deg * DEG) });

// A prism over a convex polygon [[x, z], ...] from y0 to y1: top (colTop, or none), sides, optional bottom.
export function prism(g, poly, y0, y1, colTop, colSide, colBottom = null) {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const out = [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz];
    if (colSide) quad(g, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], colSide, out);
    if (colTop) tri(g, [cx, y1, cz], [a[0], y1, a[1]], [b[0], y1, b[1]], colTop, UP);
    if (colBottom) tri(g, [cx, y0, cz], [a[0], y0, a[1]], [b[0], y0, b[1]], colBottom, DOWN);
  }
}
// A frustum (n sides) round (cx, cz): radius r0 at y0, r1 at y1. o: { top, bottom, rot (deg), alt: [colA, colB], sx, sz (ellipse scale) }.
export function frustum(g, cx, cz, r0, r1, y0, y1, n, colour, o = {}) {
  const rot = o.rot || 0, sx = o.sx || 1, sz = o.sz || 1;
  const P = (r, k, y) => { const p = polarXZ(r, rot + (k * 360) / n); return [cx + p.x * sx, y, cz + p.z * sz]; };
  for (let k = 0; k < n; k++) {
    const a0 = P(r0, k, y0), b0 = P(r0, k + 1, y0), a1 = P(r1, k, y1), b1 = P(r1, k + 1, y1);
    const mid = polarXZ(1, rot + ((k + 0.5) * 360) / n);
    const cc = o.alt ? o.alt[k % o.alt.length] : colour;
    if (colour) quad(g, a0, b0, b1, a1, cc, [mid.x * sz, (r0 - r1) / Math.max(1e-6, y1 - y0) * 0.5, mid.z * sx]);
    if (o.top && r1 > 1e-6) tri(g, [cx, y1, cz], a1, b1, o.top, UP);
    if (o.bottom && r0 > 1e-6) tri(g, [cx, y0, cz], a0, b0, o.bottom, DOWN);
  }
}
// A box centred at (cx, cy, cz), w along its local x, d along its local z, turned by yaw (like an obox). o: { top } (the top face's colour).
export function box(g, cx, cy, cz, w, h, d, yaw, colour, o = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const W = (lx, ly, lz) => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const v = (i) => W(i & 1 ? hw : -hw, i & 2 ? hh : -hh, i & 4 ? hd : -hd);
  const ctr = [cx, cy, cz];
  const face = (i0, i1, i2, i3, cc) => { const a = v(i0), b = v(i1), cq = v(i2), dq = v(i3); const m = [(a[0] + cq[0]) / 2 - ctr[0], (a[1] + cq[1]) / 2 - ctr[1], (a[2] + cq[2]) / 2 - ctr[2]]; quad(g, a, b, cq, dq, cc, m); };
  if (!o.noBottom) face(0, 1, 5, 4, colour);
  face(2, 3, 7, 6, o.top || colour); // top
  face(0, 2, 6, 4, colour); face(1, 3, 7, 5, colour); face(0, 1, 3, 2, colour); face(4, 5, 7, 6, colour);
}
// A square stick (4 sides, no end caps) from a to b, `t` thick. sides = 3 for a lighter triangular stick.
export function stick(g, a, b, t, colour, sides = 4) {
  const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]);
  if (L < 1e-6) return;
  const u = [d[0] / L, d[1] / L, d[2] / L];
  const ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = cross(u, ref); const pl = Math.hypot(...p); p = p.map((x) => (x / pl) * (t / 2));
  let q = cross(u, p); const ql = Math.hypot(...q); q = q.map((x) => (x / ql) * (t / 2));
  const at = (o, ang) => { const cs = Math.cos(ang) * Math.SQRT2, sn = Math.sin(ang) * Math.SQRT2; return [o[0] + p[0] * cs + q[0] * sn, o[1] + p[1] * cs + q[1] * sn, o[2] + p[2] * cs + q[2] * sn]; };
  for (let i = 0; i < sides; i++) {
    const a0 = Math.PI / 4 + (i * 2 * Math.PI) / sides, a1 = Math.PI / 4 + ((i + 1) * 2 * Math.PI) / sides, am = (a0 + a1) / 2;
    const out = [p[0] * Math.cos(am) + q[0] * Math.sin(am), p[1] * Math.cos(am) + q[1] * Math.sin(am), p[2] * Math.cos(am) + q[2] * Math.sin(am)];
    quad(g, at(a, a0), at(a, a1), at(b, a1), at(b, a0), colour, out);
  }
}
// A striped stick (alternating colours every `band` metres).
export function caneStick(g, a, b, t, cols, band, sides = 4) {
  const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]), n = Math.max(1, Math.round(L / band));
  for (let i = 0; i < n; i++) {
    const p0 = [a[0] + (d[0] * i) / n, a[1] + (d[1] * i) / n, a[2] + (d[2] * i) / n], p1 = [a[0] + (d[0] * (i + 1)) / n, a[1] + (d[1] * (i + 1)) / n, a[2] + (d[2] * (i + 1)) / n];
    stick(g, p0, p1, t, cols[i % cols.length], sides);
  }
}
// T134b: a candy-cane post standing on (x, y0, z) up to y1: even stripes (every stripe exactly the same length, as close to `band` as
// fits), the strong cane red and white, and a toasted-wafer plinth ring round its foot (o.plinth = false: none). Returns the plinth top.
export const CANE = { band: 0.45, cols: ["caneR", "pepW"], plinthH: 0.16 };
export function canePost(g, x, z, y0, y1, t, o = {}) {
  const band = o.band || CANE.band, sides = o.sides || 4;
  if (o.plinth !== false) frustum(g, x, z, t * 1.55, t * 1.25, y0, y0 + CANE.plinthH, 6, col("toasted"), { top: col("waffle"), rot: 30 });
  caneStick(g, [x, y0, z], [x, y1, z], t, CANE.cols.map(col), band, sides);
}
// A low-poly ball (seg around, seg / 2 rings). o: { sy (y scale), half (upper half only) }.
export function ball(g, cx, cy, cz, r, seg, colour, o = {}) {
  const rings = Math.max(2, Math.round(seg / 2)), sy = o.sy || 1;
  const P = (i, k) => { const th = (Math.PI * i) / rings, ph = (2 * Math.PI * k) / seg; return [cx + r * Math.sin(th) * Math.cos(ph), cy + r * sy * Math.cos(th), cz + r * Math.sin(th) * Math.sin(ph)]; };
  const iMax = o.half ? Math.ceil(rings / 2) : rings;
  for (let i = 0; i < iMax; i++) for (let k = 0; k < seg; k++) {
    const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k);
    const m = [(a[0] + c[0]) / 2 - cx, (a[1] + c[1]) / 2 - cy, (a[2] + c[2]) / 2 - cz];
    const cc = o.alt ? o.alt[(i + k) % o.alt.length] : colour;
    if (i === 0) tri(g, a, c, d, cc, m); else if (i === rings - 1) tri(g, a, b, c, cc, m); else quad(g, a, b, c, d, cc, m);
  }
}
// A sloped slab: top surface from point A (x, y, z) to B, `w` wide (across `lat`), `t` thick. T134c: topGeo = where the top face goes
// (the wafer-textured geo for the bridge deck; default g).
export function slab(g, A, B, lat, w, t, colTop, colSide, topGeo = g) {
  const hw = w / 2;
  const at = (p, s, dy) => [p.x + lat.x * s * hw, p.y + dy, p.z + lat.z * s * hw];
  const a0 = at(A, -1, 0), a1 = at(A, 1, 0), b0 = at(B, -1, 0), b1 = at(B, 1, 0);
  const a0d = at(A, -1, -t), a1d = at(A, 1, -t), b0d = at(B, -1, -t), b1d = at(B, 1, -t);
  const along = [B.x - A.x, 0, B.z - A.z];
  quad(topGeo, a0, a1, b1, b0, colTop, UP);
  quad(g, a0d, a1d, b1d, b0d, colSide, DOWN);
  quad(g, a0, b0, b0d, a0d, colSide, [-lat.x, 0, -lat.z]);
  quad(g, a1, b1, b1d, a1d, colSide, [lat.x, 0, lat.z]);
  quad(g, a0, a1, a1d, a0d, colSide, [-along[0], 0, -along[2]]);
  quad(g, b0, b1, b1d, b0d, colSide, along);
}
// Little frosting drips hanging under a top edge from a to b ([x, z]) at height y, pushed `out` along the outward normal.
export function drips(g, a, b, y, n, len, colour, outRaw) {
  const ol = Math.hypot(outRaw[0], outRaw[2]) || 1, outN = [outRaw[0] / ol, 0, outRaw[2] / ol];
  for (let i = 0; i < n; i++) {
    const f0 = (i + 0.15) / n, f1 = (i + 0.85) / n, fm = (f0 + f1) / 2, L = len * (0.6 + 0.4 * ((i * 7) % 3) / 2);
    const P = (f, dy) => [a[0] + (b[0] - a[0]) * f + outN[0] * 0.03, y + dy, a[1] + (b[1] - a[1]) * f + outN[2] * 0.03];
    tri(g, P(f0, 0), P(f1, 0), P(fm, -L), colour, outN);
  }
}
// Sutherland-Hodgman: a convex polygon clipped to a counter-clockwise convex polygon (both [[x, z], ...]).
export function clipPoly(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-9;
    const cut = (p, q) => { const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), d2 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); const t = d1 / (d1 - d2); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    const inp = out; out = [];
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k], q = inp[(k + 1) % inp.length];
      if (inside(p)) { out.push(p); if (!inside(q)) out.push(cut(p, q)); } else if (inside(q)) out.push(cut(p, q));
    }
  }
  return out;
}
export const fanTop = (g, poly, y, colour) => { for (let i = 1; i < poly.length - 1; i++) tri(g, [poly[0][0], y, poly[0][1]], [poly[i][0], y, poly[i][1]], [poly[i + 1][0], y, poly[i + 1][1]], colour, UP); };
// An oval frustum (x / z scale sx / sz before turning by `rot` degrees).
export function frustumOval(g, cx, cz, r0, r1, y0, y1, n, colour, rot, sx, sz, top) {
  const c = Math.cos((rot * Math.PI) / 180), s = Math.sin((rot * Math.PI) / 180);
  const P = (r, k, y) => { const a = (k * 2 * Math.PI) / n, lx = r * sx * Math.cos(a), lz = r * sz * Math.sin(a); return [cx + lx * c - lz * s, y, cz + lx * s + lz * c]; };
  for (let k = 0; k < n; k++) {
    const a0 = P(r0, k, y0), b0 = P(r0, k + 1, y0), a1 = P(r1, k, y1), b1 = P(r1, k + 1, y1);
    const m = [(a0[0] + b1[0]) / 2 - cx, 0, (a0[2] + b1[2]) / 2 - cz];
    quad(g, a0, b0, b1, a1, colour, m);
    if (top) tri(g, [cx, y1, cz], a1, b1, top, UP);
  }
}

// ---- T134f: closed solids (the portal's stone gate): every edge is shared by exactly two triangles (no T-junction, no open shell) ----
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A convex counter-clockwise 2D polygon [[u, v], ...] moved inward by d (every edge parallel to its original, d in). */
export function insetPoly(Q, d) {
  const n = Q.length, lines = [];
  for (let i = 0; i < n; i++) {
    const p = Q[i], q = Q[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    lines.push({ p: [p[0] - (dy / l) * d, p[1] + (dx / l) * d], dir: [dx / l, dy / l] }); // the left side (-dy, dx) is the inside of a CCW polygon
  }
  return Q.map((_, i) => {
    const A = lines[(i + n - 1) % n], B = lines[i], den = A.dir[0] * B.dir[1] - A.dir[1] * B.dir[0];
    const t = ((B.p[0] - A.p[0]) * B.dir[1] - (B.p[1] - A.p[1]) * B.dir[0]) / den;
    return [A.p[0] + A.dir[0] * t, A.p[1] + A.dir[1] * t];
  });
}
/** Ear-clipping triangulation of a simple 2D polygon (either winding): [[i0, i1, i2], ...] index triples. */
export function earClip(P) {
  const area = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const idx = P.map((_, i) => i);
  if (area < 0) idx.reverse();
  const crs = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) => crs(a, b, p) >= -1e-12 && crs(b, c, p) >= -1e-12 && crs(c, a, p) >= -1e-12;
  const out = [];
  while (idx.length > 3) {
    let cut = false;
    for (let k = 0; k < idx.length && !cut; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      if (crs(P[i0], P[i1], P[i2]) <= 1e-12) continue; // reflex or straight: not an ear
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && inTri(P[j], P[i0], P[i1], P[i2]))) continue;
      out.push([i0, i1, i2]); idx.splice(k, 1); cut = true;
    }
    if (!cut) throw new Error("earClip: not a simple polygon");
  }
  out.push(idx.slice());
  return out;
}
/** A closed prism: the planar simple polygon pts ([x, y, z] corners) and the same moved by d, joined by walls (o.side = their colour). */
export function extrude(g, pts, d, colour, o = {}) {
  const n = pts.length;
  let N = [0, 0, 0]; // Newell's normal: pts run counter-clockwise round N
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; N = add3(N, [(p[1] - q[1]) * (p[2] + q[2]), (p[2] - q[2]) * (p[0] + q[0]), (p[0] - q[0]) * (p[1] + q[1])]); }
  const ax = [0, 1, 2].reduce((m, i) => (Math.abs(N[i]) > Math.abs(N[m]) ? i : m), 0), [u, v] = [0, 1, 2].filter((k) => k !== ax);
  const top = pts.map((p) => add3(p, d)), back = [-d[0], -d[1], -d[2]];
  for (const [a, b, c] of earClip(pts.map((p) => [p[u], p[v]]))) { tri(g, top[a], top[b], top[c], colour, d); tri(g, pts[a], pts[b], pts[c], colour, back); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, pts[i], pts[j], top[j], top[i], o.side || colour, cross(sub(pts[j], pts[i]), N)); }
}
/** A closed tetrahedron (every face turned outward). */
export function tetra(g, a, b, c, d, colour) {
  const m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
  for (const [p, q, r] of [[a, b, c], [a, b, d], [a, c, d], [b, c, d]]) tri(g, p, q, r, colour, sub([0, 1, 2].map((k) => (p[k] + q[k] + r[k]) / 3), m));
}
/** A chiselled block: the convex CCW 2D polygon Q ([u, v]) in frame F ({ o, U, V, W }: point = o + u U + v V + w W) from w0 to w1, its two
 *  faces (w0, w1) inset by `bev` and joined to the sides by 45-degree bevels. o: { face, side, bevel, chip (colour), chips: [edge] (front
 *  bevels in the chip colour), chipsBack, crack: { edge, f, w, tip: [u, v], colour } (a dark sliver from that face edge to the tip; the
 *  face is fanned from the tip and the bevel under that edge split at the same points: no T-junction), crackBack }. */
export function bevelBlock(g, F, Q, w0, w1, bev, o = {}) {
  const P = (p, w) => [F.o[0] + p[0] * F.U[0] + p[1] * F.V[0] + w * F.W[0], F.o[1] + p[0] * F.U[1] + p[1] * F.V[1] + w * F.W[1], F.o[2] + p[0] * F.U[2] + p[1] * F.V[2] + w * F.W[2]];
  const dir = (p, w) => [p[0] * F.U[0] + p[1] * F.V[0] + w * F.W[0], p[0] * F.U[1] + p[1] * F.V[1] + w * F.W[1], p[0] * F.U[2] + p[1] * F.V[2] + w * F.W[2]];
  const n = Q.length, Qi = insetPoly(Q, bev), face = o.face, side = o.side || face, bevC = o.bevel || side;
  const out2 = (i) => { const p = Q[i], q = Q[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l]; };
  for (const [wf, wr, sg, crack, chips] of [[w1, w1 - bev, 1, o.crack, o.chips], [w0, w0 + bev, -1, o.crackBack, o.chipsBack]]) {
    const wantF = dir([0, 0], sg);
    let s1 = null, s2 = null;
    if (crack) {
      const a = Qi[crack.edge], b = Qi[(crack.edge + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), h = crack.w / (2 * L);
      const at = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      s1 = at(crack.f - h); s2 = at(crack.f + h);
      const ring = [];
      for (let i = 0; i < n; i++) { ring.push(Qi[i]); if (i === crack.edge) ring.push(s1, s2); }
      for (let k = 0; k < ring.length; k++) {
        const a2 = ring[k], b2 = ring[(k + 1) % ring.length];
        tri(g, P(crack.tip, wf), P(a2, wf), P(b2, wf), a2 === s1 ? crack.colour : face, wantF);
      }
    } else for (let k = 1; k < n - 1; k++) tri(g, P(Qi[0], wf), P(Qi[k], wf), P(Qi[k + 1], wf), face, wantF);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, want = add3(norm3(dir(out2(i), 0)), wantF), cc = chips && chips.includes(i) ? o.chip : bevC;
      if (crack && crack.edge === i) {
        const q = P(Q[i], wr);
        tri(g, q, P(Qi[i], wf), P(s1, wf), cc, want); tri(g, q, P(s1, wf), P(s2, wf), cc, want);
        tri(g, q, P(s2, wf), P(Qi[j], wf), cc, want); tri(g, q, P(Qi[j], wf), P(Q[j], wr), cc, want);
      } else quad(g, P(Qi[i], wf), P(Qi[j], wf), P(Q[j], wr), P(Q[i], wr), cc, want);
    }
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, P(Q[i], w1 - bev), P(Q[j], w1 - bev), P(Q[j], w0 + bev), P(Q[i], w0 + bev), side, dir(out2(i), 0)); }
}

// ---- T146: closed round solids (the Grand Sundae Fountain): every edge shared by two triangles (poles are fans, open ends are capped) ----
/** A closed solid of revolution round (cx, cz): prof = [[r, y], ...] from the bottom to the top (an end with r > 0 is capped flat), n sides.
 *  o: { rot (deg), colour (i, k) -> colour of profile span i / side k (else `colour`), uvAt (p, k, i) -> [u, v] (sets g.uvAt per facet) }. */
export function lathe(g, cx, cz, prof, n, colour, o = {}) {
  const rot = (o.rot || 0) * DEG, P = (r, y, k) => { const a = rot + (k * 2 * Math.PI) / n; return [cx + r * Math.cos(a), y, cz + r * Math.sin(a)]; };
  const pr = prof.slice(), keep = g.uvAt;
  const cc = (i, k) => (o.colour ? o.colour(i, k) : colour);
  const uv = (k, i) => { if (o.uvAt) g.uvAt = (p) => o.uvAt(p, k, i); };
  for (let k = 0; k < n; k++) {
    const am = rot + ((k + 0.5) * 2 * Math.PI) / n, ca = Math.cos(am), sa = Math.sin(am);
    if (pr[0][0] > 1e-9) { uv(k, -1); tri(g, [cx, pr[0][1], cz], P(pr[0][0], pr[0][1], k), P(pr[0][0], pr[0][1], k + 1), cc(0, k), DOWN); }
    for (let i = 0; i < pr.length - 1; i++) {
      const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], nr = y1 - y0, ny = -(r1 - r0), want = [nr * ca, ny, nr * sa];
      uv(k, i);
      if (r0 <= 1e-9) tri(g, P(0, y0, k), P(r1, y1, k), P(r1, y1, k + 1), cc(i, k), want);
      else if (r1 <= 1e-9) tri(g, P(r0, y0, k), P(r0, y0, k + 1), P(0, y1, k), cc(i, k), want);
      else quad(g, P(r0, y0, k), P(r0, y0, k + 1), P(r1, y1, k + 1), P(r1, y1, k), cc(i, k), want);
    }
    const L = pr[pr.length - 1];
    if (L[0] > 1e-9) { uv(k, pr.length - 1); tri(g, [cx, L[1], cz], P(L[0], L[1], k), P(L[0], L[1], k + 1), cc(pr.length - 1, k), UP); }
  }
  g.uvAt = keep;
}
/** A closed torus round the vertical axis through (cx, cy, cz): ring radius R, tube radius t, n around the ring, m round the tube. o: { sy } (the tube squashed in y). */
export function torus(g, cx, cy, cz, R, t, n, m, colour, o = {}) {
  const sy = o.sy || 1, P = (k, j) => { const a = (k * 2 * Math.PI) / n, b = (j * 2 * Math.PI) / m, rr = R + t * Math.cos(b); return [cx + rr * Math.cos(a), cy + t * sy * Math.sin(b), cz + rr * Math.sin(a)]; };
  for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
    const a = ((k + 0.5) * 2 * Math.PI) / n, b = ((j + 0.5) * 2 * Math.PI) / m, want = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)];
    quad(g, P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1), colour, want);
  }
}
/** A closed round tube (`sides` facets, end caps) through pts ([x, y, z]); rad = a number or (i) -> radius at pts[i]. Frames are carried
 *  along the curve (parallel transport: no twist, no pinch). o: { uvAt (p, i) -> [u, v] } (i = the span along the tube). */
export function tubeAlong(g, pts, rad, sides, colour, o = {}) {
  const R = typeof rad === "function" ? rad : () => rad, keep = g.uvAt, n = pts.length;
  const T = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = sub(b, a), l = Math.hypot(...d); return d.map((x) => x / l); });
  let ref = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let N = norm3(cross(T[0], ref));
  const rings = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) { const b = cross(T[i], N), l = Math.hypot(...b); N = norm3(cross(b.map((x) => x / l), T[i])); }
    const B = cross(T[i], N), r = R(i);
    rings.push(Array.from({ length: sides }, (_, k) => { const a = (k * 2 * Math.PI) / sides, c = Math.cos(a) * r, s2 = Math.sin(a) * r; return [pts[i][0] + N[0] * c + B[0] * s2, pts[i][1] + N[1] * c + B[1] * s2, pts[i][2] + N[2] * c + B[2] * s2]; }));
  }
  for (let i = 0; i < n - 1; i++) {
    if (o.uvAt) g.uvAt = (p) => o.uvAt(p, i);
    for (let k = 0; k < sides; k++) {
      const a0 = rings[i][k], a1 = rings[i][(k + 1) % sides], b0 = rings[i + 1][k], b1 = rings[i + 1][(k + 1) % sides];
      const m = [(a0[0] + a1[0]) / 2 - pts[i][0], (a0[1] + a1[1]) / 2 - pts[i][1], (a0[2] + a1[2]) / 2 - pts[i][2]];
      quad(g, a0, a1, b1, b0, colour, m);
    }
  }
  for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
    if (o.uvAt) g.uvAt = (p) => o.uvAt(p, Math.max(0, i - 1));
    const want = T[i].map((x) => x * sg);
    for (let k = 0; k < sides; k++) tri(g, pts[i], rings[i][k], rings[i][(k + 1) % sides], colour, want);
  }
  g.uvAt = keep;
}
/** A closed deformed ball (a scoop, a blob): seg round, rings from the top pole to the bottom pole; at(th, ph) -> { m (radius factor), dy }
 *  bends it (th 0 = top .. PI = bottom). Centre (cx, cy, cz), radius r, sy = the y squash. */
export function blob(g, cx, cy, cz, r, seg, rings, colour, sy = 1, at = () => ({ m: 1, dy: 0 })) {
  const P = (i, k) => {
    if (i === 0) return [cx, cy + r * sy, cz];
    if (i === rings) { const q = at(Math.PI, 0); return [cx, cy - r * sy * q.m + q.dy, cz]; }
    const th = (Math.PI * i) / rings, ph = (2 * Math.PI * k) / seg, q = at(th, ph), rr = r * q.m;
    return [cx + rr * Math.sin(th) * Math.cos(ph), cy + rr * sy * Math.cos(th) + q.dy, cz + rr * Math.sin(th) * Math.sin(ph)];
  };
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k);
    const m = [(a[0] + c[0]) / 2 - cx, (a[1] + c[1]) / 2 - cy, (a[2] + c[2]) / 2 - cz];
    if (i === 0) tri(g, a, c, d, colour, m); else if (i === rings - 1) tri(g, a, b, c, colour, m); else quad(g, a, b, c, d, colour, m);
  }
}

// ---- the 10 base meshes of the biome sheet (palette names only) ----
// Every one writes into geo g. Names follow the sheet: 01 SLAB · 02 PLANE · 03 FACET CYLINDER · 04 TIER FRUSTUM · 05 FACET BALL ·
// 06 BOUNCE CUBE · 07 SWIRL DISC · 08 STICK · 09 DRIP CAP · 10 CRUMB SLAB.
// T142: the drawn ground of a look's cells. A cell's ground is a grid of n x n quads (size G, corners H(i, j) = the look's ground height
// function at the grid points), each split (0,0)-(1,0)-(1,1) + (0,0)-(1,1)-(0,1) like the cell builders draw it. facetY(grid, x, z) is the
// height of that drawn facet (not of the smooth function: between the grid points the two differ by up to a metre on the dunes), so props
// placed with it stand on the ground the player sees.
//   grid = { x0, z0, n, G, h: (i, j) -> y }
export function facetY(grid, x, z) {
  const fx = (x - grid.x0) / grid.G, fz = (z - grid.z0) / grid.G;
  const i = Math.min(grid.n - 1, Math.max(0, Math.floor(fx))), j = Math.min(grid.n - 1, Math.max(0, Math.floor(fz)));
  const u = fx - i, v = fz - j, y00 = grid.h(i, j), y10 = grid.h(i + 1, j), y11 = grid.h(i + 1, j + 1), y01 = grid.h(i, j + 1);
  return u >= v ? y00 + (y10 - y00) * u + (y11 - y10) * v : y00 + (y11 - y01) * u + (y01 - y00) * v;
}
/** The lowest drawn ground under a round footprint (centre + 8 points round it at r): where a prop's foot must reach down to. */
export function facetLow(at, x, z, r) {
  let y = at(x, z);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI; y = Math.min(y, at(x + Math.cos(a) * r, z + Math.sin(a) * r)); }
  return y;
}

export const KIT = {
  /** 01 slab: a box (x, y = its foot, z), w x h x d, turned by yaw; side / top colours. */
  slab(g, { x, y, z, w, h, d, yaw = 0, side, top = side, noBottom = true }) {
    box(g, x, y + h / 2, z, w, h, d, yaw, col(side), { top: col(top), noBottom });
  },
  /** 02 plane: a flat quad facing up at height y, w x d, turned by yaw. */
  plane(g, { x, y, z, w, d, yaw = 0, colour }) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    quad(g, P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2), col(colour), UP);
  },
  /** 03 facet cylinder: n sides round (x, z) from y0 to y1. */
  cylinder(g, { x, z, y0, y1, r, n = 8, side, top = null, bottom = null, rot = 0 }) {
    frustum(g, x, z, r, r, y0, y1, n, col(side), { top: top && col(top), bottom: bottom && col(bottom), rot });
  },
  /** 04 tier frustum: radius r0 at y0, r1 at y1; alt = pleat colours. */
  frustum(g, { x, z, y0, y1, r0, r1, n = 8, side, top = null, bottom = null, alt = null, rot = 0 }) {
    frustum(g, x, z, r0, r1, y0, y1, n, col(side), { top: top && col(top), bottom: bottom && col(bottom), alt: alt && alt.map(col), rot });
  },
  /** 05 facet ball: centre (x, y, z), radius r, seg around; sy = squash. */
  ball(g, { x, y, z, r, seg = 8, colour, sy = 1, half = false, alt = null }) {
    ball(g, x, y, z, r, seg, col(colour), { sy, half, alt: alt && alt.map(col) });
  },
  /** 06 bounce cube: a cube with a pale inset top and an up-chevron floating over it. */
  bounceCube(g, { x, y, z, s, colour, inset = "marsh", yaw = 0 }) {
    box(g, x, y + s / 2, z, s, s, s, yaw, col(colour), { noBottom: true });
    KIT.plane(g, { x, y: y + s + 0.004, z, w: s * 0.66, d: s * 0.66, yaw, colour: inset });
    const c = Math.cos(yaw), sn = Math.sin(yaw), A = (lx, ly) => [x + lx * c, y + s + 0.5 + ly, z - lx * sn];
    stick(g, A(-s * 0.3, -s * 0.25), A(0, 0), 0.1, col(colour)); stick(g, A(0, 0), A(s * 0.3, -s * 0.25), 0.1, col(colour));
  },
  /** 07 swirl disc (T134b): a lollipop disc in the local x-y plane (normal +-z), centred at the origin, `t` thick. Each face is ONE flat
   *  n-sided disc of non-overlapping alternating pinwheel wedges (colours a / b): a centre fan plus two rings of quads whose inner corners
   *  turn a little further each ring (the swirl), so no two faces share a plane and overlap; a round rim band (`rim`) joins the faces. */
  swirl(g, { r, a, b, rim = a, n = 16, t = 0.14 }) {
    const A = col(a), B = col(b), R = col(rim), h = t / 2, w = (2 * Math.PI) / n, tw = w * 0.42;
    const rings = [[r * 0.3, 2 * tw], [r * 0.64, tw], [r, 0]]; // [radius, turn]
    const P = (ri, k, z) => { const [rr, q] = rings[ri]; const a2 = q + k * w; return [rr * Math.cos(a2), rr * Math.sin(a2), z]; };
    for (const sd of [1, -1]) {
      const z = sd * h, N = [0, 0, sd];
      for (let k = 0; k < n; k++) {
        const cc = k % 2 ? B : A;
        tri(g, [0, 0, z], P(0, k, z), P(0, k + 1, z), cc, N);
        for (let ri = 0; ri < rings.length - 1; ri++) {
          const i0 = P(ri, k, z), i1 = P(ri, k + 1, z), o0 = P(ri + 1, k, z), o1 = P(ri + 1, k + 1, z);
          tri(g, i0, o0, o1, cc, N); tri(g, i0, o1, i1, cc, N);
        }
      }
    }
    for (let k = 0; k < n; k++) { // the rim band (its outer ring corners are the faces' outer corners)
      const mq = (k + 0.5) * w;
      quad(g, P(2, k, -h), P(2, k + 1, -h), P(2, k + 1, h), P(2, k, h), R, [Math.cos(mq), Math.sin(mq), 0]);
    }
  },
  /** 08 stick: from a to b ([x, y, z]), t thick; cols = stripes every `band` m (candy cane), else one colour. */
  stick(g, { a, b, t = 0.12, colour = null, cols = null, band = 0.5, sides = 4 }) {
    if (cols) caneStick(g, a, b, t, cols.map(col), band, sides); else stick(g, a, b, t, col(colour), sides);
  },
  /** 09 drip cap: a frosting band (h tall, along the edge a -> b, [x, z]) at the top y with drips hanging under it, facing `out`. */
  dripCap(g, { a, b, y, h = 0, n = 4, len = 0.5, colour, out }) {
    const ol = Math.hypot(out[0], out[2]) || 1, o = [out[0] / ol, 0, out[2] / ol], P = (p, yy) => [p[0] + o[0] * 0.02, yy, p[1] + o[2] * 0.02];
    if (h > 0) quad(g, P(a, y - h), P(b, y - h), P(b, y), P(a, y), col(colour), o);
    drips(g, a, b, y - h, n, len, col(colour), o);
  },
  /** 10 crumb slab: an irregular 4-sided chunk (x, y = its foot, z), size s, height h, turned by a (radians); its own top / side colours. */
  crumb(g, { x, y, z, s, h, a = 0, k = 1, colour, top = colour }) {
    const w = (s * k) / 2;
    const F = [[-w, -w * 0.8], [w, -w * 0.6], [w * 0.8, w], [-w * 0.9, w * 0.7]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]);
    prism(g, F, y, y + h, col(top), col(colour));
  },
};

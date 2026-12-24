// T143: baked ambient occlusion, contact blobs and shadow-caster extraction for the Dessert Town looks (the hub and the spokes). Pure code
// (no Babylon, no DOM), tested in Node (tests/dessert-light.test.mjs). Every look geometry is in the kit format (kit.js: every triangle has
// its own 3 vertices, rgba vertex colours); the Babylon layer (hubGeo.js buildHubLook, spokeDecor.js) runs these on a copy of the colours
// just before a mesh is made, so the look builders, their palette tests and the structure audit see the plain palette colours.
//
//  - aoField(geos, box): a 2.5D height field of the geometry (the highest surface over every grid point, res AO.res m): every non-vertical
//    triangle is rasterised over its xz shadow, upright faces leave their edges; it also keeps the colour of the top surface where that is
//    an up-facing triangle of the `ground` part (for the contact blobs).
//  - bakeAO(geo, field): multiplies each vertex colour by its occlusion, within [AO.min, 1]:
//      horizon: AO.dirs directions round the vertex (weighted by how much the face looks that way), each marched out AO.steps metres; the
//               steepest rise of the field over the vertex blocks sin^2 of the sky in that slice (a vertex at the foot of a wall, in a
//               courtyard corner, between slabs, in a crease, under a bridge or a tunnel roof is darker; tops and open ground are not);
//      foot:    an upright face darkens toward the surface in front of it (the last AO.foot m: the foot of walls, columns, pillars, posts);
//      under:   a face looking down (under ledges, rims, icing overhangs, arches, decks) is darker by AO.under.
//    Each position is computed once (flat shading repeats a corner in up to ~6 triangles).
//  - contactBlobs(dst, field, spots): a soft dark disc on the ground round the foot of each spot (props with no real shadow): the ground's own
//    colour x AO.blob at the prop's footprint fading to x 1 at its rim, draped on the drawn ground just over it.
//  - castGeo(geos, kinds, near): the triangles of the listed item kinds (geo.trace, kit.js TRACE) near the path, as one geometry for a
//    shadow-only caster mesh (pieces.js shadowDecorCaster); splitGeo(geo, tile) cuts a big one (the hub) into tiles.
export const AO = {
  res: 0.5,                         // metres between height-field points
  steps: [0.45, 0.9, 1.6, 2.6],     // metres marched out along each direction
  dirs: 8,
  lift: 0.35,                       // the direction's tilt over the horizon (weights: how much a face looks that way)
  strength: 0.5,                    // the horizon occlusion's weight
  reach: 2.9,                       // metres: an occluder this far away no longer counts (falls off with the square of its distance)
  slope: 0.12,                      // a gentle rise (the curve of a dome, a ramp) does not occlude: metres of rise per metre ignored
  foot: 0.7, footMin: 0.76,         // the foot darkening of upright faces: x footMin at the surface, x 1 at foot metres over it
  under: 0.8,                       // faces looking down
  min: 0.55,                        // never darker than this (of the base colour)
  roof: 0.32,                       // the occlusion under a roof (a tunnel / cave stays bright enough to read: about x 0.8)
  bigTri: 8,                        // m2: corners of bigger triangles keep their colour (vertex AO would smudge across the whole face)
  margin: 3,                        // metres of field round the geometry's box (its own props near the box edge)
  blob: 0.68, blobRim: 0.55, blobSeg: 12, blobY: 0.018, // contact blobs: centre tint, rim width (m), segments, metres over the ground
};

const tooFar = -1e9;
/** The height field over box { x0, z0, x1, z1 } (+ AO.margin) of the geometries (kit format). */
export function aoField(geos, box = null, res = AO.res) {
  const it = aoFieldSteps(geos, box, res);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** aoField in steps (a generator: yields every `chunk` triangles, returns the field), for the look's time-sliced AO jobs. */
export function* aoFieldSteps(geos, box = null, res = AO.res, chunk = 4000) {
  let b = box;
  if (!b) {
    b = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    for (const g of geos) for (let i = 0; i < g.positions.length; i += 3) { const x = g.positions[i], z = g.positions[i + 2]; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z; }
    if (!isFinite(b.x0)) b = { x0: 0, z0: 0, x1: 0, z1: 0 };
  }
  const x0 = b.x0 - AO.margin, z0 = b.z0 - AO.margin;
  const nx = Math.max(2, Math.ceil((b.x1 + AO.margin - x0) / res) + 1), nz = Math.max(2, Math.ceil((b.z1 + AO.margin - z0) / res) + 1);
  const h = new Float32Array(nx * nz).fill(tooFar), gy = new Float32Array(nx * nz).fill(tooFar), col = new Float32Array(nx * nz * 3);
  const put = (i, j, y) => { if (i < 0 || j < 0 || i >= nx || j >= nz) return; const k = j * nx + i; if (y > h[k]) h[k] = y; };
  let done = 0;
  for (const g of geos) {
    const P = g.positions, I = g.indices, C = g.colors, tr = g.trace;
    for (let t = 0; t < I.length; t += 3) {
      if (++done % chunk === 0) yield;
      const a = I[t] * 3, bb = I[t + 1] * 3, c = I[t + 2] * 3;
      const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[bb], by = P[bb + 1], bz = P[bb + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nX = uy * vz - uz * vy, nY = uz * vx - ux * vz, nZ = ux * vy - uy * vx, nl = Math.hypot(nX, nY, nZ) || 1, ny = -nY / nl; // (the kit stores its corners turned: (b - a) x (c - a) points inward)
      const isGround = tr && tr[t / 3] === "ground" && ny > 0.5;
      if (Math.abs(ny) < 0.2) { // an upright face: its edges (the top edge holds a wall's height where it has no cap)
        for (const [p, q] of [[[ax, ay, az], [bx, by, bz]], [[bx, by, bz], [cx, cy, cz]], [[cx, cy, cz], [ax, ay, az]]]) {
          const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / (res * 0.5)));
          for (let s = 0; s <= n; s++) { const f = s / n; put(Math.round((p[0] + (q[0] - p[0]) * f - x0) / res), Math.round((p[2] + (q[2] - p[2]) * f - z0) / res), p[1] + (q[1] - p[1]) * f); }
        }
        continue;
      }
      // a slanted / flat face: every grid point inside its xz shadow gets its height there (barycentric)
      const den = ux * vz - uz * vx;
      if (Math.abs(den) < 1e-12) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / res)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / res));
      const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / res)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / res));
      let hit = false;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + i * res - ax, pz = z0 + j * res - az;
        const s1 = (px * vz - pz * vx) / den, s2 = (ux * pz - uz * px) / den;
        if (s1 < -1e-6 || s2 < -1e-6 || s1 + s2 > 1 + 1e-6) continue;
        hit = true;
        const y = ay + uy * s1 + vy * s2, k = j * nx + i;
        if (y > h[k]) h[k] = y;
        if (isGround && y > gy[k] - 1e-6) { gy[k] = y; col[k * 3] = C[I[t] * 4]; col[k * 3 + 1] = C[I[t] * 4 + 1]; col[k * 3 + 2] = C[I[t] * 4 + 2]; }
      }
      if (!hit && ny > 0.3) put(Math.round(((ax + bx + cx) / 3 - x0) / res), Math.round(((az + bz + cz) / 3 - z0) / res), (ay + by + cy) / 3); // a small cap (a thin post's top)
    }
  }
  const idx = (x, z) => { const i = Math.round((x - x0) / res), j = Math.round((z - z0) / res); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  return {
    x0, z0, res, nx, nz, h, gy, col,
    /** the highest surface at (x, z) (or -1e9: nothing / outside) */
    at(x, z) { const k = idx(x, z); return k < 0 ? tooFar : h[k]; },
    /** the drawn ground at (x, z) and its colour ([r, g, b]) or null */
    ground(x, z) { const k = idx(x, z); return k < 0 || gy[k] <= tooFar ? null : { y: gy[k], c: [col[k * 3], col[k * 3 + 1], col[k * 3 + 2]] }; },
  };
}

const DIRS = Array.from({ length: AO.dirs }, (_, k) => { const a = (k * 2 * Math.PI) / AO.dirs; return [Math.cos(a), Math.sin(a)]; });
const FALL = AO.steps.map((d) => Math.max(0, 1 - (d / AO.reach) ** 2)); // nearer occluders count more (a stylised, soft occlusion)
/**
 * The occlusion factor (AO.min .. 1) of a point p = [x, y, z] with unit normal n, over the field. `cache` (a Map) keeps the horizon per
 * position (the same corner of several triangles). An upright face marches from just in front of itself (never over its own top).
 */
export function aoAt(field, p, n, cache = null) {
  const ny = n[1], hl = Math.hypot(n[0], n[2]), upright = Math.abs(ny) < 0.7;
  const ox = upright && hl > 0 ? (n[0] / hl) * (field.res * 0.8 + 0.1) : 0, oz = upright && hl > 0 ? (n[2] / hl) * (field.res * 0.8 + 0.1) : 0;
  const key = cache ? Math.round(p[0] * 100) * 4e9 + Math.round(p[2] * 100) * 2e4 + Math.round(p[1] * 50) + (upright ? 0.5 : 0) + (ox > 0 ? 0.25 : 0) + (oz > 0 ? 0.125 : 0) : 0;
  let hz = cache ? cache.get(key) : null;
  if (!hz) {
    hz = new Float32Array(AO.dirs);
    const { h, nx, nz, x0, z0, res } = field, y0 = p[1] + 0.03, px = p[0] + ox, pz = p[2] + oz;
    for (let k = 0; k < AO.dirs; k++) {
      let best = 0;
      for (let s = 0; s < AO.steps.length; s++) {
        const d = AO.steps[s], i = Math.round((px + DIRS[k][0] * d - x0) / res), j = Math.round((pz + DIRS[k][1] * d - z0) / res);
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const e = h[j * nx + i] - y0 - AO.slope * d;
        if (e > 0) { const s2 = ((e * e) / (e * e + d * d)) * FALL[s]; if (s2 > best) best = s2; }
      }
      hz[k] = best;
    }
    if (cache) cache.set(key, hz);
  }
  const lift = AO.lift, ll = Math.hypot(1, lift);
  let ws = 0, occ = 0;
  for (let k = 0; k < AO.dirs; k++) {
    const w = (n[0] * DIRS[k][0] + n[2] * DIRS[k][1] + ny * lift) / ll; // how much the face looks along this (slightly raised) direction
    if (w <= 0) continue;
    ws += w; occ += w * hz[k];
  }
  let o = ws > 0 ? occ / ws : 0;
  if (o > AO.roof) { // under a roof (a tunnel, a cave, a deck): the field rises over the point and all round it. Keep it soft and readable
    const { h, nx, nz, x0, z0, res } = field, px = p[0] + ox, pz = p[2] + oz, top = p[1] + 1.2;
    let cover = 0;
    for (const [dx, dz] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) {
      const i = Math.round((px + dx - x0) / res), j = Math.round((pz + dz - z0) / res);
      if (i >= 0 && j >= 0 && i < nx && j < nz && h[j * nx + i] > top) cover++;
    }
    if (cover >= 4) o = AO.roof;
  }
  let ao = 1 - AO.strength * o;
  if (upright && hl > 0) { // an upright face: darker toward the surface in front of its foot
    const f = field.at(p[0] + ox, p[2] + oz);
    if (f > tooFar) { const dy = p[1] - f; if (dy > -0.1 && dy < AO.foot) ao *= AO.footMin + (1 - AO.footMin) * Math.max(0, dy) / AO.foot; }
  }
  if (ny < -0.5) ao *= AO.under;
  return Math.max(AO.min, Math.min(1, ao));
}

/** Darkens the vertex colours of geo (kit format) by their occlusion over the field (in place; alpha untouched), vertices v0 .. v1. Returns geo. */
export function bakeAO(geo, field, cache = new Map(), v0 = 0, v1 = Infinity) {
  const P = geo.positions, N = geo.normals, C = geo.colors, nv = Math.min(P.length / 3, v1), p = [0, 0, 0], n = [0, 0, 0];
  const big = bigTriVerts(geo);
  for (let v = v0; v < nv; v++) {
    if (big.has(v)) continue; // a corner of a big triangle (a tier top's fan): its AO would smudge the whole face
    p[0] = P[v * 3]; p[1] = P[v * 3 + 1]; p[2] = P[v * 3 + 2]; n[0] = N[v * 3]; n[1] = N[v * 3 + 1]; n[2] = N[v * 3 + 2];
    const k = aoAt(field, p, n, cache);
    if (k < 1) { C[v * 4] *= k; C[v * 4 + 1] *= k; C[v * 4 + 2] *= k; }
  }
  return geo;
}
// The corners of the triangles bigger than AO.bigTri m2 (cached on the geometry for the chunked passes).
function bigTriVerts(geo) {
  if (geo._aoBig && geo._aoBig.n === geo.indices.length) return geo._aoBig.set;
  const P = geo.positions, I = geo.indices, set = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 > AO.bigTri) { set.add(I[t]); set.add(I[t + 1]); set.add(I[t + 2]); }
  }
  Object.defineProperty(geo, "_aoBig", { value: { n: I.length, set }, enumerable: false, configurable: true });
  return set;
}
/** A copy of geo's colours (bakeAO works on the copy given to the mesh: the geometry keeps its palette colours). */
export const withOwnColours = (geo) => ({ ...geo, colors: geo.colors.slice() });

/**
 * Contact blobs: for each spot { x, z } a soft dark disc on the drawn ground (field.ground) round the prop standing there. Its footprint
 * radius is found in the field (how far the prop rises over the ground round the spot, up to 2.5 m); a spot where nothing stands, or on no
 * drawn ground, gets none. Written into dst (kit format, opaque material). Returns the number of blobs.
 */
export function contactBlobs(dst, field, spots) {
  let n = 0;
  for (const s of spots) {
    const g0 = field.ground(s.x, s.z);
    if (!g0) continue;
    const top = field.at(s.x, s.z);
    if (top < g0.y + 0.25) continue; // nothing stands there
    let r = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4; let rr = 2.6;
      for (let d = 0.15; d <= 2.5; d += 0.15) { const q = field.ground(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d), hh = field.at(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d); if (q && hh < q.y + 0.08) { rr = d; break; } }
      r += rr / 8;
    }
    if (r > 2.4) continue; // a wide body (a cliff, a tower): its own foot AO does it
    const R0 = Math.max(0.15, r * 0.85), R1 = r + AO.blobRim, seg = AO.blobSeg;
    const ring = (R) => Array.from({ length: seg }, (_, k) => { const a = (k * 2 * Math.PI) / seg, x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R, q = field.ground(x, z); return q ? { p: [x, q.y + AO.blobY, z], c: q.c } : null; });
    const inner = ring(R0), outer = ring(R1);
    if (inner.some((q) => !q) || outer.some((q) => !q)) continue; // off the drawn ground somewhere (a bank, a deck)
    const vtx = (q, k) => { dst.positions.push(q.p[0], q.p[1], q.p[2]); dst.normals.push(0, 1, 0); dst.colors.push(q.c[0] * k, q.c[1] * k, q.c[2] * k, 1); if (dst.uvs) dst.uvs.push(0.5, 0.15); return dst.positions.length / 3 - 1; };
    const cq = { p: [s.x, g0.y + AO.blobY, s.z], c: g0.c }, ci = vtx(cq, AO.blob);
    for (let k = 0; k < seg; k++) {
      const k2 = (k + 1) % seg;
      const a = vtx(inner[k], AO.blob), b = vtx(inner[k2], AO.blob), c = vtx(outer[k], 1), d = vtx(outer[k2], 1);
      face(dst, ci, a, b); face(dst, a, c, d); face(dst, a, d, b);
      if (dst.counts) dst.counts.blob = (dst.counts.blob || 0) + 3;
    }
    n++;
  }
  return n;
}

// One up-facing triangle in the kit's winding (kit.js tri: the stored corners' (p1 - p0) x (p2 - p0) points away from the normal).
function face(g, i0, i1, i2) {
  const P = g.positions, ux = P[i1 * 3] - P[i0 * 3], uz = P[i1 * 3 + 2] - P[i0 * 3 + 2], vx = P[i2 * 3] - P[i0 * 3], vz = P[i2 * 3 + 2] - P[i0 * 3 + 2];
  if (uz * vx - ux * vz > 0) g.indices.push(i0, i2, i1); else g.indices.push(i0, i1, i2);
}

/** A grid mask of the ground near a rail ([{ x, z }]): true within R metres (cells of `cell` m). */
export function nearMask(rail, R = 14, cell = 4) {
  const set = new Set(), k = Math.ceil(R / cell) + 1;
  for (let i = 0; i < rail.length; i++) {
    const p = rail[i], q = rail[Math.min(rail.length - 1, i + 1)], L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(L / cell));
    for (let s = 0; s < n; s++) {
      const x = p.x + ((q.x - p.x) * s) / n, z = p.z + ((q.z - p.z) * s) / n, ci = Math.floor(x / cell), cj = Math.floor(z / cell);
      for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
        const cx = (ci + a + 0.5) * cell, cz = (cj + b + 0.5) * cell;
        if (Math.hypot(cx - x, cz - z) <= R + cell * 0.71) set.add(`${ci + a},${cj + b}`);
      }
    }
  }
  return { has: (x, z) => set.has(`${Math.floor(x / cell)},${Math.floor(z / cell)}`), size: set.size };
}

/**
 * The triangles of geos whose trace (kit.js TRACE) is one of `kinds` (a Set), optionally only those whose centre is near (near.has(x, z))
 * and not over a roof: `roofs` (a Set of kinds, e.g. the cliffs' tunnels) marks 1 m cells, and no caster over them is kept (the roof does
 * not cast, so a prop on top would throw its shadow through it onto the tunnel floor).
 */
export function castGeo(geos, kinds, near = null, roofs = null) {
  const out = { positions: [], normals: [], indices: [], tris: 0 };
  const roof = new Set();
  if (roofs && roofs.size) for (const g of geos) {
    if (!g || !g.trace) continue;
    const P = g.positions, I = g.indices;
    for (let t = 0; t < I.length; t += 3) {
      if (!roofs.has(g.trace[t / 3])) continue;
      const xs = [P[I[t] * 3], P[I[t + 1] * 3], P[I[t + 2] * 3]], zs = [P[I[t] * 3 + 2], P[I[t + 1] * 3 + 2], P[I[t + 2] * 3 + 2]];
      for (let i = Math.floor(Math.min(...xs)); i <= Math.floor(Math.max(...xs)); i++) for (let j = Math.floor(Math.min(...zs)); j <= Math.floor(Math.max(...zs)); j++) roof.add(i * 100003 + j);
    }
  }
  for (const g of geos) {
    if (!g || !g.trace) continue;
    const P = g.positions, N = g.normals, I = g.indices;
    for (let t = 0; t < I.length; t += 3) {
      if (!kinds.has(g.trace[t / 3])) continue;
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const mx = (P[a] + P[b] + P[c]) / 3, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      if (near && !near.has(mx, mz)) continue;
      if (roof.size && roof.has(Math.floor(mx) * 100003 + Math.floor(mz))) continue;
      const k = out.positions.length / 3;
      for (const v of [a, b, c]) { out.positions.push(P[v], P[v + 1], P[v + 2]); out.normals.push(N[v], N[v + 1], N[v + 2]); }
      out.indices.push(k, k + 1, k + 2);
      out.tris++;
    }
  }
  return out;
}
/** Cuts a caster geometry into square tiles of `tile` m (by triangle centre): [{ geo, x, z }]. */
export function splitGeo(geo, tile) {
  const tiles = new Map(), P = geo.positions, N = geo.normals, I = geo.indices;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const key = `${Math.floor((P[a] + P[b] + P[c]) / 3 / tile)},${Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / tile)}`;
    if (!tiles.has(key)) tiles.set(key, { positions: [], normals: [], indices: [], tris: 0 });
    const o = tiles.get(key), k = o.positions.length / 3;
    for (const v of [a, b, c]) { o.positions.push(P[v], P[v + 1], P[v + 2]); o.normals.push(N[v], N[v + 1], N[v + 2]); }
    o.indices.push(k, k + 1, k + 2); o.tris++;
  }
  return [...tiles.entries()].map(([key, geo2]) => { const [i, j] = key.split(",").map(Number); return { geo: geo2, x: (i + 0.5) * tile, z: (j + 0.5) * tile }; });
}

/**
 * The whole AO pass of one look area as a generator (yields between small steps, returns { field, blobs }): the field of fieldGeos, then
 * bakeAO over every geo of bakeGeos (in chunks of `chunk` vertices), then the contact blobs of `spots` into blobDst. Run it at once
 * (runSteps) where the area must look right on its first frame, or a few steps a frame (spokeDecor.js: cells built far ahead).
 */
export function* aoSteps(fieldGeos, bakeGeos, { box = null, spots = null, blobDst = null, chunk = 2500 } = {}) {
  const field = yield* aoFieldSteps(fieldGeos, box);
  yield;
  const cache = new Map();
  for (const g of bakeGeos) {
    const nv = g.positions.length / 3;
    for (let v = 0; v < nv; v += chunk) { bakeAO(g, field, cache, v, v + chunk); yield; }
  }
  const blobs = spots && blobDst ? contactBlobs(blobDst, field, spots) : 0;
  return { field, blobs };
}
/** Runs a generator to its end; returns its value. */
export function runSteps(it) { for (;;) { const r = it.next(); if (r.done) return r.value; } }

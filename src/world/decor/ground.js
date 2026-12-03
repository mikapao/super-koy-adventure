// Forest floor (T31b): one continuous low-poly ground under and beside the whole path, so the trail reads as a
// raised path through a deep forest instead of a strip floating in the sky. Pure (no Babylon, no DOM).
//
//   createGroundField({ rail, pieces, killY }) -> { height(x, z), cellChunk(i, j, size), total }
//     height(x, z) -> { h, kind } or null beyond the band (GROUND.BAND m from the rail)
//       kind "bank" (rising to meet a floor edge), "floor" (forest floor), "ravine" (under a gap of the path)
//   bakeGround(field, chunkIndex, chunkSize, fogHex) -> { p, n, c } (flat-shaded triangles, world space)
//
// Shape, measured from the nearest rail point (rail height y, distance d):
//   - forest floor GROUND.FLOOR_DROP below the rail, soft value-noise bumps, rising a little far out (hides the horizon)
//   - banks: every walkable floor/ramp footprint pulls the ground up to EDGE_DROP below its top at its edge,
//     sloping down BANK_SLOPE per metre, so the path's box sides (its underside) are hidden
//   - the ground always stays at least EDGE_DROP below every nearby floor top (it never pokes through a walkable floor)
//   - where the nearest rail point has no floor under it (a gap / pit / moving-platform crossing) the ground drops
//     into a deep misty ravine, below killY, so a fall still looks like a fall and nothing visible "catches" Mikoy.
// The ground is visual only: no collision, not pickable.
// Each grid cell belongs to exactly one chunk (the chunk of the rail point nearest its centre), and heights are a
// pure function of the vertex position, so neighbouring chunks meet without seams or overlaps.
import { tri, rgb, mix, geo } from "./models.js";

export const GROUND = {
  CELL: 3,          // grid cell (m)
  BAND: 52,         // ground reaches this far from the rail (m)
  EDGE_DROP: 0.3,   // ground at a floor edge sits this far below the floor top (m)
  BANK_SLOPE: 0.55, // bank fall per metre away from the floor edge
  CLAMP_SLOPE: 1.5, // near a floor the ground stays below top - EDGE_DROP + CLAMP_SLOPE * distance
  FLOOR_DROP: 2.4,  // forest floor below the rail (m)
  REACH: 8,         // floors further than this do not shape the ground (m)
  RAVINE: 12,       // ravine bottom below the rail (m), and at least 4 m below killY
  RAVINE_NEAR: 6, RAVINE_FAR: 16, // the ravine is full depth within RAVINE_NEAR of the rail, gone at RAVINE_FAR
};

export const GROUND_COLORS = {
  bank: "#5cd08c", bankDark: "#46bf80", floor: ["#3fb27a", "#4cc47e", "#37a676"], floorFar: "#3a9f7e",
  ravineWall: "#3f8f8c", ravineDeep: "#2b6e74",
};

const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z, step) {
  const fx = x / step, fz = z / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Grid of buckets: put(bbox, value) registers a value in every cell its bbox (grown by `reach`) touches.
function buckets(cell, reach) {
  const grid = new Map();
  return {
    put(x0, z0, x1, z1, v) {
      for (let i = Math.floor((x0 - reach) / cell); i <= Math.floor((x1 + reach) / cell); i++)
        for (let j = Math.floor((z0 - reach) / cell); j <= Math.floor((z1 + reach) / cell); j++) {
          const k = i + "," + j;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(v);
        }
    },
    get: (x, z) => grid.get(Math.floor(x / cell) + "," + Math.floor(z / cell)) || [],
  };
}

// Walkable footprint -> { dist(x, z) (0 inside), top(x, z), inside(x, z) }.
function footprint(p) {
  if (p.type === "ramp") {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
    if (!(len > 0)) return null;
    const ux = dx / len, uz = dz / len, hw = p.w / 2;
    const local = (x, z) => { const ox = x - p.from.x, oz = z - p.from.z; return [ox * ux + oz * uz, oz * ux - ox * uz]; };
    return {
      bbox: [Math.min(p.from.x, p.to.x) - hw, Math.min(p.from.z, p.to.z) - hw, Math.max(p.from.x, p.to.x) + hw, Math.max(p.from.z, p.to.z) + hw],
      dist(x, z) { const [a, t] = local(x, z); const ea = Math.max(0, -a, a - len), et = Math.max(0, Math.abs(t) - hw); return Math.hypot(ea, et); },
      top(x, z) { const a = Math.max(0, Math.min(len, local(x, z)[0])); return p.from.y + ((p.to.y - p.from.y) * a) / len; },
    };
  }
  if (!(p.w > 0 && p.d > 0)) return null;
  const hw = p.w / 2, hd = p.d / 2, top = p.y + (p.h || 0) / 2;
  return {
    bbox: [p.x - hw, p.z - hd, p.x + hw, p.z + hd],
    dist(x, z) { return Math.hypot(Math.max(0, Math.abs(x - p.x) - hw), Math.max(0, Math.abs(z - p.z) - hd)); },
    top: () => top,
  };
}

export function createGroundField({ rail = [], pieces = [], killY = -8 } = {}) {
  const G = GROUND;
  // rail segments in x/z with heights, bucketed so the nearest rail point within the band is found quickly
  const segs = [];
  let total = 0;
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ ax: a[0], ay: a[1] || 0, az: a[2], by: b[1] || 0, dx: dx / len, dz: dz / len, len, start: total, first: segs.length === 0 });
    total += len;
  }
  if (segs.length) segs[segs.length - 1].last = true;
  const railGrid = buckets(16, G.BAND + G.CELL * 2);
  for (const s of segs) railGrid.put(Math.min(s.ax, s.ax + s.dx * s.len), Math.min(s.az, s.az + s.dz * s.len), Math.max(s.ax, s.ax + s.dx * s.len), Math.max(s.az, s.az + s.dz * s.len), s);

  const feet = buckets(16, G.REACH);
  for (const p of pieces || []) {
    if (p.wall || p.barrier || p.seam) continue; // walls, invisible barriers and seams are not ground
    const f = footprint(p);
    if (f) feet.put(f.bbox[0], f.bbox[1], f.bbox[2], f.bbox[3], f);
  }

  // nearest rail point (x/z) -> { d, t, y, x, z }
  function nearest(x, z) {
    let best = null;
    for (const s of railGrid.get(x, z)) {
      const u = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz));
      const cx = s.ax + s.dx * u, cz = s.az + s.dz * u, d = Math.hypot(x - cx, z - cz);
      if (!best || d < best.d) best = { d, t: s.start + u, y: s.ay + (s.by - s.ay) * (u / s.len), x: cx, z: cz };
    }
    return best;
  }
  const supported = (x, z) => feet.get(x, z).some((f) => f.dist(x, z) < 0.05);

  function height(x, z) {
    const r = nearest(x, z);
    if (!r || r.d > G.BAND + G.CELL * 2) return null;
    // forest floor: soft bumps, rising gently far from the path
    const bump = (vnoise(x, z, 9) - 0.5) * 0.7 + (vnoise(x + 101, z - 57, 23) - 0.5) * 0.9;
    let h = r.y - G.FLOOR_DROP + bump + Math.max(0, r.d - 22) * 0.06;
    let kind = "floor";
    const near = feet.get(x, z);
    let bank = -Infinity;
    for (const f of near) {
      const e = f.dist(x, z);
      if (e > G.REACH) continue;
      bank = Math.max(bank, f.top(x, z) - G.EDGE_DROP - G.BANK_SLOPE * e);
    }
    if (bank > h) { h = bank; kind = "bank"; }
    // a gap of the path: the nearest rail point has no floor under it -> deep ravine
    if (!supported(r.x, r.z)) {
      const g = 1 - smooth(G.RAVINE_NEAR, G.RAVINE_FAR, r.d);
      if (g > 0) {
        const bottom = Math.min(r.y - G.RAVINE, killY - 4);
        h = h + (bottom - h) * g;
        if (g > 0.15) kind = "ravine";
      }
    }
    for (const f of near) { // never above a nearby floor
      const e = f.dist(x, z);
      if (e <= G.REACH) h = Math.min(h, f.top(x, z) - G.EDGE_DROP + G.CLAMP_SLOPE * e);
    }
    return { h, kind, y: r.y, d: r.d, t: r.t };
  }

  // The chunk a grid cell belongs to (rail distance of its centre), or -1 beyond the band.
  function cellChunk(i, j, size) {
    const r = nearest((i + 0.5) * G.CELL, (j + 0.5) * G.CELL);
    if (!r || r.d > G.BAND) return -1;
    return Math.max(0, Math.floor(r.t / size));
  }

  // Bounding box (x0, z0, x1, z1) of the rail between t0 and t1.
  function railBox(t0, t1) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const s of segs) {
      if (s.start > t1 || s.start + s.len < t0) continue;
      const u0 = Math.max(0, t0 - s.start), u1 = Math.min(s.len, t1 - s.start);
      for (const u of [u0, u1]) {
        const px = s.ax + s.dx * u, pz = s.az + s.dz * u;
        x0 = Math.min(x0, px); z0 = Math.min(z0, pz); x1 = Math.max(x1, px); z1 = Math.max(z1, pz);
      }
    }
    return x0 <= x1 ? [x0, z0, x1, z1] : null;
  }

  return { height, cellChunk, railBox, total, ok: segs.length > 0 };
}

const C = GROUND_COLORS;
// Colour of a ground triangle from its three corner samples.
function groundColor(v, fog) {
  const kinds = v.map((s) => s.kind);
  const hMin = Math.min(v[0].h, v[1].h, v[2].h), y = (v[0].y + v[1].y + v[2].y) / 3;
  if (kinds.includes("ravine")) {
    const depth = Math.max(0, Math.min(1, (y - GROUND.FLOOR_DROP - hMin) / (GROUND.RAVINE - GROUND.FLOOR_DROP)));
    return mix(mix(rgb(C.ravineWall), rgb(C.ravineDeep), depth), rgb(fog), 0.25 + 0.4 * depth); // dark, misty
  }
  const cx = (v[0].x + v[1].x + v[2].x) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3, n = h2(Math.floor(cx * 1.3), Math.floor(cz * 1.3));
  if (kinds.every((k) => k === "bank")) return rgb(n < 0.5 ? C.bank : C.bankDark);
  const d = (v[0].d + v[1].d + v[2].d) / 3;
  const base = rgb(C.floor[Math.floor(n * 3) % 3]);
  return mix(base, rgb(C.floorFar), smooth(18, 50, d) * 0.7);
}

// Pure. Ground triangles of one chunk (cells whose centre's nearest rail point lies in [index*size, (index+1)*size)).
export function bakeGround(field, index, size, fog = "#c9ffdc") {
  const g = geo();
  if (!field.ok) return g;
  const box = field.railBox(index * size, (index + 1) * size);
  if (!box) return g;
  const S = GROUND.CELL, R = GROUND.BAND + S;
  const i0 = Math.floor((box[0] - R) / S), i1 = Math.floor((box[2] + R) / S);
  const j0 = Math.floor((box[1] - R) / S), j1 = Math.floor((box[3] + R) / S);
  const cache = new Map();
  const vert = (i, j) => {
    const k = i + "," + j;
    if (!cache.has(k)) {
      const x = i * S, z = j * S, s = field.height(x, z);
      cache.set(k, s ? { ...s, x, z } : null);
    }
    return cache.get(k);
  };
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      if (field.cellChunk(i, j, size) !== index) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      if (!a || !b || !c || !d) continue;
      const P = (s) => [s.x, s.h, s.z];
      const quads = h2(i, j) < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const q of quads) tri(g, P(q[0]), P(q[1]), P(q[2]), groundColor(q, fog), [0, 1, 0]);
    }
  }
  return g;
}

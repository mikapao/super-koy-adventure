// Pure seeded scatter for the forest decor (T31). No Babylon, no DOM, so it runs in Node tests.
//
//   scatterDecor({ rail, pieces, seed, density, stageId }) -> { items, total }
//     rail   = [[x, y, z], ...] (as logic/rail.js); pieces = stage pieces (floor/ramp footprints are kept clear)
//     seed   = number (default 1; mixed with stageId), density = 1 normal, 0.5 sparse, 2 dense (0 = nothing)
//   items: { kind, variant, x, y, z, yaw, scale, t, glow?, deep?, r?, seed? }
//     kind "knoll" (mossy ground of a grove or glade: r = radius, y = its top), "tree" (glow = glowing tips,
//     deep = trunk runs down into the mist, no knoll), "mushrooms" (a glowing cluster), "flower" (one crystal flower)
//     t = rail distance of the grove the item belongs to (a whole grove streams with one chunk)
//   decorByChunk(items, size) -> Map(chunk index -> items)
//
// Natural, not in rows: along each side of the path a slowly varying "forest-ness" (smooth value noise) makes dense
// groves and open glades; groves fall at random spacing, at random distances (near the edge, mid, far background),
// each tree with its own spot, turn, size and species; mushrooms cluster at tree feet and in the shade; flowers grow
// in small patches, mostly in glades. Nothing is placed on or near walkable floor (same test as logic/animals.js isOnPath), and
// tree canopies never reach over the path, so nothing stands between the camera and Mikoy.
import { mulberry32 } from "../../logic/animals.js";

export const PATH_HALF = 3;       // half width of a standard path (m)
export const KNOLL_GAP = 1.5;     // free gap between the path edge and a knoll (m)
export const KNOLL_DROP = 1.0;    // knoll tops sit this far below the path (m), so they never read as path
export const TREE_GAP = 2.2;      // minimum distance between two trunks, times their scale (m)
export const END_ALONG = 20, END_BACK = 26, END_SIDE = 30; // T77: end-cap forest: m along the last stretch, behind the end, sideways
export const CANOPY = [2.7, 2.5, 3.4]; // canopy radius of tree variants 0-2 at scale 1 (m)

const strHash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

export function railSampler(rail) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ a, b, dx: dx / len, dz: dz / len, len, start: acc });
    acc += len;
  }
  // Point, height and left normal at arc length t.
  const at = (t) => {
    let s = segs[segs.length - 1];
    for (const q of segs) if (t <= q.start + q.len) { s = q; break; }
    const u = Math.max(0, Math.min(1, (t - s.start) / s.len));
    return { x: s.a[0] + (s.b[0] - s.a[0]) * u, y: (s.a[1] || 0) + ((s.b[1] || 0) - (s.a[1] || 0)) * u, z: s.a[2] + (s.b[2] - s.a[2]) * u, nx: -s.dz, nz: s.dx };
  };
  return { at, total: acc, ok: segs.length > 0 };
}

// Same test as logic/animals.js isOnPath (within `clearance` of the rail line, or within `margin` of a floor/ramp
// footprint), with rail segments and pieces bucketed in a grid so long stages scatter fast. Reach must be <= REACH.
// T35: also the v2 pieces: ribbons (within half width + margin of the centre line, so side paths and wide clearings
// stay clear), stepping-stone discs and oriented boxes (stairs). Wall boxes are kept clear too (stair side walls).
const REACH = 20, CELL = 20;
export function pathTest(rail, pieces) {
  const grid = new Map();
  const put = (x0, z0, x1, z1, v) => {
    for (let i = Math.floor((x0 - REACH) / CELL); i <= Math.floor((x1 + REACH) / CELL); i++)
      for (let j = Math.floor((z0 - REACH) / CELL); j <= Math.floor((z1 + REACH) / CELL); j++) {
        const k = i + "," + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(v);
      }
  };
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    put(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), { seg: true, ax: a[0], az: a[2], dx: dx / len, dz: dz / len, len });
  }
  for (const p of pieces) {
    if (p.type === "ribbon") {
      const pts = p.points || [];
      const h = (p.width || 0) / 2;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
        if (len < 1e-9) continue;
        put(Math.min(a.x, b.x) - h, Math.min(a.z, b.z) - h, Math.max(a.x, b.x) + h, Math.max(a.z, b.z) + h, { strip: true, ax: a.x, az: a.z, dx: dx / len, dz: dz / len, len, h });
      }
      continue;
    }
    if (p.type === "disc") {
      put(p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r, { disc: true, x: p.x, z: p.z, r: p.r });
      continue;
    }
    if (p.type === "obox") {
      const R = Math.hypot(p.w, p.d) / 2;
      put(p.x - R, p.z - R, p.x + R, p.z + R, { obox: true, x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2, c: Math.cos(p.yaw || 0), s: Math.sin(p.yaw || 0) });
      continue;
    }
    if (p.type === "ramp") {
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      const h = p.w / 2;
      put(Math.min(p.from.x, p.to.x) - h, Math.min(p.from.z, p.to.z) - h, Math.max(p.from.x, p.to.x) + h, Math.max(p.from.z, p.to.z) + h, { ramp: true, fx: p.from.x, fz: p.from.z, ux: dx / len, uz: dz / len, len, h });
    } else if (p.type === "box" || p.w !== undefined) {
      put(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, { box: true, x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2 });
    }
  }
  return (x, z, clearance, margin) => {
    for (const v of grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)) || []) {
      if (v.seg || v.strip) {
        const u = Math.max(0, Math.min(v.len, (x - v.ax) * v.dx + (z - v.az) * v.dz));
        if (Math.hypot(x - v.ax - v.dx * u, z - v.az - v.dz * u) < (v.seg ? clearance : v.h + margin)) return true;
      } else if (v.disc) {
        if (Math.hypot(x - v.x, z - v.z) < v.r + margin) return true;
      } else if (v.obox) {
        const dx = x - v.x, dz = z - v.z, lx = dx * v.c - dz * v.s, lz = dx * v.s + dz * v.c;
        if (Math.abs(lx) < v.hw + margin && Math.abs(lz) < v.hd + margin) return true;
      } else if (v.ramp) {
        const ox = x - v.fx, oz = z - v.fz, a = ox * v.ux + oz * v.uz, t = oz * v.ux - ox * v.uz;
        if (a > -margin && a < v.len + margin && Math.abs(t) < v.h + margin) return true;
      } else if (Math.abs(x - v.x) < v.hw + margin && Math.abs(z - v.z) < v.hd + margin) return true;
    }
    return false;
  };
}

// Smooth 1D value noise 0..1 with knots every `step` metres.
export function noise1(rng, total, step) {
  const knots = Array.from({ length: Math.ceil(total / step) + 2 }, () => rng());
  return (t) => {
    const k = Math.max(0, t / step), i = Math.floor(k), f = k - i, u = f * f * (3 - 2 * f);
    return knots[i] + (knots[i + 1] - knots[i]) * u;
  };
}

export function scatterDecor({ rail = [], pieces = [], seed = 1, density = 1, stageId = "" } = {}) {
  const R = railSampler(rail);
  if (!R.ok || !(density > 0)) return { items: [], total: R.total };
  const rng = mulberry32((strHash(stageId) ^ Math.imul(seed | 0, 2654435761)) >>> 0);
  const solid = (pieces || []).filter((p) => !p.barrier && !p.seam); // invisible pieces are not ground
  const items = [];
  const trunks = new Map(); // spatial hash (4 m cells) of trunks: [x, z, radius]
  const cell = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const trunkFree = (x, z, rad) => {
    const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const [tx, tz, tr] of trunks.get(`${cx + i},${cz + j}`) || []) if (Math.hypot(x - tx, z - tz) < rad + tr) return false;
    }
    return true;
  };
  const onPath = pathTest(rail, solid);
  const clearOf = (x, z, reach) => !onPath(x, z, PATH_HALF + reach, reach);

  // A tree at (x, z) on ground height y, if its trunk has room and its canopy stays off the path.
  function addTree(x, z, y, t, { scale, deep = false }) {
    const variant = Math.floor(rng() * 3), canopy = CANOPY[variant] * scale, rad = (TREE_GAP / 2) * scale;
    if (!clearOf(x, z, canopy) || !trunkFree(x, z, rad)) return null;
    const it = { kind: "tree", variant, x, y, z, yaw: rng() * Math.PI * 2, scale, t, glow: rng() < 0.4, deep };
    items.push(it);
    const k = cell(x, z);
    if (!trunks.has(k)) trunks.set(k, []);
    trunks.get(k).push([x, z, rad]);
    return it;
  }
  const addSmall = (kind, x, z, y, t, scale) => {
    if (!clearOf(x, z, 0.8)) return;
    items.push({ kind, variant: Math.floor(rng() * 3), x, y, z, yaw: rng() * Math.PI * 2, scale, t });
  };
  // A patch of 3-7 crystal flowers around (x, z), staying inside the knoll (radius lim from the knoll centre).
  const flowerPatch = (k, x, z) => {
    const n = 3 + Math.floor(rng() * 5), spread = 0.5 + rng() * 0.7, v = Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * spread, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d;
      if (Math.hypot(fx - k.x, fz - k.z) > k.r * 0.75) continue;
      if (!clearOf(fx, fz, 0.8)) continue;
      // patches mostly share one colour, with the odd neighbour
      items.push({ kind: "flower", variant: rng() < 0.8 ? v : Math.floor(rng() * 3), x: fx, y: k.y, z: fz, yaw: rng() * Math.PI * 2, scale: 0.8 + rng() * 0.6, t: k.t });
    }
  };
  const spotIn = (k, frac) => { const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * k.r * frac; return [k.x + Math.cos(a) * d, k.z + Math.sin(a) * d]; };

  for (const side of [-1, 1]) {
    const forest = noise1(rng, R.total, 22 + rng() * 14); // high = grove, low = glade
    let t = rng() * 6;
    while (t < R.total) {
      const f = forest(t), u = rng();
      const tt = Math.max(0, Math.min(R.total, t + (rng() - 0.5) * 5));
      const p = R.at(tt);
      if (u < 0.14 * (0.5 + f)) {
        // far background: 1-3 big trees rising out of the mist (no knoll)
        const lat = 20 + rng() * 26, n = 1 + Math.floor(rng() * 3);
        for (let i = 0; i < n; i++) {
          const x = p.x + side * p.nx * (lat + (rng() - 0.5) * 8) + (rng() - 0.5) * 8, z = p.z + side * p.nz * (lat + (rng() - 0.5) * 8) + (rng() - 0.5) * 8;
          addTree(x, z, p.y - KNOLL_DROP, tt, { scale: 1.2 + rng() * 0.6, deep: true });
        }
      } else if (f > 0.42) {
        // grove: a knoll near the edge or a bit further out, 1-5 trees, mushrooms at their feet and in the shade
        const r = 3 + rng() * 3.5 + f * 1.5, near = rng() < 0.55;
        const lat = PATH_HALF + KNOLL_GAP + r + (near ? rng() * 2 : 2 + rng() * 12);
        const k = { kind: "knoll", x: p.x + side * p.nx * lat, y: p.y - KNOLL_DROP + rng() * 0.15, z: p.z + side * p.nz * lat, r, yaw: rng() * 6.283, seed: Math.floor(rng() * 1e6), t: tt, variant: 0, scale: 1 };
        if (clearOf(k.x, k.z, KNOLL_GAP + r)) {
          items.push(k);
          const want = 1 + Math.floor(rng() * (2 + f * 4));
          for (let i = 0, tries = 0; i < want && tries < want * 4; tries++) {
            const [x, z] = spotIn(k, 0.6);
            const tree = addTree(x, z, k.y, tt, { scale: 0.75 + rng() * 0.6 });
            if (!tree) continue;
            i++;
            if (rng() < 0.6) { // mushrooms at the tree's feet
              const a = rng() * Math.PI * 2, d = 0.65 * tree.scale + 0.3;
              addSmall("mushrooms", x + Math.cos(a) * d, z + Math.sin(a) * d, k.y, tt, 0.7 + rng() * 0.6);
            }
          }
          for (let i = Math.floor(rng() * 2.5); i > 0; i--) { const [x, z] = spotIn(k, 0.7); addSmall("mushrooms", x, z, k.y, tt, 0.6 + rng() * 0.5); }
          if (rng() < 0.35) { const [x, z] = spotIn(k, 0.6); flowerPatch(k, x, z); }
        }
      } else {
        // glade: a small open knoll with flower patches, maybe one tree or a mushroom ring
        const r = 2 + rng() * 2, lat = PATH_HALF + KNOLL_GAP + r + rng() * 6;
        const k = { kind: "knoll", x: p.x + side * p.nx * lat, y: p.y - KNOLL_DROP + rng() * 0.15, z: p.z + side * p.nz * lat, r, yaw: rng() * 6.283, seed: Math.floor(rng() * 1e6), t: tt, variant: 0, scale: 1 };
        if (clearOf(k.x, k.z, KNOLL_GAP + r)) {
          items.push(k);
          for (let i = 1 + Math.floor(rng() * 2.5); i > 0; i--) { const [x, z] = spotIn(k, 0.5); flowerPatch(k, x, z); }
          if (rng() < 0.3) { const [x, z] = spotIn(k, 0.4); addTree(x, z, k.y, tt, { scale: 0.7 + rng() * 0.4 }); }
          if (rng() < 0.4) { const [x, z] = spotIn(k, 0.6); addSmall("mushrooms", x, z, k.y, tt, 0.6 + rng() * 0.5); }
        }
      }
      // spacing: short inside groves, long across glades, all scaled by density
      t += (f > 0.42 ? 3 + rng() * 8 : 8 + rng() * 14) / density;
    }
  }
  // T77: close the path end. A dense, several-rows-deep forest behind the end of the rail (the gate side) and along the last
  // END_ALONG m of both sides: groves (knoll + trees + mushrooms) placed by rejection sampling, never on or near the path
  // (same clearOf test as above), so the view past the gate is forest. Returned as `cap` (separate from `items`, which splitLayers
  // splits by distance): decor/index.js keeps them full 3D out to END_BACK m. Generated after the loops, so `items` is unchanged.
  const mainCount = items.length;
  {
    const pe = R.at(R.total), tx = pe.nz, tz = -pe.nx;
    const placed = [];
    const want = Math.round(30 * Math.min(2, density)), maxTries = want * 20;
    for (let n = 0, tries = 0; n < want && tries < maxTries; tries++) {
      // two thirds of the groves straight behind the end (the view past the gate), the rest also along the last stretch
      const behind = rng() < 0.67;
      const a = behind ? 6 + rng() * (END_BACK - 6) : -END_ALONG + rng() * (END_ALONG + END_BACK);
      const l = (rng() * 2 - 1) * (behind ? 22 : END_SIDE);
      const x = pe.x + tx * a + pe.nx * l, z = pe.z + tz * a + pe.nz * l;
      const r = 2.6 + rng() * 2;
      if (a > 0 && a < 7 + r) continue; // keep the first rows a little way back from the pad end
      if (!clearOf(x, z, KNOLL_GAP + r)) continue;
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.9)) continue;
      const k = { kind: "knoll", x, y: pe.y - KNOLL_DROP + rng() * 0.15, z, r, yaw: rng() * 6.283, seed: Math.floor(rng() * 1e6), t: R.total, variant: 0, scale: 1 };
      items.push(k); placed.push(k); n++;
      const trees = 2 + Math.floor(rng() * 3);
      for (let i = 0, ts = 0; i < trees && ts < trees * 5; ts++) {
        const ang = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r * 0.6;
        const tree = addTree(x + Math.cos(ang) * d, z + Math.sin(ang) * d, k.y, R.total, { scale: 0.85 + rng() * 0.7 });
        if (!tree) continue;
        i++;
        if (rng() < 0.6) {
          const am = rng() * Math.PI * 2, dm = 0.65 * tree.scale + 0.3;
          addSmall("mushrooms", tree.x + Math.cos(am) * dm, tree.z + Math.sin(am) * dm, k.y, R.total, 0.7 + rng() * 0.6);
        }
      }
    }
  }
  const cap = items.splice(mainCount); // kept apart: decor/index.js adds them to the 3D list whatever their distance
  return { items, total: R.total, cap };
}

export function decorByChunk(items, size) {
  const out = new Map();
  for (const it of items) {
    const i = Math.max(0, Math.floor(it.t / size));
    if (!out.has(i)) out.set(i, []);
    out.get(i).push(it);
  }
  return out;
}

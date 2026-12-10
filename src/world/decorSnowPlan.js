// T108: pure code (no Babylon, no DOM): the biomes of the Snow Mountain rail stage. Reuses the village geometry (pines, boulders,
// snowdrifts, fences, grass tufts) and lays it beside the path by section:
//   0 frozen lake    low rocks, snowdrifts, dry reeds (tufts) along the shore
//   1 cliff climb    big rock walls close to the path, a few pines
//   2 pine descent   dense pine forest on both sides
//   3 chasm bridges  rocky chasm edges (tall rocks) and wooden fences
//   4 ice cave       tall rock walls close on both sides
// plus the "snow bank" shoulder under every path ribbon (so nothing floats): a snow strip that falls away from the path edge.
// snowDecorPlan({ pieces, rail, checkpoints, seed }) -> { cells: Map("cx,cz" -> { items, strips }), tris estimate, biomeAt(t) }
// buildCell(cell) -> { opaque, snow, rock, wood, lake } buffers (T109: lake = the frozen lake plate, with uvs) ({ positions, normals, colors, indices }), rock and wood with `uvs`.
import { rng, hex, noise2 } from "./village/terrainGeo.js";
import { treeGeometry } from "./village/treeGeo.js";
import { addBoulder, addFence, addTuft } from "./village/groundGeo.js";
import { addMound, newAcc, addBench, ctxFor, box, prism } from "./village/propsGeo.js";
import { rockUVs } from "./village/rockTex.js";
import { woodUVs } from "./village/woodTex.js";
import { closestOnRail } from "../logic/rail.js";
import { ICE_SHEET_M } from "./village/rockTex.js";

export const CELL = 120; // metres: decor is built per cell near Mikoy
export const BIOMES = ["lake", "cliff", "forest", "chasm", "cave"];
const SAMPLE = 3; // metres between ribbon samples
const SNOW = hex("#B8CBE6"), SNOW_SHADE = hex("#8EA6CC");
const BANK = [[-0.6, -0.3], [1.4, -0.8], [4, -2.1], [11, -5.4]]; // [metres beyond the path edge, height under the path]
// T110: the cliff climb has its own shoulder profiles (same 4 knots): the wall side rises like a rock face, the drop side falls away steeply
const WALL = [[-0.6, -0.3], [1, 0.3], [3, 2.2], [8, 7]];
const DROP = [[-0.6, -0.3], [0.9, -0.6], [3, -6], [10, -14]];
const profY = (prof, d) => {
  if (d <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (d <= prof[i][0]) { const [d0, y0] = prof[i - 1], [d1, y1] = prof[i]; return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0); }
  return prof[prof.length - 1][1];
};
export const bankY = (d) => profY(BANK, d);
// the shoulder profile of ribbon sample p on side (-1 left, 1 right): p.wall = the cliff wall side of a climb ledge (0 / undefined = a normal bank)
const profileOf = (p, side) => (!p.wall ? BANK : side === p.wall ? WALL : DROP);
// T109: the frozen lake beside the first section. Bank profile on the lake side (blended in by the lake weight lw, 0 = the normal bank).
const LAKE_BANK = [[-0.6, -0.3], [1.4, -0.5], [4, -0.85], [7, -1.0]];
export const LAKE_DY = -1.0;     // the ice surface lies this far under the path (the lake bank reaches it 7 m beyond the path edge)
const lakeBankY = (d) => {
  if (d <= LAKE_BANK[0][0]) return LAKE_BANK[0][1];
  for (let i = 1; i < LAKE_BANK.length; i++) if (d <= LAKE_BANK[i][0]) { const [d0, y0] = LAKE_BANK[i - 1], [d1, y1] = LAKE_BANK[i]; return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0); }
  return LAKE_DY;
};
export const bankYLake = (d, lw) => (lw > 0 ? bankY(d) + (lakeBankY(d) - bankY(d)) * lw : bankY(d)); // d beyond the path edge, lw 0..1
// Lake cross-section rings, metres from the path centre line (outward, to the right): the plate and the far shore. [offset, height rel. to the path]
const LAKE_RINGS = [[13, LAKE_DY], [30, LAKE_DY], [60, LAKE_DY], [90, LAKE_DY], [100, -0.4], [118, 3.2], [145, -4]];
const LAKE_PLATE = 3; // rings 0..3 are the ice plate (quads 0..2); the rest is the far shore (snow)
const sm01 = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
const lakeWeight = (t, cut) => sm01((t + 8) / 26) * sm01((cut - t) / 70);
const cellKey = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

// Samples of a ribbon piece every ~SAMPLE metres: { x, y, z, tx, tz, half }.
export function sampleRibbon(rb) {
  const out = [], P = rb.points, E = rb.elev, half = rb.width / 2, wall = rb.wallSide === "left" ? -1 : rb.wallSide === "right" ? 1 : 0;
  let next = 0, run = 0; // next = distance along the ribbon of the next sample
  for (let i = 1; i < P.length; i++) {
    const dx = P[i].x - P[i - 1].x, dz = P[i].z - P[i - 1].z, len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const tx = dx / len, tz = dz / len;
    while (next <= run + len) {
      const f = (next - run) / len;
      out.push({ x: P[i - 1].x + dx * f, y: E[i - 1] + (E[i] - E[i - 1]) * f, z: P[i - 1].z + dz * f, tx, tz, half, wall });
      next += SAMPLE;
    }
    run += len;
  }
  const e = P.length - 1;
  if (e > 0) { const dx = P[e].x - P[e - 1].x, dz = P[e].z - P[e - 1].z, l = Math.hypot(dx, dz) || 1; out.push({ x: P[e].x, y: E[e], z: P[e].z, tx: dx / l, tz: dz / l, half, wall }); }
  return out;
}

// The lake: resamples the rail of section 1 (every 3 m, t < cut) and returns the rings of the plate and the far shore as 3D points, plus
// the smoothed centre line S and normals. Pure. Rings are laid from the real path (ring 0, following its wiggle) toward a heavily smoothed
// copy of it (the outer rings), so the far rings stay smooth where the path wiggles tight.
export function lakeRings(rail, cut) {
  const pts = []; // [{ x, y, z, t }]
  let t = 0, next = 0;
  for (let i = 1; i < rail.length && next <= cut; i++) {
    const dx = rail[i][0] - rail[i - 1][0], dz = rail[i][2] - rail[i - 1][2], len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    while (next <= t + len && next <= cut) { const f = (next - t) / len; pts.push({ x: rail[i - 1][0] + dx * f, y: rail[i - 1][1] + (rail[i][1] - rail[i - 1][1]) * f, z: rail[i - 1][2] + dz * f, t: next }); next += 3; }
    t += len;
  }
  const n = pts.length;
  if (n < 4) return null;
  const avg = (k, i) => { let x = 0, z = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) { x += pts[j].x; z += pts[j].z; c++; } return [x / c, z / c]; };
  const near = pts.map((_, i) => avg(1, i)), far = pts.map((_, i) => avg(13, i));
  const nrm = (arr, i) => { const a = arr[Math.max(0, i - 1)], b = arr[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; }; // the path's right
  const rings = LAKE_RINGS.map(() => []);
  for (let i = 0; i < n; i++) {
    const w = lakeWeight(pts[i].t, cut), nn = nrm(near, i), nf = nrm(far, i);
    const r0 = [pts[i].x + nn[0] * (6 + 7 * w), pts[i].z + nn[1] * (6 + 7 * w)];
    LAKE_RINGS.forEach(([d, dy], k) => {
      const a = k === 0 ? 0 : k === 1 ? 0.5 : 1;
      const full = k === 0 ? r0 : [(1 - a) * (pts[i].x + nn[0] * d) + a * (far[i][0] + nf[0] * d), (1 - a) * (pts[i].z + nn[1] * d) + a * (far[i][1] + nf[1] * d)];
      rings[k].push({ x: r0[0] + (full[0] - r0[0]) * w, y: pts[i].y + dy * w, z: r0[1] + (full[1] - r0[1]) * w, w });
    });
  }
  return { rings, n, pts };
}

export function snowDecorPlan({ pieces, rail, checkpoints = [], seed = 5 }) {
  const rnd = rng(seed * 7919 + 13);
  const cuts = checkpoints.slice(0, 4).map((c) => closestOnRail(rail, c).t);
  const biomeAt = (t) => { let b = 0; for (const c of cuts) if (t >= c) b++; return Math.min(4, b); };
  const ribbons = pieces.filter((p) => p.type === "ribbon");
  const occ = new Map(); // grid of every ribbon sample (bridges and nooks too): where nothing may stand
  const G = 16;
  const per = ribbons.map((rb, rid) => ({ rb, rid, s: sampleRibbon(rb).map((p) => ({ ...p, rid })) }));
  for (const { s } of per) for (const p of s) { const k = `${Math.floor(p.x / G)},${Math.floor(p.z / G)}`; (occ.get(k) || occ.set(k, []).get(k)).push(p); }
  const blocked = (x, y, z, r, ownRid = -1) => {
    const cx = Math.floor(x / G), cz = Math.floor(z / G), reach = Math.ceil((r + 9) / G);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      for (const p of occ.get(`${cx + i},${cz + j}`) || []) if (p.rid !== ownRid && Math.abs(p.y - y) < 7 && Math.hypot(p.x - x, p.z - z) < p.half + r + 1.2) return true;
    }
    return false;
  };
  const cells = new Map();
  const cell = (x, z) => { const k = cellKey(x, z); return cells.get(k) || cells.set(k, { items: [], strips: [], lake: [] }).get(k); };
  const cut0 = cuts.length ? cuts[0] : 0;
  let tris = 0;
  const put = (kind, x, y, z, extra = {}) => { cell(x, z).items.push({ kind, x, y, z, ...extra }); };

  // T109: the lake weight of every main-path sample (the right bank sinks to the ice level where the lake lies)
  if (cut0 > 0) for (const { rb, s } of per) if (!rb.side && !rb.bridge) for (const p of s) p.lw = lakeWeight(closestOnRail(rail, p).t, cut0);
  const lake = cut0 > 0 ? lakeRings(rail, cut0) : null;
  if (lake) { // plate quads (rings 0..3), the far shore (rings 3..6, snow) and the things standing on them
    const R = lake.rings;
    for (let i = 0; i + 1 < lake.n; i++) {
      if (R[0][i].w < 0.02 && R[0][i + 1].w < 0.02) continue;
      for (let k = 0; k + 1 < R.length; k++) {
        const a = R[k][i], b = R[k][i + 1], c = R[k + 1][i + 1], d = R[k + 1][i];
        if (Math.abs((c.x - a.x) * (d.z - b.z) - (c.z - a.z) * (d.x - b.x)) < 0.05) continue; // collapsed (the lake's ends)
        cell((a.x + c.x) / 2, (a.z + c.z) / 2).lake.push({ q: [a, b, c, d], shore: k >= LAKE_PLATE });
        tris += 2;
      }
    }
    const lrnd = rng(seed * 104729 + 7);
    for (let i = 0; i < lake.n; i++) {
      const w = R[0][i].w;
      if (w < 0.4) continue;
      const rr = lrnd();
      const at = (k, f = 0) => { const a = R[k][i], b = R[Math.min(R.length - 1, k + 1)][i]; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; };
      let q;
      if (rr < 0.2) { q = at(0, 0.02); put("rock", q.x, q.y, q.z, { r: 0.5 + lrnd() * 0.9, h: 0.4 + lrnd() * 0.6, yaw: lrnd() * 6 }); } // shore rocks at the waterline
      else if (rr < 0.42) { q = at(0, 0.04); put("reeds", q.x, q.y, q.z, {}); } // snowy reeds
      else if (rr < 0.5) { q = at(1, lrnd() * 0.8); put("mound", q.x, q.y, q.z, { w: 3 + lrnd() * 3, d: 2 + lrnd() * 2, h: 0.25 + lrnd() * 0.25, yaw: lrnd() * 6, seed: i }); } // drifts lying on the ice
      else if (rr < 0.53) { q = at(2, lrnd()); put("mound", q.x, q.y, q.z, { w: 4 + lrnd() * 4, d: 3 + lrnd() * 3, h: 0.25 + lrnd() * 0.2, yaw: lrnd() * 6, seed: i + 7 }); }
      if (i % 2 === 0) { // the far shore: pines and boulders on the rise
        const f = lrnd();
        q = at(5, (lrnd() - 0.5) * 0.9);
        if (f < 0.55) put("pine", q.x, q.y, q.z, { scale: 1 + lrnd() * 0.8, turn: lrnd() * 6 });
        else if (f < 0.8) put("rock", q.x, q.y, q.z, { r: 1.2 + lrnd() * 1.8, h: 1.5 + lrnd() * 2.5, yaw: lrnd() * 6 });
      }
    }
  }

  for (const { rb, rid, s } of per) {
    if (!s.length) continue;
    // shoulder strips (no bank under bridges: the chasm stays open)
    if (!rb.bridge) {
      for (let i = 0; i + 1 < s.length; i++) cell(s[i].x, s[i].z).strips.push([s[i], s[i + 1]]);
      tris += (s.length - 1) * 6 * 2;
    }
    if (rb.viewpoint && s.length > 4) { // T110: the lookout ledge: two benches and a flag on the drop side, looking out over the valley
      const m = s[Math.floor(s.length / 2)], w = m.wall || 1, side = -w, nx = m.tz * side, nz = -m.tx * side, off = m.half - 1.6;
      const yaw = Math.atan2(nx, nz); // the bench faces out over the drop
      for (const k of [-1, 1]) { // a bench each side of the flag, along the ledge
        const bx = m.x + nx * off + m.tx * k * 3.2, bz = m.z + nz * off + m.tz * k * 3.2;
        put("bench", bx, m.y, bz, { yaw: yaw + Math.PI });
      }
      put("flag", m.x + nx * off, m.y, m.z + nz * off, { yaw });
    }
    s.forEach((p, i) => {
      const t = closestOnRail(rail, p).t, biome = biomeAt(t);
      for (const side of [-1, 1]) {
        const nx = p.tz * side, nz = -p.tx * side; // the path's left or right
        const prof = profileOf(p, side), isWall = p.wall === side, isDrop = p.wall === -side;
        const at = (d, y0 = p.y) => ({ x: p.x + nx * (p.half + d), z: p.z + nz * (p.half + d), y: y0 + (prof !== BANK ? profY(prof, d) : side === 1 ? bankYLake(d, p.lw || 0) : bankY(d)) });
        const spot = (dMin, dMax, r) => {
          const d0 = Math.max(dMin, r * 0.7 + 1.3), d = Math.min(10.5, d0 + rnd() * (dMax - dMin)), q = at(d);
          return blocked(q.x, q.y, q.z, r * 0.7) ? null : { ...q, d };
        };
        // path edge (instead of hedges and logs): snow bank, edge stones, reeds, painted-wood posts; not on a bridge (its own rails)
        if (!rb.bridge) {
          const er = rnd(), edge = (d, r) => { const q = at(d); return blocked(q.x, q.y, q.z, r, rid) ? null : q; };
          const kindRock = [0.28, 0.6, 0.12, 0.2, 0.55][biome], kindBank = [0.5, 0.2, 0.55, 0.3, 0.1][biome];
          let e;
          if (isDrop) { // T110: the drop side of a climb ledge: low edge stones and short wooden posts, no snow mound
            if (er < 0.42 && i % 2 === 0 && (e = edge(0.5, 0.3))) put("fence", e.x, e.y, e.z, { dx: p.tx * 5, dz: p.tz * 5 });
            else if (er < 0.8 && (e = edge(0.55, 0.35))) put("rock", e.x, e.y, e.z, { r: 0.35 + rnd() * 0.3, h: 0.3 + rnd() * 0.25, yaw: rnd() * 6 });
          } else if (isWall) { /* the wall: the rocks below */ }
          else if (er < kindRock && (e = edge(0.55, 0.35))) { const r = 0.35 + rnd() * 0.35; put("rock", e.x, e.y, e.z, { r, h: 0.3 + rnd() * 0.3, yaw: rnd() * 6 }); }
          else if (er < kindRock + kindBank && i % 2 === 0 && (e = edge(1.0, 0.8))) put("mound", e.x, e.y, e.z, { w: 3.6 + rnd() * 1.6, d: 1.5 + rnd() * 0.6, h: 0.3 + rnd() * 0.25, yaw: Math.atan2(-p.tz, p.tx), seed: i });
          else if (biome === 3 && i % 2 === 0 && er < 0.9 && (e = edge(0.45, 0.3))) put("fence", e.x, e.y, e.z, { dx: p.tx * 5, dz: p.tz * 5 });
          if (biome === 0 && rnd() < 0.12 && (e = edge(0.7, 0.3))) put("reeds", e.x, e.y, e.z, {});
        }
        const roll = rnd();
        let q;
        if (biome === 0 && side === 1 && (p.lw || 0) > 0.3) { /* the lake lies here: its own rocks, reeds and drifts are placed above */ }
        else if (biome === 0) { // lake shore
          if (roll < 0.1 && (q = spot(2, 6, 1.2))) put("rock", q.x, q.y, q.z, { r: 0.5 + rnd() * 0.8, h: 0.4 + rnd() * 0.5, yaw: rnd() * 6 });
          else if (roll < 0.2 && (q = spot(1.5, 6, 1.6))) put("mound", q.x, q.y, q.z, { w: 2 + rnd() * 2.5, d: 1.6 + rnd() * 1.6, h: 0.4 + rnd() * 0.4, yaw: rnd() * 6, seed: i });
          else if (roll < 0.34 && (q = spot(0.8, 4, 0.4))) put("reeds", q.x, q.y, q.z, {});
          else if (roll < 0.37 && (q = spot(5, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.8 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1 && isWall) { // T110: the cliff face of a climb ledge: tall painted rock close to the ledge, up to the next ledge
          if (roll < 0.85 && (q = spot(0.6, 3.5, 3.0))) put("rock", q.x, q.y, q.z, { r: 3 + rnd() * 1.6, h: 4.5 + rnd() * 3.5, yaw: rnd() * 6 });
          else if (roll < 0.88 && (q = spot(5, 9, 2))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1 && isDrop) { // T110: open drop: only a few far pines below
          if (roll < 0.06 && (q = spot(6, 10, 1.4))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1) { // cliff walls
          if (roll < 0.34 && (q = spot(1.2, 4, 3.2))) put("rock", q.x, q.y, q.z, { r: 2.2 + rnd() * 2.4, h: 3 + rnd() * 5, yaw: rnd() * 6 });
          else if (roll < 0.4 && (q = spot(4, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 2) { // pine forest
          if (roll < 0.56 && (q = spot(2.5, 8, 1.6))) put("pine", q.x, q.y, q.z, { scale: 0.9 + rnd() * 0.7, turn: rnd() * 6 });
          else if (roll < 0.64 && (q = spot(1.5, 5, 1.6))) put("mound", q.x, q.y, q.z, { w: 2 + rnd() * 2, d: 1.6 + rnd() * 1.4, h: 0.4 + rnd() * 0.4, yaw: rnd() * 6, seed: i });
          else if (roll < 0.7 && (q = spot(3, 7, 1))) put("rock", q.x, q.y, q.z, { r: 0.6 + rnd() * 0.8, h: 0.5 + rnd() * 0.5, yaw: rnd() * 6 });
        } else if (biome === 3) { // rocky chasm edges and fences
          if (roll < 0.3 && (q = spot(1.5, 4.5, 2.6))) put("rock", q.x, q.y, q.z, { r: 1.6 + rnd() * 2, h: 2.5 + rnd() * 4, yaw: rnd() * 6 });
        } else { // ice cave walls
          if (roll < 0.5 && (q = spot(0.9, 3, 3))) put("rock", q.x, q.y, q.z, { r: 2.4 + rnd() * 2.2, h: 5 + rnd() * 5, yaw: rnd() * 6 });
        }
      }
    });
  }
  return { cells, biomeAt, strips: tris };
}

// ---- geometry of one cell ----
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
const treeCache = new Map();
function pineGeo(scale, turn) {
  const key = `${Math.round(scale * 4)}|${Math.round(turn * 1.5)}`;
  if (!treeCache.has(key)) treeCache.set(key, treeGeometry({ scale: Math.round(scale * 4) / 4, turn: Math.round(turn * 1.5) / 1.5, tone: 1, sides: 6 }));
  return treeCache.get(key);
}
function append(dst, src, ox = 0, oy = 0, oz = 0, from = 0) {
  const k0 = dst.positions.length / 3;
  for (let i = from * 3; i < src.positions.length; i += 3) dst.positions.push(src.positions[i] + ox, src.positions[i + 1] + oy, src.positions[i + 2] + oz);
  for (let i = from * 3; i < src.normals.length; i++) dst.normals.push(src.normals[i]);
  for (let i = from * 4; i < src.colors.length; i++) dst.colors.push(src.colors[i]);
  for (let i = 0; i < src.indices.length; i++) if (src.indices[i] >= from) dst.indices.push(src.indices[i] - from + k0);
}
const tri = (g, p0, p1, p2, col) => {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  if (n[1] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; } // the bank faces up
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
};

// opts.lakeOnly (T110): only the frozen lake plate and its far shore (a far view from the cliff top): no banks, no items.
export function buildCell(cell, { lakeOnly = false } = {}) {
  const opaque = newBuf(), snow = newBuf(), rock = newBuf(), woodAcc = newBuf(), lakeBuf = newBuf();
  // snow bank strips
  for (const [a, b] of lakeOnly ? [] : cell.strips) {
    for (const side of [-1, 1]) {
      const prof = profileOf(a, side);
      const ring = (p, d) => { const o = p.half + d; return [p.x + p.tz * side * o, p.y + (prof !== BANK ? profY(prof, d) : side === 1 ? bankYLake(d, p.lw || 0) : bankY(d)) + (noise2(p.x * 0.3, p.z * 0.3) - 0.5) * (d > 1 ? 0.5 : 0.05), p.z - p.tx * side * o]; };
      for (let j = 0; j + 1 < prof.length; j++) {
        const A = ring(a, prof[j][0]), B = ring(b, prof[j][0]), C = ring(b, prof[j + 1][0]), D = ring(a, prof[j + 1][0]);
        const col = [SNOW[0] + (SNOW_SHADE[0] - SNOW[0]) * j / 3, SNOW[1] + (SNOW_SHADE[1] - SNOW[1]) * j / 3, SNOW[2] + (SNOW_SHADE[2] - SNOW[2]) * j / 3];
        tri(snow, A, B, C, col); tri(snow, A, C, D, col);
      }
    }
  }
  // T109: the frozen lake plate (white vertex colour, world UVs for the ice sheet) and the far shore (snow)
  const lakeUv = [];
  for (const { q, shore } of cell.lake) {
    const [a, b, c, d] = q.map((v) => [v.x, v.y, v.z]);
    if (shore) { const col = [SNOW[0] * 0.95, SNOW[1] * 0.95, SNOW[2]]; tri(snow, a, b, c, col); tri(snow, a, c, d, col); continue; }
    for (const t3 of [[a, b, c], [a, c, d]]) {
      const [p0, p1, p2] = t3, e1 = [p1[0] - p0[0], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[2] - p0[2]];
      const flip = e1[1] * e2[0] - e1[0] * e2[1] > 0 ? 0 : 1; // face up
      const base = lakeBuf.positions.length / 3, order = flip ? [p0, p1, p2] : [p0, p2, p1]; // Babylon winding, like tri() above
      for (const v of order) { lakeBuf.positions.push(v[0], v[1], v[2]); lakeBuf.normals.push(0, 1, 0); lakeBuf.colors.push(1, 1, 1, 1); lakeUv.push(v[0] / ICE_SHEET_M, v[2] / ICE_SHEET_M); }
      lakeBuf.indices.push(base, base + 1, base + 2);
    }
  }
  lakeBuf.uvs = lakeUv;
  const rnd = rng(Math.floor(cell.items.length * 31 + (cell.items[0] ? cell.items[0].x * 7 : 3)) >>> 0);
  for (const it of lakeOnly ? [] : cell.items) {
    if (it.kind === "pine") {
      const g = pineGeo(it.scale, it.turn);
      append(opaque, g.opaque, it.x, it.y - 0.1, it.z); append(snow, g.snow, it.x, it.y - 0.1, it.z);
    } else if (it.kind === "rock") {
      const tmpR = newBuf(), tmpS = newBuf();
      addBoulder(tmpR, tmpS, { x: it.x, y: it.y - 0.25, z: it.z, r: it.r, h: it.h, yaw: it.yaw }, rnd);
      append(rock, tmpR); append(snow, tmpS);
    } else if (it.kind === "mound") {
      const acc = newAcc();
      addMound(acc, { x: it.x, z: it.z, yaw: it.yaw }, { w: it.w, d: it.d, h: it.h, seed: it.seed, rock: false });
      append(snow, acc.snow, 0, it.y, 0); append(opaque, acc.opaque, 0, it.y, 0);
    } else if (it.kind === "reeds") {
      for (let k = 0; k < 3; k++) addTuft(opaque, it.x + (rnd() - 0.5) * 1.4, it.y, it.z + (rnd() - 0.5) * 1.4, rnd);
    } else if (it.kind === "bench") { // T110: the village bench (opaque = wood colours, snow = its cap)
      const acc = newAcc();
      addBench(acc, { x: it.x, y: it.y, z: it.z, yaw: it.yaw });
      append(opaque, acc.opaque); append(snow, acc.snow);
    } else if (it.kind === "flag") { // T110: a wooden pole with a pink pennant
      const acc = newAcc(), k = ctxFor(acc, { x: it.x, y: it.y, z: it.z, yaw: it.yaw });
      k.put("opaque", box(0, 1.5, 0, 0.12, 3.0, 0.12), hex("#7B5535"));
      k.put("snow", box(0, 3.03, 0, 0.18, 0.06, 0.18), SNOW);
      k.put("opaque", prism([[0.06, 2.95], [1.5, 2.7], [0.06, 2.4]], -0.025, 0.025), hex("#E8579A"));
      append(opaque, acc.opaque); append(snow, acc.snow);
    } else if (it.kind === "fence") {
      const tmpS = newBuf();
      addFence(woodAcc, tmpS, [it.x - it.dx / 2, it.z - it.dz / 2], [it.x + it.dx / 2, it.z + it.dz / 2], it.y, woodAcc);
      append(snow, tmpS);
    }
  }
  rock.uvs = rockUVs(rock);
  woodAcc.uvs = woodUVs(woodAcc);
  return { opaque, snow, rock, wood: woodAcc, lake: lakeBuf, tris: [opaque, snow, rock, woodAcc, lakeBuf].reduce((n, b) => n + b.indices.length / 3, 0) };
}

// T108: pure code (no Babylon, no DOM): the biomes of the Snow Mountain rail stage. Reuses the village geometry (pines, boulders,
// snowdrifts, fences, grass tufts) and lays it beside the path by section:
//   0 frozen lake    low rocks, snowdrifts, dry reeds (tufts) along the shore
//   1 cliff climb    big rock walls close to the path, a few pines
//   2 pine descent   dense pine forest on both sides
//   3 chasm bridges  rocky chasm edges (tall rocks) and wooden fences
//   4 ice cave       tall rock walls close on both sides
// plus the "snow bank" shoulder under every path ribbon (so nothing floats): a snow strip that falls away from the path edge.
// snowDecorPlan({ pieces, rail, checkpoints, seed }) -> { cells: Map("cx,cz" -> { items, strips }), tris estimate, biomeAt(t) }
// buildCell(cell) -> { opaque, snow, rock, wood } buffers ({ positions, normals, colors, indices }), rock and wood with `uvs`.
import { rng, hex, noise2 } from "./village/terrainGeo.js";
import { treeGeometry } from "./village/treeGeo.js";
import { addBoulder, addFence, addTuft } from "./village/groundGeo.js";
import { addMound, newAcc } from "./village/propsGeo.js";
import { rockUVs } from "./village/rockTex.js";
import { woodUVs } from "./village/woodTex.js";
import { closestOnRail } from "../logic/rail.js";

export const CELL = 120; // metres: decor is built per cell near Mikoy
export const BIOMES = ["lake", "cliff", "forest", "chasm", "cave"];
const SAMPLE = 3; // metres between ribbon samples
const SNOW = hex("#B8CBE6"), SNOW_SHADE = hex("#8EA6CC");
const BANK = [[-0.6, -0.3], [1.4, -0.8], [4, -2.1], [11, -5.4]]; // [metres beyond the path edge, height under the path]
export const bankY = (d) => {
  if (d <= BANK[0][0]) return BANK[0][1];
  for (let i = 1; i < BANK.length; i++) if (d <= BANK[i][0]) { const [d0, y0] = BANK[i - 1], [d1, y1] = BANK[i]; return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0); }
  return BANK[BANK.length - 1][1];
};
const cellKey = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

// Samples of a ribbon piece every ~SAMPLE metres: { x, y, z, tx, tz, half }.
export function sampleRibbon(rb) {
  const out = [], P = rb.points, E = rb.elev, half = rb.width / 2;
  let next = 0, run = 0; // next = distance along the ribbon of the next sample
  for (let i = 1; i < P.length; i++) {
    const dx = P[i].x - P[i - 1].x, dz = P[i].z - P[i - 1].z, len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const tx = dx / len, tz = dz / len;
    while (next <= run + len) {
      const f = (next - run) / len;
      out.push({ x: P[i - 1].x + dx * f, y: E[i - 1] + (E[i] - E[i - 1]) * f, z: P[i - 1].z + dz * f, tx, tz, half });
      next += SAMPLE;
    }
    run += len;
  }
  const e = P.length - 1;
  if (e > 0) { const dx = P[e].x - P[e - 1].x, dz = P[e].z - P[e - 1].z, l = Math.hypot(dx, dz) || 1; out.push({ x: P[e].x, y: E[e], z: P[e].z, tx: dx / l, tz: dz / l, half }); }
  return out;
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
  const cell = (x, z) => { const k = cellKey(x, z); return cells.get(k) || cells.set(k, { items: [], strips: [] }).get(k); };
  let tris = 0;
  const put = (kind, x, y, z, extra = {}) => { cell(x, z).items.push({ kind, x, y, z, ...extra }); };

  for (const { rb, rid, s } of per) {
    if (!s.length) continue;
    // shoulder strips (no bank under bridges: the chasm stays open)
    if (!rb.bridge) {
      for (let i = 0; i + 1 < s.length; i++) cell(s[i].x, s[i].z).strips.push([s[i], s[i + 1]]);
      tris += (s.length - 1) * 6 * 2;
    }
    s.forEach((p, i) => {
      const t = closestOnRail(rail, p).t, biome = biomeAt(t);
      for (const side of [-1, 1]) {
        const nx = p.tz * side, nz = -p.tx * side; // the path's left or right
        const at = (d, y0 = p.y) => ({ x: p.x + nx * (p.half + d), z: p.z + nz * (p.half + d), y: y0 + bankY(d) });
        const spot = (dMin, dMax, r) => {
          const d0 = Math.max(dMin, r * 0.7 + 1.3), d = Math.min(10.5, d0 + rnd() * (dMax - dMin)), q = at(d);
          return blocked(q.x, q.y, q.z, r * 0.7) ? null : { ...q, d };
        };
        // path edge (instead of hedges and logs): snow bank, edge stones, reeds, painted-wood posts; not on a bridge (its own rails)
        if (!rb.bridge) {
          const er = rnd(), edge = (d, r) => { const q = at(d); return blocked(q.x, q.y, q.z, r, rid) ? null : q; };
          const kindRock = [0.28, 0.6, 0.12, 0.2, 0.55][biome], kindBank = [0.5, 0.2, 0.55, 0.3, 0.1][biome];
          let e;
          if (er < kindRock && (e = edge(0.55, 0.35))) { const r = 0.35 + rnd() * 0.35; put("rock", e.x, e.y, e.z, { r, h: 0.3 + rnd() * 0.3, yaw: rnd() * 6 }); }
          else if (er < kindRock + kindBank && i % 2 === 0 && (e = edge(1.0, 0.8))) put("mound", e.x, e.y, e.z, { w: 3.6 + rnd() * 1.6, d: 1.5 + rnd() * 0.6, h: 0.3 + rnd() * 0.25, yaw: Math.atan2(-p.tz, p.tx), seed: i });
          else if (biome === 3 && i % 2 === 0 && er < 0.9 && (e = edge(0.45, 0.3))) put("fence", e.x, e.y, e.z, { dx: p.tx * 5, dz: p.tz * 5 });
          if (biome === 0 && rnd() < 0.12 && (e = edge(0.7, 0.3))) put("reeds", e.x, e.y, e.z, {});
        }
        const roll = rnd();
        let q;
        if (biome === 0) { // lake shore
          if (roll < 0.1 && (q = spot(2, 6, 1.2))) put("rock", q.x, q.y, q.z, { r: 0.5 + rnd() * 0.8, h: 0.4 + rnd() * 0.5, yaw: rnd() * 6 });
          else if (roll < 0.2 && (q = spot(1.5, 6, 1.6))) put("mound", q.x, q.y, q.z, { w: 2 + rnd() * 2.5, d: 1.6 + rnd() * 1.6, h: 0.4 + rnd() * 0.4, yaw: rnd() * 6, seed: i });
          else if (roll < 0.34 && (q = spot(0.8, 4, 0.4))) put("reeds", q.x, q.y, q.z, {});
          else if (roll < 0.37 && (q = spot(5, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.8 + rnd() * 0.4, turn: rnd() * 6 });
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

export function buildCell(cell) {
  const opaque = newBuf(), snow = newBuf(), rock = newBuf(), woodAcc = newBuf();
  // snow bank strips
  for (const [a, b] of cell.strips) {
    for (const side of [-1, 1]) {
      const ring = (p, d) => { const o = p.half + d; return [p.x + p.tz * side * o, p.y + bankY(d) + (noise2(p.x * 0.3, p.z * 0.3) - 0.5) * (d > 1 ? 0.5 : 0.05), p.z - p.tx * side * o]; };
      for (let j = 0; j + 1 < BANK.length; j++) {
        const A = ring(a, BANK[j][0]), B = ring(b, BANK[j][0]), C = ring(b, BANK[j + 1][0]), D = ring(a, BANK[j + 1][0]);
        const col = [SNOW[0] + (SNOW_SHADE[0] - SNOW[0]) * j / 3, SNOW[1] + (SNOW_SHADE[1] - SNOW[1]) * j / 3, SNOW[2] + (SNOW_SHADE[2] - SNOW[2]) * j / 3];
        tri(snow, A, B, C, col); tri(snow, A, C, D, col);
      }
    }
  }
  const rnd = rng(Math.floor(cell.items.length * 31 + (cell.items[0] ? cell.items[0].x * 7 : 3)) >>> 0);
  for (const it of cell.items) {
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
    } else if (it.kind === "fence") {
      const tmpS = newBuf();
      addFence(woodAcc, tmpS, [it.x - it.dx / 2, it.z - it.dz / 2], [it.x + it.dx / 2, it.z + it.dz / 2], it.y, woodAcc);
      append(snow, tmpS);
    }
  }
  rock.uvs = rockUVs(rock);
  woodAcc.uvs = woodUVs(woodAcc);
  return { opaque, snow, rock, wood: woodAcc, tris: [opaque, snow, rock, woodAcc].reduce((n, b) => n + b.indices.length / 3, 0) };
}

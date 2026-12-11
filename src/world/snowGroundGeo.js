// T115: pure geometry (no Babylon, no DOM) of the solid ground under the Snow Mountain rail stage and of its far backdrop.
//   groundModel({ pieces, rail, checkpoints, crystals }) -> the things the ground has to respect: path samples, bridge decks (chasms), the lake surface
//   buildField(model)   -> a heightfield over the whole stage + margin (STEP = 8 m grid, Float32Array), the "mountain":
//       * hills: under every path sample (main path, side ledges, nooks; not bridges, crystal bridges or the gaps of the gap runs) the ground meets the
//         outer end of that path's snow bank strip (decorSnowPlan BANK / WALL / DROP) and then falls away at 0.6-1.0 m per metre with gentle noise; the
//         ground is the highest hill at each point (the wall side of a climb ledge keeps rising like a rock face, a plateau of cave mass rises behind
//         the ice cave, the far shore of the lake falls into the valley);
//       * caps: it never reaches a path surface (minus CAP_DY) within the path's half width + 1.5 m: every grid vertex within half + 1.5 + CAP_PAD
//         of a path sample is capped to that sample's height, so every point of the mesh (a convex mix of such vertices) stays below the path;
//         the same cap lies under the lake plate and its far shore; under bridges, crystal bridges and stepping stones the chasm is DECK_GAP deep;
//       * valley floor about FLOOR_Y (-55), gently rolling;
//   heightAt(F, x, z)   -> the height of the mesh itself (same triangles as groundBuffers)
//   groundBuffers(F, win, rowFrom, rowTo, out) -> flat-shaded triangles into out = { snow, rock } ({ positions, normals, colors, indices }, rock + uvs):
//       snow colour on gentle slopes, painted rock where the face is steep (normal.y < ROCK_NY); the valley and the deep slopes fade toward the fog
//       colour with depth below the nearest path (baked in the vertex colours)
//   mountainRing()      -> the far backdrop (jagged dusk mountains + a haze skirt) round the origin: one buffer, drawn unlit and fog free by snowGround.js
// World frame: x east, z north (+z), y up. Deterministic (seeded).
import { rng, hex, noise2, FOG_COLOR } from "./village/terrainGeo.js";
import { rockUVs } from "./village/rockTex.js";
import { closestOnRail } from "../logic/rail.js";
import { caveSpan } from "../logic/icicles.js";
import { createWalkTest } from "./decor/edging.js";
import { sampleRibbon, ribbonLips, lakeRings, lakeWeight, profileOf, profY, bankY, bankYLake, BANK, WALL, LAKE_PLATE } from "./decorSnowPlan.js";

export const STEP = 8;            // m: the grid
export const FLOOR_Y = -55;       // the valley floor
export const CAP_DY = 0.25;       // the ground stays this far under a path / lake surface
export const CAP_PAD = STEP * Math.SQRT2 + 0.2; // a cell's far corner: vertices this close to a capped point are capped too
export const SLOT_R = 9, SLOT_DEPTH = 13; // T118 pass 2: the narrow gaps of the gap runs: grid vertices within SLOT_R of the slot's middle go SLOT_DEPTH under the path, so the slot reads as a deep crack
export const DECK_GAP = 17;       // the chasm under a bridge (deck - this)
export const ROCK_NY = 0.72;      // faces steeper than this (normal.y) are painted rock
const MARGIN = 300;               // m of ground beyond the path's bounding box
const FALL = [0.6, 1.0];          // slope range of the hills beyond the bank strip (m down per m out)
const WALL_MAX = 9;               // the wall side rises to at most this far above the ledge
const WALL_RIDGE = 34;            // ... and stays up until this far from the ledge edge, then falls away like the other hills
const SEED = 7115;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];

// ---- what the ground has to respect ----
// rail distance of the rail point nearest to (x, z): the segments are built once (closestOnRail rebuilds them on every call)
function railT(rail) {
  const segs = []; let acc = 0;
  for (let i = 0; i + 1 < rail.length; i++) {
    const a = rail[i], b = rail[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ ax: a[0], az: a[2], dx: dx / len, dz: dz / len, len, start: acc }); acc += len;
  }
  return (x, z) => {
    let best = 1e18, bt = 0;
    for (const s of segs) {
      const u = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz)), ex = x - s.ax - s.dx * u, ez = z - s.az - s.dz * u, d2 = ex * ex + ez * ez;
      if (d2 < best) { best = d2; bt = s.start + u; }
    }
    return bt;
  };
}

export function groundModel({ pieces, rail, checkpoints = [], crystals = [] }) {
  const tOf = railT(rail);
  const cut0 = checkpoints.length ? closestOnRail(rail, checkpoints[0]).t : 0;
  const span = caveSpan(rail, checkpoints);
  const paths = [], decks = [], lakePts = [], slots = [];
  const walkable = createWalkTest(pieces);
  for (const rb of pieces.filter((p) => p.type === "ribbon")) {
    const s = sampleRibbon(rb);
    if (rb.bridge) { for (const p of s) decks.push({ x: p.x, y: p.y, z: p.z, half: rb.width / 2 }); continue; }
    if (rb.pitAfter) { // T117: a pit in the sled lane (the ribbon ends at its near lip): the chasm is as deep as under a bridge, across the whole gap and lane
      const a = rb.pitAfter, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw), y = Math.min(a.y, a.yFar === undefined ? a.y : a.yFar);
      for (const u of [-a.w / 2, 0, a.w / 2]) for (const lat of [-a.half * 0.7, 0, a.half * 0.7]) decks.push({ x: a.x + fx * u + rx * lat, y, z: a.z + fz * u + rz * lat, half: 3 });
    }
    for (const l of ribbonLips(rb, walkable, s)) if (l.gapW <= 3) slots.push({ x: l.q.x + l.q.tx * l.out * l.gapW / 2, y: l.q.y, z: l.q.z + l.q.tz * l.out * l.gapW / 2 }); // T118 pass 2: gap-run slots (1.2-1.4 m)
    for (const p of s) {
      const t = tOf(p.x, p.z);
      if (!rb.side && cut0 > 0) p.lw = lakeWeight(t, cut0);
      p.cave = !!span && t >= span.t0 - 1 && t <= span.t1 + 1;
      paths.push(p);
    }
  }
  for (const c of crystals) { // the ice bridges that grow when the crystals are solved: the chasm is there from the start
    if (c.kind !== "bridge" || !c.bridge) continue;
    const b = c.bridge, dx = Math.sin(b.yaw), dz = Math.cos(b.yaw);
    for (let s = 0; s <= b.length + 1e-6; s += 3) decks.push({ x: b.x + dx * s, y: b.y, z: b.z + dz * s, half: b.width / 2 });
  }
  for (const p of pieces) if (p.type === "disc" && p.stone) decks.push({ x: p.x, y: p.y, z: p.z, half: p.r });
  const lake = cut0 > 0 ? lakeRings(rail, cut0) : null;
  if (lake) { // the plate and the far shore as points every ~6 m (with the corners): the same surfaces decorSnowPlan draws
    const R = lake.rings;
    for (let i = 0; i + 1 < lake.n; i++) {
      if (R[0][i].w < 0.02 && R[0][i + 1].w < 0.02) continue;
      for (let k = 0; k + 1 < R.length; k++) {
        const a = R[k][i], b = R[k][i + 1], c = R[k + 1][i + 1], d = R[k + 1][i];
        if (Math.abs((c.x - a.x) * (d.z - b.z) - (c.z - a.z) * (d.x - b.x)) < 0.05) continue;
        const nu = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6)), nv = Math.max(1, Math.ceil(Math.hypot(d.x - a.x, d.z - a.z) / 6));
        for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) {
          const fu = u / nu, fv = v / nv, lerp = (key) => (1 - fv) * (a[key] + (b[key] - a[key]) * fu) + fv * (d[key] + (c[key] - d[key]) * fu);
          lakePts.push({ x: lerp("x"), y: lerp("y"), z: lerp("z"), plate: k < LAKE_PLATE, edge: k + 2 === R.length && v === nv });
        }
      }
    }
  }
  const all = [...paths, ...decks, ...lakePts];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of all) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { paths, decks, lakePts, slots, span, bounds: { x0, x1, z0, z1 } };
}

// ---- the heightfield ----
function floorAt(x, z) {
  return FLOOR_Y + 3.2 * (noise2(x * 0.012, z * 0.012, SEED) * 2 - 1) * 0.8 + 1.0 * (noise2(x * 0.045 + 5, z * 0.045 - 3, SEED + 1) * 2 - 1);
}
const hillNoise = (x, z) => noise2(x * 0.05 + 11, z * 0.05 + 5, SEED + 2) * 2 - 1; // -1..1
const fallAt = (x, z) => FALL[0] + (FALL[1] - FALL[0]) * noise2(x * 0.03 + 2, z * 0.03 + 8, SEED + 3);

export function buildField(model) {
  const { bounds } = model;
  const x0 = Math.floor((bounds.x0 - MARGIN) / STEP) * STEP, z0 = Math.floor((bounds.z0 - MARGIN) / STEP) * STEP;
  const nx = Math.ceil((bounds.x1 + MARGIN - x0) / STEP) + 1, nz = Math.ceil((bounds.z1 + MARGIN - z0) / STEP) + 1;
  const F = { x0, z0, nx, nz, step: STEP, h: new Float32Array(nx * nz), ref: new Float32Array(nx * nz).fill(-1e9), model };
  const { h, ref } = F;
  const HN = new Float32Array(nx * nz), FA = new Float32Array(nx * nz); // the hill noise and the fall slope of every vertex, made once
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = i * nz + j, x = x0 + i * STEP, z = z0 + j * STEP; h[k] = floorAt(x, z); HN[k] = hillNoise(x, z); FA[k] = fallAt(x, z); }
  const splat = (sx, sz, R, fn) => {
    const i0 = Math.max(0, Math.ceil((sx - R - x0) / STEP)), i1 = Math.min(nx - 1, Math.floor((sx + R - x0) / STEP));
    const j0 = Math.max(0, Math.ceil((sz - R - z0) / STEP)), j1 = Math.min(nz - 1, Math.floor((sz + R - z0) / STEP));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const dx = x0 + i * STEP - sx, dz = z0 + j * STEP - sz, d = Math.hypot(dx, dz);
      if (d <= R) fn(i * nz + j, x0 + i * STEP, z0 + j * STEP, dx, dz, d);
    }
  };
  // hills: under every path sample
  const hillOf = (y, d, prof, idx, side, lw) => { // d = metres beyond the path edge
    const last = prof[prof.length - 1], n1 = HN[idx], far = clamp01((d - 4) / 8);
    if (d <= last[0]) return y + (prof === BANK ? (side === 1 ? bankYLake(d, lw) : bankY(d)) : profY(prof, d)) - CAP_DY + n1 * 0.15 * far;
    const yEnd = y + (prof === BANK ? (side === 1 ? bankYLake(last[0], lw) : bankY(last[0])) : last[1]);
    if (prof === WALL) return (d <= WALL_RIDGE ? Math.min(y + WALL_MAX, yEnd + 0.3 * (d - last[0])) : y + WALL_MAX - FA[idx] * (d - WALL_RIDGE)) - CAP_DY + n1 * 1.2 * far; // up to a ridge, then down the far side
    return yEnd - CAP_DY - FA[idx] * (d - last[0]) + n1 * 2.0 * far;
  };
  model.paths.forEach((p, pk) => {
    const full = p.half + (p.wall ? WALL_RIDGE : 11) + (p.y + (p.wall ? WALL_MAX : 0) + 10 - (FLOOR_Y - 5)) / FALL[0] + 6, reach = pk % 2 === 0 ? full : Math.min(full, p.half + 40), nxr = p.tz, nzr = -p.tx; // every second sample reaches the whole slope, the others the near part
    splat(p.x, p.z, reach, (idx, vx, vz, dx, dz, d) => {
      const side = dx * nxr + dz * nzr >= 0 ? 1 : -1, prof = profileOf(p, side);
      const v = hillOf(p.y, Math.max(0, d - p.half), prof, idx, side, p.lw || 0);
      if (v > h[idx]) h[idx] = v;
    });
    if (p.cave) { // a plateau of mountain beyond the cap zone, so the cave reads as dug into the mountain
      const m0 = p.half + 1.5 + CAP_PAD + 1;
      splat(p.x, p.z, m0 + 40, (idx, vx, vz, dx, dz, d) => {
        if (d < m0) return;
        const up = Math.min(9, (d - m0) * 0.9), v = d <= m0 + 16 ? p.y + up - CAP_DY : p.y + 9 - CAP_DY - FA[idx] * (d - m0 - 16);
        if (v > h[idx]) h[idx] = v;
      });
    }
  });
  for (const q of model.lakePts) { // the lake surface (and the far shore) hold the ground up under them and let it fall away beyond their outer edge
    const reach = q.edge ? 10 + (q.y + 10 - (FLOOR_Y - 5)) / FALL[0] : 7; // only the outer shore edge lets the ground fall away
    splat(q.x, q.z, reach, (idx, vx, vz, dx, dz, d) => {
      const v = d <= 6 ? q.y - CAP_DY : q.y - CAP_DY - FA[idx] * (d - 6) + HN[idx] * 1.5 * clamp01((d - 10) / 8);
      if (v > h[idx]) h[idx] = v;
    });
  }
  // refs: the highest path surface within 260 m (the hills reach no farther) (for the valley haze)
  model.paths.forEach((p, k) => {
    if (k % 4) return;
    splat(p.x, p.z, 260, (idx) => { if (p.y > ref[idx]) ref[idx] = p.y; });
  });
  for (const q of model.lakePts) if (q.plate && Math.round(q.x + q.z) % 5 === 0) splat(q.x, q.z, 260, (idx) => { if (q.y > ref[idx]) ref[idx] = q.y; });
  // caps
  const cap = new Float32Array(nx * nz).fill(1e9);
  const lower = (idx, v) => { if (v < cap[idx]) cap[idx] = v; };
  for (const p of model.paths) splat(p.x, p.z, p.half + 1.5 + CAP_PAD, (idx) => lower(idx, p.y - CAP_DY));
  for (const q of model.lakePts) splat(q.x, q.z, 1.5 + CAP_PAD, (idx) => lower(idx, q.y - CAP_DY));
  for (const dk of model.decks) {
    const flat = dk.half + 1.5 + CAP_PAD;
    splat(dk.x, dk.z, flat + DECK_GAP, (idx, vx, vz, dx, dz, d) => lower(idx, dk.y - DECK_GAP + Math.max(0, d - flat)));
  }
  for (const sl of model.slots || []) splat(sl.x, sl.z, SLOT_R, (idx) => lower(idx, sl.y - SLOT_DEPTH));
  for (let k = 0; k < h.length; k++) if (cap[k] < h[k]) h[k] = cap[k];
  F.cap = cap;
  return F;
}

// ---- reading the field ----
const idxOf = (F, i, j) => i * F.nz + j;
// the triangles of cell (i, j): [[a, b, c], [a, c, d]] style corner lists, in the order the mesh uses; parity picks the diagonal
const cellTris = (i, j) => ((i + j) & 1 ? [[[0, 0], [1, 0], [0, 1]], [[1, 0], [1, 1], [0, 1]]] : [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]]);
export function heightAt(F, x, z) {
  const fx = (x - F.x0) / STEP, fz = (z - F.z0) / STEP;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= F.nx - 1 || j >= F.nz - 1) return FLOOR_Y;
  const u = fx - i, v = fz - j, H = (a, b) => F.h[idxOf(F, i + a, j + b)];
  if ((i + j) & 1) { // diagonal (1,0)-(0,1)
    return u + v <= 1 ? H(0, 0) + (H(1, 0) - H(0, 0)) * u + (H(0, 1) - H(0, 0)) * v : H(1, 1) + (H(0, 1) - H(1, 1)) * (1 - u) + (H(1, 0) - H(1, 1)) * (1 - v);
  }
  return u >= v ? H(0, 0) + (H(1, 0) - H(0, 0)) * u + (H(1, 1) - H(1, 0)) * v : H(0, 0) + (H(1, 1) - H(0, 1)) * u + (H(0, 1) - H(0, 0)) * v; // diagonal (0,0)-(1,1)
}

// ---- the mesh ----
export const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
const SNOW = hex("#B8CBE6"), SNOW_SHADE = hex("#8EA6CC"), ROCK = [0.5, 0.55, 0.74, 1], FOG = hex(FOG_COLOR);
function tri(g, p0, p1, p2, col) { // faces up; the vertices go out as p0, p2, p1 (Babylon is left handed), like decorSnowPlan
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return null;
  if (n[1] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
  return n[1] / len;
}
const hazeOf = (F, idx) => (F.ref[idx] < -1e8 ? 1 : clamp01((F.ref[idx] - F.h[idx] - 8) / 70));

// One window of the field: win = { i0, j0, ni, nj } (cells). Fills out.snow and out.rock with the rows j0+rowFrom .. j0+rowTo-1 (rows run along x).
export function groundBuffers(F, win, rowFrom, rowTo, out) {
  for (let r = rowFrom; r < rowTo; r++) {
    const j = win.j0 + r;
    for (let c = 0; c < win.ni; c++) {
      const i = win.i0 + c;
      for (const t of cellTris(i, j)) {
        const idxs = t.map(([a, b]) => idxOf(F, i + a, j + b));
        const P = t.map(([a, b], k) => [F.x0 + (i + a) * STEP, F.h[idxs[k]], F.z0 + (j + b) * STEP]);
        const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
        const ny = Math.abs(e1[2] * e2[0] - e1[0] * e2[2]) / (Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) || 1);
        const cx = (P[0][0] + P[1][0] + P[2][0]) / 3, cz = (P[0][2] + P[1][2] + P[2][2]) / 3;
        const haze = 0.85 * smooth((hazeOf(F, idxs[0]) + hazeOf(F, idxs[1]) + hazeOf(F, idxs[2])) / 3);
        const nz = noise2(cx * 0.03 + 9, cz * 0.03 + 4, SEED + 5), tone = 0.92 + 0.16 * noise2(cx * 0.4, cz * 0.4, SEED + 6);
        if (ny < ROCK_NY) {
          const rc = mix([ROCK[0] * tone, ROCK[1] * tone, ROCK[2] * tone, 1], FOG, haze * 0.8);
          tri(out.rock, P[0], P[1], P[2], rc);
        } else {
          const sc = mix(SNOW, SNOW_SHADE, 0.12 + 0.35 * nz * nz + 0.5 * clamp01((0.95 - ny) * 2.5));
          tri(out.snow, P[0], P[1], P[2], mix(sc, FOG, haze));
        }
      }
    }
  }
  return out;
}
// A whole window at once (tests, the first build). Returns { snow, rock, tris }.
export function groundWindow(F, win) {
  const out = { snow: newBuf(), rock: newBuf() };
  groundBuffers(F, win, 0, win.nj, out);
  out.rock.uvs = rockUVs(out.rock);
  out.tris = (out.snow.indices.length + out.rock.indices.length) / 3;
  return out;
}
// the window (in cells) of half-size `half` cells round the point (x, z), clipped to the field
export function windowAt(F, x, z, half = 33) {
  const ci = Math.round((x - F.x0) / STEP), cj = Math.round((z - F.z0) / STEP);
  const i0 = Math.max(0, Math.min(F.nx - 1 - 2 * half, ci - half)), j0 = Math.max(0, Math.min(F.nz - 1 - 2 * half, cj - half));
  return { i0, j0, ni: Math.min(2 * half, F.nx - 1 - i0), nj: Math.min(2 * half, F.nz - 1 - j0), cx: F.x0 + (i0 + half) * STEP, cz: F.z0 + (j0 + half) * STEP };
}

// ---- the far backdrop ----
export const RING = { peaks: 22, y0: -60, skirtY: -59, rMin: 100, rMax: 385 };
// Jagged dusk mountains in a ring (r 300..350) and a flat haze skirt under them; one buffer round the origin, y absolute. Tinted toward the fog colour (the
// material has no fog, so these are the colours that reach the screen).
export function mountainRing() {
  const g = newBuf(), rnd = rng(SEED + 40);
  const slate = hex("#485673"), lilac = hex("#5B6A8C"), snowC = hex("#B8CBE6"), sun = [0.45, 0.6, 0.66], sunLen = Math.hypot(...sun);
  const pale = mix(FOG, hex("#7E92B8"), 0.5);
  const N = 7;
  for (let k = 0; k < RING.peaks; k++) {
    const ang = ((k + (rnd() - 0.5) * 0.5) / RING.peaks) * Math.PI * 2, dist = 305 + 45 * rnd(), H = 95 + 115 * rnd() * rnd() + 25 * rnd(), base = 110 + 40 * rnd();
    const cx = Math.sin(ang) * dist, cz = Math.cos(ang) * dist, twist = rnd() * Math.PI, jit = Array.from({ length: 12 }, () => 0.8 + 0.4 * rnd());
    const apex = [cx + (rnd() - 0.5) * base * 0.3, RING.y0 + H, cz + (rnd() - 0.5) * base * 0.3];
    const ring = (rf, yf, off, wob) => Array.from({ length: N }, (_, i) => {
      const a = twist + (i / N) * Math.PI * 2 + off, j = jit[(i + (off ? 4 : 0)) % 12] * (1 + wob * (rnd() - 0.5)), r0 = base * rf * j;
      return [cx + Math.sin(a) * r0 + (apex[0] - cx) * yf * 0.55, RING.y0 + (yf <= 0 ? -3 : H * yf * (1 + 0.16 * (rnd() - 0.5))), cz + Math.cos(a) * r0 + (apex[2] - cz) * yf * 0.55];
    });
    const rings = [ring(1, 0, 0, 0.12), ring(0.74, 0.3, Math.PI / N, 0.3), ring(0.5, 0.56, 0, 0.32), ring(0.28, 0.8, Math.PI / N, 0.3)];
    const facet = (a, b, c) => {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const m = [(a[0] + b[0] + c[0]) / 3 - cx, 0.1, (a[2] + b[2] + c[2]) / 3 - cz];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) n = n.map((v) => -v);
      const l = Math.hypot(...n) || 1, ny = n[1] / l;
      const lit = clamp01((n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]) / (l * sunLen) * 1.3 + 0.15);
      const cy = (a[1] + b[1] + c[1]) / 3 - RING.y0, fx = (a[0] + b[0] + c[0]) / 3, fz = (a[2] + b[2] + c[2]) / 3;
      const line = H * (0.42 + 0.34 * (noise2(fx * 0.03, fz * 0.03, SEED + 8) - 0.5) + 0.3 * (0.5 - ny));
      const s = smooth((cy - line) / (0.08 * H) + 0.5);
      const rockC = mix(slate, lilac, lit), snowCol = mix([snowC[0] * 0.86, snowC[1] * 0.86, snowC[2] * 0.86, 1], snowC, lit);
      const col = mix(mix(rockC, snowCol, s), pale, 0.42 + 0.3 * (1 - clamp01(cy / H))); // far away: toward the haze, more so at the foot
      const k2 = 0.94 + 0.12 * rnd();
      tri(g, a, b, c, [Math.min(1, col[0] * k2), Math.min(1, col[1] * k2), Math.min(1, col[2] * k2)]);
    };
    for (let r = 0; r < rings.length - 1; r++) {
      const A = rings[r], B = rings[r + 1];
      for (let i = 0; i < N; i++) { const k1 = (i + 1) % N; if (r % 2 === 0) { facet(A[i], B[i], A[k1]); facet(B[i], B[k1], A[k1]); } else { facet(A[i], B[k1], A[k1]); facet(B[k1], B[(i + 2) % N], A[k1]); } }
    }
    const top = rings[rings.length - 1];
    for (let i = 0; i < N; i++) facet(top[i], apex, top[(i + 1) % N]);
  }
  // the haze skirt: a flat annulus at the valley level, the fog colour, so nothing shows between the ground's edge and the mountains
  const slices = 24, a0 = FOG, a1 = mix(FOG, hex("#7E92B8"), 0.25);
  const at = (r, i) => [Math.sin((i / slices) * Math.PI * 2) * r, RING.skirtY, Math.cos((i / slices) * Math.PI * 2) * r];
  for (let i = 0; i < slices; i++) {
    const A = at(RING.rMin, i), B = at(RING.rMin, i + 1), C = at(RING.rMax, i + 1), D = at(RING.rMax, i);
    tri(g, A, B, C, a0); tri(g, A, C, D, a1);
  }
  return { ...g, tris: g.indices.length / 3 };
}

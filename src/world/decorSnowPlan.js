// T108: pure code (no Babylon, no DOM): the biomes of the Snow Mountain rail stage. Reuses the village geometry (pines, boulders,
// snowdrifts, fences, grass tufts) and lays it beside the path by section:
//   0 frozen lake    low rocks, snowdrifts, dry reeds (tufts) along the shore
//   1 cliff climb    big rock walls close to the path, a few pines
//   2 pine descent   dense pine forest on both sides
//   3 chasm bridges  rocky chasm edges (tall rocks) and wooden fences
//   4 ice cave       T114: from the mouth after checkpoint 4 to the exit at checkpoint 5 a real cave (a faceted rock and ice shell: walls and a vault
//                    over the path, glowing crystal clusters at the wall feet, icicles hanging from the roof, a rock facade round the mouth); after the
//                    exit the dusk light again (a few rocks and pines)
// T118: every open ribbon end (a gap, a pit, a wind or crystal bridge landing, the stage start / end) gets a broken rock lip with a snow cornice and a
// curled bank end, and every stepping stone a snow rim (ribbonLips / lipGeometry / stoneRimGeometry below); the flat end face of decor/trail.js is off here.
// plus the "snow bank" shoulder under every path ribbon (so nothing floats): a snow strip that falls away from the path edge.
// snowDecorPlan({ pieces, rail, checkpoints, seed }) -> { cells: Map("cx,cz" -> { items, strips }), tris estimate, biomeAt(t) }
// buildCell(cell) -> { opaque, snow, rock, wood, lake, glow } buffers (T114: glow = the cave's emissive crystal clusters) (T109: lake = the frozen lake plate, with uvs) ({ positions, normals, colors, indices }), rock and wood with `uvs`.
import { rng, hex, noise2 } from "./village/terrainGeo.js";
import { treeGeometry } from "./village/treeGeo.js";
import { addBoulder, addFence, addTuft } from "./village/groundGeo.js";
import { addMound, newAcc, addBench, ctxFor, box, prism } from "./village/propsGeo.js";
import { rockUVs } from "./village/rockTex.js";
import { woodUVs } from "./village/woodTex.js";
import { closestOnRail } from "../logic/rail.js";
import { createRibbon, ribbonPointAt } from "./ribbon.js";
import { createWalkTest } from "./decor/edging.js";
import { continues } from "./decor/trail.js"; // T118: the same "does the path carry on beyond this end" test the trail uses for its end face
import { ICE_SHEET_M } from "./village/rockTex.js";
import { caveSpan, caveProfile, railAt, CAVE } from "../logic/icicles.js"; // T114: the crystal ice cave of section 5
import { WOLF_ARENA_DEFAULT } from "./setpieces/wolfLake.js"; // T127: the summit lake's sky moon spot

export const CELL = 120; // metres: decor is built per cell near Mikoy
export const BIOMES = ["lake", "cliff", "forest", "chasm", "cave"];
export const SAMPLE = 3; // metres between ribbon samples
const SNOW = hex("#B8CBE6"), SNOW_SHADE = hex("#8EA6CC");
export const BANK = [[-0.6, -0.3], [1.4, -0.8], [4, -2.1], [11, -5.4]]; // [metres beyond the path edge, height under the path]
// T110: the cliff climb has its own shoulder profiles (same 4 knots): the wall side rises like a rock face, the drop side falls away steeply
export const WALL = [[-0.6, -0.3], [1, 0.3], [3, 2.2], [8, 7]];
export const DROP = [[-0.6, -0.3], [0.9, -0.6], [3, -6], [10, -14]];
export const profY = (prof, d) => {
  if (d <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (d <= prof[i][0]) { const [d0, y0] = prof[i - 1], [d1, y1] = prof[i]; return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0); }
  return prof[prof.length - 1][1];
};
export const bankY = (d) => profY(BANK, d);
// the shoulder profile of ribbon sample p on side (-1 left, 1 right): p.wall = the cliff wall side of a climb ledge (0 / undefined = a normal bank)
export const profileOf = (p, side) => (!p.wall ? BANK : side === p.wall ? WALL : DROP);
// T109: the frozen lake beside the first section. Bank profile on the lake side (blended in by the lake weight lw, 0 = the normal bank).
const LAKE_BANK = [[-0.6, -0.3], [1.4, -0.5], [4, -0.85], [7, -1.0], [9, -1.35], [11, -1.7]]; // T121: beyond 7 m it dips under the ice plate (it lay on it and showed through)
export const LAKE_DY = -1.0;     // the ice surface lies this far under the path (the lake bank reaches it 7 m beyond the path edge)
const lakeBankY = (d) => {
  if (d <= LAKE_BANK[0][0]) return LAKE_BANK[0][1];
  for (let i = 1; i < LAKE_BANK.length; i++) if (d <= LAKE_BANK[i][0]) { const [d0, y0] = LAKE_BANK[i - 1], [d1, y1] = LAKE_BANK[i]; return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0); }
  return LAKE_BANK[LAKE_BANK.length - 1][1];
};
export const bankYLake = (d, lw) => (lw > 0 ? bankY(d) + (lakeBankY(d) - bankY(d)) * lw : bankY(d)); // d beyond the path edge, lw 0..1
// Lake cross-section rings, metres from the path centre line (outward, to the right): the plate and the far shore. [offset, height rel. to the path]
const LAKE_RINGS = [[13, LAKE_DY], [30, LAKE_DY], [60, LAKE_DY], [90, LAKE_DY], [100, -0.4], [118, 3.2], [145, -4]];
export const LAKE_PLATE = 3; // rings 0..3 are the ice plate (quads 0..2); the rest is the far shore (snow)
export const LAKE_SKIRT = 1.4; // T121: m the plate's path-side edge runs down into the bank
const sm01 = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
export const lakeWeight = (t, cut) => sm01((t + 8) / 26) * sm01((cut - t) / 70);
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
  // T121: rIn = [left, right]: the tightest turn radius at this sample on each side (Infinity on the outer side of a turn). The bank strips squeeze
  // their offsets under it (squeeze below), so on the inside of a bend the strips never fold over themselves (a fold showed as a loose sheet).
  for (const q of out) q.rIn = [Infinity, Infinity];
  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i], b = out[i + 1], ds = Math.hypot(b.x - a.x, b.z - a.z), cr = b.tz * a.tx - b.tx * a.tz, dth = Math.asin(Math.max(-1, Math.min(1, cr)));
    if (ds < 1e-6 || Math.abs(dth) < 1e-6) continue;
    const R = ds / Math.abs(dth), k = cr > 0 ? 0 : 1; // the inner side: (n_b - n_a) . t_a < 0 for side = -sign(cr) (left = -1 -> 0)
    a.rIn[k] = Math.min(a.rIn[k], R); b.rIn[k] = Math.min(b.rIn[k], R);
  }
  return out;
}
// T121: an offset o (m from the path's centre line) on a side whose turn radius is R: unchanged up to 0.6 of 0.85 R, then eased so it never reaches 0.85 R
export function squeeze(o, R) {
  if (!(R < Infinity)) return o;
  const L = 0.85 * R, a = 0.6 * L;
  return o <= a ? o : a + (L - a) * (1 - Math.exp(-(o - a) / (L - a)));
}
const rInOf = (p, side) => (p.rIn ? p.rIn[side < 0 ? 0 : 1] : Infinity);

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
  const cell = (x, z) => { const k = cellKey(x, z); return cells.get(k) || cells.set(k, { items: [], strips: [], lake: [], cave: [], lips: [], stones: [], summit: [] }).get(k); };
  const cut0 = cuts.length ? cuts[0] : 0;
  let tris = 0;
  { // T118: the open ribbon ends and the stepping stones (the same end test as the trail's flat end face, which the snow theme leaves out)
    const walkable = createWalkTest(pieces);
    for (const { rb, s } of per) {
      if (rb.bridge || !s.length) continue;
      for (const l of ribbonLips(rb, walkable, s)) cell(l.q.x, l.q.z).lips.push(l);
    }
    for (const p of pieces) if (p.type === "disc" && p.stone) cell(p.x, p.z).stones.push({ x: p.x, y: p.y, z: p.z, r: p.r, h: p.h || 0, seed: p.seed || 0 });
  }
  const put = (kind, x, y, z, extra = {}) => {
    if ("dEdge" in extra) { // T121: a rock beside the path keeps its whole foot (up to 1.2 r from its middle) 0.4 m off the path edge
      if (extra.dEdge != null && extra.r !== undefined) extra.r = Math.max(0.3, Math.min(extra.r, (extra.dEdge - 0.4) / 1.2));
      delete extra.dEdge;
    }
    cell(x, z).items.push({ kind, x, y, z, ...extra });
  };
  const span = caveSpan(rail, checkpoints); // T114: the cave (null when the stage has fewer than five checkpoints)
  const inCave = (t) => !!span && t >= span.t0 - 1 && t <= span.t1 + 1;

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
        cell((a.x + c.x) / 2, (a.z + c.z) / 2).lake.push({ q: [a, b, c, d], shore: k >= LAKE_PLATE, edge: k === 0 });
        tris += k === 0 ? 4 : 2;
      }
    }
    const lrnd = rng(seed * 104729 + 7);
    for (let i = 0; i < lake.n; i++) {
      const w = R[0][i].w;
      if (w < 0.4) continue;
      const rr = lrnd();
      const at = (k, f = 0) => { const a = R[k][i], b = R[Math.min(R.length - 1, k + 1)][i]; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; };
      let q;
      if (rr < 0.2) { q = at(0, 0.02); put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 0.5 + lrnd() * 0.9, h: 0.4 + lrnd() * 0.6, yaw: lrnd() * 6 }); } // shore rocks at the waterline
      else if (rr < 0.42) { q = at(0, 0.04); put("reeds", q.x, q.y, q.z, {}); } // snowy reeds
      else if (rr < 0.5) { q = at(1, lrnd() * 0.8); put("mound", q.x, q.y, q.z, { w: 3 + lrnd() * 3, d: 2 + lrnd() * 2, h: 0.25 + lrnd() * 0.25, yaw: lrnd() * 6, seed: i }); } // drifts lying on the ice
      else if (rr < 0.53) { q = at(2, lrnd()); put("mound", q.x, q.y, q.z, { w: 4 + lrnd() * 4, d: 3 + lrnd() * 3, h: 0.25 + lrnd() * 0.2, yaw: lrnd() * 6, seed: i + 7 }); }
      if (i % 2 === 0) { // the far shore: pines and boulders on the rise
        const f = lrnd();
        q = at(5, (lrnd() - 0.5) * 0.9);
        if (f < 0.55) put("pine", q.x, q.y, q.z, { scale: 1 + lrnd() * 0.8, turn: lrnd() * 6 });
        else if (f < 0.8) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 1.2 + lrnd() * 1.8, h: 1.5 + lrnd() * 2.5, yaw: lrnd() * 6 });
      }
    }
  }

  // T114: the cave shell. One ring of 9 points every 3 m along the rail from the mouth to the exit (the profile of logic/icicles.js caveProfile,
  // widened where a nook or a side path opens out), jittered a little for facets; the cells hold the quads between neighbouring rings.
  const caveInfo = { rings: 0, clusters: 0, drips: 0 };
  if (span) {
    const mains = [], sides = [];
    for (const { rb, s } of per) { if (rb.bridge) continue; (rb.side ? sides : mains).push(...s); }
    const chain = [];
    for (let t = span.t0; t <= span.t1 + 1e-6; t += SAMPLE) {
      const p = railAt(rail, t), nx = p.tz, nz = -p.tx;
      let half = 3.5, bd = 9, rid = -1;
      for (const q of mains) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < 3) { bd = d; half = q.half; rid = q.rid; } }
      const off = [CAVE.offset, CAVE.offset]; // wall distance beyond the path edge, [left, right]
      for (const q of sides) {
        const dx = q.x - p.x, dz = q.z - p.z, along = dx * p.tx + dz * p.tz, lat = dx * nx + dz * nz;
        if (Math.abs(along) < 6 && Math.abs(lat) > half * 0.5 && Math.abs(q.y - p.y) < 3) { const i = lat < 0 ? 0 : 1; off[i] = Math.max(off[i], Math.abs(lat) + q.half + 2.2 - half); }
      }
      chain.push({ t, p, nx, nz, half, rid, off });
    }
    for (let pass = 0; pass < 2; pass++) { // smooth the wall distance: a max filter first, then averaging
      const o0 = chain.map((c) => c.off.slice());
      chain.forEach((c, i) => { for (let k = 0; k < 2; k++) { let m = o0[i][k]; for (let j = Math.max(0, i - 2); j <= Math.min(chain.length - 1, i + 2); j++) m = Math.max(m, o0[j][k]); c.off[k] = m; } });
    }
    for (let pass = 0; pass < 2; pass++) {
      const o0 = chain.map((c) => c.off.slice());
      chain.forEach((c, i) => { for (let k = 0; k < 2; k++) c.off[k] = (o0[Math.max(0, i - 1)][k] + o0[i][k] * 2 + o0[Math.min(chain.length - 1, i + 1)][k]) / 4; });
    }
    const crnd = rng(seed * 6007 + 3);
    chain.forEach((c, i) => {
      const { p, nx, nz } = c, prof = caveProfile(c.half, c.off[0], c.off[1]);
      c.ring = prof.map(([lat, dy], k) => {
        let l = lat, y = dy;
        if (k > 0 && k < 8) {
          const n1 = noise2(p.x * 0.23 + k * 7.3, p.z * 0.23 + k * 1.9), n2 = noise2(p.x * 0.31 - k * 3.7, p.z * 0.29 + k * 5.1);
          const out = k <= 2 || k >= 6 ? 0.8 * n1 : 0.35 * n1; // walls bulge outward only: the path stays clear
          l += Math.sign(lat || 1) * out; y += (n2 - 0.5) * (k === 1 || k === 7 ? 0.5 : k === 2 || k === 6 ? 0.8 : 1.0);
        }
        return [p.x + nx * l, p.y + y, p.z + nz * l];
      });
    });
    chain.forEach((c, i) => {
      if (i + 1 < chain.length) { cell(c.p.x, c.p.z).cave.push({ a: c.ring, b: chain[i + 1].ring, c: [c.p.x, c.p.y + 3.4, c.p.z], seed: i }); caveInfo.rings++; }
    });
    { // the mouth: a rock facade round the opening, facing the way she comes from
      const c = chain[0];
      cell(c.p.x, c.p.z).cave.push({ facade: true, ring: c.ring, p: c.p, seed: 0 });
    }
    // glowing crystal clusters at the wall feet, icicles on the roof (a few big ones round the mouth and the exit)
    const put2 = (kind, x, y, z, extra) => { cell(x, z).items.push({ kind, x, y, z, ...extra }); };
    chain.forEach((c, i) => {
      const { p, nx, nz } = c;
      for (const side of [-1, 1]) {
        const k = side < 0 ? 0 : 1;
        if (crnd() < 0.5 && i % 2 === 0) {
          const lat = side * (c.half + 0.45 + crnd() * 0.5), x = p.x + nx * lat, z = p.z + nz * lat;
          if (!blocked(x, p.y, z, 0.6, c.rid)) { put2("crystals", x, p.y, z, { seed: i * 2 + k, scale: 0.8 + crnd() * 0.9, dx: -nx * side, dz: -nz * side }); caveInfo.clusters++; }
        }
      }
      const mouth = i < 3 || i > chain.length - 4;
      const n = mouth ? 3 : crnd() < 0.55 ? 1 : 0;
      for (let q = 0; q < n; q++) {
        const kk = [1, 2, 3, 5, 6, 7][Math.floor(crnd() * 6)], r0 = c.ring[kk], r1 = c.ring[kk + 1] || r0, f = crnd();
        const len = mouth ? 1.4 + crnd() * 1.8 : 0.5 + crnd() * 1.3;
        put2("drip", r0[0] + (r1[0] - r0[0]) * f, r0[1] + (r1[1] - r0[1]) * f + 0.2, r0[2] + (r1[2] - r0[2]) * f, { len, r: 0.14 + len * 0.1 });
        caveInfo.drips++;
      }
    });
    for (const g of CAVE.gemsFromCp4) { // a big cluster beside each gem that is tucked against the wall
      const p = railAt(rail, span.tCp4 + g.s), side = g.lat < 0 ? -1 : 1, lat = side * (3.5 + 0.7), nx = p.tz, nz = -p.tx;
      put2("crystals", p.x + nx * lat, p.y, p.z + nz * lat, { seed: 900 + Math.round(g.s), scale: 1.5, dx: -nx * side, dz: -nz * side });
      caveInfo.clusters++;
    }
  }

  for (const { rb, rid, s } of per) {
    if (!s.length) continue;
    // shoulder strips (no bank under bridges: the chasm stays open)
    if (!rb.bridge) {
      for (let i = 0; i + 1 < s.length; i++) cell(s[i].x, s[i].z).strips.push([s[i], s[i + 1]]);
      tris += (s.length - 1) * 6 * 2;
    }
    if (rb.summit) { tris += summitPlan(rb.summit, cell, put, seed); continue; } // T127: the summit lake has its own ice, bank ring, rocks and pines (no roadside decor)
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
          if (roll < 0.1 && (q = spot(2, 6, 1.2))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 0.5 + rnd() * 0.8, h: 0.4 + rnd() * 0.5, yaw: rnd() * 6 });
          else if (roll < 0.2 && (q = spot(1.5, 6, 1.6))) put("mound", q.x, q.y, q.z, { w: 2 + rnd() * 2.5, d: 1.6 + rnd() * 1.6, h: 0.4 + rnd() * 0.4, yaw: rnd() * 6, seed: i });
          else if (roll < 0.34 && (q = spot(0.8, 4, 0.4))) put("reeds", q.x, q.y, q.z, {});
          else if (roll < 0.37 && (q = spot(5, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.8 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1 && isWall) { // T110: the cliff face of a climb ledge: tall painted rock close to the ledge, up to the next ledge
          if (roll < 0.85 && (q = spot(0.6, 3.5, 3.0))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 3 + rnd() * 1.6, h: 4.5 + rnd() * 3.5, yaw: rnd() * 6 });
          else if (roll < 0.88 && (q = spot(5, 9, 2))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1 && isDrop) { // T110: open drop: only a few far pines below
          if (roll < 0.06 && (q = spot(6, 10, 1.4))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 1) { // cliff walls
          if (roll < 0.34 && (q = spot(1.2, 4, 3.2))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 2.2 + rnd() * 2.4, h: 3 + rnd() * 5, yaw: rnd() * 6 });
          else if (roll < 0.4 && (q = spot(4, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.7 + rnd() * 0.4, turn: rnd() * 6 });
        } else if (biome === 2) { // pine forest
          if (roll < 0.56 && (q = spot(2.5, 8, 1.6))) put("pine", q.x, q.y, q.z, { scale: 0.9 + rnd() * 0.7, turn: rnd() * 6 });
          else if (roll < 0.64 && (q = spot(1.5, 5, 1.6))) put("mound", q.x, q.y, q.z, { w: 2 + rnd() * 2, d: 1.6 + rnd() * 1.4, h: 0.4 + rnd() * 0.4, yaw: rnd() * 6, seed: i });
          else if (roll < 0.7 && (q = spot(3, 7, 1))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 0.6 + rnd() * 0.8, h: 0.5 + rnd() * 0.5, yaw: rnd() * 6 });
        } else if (biome === 3) { // rocky chasm edges and fences
          if (roll < 0.3 && (q = spot(1.5, 4.5, 2.6))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 1.6 + rnd() * 2, h: 2.5 + rnd() * 4, yaw: rnd() * 6 });
        } else if (inCave(t)) { // T114: inside the cave the shell, the crystal clusters and the icicles (above) are the walls: only a few low boulders
          if (roll < 0.1 && (q = spot(0.4, 1.0, 0.8))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 0.5 + rnd() * 0.5, h: 0.4 + rnd() * 0.5, yaw: rnd() * 6 });
        } else { // after the cave exit: dusk rock and a few pines
          if (roll < 0.3 && (q = spot(0.9, 3, 3))) put("rock", q.x, q.y, q.z, { dEdge: q.d, r: 1.6 + rnd() * 1.6, h: 2.5 + rnd() * 3.5, yaw: rnd() * 6 });
          else if (roll < 0.4 && (q = spot(4, 8, 2))) put("pine", q.x, q.y, q.z, { scale: 0.8 + rnd() * 0.5, turn: rnd() * 6 });
        }
      }
    });
  }
  let surf = null; // T121: built on the first call (only the Babylon side and the fit tests ask)
  const surfaceAt = (x, z, y0 = -1e9, y1 = 1e9) => (surf || (surf = surfaceIndex(per, lake))).at(x, z, y0, y1);
  const sm = per.find((q) => q.rb.summit);
  const summit = sm ? { ...sm.rb.summit, moon: summitMoon(sm.rb.summit) } : null; // T127
  return { cells, biomeAt, strips: tris, span, cave: caveInfo, surfaceAt, summit };
}

// ---- T127: the summit frozen lake of the Ice Wolf trial (the ribbon's `summit` field, setpieces/wolfLake.js) ----
// The ice disc (its own buffer: the ice lane material, so the near shadows land on it), a soft snow bank ring round it (flattened in the two
// openings) that also covers the square plateau ribbon out to its edges, and a few rocks and pines round the rim. Lake-local frame: a = angle
// from the forward heading towards the right, r = metres from the centre.
export const SUMMIT = {
  segs: 64, iceRings: [0.34, 0.67, 1], // ice disc rings (fractions of r)
  bank: [[-0.35, 0.02], [0.15, 0.3], [0.7, 0.62], [1.5, 0.72], [2.4, 0.45], [3.4, 0.14], [4.4, 0.04]], // [metres beyond r, height over the ice]
  outerLift: 0.03, edgeIn: 0.3, // the flat snow out to 0.3 m inside the plateau's square edge
};
const sstep = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
/** 0 in the middle of an opening .. 1 away from both (lake-local angle a). */
export function summitOpen(sm, a) {
  let k = 1;
  for (const g of sm.gaps || []) {
    const d = Math.abs(Math.atan2(Math.sin(sm.yaw + a - g.heading), Math.cos(sm.yaw + a - g.heading))) * sm.r;
    k = Math.min(k, sstep((d - g.half + 0.6) / 2.6));
  }
  return k;
}
/** The rim's height over the ice at lake-local angle a and radius r (0 on the ice; null beyond the plateau). */
export function summitRimY(sm, a, r) {
  const B = SUMMIT.bank, k = summitOpen(sm, a), d = r - sm.r;
  if (d <= B[0][0]) return 0;
  for (let i = 1; i < B.length; i++) if (d <= B[i][0]) { const [d0, y0] = B[i - 1], [d1, y1] = B[i]; return Math.max(SUMMIT.outerLift, (y0 + ((y1 - y0) * (d - d0)) / (d1 - d0)) * k); }
  return SUMMIT.outerLift;
}
const squareR = (P, a) => P / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); // the plateau's edge (a square of half size P) at angle a
function summitPoint(sm, a, r, dy) {
  const h = sm.yaw + a;
  return { x: sm.x + Math.sin(h) * r, y: sm.y + dy, z: sm.z + Math.cos(h) * r };
}
function summitPlan(sm, cell, put, seed) {
  const c = cell(sm.x, sm.z);
  c.summit.push({ sm });
  // rocks on the bank and pines between the bank and the plateau edge (not in the openings, nothing in the lake)
  const rnd = rng(seed * 4241 + 77);
  const free = (a, w) => summitOpen(sm, a) > 0.999 && summitOpen(sm, a + w / sm.r) > 0.999 && summitOpen(sm, a - w / sm.r) > 0.999;
  for (let i = 0; i < 11; i++) {
    const a = ((i + 0.3 + rnd() * 0.4) / 11) * Math.PI * 2, r = sm.r + 2.6 + rnd() * 1.4;
    if (!free(a, 2.5)) continue;
    const q = summitPoint(sm, a, r, 0);
    put("rock", q.x, q.y, q.z, { r: 0.6 + rnd() * 0.8, h: 0.5 + rnd() * 0.7, yaw: rnd() * 6 });
  }
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5 + (rnd() - 0.5) * 0.6) / 16) * Math.PI * 2, rMax = squareR(sm.plateau, a) - 1.6, r = Math.min(rMax, sm.r + 5 + rnd() * (rMax - sm.r - 5));
    if (r < sm.r + 4.5 || !free(a, 5)) continue;
    const q = summitPoint(sm, a, r, 0);
    put("pine", q.x, q.y, q.z, { scale: 0.9 + rnd() * 0.7, turn: rnd() * 6 });
  }
  const n = SUMMIT.segs;
  return n * (SUMMIT.iceRings.length * 2 - 1) + n * (SUMMIT.bank.length) * 2;
}
/** Where the big moon hangs (over the far side of the lake, high up). */
export function summitMoon(sm) {
  const k = WOLF_ARENA_DEFAULT.sky;
  return { x: sm.x + Math.sin(sm.yaw) * k.ahead, y: sm.y + k.up, z: sm.z + Math.cos(sm.yaw) * k.ahead, r: k.r };
}
// the ice disc (uvs: radial, on the ice lane texture: u from its glassy middle at the centre toward the edge, v round the lake) and the bank ring
function summitGeometry(sm, snow, ice) {
  const n = SUMMIT.segs, R = sm.r, rings = SUMMIT.iceRings.map((f) => f * R);
  const P = (a, r, dy) => { const q = summitPoint(sm, a, r, dy); return [q.x, q.y, q.z]; };
  const iv = (a, r) => { // planar uvs on the lake frame: u across (the lane texture's ice band, 0.33..0.67, its glassy middle along the lake's axis), v along
    const q = summitPoint(sm, a, r, 0), lx = Math.sin(a) * r, lz = Math.cos(a) * r, tone = 0.86 + 0.06 * (r / R);
    ice.positions.push(q.x, q.y, q.z); ice.normals.push(0, 1, 0); ice.colors.push(tone, tone, Math.min(1, tone + 0.06), 1); ice.uvs.push(0.5 + 0.17 * (lx / R), lz / 9);
    return ice.positions.length / 3 - 1;
  };
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    for (let k = 0; k < rings.length; k++) {
      const r0 = k ? rings[k - 1] : 0, r1 = rings[k];
      // Babylon winding for an up-facing face (seen from above, clockwise in x / z: the same as tri() above emits)
      if (k === 0) { const c0 = iv(a0, 0), b = iv(a0, r1), cc = iv(a1, r1); ice.indices.push(c0, cc, b); continue; }
      const A = iv(a0, r0), B = iv(a0, r1), C = iv(a1, r1), D = iv(a1, r0);
      ice.indices.push(A, C, B, A, D, C);
    }
  }
  // the snow bank ring: the bank knots, then flat snow out to the plateau's square edge
  const col = (d, up) => (up ? [SNOW[0], SNOW[1], SNOW[2]] : [SNOW[0] * 0.93 + SNOW_SHADE[0] * 0.07, SNOW[1] * 0.93 + SNOW_SHADE[1] * 0.07, SNOW[2]]);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const ds = SUMMIT.bank.map((b) => b[0]);
    const rowAt = (a) => [...ds.map((d) => R + d), squareR(sm.plateau, a) - SUMMIT.edgeIn];
    const ra = rowAt(a0), rb = rowAt(a1);
    for (let k = 0; k + 1 < ra.length; k++) {
      const p00 = P(a0, ra[k], summitRimY(sm, a0, ra[k])), p01 = P(a0, ra[k + 1], summitRimY(sm, a0, ra[k + 1]));
      const p10 = P(a1, rb[k], summitRimY(sm, a1, rb[k])), p11 = P(a1, rb[k + 1], summitRimY(sm, a1, rb[k + 1]));
      const c = col(k, k >= 3);
      tri(snow, p00, p10, p11, c); tri(snow, p00, p11, p01, c);
    }
  }
}

// T121: the drawn terrain near the paths as triangles in an 8 m grid: every path top (edge to edge), the bank strips without the ground continuation
// (BANK / WALL knots as buildCell draws them, the climb's DROP rows), the lake plate and its far shore. at(x, z, y0, y1) -> the highest of them over
// (x, z) between y0 and y1, or null. The decor items stand on this (and on the T115 ground where none of it lies).
export function surfaceIndex(per, lake) {
  const G = 8, grid = new Map();
  const add = (a, b, c) => {
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]) / G), x1 = Math.floor(Math.max(a[0], b[0], c[0]) / G), z0 = Math.floor(Math.min(a[2], b[2], c[2]) / G), z1 = Math.floor(Math.max(a[2], b[2], c[2]) / G);
    if ((x1 - x0) * (z1 - z0) > 400) return;
    const t = [a, b, c];
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = `${i},${j}`; (grid.get(k) || grid.set(k, []).get(k)).push(t); }
  };
  const quad = (A, B, C, D) => { add(A, B, C); add(A, C, D); };
  for (const { rb, s } of per) {
    if (rb.bridge) continue;
    for (let i = 0; i + 1 < s.length; i++) {
      const a = s[i], b = s[i + 1], E = (p, k) => [p.x + p.tz * p.half * k, p.y, p.z - p.tx * p.half * k];
      quad(E(a, -1), E(b, -1), E(b, 1), E(a, 1));
      for (const side of [-1, 1]) {
        const prof = profileOf(a, side);
        if (prof === DROP) { const A = bankRows(a, side, true, null), B = bankRows(b, side, true, null); for (let j = 0; j + 1 < Math.min(A.length, B.length); j++) quad(A[j], B[j], B[j + 1], A[j + 1]); continue; }
        for (let j = 0; j + 1 < prof.length; j++) quad(stripPoint(a, side, prof[j][0]), stripPoint(b, side, prof[j][0]), stripPoint(b, side, prof[j + 1][0]), stripPoint(a, side, prof[j + 1][0]));
      }
    }
  }
  if (lake) {
    const R = lake.rings, P = (v) => [v.x, v.y, v.z];
    for (let i = 0; i + 1 < lake.n; i++) {
      if (R[0][i].w < 0.02 && R[0][i + 1].w < 0.02) continue;
      for (let k = 0; k + 1 < R.length; k++) quad(P(R[k][i]), P(R[k][i + 1]), P(R[k + 1][i + 1]), P(R[k + 1][i]));
    }
  }
  const at = (x, z, y0, y1) => {
    let best = null;
    for (const [a, b, c] of grid.get(`${Math.floor(x / G)},${Math.floor(z / G)}`) || []) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const y = u * a[1] + v * b[1] + w * c[1];
      if (y >= y0 && y <= y1 && (best === null || y > best)) best = y;
    }
    return best;
  };
  return { at, cells: grid.size };
}

// T121: the height an item stands on at (x, z): the highest drawn surface (surfaceAt: path tops, banks, lake) or the T115 ground, whichever is higher,
// looked for between y - 40 and y + 8 (a ledge far above does not count). Without either: y.
export function standOn(x, z, y, surfaceAt, groundAt) {
  const s = surfaceAt ? surfaceAt(x, z, y - 40, y + 8) : null, g = groundAt ? groundAt(x, z) : null;
  if (s === null && g === null) return y;
  return Math.max(s === null ? -1e9 : s, g === null ? -1e9 : g);
}
// T121: footprint of an item for the fit (and the test): the points under it that must lie in the surface: its centre and a ring (corners and edge middles)
export function footprint(it) {
  const pts = [[it.x, it.z]];
  if (it.kind === "rock") { for (let i = 0; i < 12; i++) { const a = (it.yaw || 0) + (i / 12) * Math.PI * 2; pts.push([it.x + Math.sin(a) * it.r * 1.2, it.z + Math.cos(a) * it.r * 1.2 * 0.85]); } }
  else if (it.kind === "mound") { const c = Math.cos(it.yaw || 0), sn = Math.sin(it.yaw || 0); for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, lx = Math.cos(t) * it.w / 2, lz = Math.sin(t) * it.d / 2; pts.push([it.x + lx * c + lz * sn, it.z - lx * sn + lz * c]); } }
  else if (it.kind === "pine") { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push([it.x + Math.sin(a) * 0.45, it.z + Math.cos(a) * 0.45]); } }
  return pts;
}
// recompute the flat normals of the triangles of g from vertex `from` on (each triangle has its own three vertices; emitted order v0, v1, v2 with
// normal cross(v2 - v0, v1 - v0), as tri() writes them)
function renormal(g, from) {
  const P = g.positions, N = g.normals;
  for (let v = from; v + 2 < P.length / 3; v += 3) {
    const a = v * 3, b = a + 3, c = a + 6, e1 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], e2 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-12) continue;
    for (let k = 0; k < 3; k++) { N[a + k * 3] = n[0] / l; N[a + k * 3 + 1] = n[1] / l; N[a + k * 3 + 2] = n[2] / l; }
  }
}
export const SINK = 0.45; // m: every foot lies this far inside the surface under it (the task asks for 0.4)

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

// T121: a bank strip triangle with one winding for the whole strip: its normal is side * cross(p1 - p0, p2 - p0) (p0 -> p1 runs along the path, p2 lies
// farther out), so a facet that leans out over the drop (an overhang) faces out and down. tri() above would flip it up into the rock, and from outside
// only its back would show (culled: an "invisible slope").
const triSide = (g, p0, p1, p2, col, side) => {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  if (side < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
};

// T114: a triangle that faces `axis` (a point inside the cave): flat normal, so every facet catches the light on its own.
const triIn = (g, p0, p1, p2, col, axis) => {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
  if (n[0] * (axis[0] - c[0]) + n[1] * (axis[1] - c[1]) + n[2] * (axis[2] - c[2]) < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
};
const CAVE_ROCK = [0.5, 0.55, 0.74], CAVE_ICE = [0.62, 0.82, 1.0], CAVE_DEEP = [0.42, 0.5, 0.86];
const CRYSTAL_HUES = [[1.0, 0.56, 0.82], [0.44, 0.72, 1.0], [0.72, 0.56, 1.0], [0.5, 0.95, 1.0]];
// a pointed six-sided crystal spike standing at (x, y, z) leaning along (lx, lz); it goes into the glow buffer (emissive: the colour shows as it is)
function addSpike(g, x, y, z, r, h, lx, lz, col) {
  const n = 6, base = [], mid = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4; base.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); mid.push([x + Math.cos(a) * r * 0.85 + lx * h * 0.7, y + h * 0.72, z + Math.sin(a) * r * 0.85 + lz * h * 0.7]); }
  const tip = [x + lx * h, y + h, z + lz * h], axis = [x + lx * h * 0.35, y + h * 0.4, z + lz * h * 0.35];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, sh = 0.78 + 0.22 * ((i + 1) % 3) / 2;
    const c1 = [col[0] * sh, col[1] * sh, col[2] * sh], c2 = [col[0] * (sh + 0.12), col[1] * (sh + 0.12), col[2] * (sh + 0.12)];
    triIn(g, base[i], base[j], mid[j], c1, axis); triIn(g, base[i], mid[j], mid[i], c1, axis);
    triIn(g, mid[i], mid[j], tip, c2, [x + lx * h * 0.35, y + h * 0.4 + 3, z + lz * h * 0.35]);
  }
}
// a hanging icicle (decor): a five-sided cone, point down, pale ice colour (snow buffer)
function addDrip(g, x, y, z, len, r) {
  const n = 5, ring = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + x; ring.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); }
  const tip = [x, y - len, z], axis = [x, y - len * 0.5, z];
  for (let i = 0; i < n; i++) triIn(g, ring[i], ring[(i + 1) % n], tip, i % 2 ? [0.78, 0.9, 1.0] : [0.66, 0.82, 0.98], [x + (ring[i][0] - x) * 4, y - len * 0.5, z + (ring[i][2] - z) * 4]);
  void axis;
}

// ---- T118: broken rock lips, snow cornices, curled bank ends and snow rims on stepping stones ----
// ribbonLips(rb, walkable, samples) -> the lips of one ribbon (rb = the ribbon piece): one per end where the path does not carry on (the same test as the
// trail's old flat end face: decor/trail.js continues). A lip = { q (the end's centre point: x, y, z, tx, tz), out (+1 end, -1 start), k (tan of the cut
// angle), hw, gapW (metres to the next walkable ground, 30 when none), p (the end sample: the bank strip's last ring), seed }.
export const LIP = {
  STEP: 1.2,                                            // m between stations along the lip
  OV_MAX: 0.24,                                         // the snow overhangs the collision edge by 0.06 .. OV_MAX m (the task limit is 0.25)
  DEPTH: [0.9, 2.1, 3.8, 6.0, 8.6, 11.5],               // rock rows below the cornice's underside
  BASE: [0.1, 0.0, -0.4, -1.0, -1.7, -2.5],             // their mean offset along the outward normal (the face leans back under the path)
  AMP: [0.25, 0.4, 0.5, 0.55, 0.5, 0.4],                // wobble of each row (m)
  EXT: 1.4,                                             // the lip reaches this far beyond the path edge (the trail's bank width)
};
const frac = (v) => v - Math.floor(v);
const hsh = (a, b = 0, c = 0) => frac(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
export function ribbonLips(rb0, walkable, samples) {
  const rb = createRibbon(rb0);
  if (!rb || !samples.length) return [];
  const hw = rb.hw, out = [];
  const ends = [{ out: -1, q: ribbonPointAt(rb, 0), k: rb.startK || 0, p: samples[0] }, { out: 1, q: ribbonPointAt(rb, rb.length), k: rb.endK || 0, p: samples[samples.length - 1] }];
  for (const e of ends) {
    if (continues(e.q, e.out, hw, walkable, e.k)) continue;
    let gapW = 30;
    scan: for (let d = 0.3; d <= 30; d += 0.3) for (const f of [0, 0.5, -0.5]) {
      const a = e.out * d + e.k * f * hw;
      if (walkable(e.q.x + e.q.tx * a - e.q.tz * f * hw, e.q.z + e.q.tz * a + e.q.tx * f * hw, e.q.y)) { gapW = d; break scan; }
    }
    out.push({ q: e.q, out: e.out, k: e.k, hw, gapW, p: e.p, seed: Math.round(Math.abs(e.q.x * 7 + e.q.z * 13)) % 9973 });
  }
  return out;
}

const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ROCK_TOP = [0.6, 0.65, 0.84], ROCK_DEEP = [0.34, 0.38, 0.6];
// a triangle whose normal points away from `inside` (a point inside the solid), vertices out as p0, p2, p1 (Babylon), flat normal
function away(g, p0, p1, p2, col, inside) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return;
  const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
  if (n[0] * (c[0] - inside[0]) + n[1] * (c[1] - inside[1]) + n[2] * (c[2] - inside[2]) < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}

// the snow bank strip's point (the same as buildCell's ring()) at d metres beyond the path edge of sample p, side -1 left / +1 right
// T121: on the lake side the bump fades out with the lake weight (it pushed the bank up through the ice plate in patches)
export function stripPoint(p, side, d) {
  const prof = profileOf(p, side), o = squeeze(p.half + d, rInOf(p, side)), bump = prof === BANK && side === 1 ? 1 - 0.9 * (p.lw || 0) : 1;
  return [p.x + p.tz * side * o, p.y + (prof !== BANK ? profY(prof, d) : side === 1 ? bankYLake(d, p.lw || 0) : bankY(d)) + (noise2(p.x * 0.3, p.z * 0.3) - 0.5) * (d > 1 ? 0.5 : 0.05) * bump, p.z - p.tx * side * o];
}

// T118 pass 2: a small faceted chunk (an octahedron with wobbly corners) at c, radius r: broken snow or a boulder at the end of a crack
function addChunk(g, c, r, col, seed) {
  const w = (k) => 0.75 + 0.5 * hsh(seed, k, 90), v = [[r * w(0), 0, 0], [-r * w(1), 0, 0], [0, r * 0.7 * w(2), 0], [0, -r * 0.5 * w(3), 0], [0, 0, r * w(4)], [0, 0, -r * w(5)]].map((q) => [c[0] + q[0], c[1] + q[1] + r * 0.3, c[2] + q[2]]);
  const [px, nx, up, dn, pz, nz] = v;
  for (const [a, b, d] of [[px, up, pz], [pz, up, nx], [nx, up, nz], [nz, up, px], [px, pz, dn], [pz, nx, dn], [nx, nz, dn], [nz, px, dn]]) away(g, a, b, d, col, c);
}

// lipGeometry(lip, rock, snow, groundAt?) adds the lip to two buffers ({ positions, normals, colors, indices }) and returns its triangle count.
//   cornice (snow)   a rounded, uneven snow lip along the cut: flat on the path edge (+0.03), crown just past the edge (at most LIP.OV_MAX beyond it), tucked under
//   rock face (rock) 6 rows of faceted rock hanging from the cornice, bulging and receding along the lip, knuckles and cracks, leaning back under the path;
//                    the last row ends in ragged points; rows meet the ground (groundAt(x, z), when given) and stop there
//   icicles (snow)   a few small cones under the cornice
//   bank end (snow)  the bank strip's last ring curls down and out into the hillside, on both sides
export function lipGeometry(l, rock, snow, groundAt = null) {
  const { q, out, k, hw } = l, before = rock.indices.length / 3 + snow.indices.length / 3;
  const lx = -q.tz, lz = q.tx, cl = Math.hypot(1, k);
  const nx = (out * (q.tx - lx * k)) / cl, nz = (out * (q.tz - lz * k)) / cl; // outward, perpendicular to the cut line
  const gs = Math.max(0.35, Math.min(1, l.gapW / 5)), seed = l.seed;
  // stations along the cut, from the left edge of the bank to the right
  const ts = [-(hw + LIP.EXT), -(hw + 0.6)];
  const narrow = l.gapW <= 3, m = Math.max(1, Math.ceil((2 * hw) / (narrow ? 0.8 : LIP.STEP))); // T118 pass 2: a narrow gap (gap run slot) gets a finer, jagged outline
  for (let i = 0; i <= m; i++) ts.push(-hw + (2 * hw * i) / m);
  ts.push(hw + 0.6, hw + LIP.EXT);
  const N = ts.length, W = LIP.DEPTH.length;
  const tcol = (d) => (d <= 0 ? 0 : d <= 0.6 ? (-0.35 * d) / 0.6 : -0.35 - (2.25 * (d - 0.6)) / 0.8); // the trail's bank column
  const topDy = (t) => {
    const d = Math.abs(t) - hw;
    if (d <= 1e-9) return 0;
    const side = t > 0 ? -1 : 1, strip = stripPoint(l.p, side, Math.min(d, 1.4))[1] - l.p.y;
    return Math.max(tcol(d), d < 0.3 ? Math.min(strip, 0) : strip);
  };
  const stat = ts.map((t, i) => {
    const edgeFade = 1 - Math.min(1, Math.max(0, (Math.abs(t) - hw) / LIP.EXT)) * 0.7; // the cornice thins toward the bank
    let ov = (0.06 + (LIP.OV_MAX - 0.06) * hsh(seed, i, 1)) * edgeFade, nd = 0;
    const thick = (0.45 + 0.4 * hsh(seed, i, 2)) * edgeFade + 0.1;
    if (narrow && Math.abs(t) <= hw + 0.7) { // teeth reach out over the gap (up to 0.3 m), notches cut back into the edge (up to 0.25 m): a zigzag with a slow bulge, new on every lip
      const raw = 0.04 + 0.26 * (0.6 * (2 * hsh(seed, i, 6) - 1) + 0.4 * Math.sin(i * 0.8 + seed * 0.37));
      ov = Math.max(0.02, Math.min(0.3, raw)) * edgeFade; nd = Math.min(0.25, Math.max(0, -raw));
    }
    const X = q.x + lx * t + q.tx * k * t, Z = q.z + lz * t + q.tz * k * t, Y = q.y + topDy(t);
    return { t, X, Z, Y, ov, nd, thick };
  });
  const P = (s, off, y) => [s.X + nx * off, y, s.Z + nz * off];
  // cornice cross-section [offset, dy]
  const prof = (s) => [[-0.35 - s.nd, 0.03], [0.5 * s.ov - s.nd, s.nd > 0 ? 0.03 : 0.06], [s.ov - s.nd, -0.1], [s.ov * 0.85 - s.nd, -s.thick * 0.6], [s.ov * 0.2 - s.nd, -s.thick]];
  const cor = stat.map((s) => prof(s).map(([o, dy]) => P(s, o, s.Y + dy)));
  const snowCol = (i, j) => mixc(SNOW, SNOW_SHADE, 0.1 + 0.25 * hsh(seed, i, 3 + j) + 0.12 * j);
  for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < 5; j++) {
    const a = cor[i][j], b = cor[i + 1][j], c = cor[i + 1][j + 1], d = cor[i][j + 1], inside = [(a[0] + b[0]) / 2 - nx * 0.25, (a[1] + d[1]) / 2 - 0.2, (a[2] + b[2]) / 2 - nz * 0.25];
    const col = snowCol(i, j);
    away(snow, a, b, c, col, inside); away(snow, a, c, d, col, inside);
  }
  // notches: a dark rock patch lies on the path edge where the lip is cut back (at most 0.25 m, under the collision edge tolerance) and a wall drops from it under the path
  for (let i = 0; narrow && i + 1 < N; i++) {
    const a = stat[i], b = stat[i + 1];
    if ((a.nd <= 0 && b.nd <= 0) || Math.abs(a.t) > hw || Math.abs(b.t) > hw) continue;
    const ya = a.Y + 0.025, yb = b.Y + 0.025, pa = P(a, -a.nd, ya), pb = P(a, 0, ya), qa = P(b, -b.nd, yb), qb = P(b, 0, yb);
    const dark = mixc(ROCK_DEEP, [0.2, 0.22, 0.4], 0.5), up = [(pa[0] + qb[0]) / 2, (pa[1] + qb[1]) / 2 - 1, (pa[2] + qb[2]) / 2];
    away(rock, pa, pb, qb, dark, up); away(rock, pa, qb, qa, dark, up);
    const c4a = cor[i][4], c4b = cor[i + 1][4], ins = [(pb[0] + qb[0]) / 2 - nx * 3, (pb[1] + qb[1]) / 2 - 1, (pb[2] + qb[2]) / 2 - nz * 3];
    away(rock, pb, qb, c4b, mixc(ROCK_DEEP, ROCK_TOP, 0.2), ins); away(rock, pb, c4b, c4a, mixc(ROCK_DEEP, ROCK_TOP, 0.2), ins);
  }
  // rock rows: row 0 = the cornice underside, then W rows below
  const bump = stat.map(() => new Array(W).fill(0));
  stat.forEach((s, i) => {
    const h = hsh(seed, i, 4), h2 = hsh(seed, i, 5);
    if (Math.abs(s.t) > hw + 0.7) return;
    if (h > 0.76) { const a = 0.35 + 0.45 * h2; for (let r = 0; r < W; r++) { const w = [0.5, 1, 0.9, 0.5, 0.2, 0][r] * a; bump[i][r] += w; if (i > 0) bump[i - 1][r] += w * 0.5; if (i + 1 < N) bump[i + 1][r] += w * 0.5; } }
    else if (h < 0.14) { const a = 0.4 + 0.3 * h2; for (let r = 0; r < 5; r++) bump[i][r] -= [0.4, 1, 1, 0.8, 0.5][r] * a; }
  });
  const gnd = (x, z) => (groundAt ? groundAt(x, z) - 0.4 : -1e9);
  const rows = [cor.map((c) => c[4])];
  for (let r = 0; r < W; r++) {
    rows.push(stat.map((s, i) => {
      const hh = hsh(seed, i, 10 + r), edgeK = Math.abs(s.t) > hw + 0.7 ? 0.5 : 1;
      let off = LIP.BASE[r] + (hh - 0.5) * 2 * LIP.AMP[r] * gs * edgeK + bump[i][r] * gs;
      off = Math.min(off, 0.4 * l.gapW);
      const y = s.Y - s.thick - LIP.DEPTH[r] * (1 + 0.22 * (hsh(seed, i, 30 + r) - 0.5) * 2);
      const x = s.X + nx * off, z = s.Z + nz * off;
      return [x, Math.max(y, gnd(x, z)), z];
    }));
  }
  const rockCol = (r, i) => { const tone = 0.86 + 0.28 * hsh(seed, i, 50 + r); const c = mixc(ROCK_TOP, ROCK_DEEP, r / W); return [c[0] * tone, c[1] * tone, c[2] * tone]; };
  for (let r = 0; r < W; r++) for (let i = 0; i + 1 < N; i++) {
    const a = rows[r][i], b = rows[r][i + 1], c = rows[r + 1][i + 1], d = rows[r + 1][i], ctr = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], inside = [ctr[0] - nx * 3, ctr[1], ctr[2] - nz * 3];
    const col = rockCol(r, i);
    if ((i + r) & 1) { away(rock, a, b, d, col, inside); away(rock, b, c, d, mixc(col, ROCK_DEEP, 0.08), inside); } else { away(rock, a, b, c, col, inside); away(rock, a, c, d, mixc(col, ROCK_DEEP, 0.08), inside); }
  }
  // ragged bottom: a point hangs between every two stations of the last row
  for (let i = 0; i + 1 < N; i++) {
    const a = rows[W][i], b = rows[W][i + 1], x = (a[0] + b[0]) / 2 - nx * 0.8, z = (a[2] + b[2]) / 2 - nz * 0.8, y = Math.min(a[1], b[1]) - 1.5 - 3 * hsh(seed, i, 70);
    const tip = [x, Math.max(y, gnd(x, z)), z], ctr = [(a[0] + b[0] + x) / 3, (a[1] + b[1] + tip[1]) / 3, (a[2] + b[2] + z) / 3];
    away(rock, a, b, tip, rockCol(W, i), [ctr[0] - nx * 3, ctr[1], ctr[2] - nz * 3]);
  }
  // icicles under some of the cornice
  for (let i = 1; i + 1 < N - 1; i++) if (hsh(seed, i, 80) > 0.84) {
    const c = cor[i][3], len = 0.35 + 0.65 * hsh(seed, i, 81), r = 0.09 + 0.05 * hsh(seed, i, 82);
    addDrip(snow, c[0], c[1] + 0.02, c[2], len, r);
  }
  // the bank end of a narrow gap: the bank tongues out over the crack and closes it a few metres from the path, with broken snow and a boulder at the end
  if (narrow) for (const side of [-1, 1]) {
    const pr = profileOf(l.p, side), cols = [], reach = [0.2, 0.5, l.gapW / 2 + 0.25];
    for (let j = 1; j < pr.length; j++) {
      const A = stripPoint(l.p, side, pr[j][0]), tl = -side * (hw + pr[j][0]), oA = (A[0] - (q.x + lx * tl + q.tx * k * tl)) * nx + (A[2] - (q.z + lz * tl + q.tz * k * tl)) * nz; // where the (square) bank end lies against the angled cut
      const e = Math.max(0.05, reach[Math.min(j - 1, 2)] * (0.85 + 0.3 * hsh(seed, j, 120 + side)) - oA);
      cols.push([A, [A[0] + nx * e, Math.max(A[1] - 0.2 - 0.1 * j, gnd(A[0] + nx * e, A[2] + nz * e) - 0.2), A[2] + nz * e]]);
    }
    for (let j = 0; j + 1 < cols.length; j++) {
      const a = cols[j][0], b = cols[j + 1][0], c = cols[j + 1][1], d = cols[j][1], col = mixc(SNOW, SNOW_SHADE, (j + 1) / 3), inside = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 1, (a[2] + c[2]) / 2];
      away(snow, a, b, c, col, inside); away(snow, a, c, d, col, inside);
    }
    for (const [dd, k] of [[2.6, 0], [4.2, 1], [5.6, 2]]) { // broken snow chunks along the crack, a boulder where it closes
      const A = stripPoint(l.p, side, dd), c = [A[0] + nx * (0.15 + 0.2 * hsh(seed, k, 130 + side)), A[1] + 0.02, A[2] + nz * (0.15 + 0.2 * hsh(seed, k, 130 + side))];
      if (k < 2) addChunk(snow, c, 0.22 + 0.2 * hsh(seed, k, 131), mixc(SNOW, SNOW_SHADE, 0.2 + 0.3 * k), seed + k + 7 * side);
      else { addChunk(rock, c, 0.5 + 0.25 * hsh(seed, 5, 132 + side), mixc(ROCK_TOP, ROCK_DEEP, 0.3), seed + 11 * side); addChunk(snow, [c[0], c[1] + 0.3, c[2]], 0.28, SNOW, seed + 3); }
    }
  }
  // the bank end: the strip's last ring curls down and out, on both sides
  for (const side of narrow ? [] : [-1, 1]) {
    const pr = profileOf(l.p, side), cols = [];
    for (let j = 2; j < pr.length; j++) {
      const A = stripPoint(l.p, side, pr[j][0]);
      cols.push([A, [A[0] + nx * (0.5 + 0.15 * j), A[1] - 0.55 - 0.25 * j, A[2] + nz * (0.5 + 0.15 * j)], [A[0] + nx * (1.1 + 0.35 * j), A[1] - 1.6 - 0.9 * j, A[2] + nz * (1.1 + 0.35 * j)]].map((v) => [v[0], Math.max(v[1], gnd(v[0], v[2]) - 0.2), v[2]]));
    }
    for (let j = 0; j + 1 < cols.length; j++) for (let r = 0; r < 2; r++) {
      const a = cols[j][r], b = cols[j + 1][r], c = cols[j + 1][r + 1], d = cols[j][r + 1], col = mixc(SNOW, SNOW_SHADE, (j + 2) / 3), inside = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 1, (a[2] + c[2]) / 2];
      away(snow, a, b, c, col, inside); away(snow, a, c, d, col, inside);
    }
  }
  return rock.indices.length / 3 + snow.indices.length / 3 - before;
}

// A stepping stone's snow rim: a rounded cornice ring round its top edge (flat on the top, crown at most LIP.OV_MAX beyond the stone's radius, tucked under)
export function stoneRimGeometry(st, snow) {
  const before = snow.indices.length / 3, top = st.y + (st.h || 0) / 2, n = 14, seed = (st.seed || 0) * 13 + Math.abs(Math.round(st.x * 3 + st.z * 5)) % 977;
  const sec = (j) => { const ov = 0.06 + (LIP.OV_MAX - 0.06) * hsh(seed, j, 1), th = 0.4 + 0.35 * hsh(seed, j, 2); return [[-0.45 * st.r, 0.03], [0.45 * ov, 0.05], [ov, -0.1], [ov * 0.85, -th * 0.6], [-ov * 0.1, -th]]; };
  const ring = Array.from({ length: n }, (_, j) => {
    const a = ((j + 0.3 * (hsh(seed, j, 3) - 0.5)) / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    return sec(j).map(([o, dy]) => [st.x + s * (st.r + o), top + dy, st.z + c * (st.r + o)]);
  });
  for (let j = 0; j < n; j++) for (let r = 0; r < 4; r++) {
    const j2 = (j + 1) % n, a = ring[j][r], b = ring[j2][r], c = ring[j2][r + 1], d = ring[j][r + 1], col = mixc(SNOW, SNOW_SHADE, 0.1 + 0.25 * hsh(seed, j, 4 + r) + 0.12 * r), inside = [st.x, (a[1] + d[1]) / 2 - 0.3, st.z];
    away(snow, a, b, c, col, inside); away(snow, a, c, d, col, inside);
  }
  return snow.indices.length / 3 - before;
}

// T118 pass 2: organic bank faces. Where a bank strip falls away over a drop (the climb's DROP profile) or hangs over a gap, a chasm or the valley, its face is an
// irregular painted-rock face instead of a smooth slab: more knots, lateral and height wobble (knuckles), steep facets go to the rock buffer, snow stays on the
// gentle top, and extra rows run down and out until they meet the T115 ground (groundAt), so there is no straight bottom line.
const DROP_KNOTS = [-0.6, 0.9, 2, 3.5, 5.5, 8, 10];
const ROCK_NY_BANK = 0.72;
const EXT_ROWS = 7;
// T121: a strip whose outer edge is more than EXT_MIN above the ground continues down to it (was 0.8 m: thin shelves stood out over lower ground); the
// continuation runs out at most EXT_MAX rows (the later ones drop faster, the last one lies on the ground), and never steps back under itself.
export const EXT_MIN = 0.3, EXT_MAX = 24;
export function bankRows(p, side, full, groundAt) {
  const prof = profileOf(p, side), last = prof[prof.length - 1][0], out = [p.tz * side, -p.tx * side];
  const R = rInOf(p, side), lim = 0.85 * R, offOf = (q) => (q[0] - p.x) * out[0] + (q[2] - p.z) * out[1]; // T121: inside a bend nothing goes past lim
  const pt = (d, k) => { // station point at d metres beyond the edge, wobbled
    const base = stripPoint(p, side, Math.min(d, last)), amp = d <= 0.3 || (!full && d >= last) ? 0 : Math.min(1.4, 0.3 + 0.2 * d), big = d <= 1.2 || (!full && d >= last) ? 0 : (noise2(p.x * 0.11 + 4, p.z * 0.11 - 2, 33) - 0.5) * 2 * 2.6 * Math.min(1, d / 8), h1 = hsh(p.x * 1.7 + 3, p.z * 1.3, k), h2 = hsh(p.x * 0.9, p.z * 2.1 + 5, k + 40);
    const kn = hsh(p.x * 0.37, p.z * 0.41, 9) > 0.78 && d > 1.5 && (full || d < last) ? 0.9 : 0; // a knuckle: this station bulges
    let w = (h1 - 0.5) * 2 * amp + kn + big;
    if (R < Infinity) { const o = offOf(base); w = squeeze(o + w, R) - o; }
    return [base[0] + out[0] * w, base[1] + (d > 0.3 && (full || d < last) ? (h2 - 0.5) * 0.9 : 0), base[2] + out[1] * w];
  };
  const rows = [];
  if (full) DROP_KNOTS.forEach((d, k) => rows.push(pt(d, k)));
  else rows.push(pt(last, 6));
  for (let k = 1; k < rows.length; k++) { // T121: each row lies at least 0.3 m farther out than the one above it (the wobble folded faces back into the slope)
    const need = Math.min(offOf(rows[k - 1]) + 0.3, lim), o = offOf(rows[k]);
    if (o < need) rows[k] = [rows[k][0] + out[0] * (need - o), rows[k][1], rows[k][2] + out[1] * (need - o)];
  }
  if (groundAt) {
    const y0 = rows[rows.length - 1][1], gy0 = groundAt(rows[rows.length - 1][0], rows[rows.length - 1][2]);
    if (y0 - gy0 > EXT_MIN) { // T121: (was: always for the drop side) a face whose foot is already in the ground went back up to it (a face looking into the slope)
      let prev = rows[rows.length - 1];
      for (let k = 1; k <= EXT_MAX; k++) {
        const h1 = hsh(p.x * 2.3 + 1, p.z * 1.9, 100 + k), gPrev = groundAt(prev[0], prev[2]);
        let step = Math.max(0.5, 1.3 + (h1 - 0.5) * 1.6 + (noise2(p.x * 0.11 + 4, p.z * 0.11 - 2, 33) - 0.5) * 1.2);
        if (R < Infinity) step = Math.max(0, Math.min(step, lim - offOf(prev))); // inside a tight bend the face drops straight down instead of folding
        const x = prev[0] + out[0] * step, z = prev[2] + out[1] * step;
        const fall = k <= EXT_ROWS ? 3.2 + (h1 - 0.5) : Math.max(3.2, 0.35 * (prev[1] - gPrev) + 1.5); // a long way down (the valley): bigger drops
        const g = groundAt(x, z) - 0.1;
        if (g >= prev[1]) { prev = [x, prev[1], z]; rows.push(prev); break; } // the ground rises to meet the face: the last row goes flat into it
        const y = k === EXT_MAX ? g : Math.max(prev[1] - fall, g);
        prev = [x, y, z]; rows.push(prev);
        if (y <= g + 1e-6) break;
      }
    }
  }
  return rows;
}
function bankTri(snow, rock, a, b, c, side, depthK) { // steep facets are rock, gentle ones snow
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  const ny = Math.abs(n[1]) / len, h = hsh(a[0] * 3.1, a[2] * 2.3, 5);
  if (ny < ROCK_NY_BANK) { const tone = 0.86 + 0.28 * h, c0 = mixc(ROCK_TOP, ROCK_DEEP, Math.min(1, depthK / 8)); triSide(rock, a, b, c, [c0[0] * tone, c0[1] * tone, c0[2] * tone], side); }
  else triSide(snow, a, b, c, mixc(SNOW, SNOW_SHADE, 0.1 + 0.4 * h + 0.3 * Math.min(1, depthK / 4)), side);
}
function organicStrip(snow, rock, a, b, side, full, groundAt) {
  const A = bankRows(a, side, full, groundAt), B = bankRows(b, side, full, groundAt), n = Math.min(A.length, B.length);
  for (let j = 0; j + 1 < n; j++) { bankTri(snow, rock, A[j], B[j], B[j + 1], side, j); bankTri(snow, rock, A[j], B[j + 1], A[j + 1], side, j); }
}

// One side of the snow bank strip between path samples a and b (side -1 left, +1 right) into the snow and rock buffers. T121: one winding for the whole
// strip (triSide; was: every triangle forced to face up), and with groundAt every strip whose outer edge stands more than EXT_MIN over the ground
// continues down to it (the climb's wall side too: its crest stood up to 7 m over the ground, a sheet seen from behind from the ledge above).
export function stripGeometry(a, b, side, snow, rock, groundAt = null) {
  const prof = profileOf(a, side);
  if (prof === DROP) { organicStrip(snow, rock, a, b, side, true, groundAt); return; } // T118 pass 2: the climb's drop side is a rock face
  for (let j = 0; j + 1 < prof.length; j++) {
    const A = stripPoint(a, side, prof[j][0]), B = stripPoint(b, side, prof[j][0]), C = stripPoint(b, side, prof[j + 1][0]), D = stripPoint(a, side, prof[j + 1][0]);
    const col = [SNOW[0] + (SNOW_SHADE[0] - SNOW[0]) * j / 3, SNOW[1] + (SNOW_SHADE[1] - SNOW[1]) * j / 3, SNOW[2] + (SNOW_SHADE[2] - SNOW[2]) * j / 3];
    triSide(snow, A, B, C, col, side); triSide(snow, A, C, D, col, side);
  }
  if (groundAt) organicStrip(snow, rock, a, b, side, false, groundAt); // T118 pass 2: a bank hanging over a drop continues as a rock face down to the ground
}

// T121: the foot ring of a boulder or a drift into the surface. P = positions, isFoot(y) picks the foot vertices, S(x, z) = the surface height there.
// Each foot corner goes to SINK under the lowest of the surface under it and under the middles of its two edges (so the whole edge lies in the
// surface too); cap (optional) = it never rises above this. The corners are found round (cx, cz) by angle.
const memoXZ = (f) => { // the same corner is asked again on every pass (an item has a few dozen points: a short list beats string keys)
  const xs = [], zs = [], vs = [];
  return (x, z) => { for (let i = 0; i < xs.length; i++) if (xs[i] === x && zs[i] === z) return vs[i]; const v = f(x, z); xs.push(x); zs.push(z); vs.push(v); return v; };
};
const WIDEN = 1.25; // 1.21 is the least that keeps every face of a six-sided boulder (rings turned 0.25 rad) looking up
export function sinkFoot(P, isFoot, cx, cz, S, cap = Infinity, widen = false) {
  if (widen) { // T121: the foot ring reaches at least WIDEN x the widest ring above it (the boulder's rings are turned against each other: a narrower foot leans in, an overhang)
    let rUp = 0;
    for (let i = 0; i < P.length; i += 3) if (!isFoot(P[i + 1])) rUp = Math.max(rUp, Math.hypot(P[i] - cx, P[i + 2] - cz));
    for (let i = 0; i < P.length; i += 3) if (isFoot(P[i + 1])) { const r = Math.hypot(P[i] - cx, P[i + 2] - cz); if (r > 1e-9 && r < rUp * WIDEN) { const k = (rUp * WIDEN) / r; P[i] = cx + (P[i] - cx) * k; P[i + 2] = cz + (P[i + 2] - cz) * k; } }
  }
  const list = []; // the corners (copies of a vertex share exactly the same x, z)
  for (let i = 0; i < P.length; i += 3) if (isFoot(P[i + 1])) {
    let c = null;
    for (const q of list) if (q.x === P[i] && q.z === P[i + 2]) { c = q; break; }
    if (!c) list.push(c = { x: P[i], z: P[i + 2], a: Math.atan2(P[i] - cx, P[i + 2] - cz), at: [] });
    c.at.push(i);
  }
  list.sort((u, v) => u.a - v.a);
  const n = list.length;
  list.forEach((c, k) => {
    let low = S(c.x, c.z);
    for (const o of [list[(k + n - 1) % n], list[(k + 1) % n]]) if (n > 1) low = Math.min(low, S((c.x + o.x) / 2, (c.z + o.z) / 2));
    const y = Math.min(cap, low - SINK);
    for (const i of c.at) P[i + 1] = y;
  });
  return n;
}

// opts.lakeOnly (T110): only the frozen lake plate and its far shore (a far view from the cliff top): no banks, no items.
// T121: surfaceAt (snowDecorPlan(...).surfaceAt) and / or groundAt given: the pines, boulders and drifts are fitted into the surface under them.
export function buildCell(cell, { lakeOnly = false, groundAt = null, surfaceAt = null } = {}) {
  const fit = !!(groundAt || surfaceAt);
  const opaque = newBuf(), snow = newBuf(), rock = newBuf(), woodAcc = newBuf(), lakeBuf = newBuf(), glow = newBuf(), summitIce = { ...newBuf(), uvs: [] };
  for (const { sm } of lakeOnly ? [] : cell.summit || []) summitGeometry(sm, snow, summitIce); // T127: the summit lake (ice disc + snow bank ring)
  // snow bank strips
  for (const [a, b] of lakeOnly ? [] : cell.strips) for (const side of [-1, 1]) stripGeometry(a, b, side, snow, rock, groundAt);
  // T118: the broken rock lips and snow cornices at the open path ends, the snow rims of the stepping stones
  for (const l of lakeOnly ? [] : cell.lips || []) lipGeometry(l, rock, snow, groundAt);
  for (const st of lakeOnly ? [] : cell.stones || []) stoneRimGeometry(st, snow);
  // T109: the frozen lake plate (white vertex colour, world UVs for the ice sheet) and the far shore (snow)
  const lakeUv = [];
  for (const { q, shore, edge } of cell.lake) {
    const [a, b, c, d] = q.map((v) => [v.x, v.y, v.z]);
    if (shore) { const col = [SNOW[0] * 0.95, SNOW[1] * 0.95, SNOW[2]]; tri(snow, a, b, c, col); tri(snow, a, c, d, col); continue; }
    for (const t3 of [[a, b, c], [a, c, d]]) {
      const [p0, p1, p2] = t3, e1 = [p1[0] - p0[0], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[2] - p0[2]];
      const flip = e1[1] * e2[0] - e1[0] * e2[1] > 0 ? 0 : 1; // face up
      const base = lakeBuf.positions.length / 3, order = flip ? [p0, p1, p2] : [p0, p2, p1]; // Babylon winding, like tri() above
      for (const v of order) { lakeBuf.positions.push(v[0], v[1], v[2]); lakeBuf.normals.push(0, 1, 0); lakeBuf.colors.push(1, 1, 1, 1); lakeUv.push(v[0] / ICE_SHEET_M, v[2] / ICE_SHEET_M); }
      lakeBuf.indices.push(base, base + 1, base + 2);
    }
    if (edge) { // T121: the plate's edge on the path side runs down LAKE_SKIRT m (an icy bevel) into the bank, so it never stands out as a thin sheet
      const ix = a[0] - d[0], iz = a[2] - d[2], il = Math.hypot(ix, iz) || 1, inx = ix / il, inz = iz / il;
      const A2 = [a[0] + inx * 0.5, a[1] - LAKE_SKIRT, a[2] + inz * 0.5], B2 = [b[0] + inx * 0.5, b[1] - LAKE_SKIRT, b[2] + inz * 0.5];
      for (const [p0, p1, p2] of [[a, b, B2], [a, B2, A2]]) {
        const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (l < 1e-9) continue;
        let order = [p0, p2, p1];
        if (n[0] * inx + n[1] * 0.3 + n[2] * inz < 0) { order = [p0, p1, p2]; n = [-n[0], -n[1], -n[2]]; } // faces the path (and up)
        const base = lakeBuf.positions.length / 3;
        for (const v of order) { lakeBuf.positions.push(v[0], v[1], v[2]); lakeBuf.normals.push(n[0] / l, n[1] / l, n[2] / l); lakeBuf.colors.push(0.86, 0.9, 0.96, 1); lakeUv.push(v[0] / ICE_SHEET_M, (v[2] + v[1]) / ICE_SHEET_M); }
        lakeBuf.indices.push(base, base + 1, base + 2);
      }
    }
  }
  lakeBuf.uvs = lakeUv;
  // T114: the cave shell (quads between two neighbouring rings, facing the inside) and the mouth facade
  for (const cv of lakeOnly ? [] : cell.cave || []) {
    if (cv.facade) {
      const { ring, p } = cv, cx = p.x, cy = p.y + 3.6, cz = p.z, k = 2.4;
      const outer = ring.map((r, i) => (i === 0 || i === 8 ? [r[0] + (r[0] - cx) * 0.9 - p.tx * 1.4, p.y - 6, r[2] + (r[2] - cz) * 0.9 - p.tz * 1.4] : [cx + (r[0] - cx) * k - p.tx * 1.6, cy + (r[1] - cy) * k, cz + (r[2] - cz) * k - p.tz * 1.6]));
      const axis = [p.x - p.tx * 30, p.y + 6, p.z - p.tz * 30]; // she comes from behind the mouth: the facade faces her
      for (let i = 0; i < 8; i++) {
        const sh = noise2(ring[i][0] * 0.5, ring[i][2] * 0.5);
        const col = i < 2 || i > 5 ? CAVE_ROCK : [CAVE_ROCK[0] + 0.1 * sh, CAVE_ROCK[1] + 0.12 * sh, CAVE_ROCK[2] + 0.1 * sh];
        triIn(rock, ring[i], ring[i + 1], outer[i + 1], col, axis); triIn(rock, ring[i], outer[i + 1], outer[i], col, axis);
      }
      continue;
    }
    const { a, b, c } = cv;
    for (let k = 0; k < 8; k++) {
      const nz = noise2(a[k][0] * 0.4 + k * 2.3, a[k][2] * 0.4), up = k === 0 || k === 7 ? CAVE_ROCK : k === 1 || k === 6 ? (nz > 0.55 ? CAVE_ICE : CAVE_ROCK) : nz > 0.45 ? CAVE_ICE : CAVE_DEEP;
      const tone = 0.88 + 0.2 * noise2(a[k][0] * 0.9 + 5, a[k][2] * 0.9 + k), col = [up[0] * tone, up[1] * tone, up[2] * tone];
      triIn(rock, a[k], a[k + 1], b[k + 1], col, c);
      triIn(rock, a[k], b[k + 1], b[k], [col[0] * 0.94, col[1] * 0.94, col[2] * 0.98], c);
    }
  }
  const rnd = rng(Math.floor(cell.items.length * 31 + (cell.items[0] ? cell.items[0].x * 7 : 3)) >>> 0);
  for (const it of lakeOnly ? [] : cell.items) {
    if (it.kind === "pine") { // T121: the trunk's foot sinks to the lowest surface round it (a pine on a slope stood on its uphill side)
      const g = pineGeo(it.scale, it.turn), y = fit ? Math.min(it.y - 0.1, ...footprint(it).map(([x, z]) => standOn(x, z, it.y, surfaceAt, groundAt) - SINK)) : it.y - 0.1;
      append(opaque, g.opaque, it.x, y, it.z); append(snow, g.snow, it.x, y, it.z);
    } else if (it.kind === "rock") {
      const tmpR = newBuf(), tmpS = newBuf(), y0 = it.y - 0.25;
      addBoulder(tmpR, tmpS, { x: it.x, y: y0, z: it.z, r: it.r, h: it.h, yaw: it.yaw }, rnd);
      if (fit) { // T121: every corner of the boulder's foot ring goes down into the surface under it (the foot ring is its widest: nothing overhangs)
        const P = tmpR.positions, N = tmpR.normals, foot = (y) => y <= y0 + 1e-9, S = memoXZ((x, z) => standOn(x, z, it.y, surfaceAt, groundAt));
        sinkFoot(P, foot, it.x, it.z, S, y0, true);
        renormal(tmpR, 0);
        for (let pass = 0; pass < 12; pass++) { // a face that still looks down: push its foot corners out 6 % and sink them again
          const push = new Set();
          for (let v = 0; v < P.length; v += 9) if (N[v + 1] < 0) for (const o of [0, 3, 6]) if (foot(P[v + o + 1])) push.add(P[v + o] * 7919 + P[v + o + 2]);
          if (!push.size) break;
          for (let i = 0; i < P.length; i += 3) if (foot(P[i + 1]) && push.has(P[i] * 7919 + P[i + 2])) { P[i] = it.x + (P[i] - it.x) * 1.06; P[i + 2] = it.z + (P[i + 2] - it.z) * 1.06; }
          sinkFoot(P, foot, it.x, it.z, S, y0);
          renormal(tmpR, 0);
        }
      }
      append(rock, tmpR); append(snow, tmpS);
    } else if (it.kind === "mound") {
      const acc = newAcc();
      addMound(acc, { x: it.x, z: it.z, yaw: it.yaw }, { w: it.w, d: it.d, h: it.h, seed: it.seed, rock: false });
      if (fit) { // T121: the drift lies on the slope under it (each corner rides on its own surface height), its foot SINK deep in it
        const P = acc.snow.positions, S = memoXZ((x, z) => standOn(x, z, it.y, surfaceAt, groundAt)), up = [];
        for (let i = 0; i < P.length; i += 3) if (P[i + 1] >= 0) up.push(i); // the foot ring lies at -0.04, the rest above 0
        sinkFoot(P, (y) => y < 0, it.x, it.z, (x, z) => S(x, z) - it.y);
        for (const i of up) P[i + 1] += S(P[i], P[i + 2]) - it.y;
        renormal(acc.snow, 0);
      }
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
    } else if (it.kind === "drip") { // T114: a roof icicle of the cave
      addDrip(snow, it.x, it.y, it.z, it.len, it.r);
    } else if (it.kind === "crystals") { // T114: a glowing crystal cluster at the foot of a cave wall (3 to 5 spikes fanning away from the wall)
      const cr = rng(Math.floor(it.seed * 977) + 11), cnt = 3 + Math.floor(cr() * 3);
      for (let k = 0; k < cnt; k++) {
        const a = (k / cnt - 0.5) * 1.6, ca = Math.cos(a), sa = Math.sin(a), lean = 0.18 + cr() * 0.3;
        const lx = (it.dx * ca - it.dz * sa) * lean, lz = (it.dx * sa + it.dz * ca) * lean;
        const h = (0.9 + cr() * 1.1) * it.scale, r0 = (0.14 + cr() * 0.1) * it.scale;
        const hue = CRYSTAL_HUES[Math.floor(cr() * CRYSTAL_HUES.length)];
        addSpike(glow, it.x - it.dz * (k - cnt / 2) * 0.28 * it.scale + (cr() - 0.5) * 0.2, it.y - 0.05, it.z + it.dx * (k - cnt / 2) * 0.28 * it.scale + (cr() - 0.5) * 0.2, r0, h, lx, lz, hue);
      }
    } else if (it.kind === "fence") {
      const tmpS = newBuf();
      addFence(woodAcc, tmpS, [it.x - it.dx / 2, it.z - it.dz / 2], [it.x + it.dx / 2, it.z + it.dz / 2], it.y, woodAcc);
      append(snow, tmpS);
    }
  }
  rock.uvs = rockUVs(rock);
  woodAcc.uvs = woodUVs(woodAcc);
  return { opaque, snow, rock, wood: woodAcc, lake: lakeBuf, glow, summitIce, tris: [opaque, snow, rock, woodAcc, lakeBuf, glow, summitIce].reduce((n, b) => n + b.indices.length / 3, 0) };
}

// T127: the moon disc at plan.summit.moon ({ x, y, z, r }), facing the lake's middle (a little above the ice). Pure buffers (positions, normals,
// colours: the unlit material shows the vertex colours as they are).
export function moonGeometry(sm) {
  const M = sm.moon, n = 40, g = { positions: [], normals: [], colors: [], indices: [] };
  let fx = sm.x - M.x, fy = sm.y + 2 - M.y, fz = sm.z - M.z; // the disc faces the lake
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let ux = -fx * fy, uy = 1 - fy * fy, uz = -fz * fy; // "up" in the disc's plane
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx; // right = up x facing
  const at = (a, r) => [M.x + (rx * Math.cos(a) + ux * Math.sin(a)) * r, M.y + (ry * Math.cos(a) + uy * Math.sin(a)) * r, M.z + (rz * Math.cos(a) + uz * Math.sin(a)) * r];
  const v = (p, c) => { g.positions.push(p[0], p[1], p[2]); g.normals.push(fx, fy, fz); g.colors.push(c[0], c[1], c[2], 1); return g.positions.length / 3 - 1; };
  const CORE = [0.97, 0.95, 0.86], PATCH = [0.84, 0.84, 0.82], RIM = [0.92, 0.92, 0.88], HALO0 = [0.62, 0.69, 0.86], HALO1 = [0.36, 0.44, 0.62];
  const patch = (a, r) => { const p = [[0.3, 0.35, 0.22], [-0.35, 0.1, 0.18], [0.05, -0.4, 0.26], [-0.2, 0.5, 0.12]]; let k = 0; for (const [px, py, pr] of p) { const dx = Math.cos(a) * r - px, dy = Math.sin(a) * r - py; k = Math.max(k, 1 - Math.hypot(dx, dy) / pr); } return k; };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rings = [0, 0.35, 0.7, 0.92, 1.0, 1.12, 1.4];
  const colAt = (a, f) => (f <= 0.92 ? mixc(CORE, PATCH, Math.min(1, patch(a, f) * 1.6)) : f <= 1.0 ? RIM : f <= 1.12 ? HALO0 : HALO1);
  const idx = rings.map((f) => Array.from({ length: f === 0 ? 1 : n }, (_, i) => { const a = (i / n) * Math.PI * 2; return v(at(a, f * M.r), colAt(a, f)); }));
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = idx[k - 1][k === 1 ? 0 : i], B = idx[k - 1][k === 1 ? 0 : j], C = idx[k][j], D = idx[k][i];
    if (k === 1) g.indices.push(A, D, C); else g.indices.push(A, D, C, A, C, B);
  }
  return g;
}

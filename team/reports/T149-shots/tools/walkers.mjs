// T149: places the dessert walkers of a spoke (raw stage `enemies`) on its safe, plain stretches. Used by the five spoke generators
// (make-s1..s5.mjs) after their signs: `json.enemies = placeWalkers(json, { windows, groups }).enemies`.
//   windows  [{ from, to, kind, lat?, gap? }]  rail-metre stretches (from sectionSpans) where roadside patrols may stand; one walker about every
//            `gap` m (default GAP), alternating sides `lat` m off the rail (default: like natural.js roadsidePatrols), patrolling 2 x REACH m
//            along the path; a spot that breaks a rule slides on along the stretch until one fits.
//   groups   [{ id, near: { x, z } | nearRail (m), y, kind, n, spread?, search?, yaw? }]  a small group (n <= 3) in a wide spot (placed first): n walkers
//            `spread` m apart across the patrol direction, each patrolling 2 x REACH m, at the valid spot nearest to `near`.
// Every walker is checked against the same rules (walkerProblems), which tests/dessert-enemies.test.mjs re-checks on the stage files:
//   flat static ground under the whole patrol and leash band (same height within FLAT m, no mover, nothing tight / a hop piece), no step,
//   pit or ramp within RING m (|dy| > STEP), no open edge within EDGE m, >= KEEP m from checkpoints, signs, the key, the end gate (SPAWN m
//   from the start), >= HAZARD m from every mover's path, roller lane, wind zone, hop / stair / pillar / tight piece and open ribbon end,
//   and >= ZONE m from a camera zone's edge (inside or outside it). Walkers keep LEASH m of their patrol line (actors/enemies def.leash).
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { platformAt } from "../../../../src/logic/movers.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";

export const RULES = { REACH: 2, LEASH: 1, GAP: 22, KEEP: 7, SPAWN: 10, HAZARD: 6, ZONE: 6, RING: 3, STEP: 0.3, FLAT: 0.06, EDGE: 3.5, NEAR: 12 };
const HOP_FLAGS = ["tight", "pillar", "catch", "stair", "stone", "drum", "super", "pad", "liftLow", "pitFace", "pinwheelPost", "choc", "bridge", "gateLanding", "deadEnd"];
const r3 = (v) => Math.round(v * 1000) / 1000;
const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return L; };

// Each section's rail span (metres from the spawn end of the rail, like the generators' starts): [{ i, sec, from, to }]
export function sectionSpans(json) {
  let cur = { x: json.start.x, y: json.start.y, z: json.start.z, yaw: json.start.yaw || 0 }, d = 0;
  return json.sections.map((sec, i) => {
    const out = SETPIECES_V2[sec.type](sec, cur);
    const L = plen(out.rail), span = { i, sec, from: d, to: d + L };
    d += L; cur = out.exit;
    return span;
  });
}

// A window over the sections of stations s0..s1 (in walking order): { from, to, kind, ...o }
export function stationWindow(spans, s0, s1, kind, o = {}) {
  const sp = spans.filter((q) => q.sec.station >= s0 && q.sec.station <= s1);
  return { id: `stations ${s0}-${s1}`, from: Math.min(...sp.map((q) => q.from)), to: Math.max(...sp.map((q) => q.to)), kind, ...o };
}

// The generators' T149 block: places the walkers, sets json.enemies, prints the log. Returns the walkers.
export function addWalkers(json, spec) {
  const r = placeWalkers(json, spec);
  json.enemies = r.enemies;
  for (const l of r.log) console.log("walker " + l);
  const kinds = {}; for (const e of r.enemies) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
  console.log(`walkers: ${r.enemies.length} (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(", ")})`);
  return r.enemies;
}

const segDist = (px, pz, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / L2));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
};
const segSeg = (a, b, c, d) => Math.min(segDist(a.x, a.z, c, d), segDist(b.x, b.z, c, d), segDist(c.x, c.z, a, b), segDist(d.x, d.z, a, b));
const inPoly = (poly, x, z) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
const polyEdgeDist = (poly, a, b) => { let best = Infinity; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; best = Math.min(best, segSeg(a, b, { x: p[0], z: p[1] }, { x: q[0], z: q[1] })); } return best; };

// The stage's hazards and keep-off points, built once per stage: { world, keep: [{ x, z, r, what }], hazards: [{ a, b, pad, what }], zones }
export function stageContext(json, player) {
  const st = assembleStage({ ...json, enemies: [] });
  const world = createWorld({ player, pieces: st.pieces, movers: [] });
  const keep = [];
  st.checkpoints.forEach((c, i) => keep.push({ x: c.x, z: c.z, r: RULES.KEEP, what: `checkpoint ${i + 1}` }));
  (st.signs || json.signs || []).forEach((s) => keep.push({ x: s.x, z: s.z, r: RULES.KEEP, what: `sign ${s.id}` }));
  if (st.goal) keep.push({ x: st.goal.x, z: st.goal.z, r: RULES.KEEP, what: "end gate" });
  if (json.key) { const k = keySpot(st.goal, json.key); keep.push({ x: k.x, z: k.z, r: RULES.KEEP, what: "key" }); }
  keep.push({ x: st.spawn.x, z: st.spawn.z, r: RULES.SPAWN, what: "spawn" });
  const hazards = [];
  st.movers.forEach((m, i) => { // the swept path of every mover (sampled over its loop), padded by its half size
    const period = m.period || 6, pad = Math.hypot(m.w || 1, m.d || 1) / 2, pts = [];
    for (let k = 0; k <= 32; k++) pts.push(platformAt(m, (period * k) / 32));
    for (let k = 1; k < pts.length; k++) hazards.push({ a: pts[k - 1], b: pts[k], pad, what: `mover ${i} ${m.look || m.relay || ""}` });
  });
  (st.rollers || []).forEach((r, i) => hazards.push({ a: r.from, b: r.to, pad: (r.length || 1) / 2 + (r.radius || 0.5), what: `roller ${i}` }));
  (st.wind || []).forEach((w, i) => { // the wind zone's rectangle (its long axis along yaw)
    const ux = Math.sin(w.yaw), uz = Math.cos(w.yaw);
    hazards.push({ a: { x: w.x - ux * w.hl, z: w.z - uz * w.hl }, b: { x: w.x + ux * w.hl, z: w.z + uz * w.hl }, pad: w.hw, what: `wind ${i}` });
  });
  for (const p of st.pieces) {
    const hop = HOP_FLAGS.some((f) => p[f]) || p.seal !== undefined;
    if (p.type === "ribbon") {
      const pts = p.points, half = (p.width || 0) / 2;
      if (p.openStart) hazards.push({ a: pts[0], b: pts[0], pad: half, what: "open ribbon start" });
      if (p.openEnd) hazards.push({ a: pts[pts.length - 1], b: pts[pts.length - 1], pad: half, what: "open ribbon end" });
      if (hop) for (let k = 1; k < pts.length; k++) hazards.push({ a: pts[k - 1], b: pts[k], pad: half, what: "hop ribbon" });
    } else if (hop) {
      const pad = p.type === "disc" ? p.r : Math.hypot(p.w || 0, p.d || 0) / 2;
      const c = { x: p.x, z: p.z };
      hazards.push({ a: c, b: c, pad, what: `hop piece ${Object.keys(p).filter((k) => p[k] === true).join("/") || "seal"}` });
    }
  }
  const zones = (json.cameraZones || []).filter((z) => Array.isArray(z.poly));
  return { st, world, keep, hazards, zones };
}

// An open edge (a drop) within EDGE m of (x, y, z), or null. collision.js distanceToEdge also counts the seams between floor boxes (the S4
// courtyard floor), so a short distance is checked on rings: a point at the same height or under a wall top is no edge; nothing under it is.
function openEdge(world, x, y, z) {
  const d = world.distanceToEdge({ x, y, z });
  if (d >= RULES.EDGE) return null;
  for (const r of [RULES.EDGE / 2, RULES.EDGE]) {
    for (let k = 0; k < 16; k++) {
      const an = (Math.PI * 2 * k) / 16, px = x + Math.sin(an) * r, pz = z + Math.cos(an) * r;
      if (Math.abs(world.groundHeight(px, pz, y + 0.6) - y) <= RULES.STEP) continue;
      if (world.groundHeight(px, pz, y + 20) > y + 0.5) continue; // a wall
      return `open edge within ${r.toFixed(1)} m of (${x.toFixed(1)}, ${z.toFixed(1)})`;
    }
  }
  return null;
}

// Every rule a walker def breaks (empty = fine). def = { x, y, z, patrol: [a, b], leash }
export function walkerProblems(ctx, def) {
  const { world, keep, hazards, zones } = ctx, R = RULES, out = [];
  const [a, b] = def.patrol, y = def.y;
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  // flat static ground under the patrol line and its leash band, no hop piece under it
  for (let i = 0; i <= 8; i++) {
    for (const off of [-R.LEASH, -R.LEASH / 2, 0, R.LEASH / 2, R.LEASH]) {
      const x = a.x + (dx * i) / 8 + nx * off, z = a.z + (dz * i) / 8 + nz * off;
      const g = world.groundHeight(x, z, y + 0.6);
      if (!(Math.abs(g - y) <= R.FLAT)) { out.push(`ground ${g === -Infinity ? "missing" : (g - y).toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`); i = 9; break; }
      if (off === 0) { const e = openEdge(world, x, y, z); if (e) { out.push(e); i = 9; break; } }
    }
  }
  // no step / pit / ramp within RING m of the patrol line (what is beyond a closed path edge has no ground at this height: fine)
  for (let i = 0; i <= 4 && !out.length; i++) {
    const cx = a.x + (dx * i) / 4, cz = a.z + (dz * i) / 4;
    for (let k = 0; k < 16; k++) {
      const an = (Math.PI * 2 * k) / 16, x = cx + Math.sin(an) * R.RING, z = cz + Math.cos(an) * R.RING;
      const g = world.groundHeight(x, z, y + 0.6);
      if (g > -Infinity && Math.abs(g - y) > R.STEP) { out.push(`step ${(g - y).toFixed(2)} m at (${x.toFixed(1)}, ${z.toFixed(1)})`); break; }
    }
  }
  for (const k of keep) { const d = segDist(k.x, k.z, a, b); if (d < k.r) out.push(`${k.what} ${d.toFixed(1)} m`); }
  for (const h of hazards) { const d = segSeg(a, b, h.a, h.b) - h.pad; if (d < R.HAZARD) { out.push(`${h.what} ${d.toFixed(1)} m`); break; } }
  for (const zn of zones) { const d = polyEdgeDist(zn.poly, a, b); if (d < R.ZONE) out.push(`camera zone ${zn.id} edge ${d.toFixed(1)} m (${inPoly(zn.poly, a.x, a.z) ? "inside" : "outside"})`); }
  if (!(def.leash > 0 && def.leash <= R.LEASH)) out.push(`leash ${def.leash}`);
  return out;
}

// The rail as cumulative metres: at(d) -> { x, y, z, tx, tz }
function railAt(rail) {
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
  const at = (d) => {
    d = Math.max(0, Math.min(cum[cum.length - 1], d));
    let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
    const p = rail[i - 1], q = rail[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
    return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, tx: (q.x - p.x) / L, tz: (q.z - p.z) / L };
  };
  return { at, total: cum[cum.length - 1] };
}

// Places the walkers: { enemies, log }
export function placeWalkers(json, { windows = [], groups = [] } = {}) {
  const player = JSON.parse(readFileSync(new URL("../../../../src/config.json", import.meta.url), "utf8")).player;
  const ctx = stageContext(json, player), R = RULES, log = [];
  const { at } = railAt(ctx.st.rail);
  const enemies = [];
  const make = (kind, a, b) => {
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, g = ctx.world.groundHeight(cx, cz, (a.y ?? 0) + 0.6);
    return { type: "blob", kind, x: r3(cx), y: r3(g), z: r3(cz), patrol: [{ x: r3(a.x), z: r3(a.z) }, { x: r3(b.x), z: r3(b.z) }], leash: R.LEASH };
  };
  const crowded = (d) => enemies.filter((e) => Math.hypot(e.x - d.x, e.z - d.z) < R.NEAR).length;
  // groups first (a wide spot): the valid centre nearest to `near` (searched on a 0.5 m grid within `search` m, 4 patrol directions)
  for (let gr of groups) {
    const n = Math.min(3, gr.n || 2), spread = gr.spread || 3.5, search = gr.search || 8, y0 = gr.y;
    if (!gr.near) { const q = at(gr.nearRail); gr = { ...gr, near: { x: q.x, z: q.z } }; } // nearRail: rail metres instead of a point
    const cands = [];
    for (let dx = -search; dx <= search; dx += 0.5) for (let dz = -search; dz <= search; dz += 0.5) if (Math.hypot(dx, dz) <= search) cands.push([gr.near.x + dx, gr.near.z + dz, Math.hypot(dx, dz)]);
    cands.sort((p, q) => p[2] - q[2]);
    let found = null;
    for (const [x, z] of cands) {
      for (const yaw of gr.yaw !== undefined ? [gr.yaw] : [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) {
        const ux = Math.sin(yaw), uz = Math.cos(yaw), defs = [];
        for (let k = 0; k < n; k++) {
          const off = (k - (n - 1) / 2) * spread, stagger = (k % 2 ? 1 : -1) * 0.6;
          const cx = x + uz * off + ux * stagger, cz = z - ux * off + uz * stagger;
          const g = ctx.world.groundHeight(cx, cz, y0 + 0.6);
          if (!(Math.abs(g - y0) < 0.5)) break;
          const def = make(gr.kind, { x: cx - ux * R.REACH, y: g, z: cz - uz * R.REACH }, { x: cx + ux * R.REACH, y: g, z: cz + uz * R.REACH });
          if (walkerProblems(ctx, def).length || crowded(def)) break;
          defs.push(def);
        }
        if (defs.length === n) { found = defs; break; }
      }
      if (found) break;
    }
    if (found) { enemies.push(...found); found.forEach((d) => log.push(`${d.kind} (group ${gr.id}) at rail ${nearestRail(ctx.st.rail, d).toFixed(1)} m (${d.x}, ${d.y}, ${d.z})`)); }
    log.push(`  group ${gr.id}: ${found ? found.length : 0} ${gr.kind}${found ? "" : " (no valid spot)"}`);
  }
  let side = -1;
  for (const w of windows) {
    const gap = w.gap || R.GAP;
    let s = w.from + R.REACH, placedIn = 0;
    while (s <= w.to - R.REACH) {
      let placed = null;
      for (let slide = 0; !placed && s + slide <= w.to - R.REACH; slide += 0.5) {
        for (const sd of [side, -side]) {
          for (const lat of w.lat ? [w.lat] : [1.6, 1.3, 1.0, 0.7]) {
            const p = (d) => { const q = at(d); return { x: q.x + q.tz * sd * lat, y: q.y, z: q.z - q.tx * sd * lat }; }; // + sd = right of the walk
            const def = make(w.kind, p(s + slide - R.REACH), p(s + slide + R.REACH));
            if (!Number.isFinite(def.y)) continue;
            if (!walkerProblems(ctx, def).length && !crowded(def)) { placed = def; side = -sd; break; }
          }
          if (placed) break;
        }
      }
      if (!placed) break;
      enemies.push(placed);
      placedIn++;
      const d = nearestRail(ctx.st.rail, placed);
      log.push(`${placed.kind} at rail ${d.toFixed(1)} m (${placed.x}, ${placed.y}, ${placed.z})`);
      s = d + gap;
    }
    log.push(`  window ${w.id || ""} ${w.from.toFixed(0)}-${w.to.toFixed(0)} m: ${placedIn} ${w.kind}`);
  }
  return { enemies, log, ctx };
}

export function nearestRail(rail, p) {
  let best = Infinity, bestD = 0, cum = 0;
  for (let i = 1; i < rail.length; i++) {
    const a = rail[i - 1], b = rail[i], L = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (L * L)));
    const d = Math.hypot(p.x - a.x - (b.x - a.x) * t, p.z - a.z - (b.z - a.z) * t);
    if (d < best) { best = d; bestD = cum + L * t; }
    cum += L;
  }
  return bestD;
}

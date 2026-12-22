// T137: dumps every decor cell of the S2 meadow look as top-view triangles (for topview.py, a copy of the T136 one) plus the beat pieces,
// the movers (their footprints at t = 0) and the drums, and prints the cell triangle counts.
// Run from the repo root: node team/reports/T137-shots/tools/topview.mjs > /tmp/ska/s2-top.json
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { meadowPlan, buildMeadowCell } from "../../../../src/world/dessert/meadow.js";
import { platformAt } from "../../../../src/logic/movers.js";
const json = JSON.parse(readFileSync("public/stages/candy-s2.json", "utf8"));
const st = assembleStage(json); st.key = json.key;
const t0 = Date.now();
const plan = meadowPlan(st);
const t1 = Date.now();
const tris = [], perCell = [];
for (const key of plan.cells.keys()) {
  const c = buildMeadowCell(plan, key);
  perCell.push([key, c.tris]);
  for (const g of [c.opaque, c.glaze, c.recv, c.sugar, c.glow]) for (let i = 0; i < g.indices.length; i += 3) {
    const v = [g.indices[i], g.indices[i + 1], g.indices[i + 2]];
    const P = v.map((k) => [+(g.positions[k * 3]).toFixed(2), +(g.positions[k * 3 + 1]).toFixed(2), +(g.positions[k * 3 + 2]).toFixed(2)]);
    const cc = [g.colors[v[0] * 4], g.colors[v[0] * 4 + 1], g.colors[v[0] * 4 + 2]].map((x) => Math.round(x * 255));
    tris.push([P, cc]);
  }
}
// the movers as top-view quads (white / lavender marshmallows, the turntable pads)
for (const m of st.movers) {
  const p = platformAt(m, 0), yaw = m.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), hw = m.w / 2, hd = m.d / 2, y = p.y + 0.05;
  const C = (lx, lz) => [+(p.x + lx * c + lz * s).toFixed(2), y, +(p.z - lx * s + lz * c).toFixed(2)];
  const col = m.drifting ? [201, 182, 240] : m.orbit ? [244, 154, 185] : [255, 253, 248];
  tris.push([[C(-hw, -hd), C(hw, -hd), C(hw, hd)], col], [[C(-hw, -hd), C(hw, hd), C(-hw, hd)], col]);
}
for (const d of st.pieces.filter((q) => q.drum)) { const n = 10, y = d.y + d.h / 2 + 0.05; for (let k = 0; k < n; k++) { const a0 = (k / n) * 6.283, a1 = ((k + 1) / n) * 6.283; tris.push([[[d.x, y, d.z], [d.x + Math.sin(a0) * d.r, y, d.z + Math.cos(a0) * d.r], [d.x + Math.sin(a1) * d.r, y, d.z + Math.cos(a1) * d.r]], [240, 138, 203]]); } }
const path = st.pieces.filter((p) => p.type === "ribbon").map((p) => ({ pts: p.points.map((q) => [q.x, q.z]), w: p.width }));
console.error(`plan ${t1 - t0} ms, build ${Date.now() - t1} ms, ${plan.items.length} items, ${tris.length} tris, cells ${perCell.length}, max cell ${Math.max(...perCell.map((c) => c[1]))}`);
process.stdout.write(JSON.stringify({ tris, path, rail: st.rail.map((p) => [p.x, p.z]), gems: st.gems.map((g) => [g.x, g.z]) }));

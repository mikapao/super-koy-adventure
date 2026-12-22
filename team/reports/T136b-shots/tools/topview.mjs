// T136: dumps every decor cell of the S1 riverbank look as top-view triangles (for topview.py) and prints the cell triangle counts.
// Run from the repo root: node team/reports/T136b-shots/tools/topview.mjs > /tmp/ska/s1-top.json (T136b copy)
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { riverbankPlan, buildRiverbankCell } from "../../../../src/world/dessert/riverbank.js";
const json = JSON.parse(readFileSync("public/stages/candy-s1.json", "utf8"));
const st = assembleStage(json); st.key = json.key;
const t0 = Date.now();
const plan = riverbankPlan(st);
const t1 = Date.now();
const tris = [], perCell = [];
for (const key of plan.cells.keys()) {
  const c = buildRiverbankCell(plan, key);
  perCell.push([key, c.tris]);
  for (const g of [c.opaque, c.glaze]) for (let i = 0; i < g.indices.length; i += 3) {
    const v = [g.indices[i], g.indices[i + 1], g.indices[i + 2]];
    const P = v.map((k) => [+(g.positions[k * 3]).toFixed(2), +(g.positions[k * 3 + 1]).toFixed(2), +(g.positions[k * 3 + 2]).toFixed(2)]);
    const cc = [g.colors[v[0] * 4], g.colors[v[0] * 4 + 1], g.colors[v[0] * 4 + 2]].map((x) => Math.round(x * 255));
    tris.push([P, cc]);
  }
}
const path = st.pieces.filter((p) => p.type === "ribbon").map((p) => ({ pts: p.points.map((q) => [q.x, q.z]), w: p.width }));
const stairs = st.pieces.filter((p) => p.stair).map((p) => [p.x, p.z, p.w, p.d, p.yaw]);
console.error(`plan ${t1 - t0} ms, build ${Date.now() - t1} ms, ${plan.items.length} items, ${tris.length} tris, cells ${perCell.length}, max cell ${Math.max(...perCell.map((c) => c[1]))}`);
console.error(perCell.filter((c) => c[1] > 3000).map((c) => c.join(":")).join(" "));
process.stdout.write(JSON.stringify({ tris, path, stairs, rail: st.rail.map((p) => [p.x, p.z]), gems: st.gems.map((g) => [g.x, g.z]) }));

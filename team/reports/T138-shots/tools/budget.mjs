// T138: builds every S3 decor cell in Node and prints the budget (cells, largest cell, worst build window within 130 m of the rail, meshes),
// checks for non-finite numbers. Run from the repo root: node team/reports/T138-shots/tools/budget.mjs
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { cliffsPlan, buildCliffsCell, CB } from "../../../../src/world/dessert/cliffs.js";
const json = JSON.parse(readFileSync("public/stages/candy-s3.json", "utf8"));
const st = assembleStage(json); st.key = json.key;
const t0 = Date.now(); const plan = cliffsPlan(st); const t1 = Date.now();
const cells = new Map([...plan.cells.keys()].map((k) => [k, buildCliffsCell(plan, k)]));
const t2 = Date.now();
let total = 0, worstCell = 0, bad = 0; const parts = {};
for (const [k, c] of cells) {
  total += c.tris; worstCell = Math.max(worstCell, c.tris);
  for (const g of [c.opaque, c.glaze, c.recv, c.sugar, c.glow]) { if (!g.positions.every(Number.isFinite) || !g.normals.every(Number.isFinite)) bad++; }
  for (const [p, n] of Object.entries(c.counts || {})) parts[p] = (parts[p] || 0) + n;
}
let worst = 0, meshes = 0;
for (const p of st.rail) { let n = 0, m = 0; for (const [k, c] of cells) { const [i, j] = k.split(",").map(Number), cx = (i + 0.5) * CB.cell, cz = (j + 0.5) * CB.cell; if (Math.hypot(Math.max(0, Math.abs(cx - p.x) - CB.cell / 2), Math.max(0, Math.abs(cz - p.z) - CB.cell / 2)) <= 130) { n += c.tris; m += [c.opaque, c.glaze, c.recv, c.sugar, c.glow].filter((g) => g.indices.length).length; } } worst = Math.max(worst, n); meshes = Math.max(meshes, m); }
console.log(`plan ${t1 - t0} ms, cells ${t2 - t1} ms; ${cells.size} cells, ${total} tris in all, largest cell ${worstCell}, worst build window ${worst} tris in ${meshes} meshes; non-finite geos ${bad}; items ${plan.items.length}`);
console.log(Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(", "));
{ const [k, c] = [...cells].sort((a, b) => b[1].tris - a[1].tris)[0]; console.log("largest cell", k, Object.entries(c.counts).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(", ")); }

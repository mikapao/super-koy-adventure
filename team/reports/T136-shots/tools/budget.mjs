// T136: the S1 look's triangle numbers: total, per part, the largest cell, the worst build window (cells within the build radius of a rail point).
// Run from the repo root: node team/reports/T136-shots/tools/budget.mjs
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { riverbankPlan, buildRiverbankCell, RB } from "../../../../src/world/dessert/riverbank.js";
import { hubSkyGeometry } from "../../../../src/world/dessert/hubSky.js";
const j = JSON.parse(readFileSync("public/stages/candy-s1.json", "utf8")); const st = assembleStage(j); st.key = j.key;
const t0 = Date.now(); const plan = riverbankPlan(st); const tot = {}; let all = 0; const per = new Map();
for (const k of plan.cells.keys()) { const c = buildRiverbankCell(plan, k); per.set(k, c.tris); for (const [p, n] of Object.entries(c.counts)) tot[p] = (tot[p] || 0) + n; all += c.tris; }
console.log(`plan + all cells ${Date.now() - t0} ms; total ${all} tris in ${per.size} cells, largest cell ${Math.max(...per.values())}`);
console.log(JSON.stringify(Object.entries(tot).sort((a, b) => b[1] - a[1])));
const R = 130, C = RB.cell; let worst = 0, at = null, cells = 0;
for (const p of st.rail) { let n = 0, c = 0; for (const [k, t] of per) { const [i, jj] = k.split(",").map(Number); const cx = (i + 0.5) * C, cz = (jj + 0.5) * C; if (Math.hypot(Math.max(0, Math.abs(cx - p.x) - C / 2), Math.max(0, Math.abs(cz - p.z) - C / 2)) <= R) { n += t; c++; } } if (n > worst) { worst = n; at = p; cells = c; } }
console.log(`worst build window ${worst} tris (${cells} cells) at ${JSON.stringify(at)}; sky ${hubSkyGeometry({}).tris} tris`);

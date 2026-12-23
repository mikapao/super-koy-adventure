// T139b (a copy of the T139 tool, + the biscuit geo) T139: the S4 look budget (cells, the worst build window, tris per item kind): node team/reports/T139-shots/tools/budget.mjs
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { ruinsPlan, buildRuinsCell, RU } from "../../../../src/world/dessert/ruins.js";
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s4.json", import.meta.url)));
const st = assembleStage(json);
const t0 = Date.now();
const plan = ruinsPlan({ ...st, key: json.key, ruins: json.ruins });
const cells = new Map([...plan.cells.keys()].map((k) => [k, buildRuinsCell(plan, k)]));
let worstCell = 0, total = 0, wk = ""; const byKind = {};
for (const [k, c] of cells) { if (c.tris > worstCell) { worstCell = c.tris; wk = k; } total += c.tris; for (const [kk, v] of Object.entries(c.counts || {})) byKind[kk] = (byKind[kk] || 0) + v; }
let worst = 0, meshes = 0;
for (const p of st.rail) { let n = 0, m = 0; for (const [k, c] of cells) { const [i, j] = k.split(",").map(Number), cx = (i + 0.5) * RU.cell, cz = (j + 0.5) * RU.cell; if (Math.hypot(Math.max(0, Math.abs(cx - p.x) - RU.cell / 2), Math.max(0, Math.abs(cz - p.z) - RU.cell / 2)) <= 130) { n += c.tris; m += [c.opaque, c.glaze, c.recv, c.sugar, c.glow, c.biscuit].filter((g) => g.indices.length).length; } } worst = Math.max(worst, n); meshes = Math.max(meshes, m); }
console.log(`${cells.size} cells, ${total} tris, largest ${worstCell} (${wk}), window ${worst} tris / ${meshes} meshes, ${Date.now() - t0} ms`);
console.log(Object.entries(byKind).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", "));

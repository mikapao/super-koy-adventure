import { buildJson, report } from "../../../scripts/stage-gen/forest/gen.mjs";
import { closestOnRail } from "../../../src/logic/rail.js";
const d = Number(process.argv[2] || 1.5);
const r = report(buildJson({ enemyDensity: d }));
const st = r.stage;
const E = st.enemies;
let worst = 0, wAt = null;
for (const e of E) { const n = E.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) <= 15).length; if (n > worst) { worst = n; wAt = e; } }
const pts = [{x:0,z:0}, ...st.checkpoints];
let minCp = Infinity;
for (const e of E) for (const c of pts) minCp = Math.min(minCp, Math.hypot(e.x - c.x, e.z - c.z));
console.log("per seg", r.rows.map(x => x.enemies).join(","), "total", E.length, "max within15", worst, wAt && [wAt.x, wAt.z], "min dist to cp/start", minCp.toFixed(1));

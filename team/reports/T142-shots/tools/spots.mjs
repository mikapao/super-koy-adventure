// T142: a look spec (look.mjs) for audit findings: node spots.mjs stageId out.json [check[,check]] [kind] [n] [dist]
import { writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { auditStage } from "./audit.mjs";
const [stageId, out, checks = "", kind = "", nArg = "6", distArg = "5"] = process.argv.slice(2);
const r = await auditStage(stageId);
const json = JSON.parse(readFileSync(new URL(`../../../../public/stages/${stageId}.json`, import.meta.url), "utf8"));
let rail = [];
if (json.kind !== "hub") { const { assembleStage } = await import("../../../../src/world/assemble.js"); rail = assembleStage(json).rail; }
const near = (x, z) => { let b = null; for (const p of rail) { const d = Math.hypot(p.x - x, p.z - z); if (!b || d < b.d) b = { d, p }; } return b ? b.p : { x: 0, y: 0, z: 0 }; };
const list = r.findings.filter((f) => (!checks || checks.split(",").includes(f.check)) && (!kind || kind.split(",").includes(f.kind))).sort((a, b) => b.err - a.err);
const seen = [], spec = [];
for (const f of list) {
  if (seen.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < 6)) continue;
  seen.push(f);
  const p = near(f.x, f.z), dx = p.x - f.x, dz = p.z - f.z, L = Math.hypot(dx, dz) || 1, D = +distArg;
  const ux = L > 0.5 ? dx / L : 0.7, uz = L > 0.5 ? dz / L : 0.7;
  spec.push({ name: `${stageId}-${f.check}-${f.kind}-${spec.length}`, f, at: [p.x, (p.y || 0) + 0.2, p.z], cam: [f.x + ux * D, f.y + D * 0.35, f.z + uz * D, f.x, f.y, f.z] });
  if (spec.length >= +nArg) break;
}
writeFileSync(out, JSON.stringify(spec, null, 1));
for (const v of spec) console.log(v.name, v.f.check, v.f.kind, v.f.err, v.f.x, v.f.y, v.f.z, v.f.note);

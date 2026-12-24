// T147: audit one stage (findings list): node team/reports/T147-shots/tools/audit1.mjs candy-s1
import { auditStage } from "../../T142-shots/tools/audit.mjs";
const r = await auditStage(process.argv[2]);
console.log(r.findings.length, "findings");
for (const f of r.findings.slice(0, 20)) console.log(`${f.check} ${f.kind} at (${f.x}, ${f.y}, ${f.z}): ${f.err} m, ${f.note}`);

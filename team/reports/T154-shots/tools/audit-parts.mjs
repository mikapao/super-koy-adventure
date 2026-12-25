// T154: which balloon parts the T142 audit sees (kinds, tags) and a self-check (a basket wall collider removed must give findings)
import { loadAudit, auditStage } from "../../T142-shots/tools/audit.mjs";
const S = await loadAudit("candy");
const k = {};
for (const p of S.soup.parts) if (/^balloon/.test(p.kind)) k[`${p.kind}/${p.tag}`] = (k[`${p.kind}/${p.tag}`] || 0) + 1;
console.log(JSON.stringify(k), "balloon colliders", S.pieces.filter((p) => /^balloon/.test(p.tag || "")).length);
const S2 = await loadAudit("candy");
let cut = 0; S2.pieces = S2.pieces.filter((p) => !(p.tag === "balloon-rope" && cut++ < 2) && !(p.tag === "balloon-wall" && cut++ < 4));
const r = await auditStage("candy", S2);
console.log("with 2 rope boxes + 2 wall boxes removed:", r.findings.length, JSON.stringify(r.counts), r.findings.slice(0, 3).map((f) => f.kind + " " + f.note).join(" | "));

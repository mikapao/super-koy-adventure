// T142: before / after look specs from the saved "before" audit: per stage the worst spots (floating / gap / pathClip / zfight, one per
// kind, >= 8 m apart), a low camera 4 m from the spot on the side of the nearest rail point.  node pairs.mjs out.json [perStage]
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = new URL("../../../../", import.meta.url);
const before = JSON.parse(readFileSync(new URL("team/reports/T142-shots/audit-before.json", ROOT), "utf8"));
const { assembleStage } = await import(new URL("src/world/assemble.js", ROOT));
const [out, perArg = "4"] = process.argv.slice(2), per = +perArg, spec = {};
// side views of slopes and pit edges (spots from the before audit's lists)
const EXTRA = {
  candy: [["side", "rimCrumbs", 28.0, 0.1, 13.0], ["side", "hill", 19.7, -0.5, 83.3]],
  "candy-s1": [["side", "reeds", -27.2, 0.6, 160.5], ["side", "curbAtNiche", -11.24, 0.7, 214.9]],
  "candy-s2": [["side", "stackOnSlope", 69.7, 0.8, 247.3], ["side", "curbsOnBend", 18.78, 0.3, 121.75]],
  "candy-s3": [["side", "swirlDrips", -158.6, 30.4, 93.3], ["side", "sundae", -216.1, 10.5, 89.3]],
  "candy-s4": [["side", "leftSealPlinth", 146.88, 7.0, 87.94], ["side", "pitEnd", 78.2, 8.0, 51.0]],
  "candy-s5": [["side", "startRail", 0.94, 28.97, 0.15], ["side", "spireFoot", -70.9, 11.0, 107.8]],
};
for (const r of before) {
  const json = JSON.parse(readFileSync(new URL(`public/stages/${r.id}.json`, ROOT), "utf8"));
  const rail = json.kind === "hub" ? [] : assembleStage(json).rail;
  const near = (x, z) => { let b = null; for (const p of rail) { const d = Math.hypot(p.x - x, p.z - z); if (!b || d < b.d) b = { d, p }; } return b ? b.p : null; };
  const list = r.findings.filter((f) => ["floating", "gap", "pathClip", "zfight"].includes(f.check) && f.err < 50).sort((a, b) => b.err - a.err);
  const picked = [], kinds = new Set();
  for (const f of list) {
    if (picked.length >= per) break;
    if (kinds.has(f.check + f.kind) || picked.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < 8)) continue;
    kinds.add(f.check + f.kind); picked.push(f);
  }
  for (const [check, kind, x, y, z] of EXTRA[r.id] || []) picked.push({ check, kind, x, y, z, err: 0, note: "(a side view)" });
  spec[r.id] = picked.map((f, i) => {
    const p = near(f.x, f.z) || { x: f.x * 0.8, y: f.y, z: f.z * 0.8 }, dx = p.x - f.x, dz = p.z - f.z, L = Math.hypot(dx, dz);
    const ux = L > 0.5 ? dx / L : 0.6, uz = L > 0.5 ? dz / L : 0.8, D = 4;
    return { name: `${r.id}-${i + 1}-${f.check}-${f.kind}`, f, at: json.kind === "hub" ? [f.x, f.y + 0.3, f.z] : [p.x, (p.y || 0) + 0.3, p.z], cam: [+(f.x + ux * D).toFixed(2), +(f.y + 1.3).toFixed(2), +(f.z + uz * D).toFixed(2), f.x, f.y, f.z] };
  });
}
writeFileSync(out, JSON.stringify(spec, null, 1));
for (const [id, l] of Object.entries(spec)) for (const v of l) console.log(v.name, v.f.err, v.f.x, v.f.y, v.f.z, v.f.note.slice(0, 80));

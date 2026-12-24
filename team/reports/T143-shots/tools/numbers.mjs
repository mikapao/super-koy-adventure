// T143: before / after numbers per stage (the ?stats overlay at every view: draw calls, shadow casters, active triangles).  node tools/numbers.mjs
import { readFileSync, existsSync } from "node:fs";
const f = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {});
const runs = [["desktop high", "before/numbers-high.json", "after/numbers-high.json"], ["phone high", "before-phone/numbers-high-phone.json", "after-phone/numbers-high-phone.json"], ["low", "before/numbers-low.json", "after/numbers-low.json"]];
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
for (const [label, b, a] of runs) {
  const B = f(new URL("../" + b, import.meta.url).pathname), A = f(new URL("../" + a, import.meta.url).pathname);
  console.log(`\n${label}: stage | draw calls avg / max before -> after (%) | casters max before -> after | triangles avg before -> after | walk max dc before -> after | shader links in play after`);
  for (const st of Object.keys(A)) {
    if (!B[st]) continue;
    const vb = Object.values(B[st].views), va = Object.values(A[st].views);
    const db = avg(vb.map((v) => v.dc)), da = avg(va.map((v) => v.dc));
    console.log(`${st} | ${db.toFixed(1)} / ${Math.max(...vb.map((v) => v.dc))} -> ${da.toFixed(1)} / ${Math.max(...va.map((v) => v.dc))} (${(((da - db) / db) * 100).toFixed(1)} %) | ${Math.max(...vb.map((v) => v.casters))} -> ${Math.max(...va.map((v) => v.casters))} | ${Math.round(avg(vb.map((v) => v.tris)))} -> ${Math.round(avg(va.map((v) => v.tris)))} | ${B[st].walk ? B[st].walk.maxDc : "-"} -> ${A[st].walk ? A[st].walk.maxDc : "-"} | ${A[st].links ? A[st].links.inPlay : "?"}`);
  }
}

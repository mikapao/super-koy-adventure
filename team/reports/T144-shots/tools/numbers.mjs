// T144: before / after numbers of the hub (the ?stats overlay at every view: draw calls, active triangles, shadow casters).  node tools/numbers.mjs
import { readFileSync, existsSync } from "node:fs";
const f = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
for (const [label, b, a] of [["desktop high", "before/numbers-high.json", "after/numbers-high.json"], ["phone (Android UA)", "before-phone/numbers-high-phone.json", "after-phone/numbers-high-phone.json"]]) {
  const B = f(new URL("../" + b, import.meta.url).pathname), A = f(new URL("../" + a, import.meta.url).pathname);
  if (!B || !A) { console.log(`${label}: missing`); continue; }
  for (const [set, pick] of [["T143 hub views", (n) => n.startsWith("hub-")], ["all views", () => true]]) {
    const names = Object.keys(A.candy.views).filter(pick), vb = names.map((n) => B.candy.views[n]), va = names.map((n) => A.candy.views[n]);
    const db = avg(vb.map((v) => v.dc)), da = avg(va.map((v) => v.dc)), tb = avg(vb.map((v) => v.tris)), ta = avg(va.map((v) => v.tris));
    console.log(`${label}, ${set} (${names.length}): draw calls ${db.toFixed(1)} -> ${da.toFixed(1)} (${(((da - db) / db) * 100).toFixed(1)} %), max ${Math.max(...vb.map((v) => v.dc))} -> ${Math.max(...va.map((v) => v.dc))}; active tris ${Math.round(tb)} -> ${Math.round(ta)} (${(((ta - tb) / tb) * 100).toFixed(1)} %); casters max ${Math.max(...vb.map((v) => v.casters))} -> ${Math.max(...va.map((v) => v.casters))}; shader links in play ${B.candy.links.inPlay} -> ${A.candy.links.inPlay}`);
  }
}

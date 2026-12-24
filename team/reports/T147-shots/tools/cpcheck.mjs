// T147: every checkpoint of the Dessert Town spokes: rail distance, height, its totem spot, the nearest sugar drop / sign / mover / roller to the
// totem and to the respawn point. node team/reports/T147-shots/tools/cpcheck.mjs [n]
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
// (pieces.js totemSpot, copied: pieces.js needs Babylon)
function totemSpot(c, rail) {
  const r = closestOnRail(rail, c);
  let nx = c.x - r.point.x, nz = c.z - r.point.z;
  const len = Math.hypot(nx, nz);
  if (len > 0.3) { nx /= len; nz /= len; } else { nx = -r.tangent.z; nz = r.tangent.x; }
  return { x: c.x + nx * 2, y: c.y, z: c.z + nz * 2 };
}
for (const n of process.argv[2] ? [process.argv[2]] : [1, 2, 3, 4, 5]) {
  const j = JSON.parse(readFileSync(new URL(`../../../../public/stages/candy-s${n}.json`, import.meta.url), "utf8"));
  const st = assembleStage(j), rr = st.rail.map((q) => [q.x, q.y, q.z]);
  st.checkpoints.forEach((c, i) => {
    const t = totemSpot(c, rr), d = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
    const near = (list, p) => list.length ? Math.min(...list.map((q) => d(q, p))).toFixed(2) : "-";
    const movers = (st.movers || []).flatMap((m) => [m.from, m.to]);
    console.log(`S${n} CP${i}: (${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}) rail ${closestOnRail(rr, c).t.toFixed(1)} of ${closestOnRail(rr, st.rail[st.rail.length - 1]).t.toFixed(1)} m; totem (${t.x.toFixed(2)}, ${t.z.toFixed(2)}): drop ${near(st.gems, t)} sign ${near(j.signs || [], t)} mover ${near(movers, t)} | cp: drop ${near(st.gems, c)} sign ${near(j.signs || [], c)} mover ${near(movers, c)}`);
  });
}

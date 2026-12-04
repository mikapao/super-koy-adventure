import { buildJson } from "./gen.mjs";
import { readFileSync } from "node:fs";
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { assembleStage } = await import(P + "src/world/assemble.js");
const { scatterDecor } = await import(P + "src/world/decor/scatter.js");
function stats(st, seed, density = 1) {
  const rail = st.rail.map((p) => [p.x, p.y || 0, p.z]);
  const { items, total } = scatterDecor({ rail, pieces: st.pieces, seed, density, stageId: st.id });
  const c = {}; for (const it of items) c[it.kind] = (c[it.kind] || 0) + 1;
  // glade knoll: a knoll with r <= 4 and at least one flower within it and no tree within it
  const knolls = items.filter((i) => i.kind === "knoll");
  let glades = 0;
  for (const k of knolls) {
    const inside = items.filter((i) => i !== k && Math.hypot(i.x - k.x, i.z - k.z) < k.r);
    if (k.r <= 4 && inside.some((i) => i.kind === "flower") && !inside.some((i) => i.kind === "tree")) glades++;
  }
  return { seed, per100: { trees: +(100 * (c.tree || 0) / total).toFixed(1), flowers: +(100 * (c.flower || 0) / total).toFixed(1), knolls: +(100 * knolls.length / total).toFixed(2), glades: +(100 * glades / total).toFixed(2) } };
}
const old = assembleStage(JSON.parse(readFileSync("E:/Dev/project-hq/super-koy-adventure/public/stages/forest-greybox.json", "utf8")));
console.log("old forest", JSON.stringify(stats(old, 1)));
const st = assembleStage(buildJson({}));
for (let s = 1; s <= 16; s++) console.log(JSON.stringify(stats(st, s)));

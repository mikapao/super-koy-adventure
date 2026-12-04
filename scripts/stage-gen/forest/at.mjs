import { readFileSync } from "node:fs";
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { assembleStage } = await import(P + "src/world/assemble.js");
const { closestOnRail } = await import(P + "src/logic/rail.js");
const json = JSON.parse(readFileSync("E:/Dev/project-hq/super-koy-adventure/public/stages/forest.json", "utf8"));
const st = assembleStage(json); const R = st.rail.map((p) => [p.x, p.y || 0, p.z]);
for (const a of json.animals.slice(0, 14)) { const c = closestOnRail(R, { x: a.x, y: 0, z: a.z }); console.log(a.kind, c.t.toFixed(0), Math.hypot(a.x - c.point.x, a.z - c.point.z).toFixed(1)); }

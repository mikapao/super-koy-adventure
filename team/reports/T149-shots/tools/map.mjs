// T149: per spoke, a top view of the walkers against the challenges (data for map.py). Run from the repo root:
//   node team/reports/T149-shots/tools/map.mjs team/reports/T149-shots && python3 team/reports/T149-shots/tools/map.py team/reports/T149-shots
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stageContext } from "./walkers.mjs";
const outDir = process.argv[2] || "team/reports/T149-shots";
const player = JSON.parse(readFileSync("src/config.json", "utf8")).player;
const all = {};
for (const n of [1, 2, 3, 4, 5]) {
  const json = JSON.parse(readFileSync(`public/stages/candy-s${n}.json`, "utf8"));
  const ctx = stageContext(json, player), st = ctx.st;
  const ribbons = st.pieces.filter((p) => p.type === "ribbon" && !p.wall && !p.barrier).map((p) => ({ pts: p.points.map((q) => [q.x, q.z]), w: p.width }));
  const solids = st.pieces.filter((p) => (p.type === "box" || p.type === "obox" || p.type === "disc") && !p.wall && !p.barrier && !p.seam && !p.sign).map((p) => p.type === "disc" ? { c: [p.x, p.z], r: p.r } : { c: [p.x, p.z], w: p.w, d: p.d, yaw: p.yaw || 0 });
  all[n] = {
    name: json.name, rail: st.rail.map((p) => [p.x, p.z]), ribbons, solids,
    hazards: ctx.hazards.map((h) => ({ a: [h.a.x, h.a.z], b: [h.b.x, h.b.z], pad: h.pad, what: h.what })),
    keep: ctx.keep.map((k) => ({ c: [k.x, k.z], r: k.r, what: k.what })),
    zones: ctx.zones.map((z) => z.poly),
    walkers: (json.enemies || []).map((e) => ({ c: [e.x, e.z], kind: e.kind, patrol: e.patrol.map((p) => [p.x, p.z]) })),
  };
}
writeFileSync(join(outDir, "tools", "map-data.json"), JSON.stringify(all));
console.log("map data written");

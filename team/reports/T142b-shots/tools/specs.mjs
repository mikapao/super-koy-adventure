// T142b: the look specs (team/reports/T142-shots/tools/look.mjs) for the T142b shots: node specs.mjs <dir>  -> <dir>/spec-<stage>.json
// The gate on a spoke end (S1), a hub gate (gate 1), the forest gate, a totem by a checkpoint (S1, S5 arena, forest), an S1 stepping stone
// with Mikoy on it (side), an S1 rock-candy pillar, the S3 summit ridge from the plaza, the S3 frosting band over the cut, the hub macaron step.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const out = path.resolve(process.argv[2] || path.join(ROOT, "team/reports/T142b-shots"));
const { assembleStage } = await import(path.join(ROOT, "src/world/assemble.js"));
const { assembleHub } = await import(path.join(ROOT, "src/world/dessert/hubPlan.js"));
const { closestOnRail } = await import(path.join(ROOT, "src/logic/rail.js"));
const load = (id) => JSON.parse(readFileSync(path.join(ROOT, `public/stages/${id}.json`), "utf8"));
const r2 = (v) => +v.toFixed(2);
const P = (a) => a.map(r2);
// a gate: from the front-left (Mikoy in front of it) and a low close view of the base's front corner (where it meets the path)
const gateShots = (id, g, floorY = g.y) => {
  const f = [Math.sin(g.yaw || 0), Math.cos(g.yaw || 0)], rt = [f[1], -f[0]];
  const at = [g.x - f[0] * 3.2 + rt[0] * 0.6, floorY, g.z - f[1] * 3.2 + rt[1] * 0.6];
  return [
    { name: `${id}-gate-front`, at: P(at), cam: P([g.x - f[0] * 8.5 + rt[0] * 3.5, floorY + 2.4, g.z - f[1] * 8.5 + rt[1] * 3.5, g.x, floorY + 1.4, g.z]) },
    { name: `${id}-gate-base`, at: P(at), cam: P([g.x - f[0] * 4.2 - rt[0] * 4.2, floorY + 0.7, g.z - f[1] * 4.2 - rt[1] * 4.2, g.x + rt[0] * 1.2, floorY + 0.5, g.z + rt[1] * 1.2]) },
  ];
};
// the totem beside a checkpoint (pieces.js totemSpot: 2 m out on the side the point leans to, left of the rail on the centre line): Mikoy
// walks against it (she stops at its face), the camera along the path
const totemShot = (id, st, c, k) => {
  const r = closestOnRail(st.rail.map((q) => [q.x, q.y || 0, q.z]), c);
  let nx = c.x - r.point.x, nz = c.z - r.point.z; const len = Math.hypot(nx, nz);
  if (len > 0.3) { nx /= len; nz /= len; } else { nx = -r.tangent.z; nz = r.tangent.x; }
  const t = [r.tangent.x, r.tangent.z], s = [c.x + nx * 2, c.z + nz * 2], at = [c.x + nx * (2 - 0.69 - 0.37), c.y, c.z + nz * (2 - 0.69 - 0.37)];
  return { name: `${id}-totem-${k}`, at: P(at), cam: P([s[0] - t[0] * 5.5 - nx * 2.5, c.y + 2.0, s[1] - t[1] * 5.5 - nz * 2.5, s[0], c.y + 0.9, s[1]]) };
};
const specs = {};
{ // S1: the end gate, the totem, a stepping stone (side, Mikoy on it), a rock-candy pillar
  const st = assembleStage(load("candy-s1"));
  const st1 = st.pieces.find((p) => p.type === "disc" && p.stone && p.r < 1.3), top = st1.y + st1.h / 2;
  const pil = st.pieces.filter((p) => p.type === "disc" && p.pillar)[2], ptop = pil.y + pil.h / 2;
  specs["candy-s1"] = [...gateShots("candy-s1", st.goal), totemShot("candy-s1", st, st.checkpoints[0], 1),
    { name: "candy-s1-stone-side", at: P([st1.x, top, st1.z]), cam: P([st1.x + 4.2, top + 0.5, st1.z + 2.0, st1.x, top + 0.3, st1.z]) },
    { name: "candy-s1-pillar-hops", at: P([pil.x, ptop, pil.z]), cam: P([pil.x + 3.2, ptop + 5.5, pil.z + 3.2, pil.x, ptop - 0.8, pil.z]) }];
}
{ // S3: the ridge from the plaza (Mikoy against its face), the frosting band over the cut
  const json = load("candy-s3"), st = assembleStage(json), w = st.pieces.find((p) => p.ridgeWall), half = w.w / 2 + 0.12;
  const ax = [Math.sin(w.yaw), Math.cos(w.yaw)], ac = [Math.cos(w.yaw), -Math.sin(w.yaw)], y = json.cliffs.plaza.y;
  const at = [w.x - ac[0] * (half + 0.36), y, w.z - ac[1] * (half + 0.36)];
  specs["candy-s3"] = [
    { name: "candy-s3-ridge-plaza", at: P(at), cam: P([at[0] + ax[0] * 3.5 - ac[0] * 2.2, y + 1.3, at[1 + 1] + ax[1] * 3.5 - ac[1] * 2.2, at[0], y + 0.7, at[2]]) },
    { name: "candy-s3-cap-drips", at: [-142.5, 21.3, 119.4], cam: [-133.5, 21.2, 118.5, -142.4, 20.4, 115.7] }, // (the summit cupcake's cap where the rim walk comes in: the drip over the walk's bank is gone)
    ...gateShots("candy-s3", st.goal),
  ];
}
{ // S5: the totem on the arena and on a landing, the end gate on the arena
  const st = assembleStage(load("candy-s5"));
  specs["candy-s5"] = [totemShot("candy-s5", st, st.checkpoints[0], 1), totemShot("candy-s5", st, st.checkpoints[2], 3), ...gateShots("candy-s5", st.goal)];
}
{ // the hub: gate 1 (Tier 1) and gate 5 (Tier 3), the drum's macaron step
  const st = assembleHub(load("candy")), hub = st.hub;
  const g1 = hub.gates[0], g5 = hub.gates[4];
  const gs = (g, k) => gateShots(`candy-hub${k}`, { ...g.goal, y: g.y }, g.y);
  const D = hub.drum;
  specs.candy = [...gs(g1, 1), ...gs(g5, 5),
    { name: "candy-macaron-step", at: P([D.x + D.stepDir.x * 4.2, 0, D.z + D.stepDir.z * 4.2]), cam: P([D.x + D.stepDir.x * 5.2 - D.stepDir.z * 3.2, 1.2, D.z + D.stepDir.z * 5.2 + D.stepDir.x * 3.2, D.x + D.stepDir.x * 2.4, 0.2, D.z + D.stepDir.z * 2.4]) },
    { name: "candy-macaron-step-on", at: P([D.x + D.stepDir.x * 2.3, 0.24, D.z + D.stepDir.z * 2.3]), cam: P([D.x + D.stepDir.x * 4.0 + D.stepDir.z * 2.8, 1.0, D.z + D.stepDir.z * 4.0 - D.stepDir.x * 2.8, D.x + D.stepDir.x * 2.3, 0.4, D.z + D.stepDir.z * 2.3]) }];
}
{ // the forest: the end gate and the first two totems; Snow Mountain: the end gate and the first totem
  const st = assembleStage(load("forest"));
  specs.forest = [...gateShots("forest", st.goal), totemShot("forest", st, st.checkpoints[0], 1)];
  const sn = assembleStage(load("snow"));
  specs.snow = [...gateShots("snow", sn.goal), totemShot("snow", sn, sn.checkpoints[1], 2)];
}
for (const [id, list] of Object.entries(specs)) writeFileSync(path.join(out, `spec-${id}.json`), JSON.stringify(list, null, 1));
console.log(Object.entries(specs).map(([k, v]) => `${k}: ${v.map((q) => q.name).join(", ")}`).join("\n"));

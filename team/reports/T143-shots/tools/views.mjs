// T143: the before / after views of the Dessert Town hub and spokes (the same cameras for both runs).
//   node views.mjs > views.json      every view: { stage, name, at: [x, y, z] (Mikoy), cam: [px, py, pz, tx, ty, tz] }
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
const R = (id) => JSON.parse(readFileSync(new URL(`../../../../public/stages/${id}.json`, import.meta.url), "utf8"));
const railAt = (rail, d) => { let acc = 0; for (let i = 1; i < rail.length; i++) { const a = rail[i - 1], b = rail[i], L = Math.hypot(b.x - a.x, b.z - a.z); if (acc + L >= d && L > 0) { const f = (d - acc) / L; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L }; } acc += L; } const e = rail[rail.length - 1]; return { ...e, tx: 1, tz: 0 }; };
const railLen = (rail) => { let L = 0; for (let i = 1; i < rail.length; i++) L += Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z); return L; };
const r3 = (v) => Math.round(v * 100) / 100;
const views = [];
const add = (stage, name, at, cam) => views.push({ stage, name, at: at.map(r3), cam: cam.map(r3) });
// the hub (explicit spots: the courtyard at the portal, the plaza, Tier 2, Tier 3, a spoke gate, a courtyard corner, close-ups)
add("candy", "hub-1-courtyard", [0, 0.3, -51.6], [0, 6.5, -61, 0, 1.2, -44]);
add("candy", "hub-2-plaza", [0, 0.3, -27], [7, 8, -39, 0, 1.5, -17]);
add("candy", "hub-3-tier2", [-8.07, 12.3, -16.6], [-14, 18, -27, -4, 12.5, -8]);
add("candy", "hub-4-tier3", [11.35, 28.3, -4.38], [19, 33, -12, 6, 28.5, 0]);
add("candy", "hub-5-gate1", [-22, 0.3, -6], [-12, 4.5, -10, -25, 1.5, -4.9]);
add("candy", "hub-6-corner", [-4.5, 0.3, -50], [2, 3.2, -56, -6, 0.6, -46]);
add("candy", "hub-7-wafer-close", [0, 0.3, -40], [1.8, 1.7, -43, -0.4, 0.2, -38.5]);
add("candy", "hub-8-overview", [0, 0.3, -51.6], [38, 48, -62, 0, 6, -4]);
// the spokes: 3 follow views along the rail (behind, above), a close-up of her shadow on the path, a side view (AO at the props' feet)
for (let n = 1; n <= 5; n++) {
  const id = `candy-s${n}`, st = assembleStage(R(id)), L = railLen(st.rail);
  const view = (name, d, back, up, ahead, side = 0) => {
    const q = railAt(st.rail, d), a = railAt(st.rail, d + ahead), nx = q.tz, nz = -q.tx;
    add(id, `${id}-${name}`, [q.x, q.y + 0.3, q.z], [q.x - q.tx * back + nx * side, q.y + up, q.z - q.tz * back + nz * side, a.x, a.y + 0.6, a.z]);
  };
  view("1-start", L * 0.12, 7, 4.2, 6);
  view("2-mid", L * 0.42, 7, 4.2, 6);
  view("3-late", L * 0.72, 7, 4.2, 6);
  view("4-shadow-close", L * 0.3, 2.8, 1.9, 1.2);
  view("5-side", L * 0.56, 1.5, 3.5, 2, 8);
  view("6-wide", L * 0.86, 13, 8, 10, 4);
}
console.log(JSON.stringify(views, null, 1));

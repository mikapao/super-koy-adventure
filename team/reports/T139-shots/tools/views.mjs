// T139: the look-shot list (rail spots by arc length) for look.mjs: node views.mjs > views.json
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s4.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]), cum = [0];
for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const at = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const r = (v) => Math.round(v * 100) / 100;
const V = [], put = (name, t, o = {}) => { const q = at(t), lat = o.lat || 0, x = q.x - q.tz * lat, z = q.z + q.tx * lat, f = at(t + 8); V.push({ name, at: [r(x), r(o.y ?? q.y + 0.3), r(z)], face: [r(f.x - f.tz * lat), r(f.z + f.tx * lat)], ...(o.cam ? { cam: o.cam(q, x, z) } : {}), wait: o.wait || 2600 }); };
const hop = (k) => [...stage.pieces, ...stage.movers].find((o) => o.hop === k);
const which = process.argv[2] || "all";
if (which === "all" || which === "a") {
  put("v01-start", 2);
  put("v02-road", 50);
  { const t = tOf(hop(0).from); put("v03-tiles", t - 5); put("v03b-tiles-side", t + 4, { cam: (q, x, z) => [r(x + q.tz * 12), r(q.y + 6), r(z - q.tx * 12), r(x), r(q.y - 1), r(z)] }); }
  { const w = stage.movers.find((m) => m.look === "pinwheel"); put("v04-pinwheel", tOf(w.from) - 5); }
  put("v05-bridge-cp4", tOf(stage.checkpoints[0]) - 9);
}
if (which === "all" || which === "b") {
  put("v06-court-steps", tOf(stage.checkpoints[0]) + 6);
  { const p = hop(8); put("v07-pillars", tOf(p) - 5, { y: 8.3 }); }
  { const p = stage.pieces.find((q) => q.seal === 0); put("v08-seal1", tOf(p) - 3, { y: p.y + p.h / 2 + 0.3 }); }
  { const p = hop(13); put("v09-tiles2", tOf(p.from) - 5, { y: 8.3 }); }
  { const m = stage.movers.find((q) => q.ferry); put("v10-slab", tOf(m.from) - 4, { y: 8.3 }); }
  { const g = json.ruins.gate; put("v11-gate", tOf(g) - 12, { y: 8.3 }); put("v11b-gate-close", tOf(g) - 4, { y: 10.7 }); }
}
if (which === "all" || which === "c") {
  { const g = json.ruins.gate; put("v12-turn", tOf(g) + 3); }
  { const m = stage.movers.filter((q) => q.look === "span"); put("v13-collapse", tOf(m[0].from) - 4); put("v13b-collapse-mid", tOf(m[6].from) - 1, { y: m[6].from.y + 0.3 }); put("v13c-collapse-side", tOf(m[6].from), { cam: (q, x, z) => [r(x - q.tz * 16), r(q.y + 7), r(z + q.tx * 16), r(x), r(q.y - 2), r(z)] }); }
  { const ch = json.ruins.choc.pts; put("v14-choc", tOf({ x: ch[0][0], z: ch[0][2] }) - 2); put("v14b-choc-side", tOf({ x: ch[8][0], z: ch[8][2] }), { cam: (q, x, z) => [r(x + q.tz * 9), r(q.y + 2.5), r(z - q.tx * 9), r(x), r(q.y - 1), r(z)] }); }
  put("v15-key", cum[cum.length - 1] - 16);
}
console.log(JSON.stringify(V, null, 1));

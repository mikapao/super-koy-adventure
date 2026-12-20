// T136: prints the S1 layout per map station (length, turn, heights) and the closest approach between path parts far apart along the walk.
// Run from the repo root: node team/reports/T136-shots/tools/layout.mjs
import { readFileSync } from "node:fs";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
const json = JSON.parse(readFileSync("public/stages/candy-s1.json", "utf8"));
const MAP = [[30,0,0],[50,25,0],[12,0,-0.6],[36,0,0],[14,-20,0],[12,0,0.6],[40,-30,0],[30,0,1],[40,40,0],[10,90,0],[24,0,2.4],[16,-60,1.2],[24,0,3],[16,70,0.6],[20,0,2.4],[18,0,0]];
let cur = { ...json.start }; const st = {};
const railLen = (r) => { let L = 0; for (let i = 1; i < r.length; i++) L += Math.hypot(r[i].x - r[i-1].x, r[i].z - r[i-1].z); return L; };
const all = [];
for (const s of json.sections) {
  const out = SETPIECES_V2[s.type](s, cur);
  const o = st[s.station] || (st[s.station] = { len: 0, yaw0: cur.yaw, y0: cur.y });
  o.len += railLen(out.rail); o.yaw1 = out.exit.yaw; o.y1 = out.exit.y;
  for (const p of out.rail) all.push({ ...p, station: s.station });
  cur = out.exit;
}
const pad = SETPIECES_V2.straight({ length: json.goalPad.length, width: cur.w }, cur);
st[16].len += railLen(pad.rail);
for (const p of pad.rail) all.push({ ...p, station: 16 });
let tot = 0;
for (let i = 1; i <= 16; i++) { const o = st[i], m = MAP[i-1]; tot += o.len;
  console.log(`S${i}: len ${o.len.toFixed(1)} (map ${m[0]}, ${((o.len/m[0]-1)*100).toFixed(1)}%) turn ${(-(o.yaw1-o.yaw0)*180/Math.PI).toFixed(1)} (map ${m[1]}) y ${o.y0.toFixed(2)} -> ${o.y1.toFixed(2)} (map dy ${m[2]})`); }
console.log("total", tot.toFixed(1));
// closest approach between rail points >= 40 m apart along the walk
const cum = [0]; for (let i = 1; i < all.length; i++) cum.push(cum[i-1] + Math.hypot(all[i].x-all[i-1].x, all[i].z-all[i-1].z));
let worst = { d: 1e9 };
for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (cum[j] - cum[i] > 40) { const d = Math.hypot(all[i].x-all[j].x, all[i].z-all[j].z); if (d < worst.d) worst = { d, a: cum[i].toFixed(0), b: cum[j].toFixed(0), dy: (all[j].y-all[i].y).toFixed(1) }; }
console.log("closest approach", worst);
const xs = all.map(p=>p.x), zs = all.map(p=>p.z);
console.log("bbox x", Math.min(...xs).toFixed(0), Math.max(...xs).toFixed(0), "z", Math.min(...zs).toFixed(0), Math.max(...zs).toFixed(0));

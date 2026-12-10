// ASCII map of the village: '#' = closer than 1.5 m to an obstacle or the edge, '.' = free, letters = route cells. Usage: node map.mjs
import { readFileSync } from "node:fs";
import { assembleArea } from "../../../../src/world/area.js";
import { areaObstacles } from "../../../../src/logic/npcPatrol.js";
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/village.json", import.meta.url), "utf8"));
const area = assembleArea(json), obs = areaObstacles(area), R = area.areaBounds.radius;
const keys = Object.keys(json.npcRoutes), ch = {};
keys.forEach((k, i) => (ch[k] = "ABCDEFGHIJKLMNOP"[i]));
const grid = new Map();
for (const k of keys) { const p = json.npcRoutes[k].points; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = 40; for (let j = 0; j <= n; j++) grid.set(`${Math.round(a.x + (b.x - a.x) * j / n)},${Math.round(a.z + (b.z - a.z) * j / n)}`, ch[k]); } }
for (let z = 30; z >= -30; z--) {
  let s = String(z).padStart(3) + " ";
  for (let x = -30; x <= 30; x++) {
    const g = grid.get(`${x},${z}`); if (g) { s += g; continue; }
    let w = R - Math.hypot(x, z); for (const o of obs) w = Math.min(w, o.dist([x, z]));
    s += w < 1.5 ? "#" : ".";
  }
  console.log(s);
}
console.log(ch);

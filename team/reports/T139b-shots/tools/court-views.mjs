// T139b: look-shot specs for the courtyard (courtyard frame u, v -> world): node court-views.mjs > spec.json
import { readFileSync } from "node:fs";
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s4.json", import.meta.url), "utf8"));
const C = json.ruins.court, F = C.frame, fx = Math.sin(F.yaw), fz = Math.cos(F.yaw);
const W = (u, v) => [+(F.ox + u * fx - v * fz).toFixed(2), +(F.oz + u * fz + v * fx).toFixed(2)];
const r = (v) => +v.toFixed(2);
const V = [];
const at = (name, u, v, y, fu, fv, o = {}) => { const p = W(u, v), f = W(fu, fv); V.push({ name, at: [p[0], y, p[1]], face: f, ...(o.cam ? { cam: o.cam } : {}), wait: o.wait || 2600, ...(o.eval ? { eval: o.eval } : {}) }); };
const cam = (pu, pv, py, tu, tv, ty) => { const p = W(pu, pv), t = W(tu, tv); return [p[0], py, p[1], t[0], ty, t[1]]; };
const which = process.argv[2] || "look";
if (which === "look") {
  at("c01-from-steps-top", -13.5, 0, 12.3, 10, 0);
  at("c02-overview", 20, 0, 8.3, 30, 0, { cam: cam(-14, -22, 38, 22, 0, 6) });
  at("c03-top-down", 20, 0, 8.3, 30, 0, { cam: cam(22, -0.1, 70, 22, 0, 8) });
  at("c04-floor-entrance", 2, 0, 8.3, 20, 0);
  at("c05-pillars-lip", 22.5, 6.5, 8.3, 22.5, 12);
  at("c06-tiles-lip", 8, -5.8, 8.3, 8, -12);
  at("c07-slab-lip", 27.5, 12.4, 8.3, 36, 12.4);
  at("c08-gate", 34, -2, 8.3, 44, -8);
}
console.log(JSON.stringify(V, null, 1));

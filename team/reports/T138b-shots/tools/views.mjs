// T138b: the shot list (rail spots by arc length) for shots.mjs; node views.mjs > views.json prints it for look.mjs (T138 tools)
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s3.json", import.meta.url), "utf8"));
const stage = assembleStage(json), C = json.cliffs;
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]), cum = [0];
for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const at = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const r = (v) => Math.round(v * 100) / 100;
const V = [], put = (name, t, o = {}) => { const q = at(t), lat = o.lat || 0, x = q.x - q.tz * lat, z = q.z + q.tx * lat, f = at(t + 8); V.push({ name, at: [r(x), r(q.y + 0.3), r(z)], face: [r(f.x - f.tz * lat), r(f.z + f.tx * lat)], ...(o.cam ? { cam: o.cam(q, x, z) } : {}), wait: o.wait || 2600 }); };
const sign2 = json.signs.find((s) => s.id === "s3-liners"), L = stage.pieces.filter((p) => p.cliff === "stepLight");
const hall = tOf(C.pits[0].to) + 2.2; void sign2;
put("01-tunnel-benches", hall);
put("01b-tunnel-benches-side", hall + 2, { cam: (q, x, z) => [r(x - q.tz * 2.0 - q.tx * 3), r(q.y + 1.1), r(z + q.tx * 2.0 - q.tz * 3), r(x - q.tz * 4.2 + q.tx * 3), r(q.y + 0.1), r(z + q.tx * 4.2 + q.tz * 3)] });
{ const p = L[1], q = at(tOf(p)); V.push({ name: "02-pit-cream-step-lights", at: [p.x, p.y + p.h / 2 + 0.2, p.z], face: [L[2].x, L[2].z], cam: [r(p.x - q.tx * 2.6 + q.tz * 2.2), r(p.y + p.h / 2 + 1.6), r(p.z - q.tz * 2.6 - q.tx * 2.2), r(L[3].x), r(p.y), r(L[3].z)], wait: 2600 }); }
{ const p = L[1]; V.push({ name: "02b-pit-cream-follow", at: [p.x, p.y + p.h / 2 + 0.2, p.z], face: [L[2].x, L[2].z], wait: 2600 }); }
const tp = tOf(C.tunnel.portal);
put("03-cave-exit", tp + 1.5);
put("03b-cave-exit-left", tp + 4, { lat: 1.6 });
put("03c-cut-side", tp + 6, { cam: (q, x, z) => [r(x + q.tz * 13 + q.tx * 2), r(q.y + 4.5), r(z - q.tx * 13 + q.tz * 2), r(x), r(q.y + 1), r(z)] });
put("03d-cut-from-above", tp + 7, { cam: (q, x, z) => [r(x + q.tz * 10 - q.tx * 4), r(q.y + 13), r(z - q.tx * 10 - q.tz * 4), r(x + q.tx * 2), r(q.y), r(z + q.tz * 2)] });
put("03e-portal-from-cut", tp + 9, { cam: (q, x, z) => [r(x + q.tx * 2), r(q.y + 1.6), r(z + q.tz * 2), r(C.tunnel.portal.x), r(C.tunnel.portal.y + 2), r(C.tunnel.portal.z)] });
const sumStart = stage.pieces.find((p) => p.type === "ribbon" && Math.min(...p.elev) > 30), s0 = tOf(sumStart.points[0]);
put("04-summit-near-gate", s0 + 1.2, { lat: 1.8 });
put("04b-summit-feet-side", s0 + 1.2, { lat: 1.8, cam: (q, x, z) => [r(x - q.tz * 2.4), r(q.y + 0.55), r(z + q.tx * 2.4), r(x), r(q.y + 0.35), r(z)] });
const cr = C.slots.find((s) => s.kind === "crack"), cv = C.slots.find((s) => s.kind === "crevasse");
{ const mx = (cr.a.x + cr.b.x) / 2, mz = (cr.a.z + cr.b.z) / 2, q = at(tOf(cr.a)); put("05b-crack-cream-above", tOf(cr.a) - 2.5, { cam: () => [r(mx - q.tx * 0.7 + q.tz * 1.6), r(cr.y + 2.4), r(mz - q.tz * 0.7 - q.tx * 1.6), r(mx + q.tx * 0.2 - q.tz * 0.6), r(cr.cream), r(mz + q.tz * 0.2 + q.tx * 0.6)] }); }
put("06-crevasse-cream", tOf(cv.a) - 3.5, { cam: (q, x, z) => [r(x + q.tz * 3), r(q.y + 3.4), r(z - q.tx * 3), r((cv.a.x + cv.b.x) / 2), r(cv.cream), r((cv.a.z + cv.b.z) / 2)] });
export const VIEWS = V;
if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(V, null, 1));

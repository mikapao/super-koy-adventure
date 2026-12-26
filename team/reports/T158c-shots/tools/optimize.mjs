// T158c: the fit loop's helper: coordinate descent on the geometry's tables (puppuppingGeo.js exports them as plain objects, read when
// the geometry is built) to raise the silhouette IoU against the sheet (fit.mjs). Prints the tuned values; they are written back into
// puppuppingGeo.js by hand (and judged by eye: the design rules come first, the optimiser only nudges sizes / positions).
// Objective: the mean of (whole + head) / 2 over the 0 / 90 / 180 / 270 views at their own yaw, plus the 45 / 135 / 225 / 315 views
// weighted WD at the yaw the sheet really draws them at (yawscan.mjs: about 29 / 151 / 209.5 / 330.5 deg; at 45 deg no rigid model can
// match those drawings, see the Coder notes).
// usage: node optimize.mjs <group> [sweeps]   groups: see GROUPS below
import { pathToFileURL } from "node:url";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sheetMasks, modelMask, iou, VIEWS, HEAD_CUT, SS } from "./fit.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const G = await import(pathToFileURL(resolve(here, "../../../../src/actors/boss/puppuppingGeo.js")).href);
const group = process.argv[2] || "hair", sweeps = +(process.argv[3] || 4), WD = +(process.env.WD || 0.5);
const D = Math.PI / 180, DIAG = process.env.NOMINAL ? {} : { q45: -30 * D, q135: -151.5 * D, q225: -209.5 * D, q315: -330.5 * D }; // (= fit.mjs DRAWN)
const sheet = sheetMasks();
function score() {
  const geo = G.puppuppingGeometry({ props: "none" });
  let sum = 0, wsum = 0; const per = {};
  for (const [v, yaw0] of VIEWS) {
    const cell = sheet.cells[v], yaw = DIAG[v] ?? yaw0, w = DIAG[v] ? WD : 1;
    const cut = Math.round((cell.metric.ground - HEAD_CUT * cell.metric.pxm - cell.y0) * SS) * cell.W;
    let best = null;
    for (const dx of [-2, -1, 0, 1, 2, 3, -3]) { const m = modelMask(geo, cell, yaw, dx), s = iou(m, cell.m); if (!best || s > best.s) best = { s, m, dx }; }
    for (const dd of [-0.5, 0.5]) { const m = modelMask(geo, cell, yaw, best.dx + dd), s = iou(m, cell.m); if (s > best.s) best = { s, m, dx: best.dx + dd }; }
    const h = iou(best.m, cell.m, 0, cut);
    per[v] = [+best.s.toFixed(4), +h.toFixed(4)];
    sum += w * (best.s + h) / 2; wsum += w;
  }
  return { f: sum / wsum, per, tris: geo.tris };
}
// a parameter: [name, object, key (or index path), step, min, max]
const P = (name, obj, path, step, lo = -9, hi = 9) => ({ name, step, lo, hi, get: () => path.reduce((o, k) => o[k], obj), set: (v) => { const o = path.slice(0, -1).reduce((o2, k) => o2[k], obj); o[path[path.length - 1]] = +v.toFixed(4); } });
const { HEAD, HAIR, BUN, BANGS, BODY } = G;
const GROUPS = {
  hair: () => [P("HAIR.yc", HAIR, ["yc"], 0.02), P("HAIR.ryUp", HAIR, ["ryUp"], 0.02), P("HAIR.ryDnX", HAIR, ["ryDnX"], 0.02), P("HAIR.ryDnZ", HAIR, ["ryDnZ"], 0.02), P("HAIR.W", HAIR, ["W"], 0.01), P("HAIR.F", HAIR, ["F"], 0.015), P("HAIR.B", HAIR, ["B"], 0.01), P("HAIR.sq", HAIR, ["sq"], 0.1, 1.8, 3),
    ...HAIR.rim.map((r, i) => P(`HAIR.rim[${i}]`, HAIR, ["rim", i, 1], 0.02, 0.9, 1.6))],
  head: () => HEAD.rings.flatMap((r, i) => [P(`HEAD.rings[${i}].W`, HEAD, ["rings", i, 1], 0.01, 0.05, 0.8), P(`HEAD.rings[${i}].F`, HEAD, ["rings", i, 2], 0.01, 0.05, 0.8)]).concat([P("HEAD.bottom.y", HEAD, ["bottom", 1], 0.01)]),
  bangs: () => ["violet", "magenta"].flatMap((k) => [1, 2, 3].flatMap((i) => [P(`BANGS.${k}.th[${i}]`, BANGS, [k, "th", i], 0.01, 0.02, 0.2), P(`BANGS.${k}.lift[${i}]`, BANGS, [k, "lift", i], 0.01, -0.03, 0.1)])),
  buns: () => [P("BUN.x", BUN, ["x"], 0.01), P("BUN.y", BUN, ["y"], 0.01), P("BUN.z", BUN, ["z"], 0.015), P("BUN.r", BUN, ["r"], 0.006), P("BUN.ry", BUN, ["ry"], 0.006), P("BUN.rz", BUN, ["rz"], 0.006)],
  body: () => [P("legs.x", BODY, ["legs", "x"], 0.01), P("legs.z", BODY, ["legs", "z"], 0.01),
    ...BODY.legs.rings.flatMap((r, i) => [P(`legs[${i}].rx`, BODY, ["legs", "rings", i, 1], 0.008), P(`legs[${i}].rz`, BODY, ["legs", "rings", i, 2], 0.008)]),
    P("pear.z", BODY, ["pear", "z"], 0.01), ...BODY.pear.rings.flatMap((r, i) => [P(`pear[${i}].rx`, BODY, ["pear", "rings", i, 1], 0.01), P(`pear[${i}].rz`, BODY, ["pear", "rings", i, 2], 0.01)]),
    P("bodice.z", BODY, ["bodice", "z"], 0.01), P("bodice.top.rx", BODY, ["bodice", "top", 1], 0.01), P("bodice.top.rz", BODY, ["bodice", "top", 2], 0.01), P("bodice.mid.rx", BODY, ["bodice", "mid", 1], 0.01), P("bodice.mid.rz", BODY, ["bodice", "mid", 2], 0.01),
    P("bodice.hemPt.rx", BODY, ["bodice", "hemPt", 0], 0.01), P("bodice.hemPt.rz", BODY, ["bodice", "hemPt", 2], 0.01), P("bodice.hemV.rx", BODY, ["bodice", "hemV", 0], 0.01), P("bodice.hemV.rz", BODY, ["bodice", "hemV", 2], 0.01),
    P("arm.down", BODY, ["arm", "down"], 1, 25, 30), P("arm.len", BODY, ["arm", "len"], 0.01), P("armK", BODY, ["armK"], 0.04)],
};
const params = group.split("+").flatMap((g) => GROUPS[g]());
let cur = score();
console.log(`start f ${cur.f.toFixed(5)} tris ${cur.tris} ${JSON.stringify(cur.per)}`);
for (let sw = 0; sw < sweeps; sw++) {
  let moved = 0;
  for (const p of params) {
    const v0 = p.get();
    let improved = false;
    for (const dir of [1, -1]) {
      const v = v0 + dir * p.step; if (v < p.lo || v > p.hi) continue;
      p.set(v); const s = score();
      if (s.f > cur.f + 1e-5) { cur = s; improved = true; moved++;
        // keep going this way while it helps
        for (let k = 2; k < 6; k++) { const v2 = v0 + dir * p.step * k; if (v2 < p.lo || v2 > p.hi) break; p.set(v2); const s2 = score(); if (s2.f > cur.f + 1e-5) cur = s2; else { p.set(v0 + dir * p.step * (k - 1)); break; } }
        break; }
      p.set(v0);
    }
    if (!improved) p.step *= 0.6;
  }
  console.log(`sweep ${sw + 1}: f ${cur.f.toFixed(5)} moved ${moved} ${JSON.stringify(cur.per)}`);
}
for (const p of params) console.log(`${p.name} = ${p.get()}`);
console.log(JSON.stringify({ BODY, BANGS, HEAD: { rings: HEAD.rings, bottom: HEAD.bottom }, HAIR: { yc: HAIR.yc, ryUp: HAIR.ryUp, ryDnX: HAIR.ryDnX, ryDnZ: HAIR.ryDnZ, W: HAIR.W, F: HAIR.F, B: HAIR.B, sq: HAIR.sq, rim: HAIR.rim }, BUN }));

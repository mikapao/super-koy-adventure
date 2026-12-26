// T158c: the sheet's own front / side disagreement, measured: for every view, the yaw at which our model's silhouette fits that sheet view
// best (scan +-30 deg round the view's nominal yaw in 2.5 deg steps, then 0.5 deg), with the IoU there and at the nominal yaw.
// usage: node yawscan.mjs [--geo path]   (prints a table; writes ../yawscan.json)
import { writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sheetMasks, modelMask, iou, VIEWS } from "./fit.mjs";
const here = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), gi = args.indexOf("--geo");
const geoPath = resolve(gi >= 0 ? args[gi + 1] : join(here, "../../../../src/actors/boss/puppuppingGeo.js"));
const { puppuppingGeometry } = await import(pathToFileURL(geoPath).href);
const geo = puppuppingGeometry({ props: "none" }), sheet = sheetMasks(), D = Math.PI / 180, out = {};
const best = (cell, yaw) => { let b = 0; for (let dx = -12; dx <= 12; dx += 1) b = Math.max(b, iou(modelMask(geo, cell, yaw, dx), cell.m)); return b; };
for (const [v, yaw0] of VIEWS) {
  const cell = sheet.cells[v];
  let by = yaw0, bi = 0;
  for (let d = -30; d <= 30; d += 2.5) { const s = best(cell, yaw0 + d * D); if (s > bi) { bi = s; by = yaw0 + d * D; } }
  const c0 = by; for (let d = -2; d <= 2; d += 0.5) { const s = best(cell, c0 + d * D); if (s > bi) { bi = s; by = c0 + d * D; } }
  const nom = best(cell, yaw0);
  // the angle away from the front, as the sheet labels it (0 front, 90 right, 180 back, 270 left)
  const lab = (y) => (((-y / D) % 360) + 360) % 360;
  out[v] = { labelDeg: +lab(yaw0).toFixed(1), bestDeg: +lab(by).toFixed(1), iouNominal: +nom.toFixed(4), iouBestYaw: +bi.toFixed(4) };
  console.log(`${v.padEnd(6)} sheet ${String(out[v].labelDeg).padStart(5)} deg -> best fit at ${String(out[v].bestDeg).padStart(5)} deg: IoU ${nom.toFixed(4)} -> ${bi.toFixed(4)}`);
}
writeFileSync(join(here, "../yawscan.json"), JSON.stringify(out, null, 1));

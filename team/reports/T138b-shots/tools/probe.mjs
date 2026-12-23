// T138b: probe the drawn surface vs her standing height (ray picks down on every visible mesh) at points along the S3 rail.
// node probe.mjs outDir [t0 t1 step]   env CHROME, TMPDIR, PORT
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { openChrome, D, ready, waitFor } from "../../T138-shots/tools/cdp.mjs";
const outDir = process.argv[2] || "/tmp/ska/probe";
const t0 = +(process.argv[3] || 380), t1 = +(process.argv[4] || 432), step = +(process.argv[5] || 2);
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s3.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const c = await openChrome(outDir);
const PICK = (x, z, y0) => `(() => { const sc = ${D}.scene(); const r = sc.createPickingRay(0, 0, null, sc.activeCamera); r.origin.set(${x}, ${y0}, ${z}); r.direction.set(0, -1, 0); r.length = 30;
  const hits = sc.multiPickWithRay(r, (m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 3 && !/mikoy|player|shadow|blob|gem|drop|sky|cloud/i.test(m.name)) || [];
  return hits.map((h) => ({ n: h.pickedMesh.name, y: +h.pickedPoint.y.toFixed(3) })).sort((a, b) => b.y - a.y).slice(0, 3); })()`;
try {
  await c.send("Page.navigate", { url: `http://localhost:${process.env.PORT || 5180}/?stage=candy-s3&dev&stats&gfx=high` });
  await waitFor(c, ready("candy-s3"), "load", 150); await c.sleep(1500);
  for (let t = t0; t <= t1; t += step) {
    for (const lat of (process.env.LAT || "0").split(",").map(Number)) {
      const q = railAt(t), x = q.x - q.tz * lat, z = q.z + q.tx * lat;
      await c.ev(`${D}.teleport(${x}, ${q.y + 0.5}, ${z}); true`); await c.sleep(+(process.env.WAIT || 700));
      const p = await c.ev(`${D}.pos()`);
      const hits = await c.ev(PICK(p.x, p.z, p.y + 3));
      const top = hits[0];
      console.log(`t ${t.toFixed(1)} lat ${lat} rail y ${q.y.toFixed(3)} her ${p.y.toFixed(3)} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) drawn ${top ? top.y.toFixed(3) + " " + top.n : "-"} d ${top ? (top.y - p.y).toFixed(3) : "-"}  ${hits.slice(1).map((h) => h.n + "@" + h.y).join(" ")}`);
    }
  }
  console.log(c.logs.filter((l) => /EXC/i.test(l)).join("\n"));
} finally { c.close(); }

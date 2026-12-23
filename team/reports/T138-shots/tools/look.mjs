// T138: quick look shots of the S3 spoke (teleport + follow camera, or a fixed camera). node look.mjs outDir views.json
// views: [{ name, at: [x, y, z] (teleport), face: [x, z] (optional), cam: [px, py, pz, tx, ty, tz] (optional fixed camera), wait (ms), t (game time) }]
import { readFileSync } from "node:fs";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2], views = JSON.parse(readFileSync(process.argv[3], "utf8"));
const c = await openChrome(outDir);
try {
  const port = process.env.PORT || 5180;
  await c.send("Page.navigate", { url: `http://localhost:${port}/?stage=candy-s3&dev&stats&gfx=high` });
  await waitFor(c, ready("candy-s3"), "load", 150);
  await c.sleep(1500);
  for (const v of views) {
    if (v.at) await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]})`);
    if (v.t !== undefined) await c.ev(`${D}.setGameTime(${v.t}, ${!!v.hold})`);
    if (v.face) await c.ev(`${D}.facePoint(${v.face[0]}, ${v.face[1]})`);
    if (v.cam) await c.ev(camHook(...v.cam)); else await c.ev(camFree);
    await c.sleep(v.wait || 1800);
    await c.shot(v.name, 0);
  }
  console.log(c.logs.filter((l) => /EXC|error/i.test(l)).join("\n"));
} finally { c.close(); }

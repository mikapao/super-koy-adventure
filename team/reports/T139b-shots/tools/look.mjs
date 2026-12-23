// T139b (a copy of the T139 tool) T139: quick look shots of Spoke 4 (dev): node look.mjs outDir spec.json  (spec: [{ name, at: [x, y, z], face: [x, z], cam?: [px, py, pz, tx, ty, tz], wait }])
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2], spec = JSON.parse(readFileSync(process.argv[3], "utf8")), devPort = process.env.PORT || 5180;
const c = await openChrome(outDir);
try {
  await c.send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s4&dev&stats&gfx=high${process.env.EXTRA || ""}` });
  await waitFor(c, ready("candy-s4"), "load", 150);
  await c.sleep(1500);
  await c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  for (const v of spec) {
    if (v.eval) await c.ev(v.eval);
    await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]}); ${D}.facePoint(${v.face[0]}, ${v.face[1]}); true`);
    if (v.cam) await c.ev(camHook(...v.cam)); else await c.ev(camFree);
    await c.shot(v.name, v.wait || 2500);
  }
  console.log("exceptions:", c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5).join(" | ") || "none");
} catch (e) { console.log("ERROR", e.stack || e); } finally { writeFileSync(join(outDir, "look-log.txt"), c.logs.join("\n")); c.close(); }

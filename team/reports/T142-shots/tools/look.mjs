// T142: look shots of any Dessert Town stage (dev): node look.mjs outDir stageId spec.json
//   spec: [{ name, at: [x, y, z] (Mikoy: the decor cells build round her), cam: [px, py, pz, tx, ty, tz], wait? }]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook } from "./cdp.mjs";
const outDir = process.argv[2], stageId = process.argv[3], spec = JSON.parse(readFileSync(process.argv[4], "utf8")), devPort = process.env.PORT || 5180;
const c = await openChrome(outDir);
try {
  await c.send("Page.navigate", { url: `http://localhost:${devPort}/?stage=${stageId}&dev&stats&gfx=high${process.env.EXTRA || ""}` });
  if (!(await waitFor(c, ready(stageId), "load", 300))) throw new Error("load timed out: " + JSON.stringify(await c.ev(`(() => ({ g: !!window.skaGame, d: !!(window.skaGame && window.skaGame.debug), t: document.body.innerText.slice(0, 200) }))()`)));
  await c.sleep(1500);
  await c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  for (const v of spec) {
    await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]}); true`);
    await c.ev(camHook(...v.cam));
    await c.shot(v.name, v.wait || 2500);
  }
  console.log("exceptions:", c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5).join(" | ") || "none");
} catch (e) { console.log("ERROR", e.stack || e); } finally { writeFileSync(join(outDir, `look-log-${stageId}.txt`), c.logs.join("\n")); c.close(); }

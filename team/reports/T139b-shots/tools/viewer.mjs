// T139b: a dev-viewer shot (e.g. ?model=seal&view=sheet): node viewer.mjs outFile "query" [w h] [jpeg]   env CHROME, TMPDIR, PORT
import { writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { openChrome } from "./cdp.mjs";
const [out, query, w = "844", h = "390", fmt = "png"] = process.argv.slice(2), port = process.env.PORT || 5180;
const c = await openChrome(dirname(out));
try {
  await c.send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 2, mobile: false });
  await c.send("Page.navigate", { url: `http://localhost:${port}/?${query}` });
  for (let i = 0; i < 300; i++) { await c.sleep(100); try { if (await c.ev("!!(window.skaSeal && window.skaSeal.ready)")) break; } catch (e) { /* loading */ } }
  await c.sleep(1500);
  console.log(JSON.stringify(await c.ev("window.skaSeal && window.skaSeal.tris")));
  const r = await c.send("Page.captureScreenshot", fmt === "jpeg" ? { format: "jpeg", quality: 90 } : { format: "png" });
  writeFileSync(out, Buffer.from(r.result.data, "base64"));
  console.log("exceptions:", c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join(" | ") || "none");
} finally { c.close(); }

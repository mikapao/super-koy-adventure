// T156b (copy of T156) quick probe: load ?stage=candy-sky in headless Chrome (844 x 390 @2x) on :5181, log errors, take a few shots.
import { openChrome, D, waitFor } from "../../T145-shots/tools/cdp.mjs";
const out = process.argv[2] || "team/reports/T156b-shots/probe", q = process.argv[3] || "";
const c = await openChrome(out);
try {
  await c.send("Page.navigate", { url: `http://localhost:5181/?stage=candy-sky&dev&stats${q}` });
  const ok = await waitFor(c, `(() => { try { return ${D}.state() === "playing" && !!${D}.flight(); } catch (e) { return false; } })()`, "load", 120);
  console.log("loaded", ok);
  await c.sleep(2500);
  console.log(JSON.stringify(await c.ev(`${D}.flight()`)).slice(0, 1500));
  await c.ev(`(() => { const r = document.querySelector(".screen.story"); if (r) r.style.visibility = "hidden"; return true; })()`);
  await c.shot("p1");
  for (const s of (process.env.AT || "").split(";").filter(Boolean)) { await c.ev(`${D}.flightPlace(${s})`); await c.sleep(800); await c.shot("at-" + s.replace(/,/g, "_")); }
  console.log(c.logs.filter((l) => /EXC|error|warn/i.test(l)).slice(0, 20).join("\n"));
} finally { c.close(); }

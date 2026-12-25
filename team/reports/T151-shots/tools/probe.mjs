// T151: a quick probe (debug helper): loads the hub on :5181 and evaluates the expressions given on the command line, one per line, with waits.
//   node probe.mjs "expr" "sleep:1500" "expr" ...
import { openChrome, D, ready, waitFor } from "./cdp.mjs";
const c = await openChrome(process.env.OUT || "team/reports/T151-shots/raw");
try {
  await c.send("Page.navigate", { url: `http://localhost:5181/?stage=candy&dev&stats${process.env.Q || ""}` });
  await waitFor(c, ready("candy"), "load", 300); await c.sleep(1500);
  for (const a of process.argv.slice(2)) {
    if (a.startsWith("sleep:")) { await c.sleep(+a.slice(6)); continue; }
    if (a.startsWith("shot:")) { await c.shot(a.slice(5), 300); continue; }
    console.log(a.slice(0, 60), "=>", JSON.stringify(await c.ev(a.replace(/\$D/g, D))).slice(0, 600));
  }
  console.log(c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join("\n"));
} catch (e) { console.log("ERR", e.message); } finally { c.close(); }

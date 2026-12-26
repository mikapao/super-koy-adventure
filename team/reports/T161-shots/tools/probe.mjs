// T161 quick probe: loads a castle URL on :5181, waits until playing, prints the castle state + errors, one shot. node probe.mjs [query] [name]
import { openChrome, D } from "../../T145-shots/tools/cdp.mjs";
const PORT = Number(process.env.PORT || 5181); if (PORT === 5180) throw new Error("use 5181");
const q = process.argv[2] || "stage=candy-castle&stats&dev", name = process.argv[3] || "probe";
const c = await openChrome("team/reports/T161-shots/probe");
try {
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?${q}` });
  let ok = false;
  for (let i = 0; i < 400 && !ok; i++) { await c.sleep(100); try { ok = await c.ev(`${D}.state() === "playing" && !!${D}.castle()`); } catch (e) { /* loading */ } }
  console.log("ready", ok);
  await c.sleep(1500);
  console.log(JSON.stringify(await c.ev(`${D}.castle()`)).slice(0, 1500));
  console.log(JSON.stringify(await c.ev(`${D}.pos()`)));
  await c.shot(name, 300);
  console.log(c.logs.filter((l) => /EXC|error|warn/i.test(l)).slice(0, 20).join("\n"));
} finally { c.close(); }

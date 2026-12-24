// T149: the dessert walker sheet (?model=enemy&view=sheet) and single views. Run from the repo root:
// CHROME=... TMPDIR=/tmp/ska PORT=5181 node team/reports/T149-shots/tools/sheet.mjs team/reports/T149-shots
import { openChrome, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T149-shots", port = process.env.PORT || 5181;
const views = (process.env.VIEWS || "sheet").split(",");
const c = await openChrome(outDir);
try {
  for (const v of views) {
    const [kind, view] = v.includes(":") ? v.split(":") : ["gummy", v];
    await c.send("Page.navigate", { url: `http://localhost:${port}/?model=enemy&kind=${kind}&view=${view}` });
    await waitFor(c, "!!(window.skaEnemy && window.skaEnemy.ready)", "viewer", 60);
    console.log(JSON.stringify(await c.ev("window.skaEnemy.tris")));
    await c.shot(view === "sheet" ? "enemy-sheet" : `enemy-${kind}-${view}`, 1500);
  }
  console.log(c.logs.filter((l) => l.startsWith("EXC") || l.startsWith("error")).join("\n"));
} finally { c.close(); }

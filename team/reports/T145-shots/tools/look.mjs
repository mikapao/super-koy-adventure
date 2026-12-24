// T145 (a copy of T144-shots/tools/look.mjs): env RIVER=clean|polluted switches the hub river live (debug riverClean) after the load; shot names get -clean.
// T143: before / after shots and numbers of the Dessert Town hub and spokes (headless Chrome, 844 x 390 @2x).
//   node look.mjs outDir [stageIds,comma] [gfx high|low]     env PORT (dev server: 5180 = after, 5181 = a HEAD copy = before), PHONE=1, WALK=1
// Per view: Mikoy teleported to `at`, the camera fixed (views.json), a shot, and the ?stats numbers (draw calls, active triangles, shadow
// casters / receivers). WALK=1: then she is teleported along the whole rail (every cell of the spoke built) and the shader links that
// happened after the stage's first play frame are counted (0 = nothing compiled in play).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2], only = process.argv[3] ? process.argv[3].split(",") : null, gfx = process.argv[4] || "high", devPort = process.env.PORT || 5180;
const views = JSON.parse(readFileSync(process.env.VIEWS || new URL("./views.json", import.meta.url), "utf8")); // (VIEWS = another view list)
const stages = [...new Set(views.map((v) => v.stage))].filter((s) => !only || only.includes(s));
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1], casters: +(t.match(/(\d+) casters/) || [0, -1])[1], receivers: +(t.match(/(\d+) receivers/) || [0, -1])[1], map: (t.match(/shadows (high \d+|low)/) || [0, "?"])[1] });
const result = {};
for (const id of stages) {
  const c = await openChrome(outDir);
  const rec = (result[id] = { views: {}, links: null });
  try {
    await c.send("Page.navigate", { url: `http://localhost:${devPort}/?stage=${id}&dev&stats&gfx=${gfx}` });
    if (!(await waitFor(c, ready(id), "load", 300))) throw new Error("load timed out");
    const playFrame = await c.ev("window.__playFrame || window.__frame");
    await c.sleep(1500);
    if (process.env.RIVER) { await c.ev(`(() => { const g = ${D}; if (g.riverClean) g.riverClean(${process.env.RIVER === "clean"}); return true; })()`); await c.sleep(300); }
    await c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && el.style.top !== '72px') el.style.visibility = 'hidden'; } return true; })()`);
    for (const v of views.filter((w) => w.stage === id)) {
      await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]}); true`);
      await c.ev(camHook(...v.cam));
      await c.sleep(2500);
      const s = [];
      for (let k = 0; k < 4; k++) { s.push(parse(await c.ev(statsText))); await c.sleep(300); }
      await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = 'hidden'; return true; })()`);
      await c.shot(v.name + (process.env.RIVER === "clean" ? "-clean" : "") + (gfx === "low" ? "-low" : ""), 300);
      await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = ''; return true; })()`);
      rec.views[v.name] = { dc: Math.max(...s.map((q) => q.dc)), tris: Math.max(...s.map((q) => q.tris)), casters: Math.max(...s.map((q) => q.casters)), receivers: Math.max(...s.map((q) => q.receivers)), map: s[0].map };
      console.log(id, v.name, JSON.stringify(rec.views[v.name]));
    }
    await c.ev(camFree);
    if (process.env.WALK && id !== "candy") {
      const rail = await c.ev(`${D}.rail().map((p) => [p.x, p.y, p.z])`);
      let maxDc = 0, maxCast = 0;
      for (let i = 0; i < rail.length; i += 2) {
        await c.ev(`${D}.teleport(${rail[i][0]}, ${rail[i][1] + 0.6}, ${rail[i][2]}); true`);
        await c.sleep(120);
        if (i % 10 === 0) { const q = parse(await c.ev(statsText)); maxDc = Math.max(maxDc, q.dc); maxCast = Math.max(maxCast, q.casters); }
      }
      rec.walk = { maxDc, maxCast };
    }
    if (process.env.WALK && id === "candy") { // the hub: every spawn
      let maxDc = 0, maxCast = 0;
      for (const sp of ["portal", "t2", "t3", "gate1", "gate2", "gate3", "gate4", "gate5"]) {
        const p = await c.ev(`${D}.hub().spawns.${sp}`);
        await c.ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await c.sleep(900);
        const q = parse(await c.ev(statsText)); maxDc = Math.max(maxDc, q.dc); maxCast = Math.max(maxCast, q.casters);
      }
      rec.walk = { maxDc, maxCast };
    }
    await c.sleep(500);
    const links = await c.ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 200) }))");
    rec.links = { total: links.length, inPlay: links.filter((l) => l.frame > playFrame + 1).length, sample: links.filter((l) => l.frame > playFrame + 1).slice(0, 3) };
    console.log(id, "links", JSON.stringify(rec.links), rec.walk ? JSON.stringify(rec.walk) : "");
    rec.exceptions = c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5);
  } catch (e) { console.log("ERROR", id, e.stack || e); rec.error = String(e); } finally { c.close(); }
}
const file = join(outDir, `numbers-${gfx}${process.env.PHONE ? "-phone" : ""}${process.env.RIVER === "clean" ? "-clean" : ""}.json`);
let old = {}; try { old = JSON.parse(readFileSync(file, "utf8")); } catch (e) { /* new */ }
writeFileSync(file, JSON.stringify({ ...old, ...result }, null, 1));

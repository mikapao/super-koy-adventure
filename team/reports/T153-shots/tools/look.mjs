// T153 (after T145-shots/tools/look.mjs): shots + ?stats numbers of the hub's spoke gates (the pollution smoke on unfinished gates).
//   node look.mjs outDir [gfx high|low]     env PORT (5181), PHONE=1, DONE=10000 (the saved dessert.done flags, 1 = done; default none),
//   ONLY=name,name (views), AB=1 (each view's numbers again with the smoke mesh off for a moment: its own cost), NOSHOT=1, SWITCH=1 (live switches during play: All spokes done / Spokes reset (the dev panel's buttons clicked in play), links counted)
// Shots are JPEG (small). Shader links after the first play frame are counted (0 = nothing compiled in play).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "../../T145-shots/tools/cdp.mjs";
const outDir = process.argv[2], gfx = process.argv[3] || "high", devPort = process.env.PORT || 5181;
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const views = JSON.parse(readFileSync(new URL("./views.json", import.meta.url), "utf8")).filter((v) => !only || only.includes(v.name));
const done = (process.env.DONE || "00000").split("").map((c) => c === "1");
const tag = (process.env.DONE ? "-done" + process.env.DONE : "") + (gfx === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const KEYP = "superKoyAdventure.progress";
const result = { views: {} };
const c = await openChrome(outDir);
const jpg = async (name) => { await c.sleep(300); const r = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 80 }); writeFileSync(join(outDir, name + ".jpg"), Buffer.from(r.result.data, "base64")); console.log("shot", name); };
try {
  await c.send("Page.navigate", { url: `http://localhost:${devPort}/?stats` });
  await c.sleep(800);
  await c.ev(`localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert: { keys: [false, false, false, false, false], done, introSeen: true } }))}); true`);
  await c.send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&dev&stats&gfx=${gfx}` });
  if (!(await waitFor(c, ready("candy"), "load", 300))) throw new Error("load timed out");
  const playFrame = await c.ev("window.__playFrame || window.__frame");
  await c.sleep(1500);
  result.start = await c.ev(`(() => { const d = ${D}.dessert(), m = ${D}.riverClean().mist; return { done: d.done, glowing: d.glowing, smoke: m && m.gateSmoke }; })()`);
  console.log("start", JSON.stringify(result.start));
  await c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && el.style.top !== '72px') el.style.visibility = 'hidden'; } return true; })()`);
  for (const v of views) {
    await c.ev(`${D}.teleport(${v.at[0]}, ${v.at[1]}, ${v.at[2]}); true`);
    await c.ev(camHook(...v.cam));
    await c.sleep(2500);
    const s = [];
    for (let k = 0; k < 4; k++) { s.push(parse(await c.ev(statsText))); await c.sleep(300); }
    await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = 'hidden'; return true; })()`);
    if (!process.env.NOSHOT) await jpg(v.name + tag);
    await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = ''; return true; })()`);
    result.views[v.name] = { dc: Math.max(...s.map((q) => q.dc)), tris: Math.max(...s.map((q) => q.tris)) };
    if (process.env.AB) { // the same view with the smoke mesh switched off for a moment (an A / B of its own cost; it is switched back on)
      const sw = (on) => c.ev(`(() => { const m = ${D}.scene().getMeshByName("dessert-gate-smoke"); if (!m) return false; m.setEnabled(${on}); return true; })()`);
      await sw(false); await c.sleep(600);
      const o = []; for (let k = 0; k < 4; k++) { o.push(parse(await c.ev(statsText))); await c.sleep(300); }
      await sw(true); await c.sleep(300);
      Object.assign(result.views[v.name], { dcOff: Math.max(...o.map((q) => q.dc)), trisOff: Math.max(...o.map((q) => q.tris)) });
    }
    console.log(v.name, JSON.stringify(result.views[v.name]));
  }
  if (process.env.SWITCH) { // live: the dev panel's two spoke buttons (the same path: progress + look.setGlow), back and forth during play
    result.switches = [];
    for (const action of ["done", "reset", "done", "reset"]) {
      const r = await c.ev(`(() => { const b = document.querySelector('.dev-panel [data-spokes="${action}"], [data-spokes="${action}"]'); if (!b) return "no button"; b.click(); return "clicked"; })()`);
      await c.sleep(1200);
      const st = await c.ev(`(() => { const d = ${D}.dessert(), m = ${D}.riverClean().mist; return { done: d.done, glowing: d.glowing, smoke: m && m.gateSmoke && m.gateSmoke.gates }; })()`);
      result.switches.push({ action, r, ...st });
      console.log("switch", action, r, JSON.stringify(st));
    }
  }
  await c.ev(camFree);
  await c.sleep(500);
  const links = await c.ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 200) }))");
  result.links = { total: links.length, inPlay: links.filter((l) => l.frame > playFrame + 1).length, sample: links.filter((l) => l.frame > playFrame + 1).slice(0, 3) };
  console.log("links", JSON.stringify(result.links));
  result.exceptions = c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5);
  if (result.exceptions.length) console.log("EXCEPTIONS", result.exceptions);
} catch (e) { console.log("ERROR", e.stack || e); result.error = String(e); } finally { c.close(); }
writeFileSync(join(outDir, `numbers${tag || "-fresh"}${process.env.AB ? "-ab" : ""}.json`), JSON.stringify(result, null, 1));

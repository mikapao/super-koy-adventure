// T134e: the winding chocolate river shots (copy of T134c-shots/tools/sky-shots.mjs; same CDP harness), all phone size (844 x 390 CSS px
// at DPR 2.37 = 2000 x 923):
//   r01 from the portal looking at the hub; r02 / r03 from the bridge crest looking left (west) / right (east) along the river;
//   r04 from Tier 3 over the river; r05-r07 the waterfall (from the bridge side, from the river bank, close); r08 the rapids; r09 the
//   banks by the bridge (jetty, gumdrops, reeds); r10 from Tier 1 looking south-east.
// Also logs the shader links after the first play frame (T49 inst.js), draw calls (the ?stats line) and the hub look's triangle counts.
// node river-shots.mjs <outDir>     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server, default 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleHub } from "../../../../src/world/dessert/hubPlan.js";
import { hubRiverGeometry } from "../../../../src/world/dessert/hubLand.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134e-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const page = list.find((t) => t.type === "page"); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; } } catch (e) { /* not up */ }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
  });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
const out = [];
const log = (s) => { out.push(s); console.log(s); };
async function shot(name) { await sleep(400); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const stats = () => ev(`[...document.querySelectorAll('div')].filter(d=>/draw calls/.test(d.textContent) && d.children.length === 0).map(d=>d.textContent.replace(/\\n/g,'; ')).join('|')`);
const freeCam = (p, t) => ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
  if (window.__fc) sc.onBeforeRenderObservable.remove(window.__fc);
  window.__fc = sc.onBeforeRenderObservable.add(() => { cam.position.set(${p[0]}, ${p[1]}, ${p[2]}); cam.setTarget(new V(${t[0]}, ${t[1]}, ${t[2]})); cam.minZ = 0.05; }); return true; })()`);
const freeOff = () => ev(`(() => { const sc = window.skaGame.debug.scene(); if (window.__fc) sc.onBeforeRenderObservable.remove(window.__fc); window.__fc = null; return true; })()`);
const phone = () => send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2.37, mobile: false });

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await phone();
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.hub())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(2000);
  log(`playing at frame ${playFrame}`);
  log(`look: ${JSON.stringify(await ev(`(() => { const sc = window.skaGame.debug.scene(); return { meshes: sc.meshes.filter((m) => m.name.startsWith("dessert") && m.isEnabled()).map((m) => m.name + ":" + m.getTotalIndices() / 3), materials: sc.materials.filter((m) => m.name.startsWith("matDessert")).map((m) => m.name) }; })()`))}`);
  log(`stats at the portal: ${await stats()}`);
  await shot("r01-portal-looking-at-hub");
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const go = async (name, p, yaw) => { if (only && !only.test(name)) return; await ev(`${D}.teleport(${p[0]}, ${p[1]}, ${p[2]})`); await ev(`${D}.camYaw(${yaw})`); await sleep(1800); log(`stats ${name}: ${await stats()}`); await shot(name); };
  await go("r02-bridge-crest-looking-left-west", [0, 3.5, -40.5], -90);
  await go("r03-bridge-crest-looking-right-east", [0, 3.5, -40.5], 90);
  await go("r04-tier3-over-the-river", [0, 28.6, -9.5], 180);
  await go("r04b-tier3-over-the-river-west", [-6, 28.6, -6], 230);
  await go("r10-tier1-looking-south-east", [16, 0.6, -24], 140);
  await go("r11-tier1-looking-south-west", [-16, 0.6, -24], 220);
  const fc = async (name, p, t) => { if (only && !only.test(name)) return; await freeCam(p, t); await sleep(1500); await shot(name); };
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  const RG = hubRiverGeometry(assembleHub(JSON.parse(readFileSync(new URL("../../../../public/stages/candy.json", import.meta.url), "utf8"))).hub);
  const F = RG.falls;
  log(`falls at (${F.x.toFixed(1)}, ${F.z.toFixed(1)}), lip y ${F.lipY}; rapids ${JSON.stringify(RG.rapids.map((r) => [+r.x.toFixed(1), +r.z.toFixed(1)]))}`);
  await fc("r04c-tier3-looking-down-over-the-river", [0, 31, -9], [-10, -2.5, -46]);
  await fc("r05-waterfall-from-the-bridge-side", [-40, 8, -46], [F.x, 6, F.z]);
  await fc("r06-waterfall-from-the-bank", [-66, 2, -30], [F.x, 5, F.z]);
  await fc("r07-waterfall-close", [-80, 1.5, -22], [F.x, 6, F.z]);
  for (let i = 0; i < RG.rapids.length; i++) { const r = RG.rapids[i], sec = RG.sections.find((q) => q.s >= r.s + 12) || RG.sections[RG.sections.length - 1];
    await fc(`r08-rapids-${i + 1}`, [sec.p.x - sec.lat[0] * 3, 3.5, sec.p.z - sec.lat[1] * 3], [r.x, -2.5, r.z]); }
  await fc("r09-banks-by-the-bridge-west", [-6, 1.5, -48], [-20, -2, -40]);
  await fc("r09b-banks-by-the-bridge-east", [6, 1.5, -48], [22, -2, -42]);
  await freeOff();
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) el.style.visibility = ''; return true; })()`);
  const all = await ev("window.__links");
  const after = all.filter((l) => l.frame > playFrame);
  log(`shader links: ${all.length} total, ${after.length} after the first play frame ${JSON.stringify(after.map((l) => l.defs.slice(0, 160)))}`);
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed/.test(l)).slice(0, 20))}`);
  writeFileSync(join(outDir, "river-shots-log.txt"), out.join("\n") + "\n");
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

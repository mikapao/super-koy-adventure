// T134c: the hub sky + landscape + wafer floor shots (same CDP harness as T134-shots/tools/hub-shots.mjs).
//   p01-p04  landscape phone size (844 x 390 CSS px at DPR 2.37 = 2000 x 923) from the Tier 1 walkway looking out (like the owner's shot)
//   p05-p06  the same size from Tier 3 looking out over the horizon
//   p07      from the portal (phone size)
//   c01-c02  wafer floor close-ups with sprinkles (free camera), c03 the bridge deck
//   d01      the page background forced dark red (#400) after load: the sky dome covers it
// Also logs the shader links after the first play frame (T49 inst.js), draw calls (the ?stats line) and the hub look's triangle counts.
// node sky-shots.mjs <outDir>     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server, default 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134c-" + port);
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
  await shot("p07-portal-phone");
  const sky0 = await ev(`window.skaGame.debug.scene().getMeshByName("dessert-clouds").rotation.y`); await sleep(1500);
  log(`clouds drift: rotation.y ${sky0} -> ${await ev(`window.skaGame.debug.scene().getMeshByName("dessert-clouds").rotation.y`)}`);
  // the Tier 1 walkway (like the owner's phone shot: the cake drum on one side, the land on the other)
  const walk = [["p01-tier1-west-walkway-north", [-24.5, 0.6, -8.5], 0], ["p02-tier1-east-walkway-south", [25.5, 0.6, 8], 180],
    ["p03-tier1-north-walkway-west", [6, 0.6, 26], -90], ["p04-tier1-southwest-out", [-20, 0.6, -18], -135]];
  for (const [name, p, yaw] of walk) {
    await ev(`${D}.teleport(${p[0]}, ${p[1]}, ${p[2]})`); await ev(`${D}.camYaw(${yaw})`); await sleep(1600);
    if (name.startsWith("p01")) log(`stats on the walkway: ${await stats()}`);
    await shot(name);
  }
  // Tier 3, looking out
  await ev(`${D}.teleport(-4, 28.6, -6)`); await ev(`${D}.camYaw(200)`); await sleep(1600); await shot("p05-tier3-looking-south-west");
  log(`stats on tier 3: ${await stats()}`);
  await ev(`${D}.teleport(4, 28.6, 4)`); await ev(`${D}.camYaw(40)`); await sleep(1600); await shot("p06-tier3-looking-north-east");
  // the wafer floor close-ups (the HUD hidden)
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  await ev(`${D}.teleport(-26, 0.6, -6)`);
  await freeCam([-22.5, 1.8, 12.5], [-24.5, 0, 16.5]); await sleep(1400); await shot("c01-wafer-floor-sprinkles");
  await freeCam([-20, 0.7, 14], [-26, 0, 19]); await sleep(1400); await shot("c02-wafer-floor-grazing");
  await freeCam([1.8, 3.2, -45], [0, 2.4, -38]); await sleep(1400); await shot("c03-bridge-deck");
  await freeOff();
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) el.style.visibility = ''; return true; })()`);
  // the page background forced dark: the sky dome covers it
  await ev(`${D}.teleport(-24.5, 0.6, -8.5)`); await ev(`${D}.camYaw(0)`); await sleep(1200);
  await ev(`(() => { document.body.style.background = "#400"; document.documentElement.style.background = "#400"; return true; })()`);
  await sleep(800); await shot("d01-page-background-forced-dark");
  log(`body background now: ${await ev("document.body.style.background")}`);
  const all = await ev("window.__links");
  const after = all.filter((l) => l.frame > playFrame);
  log(`shader links: ${all.length} total, ${after.length} after the first play frame ${JSON.stringify(after.map((l) => l.defs.slice(0, 160)))}`);
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed/.test(l)).slice(0, 20))}`);
  writeFileSync(join(outDir, "sky-shots-log.txt"), out.join("\n") + "\n");
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

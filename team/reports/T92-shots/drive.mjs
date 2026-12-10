// T92 drive (from T90 drive.mjs): node drive.mjs <outDir> [gfx]
// (from T87 drive-env): headless Chrome via CDP: ?stage=village&stats shots (bridge spawn, plaza north, hall steps, south over the river, bird's-eye), stats and post-start shader compiles.
// CHROME=... TMPDIR=/tmp/ska node drive-village.mjs <outDir> [gfx high|low]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
const gfx = process.argv[3] || "high";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "map-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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
const instrument = readFileSync("/home/paohaus/Projects/super-koy-adventure/team/reports/T49-shots/tools/inst.js", "utf8");
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=village&stats&gfx=${gfx}` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.rail())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  const stats = async () => ev(`(() => { const sc = window.skaGame.debug.scene(), e = sc.getEngine(); return { fps: Math.round(e.getFps()), drawCalls: e._drawCalls ? e._drawCalls.current : null, tris: Math.round(sc.getActiveIndices() / 3), meshes: sc.getActiveMeshes().length, materials: sc.materials.length, totalTris: sc.meshes.reduce((n, m) => n + (m.isEnabled() ? m.getTotalIndices() / 3 : 0), 0) }; })()`);
  const out = { gfx, shots: {} };
  const free = async (name, pos, tgt) => { await ev(`(() => { const sc = window.skaGame.debug.scene(); if (window.__camObs) sc.onBeforeRenderObservable.remove(window.__camObs); const cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(${pos}); cam.setTarget(new cam.position.constructor(${tgt})); cam.maxZ = 400; }); })()`); await sleep(1800); await shot(name); out.shots[name] = await stats(); };
  const frameMs = async (name) => { await ev(`window.__gaps.length = 0`); await sleep(6000); const g = await ev(`window.__gaps.slice()`); const s = g.slice().sort((x, y) => x - y); out.frameMs = out.frameMs || {}; out.frameMs[name] = { mean: +(g.reduce((x, y) => x + y, 0) / g.length).toFixed(1), median: +s[s.length >> 1].toFixed(1), n: g.length }; };
  const casters = async () => ev(`(document.body.innerText.match(/shadows high[^\\n]*/) || [""])[0]`);
  const tp = async (x, z) => { await ev(`window.skaGame.debug.teleport(${x}, 0, ${z})`); await sleep(2500); };
  await shot("1-bridge-spawn"); out.shots.spawn = await stats(); out.casters = await casters(); await frameMs("spawn");
  await tp(0, -2); await shot("2-plaza"); out.shots.plaza = await stats();
  await free("3-reference", "-30, 16, -82", "4, 0, -42");
  await free("3b-reference2", "-34, 20, -88", "6, 2, -38");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); if (window.__camObs) sc.onBeforeRenderObservable.remove(window.__camObs); window.__camObs = null; })()`);
  await tp(0, -30.5); await shot("4a-wall-south"); // Mikoy at the south wall
  await tp(31, 0); await shot("4b-wall-east");
  await tp(-31, 0); await shot("4c-wall-west");
  await tp(0, 31); await shot("4d-wall-north");
  await free("5-river-close", "-14, 5, -52", "-4, -0.3, -38");
  await free("5b-river-far", "60, 12, -60", "100, 0, -38");
  await free("6-birdseye", "0, 90, -30", "0, 0, -26");
  await free("7-north", "0, 30, -40", "0, 8, 60");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((l) => l.frame > playFrame).length;
  out.shaderCompilesTotal = links.length;
  out.playFrame = playFrame;
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 12)));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

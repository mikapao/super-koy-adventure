// T87 (from T86): headless Chrome via CDP: ?stage=village&stats shots (bridge spawn, plaza north, hall steps, south over the river, bird's-eye), stats and post-start shader compiles.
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
  await shot("1-bridge-spawn"); out.shots.spawn = await stats();
  await ev(`window.skaGame.debug.teleport(0, 0.6, -4)`); await sleep(2500);
  await shot("2-plaza-north"); out.shots.plaza = await stats();
  await ev(`window.skaGame.debug.teleport(-1.1, 0.6, 1.6)`); await sleep(2500);
  await shot("3-hall-steps"); out.shots.hall = await stats();
  // looking south over the river: a free camera from the north bank
  await ev(`(() => { const sc = window.skaGame.debug.scene(), cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(0, 7, -22); cam.setTarget(new cam.position.constructor(0, 1.5, -60)); }); })()`);
  await sleep(2000); await shot("4-south-river");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__camObs); const cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(-60, 45, -80); cam.setTarget(new cam.position.constructor(0, 4, 10)); cam.maxZ = 400; }); })()`);
  await sleep(2000); await shot("5-overview-sw");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__camObs); const cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(0, 14, 30); cam.setTarget(new cam.position.constructor(0, 6, 90)); cam.maxZ = 400; }); })()`);
  await sleep(2000); await shot("6-north-gate-bluffs");
  const free = async (name, pos, tgt) => { await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__camObs); const cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(${pos}); cam.setTarget(new cam.position.constructor(${tgt})); cam.maxZ = 400; }); })()`); await sleep(1800); await shot(name); out.shots[name] = await stats(); };
  await free("7-reference-angle", "6, 17, -50", "0, 1, 2");
  await free("8-closeup-well-hearth", "1, 6.5, -14", "1, 1.2, -1");
  await free("9-closeup-bridge-arch", "-6, 6, -22", "0, 2, -31");
  await free("10-closeup-gate-arch", "-8, 6, 16", "0, 2.5, 32");
  await free("11-houses-east", "6, 7, -8", "17, 1.5, 6");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__camObs); })()`);
  await ev(`window.skaGame.debug.teleport(0, 0.6, 18)`); await sleep(2500);
  await shot("12-behind-hall"); out.shots.behind = await stats();
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((l) => l.frame > playFrame).length;
  out.shaderCompilesTotal = links.length;
  out.playFrame = playFrame;
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 12)));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

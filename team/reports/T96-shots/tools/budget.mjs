// T96 budget breakdown (from T94 drive): node budget.mjs <outDir> [gfx]: per-mesh active tris / submeshes at the spawn view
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
  await sleep(1500);
  const rows = await ev(`(() => { const sc = window.skaGame.debug.scene(); const act = new Set(sc.getActiveMeshes().data.slice(0, sc.getActiveMeshes().length)); const sg = sc.lights.map(l => l.getShadowGenerator && l.getShadowGenerator()).filter(Boolean); const rows = sc.meshes.filter(m => m.isEnabled() && m.getTotalIndices() > 0).map(m => ({ n: m.name, t: Math.round(m.getTotalIndices()/3), sub: m.subMeshes ? m.subMeshes.length : 0, act: act.has(m), mat: m.material ? m.material.name : "", casters: sg.some(g => g.getShadowMap().renderList.includes(m)) })); return rows; })()`);
  const groups = {};
  for (const r of rows) { const k = r.n.replace(/[-_.]?\d+$/, ""); const g = groups[k] || (groups[k] = { n: k, count: 0, tris: 0, act: 0, caster: 0, mat: r.mat }); g.count++; g.tris += r.t; g.act += r.act ? 1 : 0; g.caster += r.casters ? 1 : 0; }
  console.log(Object.values(groups).sort((a, b) => b.tris - a.tris).map((g) => `${g.n.padEnd(34)} x${String(g.count).padEnd(4)} tris ${String(g.tris).padEnd(7)} active ${g.act} casters ${g.caster} ${g.mat}`).join("\n"));
  console.log(await ev(`(() => { const sc = window.skaGame.debug.scene(), e = sc.getEngine(); return JSON.stringify({ drawCalls: e._drawCalls ? e._drawCalls.current : null, activeTris: Math.round(sc.getActiveIndices() / 3) }); })()`));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 6)));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

// T56: game-camera screenshots approaching gapRun brook gaps (headless Chrome via CDP, dev server on :5180).
// node shots.mjs <gfx high|low> <outDir> [gapIndexes, e.g. 0,5,10] [distances, e.g. 9,4]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";

const gfx = process.argv[2] || "high";
const outDir = process.argv[3] || ".";
const picks = (process.argv[4] || "0,5,10").split(",").map(Number);
const dists = (process.argv[5] || "10,4").split(",").map(Number);
mkdirSync(outDir, { recursive: true });
const stage = assembleStage(JSON.parse(readFileSync(new URL("../../../../public/stages/forest.json", import.meta.url), "utf8")));
const rail = stage.rail;
const segs = []; let acc = 0;
for (let i = 0; i < rail.length - 1; i++) { const a = rail[i], b = rail[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z); if (len < 1e-9) continue; segs.push({ a, b, len, t: acc }); acc += len; }
const tOf = (x, z) => { let best = Infinity, bt = 0; for (const s of segs) { const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z; const u = Math.max(0, Math.min(1, ((x - s.a.x) * dx + (z - s.a.z) * dz) / (s.len * s.len))); const d = Math.hypot(s.a.x + dx * u - x, s.a.z + dz * u - z); if (d < best) { best = d; bt = s.t + u * s.len; } } return bt; };
const at = (t) => { for (const s of segs) if (t <= s.t + s.len) { const u = (t - s.t) / s.len; return { x: s.a.x + (s.b.x - s.a.x) * u, y: s.a.y + (s.b.y - s.a.y) * u, z: s.a.z + (s.b.z - s.a.z) * u }; } return rail[rail.length - 1]; };

const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t56-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const page = list.find((t) => t.type === "page"); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; } } catch (e) { }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") logs.push("err: " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
  });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.navigate", { url: `http://localhost:5180/?stage=forest&stats&gfx=${gfx}` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.skaGame && window.skaGame.debug && window.skaGame.debug.state()==='playing')`)) break; } catch (e) { } }
  await sleep(1500);
  for (const k of picks) {
    const b = stage.brooks[k]; if (!b) continue;
    const tg = tOf(b.x, b.z);
    for (const d of dists) {
      const p = at(tg - d);
      await ev(`window.skaGame.debug.teleport(${p.x}, ${p.y + 0.6}, ${p.z})`);
      await sleep(2500);
      await shot(`${gfx}-gap${k}-${d}m`);
    }
  }
  console.log(JSON.stringify({ gfx, brooks: stage.brooks.length, logs }, null, 1));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

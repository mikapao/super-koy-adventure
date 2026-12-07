// T66: URL form ?stage=forest&cp=end: sample Mikoy's position for a few seconds. node endzone.mjs [query]
import { spawn } from "node:child_process";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(process.env.TEMP, "t66e-" + port)}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.navigate", { url: "http://localhost:5180/?model=bear" }); await sleep(2000); // same origin, just to set the dev option
  await ev(`localStorage.setItem('superKoyAdventure.dev', JSON.stringify({ invincible: true }))`);
  await send("Page.navigate", { url: `http://localhost:5180/?dev&stage=forest&cp=end&stats&gfx=low${process.argv[2] || ""}` });
  for (let i = 0; i < 900; i++) { await sleep(100); if (await ev(`window.skaGame && window.skaGame.debug && window.skaGame.debug.state()==='playing'`).catch(() => false)) break; }
  await sleep(1200);
  const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  for (const [w, h] of [[1280, 720], [915, 412]]) { await size(w, h); await sleep(700); writeFileSync(join(import.meta.dirname, `end-zone-url-${w}x${h}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); }
  for (let i = 0; i < 3; i++) { console.log(await ev(`JSON.stringify(window.skaGame.debug.pos())`)); await sleep(400); }
  console.log("goal", await ev(`JSON.stringify(window.skaGame.debug.goal())`));
} finally { chrome.kill(); try { ws.close(); } catch (e) {} }

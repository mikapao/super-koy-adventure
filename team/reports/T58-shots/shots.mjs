// T58 screenshots: node shots.mjs <outDir> <prefix>   (needs the dev server on 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../src/world/assemble.js";
const outDir = process.argv[2] || ".", pre = process.argv[3] || "after";
mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t58-chrome-" + port)}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, `${pre}-${n}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
try {
  await send("Runtime.enable"); await send("Page.enable");
  await size(1280, 720);
  await send("Page.navigate", { url: "http://localhost:5180/?stats&gfx=low" });
  for (let i = 0; i < 300 && !logs.some((l) => l.includes("title visible")); i++) await sleep(100);
  await sleep(300); await shot("title-1280x720");
  await ev(`[...document.querySelectorAll('#ui .title .btn')].find(b=>b.textContent==='Start').click()`);
  for (let i = 0; i < 600 && !logs.some((l) => l.includes("fade in done")); i++) await sleep(100);
  await sleep(1500);
  const gems = assembleStage(await (await fetch("http://localhost:5180/stages/forest.json")).json()).gems;
  const rail = await ev("window.skaGame.debug.rail()");
  // gem close-up: stand 2.5 m before a gem along the rail
  const g = gems[Math.min(2, gems.length - 1)];
  let best = 0, bd = 1e9;
  for (let i = 0; i < rail.length - 1; i++) { const d = Math.hypot(rail[i][0] - g.x, rail[i][2] - g.z); if (d < bd) { bd = d; best = i; } }
  const a = rail[best], b = rail[best + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L;
  await ev(`window.skaGame.debug.teleport(${g.x - tx * 2.6}, ${(g.y || 0) + 0.1}, ${g.z - tz * 2.6})`);
  await sleep(2500); await shot("gem-closeup");
  await ev(`window.skaGame.debug.teleport(${g.x - tx * 1.6}, ${(g.y || 0) + 0.1}, ${g.z - tz * 1.6})`);
  await sleep(1500); await shot("gem-closeup2");
  // pause menu
  await ev(`document.querySelector('#ui .btn.pause').click()`); await sleep(600);
  await shot("pause-1280x720");
  console.log("pause btn heights 1280x720:", await ev(`[...document.querySelectorAll('#ui .screen.pause .btn')].map(b=>b.textContent+':'+Math.round(b.getBoundingClientRect().height)).join(' | ')`));
  await size(915, 412); await sleep(600); await shot("pause-915x412");
  console.log("pause btn heights 915x412:", await ev(`[...document.querySelectorAll('#ui .screen.pause .btn')].map(b=>b.textContent+':'+Math.round(b.getBoundingClientRect().height)+'@y'+Math.round(b.getBoundingClientRect().top)+'-'+Math.round(b.getBoundingClientRect().bottom)).join(' | ')`));
  console.log("errors:", logs.filter((l) => /EXC|rror/.test(l)).join("\n") || "none");
} finally { try { ws.close(); } catch (e) {} chrome.kill(); }

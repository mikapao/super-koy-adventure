// T57 screenshots + timing: node shots.mjs <outDir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t57-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
try {
  await send("Runtime.enable"); await send("Page.enable");
  await size(1280, 720);
  await send("Page.navigate", { url: "http://localhost:5180/?stats&gfx=low" });
  for (let i = 0; i < 300 && !logs.some((l) => l.includes("title ready")); i++) await sleep(100);
  await sleep(250); await shot("00-boot-fading-in");
  for (let i = 0; i < 300 && !logs.some((l) => l.includes("title visible")); i++) await sleep(100);
  await sleep(300);
  await shot("01-title-1280x720");
  await size(915, 412); await sleep(500);
  await shot("02-title-915x412");
  await ev(`[...document.querySelectorAll('#ui .title .btn')].find(b=>b.textContent==='Stages').click()`); await sleep(400);
  await shot("03-stage-panel-915x412");
  await size(1280, 720); await sleep(300);
  await shot("03b-stage-panel-1280x720");
  console.log("focused:", await ev(`document.activeElement.textContent`), "| locked:", await ev(`[...document.querySelectorAll('.stage-panel .btn.locked')].map(b=>b.dataset.stage).join(',')`));
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(300);
  console.log("after Esc panel display:", await ev(`document.querySelector('.stage-panel').style.display`), "focus:", await ev(`document.activeElement.textContent`));
  await ev(`[...document.querySelectorAll('#ui .title .btn')].find(b=>b.textContent==='Start').click()`);
  await sleep(250); await shot("04-fading-out");
  await sleep(1200); await shot("05-black-loading");
  for (let i = 0; i < 400; i++) { await sleep(100); if (logs.some((l) => l.includes("fade in done"))) break; if (i === 30) await shot("05b-still-loading"); }
  await shot("06-first-frame-after-fade-in");
  console.log(logs.filter((l) => /Super Koy/.test(l)).join("\n"));
  console.log("errors:", logs.filter((l) => /EXC|rror/.test(l)).join("\n") || "none");
} finally { try { ws.close(); } catch (e) {} chrome.kill(); }

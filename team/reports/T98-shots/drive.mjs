import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t79-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`team/reports/T98-shots/${n}.png`, Buffer.from(r.result.data, "base64")); };
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const nav = async (u) => { await send("Page.navigate", { url: u }); await sleep(2500); };
const SAVE = JSON.stringify({ unlocked: ["forest", "snow"] });
const boot = async (url, save) => {
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear(); ${save ? `localStorage.setItem('superKoyAdventure.progress', ${JSON.stringify(save)})` : ""}`);
  await nav(url);
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await key("keyDown", "Space", " ", 32); await key("keyUp", "Space", " ", 32);
};
const waitPlay = async () => { for (let i = 0; i < 300; i++) { await sleep(200); if (await ev(`window.skaGame?.debug?.state()`) === "playing") break; } await sleep(1500); };
const panel = async (name) => {
  await sleep(3500);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Stages')?.click()`); await sleep(1500);
  console.log(name, await ev(`[...document.querySelectorAll('.stage-panel button')].map(b=>b.textContent+(b.disabled?'(x)':'')).join(' | ')`));
  await shot(`${name}-panel`);
};
const stageId = () => ev(`window.skaGame.debug.stageId ? window.skaGame.debug.stageId() : (window.skaGame.debug.villagers?.() ? 'area(village)' : 'other')`);
try {
  await send("Runtime.enable"); await send("Page.enable");
  await size(1280, 720);
  await boot("http://localhost:5180/?stats", null);
  await panel("fresh");
  await boot("http://localhost:5180/?stats", SAVE);
  await panel("unlocked");
  await ev(`[...document.querySelectorAll('.stage-panel button')].find(b=>b.textContent==='Village').click()`);
  await waitPlay(); console.log("Village button ->", await stageId()); await shot("route-village-button");
  await boot("http://localhost:5180/?stats", SAVE);
  await sleep(3500);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Start')?.click()`);
  await waitPlay(); console.log("Start ->", await stageId()); await shot("route-start");
  await boot("http://localhost:5180/?stats", SAVE);
  await sleep(3500);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Stages')?.click()`); await sleep(1000);
  await ev(`document.querySelector('.stage-panel button.stage[data-stage="snow"]').click()`);
  await waitPlay(); console.log("Snow stage button ->", await stageId());
  await boot("http://localhost:5180/?stage=snow&stats", SAVE); await waitPlay(); console.log("?stage=snow ->", await stageId());
  await boot("http://localhost:5180/?stage=forest&cp=end&stats", SAVE); await waitPlay();
  console.log("keys", await ev(`Object.keys(window.skaGame.debug).join(',')`));
} catch (e) { console.log("ERR", e.message); }
chrome.kill(); process.exit(0);

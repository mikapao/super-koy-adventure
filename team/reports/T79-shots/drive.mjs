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
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`team/reports/T79-shots/${n}.png`, Buffer.from(r.result.data, "base64")); };
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const nav = async (u) => { await send("Page.navigate", { url: u }); await sleep(2500); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  for (const [w, h] of [[915, 412], [1280, 720]]) {
    await size(w, h);
    await nav("http://localhost:5180/?stats");
    await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
    await key("keyDown", "Space", " ", 32); await key("keyUp", "Space", " ", 32);
    await sleep(3500);
    await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Stages')?.click()`);
    await sleep(1500);
    await shot(`stages-panel-${w}x${h}`);
    console.log(w, "panel buttons", await ev(`[...document.querySelectorAll('.stage-panel button')].map(b=>b.textContent+(b.disabled?'(x)':'')+':'+Math.round(b.getBoundingClientRect().height)).join(' ')`));
    console.log("panel rect", await ev(`JSON.stringify(document.querySelector('.stage-panel').getBoundingClientRect())`));
  }
  // jump to CP3
  await ev(`document.querySelector('.stage-panel button.cp[data-cp="2"]').click()`);
  for (let i = 0; i < 300; i++) { await sleep(200); if (await ev(`window.skaGame?.debug?.state()`) === "playing") break; }
  await sleep(2500);
  console.log("state", await ev(`window.skaGame.debug.state()`), "pos", await ev(`JSON.stringify(window.skaGame.debug.pos())`), "gems", await ev(`document.querySelector('.gemcount')?.textContent`));
  console.log("save", await ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage)))`));
  await shot("cp3-jump-1280x720");
  // boss story via Continue-like jump
  await size(1280, 720);
  await nav("http://localhost:5180/?stage=forest&stats&cp=end");
  for (let i = 0; i < 300; i++) { await sleep(200); if (await ev(`window.skaGame?.debug?.state()`) === "playing") break; }
  await sleep(2000);
  console.log("end gems", await ev(`document.querySelector('.gemcount')?.textContent`));
  await ev(`(()=>{const d=window.skaGame.debug, p=d.pos(), f=d.boss().def.fence, dx=f.x-p.x, dz=f.z-p.z, L=Math.hypot(dx,dz); d.teleport(p.x+dx/L*12, p.y+0.6, p.z+dz/L*12);})()`);
  await sleep(4000);
  console.log("after line", await ev(`window.skaGame.debug.state()`), await ev(`document.querySelector('.story, .screen.story') ? 'story-dom' : 'no story dom'`));
  await shot("boss-story-after-jump");
} catch (e) { console.log("ERR", e.message); }
chrome.kill(); process.exit(0);

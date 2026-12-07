// T66 screenshots + flow checks: node shots.mjs <outDir>   (dev server on :5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t67-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); let logs = [];
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const btn = (txt, scope = "#ui") => ev(`(()=>{const b=[...document.querySelectorAll('${scope} .btn')].find(b=>b.textContent===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true;})()`);
const until = async (cond, ms = 60000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(cond).catch(() => false)) return true; await sleep(100); } return false; };
const playing = `window.skaGame && window.skaGame.debug && window.skaGame.debug.state()==='playing' && !document.querySelector('.fader.on')`;
const nav = async (url) => { logs = []; await send("Page.navigate", { url }); await sleep(800); await until(`!!document.querySelector('#ui .title')`, 20000); };
const res = {};
const mouse = async (x, y) => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 }); };

try {
  await send("Runtime.enable"); await send("Page.enable");
  // Hook the audio context and every gain node so the check can read them.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{const A=window.AudioContext;window.__gains=[];window.AudioContext=function(...a){const c=new A(...a);window.__ctx=c;const cg=c.createGain.bind(c);c.createGain=()=>{const g=cg();window.__gains.push(g);return g;};return c;};window.AudioContext.prototype=A.prototype;})();` });
  await size(1280, 720);
  const B = "http://localhost:5180/";
  // 1. splash at boot, no ctx yet
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await nav(B + "?stats&gfx=low"); await sleep(1200);
  res.splashText = await ev(`document.querySelector(".splash-text").textContent`);
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 640, y: 360 }] }); await sleep(80); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(2500); res.fsNow = await ev(`!!document.fullscreenElement`);
  console.log(JSON.stringify(res, null, 1));
  console.log("logs:", logs.filter((l) => /fullscreen|boot|EXC|rror/.test(l)).join("\n") || "none");
} finally { try { ws.close(); } catch (e) {} chrome.kill(); }

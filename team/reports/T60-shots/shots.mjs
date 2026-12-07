// T60 browser checks via CDP against http://localhost:5180. node t59.mjs <test> ; writes PNGs next to this file.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const BASE = "http://localhost:5180/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log((ok ? "PASS " : "FAIL ") + name + (info ? "  -- " + info : "")); };

async function session(w, h, fn) {
  const port = 9800 + Math.floor(Math.random() * 300);
  const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t60-chrome-" + port);
  const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader", `--window-size=${w},${h}`, "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
  let ws, id = 0; const pending = new Map(); const logs = [];
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {}
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") logs.push("LOG-error: " + m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const api = {
    logs, send, ev,
    goto: (q) => send("Page.navigate", { url: BASE + q }),
    shot: async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(here, name + ".png"), Buffer.from(r.result.data, "base64")); },
    tap: async (x = Math.round(w / 2), y = Math.round(h / 3)) => { await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, pointerType: "mouse" }); await sleep(30); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); },
    waitFor: async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(expr)) return true; } catch (e) {} await sleep(100); } return false; },
    story: () => ev(`(()=>{const s=document.querySelector('.screen.story');if(!s)return null;const ws=[...s.querySelectorAll('.story-word')];const imgs=[...s.querySelectorAll('.story-pic')].map(i=>({src:(i.getAttribute('src')||'').split('/').pop(),op:+getComputedStyle(i).opacity}));const cur=imgs.sort((a,b)=>b.op-a.op)[0];return {shown:getComputedStyle(s).display!=='none',words:ws.length,on:ws.filter(x=>getComputedStyle(x).opacity>0.5).length,name:s.querySelector('.story-name').textContent,alias:s.querySelector('.story-alias').textContent,text:s.querySelector('.story-text').textContent,pic:cur&&cur.src,picOp:cur&&cur.op,buttons:s.querySelectorAll('button,.btn,[class*=skip i]').length,arrow:getComputedStyle(s.querySelector('.story-next')).visibility,errs:getComputedStyle(s.querySelector('.story-errors')).display}})()`),
    close: () => { try { ws.close(); } catch (e) {} chrome.kill(); },
  };
  try { await fn(api); } finally { api.close(); }
  return logs;
}

const done = (a, t) => a.waitFor(`(()=>{const x=document.querySelector('.story-text');return x&&x.textContent.includes(${JSON.stringify(t)})&&document.querySelectorAll('.story-word').length&&[...document.querySelectorAll('.story-word')].every(w=>getComputedStyle(w).opacity>0.9)&&getComputedStyle(document.querySelector('.story-next')).visibility==='visible'})()`, 30000);
const info = (a) => a.ev(`(()=>{const t=document.querySelector('.story-tag'),x=document.querySelector('.story-text');return {tag:getComputedStyle(t).display,name:document.querySelector('.story-name').textContent,fs:getComputedStyle(x).fontStyle}})()`);
for (const [w, h] of [[1280, 720], [915, 412]]) {
  await session(w, h, async (a) => {
    await a.goto("?story=zz-narrator");
    check(w + " narrator shown", await done(a, "dark clouds"));
    await sleep(1200);
    const n = await info(a); check(w + " narrator: no tag, italic", n.tag === "none" && n.fs === "italic", JSON.stringify(n));
    await a.shot("narrator-" + w);
    await a.tap();
    check(w + " normal shown", await done(a, "magic stars"));
    await sleep(300);
    const m = await info(a); check(w + " normal: tag, upright", m.tag !== "none" && m.name === "Mikha" && m.fs === "normal", JSON.stringify(m));
    await a.shot("normal-" + w);
  });
}

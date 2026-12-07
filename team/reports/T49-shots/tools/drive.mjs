// T49 perf driver: headless Chrome via CDP against the running dev server.
// node drive.mjs <gfx high|low> <label> [outDir] [extraQuery]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const gfx = process.argv[2] || "high";
const label = process.argv[3] || gfx;
const outDir = process.argv[4] || ".";
const extra = process.argv[5] || "";
const meters = Number(process.env.METERS || 600);
const shotsAt = (process.env.SHOTS || "0,120,350").split(",").map(Number);
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t49-chrome-" + port);
mkdirSync(outDir, { recursive: true });

const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch (e) { /* not up */ }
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

const instrument = readFileSync(new URL("./inst.js", import.meta.url), "utf8");

async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64"));
}
const statsText = () => ev(`[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent.replace(/\\n/g,'; ')).join('|')`);

try {
  await connect();
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  if (process.env.PHONE) {
    await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S916B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  }
  const url = `http://localhost:5180/?stage=forest&stats&gfx=${gfx}${extra}`;
  const t0 = Date.now();
  await send("Page.navigate", { url });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.rail())`)) break; } catch (e) { } }
  const loadMs = Date.now() - t0;
  const playFrame = await ev("window.__playFrame");
  await sleep(1500); // let the first frames settle
  const rail = await ev("window.skaGame.debug.rail()");
  let acc = 0, nextShot = 0, toggles = 0, steps = 0; const samples = [];
  for (let i = 0; i < rail.length - 1 && acc < meters; i++) {
    const a = rail[i], b = rail[i + 1];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let u = 0; u < len; u += 1.5) {
      const k = u / len;
      const d = acc + u;
      if (d > meters) break;
      await ev(`window.skaGame.debug.teleport(${a[0] + (b[0] - a[0]) * k}, ${a[1] + (b[1] - a[1]) * k + 0.6}, ${a[2] + (b[2] - a[2]) * k})`);
      await sleep(50);
      if (++steps % 25 === 0) { // shoot (bolts, sparkles) and jump now and then
        const code = steps % 50 === 0 ? "Space" : "KeyJ", key = code === "Space" ? " " : "j";
        await send("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: code === "Space" ? 32 : 74 });
        await sleep(120);
        await send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: code === "Space" ? 32 : 74 });
      }
      if (process.env.TOGGLE && toggles < 2 && d >= (toggles ? 400 : 200)) {
        toggles++;
        samples.push({ at: Math.round(d), toggled: await ev(`(()=>{const b=[...document.querySelectorAll('button,.btn,div')].find(e=>/^Graphics:/.test(e.textContent)&&!e.children.length); if(b) b.click(); return b ? b.textContent : null;})()`) });
      }
      if (nextShot < shotsAt.length && d >= shotsAt[nextShot]) {
        await sleep(1200);
        samples.push({ at: Math.round(d), stats: await statsText() });
        await shot(`${label}-${shotsAt[nextShot]}m`);
        nextShot++;
      }
    }
    acc += len;
  }
  if (process.env.TOGGLE) { // pause menu Graphics toggle twice, then walk a bit
    await ev(`(()=>{const b=[...document.querySelectorAll('button,.btn')].find(e=>/^Graphics/.test(e.textContent)); window.skaGame.__t=!!b; if(b){b.click();b.click();} return !!b;})()`);
  }
  await sleep(500);
  const all = await ev(`window.__links`);
  const gaps = await ev(`window.__gaps`);
  const after = all.filter((l) => l.frame > playFrame);
  const res = { label, gfx, loadMs, totalLinks: all.length, linksUpToFirstFrame: all.length - after.length, afterFirstFrame: after.length, after: after.map((l) => `f${l.frame}:${l.wait ?? l.ms}ms ${process.env.DEFS ? l.defs + ' @ ' + l.stack : ''}`), walked: Math.min(meters, Math.round(acc)), maxFrameGapMs: Math.round(Math.max(...gaps)), gapsOver100: gaps.filter((g) => g > 100).length, frames: gaps.length, samples, logs: logs.slice(0, 30) };
  console.log(JSON.stringify(res, null, 1));
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

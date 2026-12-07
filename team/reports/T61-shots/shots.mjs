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

const instrument = readFileSync(new URL("../T49-shots/tools/inst.js", import.meta.url), "utf8");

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
  const { assembleStage } = await import("../../../src/world/assemble.js");
  const { closestOnRail } = await import("../../../src/logic/rail.js");
  const st = assembleStage(JSON.parse(readFileSync(new URL("../../../public/stages/forest.json", import.meta.url), "utf8")));
  const RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]);
  const pick = st.enemies[Number(process.env.IDX || 8)];
  const t = closestOnRail(RAIL, { x: pick.x, y: pick.y || 0, z: pick.z }).t - Number(process.env.BACK || 6);
  let acc = 0, p = RAIL[0];
  for (let i = 0; i < RAIL.length - 1; i++) { const a = RAIL[i], b = RAIL[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (acc + L >= t) { const k = (t - acc) / L; p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; break; } acc += L; }
  await ev(`window.skaGame.debug.teleport(${p[0]}, ${p[1] + 0.6}, ${p[2]})`);
  await sleep(1500);
  await shot("a-before");
  const key = (type) => send("Input.dispatchKeyEvent", { type, code: "KeyJ", key: "j", windowsVirtualKeyCode: 74 });
  for (let s = 0; s < 4; s++) {
await ev(`window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyJ",key:"j"}))`);
    for (let f = 0; f < 6; f++) { await shot(`shot${s + 1}-f${f}`); }
    await ev(`window.dispatchEvent(new KeyboardEvent("keyup",{code:"KeyJ",key:"j"}))`);
    await sleep(300);
  }
  const acc2 = 0; const samples = [];
  await sleep(500);
  const all = await ev(`window.__links`);
  const gaps = await ev(`window.__gaps`);
  const after = all.filter((l) => l.frame > playFrame);
  const res = { label, gfx, loadMs, totalLinks: all.length, linksUpToFirstFrame: all.length - after.length, afterFirstFrame: after.length, after: after.map((l) => `f${l.frame}:${l.wait ?? l.ms}ms ${process.env.DEFS ? l.defs + ' @ ' + l.stack : ''}`), walked: 0, maxFrameGapMs: Math.round(Math.max(...gaps)), gapsOver100: gaps.filter((g) => g > 100).length, frames: gaps.length, samples, logs: logs.slice(0, 30) };
  console.log(JSON.stringify(res, null, 1));
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

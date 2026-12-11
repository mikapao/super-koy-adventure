// T123 viewer shots: ?model=mikoy sheets / single views (dev server on :5180).
// CHROME=... TMPDIR=/tmp/ska node team/reports/T123-shots/viewer.mjs "<file>:<query>" ...
//   e.g. "sheet-winter:outfit=winter&view=sheet" "pose-run-winter:outfit=winter&view=q45&pose=run"
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const OUT = "team/reports/T123-shots";
const jobs = process.argv.slice(2).map((a) => a.split(/:(.*)/s).slice(0, 2));
const port = 9400 + Math.floor(Math.random() * 400);
const W = Number(process.env.W || 1600), H = Number(process.env.H || 900);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t123v-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", `--window-size=${W},${H}`, "--no-first-run", "--mute-audio", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(m.params.exceptionDetails).slice(0, 400)); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error" && !/BJS|vite/.test(JSON.stringify(m.params.args))) console.log("ERR", m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); return r.result.result.value; };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  for (const [file, query] of jobs) {
    await send("Page.navigate", { url: `http://localhost:5180/?model=mikoy&${query}` });
    for (let i = 0; i < Number(process.env.WAIT || 150); i++) { await sleep(200); if (await ev("!!(window.skaMikoy && window.skaMikoy.ready)")) break; }
    await sleep(1500);
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${OUT}/${file}.png`, Buffer.from(r.result.data, "base64"));
    console.log(file, JSON.stringify(await ev("window.skaMikoy")));
  }
} finally { chrome.kill(); }

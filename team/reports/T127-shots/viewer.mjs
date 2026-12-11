// T127 viewer shots (copy of T124-shots/shoot.mjs): ?model=wolf&wolfpose=<state> single views (dev server on :5180), with the shader-link counter of T49.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T127-shots/shoot.mjs "<file>:<query>[:WxH]" ...
//   e.g. "sheet:view=sheet:1344x756" "scale-right:view=right" "bones-q45:view=q45&pose=test"
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = process.env.OUT || "team/reports/T127-shots";
const jobs = process.argv.slice(2).map((a) => a.split(":"));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t127v-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1600,900", "--no-first-run", "--mute-audio", "--no-sandbox", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(m.params.exceptionDetails).slice(0, 600)); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error" && !/BJS|vite/.test(JSON.stringify(m.params.args))) console.log("ERR", m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 600)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); return r.result.result.value; };
const instrument = readFileSync(new URL("../T49-shots/tools/inst.js", import.meta.url), "utf8");
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  for (const [file, query, size] of jobs) {
    const [W, H] = (size || "1600x900").split("x").map(Number);
    await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `http://localhost:5180/?model=wolf&${query}` });
    for (let i = 0; i < 300; i++) { await sleep(200); if (await ev("!!(window.skaWolf && window.skaWolf.ready)")) break; }
    await sleep(2500);
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${OUT}/${file}.png`, Buffer.from(r.result.data, "base64"));
    console.log(file, JSON.stringify(await ev("window.skaWolf")), "links now", await ev("(window.__links || []).length"));
  }
} finally { chrome.kill(); }

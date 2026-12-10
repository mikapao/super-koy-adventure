// T95: headless Chrome via CDP: open the NPC dev viewer for a list of (type, view, pose) and save PNGs; also reports shader links after the first frame.
// CHROME=... TMPDIR=/tmp/ska node shoot.mjs <outDir> <type|all> [pose idle|walk|nod] [views comma list]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
const typeArg = process.argv[3] || "elder_man";
const pose = process.argv[4] || "idle";
const VIEWS = (process.argv[5] || "front,back,left,right,iso1,iso2,top,bottom").split(",");
const TYPES = typeArg === "all" ? ["elder_man", "elder_woman", "adult_man", "adult_woman", "child"] : typeArg.split(",");
const W = 384, Hh = 512;
const port = 9300 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t95-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", `--window-size=${W},${Hh}`, "--no-first-run", "--mute-audio", "--no-sandbox", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const page = list.find((t) => t.type === "page"); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; } } catch (e) { /* not up */ }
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
const instrument = readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8");
const info = {};
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: Hh, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  for (const type of TYPES) for (const view of VIEWS) {
    const lineup = view === "lineup";
    if (lineup) await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 520, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `http://localhost:5180/?model=npc&type=${type}&view=${view}&pose=${pose}` });
    for (let i = 0; i < 300; i++) { await sleep(100); try { if (await ev("!!(window.skaNpc && window.skaNpc.ready)")) break; } catch (e) { } }
    await sleep(900);
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, `${lineup ? "lineup" : type + "-" + view}${pose === "idle" ? "" : "-" + pose}.png`), Buffer.from(r.result.data, "base64"));
    info[type] = await ev("JSON.stringify(window.skaNpc)");
    info[type + "_links"] = await ev("window.__links.length");
    if (lineup) await send("Emulation.setDeviceMetricsOverride", { width: W, height: Hh, deviceScaleFactor: 1, mobile: false });
  }
  console.log(JSON.stringify({ info, logs: logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 12) }, null, 1));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

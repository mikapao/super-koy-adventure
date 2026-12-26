// T158b: headless shots (copy of T158-shots/tools/shoot.mjs + EVAL) of the Magic Puppupping viewer (?model=puppupping) on the dev server (PORT, default 5181; never 5180 = the owner's phone).
// usage: node shoot.mjs <outDir> <query>[=name] ...   e.g. node shoot.mjs ../ "view=sheet=sheet" "view=front&mikoy=1=mikoy"
// env CHROME (the headless chrome), TMPDIR, W / H (viewport, default 1344 x 756), SCALE (device scale, default 1).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
const out = process.argv[2], jobs = process.argv.slice(3);
const PORT = process.env.PORT || 5181, W = +(process.env.W || 1344), H = +(process.env.H || 756), SCALE = +(process.env.SCALE || 1);
if (String(PORT) === "5180") throw new Error("port 5180 is the owner's phone");
mkdirSync(out, { recursive: true });
const port = 9500 + Math.floor(Math.random() * 300), profile = join(process.env.TMPDIR || "/tmp", "t158b-chrome-" + port);
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
  `--window-size=${W},${H}`, "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 60; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) { /* not up */ } await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 800)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.result?.value;
await send("Runtime.enable"); await send("Page.enable");
// the shader instrumentation (team/reports/T49-shots/tools/inst.js: window.__links = every program link): 0 compiles after the warm-up
await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
const results = {};
for (const job of jobs) {
  const [qs, name] = job.includes("=", job.lastIndexOf("&") + 1) && job.split("=").length > 2 ? [job.slice(0, job.lastIndexOf("=")), job.slice(job.lastIndexOf("=") + 1)] : [job, job.replace(/[&=]/g, "-")];
  logs.length = 0;
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/?model=puppupping&${qs}` });
  let ok = false;
  for (let i = 0; i < 400; i++) { await sleep(150); try { if (await ev("!!(window.skaPuppupping && window.skaPuppupping.ready)")) { ok = true; break; } } catch (e) { /* loading */ } }
  await sleep(900);
  if (process.env.ANIM) await ev(`(async () => { const r = window.skaPuppuppingDebug; if (!r) return; for (let i = 0; i < 40; i++) { for (const x of r.made) { x.setPivot("head_pivot", [0, 0, Math.sin(i * 0.4) * 0.25]); x.setPivot("arm_R_pivot", [0, 0, 0.6 + Math.sin(i * 0.3) * 0.6]); x.setPivot("bun_R_pivot", [Math.sin(i * 0.7) * 0.2, 0, 0]); } await new Promise((q) => setTimeout(q, 60)); } })()`); // pivots move for a while (bones only: no new shader)
  if (process.env.EVAL) { await ev(process.env.EVAL); await sleep(700); } // e.g. a close-up: move the camera / turn the stand (tools/closeup.js)
  const info = await ev("JSON.stringify({ ...(window.skaPuppupping || {}), linksNow: (window.__links || []).length })");
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(out, name + ".png"), Buffer.from(r.result.data, "base64"));
  results[name] = { ok, info: info ? JSON.parse(info) : null, logs: logs.slice() };
  console.log(`${name}: ${ok ? "ok" : "TIMEOUT"} ${logs.filter((l) => l.startsWith("EXC") || l.includes("rror")).join(" | ").slice(0, 600)}`);
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
chrome.kill("SIGKILL");
await sleep(600);
try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* busy */ }
process.exit(0);

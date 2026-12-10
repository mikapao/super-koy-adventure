// T85: headless Chrome via CDP: load ?stage=village&stats, count shader compiles after the first play frame, take shots from the plaza.
// CHROME=... TMPDIR=/tmp/ska node drive-village.mjs <outDir> [gfx high|low]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
const gfx = process.argv[3] || "high";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "map-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1400,1400", "--no-first-run", "--mute-audio", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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
const instrument = readFileSync("/home/paohaus/Projects/super-koy-adventure/team/reports/T49-shots/tools/inst.js", "utf8");
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=village&stats&gfx=${gfx}` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.rail())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  await ev(`window.skaGame.debug.teleport(0, 0.6, -40)`);
  await sleep(1500);
  await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.fogMode = 0;
    const cam = sc.activeCamera;
    sc.onBeforeRenderObservable.add(() => { cam.mode = 1; const H = 52; const a = sc.getEngine().getAspectRatio(cam);
      cam.orthoTop = H; cam.orthoBottom = -H; cam.orthoLeft = -H * a; cam.orthoRight = H * a;
      cam.position.set(0, 120, -7); cam.rotation.set(Math.PI / 2, 0, 0); cam.maxZ = 400; cam.minZ = 1; });
    return true; })()`);
  await sleep(2500);
  await shot("village-top");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera;
    sc.onBeforeRenderObservable.clear(); sc.onBeforeRenderObservable.add(() => { cam.mode = 1; const H = 50; const a = sc.getEngine().getAspectRatio(cam);
      cam.orthoTop = H; cam.orthoBottom = -H; cam.orthoLeft = -H * a; cam.orthoRight = H * a;
      cam.position.set(0, 90, -75); cam.setTarget(new cam.position.constructor(0, 0, -5)); cam.maxZ = 400; cam.minZ = 1; });
    return true; })()`);
  await sleep(2500);
  await shot("village-tilted");
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 12)));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

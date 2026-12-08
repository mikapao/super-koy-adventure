// T73: renders the bear's frozen poses (dev viewer ?model=bear&bearpose=<pose>&view=<view>) with headless Chrome over
// CDP. Writes <pose>-<view>.png (bear crop) for guard / windup / launch / sit x front / right / q45, plus poses.png
// (all of them in one sheet: one row per pose).
// Needs the dev server: npm run dev -- --port 5180 --strictPort
//   CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska node team/reports/T73-shots/render.mjs <outDir>
// env POSES=guard,sit and VIEWS=front,q45 limit the set.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const outDir = resolve(process.argv[2] || ".");
const base = process.env.BASE || "http://localhost:5180";
const POSES = (process.env.POSES || "guard,windup,launch,sit").split(",");
const VIEWS = (process.env.VIEWS || "front,right,q45").split(",");
const W = 1280, H = 1120; // viewer with a pose: orthographic, 5.6 m tall, camera at y = 2.0 m -> 200 px/m
const PXM = H / 5.6, BEAR_X = W / 2 + 0.78 * PXM, FEET_Y = H / 2 + 2.0 * PXM;
const CW = 3.6, TOP = 4.7, BOT = 0.25; // crop: metres wide, above and below the feet line
const port = 9800 + Math.floor(Math.random() * 300);
const profile = join(process.env.TMPDIR || "/tmp", "t73-chrome-" + port);
mkdirSync(outDir, { recursive: true });

const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", `--window-size=${W},${H}`, "--no-first-run", "--mute-audio", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch (e) { /* not up yet */ }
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

try {
  await connect();
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const shots = {};
  for (const pose of POSES) for (const view of VIEWS) {
    await send("Page.navigate", { url: `${base}/?model=bear&view=${view}&bearpose=${pose}` });
    let ok = false;
    for (let i = 0; i < 200; i++) { await sleep(150); try { if (await ev("!!(window.skaBear && window.skaBear.ready)")) { ok = true; break; } } catch (e) { /* loading */ } }
    if (!ok) throw new Error("viewer not ready for " + pose + " " + view + " " + logs.join(" | "));
    await sleep(1200);
    shots[pose + "-" + view] = (await send("Page.captureScreenshot", { format: "png" })).result.data;
  }
  const out = await ev(`(async () => {
    const shots = ${JSON.stringify(shots)}, poses = ${JSON.stringify(POSES)}, views = ${JSON.stringify(VIEWS)};
    const PXM = ${PXM}, BX = ${BEAR_X}, FY = ${FEET_Y}, CW = ${CW}, TOP = ${TOP}, BOT = ${BOT};
    const sw = CW * PXM, sh = (TOP + BOT) * PXM, sx = BX - sw / 2, sy = FY - TOP * PXM;
    const cv = document.createElement("canvas"); cv.width = sw * views.length; cv.height = sh * poses.length;
    const g = cv.getContext("2d"); g.fillStyle = "#ececea"; g.fillRect(0, 0, cv.width, cv.height);
    const crops = {};
    for (let r = 0; r < poses.length; r++) for (let c = 0; c < views.length; c++) {
      const k = poses[r] + "-" + views[c];
      const img = new Image(); img.src = "data:image/png;base64," + shots[k]; await img.decode();
      g.drawImage(img, sx, sy, sw, sh, c * sw, r * sh, sw, sh);
      g.fillStyle = "#333"; g.font = "20px sans-serif"; g.fillText(k, c * sw + 10, r * sh + 26);
      const one = document.createElement("canvas"); one.width = sw; one.height = sh;
      one.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      crops[k] = one.toDataURL("image/png").split(",")[1];
    }
    return { sheet: cv.toDataURL("image/png").split(",")[1], crops };
  })()`);
  writeFileSync(join(outDir, "poses.png"), Buffer.from(out.sheet, "base64"));
  for (const [k, d] of Object.entries(out.crops)) writeFileSync(join(outDir, k + ".png"), Buffer.from(d, "base64"));
  console.log(`wrote poses.png + ${Object.keys(out.crops).length} crops to ${outDir}`);
  if (logs.length) console.log(logs.slice(0, 10).join("\n"));
} finally {
  try { ws && ws.close(); } catch (e) { /* ignore */ }
  chrome.kill();
}

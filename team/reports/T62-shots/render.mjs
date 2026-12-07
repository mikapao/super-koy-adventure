// T62: renders the 8 views of the boss bear (dev viewer ?model=bear) with headless Chrome over CDP, then a 4x2 contact
// sheet in the layout of team/art/boss-bear-sheet.jpg. Needs the dev server: npm run dev -- --port 5180 --strictPort
//   node team/reports/T62-shots/render.mjs <outDir>      e.g. team/reports/T62-shots/pass1
// Writes front.png back.png right.png left.png q45.png q315.png top.png bottom.png and sheet.png.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const outDir = resolve(process.argv[2] || ".");
const base = process.env.BASE || "http://localhost:5180";
const W = 640, H = 560;
const ROW1 = ["front", "back", "right", "left"], ROW2 = ["q45", "q315", "top", "bottom"];
const port = 9800 + Math.floor(Math.random() * 300);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t62-chrome-" + port);
mkdirSync(outDir, { recursive: true });

const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", `--window-size=${W},${H}`, "--no-first-run", "--mute-audio", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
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
  for (const view of [...ROW1, ...ROW2]) {
    await send("Page.navigate", { url: `${base}/?model=bear&view=${view}&pass=${process.env.PASS || 5}` });
    let ok = false;
    for (let i = 0; i < 200; i++) { await sleep(150); try { if (await ev("!!(window.skaBear && window.skaBear.ready)")) { ok = true; break; } } catch (e) { /* loading */ } }
    if (!ok) throw new Error("viewer not ready for " + view + " " + logs.join(" | "));
    await sleep(1500);
    const r = await send("Page.captureScreenshot", { format: "png" });
    shots[view] = r.result.data;
    writeFileSync(join(outDir, view + ".png"), Buffer.from(r.result.data, "base64"));
  }
  const sheet = await ev(`(async () => {
    const shots = ${JSON.stringify(shots)}, rows = ${JSON.stringify([ROW1, ROW2])}, W = ${W}, H = ${H};
    const cv = document.createElement("canvas"); cv.width = W * 4; cv.height = H * 2;
    const g = cv.getContext("2d"); g.fillStyle = "#dbdbdb"; g.fillRect(0, 0, cv.width, cv.height);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const img = new Image(); img.src = "data:image/png;base64," + shots[rows[r][c]];
      await img.decode(); g.drawImage(img, c * W, r * H, W, H);
    }
    return cv.toDataURL("image/png").split(",")[1];
  })()`);
  writeFileSync(join(outDir, "sheet.png"), Buffer.from(sheet, "base64"));
  console.log("wrote 8 views + sheet.png to " + outDir);
  if (logs.length) console.log(logs.slice(0, 10).join("\n"));
} finally {
  try { ws && ws.close(); } catch (e) { /* ignore */ }
  chrome.kill();
}

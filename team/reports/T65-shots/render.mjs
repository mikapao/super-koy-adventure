// T65: renders the 8 views of the boss bear (dev viewer ?model=bear) with headless Chrome over CDP and writes
// compare.png: the reference sheet (team/art/boss-bear-sheet.jpg) on top and the 8 renders below it in the same 4x2
// layout, at the same scale (3.4 m = 293 px, as in the reference) and framing (feet at the same height), bear only.
// The viewer also shows Mikoy for scale; she stands well to the side, so each view is cropped to the bear.
// Needs the dev server: npm run dev -- --port 5180 --strictPort
//   node team/reports/T65-shots/render.mjs <outDir>      e.g. team/reports/T65-shots/pass1
// Writes <view>.png (bear crop, 2x) for the 8 views and compare.png, plus closeup.png (the head) and hips.png (the leaf skirt
// from the front, back, profile and below) at 3x device pixels.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const outDir = resolve(process.argv[2] || ".");
const base = process.env.BASE || "http://localhost:5180";
const W = 1280, H = 1120; // viewer: orthographic, 5.1 m tall -> 219.6 px/m; bear spot at x = -0.78 m (screen right of centre)
const PXM = H / 5.1, BEAR_X = W / 2 + 0.78 * PXM, FEET_Y = H / 2 + 1.75 * PXM;
const REF_PXM = 86.2, PW = 336, PH = 378, REF_FEET = [350, 342]; // reference: px per metre, panel size, feet y per row
const ROW1 = ["front", "back", "right", "left"], ROW2 = ["q45", "q315", "top", "bottom"];
const port = 9800 + Math.floor(Math.random() * 300);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t65-chrome-" + port);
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
  let tris = 0;
  for (const view of [...ROW1, ...ROW2]) {
    await send("Page.navigate", { url: `${base}/?model=bear&view=${view}` });
    let ok = false;
    for (let i = 0; i < 200; i++) { await sleep(150); try { if (await ev("!!(window.skaBear && window.skaBear.ready)")) { ok = true; break; } } catch (e) { /* loading */ } }
    if (!ok) throw new Error("viewer not ready for " + view + " " + logs.join(" | "));
    tris = await ev("window.skaBear.tris");
    await sleep(1500);
    const r = await send("Page.captureScreenshot", { format: "png" });
    shots[view] = r.result.data;
  }
  const out = await ev(`(async () => {
    const shots = ${JSON.stringify(shots)}, rows = ${JSON.stringify([ROW1, ROW2])};
    const PXM = ${PXM}, BX = ${BEAR_X}, FY = ${FEET_Y}, RP = ${REF_PXM}, PW = ${PW}, PH = ${PH}, RF = ${JSON.stringify(REF_FEET)};
    const k = PXM / RP; // screenshot px per reference px
    const ref = new Image(); ref.src = "${base}/team/art/boss-bear-sheet.jpg"; await ref.decode();
    const cv = document.createElement("canvas"); cv.width = PW * 4; cv.height = PH * 4;
    const g = cv.getContext("2d"); g.fillStyle = "#ececea"; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(ref, 0, 0, PW * 4, PH * 2);
    const crops = {};
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const img = new Image(); img.src = "data:image/png;base64," + shots[rows[r][c]]; await img.decode();
      const sw = PW * k, sh = PH * k, sx = BX - sw / 2, sy = FY - RF[r] * k;
      g.drawImage(img, sx, sy, sw, sh, c * PW, PH * 2 + r * PH, PW, PH);
      const one = document.createElement("canvas"); one.width = PW * 2; one.height = PH * 2;
      one.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, PW * 2, PH * 2);
      crops[rows[r][c]] = one.toDataURL("image/png").split(",")[1];
    }
    g.strokeStyle = "#999"; g.beginPath(); g.moveTo(0, PH * 2 + 0.5); g.lineTo(PW * 4, PH * 2 + 0.5); g.stroke();
    return { sheet: cv.toDataURL("image/png").split(",")[1], crops };
  })()`);
  // close-ups at 3x device pixels: closeup.png (the head: front, profile, 3/4) and hips.png (the leaf skirt: front, back,
  // profile and the low view from below, between the legs). Crop: cx = metres right of the bear's axis, top = metres
  // above the feet line, w x h metres.
  const STRIPS = {
    closeup: { w: 2.0, h: 1.6, panels: [["front", 0, 3.7], ["right", 0.3, 3.7], ["q45", -0.2, 3.7]] },
    hips: { w: 1.6, h: 1.5, panels: [["front", 0, 1.65], ["back", 0, 1.65], ["right", 0, 1.65], ["bottom", 0, 2.5]] },
  };
  const DPR = 3;
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  const cshots = {};
  for (const view of new Set(Object.values(STRIPS).flatMap((s) => s.panels.map((p) => p[0])))) {
    await send("Page.navigate", { url: `${base}/?model=bear&view=${view}` });
    for (let i = 0; i < 200; i++) { await sleep(150); try { if (await ev("!!(window.skaBear && window.skaBear.ready)")) break; } catch (e) { /* loading */ } }
    await sleep(2000);
    cshots[view] = (await send("Page.captureScreenshot", { format: "png" })).result.data;
  }
  for (const [name, S] of Object.entries(STRIPS)) {
    const strip = await ev(`(async () => {
      const shots = ${JSON.stringify(cshots)}, S = ${JSON.stringify(S)};
      const PXM = ${PXM} * ${DPR}, BX = ${BEAR_X} * ${DPR}, FY = ${FEET_Y} * ${DPR}, OUT = 600, OH = Math.round(OUT * S.h / S.w);
      const cv = document.createElement("canvas"); cv.width = OUT * S.panels.length; cv.height = OH;
      const g = cv.getContext("2d"); g.fillStyle = "#ececea"; g.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < S.panels.length; i++) {
        const [view, cx, top] = S.panels[i];
        const img = new Image(); img.src = "data:image/png;base64," + shots[view]; await img.decode();
        g.drawImage(img, BX + (cx - S.w / 2) * PXM, FY - top * PXM, S.w * PXM, S.h * PXM, i * OUT, 0, OUT, OH);
      }
      return cv.toDataURL("image/png").split(",")[1];
    })()`);
    writeFileSync(join(outDir, name + ".png"), Buffer.from(strip, "base64"));
  }
  writeFileSync(join(outDir, "compare.png"), Buffer.from(out.sheet, "base64"));
  for (const [v, d] of Object.entries(out.crops)) writeFileSync(join(outDir, v + ".png"), Buffer.from(d, "base64"));
  console.log(`wrote compare.png + 8 views to ${outDir} (bear ${tris} tris)`);
  if (logs.length) console.log(logs.slice(0, 10).join("\n"));
} finally {
  try { ws && ws.close(); } catch (e) { /* ignore */ }
  chrome.kill();
}

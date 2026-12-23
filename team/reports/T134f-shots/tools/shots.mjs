// T134f: the wafer portal platform + the grey stone gate with pink icing (headless Chrome, 844 x 390 @2x).
//   01 the owner's view (the game camera behind Mikoy on the pad, looking through the arch at the bridge)
//   02 the reference view (behind Mikoy, just behind the arch, looking over the bridge to the hub)
//   03 from the bridge crest looking back at the portal;  03b from the courtyard end of the bridge
//   04 the icing on the arch stones (front), 04b (back, the bridge side);  05 a pillar collar;  06 the wafer pad top + sides; 07 the pad side + bridge join
// Shader links after the stage is ready are counted with the T49 instrumentation (inst.js): must be 0.
// node shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server, default 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134f-chrome-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=844,390", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: "ignore" });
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
const out = [];
const log = (s) => { out.push(s); console.log(s); };
let fails = 0;
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
async function shot(name, wait = 1200) { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;
const hideHud = `(() => { for (const el of document.querySelectorAll("body > div")) if (!el.querySelector("canvas")) el.style.visibility = "hidden"; return true; })()`;

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2, mobile: false });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  await waitFor(`(() => { try { return ${D}.state() === "playing" && !${D}.dessert().busy; } catch (e) { return false; } })()`, "hub", 120);
  await sleep(2500);
  await ev(hideHud);
  const base = await ev("window.__links.length");
  log(`ready: Mikoy ${JSON.stringify(await ev(`${D}.pos()`))}, camera ${JSON.stringify(await ev(`${D}.camera()`))}`);
  await shot("01-owner-view", 500);
  await ev(`${D}.camYaw(-32)`); // the owner's screenshot: the hub camera turned (the hub on the right)
  await shot("01b-owner-view-turned", 2500);
  await ev(`${D}.camYaw(0)`); await sleep(1500);
  // 02: Mikoy in the opening (left of centre, like the reference), the camera just behind the arch at her shoulder
  // 02: Mikoy on the pad just south of the arch, left of centre (like the reference), the camera behind her at shoulder height
  await ev(`${D}.teleport(-0.8, 0, -56.4)`); await sleep(300); await ev(`${D}.facePoint(-0.6, -30)`);
  await ev(camHook(0.45, 1.7, -62.6, 0, 4.3, -44));
  await shot("02-reference-view");
  // 02b: Mikoy in the opening, the camera just behind the arch
  await ev(`${D}.teleport(-0.9, 0, -53.4)`); await sleep(300); await ev(`${D}.facePoint(-0.4, -30)`);
  await ev(camHook(0.9, 2.6, -59.5, 0, 3.0, -38));
  await shot("02b-reference-view-in-arch");
  await ev(`${D}.teleport(0, 0, -51.6)`); await sleep(300); await ev(`${D}.facePoint(0, -40)`);
  await ev(camHook(0.8, 5.4, -41.5, 0, 2.4, -54.4));
  await shot("03-from-bridge");
  await ev(camHook(-1.0, 5.2, -36.5, 0, 2.2, -54.4));
  await shot("03b-from-bridge-end");
  await ev(camHook(1.3, 4.9, -58.6, 0.2, 5.9, -55));
  await shot("04-icing-front");
  await ev(camHook(-1.4, 4.9, -50.4, -0.2, 5.9, -54));
  await shot("04b-icing-back");
  await ev(camHook(-1.2, 3.1, -57.2, -3.0, 3.25, -54.6));
  await shot("05-collar");
  await ev(camHook(4.8, 1.9, -60.6, 1.2, -0.5, -55));
  await shot("06-pad");
  await ev(camHook(7.5, -0.6, -47.5, 0.5, -0.7, -51.5));
  await shot("07-pad-side-join");
  await ev(camFree);
  const links = (await ev("window.__links.length")) - base;
  check(links === 0, `0 shader links after the stage was ready (${links})`);
  const errs = logs.filter((l) => /^EXC|^error/.test(l));
  check(errs.length === 0, `no console errors (${errs.length}) ${errs.slice(0, 3).join(" | ")}`);
} catch (e) { log("ERROR " + e.message); fails++; }
writeFileSync(join(outDir, "shots-log.txt"), out.join("\n") + "\n");
chrome.kill();
process.exit(fails ? 1 : 0);

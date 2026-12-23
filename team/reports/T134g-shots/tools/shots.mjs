// T134g: the rocky river banks and the courtyard's rock side walls (headless Chrome, 844 x 390 @2x). Copy of T134f-shots/tools/shots.mjs.
//   01 the owner's view (Mikoy on the bridge, the camera above and behind: both banks and the courtyard side), 01b the game camera there
//   02 the key-art view (behind Mikoy just south of the stone arch, looking over the bridge to the hub)
//   03 a close-up of the north bank west of the bridge with its waterline rocks;  03b the south bank east of the bridge
//   04 the courtyard side wall from the plain;  05 the far banks (rock -> sugar sand blend);  06 the portal-side landing / pad sides
// Shader links after the stage is ready are counted with the T49 instrumentation (inst.js): must be 0.
// node shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server, default 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134g-chrome-" + port);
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
  const lookExpr = `(() => { const sc = ${D}.scene(); return { meshes: sc.meshes.filter((m) => m.name.startsWith("dessert") && m.isEnabled()).map((m) => m.name + ":" + m.getTotalIndices() / 3), materials: sc.materials.filter((m) => m.name.startsWith("matDessert")).map((m) => m.name) }; })()`;
  log("look: " + JSON.stringify(await ev(lookExpr)));
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const want = (n) => !only || only.test(n);
  // 01: Mikoy on the bridge's north half, the camera high behind her (south-west), like the owner's marked screenshot
  if (want("01")) {
    await ev(`${D}.teleport(0, 3.6, -41)`); await sleep(400); await ev(`${D}.facePoint(0, -20)`);
    await ev(camHook(2.2, 8.6, -51.5, -2.6, -0.6, -35.5));
    await shot("01-owner-view");
    await ev(camHook(-3.2, 9.5, -47.5, 3.0, -0.5, -33.5));
    await shot("01b-owner-view-turned-right");
    await ev(camFree);
    await shot("01c-owner-view-game-camera", 2500);
    await ev(`${D}.camYaw(0)`); await sleep(800);
  }
  if (want("02")) {
    await ev(`${D}.teleport(-0.8, 0, -56.4)`); await sleep(300); await ev(`${D}.facePoint(-0.6, -30)`);
    await ev(camHook(0.45, 1.7, -62.6, 0, 4.3, -44));
    await shot("02-key-art-view");
    await ev(camHook(4.5, 2.2, -61, -1, 0.5, -36));
    await shot("02b-key-art-view-banks");
  }
  if (want("03")) {
    await ev(`${D}.teleport(0, 0, -56.4)`); await sleep(300);
    await ev(camHook(-4.5, 1.2, -42.5, -14, -1.6, -35.5));
    await shot("03-bank-close-up-north-west");
    await ev(camHook(5, 1.0, -38.5, 15, -1.8, -44.5));
    await shot("03b-bank-close-up-south-east");
  }
  if (want("04")) {
    await ev(camHook(-15, -0.8, -40, -9, -0.8, -27));
    await shot("04-courtyard-side-wall");
  }
  if (want("05")) {
    await ev(camHook(-30, 6, -55, -55, -2, -40));
    await shot("05-far-banks-west");
    await ev(camHook(30, 6, -52, 55, -2, -45));
    await shot("05b-far-banks-east");
  }
  if (want("06")) {
    await ev(camHook(7.5, -0.6, -47.5, 0.5, -0.7, -51.5));
    await shot("06-pad-side-landing");
  }
  await ev(camFree);
  const links = (await ev("window.__links.length")) - base;
  check(links === 0, `0 shader links after the stage was ready (${links})`);
  const errs = logs.filter((l) => /^EXC|^error/.test(l));
  check(errs.length === 0, `no console errors (${errs.length}) ${errs.slice(0, 3).join(" | ")}`);
} catch (e) { log("ERROR " + e.message); fails++; }
writeFileSync(join(outDir, "shots-log.txt"), out.join("\n") + "\n");
chrome.kill();
process.exit(fails ? 1 : 0);

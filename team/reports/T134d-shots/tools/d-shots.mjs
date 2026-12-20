// T134d: the owner phone bugs (bridge end, fountain scoop, slide). Infrastructure copied from ../T134-shots/tools/hub-shots.mjs.
// node d-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134d-chrome-" + port);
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
async function shot(name) { await sleep(400); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const pos = () => ev(`${D}.pos()`);
const hub = () => ev(`${D}.hub()`);
const out = [];
const log = (s) => { out.push(s); console.log(s); };
async function key(code, ms = 120) {
  const k = code.replace("Key", "").toLowerCase();
  await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
}
// The stick bot: walks through world waypoints [[x, z], ...] (stick = world direction turned into the camera frame).
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = w[0][0] - p.x, dz = w[0][1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (w[0][2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d; dz /= d; return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx }; }); })()`;
async function walkTo(wps, label, maxS = 40) {
  await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: reached ${JSON.stringify(await pos())}`); return true; } }
  log(`${label}: NOT reached, at ${JSON.stringify(await pos())}, left ${JSON.stringify(await ev("window.__wp"))}`);
  return false;
}
async function waitFor(expr, label, maxS = 20) { for (let i = 0; i < maxS * 20; i++) { if (await ev(expr)) return true; await sleep(50); } log(`${label}: timed out`); return false; }

const polar = (r, b) => [+(r * Math.cos(b * Math.PI / 180)).toFixed(3), +(r * Math.sin(b * Math.PI / 180)).toFixed(3)];
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.hub())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  await ev(BOT);
  const freeCam = (px, py, pz, tx, ty, tz) => ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
    if (window.__fc) sc.onBeforeRenderObservable.remove(window.__fc);
    window.__fc = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); cam.maxZ = 600; }); return true; })()`);
  const freeOff = () => ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__fc); window.__fc = null; return true; })()`);

  // 1. the bridge end at phone size, where the owner stood (walk on from the bridge)
  await ev(`${D}.teleport(1.2, 0.6, -33)`); await sleep(600);
  await walkTo([[1.2, -29.0]], "bridge end -> courtyard");
  await ev(`${D}.teleport(1.6, 0.6, -30.1)`); await ev(`${D}.camYaw(-35)`); await sleep(1500);
  log(`on the join at ${JSON.stringify(await pos())}`);
  await shot("d01-bridge-end-phone");
  await freeCam(5.5, 1.6, -27.5, 0.5, 0, -30.2); await sleep(1000); await shot("d01b-bridge-end-low-side");
  await freeCam(-4.5, 2.4, -34.0, 0.5, 0, -30.2); await sleep(1000); await shot("d01c-bridge-end-from-bridge");
  await freeCam(-2.2, 1.6, -49.0, 0, 0, -50.6); await sleep(1000); await shot("d01d-portal-pad-end");
  await freeOff();

  // 2. the fountain close, from the side (it stands at bearing 38, r 25.8)
  const F = polar(25.8, 38);
  await freeCam(F[0] - 5.2, 2.6, F[1] - 1.0, F[0], 2.7, F[1]); await sleep(1000); await shot("d02-fountain-side");
  await freeCam(F[0] - 3.2, 3.6, F[1] + 3.0, F[0], 2.6, F[1]); await sleep(1000); await shot("d02b-fountain-close-above");
  await freeCam(F[0] + 3.5, 0.9, F[1] - 3.4, F[0], 3.0, F[1]); await sleep(1000); await shot("d02c-fountain-low");
  await freeOff();

  // 3. the bot tries to walk UP the slide from the run-out (before / after positions in the log)
  const S = await ev(`${D}.hub().slide`);
  const start = polar(20.8, 90);
  await ev(`${D}.teleport(${start[0]}, 0.5, ${start[1]})`); await sleep(1500);
  const before = await pos(); log(`slide climb: BEFORE ${JSON.stringify(before)} (run-out end is bearing 95)`);
  const wps = []; for (let b = 86; b >= 10; b -= 4) wps.push([...polar(20.8, b), 0.4]);
  await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false;`);
  let maxB = -999, minY = 99;
  for (let i = 0; i < 150; i++) { await sleep(100); const p = await pos(); const r = Math.hypot(p.x, p.z), b = Math.atan2(p.z, p.x) * 180 / Math.PI; if (r > 19.5 && r < 22.2) maxB = Math.max(maxB, 0); minY = Math.min(minY, p.y); if (i % 30 === 0) log(`  t=${(i / 10).toFixed(0)}s pos ${JSON.stringify(p)} bearing ${b.toFixed(1)}`); }
  await ev(`window.__wp = []`); await sleep(1200);
  const after = await pos(); log(`slide climb: AFTER ${JSON.stringify(after)} bearing ${(Math.atan2(after.z, after.x) * 180 / Math.PI).toFixed(1)}; lowest y ${minY.toFixed(2)}`);
  await ev(`${D}.camYaw(-90)`); await shot("d03-slide-after-climb");
  // from the side: she stands next to the chute at 3 m high and hops on (teleport onto the chute: 14 m up)
  const mid = polar(20.8, 30);
  await ev(`${D}.teleport(${mid[0]}, ${12 - (12 - 0.3) * (30 + 60) / 145 + 0.5}, ${mid[1]})`);
  const t0 = await pos(); await sleep(600); const t1 = await pos(); await sleep(2500); const t2 = await pos();
  log(`dropped onto the chute (bearing 30): ${JSON.stringify(t0)} -> ${JSON.stringify(t1)} -> after 2.5 s ${JSON.stringify(t2)} (bearing ${(Math.atan2(t2.z, t2.x) * 180 / Math.PI).toFixed(1)})`);
  await shot("d03b-slipping-down-chute");
  await sleep(14000); log(`after 14 s more: ${JSON.stringify(await pos())}`);

  // 4. the ride from the top: the button shows on the rim in front of the canopy; E starts it
  const rim = polar(19.0, -60);
  await ev(`${D}.teleport(${rim[0]}, 12.6, ${rim[1]})`); await ev(`${D}.camYaw(120)`); await sleep(1500);
  log(`at the canopy rim ${JSON.stringify(await pos())}; interact shown: ${await ev(`${D}.interactShown()`)}`);
  await shot("d04-canopy-interact-button");
  await key("KeyE");
  if (await waitFor(`(${D}.hub().ride || {}).kind === "slide"`, "slide start")) {
    await sleep(2000); await ev(`${D}.hubHold(true)`); log(`mid-slide ${JSON.stringify(await pos())}`);
    await ev(`${D}.camYaw(-200)`); await sleep(600);
    await shot("d04b-slide-ride-mid");
    await ev(`${D}.hubHold(false)`);
    await waitFor(`!${D}.hub().ride`, "slide end");
    log(`slide end ${JSON.stringify(await pos())}`);
  }
  await sleep(800);
  const all = await ev("window.__links");
  const after2 = all.filter((l) => l.frame > playFrame);
  log(`shader links: ${all.length} total, ${after2.length} after the first play frame ${JSON.stringify(after2.map((l) => l.defs.slice(0, 120)))}`);
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed/.test(l)).slice(0, 20))}`);
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

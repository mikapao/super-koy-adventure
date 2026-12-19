// T134 (copy of the T133b script + the T134 shots: courtyard with the fountain and lollipops, floor bits, Tier 3 lamps, the loops check,
// the phone-size overview). Headless Chrome via CDP against a running dev server (PORT, default 5180).
// It plays the hub with a stick bot through the real game (window.skaGame.debug.setBotInput, ?stats): portal -> bridge -> courtyard ->
// drum (bounce) -> drawbridge -> Tier 2 -> lift up -> Tier 3 -> lift down -> slide canopy (E) -> slide -> Tier 1, then visits the 5 gates.
// Shader links after the first play frame are counted with the T49 instrumentation (inst.js).
// node hub-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134-chrome-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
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

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.hub())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  log(`playing at frame ${playFrame}; hub ${JSON.stringify(await hub())}`);
  await sleep(1500);
  log(`stats: ${await ev(`[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent.replace(/\\n/g,'; ')).join('|')`)}`);
  await shot("01-overview-from-portal");
  // T134: the loops run (glaze u offset, lollipop spin, the lift rail turns with the cogs)
  const loopState = `(() => { const sc = window.skaGame.debug.scene(); const gm = sc.getMaterialByName("matDessertGlaze"); const l0 = sc.getMeshByName("dessert-lollipop-0"); const h = sc.getMeshByName("dessert-lift-rail");
    return { u: +gm.diffuseTexture.uOffset.toFixed(4), spin: +l0.rotation.z.toFixed(4), rail: +h.rotation.y.toFixed(4), meshes: sc.meshes.filter((m) => m.name.startsWith("dessert")).length }; })()`;
  const ls0 = await ev(loopState); await sleep(1000); const ls1 = await ev(loopState);
  log(`loops: ${JSON.stringify(ls0)} -> ${JSON.stringify(ls1)}`);
  await ev(BOT);
  // portal -> bridge crest -> courtyard (T133b: the hub is 2x wider; every waypoint is the T133 one recomputed)
  await walkTo([[0, -40.3]], "bridge crest"); log(`crest y ${(await pos()).y.toFixed(2)}`);
  await walkTo([[0, -31], [0, -25], [-6.35, -22.28]], "courtyard");
  await ev(`${D}.camYaw(0)`); await sleep(500);
  await shot("02b-courtyard-by-the-drum");
  // the drum: walk on (macaron step); the bounce starts by itself
  await ev(`window.__wp = [[-10.2, -22.28]]; window.__wpDone = false;`);
  if (await waitFor(`(${D}.hub().ride || {}).kind === "bounce"`, "bounce start", 40)) {
    log(`bounce started at ${JSON.stringify(await pos())}`);
    await ev(`window.__wp = []`);
    await sleep(350); await ev(`${D}.hubHold(true)`); log(`mid-bounce ${JSON.stringify(await pos())}`);
    await shot("03-drum-mid-bounce");
    await ev(`${D}.hubHold(false)`);
    await waitFor(`!${D}.hub().ride`, "bounce end");
    log(`landed ${JSON.stringify(await pos())}`);
  }
  // up the drawbridge, onto Tier 2
  await ev(`${D}.camYaw(30)`);
  await walkTo([[-9.85, -19.68, 0.2]], "mid deck");
  await shot("04-drawbridge");
  await walkTo([[-8.07, -16.6], [-6.0, -14.5]], "tier 2"); log(`tier 2 y ${(await pos()).y.toFixed(2)}`);
  await ev(`${D}.camYaw(60)`); await sleep(500);
  await shot("05-tier2-terrace");
  // Tier 2 round the column, past the pedestal, into the lift cup (open to the south); the lift starts after 0.6 s
  const P = (r, b) => [+(r * Math.cos(b * Math.PI / 180)).toFixed(3), +(r * Math.sin(b * Math.PI / 180)).toFixed(3)];
  await ev(`${D}.camYaw(90)`);
  await walkTo([P(14.5, -100), P(14.5, -85), P(14, -70), P(13.7, -50), [13.7, -7.2], [13.72, -4.38, 0.15]], "lift cup");
  await ev(`${D}.camYaw(20)`);
  if (await waitFor(`${D}.hub().lift.phase === "moving"`, "lift start")) {
    await sleep(1800); await ev(`${D}.hubHold(true)`); log(`lift ${JSON.stringify((await hub()).lift)} at ${JSON.stringify(await pos())}`);
    await shot("06-lift-rising");
    await ev(`${D}.hubHold(false)`);
    await waitFor(`${D}.hub().lift.phase === "top"`, "lift top");
    log(`top: ${JSON.stringify(await pos())}`);
  }
  await walkTo([[11.4, -4.38], [9, -4.0], [5, -3]], "tier 3"); log(`tier 3 y ${(await pos()).y.toFixed(2)}`);
  await ev(`${D}.camYaw(0)`);
  await sleep(800);
  await shot("07-tier3-north-S5");
  await ev(`${D}.camYaw(200)`); await sleep(900);
  await shot("07b-tier3-looking-south");
  // back down by the lift, to the slide canopy, E, the slide
  await walkTo([[9, -4.0], [11.4, -4.38], [13.72, -4.38, 0.15]], "lift cup (top)");
  await waitFor(`${D}.hub().lift.phase === "moving"`, "lift down start");
  await waitFor(`${D}.hub().lift.phase === "bottom"`, "lift bottom");
  log(`bottom: ${JSON.stringify(await pos())}`);
  await walkTo([[13.7, -7.2], [9.5, -9.5], [7.5, -13.5], [8.8, -15.3, 0.25]], "slide canopy");
  await ev(`${D}.camYaw(-150)`);
  await sleep(300);
  log(`interact shown: ${await ev(`${D}.interactShown()`)}`);
  await key("KeyE");
  if (await waitFor(`(${D}.hub().ride || {}).kind === "slide"`, "slide start")) {
    await sleep(2000); await ev(`${D}.hubHold(true)`); log(`mid-slide ${JSON.stringify(await pos())}`);
    await ev(`${D}.camYaw(-200)`); await sleep(600);
    await shot("08-slide-mid-ride");
    await ev(`${D}.hubHold(false)`);
    await waitFor(`!${D}.hub().ride`, "slide end");
    log(`slide end ${JSON.stringify(await pos())}`);
  }
  await ev(`window.__wp = []`);
  await sleep(500);
  // the Tier 1 ring (r 25), a short walk to prove the wide walkway
  await walkTo([P(25, 100), P(25, 130), P(25, 160)], "tier 1 ring");
  // the 5 gates: from 1.5 m inside each gate, looking out along its spoke
  const spawns = (await hub()).spawns;
  for (let i = 1; i <= 5; i++) {
    const s = spawns[`gate${i}`], dx = -Math.sin(s.yaw), dz = -Math.cos(s.yaw); // outward
    await ev(`${D}.teleport(${s.x - dx * 1.5}, ${s.y + 0.6}, ${s.z - dz * 1.5})`);
    await ev(`${D}.camYaw(${(Math.atan2(dx, dz) * 180) / Math.PI + (i === 1 ? -30 : 25)})`);
    await sleep(900);
    await shot(`09-gate-S${i}`);
  }
  // Tier 1 east side looking at the hub, then a high overview over the courtyard (a camera above the stage, perspective)
  await ev(`${D}.teleport(26, 0.6, -12)`); await ev(`${D}.camYaw(-70)`); await sleep(900); await shot("10-hub-from-east-courtyard");
  // T134: the courtyard with the Grand Sundae Fountain and the lollipops (from the south-east walkway, looking north)
  await ev(`${D}.teleport(24.5, 0.6, 4)`); await ev(`${D}.camYaw(-15)`); await sleep(1200); await shot("02-courtyard-fountain-lollipops");
  await ev(`${D}.teleport(16.5, 0.6, 22.5)`); await ev(`${D}.camYaw(150)`); await sleep(1200); await shot("02c-fountain-from-north");
  // a free camera close over the floor bits (Tier 1 checker sprinkles + rim crumbs; then the Tier 2 terrace)
  const freeCam = (px, py, pz, tx, ty, tz) => ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
    if (window.__fc) sc.onBeforeRenderObservable.remove(window.__fc);
    window.__fc = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); cam.maxZ = 600; }); return true; })()`);
  const freeOff = () => ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__fc); window.__fc = null; return true; })()`);
  await ev(`${D}.teleport(-20, 0.6, 18)`); await sleep(500);
  await freeCam(-22.5, 2.6, 12.5, -24.5, 0, 17.5); await sleep(1200); await shot("13-floor-bits-close-up");
  await freeCam(-9, 14.6, -13.5, -11, 12, -9); await sleep(1200); await shot("13b-floor-bits-tier2");
  await freeCam(2, 34, -24, 0, 28, 0); await sleep(1200); await shot("07c-tier3-cherry-lamps-high");
  await freeOff(); await sleep(300);
  await ev(`${D}.teleport(0, 0.6, -45)`); await ev(`${D}.camYaw(0)`); await sleep(1200);
  await ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
    window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(0, 95, -105); cam.setTarget(new V(0, 6, -8)); cam.maxZ = 600; }); return true; })()`);
  await sleep(1500); await shot("11-overview-high");
  await ev(`(() => { const sc = window.skaGame.debug.scene(); sc.onBeforeRenderObservable.remove(window.__hi); return true; })()`);
  await sleep(500);
  // T134: the overview from the portal at landscape-phone size (844 x 390)
  await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  await ev(`${D}.teleport(0, 0.6, -51.6)`); await ev(`${D}.camYaw(0)`); await sleep(1500);
  await shot("12-overview-from-portal-phone-844x390");
  await send("Emulation.clearDeviceMetricsOverride");
  await sleep(500);
  const all = await ev("window.__links");
  const after = all.filter((l) => l.frame > playFrame);
  log(`shader links: ${all.length} total, ${after.length} after the first play frame ${JSON.stringify(after.map((l) => l.defs.slice(0, 120)))}`);
  const gaps = await ev("window.__gaps");
  log(`max frame gap ${Math.round(Math.max(...gaps))} ms over ${gaps.length} frames`);
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed/.test(l)).slice(0, 20))}`);
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

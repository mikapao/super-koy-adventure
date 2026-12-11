// T117 headless drive: the barrier at the pad, the ramp with its flags, a ramp flight (gem arc), the landing, a missed ramp (pit, respawn, hearts
// unchanged), the pit from the side. Numbers: gems in one flight, tris / draw calls at a ramp, shader compiles after play.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T117-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createLine } from "../../../src/logic/sled.js";
const OUT = "team/reports/T117-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8"))), def = st.sled, pits = def.pits, line = createLine(def.line);
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t117-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type) || /sled/.test(t)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const keyDown = (code, k, vk) => send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk });
const keyUp = (code, k, vk) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk });
const tap = async (code, k, vk) => { await keyDown(code, k, vk); await sleep(80); await keyUp(code, k, vk); };
const KEYS = { W: ["KeyW", "w", 87], A: ["KeyA", "a", 65], D: ["KeyD", "d", 68] };
const held = new Set();
async function hold(name, on) { if (on && !held.has(name)) { held.add(name); await keyDown(...KEYS[name]); } else if (!on && held.has(name)) { held.delete(name); await keyUp(...KEYS[name]); } }
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const hearts = () => ev(`document.querySelectorAll(".heart:not(.empty)").length`);
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
const sled = () => ev(`(() => { const s = ${D}.sled(); if (!s) return null; const { def, ...rest } = s; return rest; })()`);
const gemsFound = () => ev(`${D}.gems().found`);
const gemsGot = () => ev(`${D}.gems().got`);
const out = { gfx: GFX, spots: {}, notes: {} };
const P = (s, lat = 0) => { const a = line.at(s); return { x: a.x + a.tz * lat, y: a.y, z: a.z - a.tx * lat, tx: a.tx, tz: a.tz }; };
async function laneAt(s, lat = 0, look = 8, wait = 1500) {
  const p = P(s, lat), q = P(s + look, lat);
  await ev(`window.__look = false`);
  await ev(`${D}.teleport(${p.x}, ${p.y + 0.6}, ${p.z})`);
  await ev(`${D}.facePoint(${q.x}, ${q.z})`);
  await sleep(wait);
}
async function look(cx, cy, cz, tx, ty, tz, wait = 1000) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${cx}, ${cy}, ${cz}, ${tx}, ${ty}, ${tz}]; return true; })()`);
  await sleep(wait);
}
const spot = async (name, file) => { await shot(file); out.spots[name] = await stats(); };
async function until(fn, ms = 20000, step = 25) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(step); } return null; }
// steer with the keys toward lateral `target` while `cond` holds (resolves when it stops holding)
async function steerWhile(target, cond) { for (;;) { const s = await sled(); if (!s || !cond(s)) break; await hold("A", s.lat > target + 0.35); await hold("D", s.lat < target - 0.35); await sleep(30); } await hold("A", false); await hold("D", false); }
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  const bar = def.barrier;

  // ---- 1. the barrier: Mikha walks into it from the pad and stops ----
  await laneAt(2.5, 0.5, 10, 2000);
  await hold("W", true); await sleep(3200);
  const p1 = await ev(`${D}.pos()`);
  await spot("barrier, walking into it (the sled button shows)", "1a-barrier-walking-into-it");
  await hold("W", false);
  out.notes.barrier = { s: bar.s, playerDistToBarrierLine: +Math.hypot(p1.x - bar.x, p1.z - bar.z).toFixed(2), shown: (await ev(`${D}.scene().getMeshByName("sled-barrier-wood").isEnabled()`)) };
  { const p = P(bar.s - 5, 9); await look(p.x, p.y + 3.5, p.z, bar.x, bar.y + 0.6, bar.z, 900); await spot("barrier from the side (free camera)", "1b-barrier-side"); await ev("window.__look = false"); }
  // ---- 2. the ride: E at the pad, then the first ramp ----
  await laneAt(3.5, 0, 8, 1500);
  await tap("KeyE", "e", 69); await sleep(300);
  out.notes.rideStart = await sled();
  out.notes.barrierShownWhileRiding = await ev(`${D}.scene().getMeshByName("sled-barrier-wood").isEnabled()`);
  const hearts0 = await hearts(), gems0 = await gemsGot();
  const r0 = pits[0].ramp;
  await ev(`${D}.sledTo(${r0.s0 - 16})`);
  const mid0 = (r0.lat0 + r0.lat1) / 2;
  const steering = steerWhile(mid0, (s) => s.s < pits[0].s0 + 0.5 && s.phase === "riding"); // steer onto the ramp while it runs
  await until(async () => (await sled()).s >= r0.s0 - 8.5, 15000, 20);
  await spot("ramp with flags, seen from the sled", "2a-ramp-and-flags-from-the-sled");
  // ---- 3. the flight ----
  const air = await until(async () => { const s = await sled(); return s && s.air ? s : null; }, 15000, 15);
  await sleep(120);
  await spot("mid-flight over the pit with the gem arc", "3a-mid-flight-gem-arc");
  out.notes.flight = air;
  const landed = await until(async () => { const s = await sled(); return s && !s.air ? s : null; }, 5000, 15);
  await spot("the landing (squash and puff)", "3b-the-landing");
  out.notes.landing = landed;
  await steering;
  await sleep(600);
  { const g1 = await gemsGot(), defs = await ev(`${D}.gems().defs`), fresh = g1.filter((i) => !gems0.includes(i)); out.notes.gemsInFlight0 = { collected: fresh.length, arc: fresh.filter((i) => defs[i].arc).length, indices: fresh, note: "from the flight and the 600 ms after the landing" }; }
  out.notes.heartsAfterFlight = { before: hearts0, after: await hearts() };
  // ---- 4. a missed ramp: pit 1's ramp is on the right; ride on the left ----
  const q = pits[1];
  await ev(`${D}.sledTo(${q.ramp.s0 - 18})`);
  await steerWhile(-2.5, (s) => s.s < q.ramp.s0 - 4 && s.phase === "riding");
  { const m = P((q.s0 + q.s1) / 2), sd = { x: m.tz, z: -m.tx }; await look(m.x + sd.x * 9 - m.tx * 5, m.y + 2.2, m.z + sd.z * 9 - m.tz * 5, m.x, m.y - 2, m.z, 0); } // a free camera at the side of the pit so the sinking sled is in view
  const fell = await until(async () => { const s = await sled(); return s && s.fall ? s : null; }, 8000, 20);
  await ev(`document.querySelector(".fader").style.display = "none"`); // (headless runs at 4 fps: the black fade would already be full; shown here without it)
  await spot("missed the ramp: the sled in the pit", "4a-missed-sled-in-the-pit");
  await ev(`document.querySelector(".fader").style.display = ""`);
  await ev("window.__look = false");
  out.notes.pitfall = fell;
  const back = await until(async () => { const s = await sled(); return s && !s.fall && s.s < q.ramp.s0 - 15 ? s : null; }, 8000, 20);
  await sleep(500);
  await spot("back on the lane before the ramp", "4b-respawn-before-the-ramp");
  out.notes.respawn = { sled: back, expectS: q.ramp.s0 - 25, hearts: await hearts(), heartsBefore: hearts0 };
  // ---- 5. the pit seen from the side (free camera, on foot) ----
  await ev(`${D}.sledTo(${def.endS - 30})`); await sleep(200);
  const pt = pits[2], mid = P((pt.s0 + pt.s1) / 2), side = { x: mid.tz, z: -mid.tx };
  await laneAt(pt.s0 - 6, 0, 8, 1200);
  await look(mid.x + side.x * 12, mid.y + 2.5, mid.z + side.z * 12, mid.x, mid.y - 3, mid.z, 1000);
  await spot("pit seen from the right side (rock lips, deep)", "5a-pit-from-the-side");
  await look(mid.x - side.x * 12, mid.y + 2.5, mid.z - side.z * 12, mid.x, mid.y - 3, mid.z, 1000);
  await spot("pit seen from the left side", "5a2-pit-from-the-other-side");
  await look(mid.x + side.x * 9 - mid.tx * 6, mid.y + 7, mid.z + side.z * 9 - mid.tz * 6, mid.x, mid.y - 4, mid.z, 1000);
  await spot("pit seen from above", "5b-pit-from-above");
  await look(mid.x - mid.tx * 12, mid.y + 2.0, mid.z - mid.tz * 12, mid.x + mid.tx * 6, mid.y - 3, mid.z + mid.tz * 6, 1000);
  await spot("pit seen along the lane", "5c-pit-along-the-lane");
  await ev("window.__look = false");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 30)));
} finally { chrome.kill(); }

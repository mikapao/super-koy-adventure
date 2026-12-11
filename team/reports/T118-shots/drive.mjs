// T118 headless drive: the broken rock lips and snow cornices: a sled pit from the side (same view as T117 5a), a gapRun gap from the path and from the
// side, stepping stones, a bridge landing, a crystal-bridge chasm lip. Numbers: tris / draw calls at a sled pit and at a gapRun, shader compiles after play.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T118-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createLine } from "../../../src/logic/sled.js";
import { createRibbon, ribbonPointAt } from "../../../src/world/ribbon.js";
import { snowDecorPlan } from "../../../src/world/decorSnowPlan.js";
const OUT = "team/reports/T118-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8"))), def = st.sled, pits = def.pits, line = createLine(def.line);
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t118-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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
const rail = st.rail.map((p) => [p.x, p.y || 0, p.z]);
const plan = snowDecorPlan({ pieces: st.pieces, rail, checkpoints: st.checkpoints, seed: 5 });
const lips = [...plan.cells.values()].flatMap((c) => c.lips), stones = [...plan.cells.values()].flatMap((c) => c.stones);
const near = (x, z) => lips.filter((l) => !l.q.pit).sort((a, b) => Math.hypot(a.q.x - x, a.q.z - z) - Math.hypot(b.q.x - x, b.q.z - z))[0];
// a lip as a place: its end point, the direction towards the gap (tx, tz = out * tangent), the side
const spotOf = (l) => ({ x: l.q.x, y: l.q.y, z: l.q.z, fx: l.q.tx * l.out, fz: l.q.tz * l.out, sx: l.q.tz * l.out, sz: -l.q.tx * l.out, gapW: l.gapW, hw: l.hw });
const gapRunLip = lips.find((l) => Math.abs(l.q.x - 461.3) < 1 && Math.abs(l.q.z + 246.8) < 1 && l.out === 1);
const crystalLip = lips.find((l) => Math.abs(l.q.x - 284.1) < 1.5 && Math.abs(l.q.z + 1418.5) < 1.5 && l.out === 1);
const windRb = createRibbon(st.pieces[40]); const windQ = ribbonPointAt(windRb, 0);
const out = { gfx: GFX, spots: {}, notes: { lips: lips.length, stones: stones.length } };
const only = (process.argv[3] || "1,2,3,4,5,6").split(","), want = (n) => only.includes(String(n));
const walkTo = async (x, y, z, tx, tz, wait = 1500) => { await ev(`window.__look = false`); await ev(`${D}.teleport(${x}, ${y + 0.6}, ${z})`); await ev(`${D}.facePoint(${tx}, ${tz})`); await sleep(wait); };
const view = async (sp, label, file, { side = 0, back = 0, up = 2.5, fwd = 0, down = -3, wait = 1100 }) => { // a free camera: `back` m before the end, `side` m to the side
  const cx = sp.x - sp.fx * back + sp.sx * side, cz = sp.z - sp.fz * back + sp.sz * side;
  await look(cx, sp.y + up, cz, sp.x + sp.fx * fwd, sp.y + down, sp.z + sp.fz * fwd, wait);
  await spot(label, file);
};
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  // ---- 1. a sled pit from the side, the same view as T117 5a ----
  if (want(1)) { const pt = pits[2], mid = P((pt.s0 + pt.s1) / 2), side = { x: mid.tz, z: -mid.tx };
    await laneAt(pt.s0 - 6, 0, 8, 1200);
    await look(mid.x + side.x * 12, mid.y + 2.5, mid.z + side.z * 12, mid.x, mid.y - 3, mid.z, 1200);
    await spot("sled pit from the right side (same view as T117 5a)", "1-sled-pit-from-the-side");
    await look(mid.x - side.x * 12, mid.y + 2.5, mid.z - side.z * 12, mid.x, mid.y - 3, mid.z, 1000);
    await spot("sled pit from the left side", "1b-sled-pit-other-side");
    await look(mid.x - mid.tx * 16, mid.y + 3.2, mid.z - mid.tz * 16, mid.x, mid.y - 1.5, mid.z, 1000);
    await spot("sled pit along the lane", "1c-sled-pit-along-the-lane");
    await ev("window.__look = false"); }
  // ---- 2. a gapRun gap: from the path (the game camera) and from the side ----
  if (want(2)) { const sp = spotOf(gapRunLip);
    await walkTo(sp.x - sp.fx * 8, sp.y, sp.z - sp.fz * 8, sp.x, sp.z, 2200);
    await spot("gapRun gap from the path", "2a-gaprun-gap-from-the-path");
    await view(sp, "gapRun gap from the side (the drop side)", "2b-gaprun-gap-from-the-side", { side: -6, back: -0.6, up: 1.8, down: -2.2 });
    await view(sp, "gapRun gap from the side, close and low", "2c-gaprun-gap-low-side", { side: -4.5, back: -0.6, up: 0.5, down: -1.5 });
    await view(sp, "gapRun gap, a diagonal look down the slot", "2d-gaprun-gap-diagonal", { side: -2.2, back: 4, up: 3.2, fwd: 1, down: -1.2 });
    await ev("window.__look = false"); }
  // ---- 3. stepping stones ----
  if (want(3)) { const s0 = stones[0], l = near(s0.x, s0.z), sp = spotOf(l);
    await walkTo(s0.x - sp.fx * 6, s0.y + 0.5, s0.z - sp.fz * 6, s0.x, s0.z, 2200);
    await spot("stepping stones from the path", "3a-stepping-stones-from-the-path");
    await look(s0.x + sp.sx * 7, s0.y + 2.4, s0.z + sp.sz * 7, s0.x, s0.y - 3.5, s0.z, 1200);
    await spot("stepping stones from the side", "3b-stepping-stones-from-the-side");
    await ev("window.__look = false"); }
  // ---- 4. a bridge landing (the wind bridge deck joins its ribbons: the bank ends and the chasm beside it) ----
  if (want(4)) { const sp = { x: windQ.x, y: windQ.y, z: windQ.z, fx: windQ.tx, fz: windQ.tz, sx: windQ.tz, sz: -windQ.tx };
    await walkTo(sp.x - sp.fx * 7, sp.y, sp.z - sp.fz * 7, sp.x + sp.fx * 8, sp.z + sp.fz * 8, 2200);
    await spot("wind bridge landing from the path", "4a-wind-bridge-landing");
    await view(sp, "wind bridge landing from the side", "4b-wind-bridge-landing-side", { side: 9, back: -1, up: 2.2, fwd: 2, down: -3 });
    await ev("window.__look = false"); }
  // ---- 5. a crystal-bridge chasm lip ----
  if (want(5)) { const sp = spotOf(crystalLip);
    await walkTo(sp.x - sp.fx * 8, sp.y, sp.z - sp.fz * 8, sp.x, sp.z, 2200);
    await spot("crystal bridge chasm lip from the path", "5a-crystal-chasm-lip");
    await view(sp, "crystal bridge chasm lip from the side", "5b-crystal-chasm-lip-side", { side: 9, back: -0.5, up: 2.0, down: -4 });
    await view(sp, "crystal bridge chasm lip from the far side (across the chasm)", "5c-crystal-chasm-lip-across", { side: 0, back: -16, up: 2.5, fwd: -20, down: 0 });
    await ev("window.__look = false"); }
  // ---- 6. the climb ledges: the drop side seen from out over the valley ----
  if (want(6)) { const rb = createRibbon(st.pieces[14]), q = ribbonPointAt(rb, rb.length * 0.45), wallSide = st.pieces[14].wallSide === "right" ? 1 : -1;
    // right of travel = (tz, -tx); the drop side is opposite the wall
    const dx = -wallSide * q.tz, dz = wallSide * q.tx; // unit vector towards the drop side
    const sp = { x: q.x, y: q.y, z: q.z, fx: q.tx, fz: q.tz, sx: dx, sz: dz };
    await walkTo(q.x - q.tx * 6, q.y, q.z - q.tz * 6, q.x + q.tx * 8, q.z + q.tz * 8, 2200);
    await spot("climb ledge, the game camera", "6a-climb-from-the-path");
    await view(sp, "climb drop side from out over the valley, level", "6b-climb-drop-side-level", { side: 14, back: 0, up: 1.5, down: -1 });
    await view(sp, "climb drop side from out and above", "6c-climb-drop-side-above", { side: 12, back: 6, up: 8, fwd: 6, down: -6 });
    await view(sp, "climb drop side close, low", "6d-climb-drop-side-close", { side: 7, back: 2, up: 0.3, fwd: 3, down: -3 });
    await ev("window.__look = false"); }
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 30)));
} finally { chrome.kill(); }

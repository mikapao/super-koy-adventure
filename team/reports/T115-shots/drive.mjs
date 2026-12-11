// T115 headless drive: the Snow Mountain solid ground, valley, horizon mountains and haze. The two owner views first (lake looking at the climb, climb looking back),
// then the chasm under a wind bridge, the sled run, the cave mouth; triangles / draw calls per spot; shader compiles after the first play frame; the fall check.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T115-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { caveSpan, railAt } from "../../../src/logic/icicles.js";
import { closestOnRail } from "../../../src/logic/rail.js";
const OUT = "team/reports/T115-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const stageJson = JSON.parse(readFileSync("public/stages/snow.json", "utf8"));
const st = assembleStage(stageJson), RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]), SPAN = caveSpan(RAIL, st.checkpoints);
const tOf = (p) => closestOnRail(RAIL, p).t;
const CP = st.checkpoints.map((c) => tOf(c));
let tTop = 0, yTop = -1e9, run = 0; for (let i = 1; i < RAIL.length; i++) { run += Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]); if (RAIL[i][1] > yTop) { yTop = RAIL[i][1]; tTop = run; } }
const bridges = st.pieces.filter((p) => p.type === "ribbon" && p.bridge);
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t115-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const out = { gfx: GFX, cps: CP.map((t) => Math.round(t)), tTop: Math.round(tTop), yTop, spots: {} };
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); const g = sc.meshes.filter((m) => m.name.startsWith("snow-ground") && m.isEnabled()); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1, groundTris: g.reduce((n, m) => n + m.getTotalIndices() / 3, 0), groundMeshes: g.map((m) => m.name) }; })()`);
async function at(t, lat = 0, look = 6, wait = 2200) {
  const p = railAt(RAIL, t), q = railAt(RAIL, t + look), nx = p.tz, nz = -p.tx;
  await ev(`window.__look = false`);
  await ev(`${D}.teleport(${p.x + nx * lat}, ${p.y + 0.6}, ${p.z + nz * lat})`);
  await ev(`${D}.facePoint(${q.x}, ${q.z})`);
  await sleep(wait);
}
// a free camera: from (x, y, z) looking at (tx, ty, tz) (Mikoy stays where she is)
async function look(cx, cy, cz, tx, ty, tz, wait = 1500) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${cx}, ${cy}, ${cz}, ${tx}, ${ty}, ${tz}]; return true; })()`);
  await sleep(wait);
}
const spot = async (name, file) => { await shot(file); out.spots[name] = await stats(); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  // 1. owner view 1: from the start of the lake looking ahead at the climb
  await at(8, 0, 30); await spot("lake start", "1a-lake-start-ahead");
  const lakeP = railAt(RAIL, 20), climbMid = railAt(RAIL, (CP[1] + tTop) / 2);
  await look(lakeP.x, lakeP.y + 4, lakeP.z, climbMid.x, climbMid.y, climbMid.z); await spot("lake start free cam at the climb", "1b-lake-start-looking-at-climb");
  // 2. owner view 2: from the climb looking back down and out
  await at(tTop - 60, 0, 6); await spot("climb top", "2a-climb-top");
  const top = railAt(RAIL, tTop - 40), back = railAt(RAIL, 20);
  await look(top.x, top.y + 6, top.z, back.x, back.y - 20, back.z); await spot("climb top looking back", "2b-climb-looking-back");
  const mid = railAt(RAIL, (CP[1] + tTop) / 2 + 20);
  await look(mid.x, mid.y + 5, mid.z, back.x, back.y - 30, back.z); await spot("climb middle looking back", "2c-climb-middle-looking-back");
  await at((CP[1] + tTop) / 2, 0, 6); await spot("climb middle", "2d-climb-middle");
  // 3. the sled run
  const sl = st.sled.line, sp = { x: sl[Math.floor(sl.length * 0.5)][0], y: sl[Math.floor(sl.length * 0.5)][1], z: sl[Math.floor(sl.length * 0.5)][2] }, tSled = tOf(sp);
  await at(tSled, 0, 8); await spot("sled run", "3a-sled-run");
  const far = railAt(RAIL, tSled + 120);
  await look(sp.x, sp.y + 5, sp.z, far.x, far.y - 10, far.z); await spot("sled run free cam", "3b-sled-run-ahead");
  // 4. a wind bridge and its chasm
  const b0 = bridges[0], bt = tOf({ x: (b0.points[0].x + b0.points[2].x) / 2, z: (b0.points[0].z + b0.points[2].z) / 2 });
  await at(bt - 14, 0, 14); await spot("wind bridge", "4a-wind-bridge");
  const bp = railAt(RAIL, bt), nx = bp.tz, nz = -bp.tx;
  await look(bp.x + nx * 14, bp.y + 9, bp.z + nz * 14, bp.x, bp.y - 22, bp.z); await spot("chasm under the bridge", "4b-chasm-side");
  await look(bp.x - bp.tx * 20 + nx * 6, bp.y + 6, bp.z - bp.tz * 20 + nz * 6, bp.x, bp.y - 14, bp.z); await spot("chasm from above", "4c-chasm-above");
  // 5. the cave mouth
  await at(SPAN.t0 - 16, 0, 12); await spot("cave mouth", "5a-cave-mouth");
  const cm = railAt(RAIL, SPAN.t0), cn = cm.tz, cnz = -cm.tx;
  await look(cm.x - cm.tx * 22 + cn * 12, cm.y + 5, cm.z - cm.tz * 22 + cnz * 12, cm.x, cm.y + 3, cm.z); await spot("cave mouth side", "5b-cave-mouth-side");
  // 6. a valley overview high above the lake
  const ov = railAt(RAIL, CP[1]); await at(CP[1], 0, 6, 1500);
  await look(ov.x, ov.y + 120, ov.z, ov.x + 200 * ov.tx, ov.y - 55, ov.z + 200 * ov.tz); await spot("overview", "6a-overview");
  await ev("window.__look = false");
  out.rebuilds = await ev(`${D}.scene().meshes.filter((m) => m.name === "snow-ground-snow").length`);
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

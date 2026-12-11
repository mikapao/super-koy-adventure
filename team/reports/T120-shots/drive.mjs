// T120 headless drive: the red warning lane (quiet / wobble / roll), roll-start timing, the sled sign post + its dialog, shader compiles after play.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T120-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { railAt } from "../../../src/logic/icicles.js";
import { closestOnRail } from "../../../src/logic/rail.js";
const OUT = "team/reports/T120-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8"))), RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]);
const tOf = (p) => closestOnRail(RAIL, p).t;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t120-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type) || /snowball|sfx/.test(t)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const key = async (code, k, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk }); await sleep(60); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk }); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const hearts = () => ev(`document.querySelectorAll(".heart:not(.empty)").length`);
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
const out = { gfx: GFX, spots: {}, notes: {} };
async function at(t, lat = 0, look = 6, wait = 1800) {
  const p = railAt(RAIL, t), q = railAt(RAIL, t + look), nx = p.tz, nz = -p.tx;
  await ev(`window.__look = false`);
  await ev(`${D}.teleport(${p.x + nx * lat}, ${p.y + 0.6}, ${p.z + nz * lat})`);
  await ev(`${D}.facePoint(${q.x}, ${q.z})`);
  await sleep(wait);
}
async function look(cx, cy, cz, tx, ty, tz, wait = 1200) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${cx}, ${cy}, ${cz}, ${tx}, ${ty}, ${tz}]; return true; })()`);
  await sleep(wait);
}
const spot = async (name, file) => { await shot(file); out.spots[name] = await stats(); };
const ballState = (i) => ev(`(() => { const s = ${D}.snowballs(); const b = s.balls[${i}]; return { t: s.t, phase: b.phase, x: b.x, z: b.z, meshOn: b.meshOn, alive: b.alive }; })()`);
async function waitBall(i, phase, ms = 12000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const b = await ballState(i); if (b.phase === phase) return b; await sleep(40); } return null; }
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  const lvl = () => ev(`${D}.snowballs().laneLevels`);
  // ---- 1. the red lane of ball 0 ----
  const sb = st.snowballs[0], tb = tOf(sb);
  await at(tb - 9, 0, 9, 2500);
  const p = railAt(RAIL, tb), nx = p.tz, nz = -p.tx;
  await look(sb.x - sb.wall * nx * 7 - p.tx * 3, sb.y + 6.5, sb.z - sb.wall * nz * 7 - p.tz * 3, sb.x, sb.y, sb.z, 800); // from the drop side, above the lane
  const T = async (c) => { await ev(`${D}.setGameTime(${c} + 40, true)`); await sleep(1500); }; // ball 0 has phase 0 and a 4 s cycle: game time 40 + c = cycle second c
  await T(2.8); await shot("1a-lane-faint-quiet"); out.notes.quiet = { levels: await lvl(), ball: await ballState(0) }; out.spots["lane quiet"] = await stats();
  await T(3.6); await shot("1b-lane-bright-wobble"); out.notes.wobble = { levels: await lvl(), ball: await ballState(0) }; out.spots["lane wobble"] = await stats();
  await T(0.9 + 4); await shot("1c-lane-bright-ball-rolling"); out.notes.roll = { levels: await lvl(), ball: await ballState(0) }; out.spots["lane rolling"] = await stats();
  await T(2.5 + 4); await shot("1e-lane-fading-after-roll"); out.notes.after = { levels: await lvl(), ball: await ballState(0) };
  await ev(`${D}.setGameTime(60, false)`);
  // the player's view (normal camera) of the lane in the wobble
  await ev("window.__look = false"); await at(tb - 7, 0, 7, 1500); await waitBall(0, "warn"); await sleep(400); await shot("1d-player-view-wobble");
  // ---- 2. timing: roll starts of ball 0 and ball 1 over ~30 s (game clock) ----
  const starts = [{}, {}]; let last = ["", ""]; const t0 = Date.now();
  while (Date.now() - t0 < 38000) {
    const s = await ev(`${D}.snowballs()`);
    for (const i of [0, 1]) { const b = s.balls[i]; const k = b.phase + b.key; if (b.phase === "roll" && last[i] !== k) { starts[i][b.key] = s.t; } last[i] = b.phase + b.key; }
    await sleep(25);
  }
  out.notes.rollStartsGameTime = starts.map((o) => Object.values(o).map((v) => +v.toFixed(2)));
  out.notes.rollStartGaps = starts.map((o) => { const v = Object.values(o); return v.slice(1).map((x, i) => +(x - v[i]).toFixed(2)); });
  // ---- 3. the sled sign ----
  await ev("window.__look = false");
  const sg = st.signs.find((s) => s.script === "snow-sign-sled"), f = [Math.sin(sg.yaw), Math.cos(sg.yaw)], pad = st.sled.pad;
  out.notes.sledSign = { sign: sg, pad, distToPad: +Math.hypot(sg.x - pad.x, sg.z - pad.z).toFixed(2) };
  // the sled and the post together (walk-up view, from the lane start)
  const lf = [Math.sin(pad.yaw), Math.cos(pad.yaw)];
  await ev(`${D}.teleport(${pad.x - lf[0] * 3.5}, ${pad.y + 0.6}, ${pad.z - lf[1] * 3.5})`); await ev(`${D}.facePoint(${pad.x + lf[0] * 5}, ${pad.z + lf[1] * 5})`); await sleep(2500);
  await shot("2a-sled-and-sign-approach");
  // next to the post: the talk button
  await ev(`${D}.teleport(${sg.x + f[0] * 1.6}, ${sg.y + 0.6}, ${sg.z + f[1] * 1.6})`); await ev(`${D}.facePoint(${sg.x}, ${sg.z})`); await sleep(2300);
  await shot("2b-sled-sign-talk-button");
  out.notes.signInteractShown = await ev(`${D}.interactShown()`);
  await key("KeyE", "e", 69); await sleep(2800);
  out.notes.dialog = await ev(`(() => { const t = document.querySelector(".story-text"); const b = document.querySelector(".story-box"); return { text: t ? t.textContent : null, on: b ? b.classList.contains("on") : null, talkIndex: ${D}.talkIndex() }; })()`);
  await shot("2c-sled-sign-dialog");
  for (let k = 0; k < 6 && (await ev(`${D}.talkIndex()`)) >= 0; k++) { await key("Enter", "Enter", 13); await sleep(1200); }
  out.notes.afterClose = { talkIndex: await ev(`${D}.talkIndex()`), open: (await ev(`${D}.signs()`)).open };
  // the sled button next to the sled (not the sign's talk button)
  await ev(`${D}.teleport(${pad.x - lf[0] * 1.5}, ${pad.y + 0.6}, ${pad.z - lf[1] * 1.5})`); await ev(`${D}.facePoint(${pad.x}, ${pad.z})`); await sleep(2300);
  await shot("2d-sled-button-still-works"); out.notes.padInteractShown = await ev(`${D}.interactShown()`);
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  out.snowballsDebug = await ev(`${D}.snowballs()`); out.signsDebug = await ev(`${D}.signs()`);
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 14)));
} finally { chrome.kill(); }

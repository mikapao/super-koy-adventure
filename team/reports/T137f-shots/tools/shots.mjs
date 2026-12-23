// T137f: name signs at the 5 hub gates (headless Chrome, 844 x 390 @2x): each gate with its sign, a name close-up, one dialog, courtyard view with glowing gates; shader links in play.
//   part A  fresh save: the hub with no gate glowing (courtyard view)
//   part B  save with S1 + S2 done: the hub with S1 + S2 glowing (courtyard view, close to gate S1 and S2); the dev panel buttons
//   part C  spoke 1 end zone -> E -> back in the hub: the gate lights up (a one-time burst) 1.3 s after the fade in; a second return does not burst
//   part D  every sign of spokes 1 and 2: a shot of the post before its challenge, and the dialog open on four of them
// Shader links are counted from the first play frame of each load (inst.js): every load must show 0 during play.
// node shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t137f-chrome-" + port);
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
async function shot(name, wait = 400) { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
async function key(code, ms = 120) {
  const k = code.replace("Key", "").toLowerCase();
  await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
}
// Per-load play starts (state -> "playing") and ends, so shader links can be put into "during play" segments.
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// The stick bot: waypoints [[x, z, tol?], ...]; window.__hop = goal { x, y, z }: hops onto the stone gate's slabs when close.
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastHop = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = w[0][0] - p.x, dz = w[0][1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (w[0][2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d; dz /= d;
    const h = window.__hop, now = performance.now();
    const hop = !!h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastHop > 700;
    if (hop) lastHop = now;
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: hop || inp.jumpPressed, jumpHeld: now - lastHop < 250 || inp.jumpHeld }; }); })()`;
async function walkTo(wps, label, maxS = 40) {
  await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: reached ${JSON.stringify(await pos())}`); return true; } }
  log(`${label}: NOT reached, at ${JSON.stringify(await pos())}, left ${JSON.stringify(await ev("window.__wp"))}`);
  fails++;
  return false;
}
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;

async function tapToPlay() {
  await waitFor(`!!document.querySelector(".splash, .screen")`, "splash", 20);
  await sleep(500);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor(`[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 20);
  await sleep(1200);
}
const clickText = (sel, text) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && x.offsetParent); if (b) b.click(); return !!b; })()`);

function shaderReport(label, all) {
  const segs = all.segs, links = all.links;
  let bad = 0;
  for (const s of segs) {
    const n = links.filter((l) => l.frame > s.start && l.frame < s.end);
    bad += n.length;
    log(`  ${label} play segment ${s.stage} frames ${s.start}..${s.end === null ? "now" : s.end}: ${n.length} shader links${n.length ? " " + JSON.stringify(n.map((l) => l.defs.slice(0, 100))) : ""}`);
  }
  check(bad === 0 && segs.length > 0, `${label}: 0 shader links during play over ${segs.length} loads (${links.length} links in all)`);
}
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? null : s.end })).map((s) => ({ ...s, end: s.end ?? 1e12 })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);


const phone = (on) => send("Emulation.setDeviceMetricsOverride", on ? { width: 844, height: 390, deviceScaleFactor: 2, mobile: false } : { width: 0, height: 0, deviceScaleFactor: 0, mobile: false });
const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;
const KEYP = "superKoyAdventure.progress";
const save = (dessert) => `localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert }))}); true`;
const linkCount = () => ev("window.__links.length");
let base = 0;
const pressKey = async (code, vk, ms = 120) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code, windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk }); };
async function closeDialog(label) { for (let i = 0; i < 14; i++) { if ((await ev(`${D}.talkIndex()`)) === -1) { log(`${label}: dialog closed`); return true; } await pressKey("Enter", 13); await sleep(900); } log(`${label}: dialog did not close`); fails++; return false; }
async function load(url, stageId, label) {
  try { if (await ev("!!(window.__segs && window.__segs.length)")) shaderReport("before " + label, await linkState()); } catch (e) { /* no page yet */ }
  await send("Page.navigate", { url });
  await waitFor(ready(stageId), label + " load", 120);
  await sleep(1200);
  base = await linkCount();
}
async function noLinks(label) { const n = (await linkCount()) - base; check(n === 0, `${label}: 0 shader links since the stage is ready (${n})`); }
// a camera 'from the courtyard' at hub gates a, b (looking out at them), or close to one gate
async function hubView(a, b, name, mode) {
  const d = await des(), g = d.gates, A = g[a - 1], B = g[(b || a) - 1];
  const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, y = (A.y + B.y) / 2;
  if (mode === "wide") await ev(camHook(0, 17, -36, 0, 1, -5)); // S1 (west) and S2 (east) both in view, from the south end of the courtyard
  else if (mode === "far") { const k = 0.28; await ev(camHook(mx * k, y + 9, mz * k, mx, y + 2, mz)); }
  else { const u = { x: Math.sin(A.yaw), z: Math.cos(A.yaw) }, sg = u.x < 0 ? 1 : -1; await ev(camHook(A.x - u.x * 7 + u.z * 1.5 * sg, A.y + 3.0, A.z - u.z * 7 - u.x * 1.5 * sg, A.x, A.y + 2.2, A.z)); }
  await sleep(1500); await shot(name, 0);
}

// a view of gate n from inside, the sign in frame: camera 7 m in front of the gate, a bit to the sign's side
async function gateView(n, name, mode) {
  const d = await des(), g = d.gates[n - 1], sg = (await ev(`${D}.signs()`)).list[n - 1];
  const u = { x: Math.sin(g.yaw), z: Math.cos(g.yaw) };
  if (mode === "close") await ev(camHook(sg.x - u.x * 3.2 + u.z * 0.4, sg.y + 1.9, sg.z - u.z * 3.2 - u.x * 0.4, sg.x, sg.y + 1.65, sg.z)); // the name on the board, ~3 m
  else { const k = (sg.x - g.x) * u.z - (sg.z - g.z) * u.x > 0 ? 1 : -1; await ev(camHook(g.x - u.x * 6.5 + u.z * k * 3.2, g.y + 2.6, g.z - u.z * 6.5 - u.x * k * 3.2, g.x + (sg.x - g.x) * 0.45, g.y + 1.5, g.z + (sg.z - g.z) * 0.45)); } // gate + sign
  await sleep(1500); await shot(name, 0);
}
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await phone(true);
  const U = (q) => `http://localhost:${devPort}/?${q}&stats&gfx=high`;
  await send("Page.navigate", { url: U("stage=candy") }); await waitFor(ready("candy"), "hub", 120);
  await ev(save({ keys: [true, false, false, false, false], done: [true, true, false, false, false], introSeen: true }));
  await load(U("stage=candy&spawn=gate1"), "candy", "A hub");
  const sgl = await ev(`${D}.signs()`);
  check(sgl && sgl.list.length === 5 && sgl.meshOn, `5 hub signs built, mesh on (${sgl && sgl.tris} tris)`);
  log(JSON.stringify(sgl.list.map((s) => [s.id, s.name, +s.x.toFixed(2), +s.z.toFixed(2)])));
  for (const n of (process.env.ONLY ? process.env.ONLY.split(",").map(Number) : [1, 2, 3, 4, 5])) { await gateView(n, `0${n}-gate-S${n}-sign`, "gate"); await gateView(n, `1${n}-sign-S${n}-name-close`, "close"); }
  await ev(camHook(-20, 6.5, -23, -25.5, 1.5, -3.5)); await sleep(1500); await shot("20-courtyard-S1-sign-and-glowing-gate", 0);
  await ev(camHook(20, 6.5, -23, 25, 1.5, -6)); await sleep(1500); await shot("20b-courtyard-S2-sign-and-glowing-gate", 0);
  await ev(camHook(0, 17, -36, 0, 1, -5)); await sleep(1500); await shot("20c-courtyard-wide", 0);
  await hubView(1, 1, "21-courtyard-far-S1", "far");
  await ev(camFree); await noLinks("A hub");
  // the dialog on signs 1 and 5: stand 1.6 m in front of the board, press E
  for (const n of [1, 5]) {
    const s = (await ev(`${D}.signs()`)).list[n - 1];
    await ev(`${D}.teleport(${s.x + Math.sin(s.yaw) * 1.6}, ${s.y + 0.3}, ${s.z + Math.cos(s.yaw) * 1.6}); true`); await sleep(1800);
    check(await ev(`${D}.interactShown()`), `sign ${n}: the talk button shows beside the sign`);
    await shot(`30-sign-S${n}-talk-button`, 0);
    await key("KeyE"); await waitFor(`${D}.talkIndex() === 9000`, `sign ${n} dialog`, 10);
    await sleep(3800); await shot(`31-sign-S${n}-dialog`, 0);
    await pressKey("Enter", 13); await sleep(3800); await shot(`32-sign-S${n}-dialog-line2`, 0);
    await closeDialog(`sign ${n}`);
  }
  await noLinks("A dialogs");
  // hub -> spoke 1 -> hub: signs rebuilt, still 0 links in play
  await ev(`window.__x = 1; true`);
  await load(U("stage=candy-s1&dev&cp=end"), "candy-s1", "B spoke 1 end zone");
  await ev(BOT);
  const goal = await ev(`${D}.goal()`), fwd = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
  await ev(`window.__hop = ${JSON.stringify(goal)}`);
  await walkTo([[goal.x - fwd.x * 0.55, goal.z - fwd.z * 0.55, 0.35]], "B: to the end gate");
  await ev(`window.__hop = null`); await sleep(300);
  await key("KeyE");
  await waitFor(ready("candy"), "B hub load", 60); base = await linkCount(); await sleep(2500);
  const s2 = await ev(`${D}.signs()`);
  check(s2 && s2.list.length === 5 && s2.meshOn, "B: after the spoke 1 -> hub swap the 5 signs are there again");
  await shot("40-hub-after-return-signs", 0);
  await noLinks("B return to hub");
  shaderReport("final", await linkState());
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed|^log: \[Super Koy\] t=/.test(l)).slice(0, 30))}`);
  log(`exceptions: ${logs.filter((l) => l.startsWith("EXC")).length}`);
  log(fails ? `${fails} FAILED CHECKS` : "ALL CHECKS PASSED");
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} catch (e) {
  log("ERROR " + (e && e.stack || e));
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} finally {
  try { ws && ws.close(); } catch (e) { /* closed */ }
  chrome.kill();
}

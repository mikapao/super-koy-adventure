// T137e: glowing hub gates for finished spokes + sign posts in spokes 1 and 2 (headless Chrome, CDP, phone size 844 x 390 @2x) against a running dev server (PORT, default 5180).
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
const profile = join(process.env.TMPDIR || "/tmp", "t137e-chrome-" + port);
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

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await phone(true);
  const U = (q) => `http://localhost:${devPort}/?${q}&stats&gfx=high`;
  // ---- A: a fresh save ----
  await send("Page.navigate", { url: U("stage=candy") }); await waitFor(ready("candy"), "hub", 120);
  await ev(`localStorage.removeItem(${JSON.stringify(KEYP)}); true`);
  await load(U("stage=candy&spawn=gate1"), "candy", "A hub");
  let d = await des();
  check(Array.isArray(d.glowing) && d.glowing.length === 0 && d.done.every((v) => !v), `A: a fresh save glows nothing (${JSON.stringify(d.glowing)}, done ${JSON.stringify(d.done)})`);
  await hubView(1, 2, "01-hub-fresh-none-glowing-wide", "wide");
  await hubView(1, 1, "01b-hub-fresh-gate-S1-courtyard", "far");
  await ev(camFree); await noLinks("A fresh hub");
  // ---- B: S1 + S2 done ----
  await ev(save({ keys: [true, false, false, false, false], done: [true, true, false, false, false], introSeen: true }));
  await load(U("stage=candy&spawn=gate1"), "candy", "B hub");
  d = await des();
  check(JSON.stringify(d.glowing) === JSON.stringify(["S1", "S2"]), `B: S1 + S2 glow, no other gate (${JSON.stringify(d.glowing)})`);
  log(`glow tris ${d.glowTris}`);
  await hubView(1, 2, "02-hub-S1-S2-glowing-wide", "wide");
  await hubView(1, 1, "02b-hub-S1-glowing-courtyard", "far");
  await hubView(2, 2, "02c-hub-S2-glowing-courtyard", "far");
  await hubView(1, 1, "03-hub-gate-S1-glow-close", "close");
  await hubView(2, 2, "04-hub-gate-S2-glow-close", "close");
  await hubView(3, 3, "05-hub-gate-S3-plain-close", "close");
  await ev(camFree); await noLinks("B glowing hub");
  // the dev panel buttons (title): All spokes done / Spokes reset
  await ev(`localStorage.removeItem(${JSON.stringify(KEYP)}); true`);
  await send("Page.navigate", { url: `http://localhost:${devPort}/?dev&stats&gfx=high` });
  await tapToPlay();
  await clickText(".title button", "Dev");
  await waitFor(`!!document.querySelector('.dev-panel [data-spokes="done"]')`, "dev spokes", 20);
  await sleep(600);
  await clickText(".dev-panel button", "All spokes done"); await sleep(300);
  let st = await ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)})).dessert`);
  check(JSON.stringify(st.done) === "[true,true,true,true,true]", `dev panel: All spokes done -> saved done ${JSON.stringify(st.done)}`);
  await ev(`document.querySelector('.dev-panel [data-spokes="done"]').scrollIntoView({ block: "center" }); true`);
  await shot("06-dev-panel-spokes-buttons", 300);
  await clickText(".dev-panel button", "Spokes reset"); await sleep(300);
  st = await ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEYP)})).dessert`);
  check(!st || JSON.stringify(st.done) === "[false,false,false,false,false]", `dev panel: Spokes reset -> ${JSON.stringify(st && st.done)}`);
  // ---- C: the first return lights a gate (burst) ----
  await ev(`localStorage.removeItem(${JSON.stringify(KEYP)}); true`);
  await load(U("stage=candy-s1&dev&cp=end"), "candy-s1", "C spoke 1 end zone");
  await ev(BOT);
  const goal = await ev(`${D}.goal()`), fwd = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
  await ev(`window.__hop = ${JSON.stringify(goal)}`);
  await walkTo([[goal.x - fwd.x * 0.55, goal.z - fwd.z * 0.55, 0.35]], "C: to the end gate");
  await ev(`window.__hop = null`); await sleep(300);
  await key("KeyE");
  // hub is ready (the fade in is over); the glow waits 1.3 s then lights up with a burst
  await waitFor(ready("candy"), "C hub load", 60);
  const t0 = Date.now();
  base = await linkCount(); // the hub load's own warm-up is over: from here on the play counts
  d = await des();
  check(d.done[0] === true && d.glowing.length === 0, `C: back in the hub, S1 saved as done, its glow waits (glowing ${JSON.stringify(d.glowing)})`);
  await shot("07-hub-return-before-burst-banner", 0);
  await waitFor(`${D}.dessert().glowing.length === 1`, "C light up", 6);
  log(`C: lit ${Date.now() - t0} ms after the hub was ready`);
  await shot("08-hub-return-burst-a", 0);
  await shot("09-hub-return-burst-b", 0);
  await sleep(1500); await shot("10-hub-return-lit-after", 0);
  d = await des();
  check(JSON.stringify(d.glowing) === JSON.stringify(["S1"]), `C: only S1 glows (${JSON.stringify(d.glowing)})`);
  await noLinks("C return + light up");
  // a second visit: spoke 1 again -> no burst (already done)
  await load(U("stage=candy-s1&dev&cp=end"), "candy-s1", "C2 spoke 1 end zone");
  await ev(BOT); await ev(`window.__hop = ${JSON.stringify(goal)}`);
  await walkTo([[goal.x - fwd.x * 0.55, goal.z - fwd.z * 0.55, 0.35]], "C2: to the end gate");
  await ev(`window.__hop = null`); await sleep(300); await key("KeyE");
  await waitFor(ready("candy"), "C2 hub load", 60); d = await des();
  check(JSON.stringify(d.glowing) === JSON.stringify(["S1"]), `C2: second return shows S1 glowing from the start (${JSON.stringify(d.glowing)})`);
  // ---- D: the signs ----
  for (const n of [1, 2]) {
    await load(U(`stage=candy-s${n}`), `candy-s${n}`, `D spoke ${n}`);
    const sg = await ev(`${D}.signs()`), rail = await ev(`${D}.rail()`);
    log(`spoke ${n}: ${sg.list.length} signs, mesh on ${sg.meshOn}, ${sg.tris} tris`);
    const railPt = (x, z) => { let best = Infinity, bi = 0; rail.forEach((p, i) => { const q = Math.hypot(p[0] - x, p[2] - z); if (q < best) { best = q; bi = i; } }); return bi; };
    const J = JSON.parse(readFileSync(new URL(`../../../../public/stages/candy-s${n}.json`, import.meta.url), "utf8"));
    // signs that stand on an island / pillar (over air or water the rail point is no ground): she stands on that island / pillar, `b` m back of its centre
    const ON = { "s1-island": [J.island, 2.0], "s2-drift": [J.pond && J.pond.islands[1], 2.2], "s2-pad": [J.climb && J.climb.pillars[0], 1.6], "s2-turn": [J.climb && J.climb.pillars[1], 1.6] };
    let k = 0;
    for (const s of sg.list) {
      k++;
      // 4 m before the sign along the path: a rail vertex about 4 m back
      let i = railPt(s.x, s.z), acc = 0; while (i > 0 && acc < 4) { acc += Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]); i--; }
      const q = rail[i], on = ON[s.id];
      if (on) { const C = on[0], top = s.y; await ev(`${D}.teleport(${C.x + Math.sin(s.yaw) * on[1]}, ${top + 0.3}, ${C.z + Math.cos(s.yaw) * on[1]}); true`); }
      else await ev(`${D}.teleport(${q[0]}, ${q[1] + 0.3}, ${q[2]}); true`);
      await sleep(2600);
      await shot(`1${n}-s${n}-sign${k}-${s.id}`, 0);
      if (k === 1 || k === 4) {
        const dx = Math.sin(s.yaw) * 1.4, dz = Math.cos(s.yaw) * 1.4;
        await ev(`${D}.teleport(${s.x + dx}, ${s.y + 0.3}, ${s.z + dz}); true`); await sleep(1800);
        check(await ev(`${D}.interactShown()`), `${s.id}: the talk button shows beside the sign`);
        await key("KeyE"); await waitFor(`${D}.talkIndex() === 9000`, `${s.id} dialog`, 10);
        await sleep(3800); await shot(`2${n}-s${n}-dialog-${s.id}`, 0);
        await closeDialog(s.id);
      }
    }
    await noLinks(`D spoke ${n} signs`);
  }
  shaderReport("final (spoke 2 signs)", await linkState());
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

// T136d: S1 shots in the real game (headless Chrome, CDP) against the dev server; header from team/reports/T136c-shots/tools/shots.mjs.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t136d-shots-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=2000,923", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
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
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
  });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
async function shot(name, wait = 300) { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
async function key(code, ms = 120) {
  const k = code.replace("Key", "").toLowerCase();
  await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
}
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
// T136c: phone-size shots of the three fixes: Mikoy's shadow on the wafer checker / crumb path / island / a stepping stone, a candy log from the side and the end.
// T136d: phone-size shots of the harder beats B and C (a canal break with its stream, the debris lane with logs rolling, the pillar hops, the
// crystal lift low and high, the S1 overview from above), a ride on the lift in the real game, and the shader-link count during play.
// node team/reports/T136d-shots/tools/shots.mjs team/reports/T136d-shots     env CHROME=<chrome binary>, TMPDIR, PORT
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s1.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const brooks = stage.brooks, lane = stage.rollers[0], pillars = stage.pieces.filter((p) => p.pillar);
const liftIdx = stage.movers.findIndex((m) => m.elevator), lift = stage.movers[liftIdx];
const lf = { x: Math.sin(lift.yaw), z: Math.cos(lift.yaw) }, lr = { x: Math.cos(lift.yaw), z: -Math.sin(lift.yaw) };
const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;
const liftY = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${liftIdx}"); return n ? n.position.y : null; })()`;
async function tp(p, wait = 2500) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await sleep(wait); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s1&stats&gfx=high` });
  check(await waitFor(ready("candy-s1"), "load", 120), "spoke 1 loads");
  await sleep(1500);
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  // ---- beat B: a canal break with its side stream ----
  { const b = brooks[0], t = tOf(b); await tp(railAt(t - 3.2), 3500); await shot("01-canal-break-stream", 200);
    const b1 = brooks[1], L = { x: -Math.cos(b1.yaw), z: Math.sin(b1.yaw) }, F = { x: Math.sin(b1.yaw), z: Math.cos(b1.yaw) };
    await ev(camHook(b1.x + L.x * 9 - F.x * 7, b1.y + 6.5, b1.z + L.z * 9 - F.z * 7, b1.x - L.x * 4 + F.x * 3, b1.y - 1, b1.z - L.z * 4 + F.z * 3)); await sleep(1800);
    await shot("01b-canal-breaks-streams-into-the-channel", 0); await ev(camFree); }
  // ---- beat B: the debris lane, biscuit logs rolling toward her ----
  { const t0 = tOf(lane.to); await tp(railAt(t0 - 1.6), 1500);
    let got = false;
    for (let k = 0; k < 120 && !got; k++) {
      got = await ev(`(() => { const s = ${D}.scene(), p = ${D}.pos(); const on = s.transformNodes.filter((n) => /^roller-\\d+$/.test(n.name) && n.isEnabled()).map((n) => Math.hypot(n.position.x - p.x, n.position.z - p.z)); return on.length >= 2 && on.some((d) => d > 5 && d < 11); })()`);
      if (!got) await sleep(200);
    }
    check(got, "two biscuit logs on the lane, one 5-11 m from her");
    await shot("02-debris-lane-logs-rolling", 0);
    const mid = railAt(t0 + 11), side = { x: mid.tz, z: -mid.tx };
    await ev(camHook(mid.x - side.x * 9 - mid.tx * 7, mid.y + 7, mid.z - side.z * 9 - mid.tz * 7, mid.x + mid.tx * 2, mid.y, mid.z + mid.tz * 2)); await sleep(2500);
    await shot("02b-debris-lane-niches-from-above", 0); await ev(camFree); }
  // ---- beat C: the pillar hops ----
  { const p0 = pillars[0], t = tOf(p0) - p0.r - 1.7 - 1.6; await tp(railAt(t), 3500); await shot("03-pillar-hops", 200);
    const a = pillars[1], b = pillars[3], c = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), s = { x: dz / l, z: -dx / l };
    const y = a.y + a.h / 2;
    await ev(camHook(c.x + s.x * 11, y + 4.5, c.z + s.z * 11, c.x, y - 0.6, c.z)); await sleep(1800);
    await shot("03b-pillar-hops-side-catch-floor", 0); await ev(camFree); }
  // ---- beat C: the crystal lift, low and high ----
  { const low = lift.from.y - lift.h, wait = { x: lift.from.x - lf.x * (lift.d / 2 + 1.0), y: low, z: lift.from.z - lf.z * (lift.d / 2 + 1.0) };
    await tp(wait, 800);
    check(await waitFor(`Math.abs(${liftY} - ${lift.from.y}) < 0.02`, "lift down", 20), "the lift comes down");
    await sleep(300); await shot("04-crystal-lift-low", 0);
    const sideCam = (yy) => camHook(lift.from.x + lr.x * 9 - lf.x * 4, yy, lift.from.z + lr.z * 9 - lf.z * 4, lift.from.x + lf.x * 0.8, (low + lift.to.y) / 2, lift.from.z + lf.z * 0.8);
    await ev(sideCam(low + 4.2)); await sleep(600);
    check(await waitFor(`Math.abs(${liftY} - ${lift.from.y}) < 0.02`, "lift down (side)", 20), "low again"); await shot("04b-crystal-lift-low-side", 0);
    await ev(camFree);
    // ride it: onto the lift at its bottom stop, carried up to the upper ledge
    check(await waitFor(`Math.abs(${liftY} - ${lift.from.y}) < 0.02`, "lift down for the ride", 20), "down for the ride");
    await ev(`${D}.teleport(${lift.from.x + lf.x * 0.6}, ${lift.from.y + 0.05}, ${lift.from.z + lf.z * 0.6}); true`);
    const okUp = await waitFor(`Math.abs(${liftY} - ${lift.to.y}) < 0.02 && ${D}.pos().y > ${lift.to.y - 0.05}`, "carried up", 20);
    const me = await pos();
    check(okUp, `the lift carries her up to the upper ledge: her y ${me.y.toFixed(2)} (top ${lift.to.y})`);
    await sleep(200); await shot("05-crystal-lift-high-riding", 0);
    await ev(sideCam(lift.to.y + 1.5));
    await waitFor(`Math.abs(${liftY} - ${lift.to.y}) < 0.02`, "lift up (side)", 20); await shot("05b-crystal-lift-high-side", 0);
    await ev(camFree); }
  await sleep(1500);
  { const all = await ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length > 0, `0 shader links during play after the first play frame (${all.links.length} links in all)`); }
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length }; })()`)));
  // ---- the overview from above (fog off: after the shader count, turning the fog off recompiles every material) ----
  { const mid = railAt(cum[cum.length - 1] * 0.45);
    await tp(mid, 1500);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; sc.fogMode = 0; cam.upVector = new V(0.98, 0, -0.19).normalize(); cam.maxZ = 900; return true; })()`);
    await ev(camHook(-52, 310, 130, -52, 0, 130.01)); await sleep(3000); await shot("06-overview-top", 0);
    const bc = railAt(tOf(lane.to) + 10), gc = railAt(tOf(pillars[2]));
    const cx = (bc.x + gc.x) / 2 + 10, cz = (bc.z + gc.z) / 2 - 15;
    await ev(camHook(cx, 150, cz, cx, 0, cz + 0.01)); await sleep(3000); await shot("06b-beats-B-C-top", 0);
    await ev(camFree); }
  log("logs: " + logs.filter((l) => /rror|EXC|link|compile/i.test(l)).slice(0, 8).join(" | "));
  log(`exceptions: ${logs.filter((l) => l.startsWith("EXC")).length}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n" + logs.join("\n")); try { ws && ws.close(); } catch (e) {} chrome.kill(); }

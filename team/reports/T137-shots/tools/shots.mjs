// T137: Spoke 2 shots in the real game (headless Chrome, CDP) against the dev server; header from team/reports/T136d-shots/tools/shots.mjs.
//   hub at gate S2 (E) -> spoke 2 start -> drum 1 bounce (real: she drops onto it, it throws her up) -> the drum court -> the pond (bobbing and
//   drifting islands, a lantern) -> the spire climb (bounce pad, turntable: real ride on a pad) -> the key + end gate (walk into the key,
//   E at the gate) -> the hub at gate S2 with "Key 2 found!"; 0 shader links during play over the 3 loads (hub, spoke, hub); a top overview.
// node team/reports/T137-shots/tools/shots.mjs team/reports/T137-shots     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";
import { platformAt } from "../../../../src/logic/movers.js";

const outDir = process.argv[2] || ".";
const only = process.argv[3] || ""; // optional: a shot-name filter (quick reruns)
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t137-shots-" + port);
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
async function shot(name, wait = 300) { if (only && !name.includes(only)) return; await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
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
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// a tiny stick bot: walk to [x, z, tol] points in turn (camera-relative stick), hop the gate slabs (window.__hop)
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastJump = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const t = w[0], now = performance.now(), p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (t[2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    let jump = false; const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; }
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;
async function run(items, label, maxS = 60) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: done at ${r2(await pos())}`); return true; } }
  log(`${label}: NOT done, at ${r2(await pos())}`); fails++; return false;
}
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);

const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s2.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const drums = stage.pieces.filter((p) => p.drum), top = (p) => p.y + p.h / 2;
const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;
const side = (p, k) => ({ x: p.x + p.tz * k, z: p.z - p.tx * k }); // k m to the right of a rail point
async function tp(p, wait = 2500) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await sleep(wait); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  // ---- the hub at gate S2 -> spoke 2 ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&spawn=gate2&stats&gfx=high` });
  check(await waitFor(ready("candy"), "hub load", 120), "the hub loads at gate S2");
  await sleep(1500);
  await ev(BOT);
  { const g2 = (await des()).gates[1], u = { x: Math.sin(g2.yaw), z: Math.cos(g2.yaw) };
    await run([[g2.x - u.x * 0.55, g2.z - u.z * 0.55, 0.3]], "hub: into gate S2", 30);
    await sleep(400);
    check(await ev(`${D}.interactShown()`), "hub gate S2: the interact button shows");
    await key("KeyE"); }
  check(await waitFor(ready("candy-s2"), "spoke 2 load", 120), "gate S2 -> candy-s2 loaded");
  await sleep(2500);
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  await shot("01-start", 0);
  // ---- beat A: drum 1 (a real bounce: she drops onto it and it throws her up) ----
  { const d1 = drums[0], t1 = tOf(d1);
    await tp(railAt(t1 - 5), 2000);
    const q1 = railAt(t1), s1 = side(q1, 7.5);
    await ev(camHook(s1.x - q1.tx * 3, 2.6, s1.z - q1.tz * 3, d1.x + q1.tx * 1.2, 1.6, d1.z + q1.tz * 1.2)); await sleep(800);
    await ev(`${D}.teleport(${d1.x}, ${top(d1) + 0.6}, ${d1.z}); window.__peak = -1e9; window.__high = false; window.__pk = ${D}.scene().onBeforeRenderObservable.add(() => { const y = ${D}.pos().y; window.__peak = Math.max(window.__peak, y); if (y > ${top(d1) + 1.7}) window.__high = true; }); true`);
    await waitFor("window.__high", "high in the air", 5);
    await shot("02-bounce-drum-mid-air", 0);
    await sleep(900);
    let peak = await ev(`(() => { ${D}.scene().onBeforeRenderObservable.remove(window.__pk); return window.__peak; })()`);
    await ev(camFree);
    check(peak > top(d1) + 2.0, `drum 1 throws her up: peak ${peak.toFixed(2)} over the drum top ${top(d1).toFixed(2)} (bounce ${d1.bounce} m)`);
    // the court from the side: drum 2, the plinth, drums 3 / 4, the big wall, the ledge
    const c = json.court, f = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) }, rr = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
    const mid = { x: c.x + f.x * 6.5, z: c.z + f.z * 6.5 };
    await tp({ x: c.x - f.x * 2, y: c.y, z: c.z - f.z * 2 }, 2500);
    await shot("03a-drum-court-follow", 0);
    await ev(camHook(mid.x + rr.x * 13 - f.x * 6, c.y + 6.5, mid.z + rr.z * 13 - f.z * 6, mid.x - rr.x * 1, c.y + 2.2, mid.z - rr.z * 1)); await sleep(2000);
    await shot("03-drum-chain", 0);
    // she bounces on drum 3 (on the plinth), shot from the side
    const d3 = drums.find((d) => d.choice === "wall");
    await ev(`${D}.teleport(${d3.x}, ${top(d3) + 0.4}, ${d3.z}); true`); await sleep(380);
    await shot("03b-drum-3-bounce-side", 0);
    await ev(camFree); }
  // ---- beat B: the pond ----
  { const isl = stage.pieces.filter((p) => p.mallow === "island"), drift = stage.movers.filter((m) => m.drifting);
    const i1 = isl[0], t = tOf(i1);
    await tp(railAt(t - i1.r - 9.5), 3000);
    await shot("04-pond-bobbing-islands", 0);
    const i2 = isl[1], d0 = drift[0], t2 = tOf(i2);
    await tp({ x: i2.x, y: top(i2), z: i2.z }, 3000);
    await shot("05-pond-drifting-islands-follow", 0);
    const mA = railAt(tOf(drift[2].from)), sA = side(mA, 15);
    await ev(camHook(sA.x - mA.tx * 6, 7.5, sA.z - mA.tz * 6, mA.x, -0.4, mA.z)); await sleep(2200);
    await shot("05b-pond-drifting-islands-side", 0);
    // a lantern close up
    const L = json.pond.islands[0], lp = L.post;
    await ev(camFree);
    await tp({ x: i1.x, y: top(i1), z: i1.z }, 2000);
    const dl = { x: lp.x - i1.x, z: lp.z - i1.z }, dd = Math.hypot(dl.x, dl.z), ux = dl.x / dd, uz = dl.z / dd;
    await ev(camHook(lp.x + ux * 3.2 + uz * 2.4, 2.3, lp.z + uz * 3.2 - ux * 2.4, lp.x - ux * 1.5, 0.9, lp.z - uz * 1.5)); await sleep(1800);
    await shot("06-jelly-lantern", 0);
    await ev(camFree);
    await tp({ x: isl[2].x, y: top(isl[2]), z: isl[2].z }, 2500); await shot("06b-lantern-island-3", 0);
    void t2; void d0; }
  // ---- beat C: the climb ----
  { const pil = stage.pieces.filter((p) => p.mallow === "pillar"), pad = drums.find((d) => d.pad), tt = stage.movers.filter((m) => m.orbit), T = json.climb.turntable;
    const g1 = stage.pieces.find((p) => p.mallow === "gumdrop");
    await tp(railAt(tOf(g1) - 6), 3000); await shot("07-spire-meadow-gumdrops", 0);
    await tp({ x: pil[0].x, y: top(pil[0]), z: pil[0].z }, 2500); await shot("07b-pillar-1-bounce-pad", 0);
    // side view of the climb: the pad, pillar 2, the turntable
    const S = json.spire, cx = (pil[0].x + T.x) / 2, cz = (pil[0].z + T.z) / 2, ox = cx - S.x, oz = cz - S.z, ol = Math.hypot(ox, oz);
    await ev(camHook(cx + (ox / ol) * 15, 12, cz + (oz / ol) * 15, cx, 6.5, cz)); await sleep(2200);
    await shot("08-spire-climb-pad-turntable", 0);
    await ev(camFree);
    // the bounce pad in the game: she drops onto it and lands on pillar 2
    await ev(`${D}.teleport(${pad.x}, ${top(pad) + 0.5}, ${pad.z}); true`);
    let peak = -Infinity; for (let k = 0; k < 50; k++) { peak = Math.max(peak, (await pos()).y); await sleep(25); }
    check(peak > top(pad) + 3.0, `the bounce pad throws her up: peak ${peak.toFixed(2)} (pad top ${top(pad).toFixed(2)})`);
    // the turntable: onto a pad near pillar 2, it carries her round
    const idx = stage.movers.indexOf(tt[0]);
    const near = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${idx}"); return !!n && Math.hypot(n.position.x - ${T.A.x}, n.position.z - ${T.A.z}) < 0.5; })()`;
    await tp({ x: pil[1].x, y: top(pil[1]), z: pil[1].z }, 800);
    check(await waitFor(near, "pad at the dock", 20), "a turntable pad comes round to pillar 2");
    const pp = await ev(`(() => { const n = ${D}.scene().getTransformNodeByName("mover-${idx}"); return { x: n.position.x, y: n.position.y, z: n.position.z }; })()`);
    await ev(`${D}.teleport(${pp.x}, ${pp.y + 0.05}, ${pp.z}); true`);
    await sleep(1500); await shot("09-turntable-ride", 0);
    const padAt = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${idx}"), p = ${D}.pos(); return { x: p.x, y: p.y, z: p.z, px: n.position.x, pz: n.position.z }; })()`;
    const a = await ev(padAt); await sleep(2500); const b = await ev(padAt);
    const onPad = (q) => Math.hypot(q.x - q.px, q.z - q.pz) < 0.9 && Math.abs(q.y - T.top) < 0.1;
    check(onPad(a) && onPad(b) && Math.hypot(b.px - a.px, b.pz - a.pz) > 1.0, `the turntable carries her round (on the pad while it moves ${Math.hypot(b.px - a.px, b.pz - a.pz).toFixed(2)} m): ${r2(a)} -> ${r2(b)}`);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; return true; })()`);
    const ox2 = T.x - S.x, oz2 = T.z - S.z, ol2 = Math.hypot(ox2, oz2);
    await ev(camHook(T.x + (ox2 / ol2) * 9, T.top + 4.5, T.z + (oz2 / ol2) * 9, T.x, T.top - 0.5, T.z)); await sleep(600);
    await shot("09b-turntable-ride-side", 0);
    await ev(camFree); }
  // ---- the key + end gate, then back to the hub ----
  { const goal = stage.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) }, spot = keySpot(goal, json.key);
    await tp({ x: goal.x - gf.x * 9.2, y: goal.y, z: goal.z - gf.z * 9.2 }, 3000);
    await shot("10-key-end-gate", 0);
    await ev(`window.__hop = ${JSON.stringify({ x: goal.x, y: goal.y, z: goal.z })}; true`);
    await run([[spot.x, spot.z, 0.4]], "to the key", 20);
    await sleep(500);
    check((await des()).key.got === true, "key 2 picked up");
    await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.6]], "to the end gate", 30);
    await ev("window.__wp = []; window.__hop = null; true"); // the stick lets go (she must not walk on in the hub)
    await sleep(500);
    check(await ev(`${D}.interactShown()`), "the end gate button shows");
    await key("KeyE");
    check(await waitFor(ready("candy"), "hub load after spoke 2", 120), "spoke 2 end gate -> the hub");
    await waitFor(`${D}.dessert().bannerOn`, "banner", 8);
    const d = await des(), p = await pos(), sp = (await ev(`${D}.hub()`)).spawns.gate2;
    check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6 && Math.abs(p.y - sp.y) < 0.6, `back in the hub at gate S2's spawn: ${r2(p)} vs ${r2(sp)}`);
    check(d.bannerOn && d.banner === "Key 2 found!", `banner "${d.banner}"`);
    check(d.keys[1] === true, `key 2 saved ${JSON.stringify(d.keys)}`);
    await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) el.style.visibility = ''; return true; })()`);
    await shot("11-hub-banner-key2-found", 300); }
  await sleep(1500);
  { const all = await linkState();
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length >= 3, `0 shader links during play after the first play frame over ${all.segs.length} loads (${all.links.length} links in all)`); }
  // ---- the overview from above (back in the spoke; fog off, after the shader count) ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s2&stats&gfx=high` });
  check(await waitFor(ready("candy-s2"), "spoke 2 reload", 120), "spoke 2 reloads");
  await sleep(1500);
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length }; })()`)));
  { const xs = RAIL.map((p) => p[0]), zs = RAIL.map((p) => p[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    await tp(railAt(cum[cum.length - 1] * 0.5), 1500);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; sc.fogMode = 0; cam.upVector = new V(0, 0, 1); cam.maxZ = 900; return true; })()`);
    for (const t of [0.15, 0.5, 0.85]) { await tp(railAt(cum[cum.length - 1] * t), 1200); } // stream every cell in
    // beats B + C from above (the cells within 130 m of her are built: she stands by the far shore)
    const pond = stage.pieces.filter((p) => p.mallow === "island"), S = json.spire, bx = (pond[0].x + S.x) / 2, bz = (pond[0].z + S.z) / 2;
    await tp(railAt(tOf(pond[2]) + 20), 2500);
    await ev(camHook(bx, 190, bz, bx, 0, bz + 0.01)); await sleep(3500); await shot("12-overview-top-beats-B-C", 0);
    void cx; void cz;
    await ev(camFree); }
  log("logs: " + logs.filter((l) => /rror|EXC|link|compile/i.test(l)).slice(0, 8).join(" | "));
  log(`exceptions: ${logs.filter((l) => l.startsWith("EXC")).length}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n" + logs.join("\n")); try { ws && ws.close(); } catch (e) {} chrome.kill(); }

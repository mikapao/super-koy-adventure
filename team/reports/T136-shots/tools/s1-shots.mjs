// T136: Spoke 1 Caramel Riverbank through the real game in headless Chrome (CDP) against the dev server (PORT, default 5180), phone size
// 2000 x 923. A stick bot (window.skaGame.debug.setBotInput, ?stats) plays it end to end:
//   hub gate S1 (E) -> spoke 1 start -> bank path -> jetty -> raft 1 -> sandbar -> raft 2 -> landing -> macaron stones (jumps) -> far bank
//   (CP1 saved) -> canal -> floodgate dam -> debris lane -> sharp turn -> grotto ledges (a jump per step) -> overlook -> key -> end gate (hop
//   onto the slabs, E) -> the hub at gate S1 with "Key 1 found!".
// The waypoints and the jump / wait spots come from the stage file (assembled here in Node with the game's own code). Shots are taken on
// the way; the overview is a high free camera with the fog off. Shader links are counted per load (T49 inst.js): links during play must be 0
// (the hub, the spoke after the hub -> spoke swap, the hub again after the spoke -> hub swap).
// node s1-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t136-chrome-" + port);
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
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// The stick bot. Items: [x, z, tol] = walk there; { jump: [x, z, tol] } = walk there, press jump, go on; { wait: "js expr" } = stand until it
// is true; { hop: goal } = hop onto the stone gate's slabs when near it (T135); { shot: name } = stand (the script takes the shot and shifts it).
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastJump = 0; const fns = new Map();
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const it = w[0], now = performance.now();
    if (it.wait) { let f = fns.get(it.wait); if (!f) { f = new Function("g", "return (" + it.wait + ")"); fns.set(it.wait, f); } if (f(g)) w.shift(); return { ...inp, x: 0, y: 0 }; }
    if (it.shot) { window.__shotReady = it.shot; return { ...inp, x: 0, y: 0 }; }
    const t = it.jump || it, p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    let jump = false;
    if (d < (t[2] || 0.3)) { w.shift(); if (it.jump) { jump = true; lastJump = now; } else return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; }
    // the ledges: a block whose top is a step up 0.5 m ahead -> jump (window.__blocks = [[x, z, w, d, yaw, top], ...])
    if (window.__blocks && now - lastJump > 450) for (const [bx, bz, bw, bd, by, top] of window.__blocks) {
      const ax = p.x + dx * 0.55 - bx, az = p.z + dz * 0.55 - bz, c = Math.cos(by), s = Math.sin(by);
      if (Math.abs(ax * c - az * s) <= bw / 2 && Math.abs(ax * s + az * c) <= bd / 2 && top > p.y + 0.15 && top < p.y + 1.05) { jump = true; lastJump = now; break; }
    }
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;
async function run(items, label, maxS = 120) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false; window.__shotReady = null;`);
  for (let i = 0; i < maxS * 10; i++) {
    await sleep(100);
    const st = await ev(`({ done: window.__wpDone, shot: window.__shotReady, left: window.__wp.length })`);
    if (st.shot) { await sleep(1400); await shot(st.shot, 0); await ev(`window.__shotReady = null; window.__wp.shift(); true`); continue; }
    if (st.done) { log(`${label}: done at ${r2(await pos())}`); return true; }
  }
  log(`${label}: NOT done, at ${r2(await pos())}, ${JSON.stringify((await ev("window.__wp")).slice(0, 3))}`);
  fails++;
  return false;
}
function shaderReport(label, all) {
  let bad = 0;
  for (const s of all.segs) {
    const n = all.links.filter((l) => l.frame > s.start && l.frame < s.end);
    bad += n.length;
    log(`  ${label} play segment ${s.stage} frames ${s.start}..${s.end >= 1e12 ? "now" : s.end}: ${n.length} shader links${n.length ? " " + JSON.stringify(n.map((l) => l.defs.slice(0, 120))) : ""}`);
  }
  check(bad === 0 && all.segs.length > 0, `${label}: 0 shader links during play over ${all.segs.length} loads (${all.links.length} links in all)`);
}
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);

// ---- the route, from the stage file ----
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s1.json", import.meta.url), "utf8"));
const st = assembleStage(json);
const RAIL = st.rail.map((p) => [p.x, p.y, p.z]);
const tOf = (p) => closestOnRail(RAIL, p).t;
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], f = Math.max(0, Math.min(1, (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / (cum[i] - cum[i - 1] || 1), tz: (b[2] - a[2]) / (cum[i] - cum[i - 1] || 1) }; };
const W = (t, tol = 0.6) => { const p = railAt(t); return [+p.x.toFixed(3), +p.z.toFixed(3), tol]; };
const along = (from, to) => { const out = []; for (let t = from; t < to; t += 2) out.push(W(t)); out.push(W(to, 0.5)); return out; };
const [m0, m1] = st.movers;
const near = (i, end, d) => `(() => { const n = g.scene().getTransformNodeByName("mover-${i}"); return !!n && Math.hypot(n.position.x - ${d[end].x}, n.position.z - ${d[end].z}) < 0.12; })()`;
const fwd0 = { x: (m0.to.x - m0.from.x), z: (m0.to.z - m0.from.z) }; { const l = Math.hypot(fwd0.x, fwd0.z); fwd0.x /= l; fwd0.z /= l; }
const tRaft0 = tOf(m0.from) - m0.d / 2, tRaft1 = tOf(m1.from) - m1.d / 2; // the jetty tip / the sandbar's far end
const tLand0 = tOf(m0.to) + m0.d / 2, tLand1 = tOf(m1.to) + m1.d / 2;     // the sandbar's start / the landing
const raft = (i, m, tNear, tFar) => [
  W(tNear - 1.0, 0.35), { wait: near(i, "from", m) }, // at the dock, until the raft lies at it
  [+(m.from.x - fwd0.x * 1.2).toFixed(3), +(m.from.z - fwd0.z * 1.2).toFixed(3), 0.35], // onto it
  { wait: near(i, "to", m) }, // ride across
  W(tFar + 1.2, 0.4),
];
const discs = st.pieces.filter((p) => p.type === "disc");
const tLanding = tLand1, tStones = discs.map((d) => ({ d, t: tOf(d) }));
const stoneItems = [];
{ let prev = railAt(tLanding + 4.0); // past the bend, on the landing
  const lastT = tOf(discs[discs.length - 1]) + discs[discs.length - 1].r + 3.4; // well onto the far bank: she keeps going through the jump
  const targets = [...tStones.map(({ d }) => ({ x: d.x, z: d.z, r: d.r })), { ...railAt(lastT), r: 99 }];
  stoneItems.push(W(tOf(discs[0]) - discs[0].r - 2.4, 0.3));
  prev = railAt(tOf(discs[0]) - discs[0].r - 2.4);
  for (const q of targets) {
    const dx = q.x - prev.x, dz = q.z - prev.z, L = Math.hypot(dx, dz);
    const edgeT = q.r === 99 ? L - 3.4 : L - q.r - 1.2; // the near edge of the gap (the far edge of the ground she stands on)
    const jx = prev.x + (dx / L) * (edgeT - 0.3), jz = prev.z + (dz / L) * (edgeT - 0.3);
    stoneItems.push({ jump: [+jx.toFixed(3), +jz.toFixed(3), 0.3] }, [+q.x.toFixed(3), +q.z.toFixed(3), q.r === 99 ? 0.5 : 0.35]);
    prev = q;
  }
}
const stairs = st.pieces.filter((p) => p.stair);
const goal = st.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
const spot = keySpot(goal, json.key);
const cp = st.checkpoints[0], tCp = tOf(cp);
// rail waypoints with a jump just before each ledge block's front face
function climb(t0, t1) { // rail waypoints; the bot jumps by itself at each ledge face (window.__blocks)
  const items = [];
  for (let t = t0; t < t1; t += 1.5) items.push(W(t, 0.7));
  items.push(W(t1, 0.5));
  return items;
}
const BLOCKS = stairs.map((b) => [b.x, b.z, b.w, b.d, b.yaw, b.y + b.h / 2]);
const tStairs0 = tOf(stairs[0]) - 8, tEnd = tOf(spot) - 4.2;
const M = (d) => d * (cum[cum.length - 1] / 392); // map metres -> rail metres

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 2000, height: 923, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  await waitFor(ready("candy"), "hub load", 120);
  await ev("localStorage.removeItem('superKoyAdventure.progress'); true");
  await ev(BOT);
  // ---- the hub: gate S1 -> spoke 1 ----
  const sp1 = (await ev(`${D}.hub()`)).spawns.gate1, g1 = (await des()).gates[0];
  await ev(`${D}.teleport(${sp1.x}, ${sp1.y + 0.4}, ${sp1.z})`); await sleep(800);
  const u = { x: Math.sin(g1.yaw), z: Math.cos(g1.yaw) };
  await run([[g1.x - u.x * 0.55, g1.z - u.z * 0.55, 0.25]], "hub: into gate S1", 30);
  await sleep(300);
  check(await ev(`${D}.interactShown()`), "hub gate S1: the interact button shows");
  await key("KeyE");
  check(await waitFor(ready("candy-s1"), "spoke 1 load", 120), "gate S1 -> candy-s1 loaded (no story)");
  const p0 = await pos();
  check(Math.hypot(p0.x - st.spawn.x, p0.z - st.spawn.z) < 0.6, `spoke 1 start ${r2(p0)}`);
  const look = await ev(`(() => { const s = ${D}.scene(); return { sky: !!s.getMeshByName("spoke-sky"), mats: ["matSpokeSky", "matSpokeOpaque", "matSpokeGlaze"].filter((n) => !!s.getMaterialByName(n)), cells: s.meshes.filter((m) => m.name.startsWith("spoke-decor")).length, edging: s.meshes.filter((m) => /e$/.test(m.name) && m.name.startsWith("piece")).length }; })()`);
  check(look.sky && look.mats.length === 3 && look.cells > 0, `spoke look: sky dome, 3 materials, ${look.cells} decor meshes ${JSON.stringify(look)}`);
  await ev(BOT);
  await ev(`window.__blocks = ${JSON.stringify(BLOCKS)}; true`);
  await sleep(1500); await shot("01-start");
  // ---- beat A: the bank path, the rafts, the stones, the far bank (CP1) ----
  await run([...along(2, M(88)), { shot: "02-river-rafts" }, ...along(M(88), tRaft0 - 1.0).slice(1)], "bank path -> the jetty", 120);
  await run([...raft(0, m0, tRaft0, tLand0), ...along(tLand0 + 1.6, tRaft1 - 1.2), ...raft(1, m1, tRaft1, tLand1)], "the 2 rafts", 120);
  const pR = await pos();
  check(tOf(pR) > tLand1 - 0.5 && pR.y > -0.7, `across the river on the rafts: ${r2(pR)}`);
  await run([W(tLand1 + 2.5, 0.4), { shot: "03-stepping-stones" }, ...stoneItems], "the macaron stones", 60);
  await sleep(500);
  const pS = await pos();
  check(tOf(pS) > tOf(discs[discs.length - 1]) && pS.y > -0.7, `over the stones (no fall): ${r2(pS)}`);
  if (!(pS.y > -0.7)) throw new Error("fell at the stones");
  await run([...along(tOf(pS) + 1, tCp)], "up the far bank to CP1", 60);
  await sleep(400);
  const c = (await des()).checkpoint;
  check(c && c.stage === "candy-s1" && c.index === 0, `CP1 saved for Continue ${JSON.stringify(c)}`);
  // ---- beat B: canal, dam, debris lane ----
  await run([...along(tCp + 1, M(192)), { shot: "04-floodgate-dam" }, ...along(M(192), M(244)).slice(1), { shot: "05-debris-lane" }, ...along(M(244), M(266)).slice(1)], "canal, dam, debris lane", 120);
  // ---- beat C: the grotto ----
  await run([...along(M(266), M(271)), { shot: "06-grotto-turn" }, ...climb(M(271), M(286)), { shot: "07-ledge-flight" }, ...climb(M(286), M(343)), { shot: "08-waterfall-overlook" }, ...climb(M(343), tEnd)], "the grotto climb", 180);
  const pT = await pos();
  check(pT.y > 10.4, `on the grotto top: ${r2(pT)}`);
  await sleep(600);
  await waitFor(`(() => { const m = ${D}.scene().getMeshByName("dessert-key"), c = ${D}.camera(); const v = Math.atan2(c.lx - c.x, c.lz - c.z); return Math.abs(Math.sin(m.rotation.y - v)) < 0.15; })()`, "key face", 10);
  await shot("09-key-end-gate", 0);
  await run([[spot.x, spot.z, 0.4]], "to the key", 20);
  await sleep(200);
  check((await des()).key.got === true, "key 1 picked up");
  await ev(`window.__hop = ${JSON.stringify(goal)}`);
  await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.35]], "to the end gate", 30);
  await ev(`window.__hop = null`);
  await sleep(300);
  check(await ev(`${D}.interactShown()`), "the end gate button shows");
  await key("KeyE");
  check(await waitFor(ready("candy"), "hub load after spoke 1", 120), "spoke 1 end gate -> the hub");
  await waitFor(`${D}.dessert().bannerOn`, "banner", 8); // it shows once the fade-in is done
  const d = await des(), p = await pos(), sp = (await ev(`${D}.hub()`)).spawns.gate1;
  check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6 && Math.abs(p.y - sp.y) < 0.6, `back in the hub at gate S1's spawn: ${r2(p)} vs ${r2(sp)}`);
  check(d.bannerOn && d.banner === "Key 1 found!", `banner "${d.banner}"`);
  check(d.keys[0] === true, `key 1 saved ${JSON.stringify(d.keys)}`);
  await ev(`${D}.camYaw(${(Math.atan2(-Math.sin(sp.yaw), -Math.cos(sp.yaw)) * 180) / Math.PI + 180})`);
  await shot("11-hub-banner-key1-found");
  await sleep(2500);
  shaderReport("hub -> spoke 1 -> hub", await linkState());
  // ---- the free-camera shots (after the shader count: turning the fog off for the overview recompiles every material) ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s1&stats&gfx=high` });
  check(await waitFor(ready("candy-s1"), "spoke 1 direct load", 120), "spoke 1 loads directly for the free-camera shots");
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  { const mid = railAt(cum[cum.length - 1] * 0.45);
    await ev(`${D}.teleport(${mid.x}, ${mid.y + 0.3}, ${mid.z}); true`); await sleep(1500);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; window.__fog = sc.fogMode; sc.fogMode = 0; window.__up = cam.upVector.clone();
      cam.upVector = new V(0.98, 0, -0.19).normalize(); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(-52, 310, 130); cam.setTarget(new V(-52, 0, 130.01)); cam.maxZ = 900; }); return true; })()`);
    await sleep(2500); await shot("10-overview-top", 0);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; sc.onBeforeRenderObservable.remove(window.__hi); sc.fogMode = window.__fog; cam.upVector = window.__up; cam.maxZ = 200; return true; })()`);
    // the waterfall seen from the overlook (free camera at her eye height over the overlook's middle)
    const ov = railAt(M(346)), o0 = railAt(M(338)), wf = { x: o0.x + o0.tx * 13 + o0.tz * 15, z: o0.z + o0.tz * 13 - o0.tx * 15 }; // riverbank.js: the fall
    await ev(`${D}.teleport(${ov.x}, ${ov.y + 0.3}, ${ov.z}); true`); await sleep(1200);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${ov.x - ov.tx * 6 + ov.tz * 2}, ${ov.y + 3.2}, ${ov.z - ov.tz * 6 - ov.tx * 2}); cam.setTarget(new V(${wf.x}, ${ov.y + 1}, ${wf.z})); }); return true; })()`);
    await sleep(1800); await shot("08b-waterfall-from-the-overlook", 0);
    await ev(`(() => { const sc = ${D}.scene(); sc.onBeforeRenderObservable.remove(window.__hi); return true; })()`);
  }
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

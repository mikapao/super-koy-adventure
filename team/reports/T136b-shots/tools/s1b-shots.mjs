// T136b: Spoke 1 Caramel Riverbank with the three-leg raft relay, through the real game in headless Chrome (CDP) against the dev server
// (PORT, default 5180), phone size 2000 x 923 (copied from team/reports/T136-shots/tools/s1-shots.mjs; the river part is new). A stick bot
// (window.skaGame.debug.setBotInput, ?stats) plays it end to end:
//   hub gate S1 (E) -> spoke 1 start -> bank path -> jetty -> leg 1 raft -> macaron island -> leg 2: raft A (waits for it to dock), raft B
//   (steps over when B is alongside; jumps a candy log about to reach her) -> leg 3: the soggy raft (the first time she STAYS on it: it
//   wobbles, sinks with her, she comes back on the island = the last safe spot; the second time she goes straight on) -> stones -> far bank
//   (CP1 saved) -> canal -> dam -> debris lane -> grotto ledges -> key -> end gate -> the hub at gate S1 with "Key 1 found!".
// The relay targets follow the rafts' own nodes (mover-<i>) every frame. Shots on the way (a 5-frame burst of the A -> B hop) and a high
// top view of the new river with the fog off. Shader links are counted per load (T49 inst.js): links during play must be 0.
// node s1-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t136b-chrome-" + port);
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
const BOT = `(() => { const g = window.skaGame.debug;
  // T136b: freeze / thaw the game (the engine's render loops: the game steps inside them) for exact frames
  window.__freeze = () => { const e = g.scene().getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); };
  window.__thaw = () => { const e = g.scene().getEngine(); for (const f of window.__loops || []) e.runRenderLoop(f); window.__loops = null; }; window.__wp = []; window.__wpDone = true; let lastJump = 0; const fns = new Map();
  g.setBotInput((inp) => { const w = window.__wp;
    { const q = g.pos(); if (q.y < -1.3 && !window.__inFall) { window.__inFall = true; (window.__falls = window.__falls || []).push([+q.x.toFixed(1), +q.z.toFixed(1), JSON.stringify(w[0] || null).slice(0, 50)]); } else if (q.y > -0.8) window.__inFall = false; } // T136b: falls, for the log
    if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const it = w[0], now = performance.now();
    if (it.wait) { let f = fns.get(it.wait); if (!f) { f = new Function("g", "return (" + it.wait + ")"); fns.set(it.wait, f); } if (f(g)) w.shift(); return { ...inp, x: 0, y: 0 }; }
    if (it.shot) { if (it.freeze && !window.__loops) window.__freeze(); window.__shotReady = it.shot + (it.now ? "|now" : ""); return { ...inp, x: 0, y: 0 }; }
    if (it.burst) { window.__burst = it.burst; w.shift(); return { ...inp }; }
    let t = it.jump || it;
    if (it.ride !== undefined) { // T136b: follow a raft node (offset f along / r right of the path), until the condition holds
      const n = g.scene().getTransformNodeByName("mover-" + it.ride), R = window.__R;
      t = [n.position.x + R.fw.x * it.f + R.rt.x * it.r, n.position.z + R.fw.z * it.f + R.rt.z * it.r, 0.15];
      let f = fns.get(it.until); if (!f) { f = new Function("g", "return (" + it.until + ")"); fns.set(it.until, f); }
      if (f(g)) { w.shift(); if (it.burstAfter) window.__burst = it.burstAfter; return { ...inp, x: 0, y: 0 }; }
    }
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    let jump = false;
    if (it.ride !== undefined) { if (d < 0.15) return { ...inp, x: 0, y: 0 }; }
    else if (d < (t[2] || 0.3)) { w.shift(); if (it.jump) { jump = true; lastJump = now; } else return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    const k = it.ride !== undefined ? Math.min(1, d / 0.6) * (it.slow || 1) : 1; // (slow: a slower walk for the frame sequence)
    // T136b: a candy log about to reach her: jump it (window.__logs = node indices; the logs drift toward +r)
    if (window.__logs && now - lastJump > 500) { const R = window.__R, me = window.__rf(p);
      for (const i of window.__logs) { const n = g.scene().getTransformNodeByName("mover-" + i), q = window.__rf(n.position);
        if (n.position.y > p.y + 0.15 && Math.abs(me.f - q.f) < 1.6 && me.r - q.r > 0 && me.r - q.r < 1.16 && Math.abs(p.y - (-0.6)) < 0.05) { jump = true; lastJump = now; window.__logJumps = (window.__logJumps || 0) + 1; } } }
    const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; }
    // the ledges: a block whose top is a step up 0.5 m ahead -> jump (window.__blocks = [[x, z, w, d, yaw, top], ...])
    if (window.__blocks && now - lastJump > 450) for (const [bx, bz, bw, bd, by, top] of window.__blocks) {
      const ax = p.x + dx * 0.55 - bx, az = p.z + dz * 0.55 - bz, c = Math.cos(by), s = Math.sin(by);
      if (Math.abs(ax * c - az * s) <= bw / 2 && Math.abs(ax * s + az * c) <= bd / 2 && top > p.y + 0.15 && top < p.y + 1.05) { jump = true; lastJump = now; break; }
    }
    return { ...inp, y: (dx * fx + dz * fz) * k, x: (dx * fz - dz * fx) * k, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;
async function run(items, label, maxS = 120) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false; window.__shotReady = null;`);
  for (let i = 0; i < maxS * 10; i++) {
    await sleep(100);
    const st = await ev(`({ done: window.__wpDone, shot: window.__shotReady, burst: window.__burst, left: window.__wp.length })`);
    if (st.burst) { // T136b: a frame sequence: frozen, shot, one rendered frame on (about 0.25 s of game time in headless Chrome), frozen, ...
      await ev(`window.__burst = null; true`);
      for (let k = 0; k < 6; k++) {
        await ev(`window.__freeze(); true`); await shot(`${st.burst}-${k + 1}`, 0); await ev(`window.__thaw(); true`);
        await ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`);
      }
      continue;
    }
    if (st.shot) { const [name, now] = st.shot.split("|"); if (!now) await sleep(1400); await shot(name, 0); await ev(`window.__thaw(); window.__shotReady = null; window.__wp.shift(); true`); continue; }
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
const m0 = st.movers[0]; // the leg 1 raft (mover-0); then A, B, the soggy raft, the 4 logs (mover-1 .. mover-7)
const IDX = { A: st.movers.findIndex((m) => m.relay === "A"), B: st.movers.findIndex((m) => m.relay === "B"), S: st.movers.findIndex((m) => m.relay === "soggy") };
const LOGS = st.movers.map((m, i) => (m.relay === "log" ? i : -1)).filter((i) => i >= 0);
const [mA, mB, mS] = [IDX.A, IDX.B, IDX.S].map((i) => st.movers[i]);
const near = (i, end, d) => `(() => { const n = g.scene().getTransformNodeByName("mover-${i}"); return !!n && Math.hypot(n.position.x - ${d[end].x}, n.position.z - ${d[end].z}) < 0.12; })()`;
const fwd0 = { x: (m0.to.x - m0.from.x), z: (m0.to.z - m0.from.z) }; { const l = Math.hypot(fwd0.x, fwd0.z); fwd0.x /= l; fwd0.z /= l; }
const tRaft0 = tOf(m0.from) - m0.d / 2, tLand0 = tOf(m0.to) + m0.d / 2; // the jetty tip / the raft's far end (the island 0.8 m on)
// the relay frame: f along the path from the island's far edge, r to the right (downstream)
const I = json.island, fw = { x: Math.sin(mA.yaw), z: Math.cos(mA.yaw) }, rt = { x: Math.cos(mA.yaw), z: -Math.sin(mA.yaw) };
const O = { x: I.x + fw.x * I.r, z: I.z + fw.z * I.r };
const fromF = (f, r) => [+(O.x + fw.x * f + rt.x * r).toFixed(3), +(O.z + fw.z * f + rt.z * r).toFixed(3)];
const RELAY_JS = `window.__R = ${JSON.stringify({ fw, rt, O })}; window.__rf = (p) => { const R = window.__R, dx = p.x - R.O.x, dz = p.z - R.O.z; return { f: dx * R.fw.x + dz * R.fw.z, r: dx * R.rt.x + dz * R.rt.z }; }; window.__logs = ${JSON.stringify(LOGS)}; true`;
const node = (i) => `g.scene().getTransformNodeByName("mover-${i}")`;
const onRaft = (i) => `(() => { const n = ${node(i)}, p = g.pos(), a = window.__rf(p), b = window.__rf(n.position), m = ${JSON.stringify({ w: 0, d: 0 })}; return Math.abs(a.f - b.f) < ${1.4} && Math.abs(a.r - b.r) < 1.2 && Math.abs(p.y - n.position.y) < 0.12; })()`;
const docked = (i, m) => `(() => { const n = ${node(i)}; return Math.hypot(n.position.x - ${m.from.x}, n.position.z - ${m.from.z}) < 0.05; })()`;
const alongside = `(() => { const a = window.__rf(${node(IDX.A)}.position), b = window.__rf(${node(IDX.B)}.position); return Math.abs(a.f - b.f) <= 2.6; })()`;
const arrives = (i, m) => `(() => { const d = ${docked(i, m)}, ok = d && window.__prevDock === false; window.__prevDock = d; return ok; })()`; // the moment it docks
const closing = `(() => { const a = window.__rf(${node(IDX.A)}.position), b = window.__rf(${node(IDX.B)}.position); return Math.abs(a.f - b.f) <= 3.6; })()`;
const soggyUp = `(() => { const n = ${node(IDX.S)}; return Math.abs(n.position.y - (${mS.from.y})) < 0.01 && n.rotation.x === 0; })()`;
const soggyShakes = `(() => { const n = ${node(IDX.S)}; return n.position.y < ${mS.from.y - 0.03} && n.position.y > ${mS.from.y - 0.08}; })()`; // half-way through the wobble (soggy-dark), not sinking yet
const soggySinking = `(() => { const n = ${node(IDX.S)}; return n.position.y < ${mS.from.y - 0.35}; })()`; // under the caramel line, she is still on it
const soggyUnder = `(() => { const n = ${node(IDX.S)}; return n.position.y < ${mS.from.y - 1.5}; })()`;
const relayLeg = (stay) => [
  [...fromF(-1.2, -1.9), 0.3], { wait: `window.__prevDock = ${docked(IDX.A, mA)}, true` }, { wait: arrives(IDX.A, mA) }, // the island, by lane A, until A has just docked
  { ride: IDX.A, f: 0, r: 0.6, until: onRaft(IDX.A) },                             // onto A
  { ride: IDX.A, f: 0, r: 0.9, until: `${onRaft(IDX.A)} && ${closing}`, burstAfter: stay ? "04-hop-A-to-B" : null }, // ride A; B is coming (the frame sequence starts)
  { ride: IDX.A, f: 0, r: 0.9, until: `${onRaft(IDX.A)} && ${alongside}` },       // ride A until B is alongside
  { ride: IDX.B, f: 0, r: -0.2, until: onRaft(IDX.B) },                            // step over onto B
  { ride: IDX.B, f: 1.2, r: -0.6, until: `${onRaft(IDX.B)} && ${docked(IDX.B, mB)} && ${soggyUp}` }, // ride B to the soggy raft's dock
  { ride: IDX.S, f: 0, r: -0.4, until: onRaft(IDX.S) },                            // onto the soggy raft
];
const discs = st.pieces.filter((p) => p.type === "disc" && p.r < 3);
const stoneItems = [];
{ const s0 = { x: mS.from.x + fw.x * 0.6, z: mS.from.z + fw.z * 0.6 };
  let prev = { ...s0, r: mS.d / 2 - 0.6 };
  const lastT = tOf(discs[discs.length - 1]) + discs[discs.length - 1].r + 3.4; // well onto the far bank: she keeps going through the jump
  const targets = [...discs.map((d) => ({ x: d.x, z: d.z, r: d.r })), { ...railAt(lastT), r: 99 }];
  stoneItems.push([+s0.x.toFixed(3), +s0.z.toFixed(3), 0.35]);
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
const M = (d) => (d + (d > 128 ? 3 : 0)) * (cum[cum.length - 1] / 395); // T136 map metres -> rail metres (T136b: the river beat is 3 m longer)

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
  await sleep(1500); await shot("run-01-start");
  // ---- beat A: the bank path, the raft relay, the stones, the far bank (CP1) ----
  await ev(RELAY_JS);
  await run([...along(2, tRaft0 - 1.0)], "bank path -> the jetty", 120);
  await run([{ wait: `(() => { const n = ${node(0)}, a = window.__rf(n.position); return a.f < -10; })()` }, { shot: "02-leg1-raft-and-island", now: true },
    { wait: near(0, "from", m0) }, [+(m0.from.x - fwd0.x * 1.2).toFixed(3), +(m0.from.z - fwd0.z * 1.2).toFixed(3), 0.35], { wait: near(0, "to", m0) },
    { jump: W(tLand0 - 0.4, 0.3) }, W(tLand0 + 2.0, 0.4)], "leg 1: the raft to the island", 120);
  check(Math.hypot((await pos()).x - I.x, (await pos()).z - I.z) < I.r, "on the macaron island");
  // leg 2 view from the island: wait until a log is near the path in front, then the shot
  await run([[...fromF(-1.2, -1.9), 0.3], { wait: `(() => { return window.__logs.some((i) => { const q = window.__rf(${"g.scene().getTransformNodeByName('mover-' + i)"}.position); return q.r > -5 && q.r < -1.5 && q.f > 2; }); })()` }, { shot: "03-leg2-rafts-and-log", now: true }], "leg 2: the view", 60);
  const hearts0 = await ev(`document.querySelectorAll(".heart, .hearts *").length`);
  // the first time she stays on the soggy raft: it wobbles, sinks with her, she is back on the island
  await run([...relayLeg(true), { wait: soggyShakes }, { shot: "05-soggy-wobble", now: true, freeze: true }, { wait: soggySinking }, { shot: "06a-soggy-sinking-with-her", now: true, freeze: true }, { wait: `g.state() === "playing" && g.pos().y > -0.7` }, { shot: "06-soggy-under-back-on-island", now: true, freeze: true }], "legs 2 + 3: staying on the soggy raft", 120);
  const pI = await pos();
  check(Math.hypot(pI.x - I.x, pI.z - I.z) < I.r, `the soggy raft sank with her: back on the island (the last safe spot) ${r2(pI)}; falls so far ${JSON.stringify(await ev("window.__falls || []"))}`);
  await run([{ wait: soggyUp }, { shot: "07-soggy-back-up", now: true }], "the soggy raft comes back up", 30);
  // the second time: straight on to the stones
  await run([...relayLeg(false), { shot: "08-on-the-soggy-raft", now: true }, ...stoneItems], "legs 2 + 3 + the stones", 120);
  await sleep(500);
  const pS = await pos();
  check(tOf(pS) > tOf(discs[discs.length - 1]) && pS.y > -0.7, `over the relay and the stones (no fall): ${r2(pS)}; log jumps ${await ev("window.__logJumps || 0")}, falls ${JSON.stringify(await ev("window.__falls || []"))}`);
  if (!(pS.y > -0.7)) throw new Error("fell at the stones");
  await run([...along(tOf(pS) + 1, tCp)], "up the far bank to CP1", 60);
  await sleep(400);
  const c = (await des()).checkpoint;
  check(c && c.stage === "candy-s1" && c.index === 0, `CP1 saved for Continue ${JSON.stringify(c)}`);
  // ---- beat B: canal, dam, debris lane ----
  await run([...along(tCp + 1, M(192)), { shot: "run-04-floodgate-dam" }, ...along(M(192), M(244)).slice(1), { shot: "run-05-debris-lane" }, ...along(M(244), M(266)).slice(1)], "canal, dam, debris lane", 120);
  // ---- beat C: the grotto ----
  await run([...along(M(266), M(271)), { shot: "run-06-grotto-turn" }, ...climb(M(271), M(286)), { shot: "run-07-ledge-flight" }, ...climb(M(286), M(343)), { shot: "run-08-waterfall-overlook" }, ...climb(M(343), tEnd)], "the grotto climb", 180);
  const pT = await pos();
  check(pT.y > 10.4, `on the grotto top: ${r2(pT)}`);
  await sleep(600);
  await waitFor(`(() => { const m = ${D}.scene().getMeshByName("dessert-key"), c = ${D}.camera(); const v = Math.atan2(c.lx - c.x, c.lz - c.z); return Math.abs(Math.sin(m.rotation.y - v)) < 0.15; })()`, "key face", 10);
  await shot("run-09-key-end-gate", 0);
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
  await shot("run-11-hub-banner-key1-found");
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
    await sleep(2500); await shot("run-10-overview-top", 0);
    // T136b: the river from above (north up like the map), centred on the relay
    const rc = { x: (m0.from.x + mS.from.x) / 2, z: (m0.from.z + mS.from.z) / 2 };
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${rc.x}, 62, ${rc.z}); cam.setTarget(new V(${rc.x}, 0, ${rc.z + 0.01})); cam.maxZ = 900; }); return true; })()`);
    await sleep(2500); await shot("09-river-relay-top", 0);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; sc.onBeforeRenderObservable.remove(window.__hi); sc.fogMode = window.__fog; cam.upVector = window.__up; cam.maxZ = 200; return true; })()`);
    // the waterfall seen from the overlook (free camera at her eye height over the overlook's middle)
    const ov = railAt(M(346)), o0 = railAt(M(338)), wf = { x: o0.x + o0.tx * 13 + o0.tz * 15, z: o0.z + o0.tz * 13 - o0.tx * 15 }; // riverbank.js: the fall
    await ev(`${D}.teleport(${ov.x}, ${ov.y + 0.3}, ${ov.z}); true`); await sleep(1200);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${ov.x - ov.tx * 6 + ov.tz * 2}, ${ov.y + 3.2}, ${ov.z - ov.tz * 6 - ov.tx * 2}); cam.setTarget(new V(${wf.x}, ${ov.y + 1}, ${wf.z})); }); return true; })()`);
    await sleep(1800); await shot("run-08b-waterfall-from-the-overlook", 0);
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

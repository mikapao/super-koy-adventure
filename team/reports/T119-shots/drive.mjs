// T119 headless drive: the snow enemies (puff, frost), penguins and seals. Close-ups, enemies on the lake path and on a climb landing, a hit poof,
// penguins on the shore, seals on the ice with an ice hole, penguins near the sled run-out. Numbers: tris / draw calls (all and actors only) per
// view, shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T119-shots/drive.mjs [high|low] [shot numbers e.g. 1,2,3]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { railAt } from "../../../src/logic/icicles.js";
const OUT = "team/reports/T119-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8")));
const rail = st.rail.map((p) => [p.x, p.y || 0, p.z]);
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t119-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const keyDown = (code, k, vk) => send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk });
const keyUp = (code, k, vk) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk });
const tap = async (code, k, vk) => { await keyDown(code, k, vk); await sleep(80); await keyUp(code, k, vk); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
// tris / draw calls in view: everything, and the actors only (animal-* and enemy-* meshes that are enabled, inside the frustum and within 60 m of the camera)
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); let t = 0, n = 0; const kinds = {}; for (const m of sc.meshes) { if (!/^(animal|enemy)-/.test(m.name) || !m.isEnabled() || !m.isVisible || !m.getTotalIndices() || !m.isInFrustum(sc.frustumPlanes) || m.getAbsolutePosition().subtract(sc.activeCamera.position).length() > 60) continue; const k = m.name.split("-")[0] + "-" + m.name.split("-")[1]; t += m.getTotalIndices() / 3; n++; kinds[k] = (kinds[k] || 0) + 1; } return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1, actorTris: Math.round(t), actorMeshes: n, kinds }; })()`);
const P = (t, lat = 0) => { const a = railAt(rail, t); return { x: a.x + a.tz * lat, y: a.y, z: a.z - a.tx * lat, tx: a.tx, tz: a.tz }; };
async function look(cx, cy, cz, tx, ty, tz, wait = 1000) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${cx}, ${cy}, ${cz}, ${tx}, ${ty}, ${tz}]; return true; })()`);
  await sleep(wait);
}
// the camera follows a node (an enemy / an animal root) near (x, z): `ang` turns the view round it (0 = from its front), `dist` metres away, `h` up, `ty` target height
async function follow(re, x, z, ang, dist, h, ty = 0.5, wait = 1100) {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; window.__look = false; if (!window.__followObs) window.__followObs = sc.onBeforeRenderObservable.add(() => { const F = window.__follow; if (!F) return; const n = sc.transformNodes.filter((t) => new RegExp(F.re).test(t.name) && t.isEnabled()).sort((a, b) => Math.hypot(a.position.x - F.x, a.position.z - F.z) - Math.hypot(b.position.x - F.x, b.position.z - F.z))[0]; if (!n) return; const a = n.rotation.y + F.ang; cam.position.set(n.position.x + Math.sin(a) * F.dist, n.position.y + F.h, n.position.z + Math.cos(a) * F.dist); cam.setTarget(new cam.position.constructor(n.position.x, n.position.y + F.ty, n.position.z)); }); window.__follow = { re: ${JSON.stringify(re)}, x: ${x}, z: ${z}, ang: ${ang}, dist: ${dist}, h: ${h}, ty: ${ty} }; return true; })()`);
  await sleep(wait);
}
const walkTo = async (x, y, z, tx, tz, wait = 1500) => { await ev(`window.__look = false`); await ev(`${D}.teleport(${x}, ${y + 0.6}, ${z})`); await ev(`${D}.facePoint(${tx}, ${tz})`); await sleep(wait); };
const out = { gfx: GFX, spots: {} };
const spot = async (name, file) => { await shot(file); out.spots[name] = await stats(); };
// the root nodes of the enemies: [{ name, x, y, z, yaw }]
const enemyNodes = () => ev(`${D}.scene().transformNodes.filter((n) => /^enemy-(puff|frost)$/.test(n.name) && n.isEnabled()).map((n) => ({ name: n.name, x: n.position.x, y: n.position.y, z: n.position.z, yaw: n.rotation.y }))`);
const nodeNear = (nodes, x, z, kind) => nodes.filter((n) => !kind || n.name === "enemy-" + kind).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
// the animals (their root nodes): [{ name, x, y, z }]
const animalNodes = () => ev(`${D}.scene().transformNodes.filter((n) => /^animal-(penguin|seal)-\\d+$/.test(n.name) && n.isEnabled()).map((n) => ({ name: n.name, x: n.position.x, y: n.position.y, z: n.position.z }))`);
const only = (process.argv[3] || "1,2,3,4,5,6,7").split(","), want = (n) => only.includes(String(n));
const defOf = (kind, nth = 0) => st.animals.filter((a) => a.kind === kind)[nth];
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  // ---- 1. close-ups of a puff and a frost block ----
  if (want(1)) {
    const all = await enemyNodes();
    for (const kind of ["puff", "frost"]) {
      const e = nodeNear(all, 40, 15, kind);
      await walkTo(e.x + 14, e.y, e.z + 3, e.x, e.z, 900); // far enough that it does not notice her (6 m)
      await follow(`^enemy-${kind}$`, e.x, e.z, 0.5, kind === "puff" ? 3.6 : 4.0, 1.0);
      await spot(`close-up ${kind}, front`, `1-closeup-${kind}`);
      await follow(`^enemy-${kind}$`, e.x, e.z, 2.4, kind === "puff" ? 3.6 : 4.0, 1.1, 0.5, 900);
      await spot(`close-up ${kind}, back`, `1b-closeup-${kind}-back`);
      await ev("window.__follow = null");
    }
    await ev("window.__look = false");
  }
  // ---- 2. enemies on the lake path (the game camera) ----
  if (want(2)) {
    const p = P(24, 0), q = P(56, 0);
    await walkTo(p.x, p.y, p.z, q.x, q.z, 1800);
    await spot("enemies on the lake path (game camera)", "2-enemies-lake-path");
    const e2 = P(300, 0), f2 = P(322, 0);
    await walkTo(e2.x, e2.y, e2.z, f2.x, f2.z, 1800);
    await spot("the enemy clearing at the lake end (game camera)", "2b-enemies-clearing");
    await ev("window.__look = false");
  }
  // ---- 3. enemies on a climb landing (a switchback landing) ----
  if (want(3)) {
    const all = await enemyNodes(), e = nodeNear(all, 526.627, -292.887, "puff"), p = P(662, 0), q = { x: e.x, z: e.z };
    await walkTo(p.x, p.y, p.z, q.x, q.z, 1800);
    await spot("climb switchback landing with an enemy (game camera)", "3-enemy-climb-landing");
    const f = nodeNear(all, 579.5, -269.5, "frost"), p2 = P(1018, 0);
    await walkTo(p2.x, p2.y, p2.z, f.x, f.z, 1800);
    await spot("climb landing with a frost block (game camera)", "3b-frost-climb-landing");
    await ev("window.__look = false");
  }
  // ---- 5. penguins on the shore ----
  if (want(5)) {
    const g = st.animals.filter((a) => a.kind === "penguin" && a.group === 0), c = { x: g.reduce((s, a) => s + a.x, 0) / g.length, y: g[0].y, z: g.reduce((s, a) => s + a.z, 0) / g.length };
    const p = P(54, 0);
    await walkTo(p.x, p.y, p.z, c.x, c.z, 2200);
    await spot("penguins on the lake shore (game camera)", "5-penguins-shore");
    const q = P(70, 0);
    await look(q.x + q.tz * 1 - q.tx * 4, q.y + 1.3, q.z - q.tx * 1 - q.tz * 4, c.x, c.y + 0.3, c.z, 1500);
    await spot("penguins on the lake shore, close", "5b-penguins-shore-close");
    await follow("^animal-penguin-", c.x, c.z, 0.5, 2.0, 0.55, 0.3, 1500);
    await spot("penguins close, from the front", "5c-penguins-close");
    await ev("window.__follow = null");
    // the ice group: a belly slide, if one is on
    const gi = st.animals.filter((a) => a.kind === "penguin" && a.ice && a.group === 1), ci = { x: gi[0].x, y: gi[0].y, z: gi[0].z };
    const pi = P(140, 0);
    await walkTo(pi.x, pi.y, pi.z, ci.x, ci.z, 1500);
    for (let k = 0; k < 24; k++) { await sleep(500); if (await ev(`${D}.scene().transformNodes.some((n) => /^animal-penguin-/.test(n.name) && n.rotation.x > 0.7)`)) break; }
    await spot("penguins on the ice (one may belly-slide)", "5d-penguins-ice");
    await ev("window.__look = false");
  }
  // ---- 6. seals on the ice with an ice hole ----
  if (want(6)) {
    const s = defOf("seal", 0), sh = st.animals.filter((a) => a.kind === "seal" && a.hole);
    const p = P(40, 0);
    await walkTo(p.x, p.y, p.z, s.x, s.z, 2200);
    await spot("seals on the lake ice (game camera)", "6-seals-lake");
    await follow("^animal-seal-", s.x, s.z, 0.9, 2.6, 1.1, 0.2, 1400);
    await spot("a seal and its ice hole, close", "6b-seal-hole-close");
    await follow("^animal-seal-", s.x, s.z, -0.9, 3.0, 0.9, 0.2, 900);
    await spot("a seal and its ice hole, second angle", "6c-seal-hole-close2");
    await ev("window.__follow = null");
    const t = sh[1] || sh[0], pt = P(100, 0);
    await walkTo(pt.x, pt.y, pt.z, t.x, t.z, 1800);
    await look(pt.x - pt.tx * 3 + pt.tz * 3, pt.y + 2.4, pt.z - pt.tz * 3 - pt.tx * 3, t.x, t.y, t.z, 1200);
    await spot("seals seen from the lake path, high", "6d-seals-from-path");
    await ev("window.__look = false");
  }
  // ---- 7. penguins near the sled run-out and at the bridge landings ----
  if (want(7)) {
    const g = st.animals.filter((a) => a.kind === "penguin" && Math.abs(a.x - P(1985, 3).x) < 12 && Math.abs(a.z - P(1985, 3).z) < 12), c = g[0];
    const p = P(1962, 0);
    await walkTo(p.x, p.y, p.z, c.x, c.z, 2400);
    await spot("penguins near the sled run-out (game camera)", "7-penguins-sled-runout");
    await follow("^animal-penguin-", c.x, c.z, 0.5, 2.4, 0.7, 0.3, 1400);
    await spot("penguins near the sled run-out, close", "7b-penguins-sled-close");
    await ev("window.__follow = null");
    // the lookout and the bridge landings: the penguin group nearest to a rail distance, seen by the game camera and from the front
    const nearGroup = (t) => { const q = P(t, 0); return st.animals.filter((a) => a.kind === "penguin").sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]; };
    for (const [name, tFrom, tAt, file] of [["the landing after the first wind bridge", 2160, 2183, "7d-penguins-bridge-landing"], ["a landing before the second wind bridge", 2585, 2603, "7e-penguins-bridge-landing2"]]) {
      const c = nearGroup(tAt), lp = P(tFrom, 0);
      await walkTo(lp.x, lp.y, lp.z, c.x, c.z, 2200);
      await spot(`penguins at ${name} (game camera)`, file);
      const rp = P(tAt, 0), tl = Math.hypot(rp.x - c.x, rp.z - c.z) || 1;
      await look(rp.x - rp.tx * 3 + (rp.x - c.x) / tl * 0.5, rp.y + 2.0, rp.z - rp.tz * 3 + (rp.z - c.z) / tl * 0.5, c.x, c.y + 0.2, c.z, 1200);
      await spot(`penguins at ${name}, seen from the path side, a little up`, file + "-from-path");
      await follow("^animal-penguin-", c.x, c.z, 0.5, 2.4, 0.8, 0.3, 1400);
      await spot(`penguins at ${name}, close`, file + "-close");
      await ev("window.__follow = null");
    }
  }
  // ---- 4. a hit poof: stand before an enemy and shoot it four times ----
  if (want(4)) {
    const all = await enemyNodes(), e = nodeNear(all, 33.2, 16.3, "puff"), p = P(37, 0);
    await walkTo(p.x, p.y, p.z, e.x, e.z, 900);
    await ev(`window.__look = false`);
    await follow("^enemy-puff$", e.x, e.z, 0.7, 4.2, 1.5, 0.6, 600); // the camera on the puff
    for (let k = 0; k < 3; k++) { await ev(`${D}.facePoint(${e.x}, ${e.z})`); await tap("KeyJ", "j", 74); await sleep(500); }
    await spot("a puff after a hit (squash and tint)", "4a-hit");
    // the poof lasts 0.5 s of game time: freeze the render loop on the first frame that has the snow-puff bits, then take the shot (so this runs last)
    await ev(`(() => { const sc = ${D}.scene(); window.__frozen = false; sc.onAfterRenderObservable.add(() => { if (!window.__frozen && sc.meshes.some((m) => m.name === "enemy-bit" && m.isEnabled())) { window.__frozen = true; setTimeout(() => sc.getEngine().stopRenderLoop(), 120); } }); return true; })()`);
    await ev(`${D}.facePoint(${e.x}, ${e.z})`);
    await tap("KeyJ", "j", 74);
    for (let k = 0; k < 600 && !(await ev("window.__frozen")); k++) await sleep(10);
    await sleep(500);
    await shot("4b-poof");
  }
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 30)));
} finally { chrome.kill(); }

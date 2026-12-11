// T116 headless drive: rolling snowballs on the climb, the open wind bridges, the blown-off respawn, the two sign posts and their dialogs,
// the slower crystal show. Shots + numbers (tris / draw calls at a snowball crossing and at the first wind bridge, shader compiles after play).
// CHROME=... TMPDIR=/tmp/ska node team/reports/T116-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { railAt } from "../../../src/logic/icicles.js";
import { closestOnRail } from "../../../src/logic/rail.js";
const OUT = "team/reports/T116-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const st = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8"))), RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]);
const tOf = (p) => closestOnRail(RAIL, p).t;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t116-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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

  // ---- 1. snowballs on the first climb crossing ----
  const sb = st.snowballs[0], tb = tOf(sb);
  await at(tb - 9, 0, 9, 2500);
  const w = await waitBall(0, "warn"); await shot("1a-snowball-warning-wobble"); out.notes.warnShot = w;
  out.spots["snowball warning"] = await stats();
  const r = await waitBall(0, "roll"); await sleep(450); const mid = await ballState(0); await shot("1b-snowball-mid-roll"); out.notes.rollShot = { start: r, at: mid };
  out.spots["snowball mid roll"] = await stats();
  // a second view from the side of the crossing (free camera)
  await waitBall(0, "warn");
  { const p = railAt(RAIL, tb), nx = p.tz, nz = -p.tx; await look(sb.x + nx * 9 - p.tx * 6, sb.y + 4, sb.z + nz * 9 - p.tz * 6, sb.x, sb.y + 0.8, sb.z, 600); await waitBall(0, "roll"); await sleep(350); await shot("1c-snowball-side-view"); await ev("window.__look = false"); }
  // ---- 2. a hit: stand on the crossing, hearts 3 -> 2 ----
  await at(tb, 0, 6, 2200); // the respawn gives 1.5 s of invulnerable time
  const h0 = await hearts(); let h1 = h0, hitShot = false;
  for (let i = 0; i < 300 && h1 === h0; i++) { await sleep(40); h1 = await hearts(); if (h1 < h0 && !hitShot) { await shot("2-snowball-hit-hearts-2"); hitShot = true; } }
  out.notes.hit = { heartsBefore: h0, heartsAfter: h1 };
  // ---- 2b. a shot bursts it ----
  await at(tb - 9, 0, 9, 2000);
  await waitBall(0, "roll"); // she faces it; shoot as it comes (the magic shot homes on rolling balls)
  for (let i = 0; i < 4; i++) { await key("KeyJ", "j", 74); await sleep(120); }
  out.notes.afterShots = await ballState(0);

  // ---- 3. the open wind bridge ----
  const z0 = st.wind[0], zt = tOf(z0);
  await at(zt - 16, 0, 14, 2500); await spot("first wind bridge (approach)", "3a-wind-bridge-open");
  { const f = [Math.sin(z0.yaw), Math.cos(z0.yaw)], r2 = [Math.cos(z0.yaw), -Math.sin(z0.yaw)]; await look(z0.x - f[0] * 9 + r2[0] * 7, z0.y + 3.2, z0.z - f[1] * 9 + r2[1] * 7, z0.x, z0.y, z0.z, 1000); await spot("first wind bridge (side, free camera)", "3b-wind-bridge-side"); await ev("window.__look = false"); }
  // ---- 4. blown off ----
  async function blownOff(z, zi, name) {
    const f = [Math.sin(z.yaw), Math.cos(z.yaw), Math.cos(z.yaw), -Math.sin(z.yaw)];
    // wait for the calm to be over: teleport onto the middle of the deck at the start of a warning and stand still
    await ev(`${D}.teleport(${z.x - f[0] * 8}, ${z.y + 0.6}, ${z.z - f[1] * 8})`); await ev(`${D}.facePoint(${z.x}, ${z.z})`); await sleep(700);
    await ev(`${D}.teleport(${z.x}, ${z.y + 0.6}, ${z.z})`);
    const h0 = await hearts(), start = await ev(`${D}.pos()`); let shotDone = false, fell = null;
    for (let i = 0; i < 400; i++) {
      await sleep(40);
      const p = await ev(`${D}.pos()`);
      const lat = (p.x - z.x) * f[2] + (p.z - z.z) * f[3];
      if (!shotDone && (p.y < z.y - 0.25 || Math.abs(lat) > z.deckHalf * 0.45)) { // the screenshot takes ~0.3 s: catch her on the way to the edge
        await shot(`4a-blown-off-${name}`); shotDone = true; fell = p; }
      if (shotDone && p.y < z.y - 6) break;
    }
    await sleep(900);
    const after = await ev(`${D}.pos()`), s = (after.x - z.x) * f[0] + (after.z - z.z) * f[1];
    out.notes[`blownOff ${name}`] = { heartsBefore: h0, heartsAfter: await hearts(), start, fell, respawn: after, sAlongDeck: +s.toFixed(2), deckHalfLength: z.hl, onLanding: Math.abs(s) > z.hl, windNow: (await ev(`${D}.wind()`)).phase };
    await shot(`4b-after-respawn-${name}`);
  }
  await blownOff(z0, 0, "bridge1");
  await at(tOf(st.wind[2]) - 16, 0, 14, 1500); await blownOff(st.wind[2], 2, "bridge3");
  // ---- 5. the wind post and its dialog ----
  async function signShots(i, name, file) {
    const s = st.signs[i], f = [Math.sin(s.yaw), Math.cos(s.yaw)];
    await ev(`${D}.teleport(${s.x + f[0] * 1.6}, ${s.y + 0.6}, ${s.z + f[1] * 1.6})`); await ev(`${D}.facePoint(${s.x}, ${s.z})`); await sleep(2300);
    await shot(`${file}a-post-and-talk-button`);
    out.notes[`${name} interactShown`] = await ev(`${D}.interactShown()`);
    await key("KeyE", "e", 69); await sleep(2800);
    out.notes[`${name} dialog`] = await ev(`(() => { const t = document.querySelector(".story-text"); const b = document.querySelector(".story-box"); return { text: t ? t.textContent : null, on: b ? b.classList.contains("on") : null, talkIndex: ${D}.talkIndex() }; })()`);
    await shot(`${file}b-dialog`);
    for (let k = 0; k < 4 && (await ev(`${D}.talkIndex()`)) >= 0; k++) { await key("Enter", "Enter", 13); await sleep(1200); } // Enter closes the dialog (the 1st press finishes the text, the 2nd closes it); a further press would open it again
    out.notes[`${name} after close`] = { talkIndex: await ev(`${D}.talkIndex()`), open: (await ev(`${D}.signs()`)).open };
    // solid: walk into the post
    const p0 = await ev(`${D}.pos()`);
    out.notes[`${name} sign`] = { x: s.x, z: s.z, tris: (await ev(`${D}.signs()`)).tris, meshOn: (await ev(`${D}.signs()`)).meshOn };
    return p0;
  }
  await signShots(0, "wind post", "5");
  await spotAt("wind post");
  // ---- 6. the crystal post and the slower show ----
  await signShots(1, "crystal post", "6");
  const c0 = st.crystals[0], cf = [Math.sin(c0.yaw), Math.cos(c0.yaw)];
  await ev(`${D}.teleport(${c0.x - cf[0] * 5}, ${c0.y + 0.6}, ${c0.z - cf[1] * 5})`); await ev(`${D}.facePoint(${c0.x}, ${c0.z})`);
  const samples = [];
  for (let i = 0; i < 260; i++) { const v = await ev(`[performance.now() / 1000, ${D}.crystals()[0].showT]`); samples.push(v); await sleep(100); if (i === 6) await shot("6c-crystal-show-glow"); }
  // the show runs on the frame clock (headless frames are slow, so the page's real time is used, not the physics clock); glow k of a show starts at (t - showT + k * step)
  const starts = []; let lastStart = null;
  for (const [t, sT] of samples) { if (sT >= 0) { const s0 = t - sT; if (lastStart === null || Math.abs(s0 - lastStart) > 0.5) { starts.push(+s0.toFixed(2)); } lastStart = s0; } }
  const n = c0.order.length;
  out.notes.crystalShow = { crystals: n, showStartsGameTime: starts, glowStartsOfFirstShow: starts.length ? Array.from({ length: n }, (_, k) => +(starts[0] + k * 2).toFixed(2)) : null, lastGlowToNextFirstGlow: starts.length > 1 ? +(starts[1] - (starts[0] + (n - 1) * 2)).toFixed(2) : null };
  await ev("window.__look = false");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  out.snowballsDebug = await ev(`${D}.snowballs()`); out.signsDebug = await ev(`${D}.signs()`);
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 14)));
} finally { chrome.kill(); }
async function spotAt() {}

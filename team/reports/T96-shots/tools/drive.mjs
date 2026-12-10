// T96 budget breakdown (from T94 drive): node budget.mjs <outDir> [gfx]: per-mesh active tris / submeshes at the spawn view
// (from T87 drive-env): headless Chrome via CDP: ?stage=village&stats shots (bridge spawn, plaza north, hall steps, south over the river, bird's-eye), stats and post-start shader compiles.
// CHROME=... TMPDIR=/tmp/ska node drive-village.mjs <outDir> [gfx high|low]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
const gfx = process.argv[3] || "high";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "map-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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
const instrument = readFileSync("/home/paohaus/Projects/super-koy-adventure/team/reports/T49-shots/tools/inst.js", "utf8");
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); }
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=village&stats&dev&gfx=${gfx}` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && window.skaGame.debug.villagers())`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  const D = "window.skaGame.debug";
  const stats = async () => ev(`(() => { const sc = ${D}.scene(), e = sc.getEngine(); return { fps: Math.round(e.getFps()), drawCalls: e._drawCalls ? e._drawCalls.current : null, tris: Math.round(sc.getActiveIndices() / 3), meshes: sc.getActiveMeshes().length }; })()`);
  const vill = async () => ev(`${D}.villagers()`);
  const key = (type, code) => send("Input.dispatchKeyEvent", { type, code, key: code === "KeyE" ? "e" : code, windowsVirtualKeyCode: { ArrowUp: 38, KeyE: 69, Enter: 13 }[code] });
  const press = async (code, ms = 120) => { await key("keyDown", code); await sleep(ms); await key("keyUp", code); };
  const free = async (name, pos, tgt) => { await ev(`(() => { const sc = ${D}.scene(); if (window.__camObs) sc.onBeforeRenderObservable.remove(window.__camObs); const cam = sc.activeCamera; window.__camObs = sc.onBeforeRenderObservable.add(() => { cam.position.set(${pos}); cam.setTarget(new cam.position.constructor(${tgt})); cam.maxZ = 400; }); })()`); await sleep(1500); await shot(name); };
  const unfree = async () => ev(`(() => { const sc = ${D}.scene(); if (window.__camObs) sc.onBeforeRenderObservable.remove(window.__camObs); window.__camObs = null; })()`);
  const out = { gfx };
  out.casters = await ev(`(document.body.innerText.match(/shadows high[^\\n]*/) || [""])[0]`);
  // 1. budget at the spawn (everything in the frame) + the plaza shot
  out.spawn = await stats();
  await shot("1-spawn");
  // 2. NPCs move between two shots
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(1500);
  const a = await vill(); await shot("2a-plaza-t0"); await sleep(4000); const b = await vill(); await shot("2b-plaza-t4");
  out.moved = a.map((v, i) => ({ id: v.id, from: [+v.x.toFixed(2), +v.z.toFixed(2)], to: [+b[i].x.toFixed(2), +b[i].z.toFixed(2)], d: +Math.hypot(v.x - b[i].x, v.z - b[i].z).toFixed(2), state: b[i].state }));
  // 3. bird's-eye and close shots of each villager (all five in the frame for the budget)
  await free("3a-bird", "0, 60, -45", "0, 0, 0"); out.bird = await stats();
  await free("3b-bird-hall", "0, 70, -2", "0, 0, 8");
  await unfree();
  // 4. walk into a villager: the elder heading south (-z): wait until it walks that way, put her 2.2 m ahead of it and walk north (+z) into it
  let elder, tries = 0;
  for (; tries < 200; tries++) { const l = await vill(); elder = l.find((v) => v.id === "elder_man"); if (elder.speed > 0.5 && Math.cos(elder.yaw) < -0.9 && elder.z < -1.4) break; await sleep(150); }
  out.collisionSetup = { tries, elder };
  await ev(`${D}.teleport(${elder.x}, 0, ${elder.z - 2.4})`);
  await sleep(300);
  await key("keyDown", "ArrowUp");
  const walk = [];
  for (let i = 0; i < 16; i++) { await sleep(250); const l = await vill(), p = await ev(`${D}.pos()`), e = l.find((v) => v.id === "elder_man"); walk.push({ me: [+p.x.toFixed(2), +p.z.toFixed(2)], elder: [+e.x.toFixed(2), +e.z.toFixed(2)], elderSpeed: +e.speed.toFixed(2), gap: +Math.hypot(p.x - e.x, p.z - e.z).toFixed(2) }); if (i === 9) await shot("4-walk-into-elder"); }
  await key("keyUp", "ArrowUp");
  out.walk = walk; out.minGap = Math.min(...walk.map((w) => w.gap)); out.lastTwo = walk.slice(-2);
  // 5a. the Talk button / hint while the elder pauses (2.5 s) at his front waypoint
  for (let i = 0; i < 200; i++) { const l0 = await vill(); const e0 = l0.find((v) => v.id === "elder_man"); if (e0.pause > 1.6) break; await sleep(60); }
  { const e0 = (await vill()).find((v) => v.id === "elder_man"); await ev(`${D}.teleport(${e0.x + 1.5}, 0, ${e0.z - 0.9})`); await sleep(350); out.talkHintAtPause = await ev(`${D}.interactShown()`); await shot("5a-talk-button"); out.talkHintDom = await ev(`(() => { const h = document.querySelector('.gatehint'); return h ? { display: getComputedStyle(h).display, left: h.style.left, top: h.style.top } : null; })()`); }
  // 5. Talk: wait for the elder to walk south in the lane, stand 1.6 m east of him; the button shows, E opens the dialog, he turns to face her and nods,
  //    Mikoy cannot move, taps close the dialog, he walks on
  await sleep(500);
  let l, e;
  for (let i = 0; i < 100; i++) { l = await vill(); e = l.find((v) => v.id === "elder_man"); if (e.speed > 0.5 && e.z < -2.0 && e.z > -3.0 && Math.cos(e.yaw) < -0.9) break; await sleep(100); }
  await ev(`${D}.teleport(${e.x + 1.9}, 0, ${e.z - 0.4})`);
  out.talkShown = false;
  for (let i = 0; i < 20 && !out.talkShown; i++) { await sleep(100); out.talkShown = await ev(`${D}.interactShown()`); }
  await press("KeyE", 60);
  for (let i = 0; i < 40 && (await ev(`${D}.talkIndex()`)) < 0; i++) await sleep(100);
  await sleep(1500);
  l = await vill(); e = l.find((v) => v.id === "elder_man");
  const me = await ev(`${D}.pos()`);
  const want = Math.atan2(me.x - e.x, me.z - e.z);
  out.talk = { index: await ev(`${D}.talkIndex()`), state: e.state, speed: e.speed, dist: +Math.hypot(me.x - e.x, me.z - e.z).toFixed(2), yawErrDeg: +(Math.abs(Math.atan2(Math.sin(e.yaw - want), Math.cos(e.yaw - want))) * 180 / Math.PI).toFixed(1), boxVisible: await ev(`(() => { const b = document.querySelector('.story-box'); return !!b && b.classList.contains('on') && getComputedStyle(b.closest('.story')).display !== 'none'; })()`), text: await ev(`(document.querySelector('.story-text') || {}).textContent`), buttonShownDuringDialog: await ev(`${D}.interactShown()`) };
  await shot("5b-dialog");
  const p0 = await ev(`${D}.pos()`);
  await key("keyDown", "ArrowUp"); await sleep(700); await key("keyUp", "ArrowUp");
  const p1 = await ev(`${D}.pos()`);
  out.talk.moveBlockedDist = +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(3);
  for (let i = 0; i < 12 && (await ev(`${D}.talkIndex()`)) >= 0; i++) { await press("Enter", 100); await sleep(1800); if (i === 0) out.talk.text2 = await ev(`(document.querySelector('.story-text') || {}).textContent`); }
  out.talk.closedIndex = await ev(`${D}.talkIndex()`);
  out.talk.dialogHidden = await ev(`getComputedStyle(document.querySelector('.story')).display`);
  const t0 = (await vill()).find((v) => v.id === "elder_man"); await sleep(3500); const t1 = (await vill()).find((v) => v.id === "elder_man");
  out.talk.resumed = { from: [+t0.x.toFixed(2), +t0.z.toFixed(2)], to: [+t1.x.toFixed(2), +t1.z.toFixed(2)], moved: +Math.hypot(t0.x - t1.x, t0.z - t1.z).toFixed(2), t0, t1 };
  await shot("5c-after");
  // 6. the Talk button disappears away from the villagers
  await ev(`${D}.teleport(0, 0, -30)`); await sleep(1500); out.buttonAway = await ev(`${D}.interactShown()`);
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.shaderCompilesTotal = links.length;
  out.playFrame = playFrame;
  out.final = await stats();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS/.test(l)).slice(0, 12)));
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

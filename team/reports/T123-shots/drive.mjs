// T123 headless drive: outfit in game. Village fresh (dress) -> elder first talk (swap under black -> jacket) -> Snow Mountain (jacket, run +
// sled sit) -> forest (dress); shader compiles after the first play frame incl. a forced swap. CHROME=... TMPDIR=/tmp/ska node team/reports/T123-shots/drive.mjs [high|low]
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T123-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t123-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const KEYS = { KeyE: ["e", 69], Enter: ["Enter", 13], ArrowUp: ["ArrowUp", 38], Space: [" ", 32] };
const press = async (code, ms = 80) => { await key("keyDown", code, ...KEYS[code]); await sleep(ms); await key("keyUp", code, ...KEYS[code]); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const nav = async (u) => { await send("Page.navigate", { url: u }); await sleep(2500); };
const waitPlay = async () => { for (let i = 0; i < 400; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} } await sleep(1500); };
const list = () => ev(`(() => { const l = document.querySelector('.questlist'); return l && getComputedStyle(l).display !== 'none' ? { folded: l.classList.contains('folded'), rows: [...l.querySelectorAll('.ql-row')].map((r) => r.textContent) } : null; })()`);
const doorY = () => ev(`(() => { const sc = ${D}.scene(); return ['gate-door-L', 'gate-door-R'].map((n) => +(sc.getTransformNodeByName(n)?.rotation.y ?? NaN).toFixed(2)); })()`);
const out = {};
async function talkTo(vid, shotName) { // walk up to a villager, press E, step the dialog with Enter until it closes
  let v, shown = false;
  for (let tries = 0; tries < 60 && !shown; tries++) {
    v = (await ev(`${D}.villagers()`)).find((x) => x.id === vid);
    await ev(`${D}.teleport(${v.x + 1.5}, 0, ${v.z - 0.8})`);
    for (let i = 0; i < 6 && !shown; i++) { await sleep(80); shown = await ev(`${D}.interactShown()`); }
  }
  if (!shown) return { ok: false, why: "no talk button" };
  await press("KeyE", 60);
  for (let i = 0; i < 40 && (await ev(`${D}.talkIndex()`)) < 0; i++) await sleep(100);
  const texts = []; let shotDone = false;
  for (let i = 0; i < 60; i++) {
    await sleep(900);
    const t = await ev(`(document.querySelector('.story-text') || {}).textContent || ''`);
    if (t && texts[texts.length - 1] !== t) texts.push(t);
    if (shotName && !shotDone && t) { await shot(shotName); shotDone = true; }
    if ((await ev(`${D}.talkIndex()`)) < 0 && (await ev(`${D}.state()`)) === "playing") break;
    await press("Enter", 60);
  }
  for (let i = 0; i < 30 && (await ev(`window.__fadeBusy || (document.querySelector('.fader') && getComputedStyle(document.querySelector('.fader')).opacity > 0.05)`)); i++) await sleep(200);
  await sleep(600);
  return { ok: true, state: await ev(`${D}.state()`), lines: texts.length, first: texts[0] };
}

const compiles = async () => { const pf = await ev("window.__playFrame"); const l = await ev("window.__links"); return l.filter((x) => x.frame > pf).length; };
const swapCheck = async () => { // force both swaps in play, render, count compiles
  const before = await compiles();
  await ev(`${D}.setOutfit(${D}.outfit() === "winter" ? "dress" : "winter")`); await sleep(700);
  await ev(`${D}.setOutfit(${D}.outfit() === "winter" ? "dress" : "winter")`); await sleep(700);
  return { before, after: await compiles(), outfit: await ev(`${D}.outfit()`) };
};
// frame log: the outfit and the fader opacity every frame (when did the jacket appear, and was the screen black then?)
const watchSwap = () => ev(`(() => { window.__sw = []; window.__fl = []; let last = ${D}.outfit(); ${D}.scene().onBeforeRenderObservable.add(() => { const o = ${D}.outfit(); const f = document.querySelector('.fader'); const op = f ? +(+getComputedStyle(f).opacity).toFixed(2) : -1; window.__fl.push([window.__frame, o[0], op, f ? f.style.opacity : '']); if (window.__fl.length > 4000) window.__fl.shift(); if (o !== last) { window.__sw.push({ to: o, fader: op, style: f ? f.style.opacity : '', frame: window.__frame }); last = o; } }); return true; })()`);
// close-up: the camera follows her from the side or from behind / above (3/4), for the shot only
const close = async (dirName, name) => {
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, pl = sc.getTransformNodeByName("player"); window.__look = true; if (!window.__closeObs) window.__closeObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const y = pl.rotation.y, f = [Math.sin(y), Math.cos(y)], r = [Math.cos(y), -Math.sin(y)], p = pl.position; const o = window.__closeDir === "side" ? [r[0] * 2.2, r[1] * 2.2, 0] : [-f[0] * 1.9 + r[0] * 0.9, -f[1] * 1.9 + r[1] * 0.9, 1.1]; cam.position.set(p.x + o[0], p.y + o[2], p.z + o[1]); cam.setTarget(new cam.position.constructor(p.x, p.y - 0.05, p.z)); }); return true; })()`);
  await ev(`window.__closeDir = "${dirName}"`); await sleep(1200); await shot(name); await ev("window.__look = false"); await sleep(300);
};
const runShot = async (name) => { await key("keyDown", "ArrowUp", ...KEYS.ArrowUp); await sleep(1300); await shot(name); await key("keyUp", "ArrowUp", ...KEYS.ArrowUp); await sleep(400); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav(`http://localhost:5180/?stats&gfx=${GFX}`);
  await ev(`localStorage.clear()`);
  // 1. village, fresh save: dress
  await nav(`http://localhost:5180/?stage=village&stats&dev&gfx=${GFX}`);
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await press("Space");
  await waitPlay();
  out.villageFresh = await ev(`${D}.outfit()`);
  await runShot("g1-village-before-elder-dress");
  await close("back", "g1b-village-dress-close");
  await watchSwap();
  // 2. the elder's first talk: back from the scene in the jacket
  out.elder = await talkTo("elder_man", null);
  out.elderSwap = await ev("window.__sw");
  out.elderFrames = await ev("(() => { const f = window.__sw[0] ? window.__sw[0].frame : 0; return window.__fl.filter((x) => x[0] >= f - 40 && x[0] <= f + 60).map((x) => x.join(':')).join(' '); })()");

  out.villageAfter = await ev(`${D}.outfit()`);
  await shot("g2-village-after-elder-jacket");
  await runShot("g2b-village-after-elder-run");
  await close("back", "g2c-village-jacket-close");
  out.villageCompiles = await swapCheck();
  // 3. reload: the saved quests keep the jacket
  await nav(`http://localhost:5180/?stage=village&stats&gfx=${GFX}`); await waitPlay();
  out.villageReload = await ev(`${D}.outfit()`);
  // 4. Snow Mountain: jacket, run + sled sit (from checkpoint 2, next to the sled pad)
  await nav(`http://localhost:5180/?stage=snow&stats&cp=2&gfx=${GFX}`); await waitPlay();
  out.snow = await ev(`${D}.outfit()`);
  await runShot("g3-snow-run-jacket");
  await close("back", "g3b-snow-jacket-close");
  const pad = (await ev(`${D}.sled()`)).def.pad, back = { x: pad.x - Math.sin(pad.yaw) * 1.6, z: pad.z - Math.cos(pad.yaw) * 1.6 };
  await ev(`${D}.teleport(${back.x}, ${pad.y + 0.6}, ${back.z})`); await sleep(2500);
  await press("KeyE", 80); await sleep(1500);
  out.sledPhase = (await ev(`${D}.sled()`)).phase;
  await shot("g4-snow-sled-sit-jacket");
  await close("side", "g4b-snow-sled-sit-side");
  out.snowCompiles = await swapCheck();
  // 5. forest: dress
  await nav(`http://localhost:5180/?stage=forest&stats&gfx=${GFX}`); await waitPlay();
  out.forest = await ev(`${D}.outfit()`);
  await runShot("g5-forest-dress");
  await close("back", "g5b-forest-dress-close");
  out.forestCompiles = await swapCheck();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 20)));
} finally { chrome.kill(); }

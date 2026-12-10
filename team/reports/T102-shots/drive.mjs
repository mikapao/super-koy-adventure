// T102 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T102-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T102-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t102-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const KEYS = { KeyE: ["e", 69], Enter: ["Enter", 13], ArrowUp: ["ArrowUp", 38], Space: [" ", 32], Escape: ["Escape", 27] };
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
const quest = () => ev(`JSON.parse(localStorage.getItem('superKoyAdventure.progress')).villageQuests`);
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); const on = sc.meshes.filter((m) => m.isEnabled() && m.getTotalIndices() > 0 && !m.sourceMesh); return { activeTris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1, enabledMeshes: on.length, allTris: Math.round(on.reduce((n, m) => n + m.getTotalIndices() / 3, 0)) }; })()`);
const frames = async (n) => { await ev(`new Promise((r) => { let n = ${n}; const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })`); };
const setup = async () => { await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`); await press("Space"); await waitPlay(); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear()`);
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high");
  await setup();
  const playFrame = await ev("window.__playFrame");
  const fishQ = async () => (await quest()).quests.fish;
  const fish = () => ev(`${D}.fish()`);
  const overlay = () => ev(`(() => { const o = document.querySelector('.fishing'); return !!o && getComputedStyle(o).display !== 'none'; })()`);
  out.fresh = { spot: (await fish()).spot, mark: await ev(`document.querySelector('.fishmark') && getComputedStyle(document.querySelector('.fishmark')).display`) };
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(500);
  await ev(`document.querySelector('.dev-panel button[data-quest=start]').click()`); await sleep(300);
  // 1. before Granny explained: the spot does nothing
  const spot = out.fresh.spot;
  await ev(`${D}.teleport(${spot.x}, ${spot.y + 0.3}, ${spot.z})`); await sleep(1200);
  out.beforeOffer = { button: await ev(`${D}.interactShown()`), q: await fishQ() };
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(400);
  // 2. Granny offers
  out.offer = await talkTo("elder_woman", null);
  out.afterOffer = await fishQ();
  // 3. go to the spot: marker, button (rod icon)
  await ev(`${D}.teleport(${spot.x}, ${spot.y + 0.3}, ${spot.z - 5})`); await sleep(1500);
  out.markFar = await ev(`(() => { const m = document.querySelector('.fishmark'); return m && getComputedStyle(m).display; })()`);
  await shot("1-bridge-marker");
  await ev(`${D}.teleport(${spot.x}, ${spot.y + 0.3}, ${spot.z})`); await sleep(1500);
  out.atSpot = { button: await ev(`${D}.interactShown()`), btnClass: await ev(`document.getElementById('btn-interact').className`), hintClass: await ev(`document.querySelector('.gatehint').className`), pos: await ev(`${D}.pos()`) };
  await shot("2-spot-button");
  await press("KeyE", 60); await sleep(500);
  out.opened = { overlay: await overlay(), fish: (await fish()).on };
  const p0 = await ev(`${D}.pos()`);
  await shot("3-overlay-desktop");
  // frozen: walk keys do not move her; Esc-less pause button blocked
  await key("keyDown", "KeyW", "w", 87); await sleep(600); await key("keyUp", "KeyW", "w", 87);
  await ev(`document.querySelector('.btn.pause').click()`); await sleep(300);
  const p1 = await ev(`${D}.pos()`);
  out.frozen = { moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(3), state: await ev(`${D}.state()`) };
  // 4. play it: tap the matching key when an arrow is in the ring (also a wrong tap first: no penalty)
  const KEYMAP = { up: ["ArrowUp", "ArrowUp", 38], down: ["ArrowDown", "ArrowDown", 40], left: ["ArrowLeft", "ArrowLeft", 37], right: ["ArrowRight", "ArrowRight", 39] };
  const tapKey = async (dir) => { const [c, k, v] = KEYMAP[dir]; await key("keyDown", c, k, v); await sleep(40); await key("keyUp", c, k, v); };
  const wrongDone = { v: false }; let shotMid = false; const log = [];
  for (let i = 0; i < 1200; i++) {
    const f = await fish();
    if (!f.on) break;
    if (f.caught) { if (!log.includes("caught")) { log.push("caught"); await sleep(500); await shot("5-caught"); out.catchQ = await fishQ(); out.catchText = await ev(`(document.querySelector('.fi-catch') || {}).textContent`); } await sleep(300); continue; }
    const a = f.arrows.find((x) => x.state === "fly" && Math.abs(x.delta) < 0.2);
    if (a) {
      if (!wrongDone.v) { wrongDone.v = true; const wrong = ["up", "down", "left", "right"].find((d) => d !== a.dir); await tapKey(wrong); out.afterWrong = { meter: (await fish()).meter, arrow: (await fish()).arrows.find((x) => x.id === a.id).state }; }
      await tapKey(a.dir);
      if (!shotMid && (await fish()).meter >= 4) { shotMid = true; await shot("4-meter-mid"); }
    }
    await sleep(35);
  }
  out.afterCatch = { q: await fishQ(), list: await ev(`[...document.querySelectorAll('.ql-row')].map((r) => r.textContent)`), overlay: await overlay() };
  // 5. Selesai closes (progress kept: the meter stays when closed mid-fish)
  await sleep(2600);
  out.afterCatchWait = { overlay: await overlay(), meter: (await fish()).meter };
  for (let i = 0; i < 3; i++) { const f = await fish(); const a = f.arrows.find((x) => x.state === "fly" && Math.abs(x.delta) < 0.2); if (a) { await tapKey(a.dir); break; } await sleep(900); }
  await sleep(300);
  out.beforeClose = { meter: (await fish()).meter };
  await ev(`document.querySelector('.fi-done').click()`); await sleep(400);
  out.closed = { overlay: await overlay(), fishOn: (await fish()).on, keep: (await fish()).keep, state: await ev(`${D}.state()`), questList: await list() };
  // reopen: the kept meter is there
  await sleep(300); await press("KeyE", 60); await sleep(400);
  out.reopened = { overlay: await overlay(), meter: (await fish()).meter };
  // phone size shot (375 x 812)
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await sleep(900); await shot("6-overlay-phone");
  await send("Emulation.setDeviceMetricsOverride", { width: 812, height: 375, deviceScaleFactor: 1, mobile: true });
  await sleep(900); await shot("7-overlay-phone-landscape");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  // Esc closes it
  await press("Escape", 60).catch(() => {});
  await sleep(300);
  out.afterEsc = { fishOn: (await fish()).on, state: await ev(`${D}.state()`) };
  // 6. dev-finish -> 3/3 -> Granny thanks
  await ev(`document.querySelector('.dev-panel button[data-quest=fish]').click()`); await sleep(400);
  out.done = { q: await fishQ(), markHidden: await ev(`getComputedStyle(document.querySelector('.fishmark')).display`) };
  await ev(`${D}.teleport(${spot.x}, ${spot.y + 0.3}, ${spot.z})`); await sleep(1000);
  out.doneSpot = { button: await ev(`${D}.interactShown()`) };
  out.thanks = await talkTo("elder_woman", "8-thanked");
  out.thanked = await fishQ();
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.statsEnd = await stats();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} catch (e) { console.log("ERR", e.message, JSON.stringify(out, null, 1)); } finally { try { ws.close(); } catch (e) {} chrome.kill(); process.exit(0); }

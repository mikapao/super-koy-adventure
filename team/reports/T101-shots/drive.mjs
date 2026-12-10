// T101 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T101-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T101-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t101-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.result.data, "base64")); };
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
  out.fresh = { wood: await ev(`${D}.wood()`) };
  await ev(`${D}.teleport(0, 0, -47)`); await sleep(4000); out.statsBefore = await stats();
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(500);
  // 1. dev: start the quests (no trees yet: the woodcutter has not explained), talk to the woodcutter (offer -> active)
  await ev(`document.querySelector('.dev-panel button[data-quest=start]').click()`); await sleep(300);
  out.afterStart = { wood: await ev(`${D}.wood()`) };
  out.offer = await talkTo("adult_man", null);
  out.afterOffer = { wood: !!(await ev(`${D}.wood()`)), q: (await quest()).quests.wood };
  await ev(`${D}.teleport(0, 0, -47)`); await sleep(4000);
  await shot("1-clearing-trees");
  const w0 = await ev(`${D}.wood()`);
  out.trees = w0.trees.map((t) => [+t.x.toFixed(1), +t.z.toFixed(1), t.hp, t.state]);
  out.meshes = w0.meshes;
  out.statsActive = await stats();
  out.meshList = await ev(`${D}.scene().meshes.filter((m) => m.isEnabled() && m.getTotalIndices() > 0 && !m.sourceMesh && m.isVisible).map((m) => m.name + ':' + Math.round(m.getTotalIndices() / 3) + (m.instances.length ? '+i' + m.instances.filter((q) => q.isEnabled()).length : '')).join(' ')`);
  // 2. shoot tree 0 down: stand 3.2 m north of it, face south, hold J
  const shootTree = async (i, n, shotName) => {
    const t = (await ev(`${D}.wood()`)).trees[i];
    await ev(`${D}.teleport(${t.x}, 0, ${t.z - 3.2})`); await sleep(1500); // she faces north after a teleport: the tree is straight ahead
    out.idleAtTree = await stats();
    for (let k = 0; k < n; k++) {
      await key("keyDown", "KeyJ", "j", 74); await sleep(60); await key("keyUp", "KeyJ", "j", 74);
      for (let m = 0; m < 7; m++) { await sleep(100); const st = await stats(); out.peak = out.peak || { tris: 0, draw: 0 }; out.peak.tris = Math.max(out.peak.tris, st.activeTris); out.peak.draw = Math.max(out.peak.draw, st.draw); (out.series = out.series || []).push(st.activeTris + '/' + st.draw); }
      if (k === 1 && shotName) { await shot(shotName); out.bars = await ev(`${D}.woodTreeBars()`); }
    }
    await sleep(400);
  };
  await shootTree(0, 6, "2-hp-bar");
  out.afterChop = (await ev(`${D}.wood()`));
  await shot("3-felled-bundle");
  // 3. collect the bundle
  const b0 = (await ev(`${D}.wood()`)).bundles[0];
  await ev(`${D}.teleport(${b0.x}, 0, ${b0.z})`); await sleep(600);
  out.afterPickup = { q: (await quest()).quests.wood, list: (await ev(`[...document.querySelectorAll('.ql-row')].map((r) => r.textContent)`)) };
  await shot("4-counter-1");
  // collider check: she cannot stand where a tree is
  const t1 = (await ev(`${D}.wood()`)).trees[1];
  await ev(`${D}.teleport(${t1.x}, 0, ${t1.z})`); await sleep(500);
  const pp = await ev(`${D}.pos()`);
  out.collider = { dist: +Math.hypot(pp.x - t1.x, pp.z - t1.z).toFixed(2) };
  // 4. reload with wood 1/5: 4 trees
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high"); await setup();
  out.reload1 = (await ev(`${D}.wood()`)).trees.map((t) => t.state).join();
  // 5. dev: set 3/5 by saving, reload -> 2 trees
  await ev(`(() => { const k = 'superKoyAdventure.progress'; const p = JSON.parse(localStorage.getItem(k)); p.villageQuests.quests.wood.count = 3; localStorage.setItem(k, JSON.stringify(p)); })()`);
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high"); await setup();
  out.reload3 = (await ev(`${D}.wood()`)).trees.map((t) => t.state).join();
  await ev(`${D}.teleport(0, 0, -47)`); await sleep(800); await shot("5-two-trees");
  // 6. dev reset restores the trees after a new offer
  await ev(`document.querySelector('.dev-panel button[data-quest=reset]').click()`); await sleep(300);
  out.afterReset = !!(await ev(`${D}.wood()`));
  await ev(`document.querySelector('.dev-panel button[data-quest=start]').click()`); await sleep(300);
  await talkTo("elder_man", null).catch(() => {});
  out.offer2 = await talkTo("adult_man", null);
  out.afterReset2 = (await ev(`${D}.wood()`) || { trees: [] }).trees.map((t) => t.state).join();
  // 7. dev-finish wood -> 5/5, talk -> thanked
  await ev(`document.querySelector('.dev-panel button[data-quest=wood]').click()`); await sleep(400);
  out.done = { wood: !!(await ev(`${D}.wood()`)), q: (await quest()).quests.wood };
  out.thanks = await talkTo("adult_man", "6-thanked");
  out.thanked = (await quest()).quests.wood;
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.statsEnd = await stats();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} catch (e) { console.log("ERR", e.message, JSON.stringify(out, null, 1)); } finally { try { ws.close(); } catch (e) {} chrome.kill(); process.exit(0); }

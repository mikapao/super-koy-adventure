// T100 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T107-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T107-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t107-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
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
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear()`);
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high");
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await press("Space");
  await waitPlay();
  const playFrame = await ev("window.__playFrame");
  out.fresh = { list: await list(), doors: await doorY() };
  await shot("1-fresh-village");
  // 1. the elder, first talk: fade -> scene -> back
  out.elder1 = await talkTo("elder_man", "2-elder-scene");
  out.afterElder1 = { list: await list(), save: await ev(`JSON.parse(localStorage.getItem('superKoyAdventure.progress')).villageQuests.stage`) };
  await shot("3-quest-list");
  // fold / unfold
  await ev(`document.querySelector('.questlist').click()`); await sleep(200); out.fold = (await list()).folded; await shot("3b-folded");
  await ev(`document.querySelector('.questlist').click()`); await sleep(200); out.unfold = (await list()).folded;
  // 2. each giver: offer
  out.offer = {};
  for (const g of ["adult_man", "elder_woman", "child", "adult_woman"]) out.offer[g] = await talkTo(g, g === "adult_man" ? "4-giver-offer" : null);
  out.afterOffer = await list();
  // 3. progress line, then dev-complete each quest and see the list
  out.progress = await talkTo("adult_man", null);
  for (const q of ["wood", "fish", "maths", "cook"]) { await ev(`document.querySelector('.dev-panel button[data-quest=${q}]').click()`); out["after-" + q] = (await list()).rows; }
  await shot("5-all-complete");
  // 4. thanks
  out.thanks = {};
  for (const g of ["adult_man", "elder_woman", "child", "adult_woman"]) { out.thanks[g] = await talkTo(g, g === "elder_woman" ? "6-giver-done" : null); out.thanks[g].list = (await list()).rows.join(" | "); }
  await shot("7-all-thanked");
  out.save = await ev(`JSON.stringify(JSON.parse(localStorage.getItem('superKoyAdventure.progress')).villageQuests)`);
  // 5. elder: all done scene, gate opens
  out.gateBefore = await doorY();
  out.elder2 = await talkTo("elder_man", "8-elder-done-scene");
  await sleep(2500);
  out.gateAfter = await doorY();
  await ev(`${D}.teleport(0, 0, 27)`); await sleep(1200);
  await shot("9-gate-open");
  // 6. T107: walk north through the open gate (no clear menu there), up the path, into the cave
  const stat = async () => ev(`(document.body.innerText.match(/draw calls (\\d+)[\\s\\S]*?triangles (\\d+)/) || []).slice(1).join('/')`);
  out.statsSpawn = await stat();
  await key("keyDown", "ArrowUp", ...KEYS.ArrowUp);
  const walk = []; let gateShot = false, midShot = false;
  for (let i = 0; i < 90; i++) {
    await sleep(250); const p = await ev(`${D}.pos()`); walk.push([+p.x.toFixed(2), +p.z.toFixed(2)]);
    const st = await ev(`${D}.state()`);
    if (!gateShot && p.z > 34.5) { gateShot = true; out.stateBeyondGate = st; out.statsBeyondGate = await stat(); await shot("10-beyond-gate"); }
    if (!midShot && p.z > 47) { midShot = true; out.statsPath = await stat(); await shot("11-on-the-path"); }
    if (p.z > 55.5 && !out.mouthShot) { out.mouthShot = true; out.statsMouth = await stat(); await shot("12-at-the-mouth"); }
    if (st === "clear") break;
  }
  await key("keyUp", "ArrowUp", ...KEYS.ArrowUp);
  out.walkZ = walk.filter((_, i) => i % 6 === 0);
  await sleep(2500);
  out.afterCave = { state: await ev(`${D}.state()`), snowFlag: await ev(`JSON.parse(localStorage.getItem('superKoyAdventure.progress')).snowMapUnlocked`), buttons: await ev(`[...document.querySelectorAll('.screen.clear button')].map((b) => b.textContent + (getComputedStyle(b).display === 'none' ? '(hidden)' : '')).join('|')`), soon: await ev(`(() => { const e = document.querySelector('.clear-soon'); return e && getComputedStyle(e).display !== 'none' ? e.textContent : null; })()`) };
  await shot("13-clear-menu-soon");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} catch (e) { console.log("ERR", e.message, JSON.stringify(out, null, 1)); } finally { try { ws.close(); } catch (e) {} chrome.kill(); process.exit(0); }

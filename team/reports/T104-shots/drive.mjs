// T104 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T104-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T104-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t104-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const KEYS = { Digit1: ["1", 49], Digit2: ["2", 50], Digit3: ["3", 51], ArrowRight: ["ArrowRight", 39], ArrowLeft: ["ArrowLeft", 37], KeyE: ["e", 69], Enter: ["Enter", 13], ArrowUp: ["ArrowUp", 38], ArrowDown: ["ArrowDown", 40], Space: [" ", 32], Escape: ["Escape", 27] };
const press = async (code, ms = 80) => { await key("keyDown", code, ...KEYS[code]); await sleep(ms); await key("keyUp", code, ...KEYS[code]); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const nav = async (u) => { await send("Page.navigate", { url: u }); await sleep(2500); };
const waitPlay = async () => { for (let i = 0; i < 400; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} } await sleep(1500); };
const list = () => ev(`(() => { const l = document.querySelector('.questlist'); return l && getComputedStyle(l).display !== 'none' ? { folded: l.classList.contains('folded'), rows: [...l.querySelectorAll('.ql-row')].map((r) => r.textContent) } : null; })()`);
const doorY = () => ev(`(() => { const sc = ${D}.scene(); return ['gate-door-L', 'gate-door-R'].map((n) => +(sc.getTransformNodeByName(n)?.rotation.y ?? NaN).toFixed(2)); })()`);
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
const setup = async () => { await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`); await press("Space"); await waitPlay(); };
const out = {};
const mc = () => ev(`(() => { const g = document.querySelector('.memory'); if (!g || getComputedStyle(g).display === 'none') return null; return { cols: new Set([...g.querySelectorAll('.mc-card')].map((c) => c.offsetLeft)).size, count: g.querySelector('.mc-count').textContent, line: g.querySelector('.mc-line').textContent, done: getComputedStyle(g.querySelector('.mc-done')).display !== 'none', cards: [...g.querySelectorAll('.mc-card')].map((c) => ({ k: +c.querySelector('.mc-front').dataset.kind, up: c.classList.contains('up'), m: c.classList.contains('matched') })) }; })()`);
const tap = (i) => ev(`document.querySelectorAll('.mc-card')[${i}].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`);
const waitMc = async () => { for (let i = 0; i < 60; i++) { const s = await mc(); if (s) return s; await sleep(150); } return null; };
const near = async (vid) => { let v, shown = false; for (let tries = 0; tries < 60 && !shown; tries++) { v = (await ev(`${D}.villagers()`)).find((x) => x.id === vid); await ev(`${D}.teleport(${v.x + 1.5}, 0, ${v.z - 0.8})`); for (let i = 0; i < 6 && !shown; i++) { await sleep(80); shown = await ev(`${D}.interactShown()`); } } return shown; };
const pairs = (s) => { const by = {}; s.cards.forEach((c, i) => (by[c.k] ||= []).push(i)); return Object.values(by).filter((p) => !s.cards[p[0]].m); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear()`);
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high");
  await setup();
  const playFrame = await ev("window.__playFrame");
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(500);
  await ev(`document.querySelector('.dev-panel button[data-quest=start]').click()`); await sleep(300);
  out.offer = await talkTo("adult_woman", null);
  out.afterOffer = (await quest()).quests.cook;
  await near("adult_woman"); await press("KeyE", 60);
  let s = await waitMc();
  out.open = { cols: s && s.cols, count: s && s.count, line: s && s.line, up: s && s.cards.filter((c) => c.up).length, talk: await ev(`${D}.talkIndex()`) };
  await sleep(600); await shot("1-grid-desktop");
  // mismatch: flip two different kinds
  let P = pairs(s);
  await tap(P[0][0]); await tap(P[1][0]); await sleep(300);
  s = await mc(); out.mismatchOpen = s.cards.filter((c) => c.up).length;
  await tap(P[0][1]); out.thirdIgnored = (await mc()).cards.filter((c) => c.up).length; await shot("2-mismatch");
  await sleep(1300); s = await mc(); out.afterFlipBack = s.cards.filter((c) => c.up).length;
  // match by tap
  await sleep(500); s = await mc(); P = pairs(s);
  await tap(P[0][0]); await tap(P[0][1]); await sleep(500); s = await mc();
  out.match1 = { count: s.count, matched: s.cards.filter((c) => c.m).length, saved: (await quest()).quests.cook.count }; await shot("3-match");
  // match 2 by keyboard: move the cursor onto the cards with arrows (cursor starts at the first down card) and Enter
  P = pairs(s); const want = P[0];
  // press right until the cursor card is in 'want' (read the .sel card index)
  const selIdx = () => ev(`[...document.querySelectorAll('.mc-card')].findIndex((c) => c.classList.contains('sel'))`);
  for (const target of want) {
    for (let n = 0; n < 16 && (await selIdx()) !== target; n++) {
      const cur = await selIdx(), cx = cur % 4, cy = Math.floor(cur / 4), tx = target % 4, ty = Math.floor(target / 4);
      await press(cx < tx ? "ArrowRight" : cx > tx ? "ArrowLeft" : cy < ty ? "ArrowDown" : "ArrowUp", 40); await sleep(120);
    }
    await press("Enter", 40); await sleep(250);
  }
  await sleep(500); s = await mc(); out.keyMatch = { count: s.count, saved: (await quest()).quests.cook.count };
  // phone shots
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }); await sleep(800); out.phoneCols = (await mc()).cols; await shot("4-phone-portrait");
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 568, deviceScaleFactor: 2, mobile: true }); await sleep(800); await shot("4b-phone-narrow");
  await send("Emulation.setDeviceMetricsOverride", { width: 812, height: 375, deviceScaleFactor: 1, mobile: true }); await sleep(800); out.landCols = (await mc()).cols; await shot("5-phone-landscape");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sleep(600);
  // close with Selesai, reopen keeps the found pairs
  await ev(`document.querySelector('.mc-stop').click()`); await sleep(600);
  out.afterClose = { count: (await quest()).quests.cook.count, talk: await ev(`${D}.talkIndex()`), state: await ev(`${D}.state()`), open: !!(await mc()) };
  await sleep(500); await near("adult_woman"); await press("KeyE", 60);
  s = await waitMc(); out.reopen = { count: s.count, matched: s.cards.filter((c) => c.m).length, up: s.cards.filter((c) => c.up).length };
  // Esc closes too, reopen again
  await press("Escape", 40); await sleep(600); out.escClosed = !(await mc()) && (await ev(`${D}.state()`)) === "playing";
  await sleep(500); await near("adult_woman"); await press("KeyE", 60); s = await waitMc();
  // finish the rest by taps
  for (const p of pairs(s)) { await tap(p[0]); await tap(p[1]); await sleep(450); }
  await sleep(500); s = await mc(); out.finish = { done: s && s.done, count: s && s.count, saved: (await quest()).quests.cook };
  await shot("6-soup-ready");
  await sleep(2800);
  out.afterFinish = { open: !!(await mc()), talk: await ev(`${D}.talkIndex()`), list: await ev(`[...document.querySelectorAll('.ql-row')].map((r) => r.textContent).join(' | ')`) };
  out.thanks = await talkTo("adult_woman", "7-thanks");
  out.thanked = (await quest()).quests.cook;
  // the full ending: all four done -> elder scene -> gate opens
  await ev(`document.querySelector('.dev-panel button[data-quest=all]').click()`); await sleep(300);
  out.q4 = (await quest()).stage;
  for (const id of ["adult_man", "elder_woman", "child"]) { const r = await talkTo(id, null); out["thank_" + id] = r.ok; }
  out.stageAllDone = (await quest()).stage;
  out.doorsBefore = await doorY();
  out.elder = await talkTo("elder_man", null);
  await sleep(3000);
  out.stageAfterElder = (await quest()).stage; out.doorsAfter = await doorY();
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.logs = logs;
} catch (e) { out.error = String(e); }
console.log(JSON.stringify(out, null, 1));
chrome.kill();
process.exit(0);

// T103 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T103-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T103-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t103-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const KEYS = { Digit1: ["1", 49], Digit2: ["2", 50], Digit3: ["3", 51], ArrowRight: ["ArrowRight", 39], KeyE: ["e", 69], Enter: ["Enter", 13], ArrowUp: ["ArrowUp", 38], Space: [" ", 32], Escape: ["Escape", 27] };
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
const qz = () => ev(`(() => { const b = document.querySelector('.story-box'); const ch = [...document.querySelectorAll('.story-choice')]; return { on: !!b && b.classList.contains('asking'), text: (document.querySelector('.story-text')||{}).textContent, tag: (document.querySelector('.story-name')||{}).textContent, choices: ch.map((c) => c.textContent), off: ch.map((c) => c.disabled) }; })()`);
const waitAsk = async () => { for (let i = 0; i < 60; i++) { const s = await qz(); if (s.on) return s; await sleep(150); } return null; };
const mathAns = (t) => { const m = /Berapa (\d+) ([+-]) (\d+)/.exec(t); return m[2] === "+" ? +m[1] + +m[3] : +m[1] - +m[3]; };
const clickChoice = (k) => ev(`document.querySelectorAll('.story-choice')[${k}].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`);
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
  out.offer = await talkTo("child", null);
  out.afterOffer = (await quest()).quests.maths;
  // talk again: the quiz
  let v, shown = false;
  for (let tries = 0; tries < 60 && !shown; tries++) {
    v = (await ev(`${D}.villagers()`)).find((x) => x.id === "child");
    await ev(`${D}.teleport(${v.x + 1.5}, 0, ${v.z - 0.8})`);
    for (let i = 0; i < 6 && !shown; i++) { await sleep(80); shown = await ev(`${D}.interactShown()`); }
  }
  await press("KeyE", 60);
  let s = await waitAsk();
  out.q1 = s;
  await shot("1-question-desktop");
  // wrong pick
  const ans = mathAns(s.text);
  const wrongK = s.choices.findIndex((c) => +c !== ans);
  await clickChoice(wrongK); await sleep(500);
  out.wrongLine = (await qz()).text;
  await shot("2-wrong");
  await sleep(1700);
  s = await waitAsk();
  out.afterWrong = { sameQuestion: s.text === out.q1.text, disabled: s.off, count: (await quest()).quests.maths.count };
  await shot("3-after-wrong");
  // right by tap
  await clickChoice(s.choices.findIndex((c) => +c === ans)); await sleep(500);
  out.rightLine = (await qz()).text;
  out.count1 = (await quest()).quests.maths.count;
  await shot("4-right");
  // phone shots on the next question
  await sleep(1700); s = await waitAsk();
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }); await sleep(800); await shot("5-phone-portrait"); await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true }); await sleep(800); await shot("5b-phone-narrow");
  await send("Emulation.setDeviceMetricsOverride", { width: 812, height: 375, deviceScaleFactor: 1, mobile: true }); await sleep(800); await shot("6-phone-landscape");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sleep(600);
  // right by key (digit)
  s = await waitAsk(); await press(`Digit${s.choices.findIndex((c) => +c === mathAns(s.text)) + 1}`); await sleep(1700);
  out.count2 = (await quest()).quests.maths.count;
  // right by arrows + Enter
  s = await waitAsk(); const k3 = s.choices.findIndex((c) => +c === mathAns(s.text));
  for (let i = 0; i <= k3; i++) await press("ArrowRight", 40);
  await press("Enter", 40); await sleep(1700);
  out.count3 = (await quest()).quests.maths.count;
  // close mid-quiz with Esc: counter kept
  s = await waitAsk(); await press("Escape", 40); await sleep(800);
  out.afterEsc = { count: (await quest()).quests.maths.count, talk: await ev(`${D}.talkIndex()`), state: await ev(`${D}.state()`) };
  // talk again: asks the 2 left, finish with taps
  await sleep(500);
  shown = false; for (let i = 0; i < 20 && !shown; i++) { await ev(`${D}.teleport(${v.x + 1.5}, 0, ${v.z - 0.8})`); await sleep(150); shown = await ev(`${D}.interactShown()`); }
  await press("KeyE", 60);
  for (let n = 0; n < 2; n++) { s = await waitAsk(); await clickChoice(s.choices.findIndex((c) => +c === mathAns(s.text))); await sleep(1800); }
  out.final = { q: (await quest()).quests.maths, talk: await ev(`${D}.talkIndex()`), list: await ev(`[...document.querySelectorAll('.ql-row')].map((r) => r.textContent).join(' | ')`) };
  out.thanks = await talkTo("child", "7-thanks");
  out.thanked = (await quest()).quests.maths;
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.logs = logs;
} catch (e) { out.error = String(e); }
console.log(JSON.stringify(out, null, 1));
chrome.kill();
process.exit(0);

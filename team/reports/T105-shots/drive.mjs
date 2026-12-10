// T105 headless drive: fresh save -> elder scene -> quest list -> givers (offer) -> dev complete -> givers (thanks) -> elder scene -> gate opens ->
// walk through -> clear menu -> reload keeps the state. CHROME=... TMPDIR=/tmp/ska node team/reports/T105-shots/drive.mjs
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T105-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t105-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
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
const marks = () => ev(`${D}.questMarks()`);
const mc = () => ev(`(() => { const g = document.querySelector('.memory'); if (!g || getComputedStyle(g).display === 'none') return null; const vis = (s) => { const n = g.querySelector(s); return !!n && getComputedStyle(n).display !== 'none'; }; return { cols: new Set([...g.querySelectorAll('.mc-card')].map((c) => c.offsetLeft)).size, count: g.querySelector('.mc-count').textContent, round: g.querySelector('.mc-round').textContent, done: vis('.mc-done:not(.mc-between)'), between: vis('.mc-between'), face: [...g.querySelectorAll('.mc-front')].map((f) => f.textContent).join(''), cards: [...g.querySelectorAll('.mc-card')].map((c) => ({ k: +c.querySelector('.mc-front').dataset.kind, up: c.classList.contains('up'), m: c.classList.contains('matched') })) }; })()`);
const tap = (i) => ev(`document.querySelectorAll('.mc-card')[${i}].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`);
const waitMc = async () => { for (let i = 0; i < 60; i++) { const s = await mc(); if (s) return s; await sleep(150); } return null; };
const near = async (vid) => { let v, shown = false; for (let tries = 0; tries < 60 && !shown; tries++) { v = (await ev(`${D}.villagers()`)).find((x) => x.id === vid); await ev(`${D}.teleport(${v.x + 1.5}, 0, ${v.z - 0.8})`); for (let i = 0; i < 6 && !shown; i++) { await sleep(80); shown = await ev(`${D}.interactShown()`); } } return shown; };
const pairs = (s) => { const by = {}; s.cards.forEach((c, i) => (by[c.k] ||= []).push(i)); return Object.values(by).filter((p) => !s.cards[p[0]].m); };
const qz = () => ev(`(() => { const b = document.querySelector('.story-box'); const ch = [...document.querySelectorAll('.story-choice')]; return { on: !!b && b.classList.contains('asking'), text: (document.querySelector('.story-text')||{}).textContent, choices: ch.map((c) => c.textContent) }; })()`);
const waitAsk = async () => { for (let i = 0; i < 60; i++) { const s = await qz(); if (s.on) return s; await sleep(150); } return null; };
const mathAns = (t) => { const m = /Berapa (\d+) ([+-]) (\d+)/.exec(t); return m[2] === "+" ? +m[1] + +m[3] : +m[1] - +m[3]; };
const clickChoice = (k) => ev(`document.querySelectorAll('.story-choice')[${k}].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`);
const overlay = () => ev(`(() => { const o = document.querySelector('.fishing'); return !!o && getComputedStyle(o).display !== 'none'; })()`);
const fish = () => ev(`${D}.fish()`);
const KEYMAP = { up: ["ArrowUp", "ArrowUp", 38], down: ["ArrowDown", "ArrowDown", 40], left: ["ArrowLeft", "ArrowLeft", 37], right: ["ArrowRight", "ArrowRight", 39] };
const tapKey = async (dir) => { const [c, k, v] = KEYMAP[dir]; await key("keyDown", c, k, v); await sleep(40); await key("keyUp", c, k, v); };
const phone = async (w, h, n) => { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true }); await sleep(700); await shot(n); };
const desk = async () => { await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sleep(600); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear()`);
  await nav("http://localhost:5180/?stage=village&stats&dev&gfx=high");
  await setup();
  const playFrame = await ev("window.__playFrame");
  await ev(`window.__miss = 0; const s = ${D}.sfx(); const o = s.miss; s.miss = () => { window.__miss++; o(); };`);
  await ev(`${D}.teleport(0, 0, -20)`); await sleep(600);
  // 1. stars: none before the elder, 4 after (visible ones), one gone after its thanks, elder star at the end
  out.starsBefore = (await marks()).length;
  await ev(`document.querySelector('.dev-panel button[data-quest=start]').click()`); await sleep(300);
  // walk to each giver and count (a star is only drawn for a giver within 30 m and on screen)
  const seen = {};
  const starNear = async (vid) => { const v = (await ev(`${D}.villagers()`)).find((x) => x.id === vid); await ev(`${D}.teleport(${v.x + 4}, 0, ${v.z - 6})`); await sleep(900); return (await marks()).length; };
  for (const id of ["adult_man", "elder_woman", "child", "adult_woman"]) seen[id] = await starNear(id);
  out.starsAtGiver = seen;
  const v0 = (await ev(`${D}.villagers()`)).find((x) => x.id === "adult_woman"); await ev(`${D}.teleport(${v0.x + 4}, 0, ${v0.z - 6})`); await sleep(900);
  out.starsNearCook = await marks(); await shot("1-star-desktop");
  await phone(375, 812, "1b-star-phone"); await desk();
  // talk hint hides the star of that villager
  await near("adult_woman"); await sleep(400);
  out.hintOn = await ev(`${D}.interactShown()`);
  out.starsWhileHint = (await marks()).length;
  // offer talk (cook) then the other offers so everything is active
  for (const id of ["adult_woman"]) await talkTo(id, null);
  out.cookAfterOffer = (await quest()).quests.cook;
  // 2. fishing: Granny offer, spot, fish icons, miss horn
  out.grannyOffer = (await talkTo("elder_woman", null)).ok;
  const spot = (await fish()).spot;
  await ev(`${D}.teleport(${spot.x}, ${spot.y + 0.3}, ${spot.z})`); await sleep(1500);
  await press("KeyE", 60); await sleep(500);
  out.fishOpen = await overlay();
  await tapKey("up"); await sleep(200); out.missAfterEmptyTap = await ev(`window.__miss`);
  for (let i = 0; i < 60; i++) { const f = await fish(); if (f.arrows.length >= 2) break; await sleep(300); }
  await sleep(1500); await shot("2-fishing-desktop");
  out.arrowIcons = await ev(`[...document.querySelectorAll('.fi-arrow svg')].map((s) => s.style.transform)`);
  out.btnIcons = await ev(`[...document.querySelectorAll('.fi-btn')].map((b) => b.dataset.dir + ':' + b.querySelector('svg').style.transform)`);
  await phone(375, 812, "2b-fishing-phone"); await phone(812, 375, "2c-fishing-landscape"); await desk();
  // a wrong fish in the ring -> horn; an arrow passing unhit -> horn
  let m0 = await ev(`window.__miss`);
  for (let i = 0; i < 80; i++) { const f = await fish(); const a = f.arrows.find((x) => x.state === "fly" && Math.abs(x.delta) < 0.2); if (a) { await tapKey(["up", "down", "left", "right"].find((d) => d !== a.dir)); break; } await sleep(60); }
  await sleep(200); out.missAfterWrong = (await ev(`window.__miss`)) - m0;
  m0 = await ev(`window.__miss`);
  for (let i = 0; i < 80; i++) { const f = await fish(); if (f.arrows.some((x) => x.state === "missed") || (await ev(`window.__miss`)) > m0) break; await sleep(100); }
  out.missAfterPass = (await ev(`window.__miss`)) - m0;
  // a good tap: no horn
  m0 = await ev(`window.__miss`);
  for (let i = 0; i < 120; i++) { const f = await fish(); const a = f.arrows.find((x) => x.state === "fly" && Math.abs(x.delta) < 0.15); if (a) { await tapKey(a.dir); break; } await sleep(40); }
  await sleep(150); out.missAfterGood = (await ev(`window.__miss`)) - m0 + " (meter " + (await fish()).meter + ")";
  await press("Escape", 40); await sleep(400);
  // 3. maths: two custom questions via a patched fetch
  await ev(`(() => { const of = window.fetch; window.fetch = (u, o) => String(u).includes('village-maths.txt') ? Promise.resolve(new Response('count: 4\\n8 + 7\\n9 - 6 = 3 | 2, 5\\n')) : of(u, o); })()`);
  out.mathsOffer = (await talkTo("child", null)).ok;
  await near("child"); await press("KeyE", 60);
  const asked = [];
  for (let n = 0; n < 4; n++) { const s = await waitAsk(); if (!s) break; asked.push(s.text + " " + s.choices.join("/")); if (n === 0) await shot("3-maths-custom"); await clickChoice(s.choices.findIndex((c) => +c === mathAns(s.text))); await sleep(1900); }
  out.mathsAsked = asked; out.mathsCount = (await quest()).quests.maths;
  await sleep(1500);
  // 4. memory: 3 rounds
  await near("adult_woman"); await press("KeyE", 60);
  let s = await waitMc(); const faces = [];
  out.round1 = { count: s.count, round: s.round, cols: s.cols };
  await sleep(500); await shot("4-round1-desktop");
  faces.push(s.face);
  for (const p of pairs(s).slice(0, 2)) { await tap(p[0]); await tap(p[1]); await sleep(500); }
  await ev(`document.querySelector('.mc-stop').click()`); await sleep(500);
  out.closedMidRound = { count: (await quest()).quests.cook.count, open: !!(await mc()) };
  await near("adult_woman"); await press("KeyE", 60); s = await waitMc();
  out.reopen = { count: s.count, round: s.round, matched: s.cards.filter((c) => c.m).length };
  for (let r = 1; r <= 3; r++) {
    s = await mc(); if (r > 1) faces.push(s.face);
    for (const p of pairs(s)) { await tap(p[0]); await tap(p[1]); await sleep(450); }
    await sleep(1100); s = await mc();
    out["after" + r] = { count: s && s.count, between: s && s.between, done: s && s.done, saved: (await quest()).quests.cook };
    if (r === 1) { await shot("5-bagus-lanjut"); await phone(375, 812, "5b-bagus-phone"); await desk(); await ev(`document.querySelector('.mc-next').click()`); await sleep(500); const s2 = await mc(); out.round2 = { round: s2.round, count: s2.count, matched: s2.cards.filter((c) => c.m).length, between: s2.between }; await shot("6-round2"); }
    if (r === 2) { await press("Enter", 40); await sleep(500); const s3 = await mc(); out.round3 = { round: s3.round, between: s3.between }; await shot("7-round3"); await phone(375, 812, "7b-round3-phone"); await phone(812, 375, "7c-round3-landscape"); await desk(); }
    if (r === 3) { await shot("8-supnya-siap"); }
  }
  out.faces = faces;
  await sleep(2800);
  out.afterFinish = { open: !!(await mc()), list: await ev(`[...document.querySelectorAll('.ql-row')].map((r) => r.textContent).join(' | ')`), q: (await quest()).quests.cook };
  out.cookThanks = (await talkTo("adult_woman", null)).ok; out.cookThanked = (await quest()).quests.cook.state;
  // 5. stars: after cook thanked it is gone; finish the rest (dev all), thank them, elder star at the end
  await ev(`document.querySelector('.dev-panel button[data-quest=all]').click()`); await sleep(300);
  for (const id of ["adult_man", "elder_woman", "child"]) { const v = (await ev(`${D}.villagers()`)).find((x) => x.id === id); await ev(`${D}.teleport(${v.x + 4}, 0, ${v.z - 6})`); await sleep(900); out["starBefore_" + id] = (await marks()).length; await talkTo(id, null); await sleep(500); out["starAfter_" + id] = (await marks()).length; }
  out.stageAllDone = (await quest()).stage;
  const ve = (await ev(`${D}.villagers()`)).find((x) => x.id === "elder_man"); await ev(`${D}.teleport(${ve.x + 4}, 0, ${ve.z - 6})`); await sleep(1000);
  out.starsElder = (await marks()).length; await shot("9-elder-star");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.logs = logs;
} catch (e) { out.error = String(e); }
console.log(JSON.stringify(out, null, 1));
chrome.kill();
process.exit(0);

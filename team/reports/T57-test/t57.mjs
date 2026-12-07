// T57 tester driver: node t57.mjs <outDir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
mkdirSync(outDir, { recursive: true });
const port = 9800 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t57t-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); let logs = []; const allErrors = [];
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); logs.push(t); if (m.params.type === "error") allErrors.push("console.error: " + t); }
  else if (m.method === "Runtime.exceptionThrown") { const t = "EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400); logs.push(t); allErrors.push(t); }
  else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") allErrors.push("log: " + m.params.entry.text + " " + (m.params.entry.url || "")); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} | ${name} | ${info}`); };
const op = () => ev(`getComputedStyle(document.querySelector('.fader')).opacity`).then(Number);
const ptr = () => ev(`getComputedStyle(document.querySelector('.fader')).pointerEvents`);
const clickBtn = (scope, text) => ev(`(()=>{const b=[...document.querySelectorAll('${scope} .btn')].find(b=>b.textContent.trim()==='${text}'&&b.offsetParent!==null);if(!b)return false;b.click();return true})()`);
const waitLog = async (s, n = 600) => { for (let i = 0; i < n; i++) { if (logs.some((l) => l.includes(s))) return true; await sleep(100); } return false; };
const count = (s) => logs.filter((l) => l.includes(s)).length;
const key = async (k, code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: code === "Escape" ? 27 : 0 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: code === "Escape" ? 27 : 0 }); };
const nav = async (url) => { logs = []; await send("Page.navigate", { url }); };
try {
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  // 1 boot
  await nav("http://localhost:5180/?stats&gfx=low");
  await sleep(150);
  const o0 = await ev(`document.querySelector('.fader') ? getComputedStyle(document.querySelector('.fader')).opacity : 'nofader'`);
  await shot("01a-boot-early");
  check("1 boot early: fader black (opacity 1) or title not yet shown", o0 === "1" || o0 === "nofader", "opacity=" + o0);
  check("1 boot: title ready log", await waitLog("title ready"));
  check("1 boot: title visible (fade in done)", await waitLog("title visible"));
  await sleep(200); await shot("01b-title");
  check("1 boot: fader transparent after fade", (await op()) === 0, "opacity=" + (await op()));
  const btns = await ev(`[...document.querySelectorAll('#ui .title .btn')].filter(b=>b.offsetParent!==null).map(b=>b.textContent.trim()).join(',')`);
  check("1 boot: Start and Stages visible", btns.includes("Start") && btns.includes("Stages"), btns);

  // 6 stage panel
  await clickBtn("#ui .title", "Stages"); await sleep(300); await shot("06a-panel");
  const locked = await ev(`[...document.querySelectorAll('.stage-panel .btn')].map(b=>b.dataset.stage+':'+(b.disabled?'disabled':'ok')+(b.classList.contains('locked')?'/locked':'')).join(' ')`);
  console.log("panel:", locked);
  check("6 panel: snow and candy locked+disabled", /snow:disabled\/locked/.test(locked) && /candy:disabled\/locked/.test(locked), locked);
  const nBefore = count("start: fade out");
  await ev(`document.querySelector('.stage-panel .btn[data-stage=snow]').click()`);
  await ev(`document.querySelector('.stage-panel .btn[data-stage=candy]').click()`);
  await sleep(1200);
  check("6 panel: clicking locked stage starts nothing", count("start: fade out") === nBefore && (await op()) === 0, "opacity=" + (await op()));
  await clickBtn(".stage-panel", "Back"); await sleep(300);
  check("6 panel: Back closes panel", (await ev(`document.querySelector('.stage-panel').style.display`)) === "none");
  await clickBtn("#ui .title", "Stages"); await sleep(300);
  await key("Escape", "Escape"); await sleep(300);
  check("6 panel: Esc closes panel", (await ev(`document.querySelector('.stage-panel').style.display`)) === "none");

  // 2 start + 7 repeat taps
  logs = [];
  await ev(`(()=>{const b=[...document.querySelectorAll('#ui .title .btn')].find(b=>b.textContent.trim()==='Start');for(let i=0;i<6;i++)setTimeout(()=>b.click(),i*100);})()`);
  await sleep(300); await shot("02a-fading-out");
  await sleep(1200); await shot("02b-black-loading");
  const o1 = await op();
  check("2 start: black during loading", o1 === 1 || (await ev(`document.querySelector('.fader .loading').classList.contains('on')`)), "opacity=" + o1);
  check("2 start: fade in done", await waitLog("start: fade in done"));
  await sleep(300); await shot("02c-game");
  check("2 start: fader transparent and non-blocking", (await op()) === 0 && (await ptr()) === "none", `opacity=${await op()} pe=${await ptr()}`);
  check("7 repeated taps: exactly one load started", count("start: fade out") === 1 && count("start: ready") === 1, `fadeout=${count("start: fade out")} ready=${count("start: ready")}`);
  console.log(logs.filter((l) => /Super Koy/.test(l)).join("\n"));
  check("2 game state playing", (await ev(`window.skaGame.debug.state()`)) === "playing");
  // tap works: pause button
  check("2 pause button clickable", await clickBtn("#ui", "❚❚")); await sleep(400);
  check("2 state paused after tap", (await ev(`window.skaGame.debug.state()`)) === "paused");
  await shot("02d-paused");

  // 3 pause -> title -> start again
  logs = [];
  await clickBtn("#ui", "Back to title");
  let maxOp = 0, sawMid = false;
  for (let i = 0; i < 25; i++) { const v = await op(); if (v > maxOp) maxOp = v; if (v > 0.1 && v < 0.9) sawMid = true; if (i % 5 === 0) console.log('leave sample', i, v, Math.round(performance.now())); if (i === 5) await shot("03a-leave-fading"); await sleep(40); }
  check("3 leave: fades to black (max opacity >=0.99, saw intermediate)", maxOp >= 0.99 && sawMid, "max=" + maxOp + " mid=" + sawMid);
  check("3 leave: title visible log", await waitLog("leave: title visible"));
  await sleep(200); await shot("03b-title-again");
  check("3 leave: title buttons visible, fader clear", (await op()) === 0 && (await ev(`[...document.querySelectorAll('#ui .title .btn')].some(b=>b.offsetParent!==null&&b.textContent.trim()==='Start')`)));
  logs = [];
  await clickBtn("#ui .title", "Start");
  check("3 second start: fade in done", await waitLog("start: fade in done", 900));
  await sleep(300); await shot("03c-second-game");
  check("3 second start: state playing, fader clear", (await ev(`window.skaGame.debug.state()`)) === "playing" && (await op()) === 0);
  console.log(logs.filter((l) => /Super Koy/.test(l)).join("\n"));

  // 4 stage clear
  const railInfo = await ev(`(()=>{const r=window.skaGame.debug.rail();return r?JSON.stringify(Object.keys(r))+' '+JSON.stringify(r).slice(0,300):null})()`);
  
  const goalTry = await ev(`(()=>{const r=window.skaGame.debug.rail();const p=r[r.length-1];window.skaGame.debug.teleport(p[0],p[1]+1,p[2]);return JSON.stringify(p)})()`);
  console.log("teleport to rail end", goalTry);
  let cleared = false;
  for (let k = 0; k < 40 && !cleared; k++) { for (let i = 0; i < 6; i++) { if ((await ev(`window.skaGame.debug.state()`)) === "clear") { cleared = true; break; } await sleep(150); } if (!cleared) await ev(`(()=>{const r=window.skaGame.debug.rail();const p=r[Math.max(0,r.length-1-${k+1}*2)];window.skaGame.debug.teleport(p[0],p[1]+1,p[2])})()`); }
  await shot("04a-clear");
  check("4 stage clear reached by teleport", cleared, "state=" + (await ev(`window.skaGame.debug.state()`)));
  if (cleared) {
    logs = [];
    await clickBtn("#ui", "Back to title");
    check("4 clear -> title: title visible", await waitLog("leave: title visible"));
    await sleep(200); await shot("04b-title-after-clear");
    check("4 clear -> title: fader clear, Start visible", (await op()) === 0 && (await ev(`[...document.querySelectorAll('#ui .title .btn')].some(b=>b.offsetParent!==null&&b.textContent.trim()==='Start')`)));
    await clickBtn("#ui .title", "Stages"); await sleep(300); await shot("04c-panel-unlocked");
    console.log("panel after clear:", await ev(`[...document.querySelectorAll('.stage-panel .btn')].map(b=>b.dataset.stage+':'+(b.disabled?'disabled':'ok')).join(' ')`));
  }

  // 5 skipped (out of scope per Commander)

  console.log("---- console/page errors ----");
  console.log(allErrors.length ? allErrors.join("\n") : "none");
  console.log(`TOTAL ${results.filter((r) => r.ok).length} pass, ${results.filter((r) => !r.ok).length} fail`);
} catch (e) { console.log("SCRIPT ERROR", e); console.log(allErrors.join("\n")); } finally { try { ws.close(); } catch (e) {} chrome.kill(); }

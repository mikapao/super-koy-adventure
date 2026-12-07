// T66 screenshots + flow checks: node shots.mjs <outDir>   (dev server on :5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".";
mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t66-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); let logs = [];
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const btn = (txt, scope = "#ui") => ev(`(()=>{const b=[...document.querySelectorAll('${scope} .btn')].find(b=>b.textContent===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true;})()`);
const until = async (cond, ms = 60000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(cond).catch(() => false)) return true; await sleep(100); } return false; };
const playing = `window.skaGame && window.skaGame.debug && window.skaGame.debug.state()==='playing' && !document.querySelector('.fader.on')`;
const nav = async (url) => { logs = []; await send("Page.navigate", { url }); await sleep(800); await until(`!!document.querySelector('#ui .title')`, 20000); };
const res = {};
try {
  await send("Runtime.enable"); await send("Page.enable");
  await size(1280, 720);
  const B = "http://localhost:5180/";
  // 1. no ?dev: no Dev button anywhere
  await nav(B + "?stats&gfx=low"); await sleep(2500);
  res.noDevTitleBtn = await ev(`!document.querySelector('#ui .dev-btn')`);
  await shot("00-title-no-dev-no-save");
  // 2. ?dev: title has Dev button, no Continue yet
  await ev(`localStorage.clear()`);
  await nav(B + "?dev&stats&gfx=low"); await sleep(2500);
  res.devBtn = await ev(`!!document.querySelector('#ui .dev-btn')`);
  res.continueHiddenNoSave = await ev(`document.querySelector('.continue-wrap').style.display`);
  await shot("01-title-dev-no-save-1280x720");
  await btn("Dev"); await sleep(1500);
  await shot("02-dev-panel-1280x720");
  res.panelButtons = await ev(`[...document.querySelectorAll('.dev-panel .btn')].map(b=>b.textContent).join(',')`);
  res.panelMsgs = await ev(`[...document.querySelectorAll('.dev-panel .dev-msg')].map(b=>b.textContent).join(' | ')`);
  res.minBtnH = await ev(`Math.min(...[...document.querySelectorAll('.dev-panel .btn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height))`);
  await size(915, 412); await sleep(500); await shot("03-dev-panel-915x412");
  res.minBtnH412 = await ev(`Math.min(...[...document.querySelectorAll('.dev-panel .btn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height))`);
  // toggles
  await btn("Skip story: Off", ".dev-panel"); await btn("Can't get hurt: Off", ".dev-panel"); await btn("Show fps: Off", ".dev-panel");
  res.devKey = await ev(`localStorage.getItem('superKoyAdventure.dev')`);
  await btn("Unlock all stages", ".dev-panel");
  res.unlock = await ev(`localStorage.getItem('superKoyAdventure.progress')`);
  await sleep(700); await shot("04-dev-panel-toggled-915x412");
  // 3. jump to CP3
  await size(1280, 720);
  await btn("CP3", ".dev-panel");
  res.cp3Playing = await until(playing, 90000);
  await sleep(1500); await shot("05-cp3-jump-1280x720");
  res.cp3Pos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  res.cp3Saved = await ev(`localStorage.getItem('superKoyAdventure.progress')`);
  res.storyShownOnJump = await ev(`getComputedStyle(document.querySelector('#ui .screen.story')||document.body).display`);
  await size(915, 412); await sleep(500); await shot("06-cp3-jump-915x412");
  // 4. pause -> Dev -> End zone
  await size(1280, 720);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(600); await shot("07-pause-menu-with-dev");
  res.pauseHasDev = await btn("Dev");
  await sleep(1500); await shot("08-dev-panel-from-pause");
  await btn("End zone", ".dev-panel");
  res.endPlaying = await until(playing, 90000);
  await sleep(2500); await shot("09-end-zone-1280x720");
  res.endPos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  res.goal = await ev(`JSON.stringify(window.skaGame.debug.goal())`);
  await size(915, 412); await sleep(500); await shot("10-end-zone-915x412");
  res.stateAfterEnd = await ev(`window.skaGame.debug.state()`);
  // 5. refresh -> Continue
  await size(1280, 720);
  await ev(`localStorage.setItem('superKoyAdventure.progress', JSON.stringify({unlocked:['forest','snow','candy'],checkpoint:{stage:'forest',index:2}}))`);
  await nav(B + "?stats&gfx=low"); await sleep(2500);
  res.continueLine = await ev(`document.querySelector('.continue-line').textContent`);
  res.titleButtons = await ev(`[...document.querySelectorAll('#ui .title .btn')].map(b=>b.textContent).join(',')`);
  res.devBtnWithoutDev = await ev(`!!document.querySelector('#ui .dev-btn')`);
  await shot("11-title-continue-1280x720");
  await size(915, 412); await sleep(500); await shot("12-title-continue-915x412");
  await size(1280, 720);
  res.firstFocus = await ev(`document.activeElement.textContent`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "ArrowDown", key: "ArrowDown", windowsVirtualKeyCode: 40 }); await send("Input.dispatchKeyEvent", { type: "keyUp", code: "ArrowDown", key: "ArrowDown", windowsVirtualKeyCode: 40 });
  res.secondFocus = await ev(`document.activeElement.textContent`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "ArrowUp", key: "ArrowUp", windowsVirtualKeyCode: 38 }); await send("Input.dispatchKeyEvent", { type: "keyUp", code: "ArrowUp", key: "ArrowUp", windowsVirtualKeyCode: 38 });
  await btn("Continue");
  await sleep(1200);
  res.storyAfterContinue = await ev(`getComputedStyle(document.querySelector('#ui .screen.story')).display`);
  res.contPlaying = await until(playing, 90000);
  await sleep(1500); await shot("13-after-continue-1280x720");
  res.contPos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  res.contSamePlaceAsCP3Jump = res.cp3Pos;
  // 6. Start shows the intro story and clears the checkpoint
  await ev(`localStorage.setItem('superKoyAdventure.progress', JSON.stringify({unlocked:['forest'],checkpoint:{stage:'forest',index:2}}))`);
  await nav(B + "?stats&gfx=low"); await sleep(2500);
  await btn("Start"); await until(`getComputedStyle(document.querySelector('#ui .screen.story')).display!=='none'`, 20000); await sleep(1500);
  res.storyOnStart = await ev(`getComputedStyle(document.querySelector('#ui .screen.story')).display`);
  res.savedAfterStart = await ev(`localStorage.getItem('superKoyAdventure.progress')`);
  await shot("14-start-intro-story");
  // 7. ?stage=forest&cp=3 URL form
  await nav(B + "?stage=forest&cp=3&stats&gfx=low");
  res.urlCpPlaying = await until(playing, 90000);
  res.urlCpPos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  // 8. Reset save
  await nav(B + "?dev&stats&gfx=low"); await sleep(2500);
  await btn("Dev"); await sleep(1200);
  await btn("Reset save", ".dev-panel"); await sleep(300);
  await shot("15-reset-confirm");
  await btn("Yes, reset", ".dev-panel"); await sleep(2500);
  res.afterReset = await ev(`JSON.stringify(Object.keys(localStorage))`);
  res.afterResetUrl = await ev(`location.search`);
  console.log(JSON.stringify(res, null, 1));
  console.log("errors:", logs.filter((l) => /EXC|rror/.test(l)).join("\n") || "none");
} finally { try { ws.close(); } catch (e) {} chrome.kill(); }

// T66 independent acceptance checks (Logic Tester). Headless Chrome over the DevTools protocol.
// Usage: node team/reports/T66-test/check.mjs <outDir>   (dev server must run on http://localhost:5180/)
// Reads only; prints one PASS/FAIL line per check and a JSON dump of the raw values.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
mkdirSync(outDir, { recursive: true });
const port = 9800 + Math.floor(Math.random() * 150);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t66test-chrome-" + port);
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")),
  ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
   "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio",
   "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 60; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {}
  await sleep(200);
}
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
const shot = async (n) => writeFileSync(join(outDir, n + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
// JSON.stringify keeps apostrophes safe ("Can't get hurt") inside the evaluated expression.
const btn = (txt, scope = "#ui") => ev(`(()=>{const t=${JSON.stringify(txt)}; const b=[...document.querySelectorAll(${JSON.stringify(scope + " .btn")})].find(b=>b.textContent===t); if(!b) return false; b.click(); return true;})()`);
const until = async (cond, ms = 60000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(cond).catch(() => false)) return true; await sleep(100); } return false; };
const playing = `!!(window.skaGame && window.skaGame.debug && window.skaGame.debug.state()==='playing' && !document.querySelector('.fader.on'))`;
const B = "http://localhost:5180/";
const nav = async (url) => { await send("Page.navigate", { url }); await sleep(900); await until(`!!document.querySelector('#ui .title')`, 30000); await sleep(600); };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const readProgress = () => ev(`localStorage.getItem('superKoyAdventure.progress')`);

const results = [];
const check = (id, name, ok, evidence) => { results.push({ id, name, ok: !!ok, evidence }); console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name} :: ${evidence}`); };
const raw = {};

try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  // A. No Dev button without ?dev (title, and pause menu during play).
  await ev(`localStorage.clear()`);
  await nav(B + "?stats&gfx=low");
  raw.A_titleButtons = await ev(`[...document.querySelectorAll('#ui button')].map(b=>b.textContent).join(',')`);
  await shot("A-title-no-dev");
  check("A1", "no Dev button on title without ?dev", !raw.A_titleButtons.split(",").includes("Dev") && !(await ev(`!!document.querySelector('.dev-btn')`)), `buttons: ${raw.A_titleButtons}`);
  await nav(B + "?stage=forest&stats&gfx=low");
  await until(playing, 90000);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(700);
  raw.A_pauseButtons = await ev(`[...document.querySelectorAll('#ui button')].map(b=>b.textContent).join(',')`);
  await shot("A-pause-no-dev");
  check("A2", "no Dev button in pause menu without ?dev", !raw.A_pauseButtons.split(",").includes("Dev") && !(await ev(`!!document.querySelector('.dev-btn')`)), `buttons: ${raw.A_pauseButtons}`);
  check("A3", "no dev panel element without ?dev", !(await ev(`!!document.querySelector('.dev-panel')`)), "querySelector('.dev-panel')");

  // B. Checkpoint save via a CP jump from the dev panel, then reload -> Continue label.
  await ev(`localStorage.clear()`);
  await nav(B + "?dev&stats&gfx=low");
  await btn("Dev"); await sleep(1000);
  await btn("CP3", ".dev-panel");
  raw.B_cp3Playing = await until(playing, 90000);
  await sleep(1500);
  raw.B_cpPos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  raw.B_saveAfterJump = await readProgress();
  const saved = JSON.parse(raw.B_saveAfterJump || "null");
  check("B1", "checkpoint 3 touch/jump saves {stage:'forest', index:2}", saved && saved.checkpoint && saved.checkpoint.stage === "forest" && saved.checkpoint.index === 2, `storage: ${raw.B_saveAfterJump}`);

  await nav(B + "?stats&gfx=low"); // reload, no ?dev
  raw.B_contLine = await ev(`document.querySelector('.continue-line') && document.querySelector('.continue-line').textContent`);
  raw.B_titleButtons = await ev(`[...document.querySelectorAll('#ui .title .btn')].map(b=>b.textContent).join(',')`);
  raw.B_contVisible = await ev(`(()=>{const w=document.querySelector('.continue-wrap'); return w ? w.style.display : 'missing'})()`);
  raw.B_devAfterReload = await ev(`!!document.querySelector('.dev-btn')`);
  await shot("B-title-continue");
  check("B2", "title shows Continue line 'Magical Forest - checkpoint 3' after reload", raw.B_contLine === "Magical Forest - checkpoint 3", `line: ${JSON.stringify(raw.B_contLine)}; buttons: ${raw.B_titleButtons}; wrap display: ${raw.B_contVisible}`);
  check("B3", "Continue is the first title button, above Start", raw.B_titleButtons.split(",")[0] === "Continue", `buttons: ${raw.B_titleButtons}`);
  check("B4", "still no Dev button after reload without ?dev", raw.B_devAfterReload === false, `dev-btn present: ${raw.B_devAfterReload}`);

  // Continue: no intro story, lands at the checkpoint.
  await btn("Continue");
  let storyEverShown = false;
  for (let i = 0; i < 60; i++) {
    if (await ev(`(()=>{const s=document.querySelector('#ui .screen.story'); return !!s && getComputedStyle(s).display!=='none'})()`)) storyEverShown = true;
    await sleep(200);
    if (await ev(playing).catch(() => false)) break;
  }
  await sleep(800);
  raw.B_contState = await ev(`window.skaGame.debug.state()`);
  raw.B_contPos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  await shot("B-after-continue");
  const pA = JSON.parse(raw.B_cpPos), pB = JSON.parse(raw.B_contPos);
  check("B5", "Continue shows no intro story", !storyEverShown, `story screen shown during Continue: ${storyEverShown}`);
  check("B6", "Continue reaches playing state", raw.B_contState === "playing", `state: ${raw.B_contState}`);
  check("B7", "Continue lands at the checkpoint (within 3 m of the CP3 jump spot)", dist2(pA, pB) < 3, `CP3 jump pos ${JSON.stringify(pA)}; Continue pos ${JSON.stringify(pB)}; horizontal dist ${dist2(pA, pB).toFixed(2)} m`);

  // C. Start plays the intro and clears the saved checkpoint.
  await ev(`localStorage.setItem('superKoyAdventure.progress', JSON.stringify({unlocked:['forest'],checkpoint:{stage:'forest',index:2}}))`);
  await nav(B + "?stats&gfx=low");
  await btn("Start");
  const storyShown = await until(`(()=>{const s=document.querySelector('#ui .screen.story'); return !!s && getComputedStyle(s).display!=='none'})()`, 30000);
  await sleep(1000);
  raw.C_saveAfterStart = await readProgress();
  await shot("C-start-intro");
  check("C1", "Start shows the intro story", storyShown, `story visible: ${storyShown}`);
  const cleared = !raw.C_saveAfterStart || !JSON.parse(raw.C_saveAfterStart).checkpoint;
  check("C2", "Start clears the saved checkpoint", cleared, `storage after Start: ${raw.C_saveAfterStart}`);

  // D. ?stage=forest&cp=end lands near the goal.
  await nav(B + "?stage=forest&cp=end&stats&gfx=low");
  const endPlaying = await until(playing, 90000);
  await sleep(1500);
  raw.D_pos = await ev(`JSON.stringify(window.skaGame.debug.pos())`);
  raw.D_goal = await ev(`JSON.stringify(window.skaGame.debug.goal())`);
  await shot("D-cp-end");
  const pD = JSON.parse(raw.D_pos), gD = JSON.parse(raw.D_goal);
  const dEnd = dist2(pD, gD);
  check("D1", "?stage=forest&cp=end starts playing", endPlaying, `playing: ${endPlaying}`);
  check("D2", "?stage=forest&cp=end lands 8-16 m (flat) from the goal", dEnd >= 8 && dEnd <= 16, `pos ${JSON.stringify(pD)}; goal ${JSON.stringify(gD)}; flat dist ${dEnd.toFixed(2)} m`);

  // E. Can't get hurt keeps hearts. Control first (invincible off), then on.
  const heartsNow = () => ev(`document.querySelectorAll('#ui .heart:not(.empty)').length`);
  // E0. The panel toggle itself (title -> Dev -> Can't get hurt), read back from storage.
  await ev(`localStorage.clear()`);
  await nav(B + "?dev&stats&gfx=low");
  await btn("Dev"); await sleep(900);
  const tg1 = await btn("Can't get hurt: Off", ".dev-panel"); await sleep(300);
  raw.E0_label = await ev(`[...document.querySelectorAll('.dev-panel .btn')].map(b=>b.textContent).filter(t=>t.startsWith("Can't")).join('')`);
  raw.E0_store = await ev(`localStorage.getItem('superKoyAdventure.dev')`);
  check("E0", "panel toggle Can't get hurt turns on and is saved", tg1 === true && raw.E0_label === "Can't get hurt: On" && JSON.parse(raw.E0_store).invincible === true, `label ${JSON.stringify(raw.E0_label)}; stored ${raw.E0_store}`);
  await ev(`localStorage.setItem('superKoyAdventure.dev', JSON.stringify({skipStory:true,invincible:false,fps:false}))`);
  await nav(B + "?dev&stage=forest&stats&gfx=low");
  await until(playing, 90000);
  await sleep(800);
  raw.E_hasDamage = await ev(`typeof window.skaGame.damagePlayer`);
  raw.E_debugHasDamage = await ev(`typeof (window.skaGame.debug && window.skaGame.debug.damagePlayer)`);
  const h0 = await heartsNow();
  const r1 = await ev(`window.skaGame.damagePlayer()`);
  await sleep(300);
  const h1 = await heartsNow();
  check("E1", "control: with Can't get hurt off, a hit takes a heart", r1 === "hurt" && h1 === h0 - 1, `hearts ${h0} -> ${h1}, damagePlayer returned ${r1}`);

  await ev(`localStorage.setItem('superKoyAdventure.dev', JSON.stringify({skipStory:true,invincible:true,fps:false}))`);
  await nav(B + "?dev&stage=forest&stats&gfx=low");
  await until(playing, 90000);
  await sleep(800);
  const g0 = await heartsNow();
  const results3 = [];
  for (let i = 0; i < 3; i++) { results3.push(await ev(`window.skaGame.damagePlayer()`)); await sleep(400); }
  const g1 = await heartsNow();
  await shot("E-cant-get-hurt");
  check("E2", "Can't get hurt: hits take no hearts", g1 === g0 && results3.every((r) => r === "ignored"), `hearts ${g0} -> ${g1} after 3 hits; returns ${results3.join(",")}`);
  check("E3", "damagePlayer is on window.skaGame.debug (acceptance wording)", raw.E_debugHasDamage === "function", `typeof window.skaGame.debug.damagePlayer = ${raw.E_debugHasDamage}; typeof window.skaGame.damagePlayer = ${raw.E_hasDamage}`);

  // Cleanup: leave the browser state as found (clear test keys).
  await ev(`localStorage.clear()`);
  if (logs.length) console.log("page exceptions:\n" + logs.join("\n"));
  else console.log("page exceptions: none");
} catch (err) {
  console.log("SCRIPT ERROR " + (err && err.stack || err));
  results.push({ id: "X", name: "script", ok: false, evidence: String(err) });
} finally {
  writeFileSync(join(outDir, "check-raw.json"), JSON.stringify({ results, raw, exceptions: logs }, null, 1));
  try { ws.close(); } catch (e) {}
  chrome.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`TOTAL ${results.length - failed} pass, ${failed} fail`);
}

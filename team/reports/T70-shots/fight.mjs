// T70 boss fight check: headless Chrome via CDP against the running dev server (:5180).
// node fight.mjs <gfx high|low> <outDir>   env HURT=1: Can't get hurt off (rocks cost hearts, tests the reset)
// Jumps to the arena checkpoint (&cp=end), walks over the trigger line, holds the shot key and plays the whole fight.
// Prints phases with times, shader compiles after the first play frame, and saves screenshots.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const gfx = process.argv[2] || "high";
const outDir = process.argv[3] || ".";
const hurt = !!process.env.HURT;
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t70-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: process.env.CHROME_LOG ? "inherit" : "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 200; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch (e) { /* not up */ }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
  });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
const instrument = readFileSync(new URL("../T49-shots/tools/inst.js", import.meta.url), "utf8");
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${gfx}-${name}.png`), Buffer.from(r.result.data, "base64"));
}
const key = (type) => send("Input.dispatchKeyEvent", { type, code: "KeyJ", key: "j", windowsVirtualKeyCode: 74 });
const B = `window.skaGame.debug.boss()`;
const info = () => ev(`(()=>{const b=${B}; if(!b) return null; return {phase:b.phase, round:b.round, fenceHp:b.fenceHp, bearHp:b.bearHp, rocks:b.rocks.map(r=>r.state+':'+r.t.toFixed(2)), state:window.skaGame.debug.state(), hearts:document.querySelectorAll('.hearts .heart:not(.empty)').length, audio:JSON.stringify(window.skaGame.debug.audio?window.skaGame.debug.audio():null), bar:(()=>{const e=document.querySelector('.bossbar'); return e? getComputedStyle(e).display+'@'+e.style.left+','+e.style.top : 'none';})()};})()`);

const out = { gfx, hurt, events: [] };
const t0 = Date.now();
const note = (what, extra) => out.events.push({ s: ((Date.now() - t0) / 1000).toFixed(1), what, ...extra });
try {
  await connect();
  await send("Runtime.enable");
  await send("Page.enable");
  if (process.env.TOUCH) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }); // T76: shows the touch buttons (the gate button)
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument + `;try{localStorage.setItem("superKoyAdventure.dev", JSON.stringify({skipStory:${!process.env.STORY}, invincible:${!hurt}, fps:false}))}catch(e){}` });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=forest&stats&dev&gfx=${gfx}&cp=end` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && ${B})`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  note("loaded", await info());
  await shot("1-entrance");
  // Walk 12 m towards the fence (over the trigger line at +4 m).
  await ev(`(()=>{const d=window.skaGame.debug, p=d.pos(), f=${B}.def.fence, dx=f.x-p.x, dz=f.z-p.z, L=Math.hypot(dx,dz); d.teleport(p.x+dx/L*12, p.y+0.6, p.z+dz/L*12);})()`);
  await sleep(800);
  if (process.env.STORY) { // T75: the forest-boss story plays first: screenshots during it, then wait for the fight
    for (let i = 0; i < 60; i++) { await sleep(500); if (i === 0) await shot("story-0"); if (i % 5 === 3) await shot("story-" + i); const s = await info(); if (s.phase === "fence") { note("fight started after the story", { s: i / 2 }); break; } }
    await sleep(1500);
    await shot("story-after");
    process.env.STORY_ONLY && (await (async () => { throw new Error("story only: stop"); })());
  }
  note("crossed the line", await info());
  // Wait for a rock in the air for the fence screenshot.
  for (let i = 0; i < 80; i++) { const s = await info(); if (s.rocks.some((r) => r.startsWith("flying:") && Number(r.split(":")[1]) > 0.5)) break; await sleep(100); }
  await shot("2-fence-rock");
  note("rock in the air", await info());
  if (hurt) { // stand still and let the rocks land on Mikoy, until the fight resets (out of hearts)
    for (let i = 0; i < 400; i++) { const s = await info(); if (s.phase === "idle") { note("reset to idle (out of hearts)", s); break; } await sleep(100); }
    await sleep(1000);
    await shot("3-after-reset");
    note("after reset", await info());
  } else {
    await key("keyDown");
    let last = "", shotHalf = false, deadline = Date.now() + 240000;
    while (Date.now() < deadline) {
      const s = await info();
      const tag = s.phase + s.round;
      if (tag !== last) { note("phase", s); last = tag; if (s.phase === "open" && s.round === 1) { await sleep(400); await shot("4-open-bear"); } if (s.phase === "rebuild" && s.round === 1) { await sleep(900); await shot("5-rebuild"); } }
      if (!shotHalf && s.phase === "fence" && s.fenceHp <= 12) { shotHalf = true; await shot("3-fence-damaged"); note("fence half", s); }
      if (s.phase === "defeated") break;
      await sleep(100);
    }
    await key("keyUp");
    await sleep(600);
    await shot("6-defeated");
    note("end of fight", await info());
    // T76: the defeat -> 1.2 s bounce -> fade -> end scenes (STORY) -> back to play (state "playing", no big bear, no fence) ->
    // walk to the gate (teleport to its front), the button shows, press E -> the clear screen.
    let st = "";
    for (let i = 0; i < 400; i++) { // wait for the end of the end scenes (bossDone); with STORY take a picture every 2 s
      if (await ev("window.skaGame.debug.bossDone()")) break;
      if (process.env.STORY && i % 20 === 5) await shot("outro-" + i);
      await sleep(100);
    }
    st = await ev("window.skaGame.debug.state()");
    await sleep(1500);
    await shot("7-back-to-play");
    note("back to play", { state: st, ...(await info()), arena: await ev("window.skaGame.debug.arenaOn()") });
    const front = await ev(`(()=>{const g=window.skaGame.debug.goal(); const f={x:Math.sin(g.yaw||0), z:Math.cos(g.yaw||0)}; const d=0.65-1.2; return {x:g.x+f.x*d, y:g.y+0.8, z:g.z+f.z*d};})()`);
    await ev(`window.skaGame.debug.teleport(${front.x}, ${front.y}, ${front.z})`);
    await sleep(1500);
    const btn = () => ev(`(()=>{const b=document.getElementById('btn-interact'); const h=document.querySelector('.gatehint'); return {button: b.className, hint: h ? getComputedStyle(h).display + '@' + h.style.left + ',' + h.style.top : 'none', hintText: h ? h.textContent : ''};})()`);
    note("near the gate", await btn());
    await shot("8-near-gate");
    await send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyE", key: "e", windowsVirtualKeyCode: 69 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyE", key: "e", windowsVirtualKeyCode: 69 });
    await sleep(400);
    await shot("9-gate-sparkles");
    for (let i = 0; i < 100; i++) { st = await ev("window.skaGame.debug.state()"); if (st === "clear") break; await sleep(100); }
    await sleep(2500);
    await shot("10-clear");
    note("after the gate", { state: st });
  }
  const all = await ev(`window.__links`);
  const gaps = await ev(`window.__gaps`);
  const after = all.filter((l) => l.frame > playFrame);
  out.shaderCompilesAfterFirstFrame = after.length;
  out.after = after.map((l) => `f${l.frame}:${l.wait ?? l.ms}ms`);
  out.maxFrameGapMs = Math.round(Math.max(...gaps));
  out.gapsOver100 = gaps.filter((g) => g > 100).length;
  out.logs = logs.filter((l) => !/^log: \[stats\]/.test(l)).slice(0, 30);
  console.log(JSON.stringify(out, null, 1));
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

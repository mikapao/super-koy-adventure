// T73 boss fight check (copy of T70-shots/fight.mjs with the T73 shots): headless Chrome via CDP against the dev server (:5180).
// node team/reports/T73-shots/fight.mjs <gfx high|low> <outDir>   env HURT=1: Can't get hurt off
// Extra T73 shots (each also as a 3x -zoom of the bear's area), taken with the frame loop frozen: <gfx>-w1-windup-mid,
// -w1-windup-end, -w1-launch (Mikoy in front), -w2-side-windup-end (Mikoy 5 m to the side: the bear turns to her),
// <gfx>-4-open-bear (sitting, dizzy stars).
// Jumps to the arena checkpoint (&cp=end), walks over the trigger line, holds the shot key and plays the whole fight.
// Prints phases with times, shader compiles after the first play frame, and saves screenshots.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const gfx = process.argv[2] || "high";
const outDir = process.argv[3] || ".";
const hurt = !!process.env.HURT;
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t73-chrome-" + port);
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
// waits until a rock is at a given state with t >= minT (seconds), polling quickly
async function waitRock(state, minT, maxT = 9) {
  for (let i = 0; i < 400; i++) {
    const r = await ev(`(()=>{const b=${"window.skaGame.debug.boss()"}; const k=b.rocks.find(r=>r.state===${JSON.stringify(state)} && r.t>=${minT} && r.t<${maxT}); return k? k.t : null;})()`);
    if (r !== null) return r;
    await sleep(15);
  }
  return null;
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${gfx}-${name}.png`), Buffer.from(r.result.data, "base64"));
  // T73: a 3x close-up of the bear's area (top middle of the 960x540 view)
  const z = await send("Page.captureScreenshot", { format: "png", clip: { x: 230, y: 10, width: 400, height: 200, scale: 3 } });
  writeFileSync(join(outDir, `${gfx}-${name}-zoom.png`), Buffer.from(z.result.data, "base64"));
}
const key = (type) => send("Input.dispatchKeyEvent", { type, code: "KeyJ", key: "j", windowsVirtualKeyCode: 74 });
const B = `window.skaGame.debug.boss()`;
const info = () => ev(`(()=>{const b=${B}; if(!b) return null; return {phase:b.phase, round:b.round, fenceHp:b.fenceHp, bearHp:b.bearHp, rocks:b.rocks.map(r=>r.state+':'+r.t.toFixed(2)), state:window.skaGame.debug.state(), hearts:document.querySelectorAll('.hearts .heart:not(.empty)').length, bar:(()=>{const e=document.querySelector('.bossbar'); return e? getComputedStyle(e).display+'@'+e.style.left+','+e.style.top : 'none';})()};})()`);

const out = { gfx, hurt, events: [] };
const t0 = Date.now();
const note = (what, extra) => out.events.push({ s: ((Date.now() - t0) / 1000).toFixed(1), what, ...extra });
try {
  await connect();
  await send("Runtime.enable");
  await send("Page.enable");
  const hold = `;(()=>{const raf=window.requestAnimationFrame.bind(window); window.requestAnimationFrame=(cb)=>raf((t)=>{ if(window.__held) return window.requestAnimationFrame(cb); cb(t); try{ if(window.__holdIf && window.__holdIf()) window.__held=true; }catch(e){} });})();`;
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument + hold + `;try{localStorage.setItem("superKoyAdventure.dev", JSON.stringify({skipStory:true, invincible:${!hurt}, fps:false}))}catch(e){}` });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=forest&stats&dev&gfx=${gfx}&cp=end` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && ${B})`)) break; } catch (e) { } }
  const playFrame = await ev("window.__playFrame");
  await sleep(1500);
  note("loaded", await info());
  await shot("1-entrance");
  // Walk 12 m towards the fence (over the trigger line at +4 m).
  await ev(`(()=>{const d=window.skaGame.debug, p=d.pos(), f=${B}.def.fence, dx=f.x-p.x, dz=f.z-p.z, L=Math.hypot(dx,dz); d.teleport(p.x+dx/L*12, p.y+0.6, p.z+dz/L*12);})()`);
  await sleep(800);
  note("crossed the line", await info());
  // Wait for a rock in the air for the fence screenshot.
  for (let i = 0; i < 80; i++) { const s = await info(); if (s.rocks.some((r) => r.startsWith("flying:") && Number(r.split(":")[1]) > 0.5)) break; await sleep(100); }
  await shot("2-fence-rock");
  note("rock in the air", await info());
  // T73: windup with Mikoy in front, then from the side (the bear turns to her), then the launch
  // The game runs at ~5 fps in software rendering and a screenshot costs ~1 s, so freeze the frame loop (the rAF hook
  // below) on the first frame where the condition holds, take the shot, then let it run on.
  async function freezeShot(name, cond) {
    await ev(`window.__held=false; window.__holdIf=(${cond});`);
    for (let i = 0; i < 600 && !(await ev("window.__held")); i++) await sleep(20);
    const st = await ev(`(()=>{const b=${B}; return b.rocks.map(r=>r.state+':'+r.t.toFixed(2)).join(' ');})()`);
    await shot(name);
    await ev("window.__holdIf=null; window.__held=false;");
    return st;
  }
  const W = (lo, hi) => `()=>{const b=window.skaGame.debug.boss(); return b.rocks.some(r=>r.state==="windup"&&r.t>=${lo}&&r.t<${hi});}`;
  const F = (lo, hi) => `()=>{const b=window.skaGame.debug.boss(); return b.rocks.some(r=>r.state==="flying"&&r.t>=${lo}&&r.t<${hi});}`;
  note("w1 front", { mid: await freezeShot("w1-windup-mid", W(0.18, 0.3)), end: await freezeShot("w1-windup-end", W(0.3, 0.5)), launch: await freezeShot("w1-launch", F(0.05, 0.14)) });
  await ev(`(()=>{const d=window.skaGame.debug, p=d.pos(), b=${B}.def, fx=b.fence.x-p.x, fz=b.fence.z-p.z, L=Math.hypot(fx,fz), rx=fz/L, rz=-fx/L; d.teleport(p.x+rx*5, p.y+0.6, p.z+rz*5);})()`);
  await sleep(1500);
  note("w2 side", { end: await freezeShot("w2-side-windup-end", W(0.3, 0.5)) });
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
      if (tag !== last) { note("phase", s); last = tag; if (s.phase === "open" && s.round === 1) { await sleep(1500); await shot("4-open-bear"); } if (s.phase === "rebuild" && s.round === 1) { await sleep(900); await shot("5-rebuild"); } }
      if (!shotHalf && s.phase === "fence" && s.fenceHp <= 12) { shotHalf = true; await shot("3-fence-damaged"); note("fence half", s); }
      if (s.phase === "defeated") break;
      await sleep(100);
    }
    await key("keyUp");
    await sleep(600);
    await shot("6-defeated");
    note("end of fight", await info());
    // T71: the defeat ends the stage by itself (fade -> end scenes -> clear screen), no walk to the goal.
    let st = "";
    for (let i = 0; i < 100; i++) { st = await ev("window.skaGame.debug.state()"); if (st === "clear") break; await sleep(100); }
    await sleep(2500);
    await shot("7-clear");
    note("after defeat", { state: st });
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

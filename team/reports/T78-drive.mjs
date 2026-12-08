// T78 audio check driver: plays the forest boss fight WITH the story (taps Space through it), logs boss music / stage music / sfx events.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t78-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const t0 = Date.now(); const lines = [];
const T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
const out = (s) => { lines.push(`${T()}s ${s}`); };
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" "); if (/boss music|\[sfx\]|shaders warmed|story/i.test(t) || m.params.type === "error") out("LOG " + t.slice(0, 200)); } else if (m.method === "Runtime.exceptionThrown") out("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const inst = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const B = "window.skaGame.debug.boss()";
const snap = () => ev(`(()=>{const d=window.skaGame.debug, b=${B}; const a=d.audio(); return {phase:b.phase, state:d.state(), bossMusic:{act:a.boss.active,pl:a.boss.playing,src:a.boss.sources,g:+a.boss.gain.toFixed(2)}, stageGains:a.stage.tracks.map(t=>(t.playing?'on':'off')+':'+t.gain.toFixed(2)).join(',')||'none', rocks:b.rocks.length};})()`);
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: inst + `;try{localStorage.setItem("superKoyAdventure.dev", JSON.stringify({skipStory:false, invincible:true, fps:false}))}catch(e){}` });
  await send("Page.navigate", { url: "http://localhost:5180/?stage=forest&stats&dev&gfx=high&cp=end" });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.__playFrame && window.skaGame && window.skaGame.debug && ${B})`)) break; } catch (e) {} }
  const pf = await ev("window.__playFrame");
  await key("keyDown", "ShiftLeft", "Shift", 16); await key("keyUp", "ShiftLeft", "Shift", 16); // a gesture: unlocks audio
  await sleep(4000);
  out("at arena entrance " + JSON.stringify(await snap()));
  await ev(`(()=>{const d=window.skaGame.debug, p=d.pos(), f=${B}.def.fence, dx=f.x-p.x, dz=f.z-p.z, L=Math.hypot(dx,dz); d.teleport(p.x+dx/L*12, p.y+0.6, p.z+dz/L*12);})()`);
  let last = "", lastSnap = 0, shooting = false, defeatedAt = 0, done = false;
  const deadline = Date.now() + 420000;
  while (Date.now() < deadline) {
    const s = await snap();
    const tag = s.phase + "/" + s.state;
    if (tag !== last || Date.now() - lastSnap > 5000) { out((tag !== last ? "STATE " : "      ") + JSON.stringify(s)); last = tag; lastSnap = Date.now(); }
    if (s.phase === "idle" && s.state === "paused") { await key("keyDown", "Space", " ", 32); await key("keyUp", "Space", " ", 32); } // tap through the story
    if ((s.phase === "fence" || s.phase === "open") && !shooting) { await key("keyDown", "KeyJ", "j", 74); shooting = true; }
    if (s.phase === "defeated") { if (shooting) { await key("keyUp", "KeyJ", "j", 74); shooting = false; } if (!defeatedAt) defeatedAt = Date.now(); await key("keyDown", "Space", " ", 32); await key("keyUp", "Space", " ", 32); }
    if (await ev("window.skaGame.debug.bossDone()")) { await sleep(2500); out("BACK TO PLAY " + JSON.stringify(await snap())); done = true; break; }
    await sleep(300);
  }
  out("done=" + done);
  const links = await ev("window.__links"); out("shader compiles after first play frame: " + links.filter((l) => l.frame > pf).length);
} catch (e) { out("ERROR " + e.message); } finally { console.log(lines.join("\n")); try { ws.close(); } catch (e) {} chrome.kill(); }

// T108 headless drive: snow stage shots (section starts, checkpoints, goal), falling keeps hearts, Stages panel, village cave -> snow.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T108-shots/drive.mjs   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T108-shots";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t108-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const nav = async (u) => { await send("Page.navigate", { url: u }); await sleep(2500); };
const waitPlay = async () => { for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} } await sleep(1500); };
const hearts = () => ev(`document.querySelectorAll('.hearts .heart:not(.empty)').length`);
const KEY = "superKoyAdventure.progress";
const out = {};
const quests = { v: 2, stage: "gateOpen", quests: Object.fromEntries(["wood", "fish", "maths", "cook"].map((q) => [q, { state: "thanked", count: q === "cook" ? 3 : q === "maths" ? 5 : 3 }])) };
const save = { unlocked: ["forest", "snow", "candy"], snowMapUnlocked: true, villageQuests: quests };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await nav("http://localhost:5180/?stats");
  await ev(`localStorage.clear(); localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify(save))})`);
  // 1. Stages panel with the snow row
  await nav("http://localhost:5180/?stats");
  await ev(`(document.querySelector('.tap, .tap-to-play, button.tap') || document.body).click()`);
  await key("keyDown", "Space", " ", 32); await key("keyUp", "Space", " ", 32);
  await sleep(3500);
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Stages')?.click()`);
  await sleep(2500);
  out.panel = await ev(`[...document.querySelectorAll('.stage-panel button')].map(b=>b.textContent).join(' ')`);
  await shot("1-stages-panel");
  // 2. direct snow, section starts / checkpoints / goal
  await nav("http://localhost:5180/?stage=snow&stats&gfx=high");
  await waitPlay();
  const playFrame = await ev("window.__playFrame");
  out.start = { pos: await ev(`${D}.pos()`), hearts: await hearts(), gems: await ev(`${D}.gems().total`) };
  await shot("2-start");
  const cps = await ev(`${D}.gems().checkpoints`);
  out.cps = cps.length;
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i];
    await ev(`${D}.teleport(${c.x}, ${c.y + 0.6}, ${c.z})`); await sleep(2500);
    await shot(`3-cp${i + 1}`);
  }
  const railAt = await ev(`(() => { const R = ${D}.rail(); const out = []; let c = 0; const want = [250, 1000, 2000, 3100, 4000]; let k = 0; for (let i = 1; i < R.length && k < want.length; i++) { c += Math.hypot(R[i][0] - R[i - 1][0], R[i][2] - R[i - 1][2]); if (c >= want[k]) { out.push(R[i]); k++; } } return out; })()`);
  for (let i = 0; i < railAt.length; i++) { const r = railAt[i]; await ev(`${D}.teleport(${r[0]}, ${r[1] + 0.6}, ${r[2]})`); await sleep(2500); await shot(`3-biome${i + 1}`); }
  out.stats = await ev(`document.body.innerText.match(/draw calls[\\s\\S]*?triangles \\d+/)?.[0]`);
  const g = await ev(`${D}.goal()`);
  await ev(`${D}.teleport(${g.x}, ${g.y + 0.6}, ${g.z})`); await sleep(2500);
  out.afterGoal = await ev(`${D}.state()`);
  await key("keyDown", "KeyE", "e", 69); await sleep(80); await key("keyUp", "KeyE", "e", 69); await sleep(3500);
  out.afterE = await ev(`${D}.state()`);
  await key("keyDown", "KeyE", "e", 69); await sleep(80); await key("keyUp", "KeyE", "e", 69); await sleep(3500);
  out.afterE = await ev(`${D}.state()`);
  await shot("4-goal");
  out.clearButtons = await ev(`[...document.querySelectorAll('.screen.clear button')].map((b) => b.textContent).join(' | ')`);
  // 3. fall keeps hearts: reload at cp2 (climb), walk off by teleporting below the kill plane
  await nav("http://localhost:5180/?stage=snow&stats&gfx=high&cp=2");
  await waitPlay();
  out.fall = { before: await hearts(), pos0: await ev(`${D}.pos()`) };
  const p0 = out.fall.pos0;
  await ev(`${D}.teleport(${p0.x + 3}, -30, ${p0.z})`); await sleep(1500);
  out.fall.after = await hearts(); out.fall.pos1 = await ev(`${D}.pos()`); out.fall.state = await ev(`${D}.state()`);
  await shot("5-after-fall");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  // 4. village cave -> snow (flag set, gate open): walk north through the gate
  await nav("http://localhost:5180/?stage=village&stats&gfx=high");
  await waitPlay();
  await ev(`${D}.teleport(0, 0, 40)`); await sleep(500);
  await key("keyDown", "ArrowUp", "ArrowUp", 38);
  let at = null;
  for (let i = 0; i < 160; i++) { await sleep(250); const p = await ev(`${D}.pos()`); if (p.z > 55.5 && !at) { at = p; await shot("6-at-cave-mouth"); } const rail = await ev(`${D}.rail()`); if (rail && rail.length > 100) { out.caveToSnow = { railPts: rail.length, state: await ev(`${D}.state()`) }; break; } }
  await key("keyUp", "ArrowUp", "ArrowUp", 38);
  await waitPlay();
  out.caveToSnow = { ...(out.caveToSnow || {}), state: await ev(`${D}.state()`), pos: await ev(`${D}.pos()`), hearts: await hearts() };
  await shot("7-snow-from-cave");
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} catch (e) { console.log("ERR", e.message, JSON.stringify(out, null, 1)); } finally { try { ws.close(); } catch (e) {} chrome.kill(); process.exit(0); }

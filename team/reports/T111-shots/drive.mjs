// T111 headless drive: the sled pad and its button, sitting on the sled, shots along the ride (gems, a snowman), a bump (hearts unchanged,
// speed drops), the dismount at the bottom, the ride duration, shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T111-shots/drive.mjs [high|low] [full]   (dev server on :5180; "full" rides the whole lane in real time)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T111-shots", GFX = process.argv[2] || "high", FULL = process.argv[3] === "full", TAG = GFX === "high" ? "" : "-" + GFX;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t111-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [], pageLog = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (/^\[sled\]/.test(t)) pageLog.push(t); else if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const key = async (code, down) => send("Input.dispatchKeyEvent", { type: down ? "rawKeyDown" : "keyUp", code, key: code === "KeyE" ? "e" : code, windowsVirtualKeyCode: { KeyE: 69, ArrowLeft: 37, ArrowRight: 39, Space: 32 }[code] });
const tap = async (code) => { await key(code, true); await sleep(80); await key(code, false); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const out = { gfx: GFX };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&cp=2&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  let S = await ev(`${D}.sled()`);
  const def = S.def, line = def.line;
  out.def = { length: def.length, padS: def.padS, endS: def.endS, obstacles: def.obstacles.length, width: def.width, pad: def.pad };
  out.start = await ev(`${D}.pos()`);
  // 1: at cp2, the sled waiting up the lane
  await shot("1-cp2-sled-in-view");
  // 2: next to the sled, the button shows
  const pad = def.pad, back = { x: pad.x - Math.sin(pad.yaw) * 1.6, z: pad.z - Math.cos(pad.yaw) * 1.6 };
  await ev(`${D}.teleport(${back.x}, ${pad.y + 0.6}, ${back.z})`); await sleep(2500);
  out.buttonShown = await ev(`${D}.interactShown()`);
  out.buttonKind = await ev(`${D}.sled().kind`);
  out.buttonClass = await ev(`document.getElementById("btn-interact").className + " | " + document.getElementById("btn-interact").getAttribute("aria-label")`);
  await shot("2-pad-button");
  // 3: press interact: sitting on the sled
  await tap("KeyE"); await sleep(1200);
  S = await ev(`${D}.sled()`); out.afterPress = { phase: S.phase, v: S.v, s: S.s };
  await shot("3-sitting-start");
  const heartsStart = S.hearts;
  // 3b / 3c: the sit pose from the side and the front (the camera is moved for these two shots only)
  const look = async (dirName, name) => { // the camera rides along: right of the sled (side) or in front of it looking back (front)
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, pl = sc.getTransformNodeByName("player"); window.__look = true; sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const y = pl.rotation.y, f = [Math.sin(y), Math.cos(y)], r = [Math.cos(y), -Math.sin(y)], p = pl.position; const o = ${dirName === "side" ? "[r[0] * 2.4, r[1] * 2.4]" : "[f[0] * 2.6 + r[0] * 0.6, f[1] * 2.6 + r[1] * 0.6]"}; cam.position.set(p.x + o[0], p.y - 0.1, p.z + o[1]); cam.setTarget(new cam.position.constructor(p.x, p.y - 0.15, p.z)); }); return true; })()`);
    await sleep(900); await shot(name); await ev("window.__look = false");
  };
  await look("side", "3b-sit-side");
  await look("front", "3c-sit-front");
  // helper: steer to a lateral target by holding the arrow keys
  let held = null;
  const hold = async (c) => { if (held === c) return; if (held) await key(held, false); held = c; if (c) await key(c, true); };
  const steerTo = async (lat) => { const s = await ev(`${D}.sled()`); const d = lat - s.lat; await hold(d > 0.4 ? "ArrowRight" : d < -0.4 ? "ArrowLeft" : null); return s; };
  // 4: skip ahead on the lane to the first gem group and shoot it (steer to the line)
  const obs = def.obstacles;
  const ob0 = obs[0], ob1 = obs.find((o) => o.kind === "snowman");
  // a free look at a snowman: jump to 22 m before it, steer to the side
  await ev(`${D}.sledTo(${ob1.s - 24})`);
  const side = ob1.lat > 0 ? -2.3 : 2.3;
  for (let i = 0; i < 40; i++) { await steerTo(side); await sleep(60); }
  await shot("4-ride-snowman-ahead");
  for (let i = 0; i < 30; i++) { await steerTo(side); await sleep(80); }
  await shot("4b-ride-passing-snowman");
  S = await ev(`${D}.sled()`); out.passed = { s: S.s, hit: S.hit, bumps: S.bumps };
  // 5: a bump: go straight into the next snowman
  const ob2 = obs.find((o) => o.kind === "snowman" && o.s > S.s + 10);
  await ev(`${D}.sledTo(${ob2.s - 20})`);
  let before = null, minV = 99, shotsDone = 0, bumpSeen = false;
  for (let i = 0; i < 200; i++) {
    await steerTo(ob2.lat); await sleep(40);
    S = await ev(`${D}.sled()`);
    if (!before && ob2.s - S.s < 6) { before = { v: S.v, hearts: S.hearts }; await shot("5a-before-bump"); }
    if (S.bumps > 0) { bumpSeen = true; minV = Math.min(minV, S.v); if (shotsDone === 0) { await shot("5b-bump-poof"); shotsDone = 1; } if (S.bumpT <= 0.3) break; }
  }
  await hold(null);
  S = await ev(`${D}.sled()`);
  out.bump = { seen: bumpSeen, speedBefore: before && before.v, minSpeed: minV, heartsBefore: before && before.hearts, heartsAfter: S.hearts, heartsAtStart: heartsStart };
  await sleep(1500); await shot("5c-after-bump-recovering");
  // 6: gems along the run: a group of the lane, with the sled on it
  const gems = JSON.parse(await ev(`JSON.stringify(${D}.gems().defs.filter((g) => Math.hypot(g.x - ${pad.x}, g.z - ${pad.z}) < 700))`));
  out.gemsBefore = (await ev(`${D}.gems().found`));
  // 7: hop
  await tap("Space"); await sleep(250); await shot("7-hop");
  // 8: ride on in real time to the bottom (jump ahead to the last 60 m unless FULL)
  const t0 = await ev(`${D}.sled().time`);
  if (!FULL) await ev(`${D}.sledTo(${def.endS - 70})`);
  const rideStart = Date.now();
  for (let i = 0; i < 4000; i++) {
    S = await ev(`${D}.sled()`);
    if (S.phase !== "riding") break;
    // dodge: steer round the next obstacle
    const nx = obs.find((o) => !S.def || o.s > S.s - 1 && o.s < S.s + 18);
    await steerTo(nx && nx.s > S.s - 1 ? nx.lat + (nx.lat > 0 ? -2.4 : 2.4) : 0);
    if (S.s > def.endS - 40 && shotsDone < 2) { await shot("8-runout"); shotsDone = 2; }
    await sleep(60);
  }
  await hold(null);
  S = await ev(`${D}.sled()`);
  out.ride = { phase: S.phase, simTime: S.time, bumps: S.bumps, wallMs: Date.now() - rideStart, full: FULL };
  await sleep(1500);
  out.afterEnd = await ev(`${D}.pos()`);
  out.interactAfter = await ev(`${D}.interactShown()`);
  await shot("9-dismounted-sled-parked");
  // 10: walk on a little: the sled stays parked
  await ev(`window.__keysHack = 0`);
  await key("ArrowUp", true); await sleep(1500); await key("ArrowUp", false);
  await shot("10-walking-on");
  out.posAfterWalk = await ev(`${D}.pos()`);
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 160));
  out.stats = await ev(`document.body.innerText.match(/draw calls[\\s\\S]*?triangles \\d+/)?.[0]`);
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(pageLog.slice(0, 20)));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

// T113 headless drive: the crystal light puzzles. Puzzle 1 shows the order, a wrong hit (dim + show again), the right order solves it, the
// ice bridge grows and she walks across; puzzle 2 (4 crystals); the cave door spot; shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T113-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T113-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t113-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const KEYS = { KeyJ: ["j", 74], ArrowUp: ["ArrowUp", 38] };
const key = (type, code) => send("Input.dispatchKeyEvent", { type, code, key: KEYS[code][0], windowsVirtualKeyCode: KEYS[code][1] });
const press = async (code, ms = 70) => { await key("keyDown", code); await sleep(ms); await key("keyUp", code); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const out = { gfx: GFX };
const C = () => ev(`${D}.crystals()`);
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
const frame = (d) => { const f = [Math.sin(d.yaw), Math.cos(d.yaw)]; return { f, r: [Math.cos(d.yaw), -Math.sin(d.yaw)] }; };
// a spot s metres along the puzzle's heading from the crystal row's centre, lat to the right
const spot = (d, s, lat = 0) => { const { f, r } = frame(d); return { x: d.x + f[0] * s + r[0] * lat, y: d.y - 0.95, z: d.z + f[1] * s + r[1] * lat }; };
const tp = async (p, dy = 0.6) => { await ev(`${D}.teleport(${p.x}, ${p.y + dy}, ${p.z})`); };
// shoot crystal ci of puzzle pi: turn to it and press J; resolves with the puzzle state a moment later
async function shoot(pi, ci) {
  const c = (await C())[pi].pos[ci];
  await ev(`${D}.facePoint(${c.x}, ${c.z})`);
  await sleep(120);
  await press("KeyJ");
  await sleep(900);
  return (await C())[pi];
}
async function waitFor(fn, max = 200, step = 60) { for (let i = 0; i < max; i++) { const v = await fn(); if (v) return v; await sleep(step); } return null; }
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&cp=3&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  let P = await C();
  out.puzzles = P.map((p) => ({ id: p.id, kind: p.kind, n: p.n, order: p.order, solved: p.solved, x: +p.def.x.toFixed(1), z: +p.def.z.toFixed(1) }));
  // 1: puzzle 1 shows the order
  const d1 = P[0].def;
  await tp(spot(d1, -6.5)); // 6.5 m before the row (landing start is 10.6 m before it)
  let first = await waitFor(async () => { const p = (await C())[0]; return p.showT >= 0.1 ? p : null; });
  out.showStart = first && { showT: first.showT, near: first.near };
  await shot("1a-puzzle1-near-show-start");
  // catch each glow of the show: shot while the 2nd crystal glows
  await waitFor(async () => { const p = (await C())[0]; return p.showT >= 0.85 + 0.2 && p.showT < 0.85 + 0.4; }, 400, 30);
  await shot("1b-puzzle1-show-second-glow");
  await waitFor(async () => (await C())[0].showT < 0, 400, 60);
  await sleep(400);
  await shot("1c-puzzle1-quiet");
  // 2: a wrong hit: shoot the LAST crystal of the order first (order[2]); the first is order[0]
  const ord = P[0].order;
  let st = await shoot(0, ord[2]);
  out.wrong = { progress: st.progress, wrongT: st.wrongT, lit: st.lit };
  await shot("2a-wrong-hit-dim");
  await waitFor(async () => (await C())[0].wrongT === 0 && (await C())[0].showT >= 0, 100, 60);
  out.afterWrong = (await C())[0].showT;
  await waitFor(async () => (await C())[0].showT < 0, 400, 60);
  // 3: the right order
  const hits = [];
  for (let k = 0; k < ord.length; k++) {
    st = await shoot(0, ord[k]); hits.push({ k, crystal: ord[k], progress: st.progress, solved: st.solved, lit: st.lit.map(Number).join("") });
    if (k === 1) await shot("3a-two-right-lit");
  }
  out.right = hits;
  await shot("3b-solved-chord");
  // 4: the bridge grows (segments shown) ... then shot of it complete
  const growth = [];
  for (let i = 0; i < 24; i++) { const p = (await C())[0]; growth.push(+p.solvedT.toFixed(1)); if (p.solvedT > 1.6 && p.solvedT < 2.2) { await shot("4a-bridge-growing"); break; } await sleep(100); }
  await waitFor(async () => (await C())[0].solvedT > 3, 200, 100);
  await sleep(500);
  await shot("4b-bridge-grown-from-landing");
  // walk across: from the landing start hold ArrowUp until she is past the far lip
  await tp(spot(d1, 2)); await sleep(500);
  const b = d1.bridge; const fl = frame({ yaw: b.yaw }); const target = { x: b.x + fl.f[0] * (b.length + 4), z: b.z + fl.f[1] * (b.length + 4) };
  await key("keyDown", "ArrowUp");
  let minY = 1e9, crossed = null; const trail = [];
  for (let i = 0; i < 400; i++) {
    await sleep(100); const pp = await ev(`${D}.pos()`); minY = Math.min(minY, pp.y);
    const along = (pp.x - b.x) * fl.f[0] + (pp.z - b.z) * fl.f[1];
    if (i % 10 === 0) trail.push(+along.toFixed(1));
    if (along > b.length / 2 && !out.midShot) { out.midShot = true; await shot("4c-walking-the-ice-bridge"); }
    if (along > b.length + 3) { crossed = { along: +along.toFixed(1), y: +pp.y.toFixed(2), t: i / 10 }; break; }
  }
  await key("keyUp", "ArrowUp");
  out.walk = { crossed, minY: +minY.toFixed(2), trail, hearts: await ev(`${D}.sled().hearts`) };
  await shot("4d-far-landing");
  // 5: puzzle 2 (4 crystals): show + solve (in the wrong order once, too)
  const d2 = P[1].def;
  await tp(spot(d2, -6.5));
  await waitFor(async () => (await C())[1].showT >= 0.9 + 0.2 && (await C())[1].showT < 0.9 + 0.4 + 1.7, 200, 30);
  await shot("5a-puzzle2-show-4-crystals");
  const ord2 = P[1].order; hits.length = 0;
  for (let k = 0; k < ord2.length; k++) { st = await shoot(1, ord2[k]); hits.push({ k, crystal: ord2[k], progress: st.progress, solved: st.solved }); }
  out.right2 = hits;
  await shot("5b-puzzle2-solved");
  await waitFor(async () => (await C())[1].solvedT > 3, 200, 100);
  await shot("5c-puzzle2-bridge");
  // 6: the cave door spot (sealed): standing in front of the closed door, collision blocks
  const dd = P[2].def;
  await tp(spot(dd, -5.5));
  await waitFor(async () => (await C())[2].showT >= 0.3, 100, 60);
  await shot("6a-door-puzzle-show");
  await waitFor(async () => (await C())[2].showT < 0, 400, 60);
  await tp(spot(dd, 3.0, 0)); await sleep(300);
  await key("keyDown", "ArrowUp"); await sleep(2500); await key("keyUp", "ArrowUp");
  const pd = await ev(`${D}.pos()`); const { f: ff } = frame(dd);
  out.doorBlocked = { alongDoor: +(((pd.x - dd.ref.x) * ff[0] + (pd.z - dd.ref.z) * ff[1])).toFixed(2) };
  await shot("6b-door-closed-blocks");
  const ord3 = P[2].order; hits.length = 0;
  for (let k = 0; k < ord3.length; k++) { await tp(spot(dd, -5.5)); await sleep(200); st = await shoot(2, ord3[k]); hits.push({ k, progress: st.progress, solved: st.solved }); }
  out.right3 = hits;
  await waitFor(async () => (await C())[2].solvedT > 1.2, 200, 100);
  await tp(spot(dd, -5.5)); await sleep(300);
  await shot("6c-door-opening");
  await waitFor(async () => (await C())[2].solvedT > 3, 200, 100);
  await tp(spot(dd, 3.0, 0)); await sleep(300);
  await key("keyDown", "ArrowUp"); await sleep(2500); await key("keyUp", "ArrowUp");
  const pd2 = await ev(`${D}.pos()`);
  out.doorOpen = { alongDoor: +(((pd2.x - dd.ref.x) * ff[0] + (pd2.z - dd.ref.z) * ff[1])).toFixed(2) };
  await shot("6d-door-open-walked-through");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  out.stats = await stats();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

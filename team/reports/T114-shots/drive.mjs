// T114 headless drive: the crystal ice cave. Mouth, inside (walls, roof, crystals, icicles), a warning ring, a drop + shatter, a hit (hearts -1),
// a dodge (hearts unchanged), a shot knocking one down early, the door framed, the exit and the goal; shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T114-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { caveSpan, railAt, layoutIcicles, CAVE } from "../../../src/logic/icicles.js";
const OUT = "team/reports/T114-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const stageJson = JSON.parse(readFileSync("public/stages/snow.json", "utf8"));
const st = assembleStage(stageJson), RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]), SPAN = caveSpan(RAIL, st.checkpoints), DEFS = layoutIcicles(RAIL, SPAN);
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t114-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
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
const out = { gfx: GFX, span: SPAN, icicles: DEFS.length };
const I = () => ev(`${D}.icicles()`);
const hearts = () => ev(`${D}.sled().hearts`);
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draw: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
const T = (s) => SPAN.tCp4 + s; // rail distance s metres after checkpoint 4
// teleport to rail distance t (lat across), looking down the rail
async function at(t, lat = 0, look = 6, wait = 1500) {
  const p = railAt(RAIL, t), q = railAt(RAIL, t + look), nx = p.tz, nz = -p.tx;
  await ev(`${D}.teleport(${p.x + nx * lat}, ${p.y + 0.6}, ${p.z + nz * lat})`);
  await ev(`${D}.facePoint(${q.x}, ${q.z})`);
  await sleep(wait);
}
async function waitFor(fn, max = 200, step = 50) { for (let i = 0; i < max; i++) { const v = await fn(); if (v) return v; await sleep(step); } return null; }
const byId = async (idv) => (await I()).find((q) => q.id === idv);
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&cp=4&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  out.start = { pos: await ev(`${D}.pos()`), hearts: await hearts(), cave: await ev(`${D}.cave()`) };
  await shot("1a-cave-mouth-from-checkpoint");
  await at(SPAN.t0 - 7); await shot("1b-cave-mouth-closer");
  await at(SPAN.t0 + 6); await shot("2a-just-inside");
  out.lightInside = await ev(`${D}.cave()`);
  await at(T(70)); await shot("2b-inside-nook-and-crystals");
  await at(T(110)); await shot("2c-inside-gem-cluster");
  await at(T(190)); await shot("2d-inside-wide-clearing");
  // icicle row 1: the hanging icicles first (out of trigger range), then step into range: the shake + ring, the drop, the shatter
  const row0 = DEFS.filter((d) => d.row === 0), tc0 = T(CAVE.rowsFromCp4[0]);
  await at(tc0 - 10.5, -2.0, 6, 1800); await shot("3a-row1-hanging");
  out.row0Before = (await I()).filter((q) => q.row === 0).map((q) => q.state);
  await ev(`${D}.teleport(${railAt(RAIL, tc0 - 9).x}, ${railAt(RAIL, tc0 - 9).y + 0.6}, ${railAt(RAIL, tc0 - 9).z})`); // 1.5 m forward: row 0 icicle 0 is 5 m away
  await at(tc0 - 7.8, -2.0, 6, 50);
  const w = await waitFor(async () => (await I()).find((q) => q.state === "warn" && q.t > 0.35), 200, 5);
  out.warnSeen = !!w; await shot("3b-warning-ring");
  const w2 = await waitFor(async () => (await I()).find((q) => q.state === "fall"), 200, 5);
  out.fallSeen = !!w2; await shot("3c-dropping");
  await waitFor(async () => (await I()).every((q) => q.state !== "fall"), 200, 5);
  await shot("3d-shattered");
  out.afterRow0 = (await I()).filter((q) => q.row === 0).map((q) => q.state);
  out.heartsLane = await hearts();
  // a hit: stand under an icicle of row 2
  const h = DEFS.find((d) => d.row === 1 && d.lat > 0);
  await at(T(CAVE.rowsFromCp4[1]) - 14, 0, 6, 300);
  await ev(`${D}.teleport(${h.x}, ${h.y + 0.6}, ${h.z})`);
  const before = await hearts();
  await waitFor(async () => (await byId(h.id)).state === "warn" && (await byId(h.id)).t > 0.7, 120, 15);
  await shot("4a-under-the-ring");
  await waitFor(async () => (await byId(h.id)).state === "gone", 120, 15);
  await sleep(400);
  await shot("4b-hit-heart-lost");
  out.hit = { before, after: await hearts() };
  // a dodge: stand 3 m to the side of another icicle of row 2
  const d2 = DEFS.find((d) => d.row === 1 && d.lat < 0);
  const p2 = railAt(RAIL, T(CAVE.rowsFromCp4[1]) - 6), nx2 = p2.tz, nz2 = -p2.tx;
  await sleep(1700); // let the invulnerability window pass
  await ev(`${D}.teleport(${d2.x + nx2 * 3.0}, ${d2.y + 0.6}, ${d2.z + nz2 * 3.0})`);
  const b2 = await hearts();
  await waitFor(async () => (await byId(d2.id)).state === "warn" && (await byId(d2.id)).t > 0.7, 120, 15);
  await shot("5a-dodging-beside-the-ring");
  await waitFor(async () => (await byId(d2.id)).state === "gone", 120, 15);
  await sleep(300); await shot("5b-dodged");
  out.dodge = { before: b2, after: await hearts() };
  // a shot knocks one down early: row 3 (5 icicles); stand 8 m before, face it, shoot
  const d3 = DEFS.find((d) => d.row === 2 && d.lat < 0);
  await at(T(CAVE.rowsFromCp4[2]) - 16, 0, 6, 300);
  await ev(`${D}.facePoint(${d3.x}, ${d3.z})`); await sleep(300);
  out.knockBefore = (await byId(d3.id)).state;
  await press("KeyJ"); await sleep(300);
  out.knockAfter = (await I()).filter((q) => q.row === 2).map((q) => q.state + (q.early ? "*" : ""));
  await shot("6a-shot-knocks-it-down");
  await sleep(800);
  out.knockHearts = await hearts();
  // the door framed
  const door = st.crystals.find((c) => c.kind === "door");
  const tDoor = T(0) + (3792.2 - SPAN.tCp4);
  await at(tDoor - 9, 0, 9); await shot("7a-door-framed");
  await at(tDoor - 3, 4.5, 9); await shot("7b-door-close-side");
  // the exit and the goal
  await at(SPAN.t1 - 16, 0, 12); await shot("8a-cave-exit");
  await at(SPAN.t1 + 14, 0, 12); await shot("8b-daylight-after-exit");
  out.lightOutside = await ev(`${D}.cave()`);
  out.stats = await stats();
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  await at(T(70)); out.statsInside = await stats();
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

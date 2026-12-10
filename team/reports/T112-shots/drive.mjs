// T112 headless drive: wind zones on the Snow Mountain bridges. Shots of calm / warning / gust on a bridge, a shelter, a railed and a gap-rail
// bridge, the measured push, being blown off (hearts unchanged), shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T112-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const OUT = "team/reports/T112-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t112-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled") { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200); if (["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + t); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const PERIOD = 6.5;
const out = { gfx: GFX };
const W = () => ev(`${D}.wind()`);
const cyc = (w, z) => { const u = (((w.t + z.phase) % PERIOD) + PERIOD) % PERIOD; return { u, phase: u < 1 ? "warn" : u < 3 ? "gust" : "calm" }; };
// waits until the zone's cycle time u is in [a, b)
async function waitU(zi, a, b, max = 600) { for (let i = 0; i < max; i++) { const w = await W(); const c = cyc(w, w.zones[zi]); if (c.u >= a && c.u < b) return { w, u: c.u }; await sleep(40); } return null; }
const at = (z, s, lat = 0) => { const f = [Math.sin(z.yaw), Math.cos(z.yaw)], r = [Math.cos(z.yaw), -Math.sin(z.yaw)], d = s - z.hl; return { x: z.x + f[0] * d + r[0] * lat, y: z.y, z: z.z + f[1] * d + r[1] * lat }; };
const tp = async (p) => { await ev(`${D}.teleport(${p.x}, ${p.y + 0.6}, ${p.z})`); };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&cp=3&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  let w = await W();
  const Z = w.zones;
  out.zones = Z.map((z) => ({ rails: z.rails, phase: z.phase, dir: [z.dirX, z.dirZ], strength: z.strength, hl: z.hl }));
  // 1: calm / warning / gust on the railed bridge 1 (zone 0), standing in the middle of the bridge
  const z0 = Z[0];
  await tp(at(z0, z0.bridgeFrom + 4)); await sleep(800);
  let r = await waitU(0, 4.2, 5.5); out.calm = r && { u: r.u, look: r.w.look, streaks: r.w.streaks }; await shot("1a-bridge1-calm");
  r = await waitU(0, 0.7, 0.95); out.warn = r && { u: r.u, look: r.w.look, streaks: r.w.streaks }; await shot("1b-bridge1-warning");
  r = await waitU(0, 1.9, 2.2); out.gust = r && { u: r.u, look: r.w.look, push: r.w.push, streaks: r.w.streaks }; await shot("1c-bridge1-gust");
  out.posGust = await ev(`${D}.pos()`);
  // 2: the measured push on the open landing (windward side), outside the lee: lateral speed through one gust
  const z1 = Z[1];
  const start = at(z1, z1.bridgeFrom - 0.8, 2.4 * (z1.dirX * Math.cos(z1.yaw) - z1.dirZ * Math.sin(z1.yaw)) * -1); // windward side of landing A's end, outside the wall's span
  await tp(start); await waitU(1, 0.3, 0.6, 800);
  const samples = []; let p0 = null, t0 = null;
  for (let i = 0; i < 160; i++) {
    const ww = await W(), c = cyc(ww, z1), pp = await ev(`${D}.pos()`);
    if (p0) { const dt = ww.t - t0; if (dt > 0.01) samples.push({ u: +c.u.toFixed(2), speed: +(((pp.x - p0.x) * z1.dirX + (pp.z - p0.z) * z1.dirZ) / dt).toFixed(2), push: +ww.push.toFixed(2), sheltered: ww.sheltered }); }
    p0 = pp; t0 = ww.t; if (c.u > 3.1) break; await sleep(30);
  }
  out.pushSamples = samples.filter((s) => s.u > 1 && s.u < 3).map((s) => `${s.u}:${s.speed}/${s.push}`).join(" ");
  out.pushMeasured = { maxSpeedAlongWind: Math.max(0, ...samples.map((s) => s.speed)), maxModelPush: Math.max(0, ...samples.map((s) => s.push)) };
  // 3: the shelter: in the lee of wall A on bridge 2, a gust is on, the push is zero and the streaks still blow past
  const lee = at(z1, 4.2, -1 * 1.6 * (z1.dirX * Math.cos(z1.yaw) - z1.dirZ * Math.sin(z1.yaw)));
  await tp(lee); await waitU(1, 1.8, 2.2, 800);
  w = await W(); out.shelter = { sheltered: w.sheltered, push: w.push, look: w.look, phase: w.phase };
  await shot("3-shelter-lee-in-gust");
  // 4: railed bridge 2 mid-gust, pressed against the rail
  await tp(at(z1, z1.bridgeFrom + 5)); await waitU(1, 2.2, 2.6, 800); await shot("4-railed-bridge2-gust-pressed");
  out.railed = await ev(`${D}.pos()`);
  // 5: the gap-rail bridge (zone 2): shot in calm from the approach, then stand in a gap, blown off in the gust, respawn
  const z2 = Z[2];
  await tp(at(z2, z2.bridgeFrom - 3)); await waitU(2, 4.5, 5.5, 800); await sleep(600); await shot("5a-gap-rail-bridge-approach-calm");
  await tp(at(z2, z2.bridgeFrom + 4)); await sleep(300);
  const hearts0 = await ev(`${D}.sled().hearts`);
  let blown = null; const track = [];
  for (let i = 0; i < 500; i++) {
    const ww = await W(), pp = await ev(`${D}.pos()`), c = cyc(ww, z2);
    track.push(`${c.u.toFixed(1)}:${pp.y.toFixed(1)}`);
    if (c.phase === "gust" && !blown && pp.y < z2.y - 0.3) { blown = { u: c.u, y: pp.y }; await shot("5b-gap-rail-blown-off"); }
    if (blown && pp.y > z2.y - 0.2) { blown.back = { x: +pp.x.toFixed(2), y: +pp.y.toFixed(2), z: +pp.z.toFixed(2) }; break; }
    await sleep(60);
  }
  await sleep(800);
  out.blown = blown; out.heartsBefore = hearts0; out.heartsAfter = await ev(`${D}.sled().hearts`); out.afterBlownPos = await ev(`${D}.pos()`);
  await shot("5c-after-respawn");
  // 6: a view of bridge 3 in a gust from the approach
  await tp(at(z2, 6)); await waitU(2, 1.9, 2.3, 800); await shot("6-bridge3-gust-from-landing");
  // 7: wind-break wall at the far landing
  await tp(at(z2, z2.hl * 2 - 3)); await sleep(600); await shot("7-far-landing-wall-and-gems");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.compileDefs = links.filter((x) => x.frame > playFrame).map((x) => x.defs.slice(0, 200));
  out.stats = await ev(`document.body.innerText.match(/draw calls[\\s\\S]*?triangles \\d+/)?.[0]`);
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

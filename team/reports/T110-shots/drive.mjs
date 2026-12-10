// T110 headless drive: shots at each switchback (entry and apex) of the cliff climb, the top viewpoint, the viewpoint looking down at the
// lake, a side-on overview of section 2 (height), the climb camera numbers, shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T110-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createRibbon, ribbonPointAt } from "../../../src/world/ribbon.js";
const OUT = "team/reports/T110-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t110-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const stage = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8")));
const wall = stage.pieces.filter((p) => p.type === "ribbon" && p.wallSide);
const headingChange = (rb) => { let t = 0, prev = null; for (let i = 1; i < rb.points.length; i++) { const h = Math.atan2(rb.points[i].x - rb.points[i - 1].x, rb.points[i].z - rb.points[i - 1].z); if (prev !== null) { let d = h - prev; d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } prev = h; } return Math.abs(t); };
const hairpins = wall.filter((rb) => headingChange(rb) > 2.9 && !rb.viewpoint).map((rb) => createRibbon(rb));
const view = wall.find((rb) => rb.viewpoint);
const out = { gfx: GFX, hairpins: hairpins.length };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2000);
  const playFrame = await ev("window.__playFrame");
  const tp = async (p, wait = 3000) => { await ev(`${D}.teleport(${p.x}, ${p.y + 0.6}, ${p.z})`); await sleep(wait); };
  const at = (rb, s) => ribbonPointAt(rb, s);
  // a few shots before each hairpin, at its entry, apex and exit
  for (let i = 0; i < hairpins.length; i++) {
    const rb = hairpins[i], L = rb.length;
    await tp(at(rb, 1)); await shot(`2-hairpin${i + 1}-entry`);
    await tp(at(rb, L * 0.5)); await shot(`2-hairpin${i + 1}-apex`);
    await tp(at(rb, L - 1)); await shot(`2-hairpin${i + 1}-exit`);
  }
  // on a ledge between hairpins (halfway up leg 2)
  const rbs = wall.filter((rb) => !rb.viewpoint && headingChange(rb) < 1.5).map((rb) => createRibbon(rb));
  await tp(at(rbs[3], rbs[3].length * 0.3)); await shot("3-ledge-leg2");
  // the viewpoint
  const vr = createRibbon(view);
  const vp = at(vr, vr.length * 0.5);
  await tp(vp); await shot("4-viewpoint");
  out.camera = await ev(`(() => { const c = ${D}.scene().activeCamera; return { y: +c.position.y.toFixed(2), playerY: ${vp.y} }; })()`);
  // the same viewpoint with the camera turned to look down at the lake (Mikoy's spot, camera on the lookout edge)
  const cp1 = stage.checkpoints[0];
  // the nearest bit of lake (plate quads of the decor plan, weight > 0.8), averaged over the 60 closest points
  const { snowDecorPlan } = await import("../../../src/world/decorSnowPlan.js");
  const plan = snowDecorPlan({ pieces: stage.pieces, rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]), checkpoints: stage.checkpoints, seed: 5 });
  const lp = [];
  for (const c of plan.cells.values()) for (const l of c.lake) if (!l.shore && l.q[0].w > 0.8) lp.push(l.q[0]);
  lp.sort((a, b) => Math.hypot(a.x - vp.x, a.z - vp.z) - Math.hypot(b.x - vp.x, b.z - vp.z));
  const near = lp.slice(0, 60), lake = { x: near.reduce((n, q) => n + q.x, 0) / near.length, z: near.reduce((n, q) => n + q.z, 0) / near.length };
  out.lakeDist = Math.round(Math.hypot(lake.x - vp.x, lake.z - vp.z));
  await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; window.__look = true;
    sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; cam.position.set(${vp.x}, ${vp.y + 3}, ${vp.z}); cam.setTarget(new cam.position.constructor(${lake.x}, 0, ${lake.z})); }); return true; })()`);
  await sleep(3000); await shot("5-viewpoint-lake");
  await ev("window.__look = false");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.stats = await ev(`document.body.innerText.match(/draw calls[\\s\\S]*?triangles \\d+/)?.[0]`);
  // side-on orthographic overview of the climb (height)
  const cp2 = stage.checkpoints[1];
  const mid = { x: (cp1.x + cp2.x) / 2, z: (cp1.z + cp2.z) / 2 };
  out.climb = { cp1, cp2 };
  const dir = process.argv[3] ? process.argv[3].split(",").map(Number) : [0, -1]; // the camera lies this way from the middle (x, z)
  await ev(`(() => { const sc = ${D}.scene(); sc.fogMode = 0; const cam = sc.activeCamera; window.__look = false;
    sc.onBeforeRenderObservable.add(() => { cam.mode = 1; const H = 90; const a = sc.getEngine().getAspectRatio(cam);
      cam.orthoTop = H; cam.orthoBottom = -H; cam.orthoLeft = -H * a; cam.orthoRight = H * a;
      cam.position.set(${mid.x + dir[0] * 400}, 30, ${mid.z + dir[1] * 400}); cam.setTarget(new cam.position.constructor(${mid.x}, 28, ${mid.z})); cam.maxZ = 900; cam.minZ = 1; });
    return true; })()`);
  await sleep(3500); await shot("6-side-overview");
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} finally { chrome.kill(); }

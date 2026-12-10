// T109 headless drive: start view with the lake, one shot per ice stretch, a measured glide (release on ice vs on snow), an
// orthographic overview of section 1, shader compiles after the first play frame (High and Low via the 2nd arg).
// CHROME=... TMPDIR=/tmp/ska node team/reports/T109-shots/drive.mjs [high|low]   (dev server on :5180)
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, rmSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { createRibbon, ribbonPointAt } from "../../../src/world/ribbon.js";
const OUT = "team/reports/T109-shots", GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-" + GFX;
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/t109-${port}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 200; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
await new Promise((r) => ws.addEventListener("open", r));
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${n}${TAG}.png`, Buffer.from(r.result.data, "base64")); };
const key = (type, code, k, vk) => send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const instrument = readFileSync("team/reports/T49-shots/tools/inst.js", "utf8");
const D = "window.skaGame.debug";
const stage = assembleStage(JSON.parse(readFileSync("public/stages/snow.json", "utf8")));
const ice = stage.pieces.filter((p) => p.type === "ribbon" && p.surface === "ice").map((p) => createRibbon(p));
const out = { gfx: GFX };
try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: instrument });
  await send("Page.navigate", { url: `http://localhost:5180/?stage=snow&stats&gfx=${GFX}` });
  for (let i = 0; i < 600; i++) { await sleep(200); try { if (await ev(`${D}.state()`) === "playing") break; } catch (e) {} }
  await sleep(2500);
  const playFrame = await ev("window.__playFrame");
  await shot("1-start");
  // glide measure: hold forward for `hold` ms, release, sample until she stops. returns { speed before, distance slid, seconds }
  await ev(`(() => { const sc = ${D}.scene(); window.__rec = []; sc.onBeforeRenderObservable.add(() => { const p = ${D}.pos(); window.__rec.push([performance.now(), p.x, p.z]); }); return true; })()`);
  async function glide(label, hold) {
    await ev("window.__rec.length = 0");
    await key("keyDown", "ArrowUp", "ArrowUp", 38);
    await sleep(hold);
    const tR = await ev("performance.now()");
    await key("keyUp", "ArrowUp", "ArrowUp", 38);
    await sleep(4500);
    const rec = await ev("window.__rec");
    const before = rec.filter((r) => r[0] <= tR), after = rec.filter((r) => r[0] > tR);
    const a = before[before.length - 2] || before[0], b = before[before.length - 1], speed = Math.hypot(b[1] - a[1], b[2] - a[2]) / ((b[0] - a[0]) / 1000);
    const p0 = b; let stopT = 0, last = p0;
    for (const r of after) { if (Math.hypot(r[1] - last[1], r[2] - last[2]) > 0.003) stopT = (r[0] - tR) / 1000; last = r; }
    const res = { label, speedAtRelease: +speed.toFixed(2), slid: +Math.hypot(last[1] - p0[1], last[2] - p0[2]).toFixed(2), secondsToStop: +stopT.toFixed(2), frames: after.length };
    out[label] = res; return res;
  }
  await glide("glide-snow", 900); // at the spawn (snow bend)
  // ice lane: the middle of ice[2]
  const at = (rb, f) => ribbonPointAt(rb, rb.length * f);
  const mid = at(ice[1], 0.25);
  await ev(`${D}.teleport(${mid.x}, ${mid.y + 0.6}, ${mid.z})`); await sleep(1800);
  await glide("glide-ice", 900);
  // a second pair at the lane start to compare when turning: skip. Shots per ice stretch
  for (let i = 0; i < ice.length; i++) {
    const p = at(ice[i], 0.12);
    await ev(`${D}.teleport(${p.x}, ${p.y + 0.6}, ${p.z})`); await sleep(2500);
    await shot(`2-ice${i + 1}`);
  }
  // a lake view from the middle of lane 1 and from the patch
  const q = at(ice[2], 0.5);
  await ev(`${D}.teleport(${q.x}, ${q.y + 0.6}, ${q.z})`); await sleep(2500);
  await shot("3-patch-middle");
  const links = await ev(`window.__links`);
  out.shaderCompilesAfterPlay = links.filter((x) => x.frame > playFrame).length;
  out.stats = await ev(`document.body.innerText.match(/draw calls[\\s\\S]*?triangles \\d+/)?.[0]`);
  // orthographic overview of section 1 (centre of the lake and path)
  const cp1 = stage.checkpoints[0];
  await ev(`(() => { const sc = ${D}.scene(); sc.fogMode = 0; const cam = sc.activeCamera;
    sc.onBeforeRenderObservable.add(() => { cam.mode = 1; const H = 300; const a = sc.getEngine().getAspectRatio(cam);
      cam.orthoTop = H; cam.orthoBottom = -H; cam.orthoLeft = -H * a; cam.orthoRight = H * a;
      cam.position.set(${cp1.x / 2 - 20}, 400, ${cp1.z / 2 - 20}); cam.rotation.set(Math.PI / 2, 0, 0); cam.maxZ = 800; cam.minZ = 1; });
    return true; })()`);
  await sleep(4000);
  await shot("4-overview-section1");
  console.log(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(logs.filter((l) => !/vite|BJS|sourcemap/i.test(l)).slice(0, 12)));
} catch (e) { console.log("ERR", e.message, JSON.stringify(out, null, 1)); } finally { try { ws.close(); } catch (e) {} chrome.kill(); await sleep(500); try { rmSync(`${process.env.TMPDIR}/t109-${port}`, { recursive: true, force: true }); } catch (e) {} process.exit(0); }

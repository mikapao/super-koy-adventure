// T148: a copy of team/reports/T147-shots/tools/cdp.mjs (dev server port 5181; env W / H = the viewport, default 844 x 390).
// T143 (a copy of team/reports/T142-shots/tools/cdp.mjs; PHONE=1 = an Android user agent + touch): the headless-Chrome (CDP) harness: phone size 844 x 390 @2x, the shader
// instrumentation (team/reports/T49-shots/tools/inst.js) and the play-segment tracker. env CHROME, TMPDIR, PORT (dev server, 5180).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
export async function openChrome(outDir) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const profile = join(process.env.TMPDIR || "/tmp", "t148b-chrome-" + port);
  mkdirSync(outDir, { recursive: true });
  const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader", `--window-size=${process.env.W || 844},${process.env.H || 390}`, "--no-first-run", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let ws, id = 0; const pending = new Map(); const logs = [];
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const page = list.find((t) => t.type === "page"); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; } } catch (e) { /* not up */ }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
  const shot = async (name, wait = 400) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); console.log(`shot ${name}`); };
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Emulation.setDeviceMetricsOverride", { width: Number(process.env.W || 844), height: Number(process.env.H || 390), deviceScaleFactor: 2, mobile: false });
  if (process.env.PHONE) { // the phone shadow profile (settings.js isPhoneLike: an Android user agent)
    await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S916B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  }
  const close = () => { try { chrome.kill("SIGKILL"); } catch (e) { /* gone */ } setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* busy */ } }, 500); };
  return { send, ev, shot, sleep, logs, close, profile };
}
export const D = "window.skaGame.debug";
export const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
export async function waitFor(c, expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await c.ev(expr)) return true; } catch (e) { /* reloading */ } await c.sleep(50); } console.log(`${label}: timed out`); return false; }
export const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
export const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;

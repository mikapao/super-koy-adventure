// T136: quick look shots of Spoke 1 in headless Chrome (CDP) against the dev server (PORT, default 5180): Mikoy is put at rail distances and
// the follow camera settles; "top" = a high free camera over the whole spoke. node look.mjs outDir view... (view = name:d | name:top:x,z,h)
// env CHROME, TMPDIR, PORT. Writes <outDir>/<name>.png at 2000 x 923 (phone landscape).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const outDir = process.argv[2] || ".", views = process.argv.slice(3);
const port = 9400 + Math.floor(Math.random() * 400), profile = join(process.env.TMPDIR || "/tmp", "t136-look-" + port), devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=2000,923", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) { try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const page = list.find((t) => t.type === "page"); if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; } } catch (e) { } await sleep(200); }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600)); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") logs.push("ERR: " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300)); });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); console.log("shot " + name); }
const D = "window.skaGame.debug";
try {
  await connect(); await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 2000, height: 923, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s1&stats&dev&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.skaGame && ${D} && ${D}.state() === "playing")`)) break; } catch (e) { } }
  await sleep(1500);
  const rail = await ev(`${D}.rail()`);
  const cum = [0]; for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const at = (d) => { let i = 1; while (i < rail.length - 1 && cum[i] < d) i++; const a = rail[i - 1], b = rail[i], f = Math.max(0, Math.min(1, (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  for (const v of views) {
    const [name, a, b] = v.split(":");
    if (a === "top" || a === "cam") {
      const [px, py, pz, tx, ty, tz, mx, mz, ux, uz] = b.split(",").map(Number);
      if (Number.isFinite(mx)) { await ev(`${D}.teleport(${mx}, ${(await ev(`${D}.pos()`)).y + 0}, ${mz})`); }
      await ev(`(() => { const sc = ${D}.scene(); const cam = sc.activeCamera; const V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi);
        window.__fog = window.__fog ?? sc.fogMode; if (${a === "top"}) sc.fogMode = 0; window.__up = window.__up || cam.upVector.clone(); if (${Number.isFinite(ux)}) cam.upVector = new V(${ux || 0}, 0, ${uz || 0}).normalize();
        window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); cam.maxZ = 900; }); return true; })()`);
      await sleep(2500); await shot(name);
      await ev(`(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; sc.activeCamera.maxZ = 200; if (window.__fog !== undefined) sc.fogMode = window.__fog; if (window.__up) sc.activeCamera.upVector = window.__up; return true; })()`);
      continue;
    }
    const d = Number(a), p = at(d);
    await ev(`${D}.teleport(${p[0]}, ${p[1] + 0.3}, ${p[2]})`);
    if (b) { const q = at(d + Number(b)); await ev(`${D}.facePoint(${q[0]}, ${q[2]})`); }
    await sleep(2600); await shot(name);
  }
  console.log("pos", JSON.stringify(await ev(`${D}.pos()`)), "decor", JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.filter((m) => m.name.startsWith("spoke-decor")).length, active: s.getActiveMeshes().length, tris: s.meshes.filter((m) => m.isEnabled() && m.name.startsWith("spoke-decor")).reduce((n, m) => n + m.getTotalIndices() / 3, 0) }; })()`)));
  console.log("logs", JSON.stringify(logs.slice(0, 20)));
} catch (e) { console.log("ERROR", e && e.stack || e, JSON.stringify(logs.slice(0, 10))); } finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

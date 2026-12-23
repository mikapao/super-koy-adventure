// T134g: unchanged copy of the T134e script (hub bird's-eye with the fog on, 01-11). T134e copy of the T134c copy (fog on) + 10-11: the whole river from high up (south) and the waterfall end. T134c copy of team/reports/hub-birdseye/tools/birdseye.mjs with the fog ON. (Original header: T134 (copy of the T133b script + the T134 shots: courtyard with the fountain and lollipops, floor bits, Tier 3 lamps, the loops check,
// the phone-size overview). Headless Chrome via CDP against a running dev server (PORT, default 5180).
// It plays the hub with a stick bot through the real game (window.skaGame.debug.setBotInput, ?stats): portal -> bridge -> courtyard ->
// drum (bounce) -> drawbridge -> Tier 2 -> lift up -> Tier 3 -> lift down -> slide canopy (E) -> slide -> Tier 1, then visits the 5 gates.
// Shader links after the first play frame are counted with the T49 instrumentation (inst.js).
// node hub-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "birdseye-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1600,900", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
async function connect() {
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
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
async function shot(name) { await sleep(400); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const log = (s) => console.log(s);
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.skaGame && window.skaGame.debug && window.skaGame.debug.hub())`)) break; } catch (e) { } }
  await sleep(2500);
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  const T = [0, 6, -10]; // T134c: the fog stays ON (the far layers fade into the haze, as in play)
  const set = (px, py, pz) => ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
    if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi);
    window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${T[0]}, ${T[1]}, ${T[2]})); cam.maxZ = 800; }); return true; })()`);
  const dirs = [["south-portal", -90], ["southwest", -135], ["west", 180], ["northwest", 135], ["north", 90], ["northeast", 45], ["east", 0], ["southeast", -45]];
  let n = 1;
  for (const [name, b] of dirs) {
    const a = b * Math.PI / 180, d = 58, h = 52;
    await set(T[0] + Math.cos(a) * d, h, T[2] + Math.sin(a) * d);
    await sleep(1200); await shot(String(n++).padStart(2, "0") + "-birdseye-" + name);
  }
  await set(0.01, 95, -11.5); await sleep(1200); await shot("09-top-down");
  T[0] = 10; T[1] = -2; T[2] = -45; await set(10, 75, -115); await sleep(1200); await shot("10-river-overview-from-the-south");
  T[0] = -80; T[1] = 4; T[2] = -20; await set(-20, 45, -75); await sleep(1200); await shot("11-waterfall-end-from-above");
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

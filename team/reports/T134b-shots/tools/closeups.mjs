// T134b: close-ups of the audit items (lollipop, portal arch, river bank ends, floor bits, lift top, Tier 3 column, cherry, fountain, rim
// cupcake, candy-cane post bases). Free camera, fog on, UI hidden. Built on team/reports/hub-birdseye/tools/birdseye.mjs (same CDP harness).
// node closeups.mjs <outDir>     env CHROME=<chrome binary>, TMPDIR, PORT (the dev server, default 5180)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t134b-close-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=1280,720", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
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
// T134b close-ups (free camera, fog on, UI hidden): node closeups.mjs <outDir>   env CHROME, TMPDIR, PORT
const shots = [
  ["c01-lollipop-face", [25.6, 4.9, 9.8], [26.61, 4.6, 5.66]],
  ["c01b-lollipop-oblique", [23.2, 3.2, 7.4], [26.61, 3.2, 5.66]],
  ["c02-portal-arch-from-bridge", [2.6, 4.2, -47.5], [0, 5.6, -54.4]],
  ["c02b-portal-arch-from-south", [-3.2, 3.6, -62], [0, 4.6, -54.4]],
  ["c03-river-bank-east-end", [19, 3.5, -29.5], [29, -2.3, -40.5]],
  ["c03b-river-bank-west-end", [-18, 4.5, -52], [-29, -2.3, -40.5]],
  ["c03c-river-under-bridge", [6, 0.5, -48.5], [0, -2.2, -40.5]],
  ["c04-floor-bits", [-22.5, 2.6, 12.5], [-24.5, 0, 17.5]],
  ["c04b-floor-bits-grazing", [-20, 0.7, 14], [-26, 0, 19]],
  ["c04c-floor-bits-tier2", [-9, 14.6, -13.5], [-11, 12, -9]],
  ["c05-lift-top-cogs", [14.6, 31.4, 1.6], [13.7, 30.2, -3.1]],
  ["c05b-lift-top-side", [19.5, 31.5, -1.5], [13.7, 30.0, -3.6]],
  ["c06-tier3-column", [6, 15.5, -27], [0, 20.5, -9]],
  ["c06b-tier3-column-close", [3.5, 18.5, -17], [0, 21, -11]],
  ["c07-cherry", [5.5, 32.5, -7.5], [0, 30.2, 1]],
  ["c08-fountain", [13.5, 3.6, 9.5], [20.33, 1.8, 15.88]],
  ["c08b-fountain-jets", [17.2, 2.4, 12.4], [20.33, 2.2, 15.88]],
  ["c09-rim-cupcake", [21.2, 1.6, 15.0], [23.93, 0.4, 16.82]],
  ["c10-cane-post-base", [9.6, 1.4, -25.6], [11.9, 0.5, -28.73]],
  ["c10b-slide-cane-posts", [10.5, 2.6, -8.5], [14.7, 2.5, -14.7]],
];
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.skaGame && window.skaGame.debug && window.skaGame.debug.hub())`)) break; } catch (e) { } }
  await sleep(2500);
  await ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
  await ev(`window.skaGame.debug.teleport(-26, 0.6, -6)`); // Mikoy out of the way
  const set = (p, t) => ev(`(() => { const sc = window.skaGame.debug.scene(); const cam = sc.activeCamera; const V = cam.position.constructor;
    if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi);
    window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${p[0]}, ${p[1]}, ${p[2]}); cam.setTarget(new V(${t[0]}, ${t[1]}, ${t[2]})); cam.maxZ = 400; cam.minZ = 0.05; }); return true; })()`);
  for (const [name, p, t] of shots) { await set(p, t); await sleep(1200); await shot(name); }
} finally { try { ws && ws.close(); } catch (e) { } chrome.kill(); }

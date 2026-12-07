// T53 close-up shots: headless Chrome via CDP against the running dev server (does not start a server).
// node shots.mjs <outDir> <gfx> name:x:z:back:waitMs ...   (stands Mikoy `back` m before (x, z) along the rail, waits, shoots)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [outDir, gfx, ...targets] = process.argv.slice(2);
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "t53-chrome-" + port);
mkdirSync(outDir, { recursive: true });
const chrome = spawn((process.env.CHROME || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome")), [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, opened, id = 0; const pending = new Map(); const logs = [];
for (let i = 0; i < 50 && !ws; i++) {
  try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = list.find((t) => t.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); opened = new Promise((r) => ws.addEventListener("open", r)); break; } } catch (e) { }
  await sleep(200);
}
await opened;
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200));
  else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
try {
  console.log("connected"); await send("Runtime.enable"); await send("Page.enable"); console.log("enabled");
  await send("Page.navigate", { url: `http://localhost:5180/?stage=forest&stats&gfx=${gfx}` });
  for (let i = 0; i < 900; i++) { await sleep(100); try { if (await ev(`!!(window.skaGame && window.skaGame.debug && window.skaGame.debug.rail())`)) break; } catch (e) { } }
  console.log("loaded"); await sleep(2500);
  const rail = await ev("window.skaGame.debug.rail()");
  for (const t of targets) {
    const [name, xs, zs, bs, ws2] = t.split(":"); const x = +xs, z = +zs, back = +bs || 6;
    let bi = 0, bd = 1e18;
    rail.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; bi = i; } });
    // stand `back` m before the nearest rail point (negative: after it), interpolating between rail points
    let j = bi, p = rail[bi], left = back;
    if (back > 0) { while (j > 0 && left > 0) { const q = rail[j - 1], d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d >= left) { const k = left / d; p = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; left = 0; } else { left -= d; p = q; j--; } } }
    else if (back < 0) { left = -back; while (j < rail.length - 1 && left > 0) { const q = rail[j + 1], d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d >= left) { const k = left / d; p = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; left = 0; } else { left -= d; p = q; j++; } } }
    await ev(`window.skaGame.debug.teleport(${p[0]}, ${p[1] + 0.6}, ${p[2]})`);
    await sleep(+ws2 || 3500);
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, `${gfx}-${name}.png`), Buffer.from(r.result.data, "base64"));
    console.log("shot", name, "at rail", j, "of", rail.length);
  }
  console.log(logs.filter((l) => !/vite|Babylon.js v/.test(l)).slice(0, 15).join("\n"));
} finally { try { ws.close(); } catch (e) { } chrome.kill(); }

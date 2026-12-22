// T136b: a quick probe of the soggy raft in the real game: teleport onto it, log her height, its node height and the safe point.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t136c-probe-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=2000,923", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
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
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    else if (m.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 600));
  });
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
async function shot(name, wait = 300) { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
async function key(code, ms = 120) {
  const k = code.replace("Key", "").toLowerCase();
  await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
}
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
// T136c: phone-size shots of the three fixes: Mikoy's shadow on the wafer checker / crumb path / island / a stepping stone, a candy log from the side and the end.
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s1.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
let acc = 0; const cum = stage.rail.map((p, k) => (acc += k ? Math.hypot(p.x - stage.rail[k - 1].x, p.z - stage.rail[k - 1].z) : 0));
const at = (d) => { let k = 0; while (k < cum.length - 1 && cum[k] < d) k++; return stage.rail[k]; };
const discs = stage.pieces.filter((p) => p.type === "disc");
const probe = `(() => { const s = ${D}.scene(), p = ${D}.pos(); const R = s.activeCamera.getForwardRay().constructor, V = p.constructor; const r = s.pickWithRay(new R(new V(p.x, p.y + 0.3, p.z), new V(0, -1, 0), 30), (m) => !!(m.metadata && m.metadata.track)); const pm = s.getMeshByName("player") ; return { under: r.pickedMesh && r.pickedMesh.name, rs: r.pickedMesh && r.pickedMesh.receiveShadows, shadowAlpha: s.getMaterialByName("shadowMat") ? s.getMaterialByName("shadowMat").alpha : null, links: window.__links || 0 }; })()`;
async function go(name, x, y, z, wait = 5000) {
  await ev(`${D}.teleport(${x}, ${y}, ${z}); true`);
  await sleep(wait);
  log(name + " " + JSON.stringify(await ev(probe)));
  await shot(name, 300);
}
try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s1&stats&gfx=high` });
  await waitFor(ready("candy-s1"), "load", 120);
  await sleep(1500);
  let p = at(10); await go("01-wafer-checker-shadow", p.x, p.y + 0.4, p.z);
  p = at(24); await go("01b-wafer-checker-shadow-2", p.x, p.y + 0.4, p.z);
  p = at(55); await go("02-crumb-path-shadow", p.x, p.y + 0.4, p.z);
  const isl = discs[0]; await go("03-island-glossy", isl.x, isl.y + isl.h / 2 + 0.4, isl.z, 5000);
  const st = discs[2] || discs[1]; await go("04-stepping-stone-glossy", st.x, st.y + st.h / 2 + 0.4, st.z, 5000);
  // a candy log: freeze, put the camera beside it (side) and in line with it (end)
  await go("05-island-for-logs", isl.x, isl.y + isl.h / 2 + 0.4, isl.z, 800);
  for (const view of ["side", "end"]) {
    let name = null;
    for (let t = 0; t < 200 && !name; t++) {
      // freeze and look in ONE evaluation (the log must not move between finding it and the shot)
      name = await ev(`(() => { const s = ${D}.scene(), e = s.getEngine(); const found = s.meshes.find((m) => { if (!/^mover-\\d+-log$/.test(m.name)) return false; const w = m.getAbsolutePosition(); return w.y > -0.3 && Math.hypot(w.x + 14, w.z - 97) < 22 && Math.abs(w.x + 14) > 6; });
        if (!found) return null; window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
        const M = found.getWorldMatrix().m, l = Math.hypot(M[8], M[10]) || 1, a = { x: M[8] / l, z: M[10] / l }, w = found.getAbsolutePosition(), cam = s.activeCamera, V = w.constructor;
        const dist = 3.0, dir = ${JSON.stringify(view)} === "side" ? { x: -a.z, z: a.x } : { x: a.x, z: a.z };
        cam.position = new V(w.x + dir.x * dist, w.y + 1.0, w.z + dir.z * dist); cam.setTarget(new V(w.x, w.y + 0.1, w.z)); s.render(); return found.name; })()`);
      if (!name) await sleep(150);
    }
    if (!name) { log("no log found for " + view); fails++; continue; }
    await shot("06-candy-log-" + view, 200);
    await ev(`(() => { const e = ${D}.scene().getEngine(); for (const f of window.__loops || []) e.runRenderLoop(f); window.__loops = null; return true; })()`);
    await sleep(500);
  }
  { const all = await ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length > 0, `0 shader links during play (${all.links.length} links in all)`); }
  log("logs: " + logs.filter((l) => /rror|EXC|link|compile/i.test(l)).slice(0, 8).join(" | "));
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n" + logs.join("\n")); try { ws && ws.close(); } catch (e) {} chrome.kill(); }

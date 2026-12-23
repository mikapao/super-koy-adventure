// T137c (from the T137b tool): browser check of the tight footprint (collision.js `tight`) and the new hop spacing; the T137b header follows. Browser check of the hop spacing (headless Chrome, CDP) against the dev server; header from team/reports/T137-shots/tools/shots.mjs.
//   S2 pond: she stands on lantern island 1, walks straight at the next piece without jumping -> she falls into the syrup (y < -1.2, a heart is
//   lost, she comes back); then the same walk with a jump at the edge -> she lands on it. The same for S1 stone 1 -> stone 2.
//   Phone-size shots (844 x 390 @2x) of the pond and the stones; a 2000 x 923 side shot of each.
// (T137c: the jump is held while she is above the take-off top, not for a fixed 450 ms of real time: a slow headless frame of 300 ms cut one jump short.)
// node team/reports/T137c-shots/tools/shots.mjs team/reports/T137c-shots     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { platformAt } from "../../../../src/logic/movers.js";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t137c-shots-" + port);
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
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
const camHook = (px, py, pz, tx, ty, tz) => `(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(${px}, ${py}, ${pz}); cam.setTarget(new V(${tx}, ${ty}, ${tz})); }); return true; })()`;
const camFree = `(() => { const sc = ${D}.scene(); if (window.__hi) sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; return true; })()`;
async function tp(p, wait = 2500) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await sleep(wait); }
// the bot: walk at the live centre of `target` ({ x, z } or a mover's node name); jump = jump when she is `jumpAt` m before the near piece's edge (radius R about (cx, cz)); records the lowest y
const BOTCODE = `(() => { const g = window.skaGame.debug; window.__job = null; window.__minY = 1e9;
  g.setBotInput((inp) => { const j = window.__job; if (!j) return { ...inp, x: 0, y: 0 };
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    window.__minY = Math.min(window.__minY, p.y);
    let t = j.target; if (j.node) { const n = g.scene().getTransformNodeByName(j.node); t = { x: n.position.x, z: n.position.z }; }
    let dx = t.x - p.x, dz = t.z - p.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    let jump = false; if (j.jump && !j.jumped && Math.hypot(p.x - j.cx, p.z - j.cz) >= j.R - j.jumpAt && p.y > j.top - 0.2) { jump = true; j.jumped = true; j.tj = performance.now(); }
    const stop = d < 0.5 || (j.stopY !== undefined && p.y < j.stopY);
    return { ...inp, y: stop ? 0 : dx * fx + dz * fz, x: stop ? 0 : dx * fz - dz * fx, jumpPressed: jump, jumpHeld: jump || (j.jumped && p.y > j.top - 0.05 && performance.now() - j.tj < 1500) }; }); return true; })()`;
const startJob = (job) => ev(`window.__minY = 1e9; window.__job = ${JSON.stringify(job)}; true`);
const endJob = () => ev(`window.__job = null; true`);
const hideUi = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`;
const phone = (on) => send("Emulation.setDeviceMetricsOverride", on ? { width: 844, height: 390, deviceScaleFactor: 2, mobile: false } : { width: 0, height: 0, deviceScaleFactor: 0, mobile: false });

async function hop(label, from, toPoint, node, expectFall, jumpAt = 0.35) {
  // stand in the middle of `from` (a disc), walk at the target; with a jump she must end on it, without she must fall
  await tp({ x: from.x, y: from.y, z: from.z }, 1500);
  await startJob({ target: toPoint, node, jump: !expectFall, jumpAt, cx: from.x, cz: from.z, R: from.r, top: from.y, stopY: expectFall ? -3.0 : undefined, jumped: false, tj: 0 });
  const fell = expectFall ? await waitFor(`window.__minY < ${from.y - 1.2}`, label + ": falls", 8) : (await sleep(4000), true);
  const p = await pos(), minY = await ev("window.__minY");
  if (node) toPoint = await ev(`(() => { const n = ${D}.scene().getTransformNodeByName(${JSON.stringify(node)}); return { x: n.position.x, z: n.position.z }; })()`);
  await endJob();
  if (expectFall) check(fell && minY < from.y - 1.2, `${label}: walked at it without jumping -> fell (lowest y ${minY.toFixed(2)}, top ${from.y.toFixed(2)})`);
  else check(minY > from.y - 0.8 && Math.hypot(p.x - toPoint.x, p.z - toPoint.z) < 2.6, `${label}: jumped at a walk -> landed (lowest y ${minY.toFixed(2)}, now ${r2(p)})`);
}

// T137c: she is put with her centre `d` m past the near edge of a disc (towards `toward`), standing still: held (d small) or falls (d large)?
async function stand(label, from, toward, d, expectHold, shotName) {
  const L = Math.hypot(toward.x - from.x, toward.z - from.z), ux = (toward.x - from.x) / L, uz = (toward.z - from.z) / L;
  const sp = { x: from.x + ux * (from.r + d), y: from.y, z: from.z + uz * (from.r + d) };
  await startJob({ target: sp, jump: false, jumped: false, tj: 0 });
  await ev(`${D}.teleport(${sp.x}, ${sp.y + 0.15}, ${sp.z}); true`);
  if (shotName) { await sleep(expectHold ? 900 : 260); await shot(shotName, 0); }
  await sleep(expectHold ? 1500 : 1800);
  const p = await pos(), minY = await ev("window.__minY"); await endJob();
  if (expectHold) check(minY > from.y - 0.3 && Math.abs(p.y - from.y) < 0.2, `${label}: centre ${d.toFixed(2)} m past the edge -> still held (lowest y ${minY.toFixed(2)}, now ${r2(p)})`);
  else check(minY < from.y - 1.0, `${label}: centre ${d.toFixed(2)} m past the edge -> drops (lowest y ${minY.toFixed(2)})`);
  await sleep(2500);
}

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  // ================= S2: the pond =================
  const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s2.json", import.meta.url), "utf8")), stage = assembleStage(json);
  const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
  const tOf = (p) => closestOnRail(RAIL, p).t;
  const isl = stage.pieces.filter((p) => p.mallow === "island"), top = (p) => p.y + p.h / 2;
  const movers = stage.movers, idxOf = (m) => movers.indexOf(m);
  // the pad after lantern island 1 (the next hop in walking order), the drifting island after island 2
  const nextPad = (i) => movers.filter((m) => m.beat === "B").sort((a, b) => tOf(a.from) - tOf(b.from)).find((m) => tOf(m.from) > tOf(i));
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s2&stats&gfx=high` });
  check(await waitFor(ready("candy-s2"), "spoke 2 load", 120), "spoke 2 loads");
  await sleep(2500); await ev(hideUi); await ev(BOTCODE);
  const I1 = { x: isl[0].x, y: top(isl[0]), z: isl[0].z, r: isl[0].r }, P1 = nextPad(isl[0]), nodeP1 = `mover-${idxOf(P1)}`;
  log(`island 1 top ${I1.y.toFixed(2)}, r ${I1.r}; next piece ${nodeP1} (${P1.w} x ${P1.d} m, bobbing ${!!P1.bob})`);
  await hop("S2 island 1 -> bobbing island", I1, null, nodeP1, true);
  await sleep(2500); // she comes back to the last safe spot
  await hop("S2 island 1 -> bobbing island", I1, null, nodeP1, false);
  // T137c: the walking jump must land every time (the T137b flake): 6 more tries at different phases of the bobbing
  for (let k = 0; k < 6; k++) { await sleep(700 * k); await hop(`S2 island 1 -> bobbing island (try ${k + 2})`, I1, null, nodeP1, false); }
  // T137c: half her body over the edge is fine, a centre past it is not
  const toP1 = await ev(`(() => { const n = ${D}.scene().getTransformNodeByName(${JSON.stringify(nodeP1)}); return { x: n.position.x, z: n.position.z }; })()`);
  await stand("S2 island 1", I1, toP1, 0.06, true);
  await stand("S2 island 1", I1, toP1, 0.30, false);
  // phone-size shots of the pond
  await phone(true); await sleep(800);
  await stand("S2 island 1 (phone shot)", I1, toP1, 0.08, true, "07-s2-edge-half-over-phone");
  await stand("S2 island 1 (phone shot)", I1, toP1, 0.32, false, "08-s2-edge-dropping-phone");
  await tp({ x: I1.x, y: I1.y, z: I1.z }, 3000); await shot("01-s2-pond-phone", 0);
  const i2 = isl[1], i3 = isl[2];
  await tp({ x: i2.x, y: top(i2), z: i2.z }, 3500); await shot("02-s2-pond-drifting-phone", 0);
  await phone(false); await sleep(800);
  // a side view over the first stretch of pads (2000 x 923)
  { const t0 = tOf(I1), a = RAIL.map((p, k) => ({ p, k })); void a;
    const q = (t) => { let i = 1; const cum = [0]; for (let k = 1; k < RAIL.length; k++) cum.push(cum[k - 1] + Math.hypot(RAIL[k][0] - RAIL[k - 1][0], RAIL[k][2] - RAIL[k - 1][2])); while (i < RAIL.length - 1 && cum[i] < t) i++; const A = RAIL[i - 1], B = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: A[0] + (B[0] - A[0]) * f, y: A[1] + (B[1] - A[1]) * f, z: A[2] + (B[2] - A[2]) * f, tx: (B[0] - A[0]) / L, tz: (B[2] - A[2]) / L }; };
    const m = q(t0 + 14), s = { x: m.x + m.tz * 16, z: m.z - m.tx * 16 };
    await tp({ x: I1.x, y: I1.y, z: I1.z }, 2000);
    await ev(camHook(s.x - m.tx * 4, 8, s.z - m.tz * 4, m.x, -0.4, m.z)); await sleep(1800);
    await shot("03-s2-pond-side-gaps", 0); await ev(camFree);
    // mid-fall: she walks off the island (shot while she drops)
    await tp({ x: I1.x, y: I1.y, z: I1.z }, 1500);
    await startJob({ target: null, node: nodeP1, jump: false, cx: I1.x, cz: I1.z, R: I1.r, top: I1.y, jumped: false, tj: 0, stopY: -3 });
    await waitFor(`window.__minY < ${I1.y - 0.5}`, "mid-fall", 8); await shot("04-s2-walk-off-falling", 0); await endJob(); }
  // ================= S1: the stones =================
  const j1 = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s1.json", import.meta.url), "utf8")), s1 = assembleStage(j1);
  const R1 = s1.rail.map((p) => [p.x, p.y, p.z]);
  const t1 = (p) => closestOnRail(R1, p).t;
  const stones = s1.pieces.filter((p) => p.type === "disc" && p.stone && p.r < 2).sort((a, b) => t1(a) - t1(b));
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s1&stats&gfx=high` });
  check(await waitFor(ready("candy-s1"), "spoke 1 load", 120), "spoke 1 loads");
  await sleep(2500); await ev(hideUi); await ev(BOTCODE);
  const S0 = { x: stones[0].x, y: stones[0].y + stones[0].h / 2, z: stones[0].z, r: stones[0].r }, S1 = stones[1];
  await hop("S1 stone 1 -> stone 2", S0, { x: S1.x, z: S1.z }, null, true);
  await sleep(2500);
  await hop("S1 stone 1 -> stone 2", S0, { x: S1.x, z: S1.z }, null, false);
  for (let k = 0; k < 3; k++) await hop(`S1 stone 1 -> stone 2 (try ${k + 2})`, S0, { x: S1.x, z: S1.z }, null, false);
  await stand("S1 stone 1", S0, { x: S1.x, z: S1.z }, 0.06, true);
  await stand("S1 stone 1", S0, { x: S1.x, z: S1.z }, 0.30, false);
  await phone(true); await sleep(800);
  await stand("S1 stone 1 (phone shot)", S0, { x: S1.x, z: S1.z }, 0.08, true, "09-s1-stone-edge-half-over-phone");
  await tp({ x: S0.x, y: S0.y, z: S0.z }, 3000); await shot("05-s1-stones-phone", 0);
  await phone(false); await sleep(800);
  { const s = stones[1], q = stones[2], dx = q.x - s.x, dz = q.z - s.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    await tp({ x: S0.x, y: S0.y, z: S0.z }, 1500);
    await ev(camHook(s.x - uz * 12 - ux * 3, 5.5, s.z + ux * 12 - uz * 3, (s.x + q.x) / 2, -0.8, (s.z + q.z) / 2)); await sleep(1800);
    await shot("06-s1-stones-side", 0); await ev(camFree); }
  log("logs: " + logs.filter((l) => /rror|EXC|link|compile/i.test(l)).slice(0, 8).join(" | "));
  log(`exceptions: ${logs.filter((l) => l.startsWith("EXC")).length}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n" + logs.join("\n")); try { ws && ws.close(); } catch (e) {} chrome.kill(); }

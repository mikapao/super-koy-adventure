// T135: the Dessert Town spoke round trips in headless Chrome (CDP) against a running dev server (PORT, default 5180).
// Through the real game with a stick bot (window.skaGame.debug.setBotInput, ?stats):
//   hub portal -> walk to gate S1 -> E -> spoke 1 -> checkpoint -> key -> end gate (hop onto the slabs, E) -> back in the hub at gate S1 + banner;
//   gate S3 (Tier 2) and gate S5 (Tier 3) the same (Mikoy is put at those gates' spawn spots; T134's hub-shots walk the rides up);
//   spoke 2 to its checkpoint, reload + Continue -> spoke 2 checkpoint 1; reload + Continue with a hub-only save -> the hub portal;
//   the title's Stages panel (Dessert Town row) and the dev panel.
// Shader links are counted per load (T49 instrumentation inst.js): links after the first play frame of each load must be 0.
// node spoke-shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.argv[2] || ".";
const port = 9400 + Math.floor(Math.random() * 400);
const profile = join(process.env.TMPDIR || "/tmp", "t135-chrome-" + port);
const devPort = process.env.PORT || 5180;
mkdirSync(outDir, { recursive: true });
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader", "--window-size=960,540", "--no-first-run", "--mute-audio", "--disable-background-timer-throttling",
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
async function shot(name, wait = 400) { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name + ".png"), Buffer.from(r.result.data, "base64")); log(`shot ${name}`); }
const D = "window.skaGame.debug";
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const out = [];
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
async function key(code, ms = 120) {
  const k = code.replace("Key", "").toLowerCase();
  await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
}
// Per-load play starts (state -> "playing") and ends, so shader links can be put into "during play" segments.
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// The stick bot: waypoints [[x, z, tol?], ...]; window.__hop = goal { x, y, z }: hops onto the stone gate's slabs when close.
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastHop = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = w[0][0] - p.x, dz = w[0][1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (w[0][2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d; dz /= d;
    const h = window.__hop, now = performance.now();
    const hop = !!h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastHop > 700;
    if (hop) lastHop = now;
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: hop || inp.jumpPressed, jumpHeld: now - lastHop < 250 || inp.jumpHeld }; }); })()`;
async function walkTo(wps, label, maxS = 40) {
  await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: reached ${JSON.stringify(await pos())}`); return true; } }
  log(`${label}: NOT reached, at ${JSON.stringify(await pos())}, left ${JSON.stringify(await ev("window.__wp"))}`);
  fails++;
  return false;
}
async function waitFor(expr, label, maxS = 30) { for (let i = 0; i < maxS * 20; i++) { try { if (await ev(expr)) return true; } catch (e) { /* reloading */ } await sleep(50); } log(`${label}: timed out`); fails++; return false; }
const ready = (stageId) => `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === ${JSON.stringify(stageId)}; } catch (e) { return false; } })()`;
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;

// From inside a hub gate's spawn walk into its trigger, check the button, (shot), press E, wait for the spoke.
async function enterGate(n, shotName) {
  const d = await des(), g = d.gates[n - 1];
  const u = { x: Math.sin(g.yaw), z: Math.cos(g.yaw) };
  await walkTo([[g.x - u.x * 0.55, g.z - u.z * 0.55, 0.25]], `hub: into gate S${n}`);
  await sleep(300);
  check(await ev(`${D}.interactShown()`), `gate S${n}: the interact button shows`);
  if (shotName) { await ev(`${D}.camYaw(${(Math.atan2(u.x, u.z) * 180) / Math.PI + 25})`); await sleep(900); await shot(shotName); }
  await key("KeyE");
  check(await waitFor(ready(`candy-s${n}`), `spoke ${n} load`, 60), `gate S${n} -> candy-s${n} loaded (no story)`);
}
// Plays a loaded spoke: along the rail to the checkpoint, the key, the end gate (E) and back to the hub at gate N.
async function playSpoke(n, { keyShot = null, spokeShot = null, bannerShot = null, stopAtCheckpoint = false } = {}) {
  await ev(BOT);
  const rail = await ev(`${D}.rail()`), goal = await ev(`${D}.goal()`), gm = await ev(`${D}.gems()`), d0 = await des();
  const cp = gm.checkpoints[0];
  if (spokeShot) { await sleep(800); await shot(spokeShot); }
  const p0 = await pos();
  const fwd = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
  const along = (p) => (p.x - goal.x) * fwd.x + (p.z - goal.z) * fwd.z;
  const wps = rail.filter((p) => Math.hypot(p[0] - p0.x, p[2] - p0.z) > 1 && along({ x: p[0], z: p[2] }) < -6.5).map((p) => [p[0], p[2], 0.6]);
  const iCp = wps.reduce((b, p, i) => (Math.hypot(p[0] - cp.x, p[1] - cp.z) < Math.hypot(wps[b][0] - cp.x, wps[b][1] - cp.z) ? i : b), 0);
  await walkTo([...wps.slice(0, iCp + 1), [cp.x, cp.z, 0.5]], `spoke ${n}: to the checkpoint`, 60);
  await sleep(300);
  const c = (await des()).checkpoint;
  check(c && c.stage === `candy-s${n}` && c.index === 0, `spoke ${n}: checkpoint 1 saved for Continue ${JSON.stringify(c)}`);
  if (stopAtCheckpoint) return;
  await walkTo(wps.slice(iCp + 1), `spoke ${n}: past the checkpoint`, 60);
  if (d0.key) {
    const k = d0.key.spot;
    await walkTo([[k.x - fwd.x * 4.2, k.z - fwd.z * 4.2, 0.4]], `spoke ${n}: in front of the key`);
    if (keyShot) { // wait until the spinning key shows its face to the camera
      await sleep(600);
      await waitFor(`(() => { const m = ${D}.scene().getMeshByName("dessert-key"), c = ${D}.camera(); const v = Math.atan2(c.lx - c.x, c.lz - c.z); return Math.abs(Math.sin(m.rotation.y - v)) < 0.12; })()`, "key face", 10);
      await shot(keyShot, 0);
    }
    await walkTo([[k.x, k.z, 0.4]], `spoke ${n}: to the key`);
    await sleep(200);
    check((await des()).key.got === true, `spoke ${n}: key ${d0.key.n} picked up`);
  } else check(d0.key === null, `spoke ${n}: no key in this spoke`);
  await ev(`window.__hop = ${JSON.stringify(goal)}`);
  await walkTo([[goal.x - fwd.x * 0.55, goal.z - fwd.z * 0.55, 0.35]], `spoke ${n}: to the end gate`);
  await ev(`window.__hop = null`);
  await sleep(300);
  check(await ev(`${D}.interactShown()`), `spoke ${n}: the end gate button shows`);
  await key("KeyE");
  check(await waitFor(ready("candy"), `hub load after spoke ${n}`, 60), `spoke ${n} end gate -> the hub`);
  await sleep(150);
  const d = await des(), p = await pos(), sp = (await ev(`${D}.hub()`)).spawns[`gate${n}`];
  check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6 && Math.abs(p.y - sp.y) < 0.6, `back in the hub at gate S${n}'s spawn: ${r2(p)} vs ${r2(sp)}`);
  const want = n < 5 ? `Key ${n} found!` : "Back to Dessert Town";
  check(d.bannerOn && d.banner === want, `banner "${d.banner}" (want "${want}")`);
  check(n < 5 ? d.keys[n - 1] === true : d.keys[4] === false, `keys saved ${JSON.stringify(d.keys)}`);
  check(d.checkpoint && d.checkpoint.stage === "candy" && d.checkpoint.index === 0, `the hub is the last place for Continue ${JSON.stringify(d.checkpoint)}`);
  if (bannerShot) { await ev(`${D}.camYaw(${(Math.atan2(-Math.sin(sp.yaw), -Math.cos(sp.yaw)) * 180) / Math.PI + 180})`); await shot(bannerShot); }
  await sleep(3300); // the banner stays 2.8 s after the fade in
  check(!(await des()).bannerOn, "the banner went away by itself");
}
async function tapToPlay() {
  await waitFor(`!!document.querySelector(".splash, .screen")`, "splash", 20);
  await sleep(500);
  await send("Input.dispatchKeyEvent", { type: "keyDown", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", code: "Enter", key: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor(`[...document.querySelectorAll(".title button")].some((b) => b.offsetParent && b.textContent === "Stages")`, "title", 20);
  await sleep(1200);
}
const clickText = (sel, text) => ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && x.offsetParent); if (b) b.click(); return !!b; })()`);
function shaderReport(label, all) {
  const segs = all.segs, links = all.links;
  let bad = 0;
  for (const s of segs) {
    const n = links.filter((l) => l.frame > s.start && l.frame < s.end);
    bad += n.length;
    log(`  ${label} play segment ${s.stage} frames ${s.start}..${s.end === null ? "now" : s.end}: ${n.length} shader links${n.length ? " " + JSON.stringify(n.map((l) => l.defs.slice(0, 100))) : ""}`);
  }
  check(bad === 0 && segs.length > 0, `${label}: 0 shader links during play over ${segs.length} loads (${links.length} links in all)`);
}
async function nav(url, label) {
  try { if (await ev("!!(window.__segs && window.__segs.length)")) shaderReport(label, await linkState()); } catch (e) { /* no page yet */ }
  await send("Page.navigate", { url });
}
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? null : s.end })).map((s) => ({ ...s, end: s.end ?? 1e12 })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("../../T49-shots/tools/inst.js", import.meta.url), "utf8") });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  // ---- part 1: the round trips (a fresh save; direct hub load) ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&stats&gfx=high` });
  await waitFor(ready("candy"), "hub load", 90);
  await ev("localStorage.removeItem('superKoyAdventure.progress'); true");
  log(`hub ready at frame ${await ev("window.__frame")}; dessert ${JSON.stringify(await des())}`);
  await ev(BOT);
  // portal -> bridge -> courtyard -> round the west walkway (clear of the drum and the lollipops) -> gate S1's spawn
  const P = (r, b) => [+(r * Math.cos(b * Math.PI / 180)).toFixed(3), +(r * Math.sin(b * Math.PI / 180)).toFixed(3)];
  await walkTo([[0, -40.3], [0, -31], [0, -27.5], [-4.95, -28.07], [-9.75, -26.78], [-14.25, -24.68], [-18.32, -21.83], [-21.83, -18.32], [-24.68, -14.25], [-26.4, -8.2], [-25.03, -4.87, 0.3]], "hub: portal -> gate S1 (west walkway, clear of the drum)", 60);
  await enterGate(1, "01-hub-gate-S1-interact-button");
  await playSpoke(1, { spokeShot: "02-spoke1-greybox", keyShot: "03-spoke1-key", bannerShot: "04-hub-banner-key1-found" });
  // S3 (Tier 2) and S5 (Tier 3): put at the gate's spawn (the rides up are T133/T134's), walk into the trigger
  for (const n of [3, 5]) {
    await ev(BOT);
    const sp = (await ev(`${D}.hub()`)).spawns[`gate${n}`];
    await ev(`${D}.teleport(${sp.x}, ${sp.y + 0.4}, ${sp.z})`);
    await sleep(600);
    await enterGate(n, n === 3 ? "05-hub-gate-S3-tier2" : "06-hub-gate-S5-tier3");
    await playSpoke(n, { spokeShot: n === 3 ? "07-spoke3-greybox" : null, keyShot: n === 3 ? "08-spoke3-key" : null, bannerShot: n === 5 ? "09-hub-banner-back-S5" : null });
  }
  // ---- part 2: Continue from a spoke checkpoint ----
  {
    await ev(BOT);
    const sp = (await ev(`${D}.hub()`)).spawns.gate2;
    await ev(`${D}.teleport(${sp.x}, ${sp.y + 0.4}, ${sp.z})`);
    await sleep(600);
    await enterGate(2, null);
    await playSpoke(2, { stopAtCheckpoint: true });
  }
  await nav(`http://localhost:${devPort}/?stats&dev&gfx=high`, "round trips + spoke 2");
  await tapToPlay();
  const line = await ev(`document.querySelector(".continue-line").textContent`);
  check(line === "Dessert Town - Marshmallow Meadow - checkpoint 1", `title Continue line "${line}"`);
  await shot("10-title-continue-spoke2");
  await clickText(".title button", "Continue");
  check(await waitFor(ready("candy-s2"), "Continue load", 60), "Continue -> spoke 2");
  {
    const p = await pos(), cp = (await ev(`${D}.gems()`)).checkpoints[0];
    check(Math.hypot(p.x - cp.x, p.z - cp.z) < 1.5, `Continue starts at spoke 2 checkpoint 1: ${r2(p)} vs ${r2(cp)}`);
  }
  // ---- part 3: a hub-only save: Continue starts the hub at the portal ----
  await ev(`(() => { const k = "superKoyAdventure.progress", d = JSON.parse(localStorage.getItem(k)); d.checkpoint = { stage: "candy", index: 0 }; localStorage.setItem(k, JSON.stringify(d)); return true; })()`);
  await nav(`http://localhost:${devPort}/?stats&dev&gfx=high`, "Continue spoke 2");
  await tapToPlay();
  const line2 = await ev(`document.querySelector(".continue-line").textContent`);
  check(line2 === "Dessert Town", `title Continue line with a hub save "${line2}"`);
  await clickText(".title button", "Continue");
  check(await waitFor(ready("candy"), "Continue hub load", 60), "Continue -> the hub");
  {
    const p = await pos(), sp = (await ev(`${D}.hub()`)).spawns.portal;
    check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6, `Continue starts the hub at the portal: ${r2(p)} vs ${r2(sp)}`);
  }
  // ---- part 4: the Stages panel row and the dev panel (title) ----
  await ev(`(() => { const k = "superKoyAdventure.progress", d = JSON.parse(localStorage.getItem(k)); d.unlocked = ["forest", "snow", "candy"]; localStorage.setItem(k, JSON.stringify(d)); return true; })()`);
  await nav(`http://localhost:${devPort}/?stats&dev&gfx=high`, "Continue hub");
  await tapToPlay();
  await clickText(".title button", "Stages");
  await waitFor(`[...document.querySelectorAll(".stage-panel button")].some((b) => b.textContent === "Spoke 5")`, "stages row", 20);
  await sleep(1500);
  const row = await ev(`[...document.querySelectorAll('.stage-panel button[data-stage^="candy"]')].map((b) => b.textContent).join(" ")`);
  check(/Hub Spoke 1 1 Spoke 2 1 Spoke 3 1 Spoke 4 1 Spoke 5 1/.test(row), `Stages panel Dessert Town row: "${row}"`);
  await shot("11-title-stages-panel");
  // a Stages panel spoke checkpoint button loads that spoke at its checkpoint (no story)
  await ev(`document.querySelector('.stage-panel button[data-stage="candy-s4"][data-cp="0"]').click()`);
  check(await waitFor(ready("candy-s4"), "Stages panel spoke 4 cp", 60), "Stages panel: Spoke 4 checkpoint 1 loads spoke 4");
  {
    const p = await pos(), cp = (await ev(`${D}.gems()`)).checkpoints[0];
    check(Math.hypot(p.x - cp.x, p.z - cp.z) < 1.5, `at spoke 4 checkpoint 1: ${r2(p)}`);
  }
  await nav(`http://localhost:${devPort}/?stats&dev&gfx=high`, "Stages panel spoke 4 cp");
  await tapToPlay();
  await clickText(".title button", "Dev");
  await waitFor(`[...document.querySelectorAll(".dev-panel .dev-label")].some((b) => /S5 Candy Cane/.test(b.textContent)) && ![...document.querySelectorAll(".dev-panel .dev-msg")].some((m) => m.textContent === "loading...")`, "dev rows", 20);
  await sleep(800);
  const devRows = await ev(`[...document.querySelectorAll(".dev-panel .dev-row")].map((r) => r.querySelector(".dev-label").textContent + ": " + [...r.querySelectorAll("button")].map((b) => b.textContent).join(" ")).join(" | ")`);
  log(`dev rows: ${devRows}`);
  check(/S1 Caramel Riverbank: Start CP1 End zone/.test(devRows) && /S5 Candy Cane Sky-Bridge: Start CP1 End zone/.test(devRows) && /Dessert Town: Start t2 t3 gate1 gate2 gate3 gate4 gate5/.test(devRows), "dev panel: every spoke (Start, CP1, End zone) and the hub gates");
  await ev(`(() => { const b = document.querySelector(".dev-panel .dev-box"); const r = [...document.querySelectorAll(".dev-panel .dev-row")].find((x) => /Dessert Town/.test(x.textContent)); if (r) r.scrollIntoView({ block: "start" }); return true; })()`);
  await shot("12-dev-panel-spokes");
  // the dev panel: spoke 3 End zone, then back to hub gate 4
  await ev(`(() => { const r = [...document.querySelectorAll(".dev-panel .dev-row")].find((x) => /S3 Cupcake/.test(x.textContent)); [...r.querySelectorAll("button")].find((b) => b.textContent === "End zone").click(); return true; })()`);
  check(await waitFor(ready("candy-s3"), "dev spoke 3", 60), "dev panel: spoke 3 end zone loads");
  await sleep(1500);
  shaderReport("dev panel spoke 3", await linkState());
  log(`console: ${JSON.stringify(logs.filter((l) => !/Babylon\.js v|\[Super Koy\] shaders warmed|^log: \[Super Koy\] t=/.test(l)).slice(0, 30))}`);
  log(`exceptions: ${logs.filter((l) => l.startsWith("EXC")).length}`);
  log(fails ? `${fails} FAILED CHECKS` : "ALL CHECKS PASSED");
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} catch (e) {
  log("ERROR " + (e && e.stack || e));
  writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n");
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill();
}

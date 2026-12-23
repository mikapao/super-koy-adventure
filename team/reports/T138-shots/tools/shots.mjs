// T138: the browser run of Spoke 3 Cupcake Cliffs (headless Chrome, CDP, phone size 844 x 390 @2x) against a running dev server (PORT, 5180):
// hub gate S3 (E) -> spoke 3 -> shots along the run (teleports + the follow camera; a few fixed side cameras) -> a sign's dialog -> the key and
// the end gate (E) -> back in the hub at gate S3 with "Key 3 found!" -> 0 shader links during play over the three loads (hub, spoke, hub) ->
// the overview from above (fog off) and from the side, after a reload.
// node shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { closestOnRail } from "../../../../src/logic/rail.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";

const outDir = process.argv[2] || ".";
const devPort = process.env.PORT || 5180;
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s3.json", import.meta.url), "utf8"));
const stage = assembleStage(json), C = json.cliffs;
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const top = (p) => p.y + p.h / 2;
const side = (p, k) => ({ x: p.x + p.tz * k, z: p.z - p.tx * k }); // k m to the right of a rail point
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// the stick bot: walk to [x, z, tol, jumpAt?] points in turn (camera-relative stick); jumpAt = jump when that close to the point; window.__hop = the gate slabs
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastJump = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const t = w[0], now = performance.now(), p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (t[2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    let jump = false; const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; }
    if (t[3] && d < t[3] && now - lastJump > 900) { jump = true; lastJump = now; }
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;

const c = await openChrome(outDir);
const { send, ev, sleep, shot } = c;
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
async function key(code, vk, ms = 120) { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); }
async function run(items, label, maxS = 60) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: done at ${r2(await pos())}`); return true; } }
  log(`${label}: NOT done, at ${r2(await pos())}`); fails++; return false;
}
async function tp(p, wait = 2500) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await sleep(wait); }
const hideUi = () => ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
const showUi = () => ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) el.style.visibility = ''; return true; })()`);
const nodeAt = (name) => ev(`(() => { const n = ${D}.scene().getTransformNodeByName(${JSON.stringify(name)}); return n ? { x: n.position.x, y: n.position.y, z: n.position.z, on: n.isEnabled() } : null; })()`);
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);

try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  // ---- the hub at gate S3 -> spoke 3 ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&spawn=gate3&stats&gfx=high` });
  check(await waitFor(c, ready("candy"), "hub load", 150), "the hub loads at gate S3");
  await sleep(1500);
  await ev(BOT);
  { const g3 = (await des()).gates[2], u = { x: Math.sin(g3.yaw), z: Math.cos(g3.yaw) };
    await run([[g3.x - u.x * 0.55, g3.z - u.z * 0.55, 0.3]], "hub: into gate S3", 30);
    await sleep(400);
    check(await ev(`${D}.interactShown()`), "hub gate S3: the interact button shows");
    await key("KeyE", 69); }
  check(await waitFor(c, ready("candy-s3"), "spoke 3 load", 150), "gate S3 -> candy-s3 loaded");
  await sleep(2500);
  await hideUi();
  { const p = await pos(); check(Math.abs(p.y - 12) < 0.2, `the spoke starts on Tier 2 (Y ${p.y.toFixed(2)})`); }
  await shot("01-start-tier2", 0);
  // ---- beat A: the cave mouth, the step lights, the liners ----
  { const m = C.tunnel.mouth, t = tOf(m);
    await tp(railAt(t - 9), 2600); await shot("02-cave-mouth", 0);
    const q = railAt(t - 6), s = side(q, -13);
    await ev(camHook(s.x - q.tx * 10, 17, s.z - q.tz * 10, m.x, 15, m.z)); await sleep(2000); await shot("02b-cave-mouth-giant-cupcake", 0); await ev(camFree); }
  { const L = stage.pieces.filter((p) => p.cliff === "stepLight");
    await tp(railAt(tOf(L[0]) - 4.5), 2600); await shot("03-cave-step-lights", 0);
    // a hop from step light 2 to 3 (the stick bot jumps 1.6 m before the next centre)
    await ev(`${D}.teleport(${L[1].x}, ${top(L[1]) + 0.2}, ${L[1].z}); true`); await sleep(1500);
    await ev(`window.__wp = [[${L[2].x}, ${L[2].z}, 0.35, 2.5]]; window.__wpDone = false; window.__air = false; window.__ak = ${D}.scene().onBeforeRenderObservable.add(() => { if (${D}.pos().y > ${top(L[1]) + 0.9}) window.__air = true; }); true`);
    await waitFor(c, "window.__air", "in the air", 6);
    await shot("03b-cave-hop-mid-air", 0);
    await sleep(1500);
    await ev(`${D}.scene().onBeforeRenderObservable.remove(window.__ak); window.__wp = []; true`);
    const p = await pos(); check(Math.hypot(p.x - L[2].x, p.z - L[2].z) < L[2].r && Math.abs(p.y - top(L[2])) < 0.1, `hopped onto step light 3: ${r2(p)}`); }
  { const ln = stage.movers.filter((m) => m.look === "liner"), P2 = C.pits[1], t = tOf(P2.from);
    await tp(railAt(t - 3.5), 2600); await shot("04-cave-liners", 0);
    const k = stage.movers.indexOf(ln[0]);
    // ride a liner pad: wait for it at the near dock, step onto it, it carries her round
    const atDock = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${k}"); return !!n && Math.hypot(n.position.x - ${ln[0].from.x}, n.position.z - ${ln[0].from.z}) < 0.6; })()`;
    check(await waitFor(c, atDock, "liner at the dock", 25), "a liner pad comes round to the near dock");
    const pp = await nodeAt(`mover-${k}`);
    await ev(`${D}.teleport(${pp.x}, ${pp.y + 0.05}, ${pp.z}); true`);
    await sleep(2200); const a = await pos(), na = await nodeAt(`mover-${k}`);
    await shot("04b-cave-liner-ride", 0);
    await sleep(1500); const b = await pos(), nb = await nodeAt(`mover-${k}`);
    check(Math.hypot(a.x - na.x, a.z - na.z) < 1 && Math.hypot(b.x - nb.x, b.z - nb.z) < 1 && Math.hypot(nb.x - na.x, nb.z - na.z) > 1, `the liner pad carries her round (${Math.hypot(nb.x - na.x, nb.z - na.z).toFixed(2)} m)`);
    const piv = P2.pivot, q0 = railAt(t - 2.5), s = side(q0, 3.2);
    await ev(camHook(s.x, P2.from.y + 4.2, s.z, piv.x, P2.from.y - 0.2, piv.z)); await sleep(800); await shot("04c-cave-liners-candle", 0); await ev(camFree); }
  // ---- beat B: the switchbacks ----
  { const cr = C.slots.find((s) => s.kind === "crack"), t = tOf(cr.a);
    await tp(railAt(t - 5.5), 2600); await shot("05-leg1-cracks", 0);
    const st = railAt(t - 3.0);
    await ev(`${D}.teleport(${st.x}, ${st.y + 0.2}, ${st.z}); true`); await sleep(1200);
    const fwd = railAt(t + 3.5);
    await ev(`window.__wp = [[${fwd.x}, ${fwd.z}, 0.4, 4.0]]; window.__wpDone = false; window.__air = false; window.__ak = ${D}.scene().onBeforeRenderObservable.add(() => { if (${D}.pos().y > ${st.y + 0.8}) window.__air = true; }); true`);
    await waitFor(c, "window.__air", "in the air", 6); await shot("05b-leg1-crack-jump", 0);
    await sleep(1500); await ev(`${D}.scene().onBeforeRenderObservable.remove(window.__ak); window.__wp = []; true`);
    const p = await pos(); check(p.y > cr.y - 0.2, `jumped the crack: ${r2(p)}`); }
  { const d0 = stage.rollers[0], t = tOf({ x: (d0.from.x + d0.to.x) / 2, z: (d0.from.z + d0.to.z) / 2 });
    await tp(railAt(t - 3.2), 1200);
    // wait for a drip sliding across the ledge in front of her
    const sliding = `(() => { const n = ${D}.scene().getTransformNodeByName("roller-1"); if (!n || !n.isEnabled()) return false; const fx = ${d0.from.x}, fz = ${d0.from.z}; return Math.hypot(n.position.x - ${stage.rollers[1].from.x}, n.position.z - ${stage.rollers[1].from.z}) > 1.6 && Math.hypot(n.position.x - ${stage.rollers[1].from.x}, n.position.z - ${stage.rollers[1].from.z}) < 3.2; })()`;
    check(await waitFor(c, sliding, "drip sliding", 20), "a frosting drip slides across leg 2");
    await shot("06-leg2-drip-sliding", 0); }
  { // a hairpin: round hairpin 2 (station 9) along its rail; the follow camera turns with her
    const t9 = tOf(C.valve) - 6.6 - 7.5 - 10; // (the valve stands 6.6 m into the CP pad, after leg 3's 7.5 m ramp; the hairpin is 10 m)
    await tp(railAt(t9 - 2.5), 1800);
    const wps = []; for (let k = 1; k <= 7; k++) { const q = railAt(t9 + k * 1.6); wps.push([q.x, q.z, 0.5]); }
    await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false; true`); await sleep(2400);
    await shot("07-hairpin", 0);
    const hp = railAt(t9 + 5), back = railAt(t9 - 9);
    await ev(camHook(back.x - back.tx * 4, hp.y + 9, back.z - back.tz * 4, hp.x, hp.y, hp.z)); await sleep(500); await shot("07b-hairpin-from-above", 0); await ev(camFree);
    await sleep(1500); await ev("window.__wp = []; true"); }
  { const v = C.valve, cp = stage.checkpoints[0], t = tOf(cp);
    await tp(railAt(t - 6), 1200);
    await run([[cp.x, cp.z, 0.6]], "to CP3", 15); await sleep(900);
    check(!!(await des()).checkpoint && (await des()).checkpoint.stage === "candy-s3", `CP3 saved ${JSON.stringify((await des()).checkpoint)}`);
    await shot("08-valve-ledge-cp3", 0);
    const q = railAt(t + 1.4), s = side(q, 5.5);
    await ev(camHook(s.x + q.tx * 2.5, cp.y + 2.6, s.z + q.tz * 2.5, v.x, v.y + 1.4, v.z)); await sleep(1500); await shot("08b-valve-close", 0); await ev(camFree); }
  { const W = stage.movers.find((m) => m.wafer), k = stage.movers.indexOf(W), cv = C.slots.find((s) => s.kind === "crevasse"), t = tOf(cv.a);
    await tp(railAt(t - 1.0), 1200);
    const near = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${k}"); return !!n && Math.hypot(n.position.x - ${W.from.x}, n.position.z - ${W.from.z}) < 0.3; })()`;
    await waitFor(c, near, "wafer at the near dock", 12);
    await shot("09-leg4-wafer-docked", 0);
    const s = side(railAt(t + 3.5), -8);
    await ev(camHook(s.x, cv.y + 5, s.z, (cv.a.x + cv.b.x) / 2, cv.y - 1.5, (cv.a.z + cv.b.z) / 2)); await sleep(2600); await shot("09b-crevasse-wafer-side", 0); await ev(camFree); }
  { // the switchbacks from the side (the stepped frosting tiers)
    const a = railAt(tOf(C.slots[0].a)), b = railAt(tOf(stage.checkpoints[0])), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    await tp(b, 1500);
    await ev(camHook(mx + 34, 30, mz - 22, mx - 4, 16.5, mz + 2)); await sleep(2600); await shot("10-switchbacks-tiers", 0); await ev(camFree); }
  // ---- beat C: the summit ----
  { const l1 = stage.pieces.find((p) => p.cliff === "ledge");
    await tp(railAt(tOf(l1) - 6), 2500); await shot("11-summit-plaza-ledges", 0);
    const land = stage.pieces.find((p) => p.cliff === "landing"), L = stage.movers.find((m) => m.elevator), k = stage.movers.indexOf(L);
    await ev(`${D}.teleport(${land.x}, ${top(land) + 0.2}, ${land.z}); true`); await sleep(1500);
    const low = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${k}"); return !!n && n.position.y < ${L.from.y + 0.02}; })()`;
    await waitFor(c, low, "lift down", 12);
    const lp = await nodeAt(`mover-${k}`);
    await ev(`${D}.teleport(${lp.x}, ${lp.y + 0.05}, ${lp.z}); true`);
    const up = `(() => ${D}.pos().y > ${L.from.y + 1.2})()`;
    await waitFor(c, up, "riding up", 12);
    await shot("12-summit-cream-lift-rising", 0);
    await waitFor(c, `(() => ${D}.pos().y > ${L.to.y - 0.05})()`, "at the top", 8);
    const p = await pos(); check(p.y > L.to.y - 0.1, `the cream lift carries her up to ${p.y.toFixed(2)} (top ${L.to.y})`);
    const sw = C.swirl, q = railAt(tOf(L.from));
    await ev(camHook(q.x + (q.x - sw.x) * 1.6, L.to.y + 4, q.z + (q.z - sw.z) * 1.6, q.x, L.from.y + 1, q.z)); await sleep(1500); await shot("12b-summit-lift-side", 0); await ev(camFree); }
  // ---- a sign and its dialog ----
  { const sg = json.signs.find((s) => s.id === "s3-drips");
    await tp({ x: sg.x + Math.sin(sg.yaw) * 1.3, y: sg.y, z: sg.z + Math.cos(sg.yaw) * 1.3 }, 1500);
    await ev(`${D}.facePoint(${sg.x}, ${sg.z}); true`); await sleep(400);
    await showUi(); await sleep(300);
    check(await ev(`${D}.interactShown()`), "the talk button shows at the sign");
    await shot("13-sign-drips", 0);
    await key("KeyE", 69); await sleep(1500);
    check((await ev(`${D}.talkIndex()`)) >= 0, "the sign's dialog opens");
    await shot("13b-sign-drips-dialog", 0);
    for (let i = 0; i < 8 && (await ev(`${D}.talkIndex()`)) !== -1; i++) { await key("Enter", 13); await sleep(900); }
    check((await ev(`${D}.talkIndex()`)) === -1, "the dialog closes");
    await hideUi(); }
  // ---- the key + end gate by the cherry, then back to the hub ----
  { const goal = stage.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) }, spot = keySpot(goal, json.key);
    await tp({ x: goal.x - gf.x * 9.2, y: goal.y, z: goal.z - gf.z * 9.2 }, 3000);
    await shot("14-key-end-gate-cherry", 0);
    await ev(`window.__hop = ${JSON.stringify({ x: goal.x, y: goal.y, z: goal.z })}; true`);
    await run([[spot.x, spot.z, 0.4]], "to the key", 20);
    await sleep(500);
    check((await des()).key.got === true, "key 3 picked up");
    await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.6]], "to the end gate", 30);
    await ev("window.__wp = []; window.__hop = null; true");
    await sleep(500);
    check(await ev(`${D}.interactShown()`), "the end gate button shows");
    await key("KeyE", 69);
    check(await waitFor(c, ready("candy"), "hub load after spoke 3", 150), "spoke 3 end gate -> the hub");
    await waitFor(c, `${D}.dessert().bannerOn`, "banner", 8);
    const d = await des(), p = await pos(), sp = (await ev(`${D}.hub()`)).spawns.gate3;
    check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6 && Math.abs(p.y - sp.y) < 0.6, `back in the hub at gate S3's spawn: ${r2(p)} vs ${r2(sp)}`);
    check(d.bannerOn && d.banner === "Key 3 found!", `banner "${d.banner}"`);
    check(d.keys[2] === true && d.done[2] === true, `key 3 saved ${JSON.stringify(d.keys)}, done ${JSON.stringify(d.done)}`);
    await showUi();
    await shot("15-hub-banner-key3-found", 300);
    await sleep(2500); await shot("15b-hub-gate-s3-lights-up", 0); }
  await sleep(1500);
  { const all = await linkState();
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length >= 3, `0 shader links during play after the first play frame over ${all.segs.length} loads (${all.links.length} links in all)`); }
  // ---- the overviews (back in the spoke; fog off, after the shader count) ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s3&stats&gfx=high` });
  check(await waitFor(c, ready("candy-s3"), "spoke 3 reload", 150), "spoke 3 reloads");
  await sleep(1500);
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length }; })()`)));
  await hideUi();
  { const xs = RAIL.map((p) => p[0]), zs = RAIL.map((p) => p[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; sc.fogMode = 0; cam.maxZ = 1200; return true; })()`);
    for (const t of [0.1, 0.35, 0.6, 0.85]) await tp(railAt(cum[cum.length - 1] * t), 1200); // stream the cells in
    await tp(railAt(cum[cum.length - 1] * 0.45), 2500);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; cam.upVector = new V(0, 0, 1); return true; })()`);
    await ev(camHook(cx - 25, 215, cz + 5, cx - 25, 0, cz + 5.01)); await sleep(3500); await shot("16-overview-top-north-up", 0);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; cam.upVector = new V(0, 1, 0); return true; })()`);
    await ev(camHook(cx + 120, 85, cz - 150, cx - 40, 12, cz + 20)); await sleep(3000); await shot("17-overview-side", 0);
    await ev(camHook(-60, 55, 175, -130, 15, 95)); await sleep(3000); await shot("17b-overview-switchbacks-summit", 0);
    await ev(camFree); }
  log(`exceptions: ${c.logs.filter((l) => l.startsWith("EXC")).length} ${c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join(" | ")}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); fails++; } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n\n" + c.logs.join("\n")); c.close(); }

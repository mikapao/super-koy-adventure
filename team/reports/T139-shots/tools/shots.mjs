// T139: the browser run of Spoke 4 Crumbly Biscuit Ruins (headless Chrome, CDP, phone size 844 x 390 @2x) against a running dev server (PORT,
// 5180): hub gate S4 (E) -> spoke 4 -> shots along the run (teleports + the follow camera; a few fixed side cameras): the start, the road, a
// crumble tile shaking and one dropped, the pinwheel ride, CP4 on the block bridge, the courtyard from the steps, each seal's challenge, a
// lit seal, the closed arch gate + its sign (talk + dialog) and the gate blocking her, the 3 seals lit -> the gate opens, the 90 degree turn,
// the collapse run mid-crumble, her feet on a span from the side, the chocolate-bar bridge, the key and the end gate (E) -> back in the hub
// at gate S4 with "Key 4 found!" -> 0 shader links during play over the three loads (hub, spoke, hub) -> the overviews (fog off) after a reload.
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
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s4.json", import.meta.url), "utf8"));
const stage = assembleStage(json), R = json.ruins;
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);
const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
const railAt = (t) => { let i = 1; while (i < RAIL.length - 1 && cum[i] < t) i++; const a = RAIL[i - 1], b = RAIL[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (t - cum[i - 1]) / L)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / L, tz: (b[2] - a[2]) / L }; };
const tOf = (p) => closestOnRail(RAIL, p).t;
const top = (p) => p.y + p.h / 2;
const side = (p, k) => ({ x: p.x + p.tz * k, z: p.z - p.tx * k }); // k m to the right of a rail point
const hop = (k) => [...stage.pieces, ...stage.movers].find((o) => o.hop === k);
const mIdx = (m) => stage.movers.indexOf(m);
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
const seals = () => ev(`${D}.seals()`);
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
const look = (from, to) => ev(camHook(from[0], from[1], from[2], to[0], to[1], to[2]));

try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  // ---- the hub at gate S4 -> spoke 4 ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&spawn=gate4&stats&gfx=high` });
  check(await waitFor(c, ready("candy"), "hub load", 150), "the hub loads at gate S4");
  await sleep(1500);
  await ev(BOT);
  { const g4 = (await des()).gates[3], u = { x: Math.sin(g4.yaw), z: Math.cos(g4.yaw) };
    await run([[g4.x - u.x * 0.55, g4.z - u.z * 0.55, 0.3]], "hub: into gate S4", 30);
    await sleep(400);
    check(await ev(`${D}.interactShown()`), "hub gate S4: the interact button shows");
    await key("KeyE", 69); }
  check(await waitFor(c, ready("candy-s4"), "spoke 4 load", 150), "gate S4 -> candy-s4 loaded");
  await sleep(2500);
  await hideUi();
  { const p = await pos(); check(Math.abs(p.y - 12) < 0.2, `the spoke starts on Tier 2 (Y ${p.y.toFixed(2)})`); }
  await shot("01-start-tier2", 0);
  { const s = await seals(); check(s && s.lit.every((v) => !v) && s.open === 0 && s.doors.length === 2 && s.doors.every((d) => d.open === 0), `a fresh load: 3 seals dark, the gate shut ${JSON.stringify(s)}`); }
  // ---- the biscuit road ----
  await tp(railAt(48), 2600); await shot("02-biscuit-road", 0);
  { const q = railAt(60), s = side(q, -11); await look([s.x, q.y + 4, s.z], [q.x + q.tx * 8, q.y - 1, q.z + q.tz * 8]); await sleep(1500); await shot("02b-road-broken-columns", 0); await ev(camFree); }
  // ---- beat A: crumble tiles (one shaking, one dropped), the pinwheel ride ----
  { const t1 = hop(0), t2 = hop(1), k1 = mIdx(t1), k2 = mIdx(t2), t = tOf(t1.from);
    await tp(railAt(t - 5.5), 2400); await shot("03-crumble-tiles", 0);
    await ev(`${D}.teleport(${t1.from.x}, ${t1.from.y + 0.3}, ${t1.from.z}); ${D}.facePoint(${t2.from.x}, ${t2.from.z}); true`); await sleep(450);
    const a = await nodeAt(`mover-${k1}`); check(a && Math.hypot(a.x - t1.from.x, a.z - t1.from.z) > 0.002, `tile 1 shakes under her (${a && Math.hypot(a.x - t1.from.x, a.z - t1.from.z).toFixed(3)} m off)`);
    await shot("03b-tile-shaking-under-her", 0);
    // hop to tile 2: tile 1 drops behind her while tile 2 shakes
    const jA = Math.hypot(t2.from.x - t1.from.x, t2.from.z - t1.from.z) - t1.d / 2 + 0.4; // (jump 0.4 m before tile 1's far edge)
    await ev(`window.__wp = [[${t2.from.x}, ${t2.from.z}, 0.35, ${jA}]]; window.__wpDone = false; true`);
    await waitFor(c, `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${k1}"); return !!n && n.position.y < ${t1.from.y - 1.2}; })()`, "tile 1 dropped", 6);
    const q = railAt(t + 1.5), s = side(q, 6.5);
    await look([s.x, q.y + 3.2, s.z], [(t1.from.x + t2.from.x) / 2, q.y - 0.8, (t1.from.z + t2.from.z) / 2]); await sleep(150); await shot("03c-tile-dropped-tile-shaking", 0); await ev(camFree);
    const b = await nodeAt(`mover-${k1}`), p = await pos(); check(b.y < t1.from.y - 1.2, `tile 1 dropped into the crumbs (y ${b.y.toFixed(2)})`);
    check(Math.abs(p.y - t2.from.y) < 0.4 && Math.hypot(p.x - t2.from.x, p.z - t2.from.z) < 1.8, `she hopped onto tile 2 ${r2(p)}`);
    await ev("window.__wp = []; true");
    await sleep(6500);
    const back = await nodeAt(`mover-${k1}`); check(Math.abs(back.y - t1.from.y) < 0.02, `tile 1 came back up (y ${back.y.toFixed(2)})`); }
  { const rest = stage.pieces.find((p) => p.ruin === "rest" && p.part === "tilesA"), pads = stage.movers.filter((m) => m.look === "pinwheel"), k = mIdx(pads[0]);
    await ev(`${D}.teleport(${rest.x}, ${top(rest) + 0.3}, ${rest.z}); ${D}.facePoint(${pads[0].orbit.x}, ${pads[0].orbit.z}); true`); await sleep(1800);
    await shot("04-pinwheel-from-column", 0);
    const atDock = `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${k}"); return !!n && Math.hypot(n.position.x - ${pads[0].from.x}, n.position.z - ${pads[0].from.z}) < 0.6; })()`;
    check(await waitFor(c, atDock, "pad at the dock", 25), "a pinwheel pad comes round to the column");
    const pp = await nodeAt(`mover-${k}`);
    await ev(`${D}.teleport(${pp.x}, ${pp.y + 0.05}, ${pp.z}); true`);
    await sleep(2200); const a = await pos(), na = await nodeAt(`mover-${k}`);
    await shot("04b-pinwheel-ride", 0);
    await sleep(1500); const b = await pos(), nb = await nodeAt(`mover-${k}`);
    check(Math.hypot(a.x - na.x, a.z - na.z) < 1.2 && Math.hypot(b.x - nb.x, b.z - nb.z) < 1.2 && Math.hypot(nb.x - na.x, nb.z - na.z) > 1, `the pinwheel pad carries her round (${Math.hypot(nb.x - na.x, nb.z - na.z).toFixed(2)} m)`);
    const O = pads[0].orbit, q = railAt(tOf(O)), s = side(q, 5);
    await look([s.x - q.tx * 3, q.y + 4.5, s.z - q.tz * 3], [O.x, q.y + 0.5, O.z]); await sleep(900); await shot("04c-pinwheel-side", 0); await ev(camFree); }
  // ---- CP4 on the block bridge ----
  { const cp = stage.checkpoints[0], t = tOf(cp);
    await tp(railAt(t - 7), 1500);
    await run([[cp.x, cp.z, 0.6]], "to CP4", 15); await sleep(900);
    const d = await des(); check(!!d.checkpoint && d.checkpoint.stage === "candy-s4", `CP4 saved ${JSON.stringify(d.checkpoint)}`);
    await shot("05-bridge-cp4", 0);
    const q = railAt(t), s = side(q, 12); await look([s.x - q.tx * 4, q.y + 1.5, s.z - q.tz * 4], [q.x, q.y - 3, q.z]); await sleep(1500); await shot("05b-block-bridge-side", 0); await ev(camFree); }
  // ---- beat B: the courtyard ----
  { const t = tOf(stage.checkpoints[0]) + 7.2, q = railAt(t);
    await tp(q, 2000); await shot("06-courtyard-from-the-steps", 0);
    const f = railAt(t + 30); await look([q.x - q.tx * 2, q.y + 5.5, q.z - q.tz * 2], [f.x, 7, f.z]); await sleep(1500); await shot("06b-courtyard-overview-from-the-steps", 0); await ev(camFree); }
  // the closed gate first: its sign (talk + dialog) and the doors blocking her
  { const sg = json.signs.find((s) => s.id === "s4-gate");
    await tp({ x: sg.x + Math.sin(sg.yaw) * 1.3, y: sg.y, z: sg.z + Math.cos(sg.yaw) * 1.3 }, 2000);
    await ev(`${D}.facePoint(${sg.x}, ${sg.z}); true`); await sleep(400);
    await showUi(); await sleep(300);
    check(await ev(`${D}.interactShown()`), "the talk button shows at the gate's sign");
    await shot("07-closed-gate-and-its-sign", 0);
    await key("KeyE", 69); await sleep(1500);
    check((await ev(`${D}.talkIndex()`)) >= 0, "the sign's dialog opens");
    await shot("07b-gate-sign-dialog", 0);
    for (let i = 0; i < 8 && (await ev(`${D}.talkIndex()`)) !== -1; i++) { await key("Enter", 13); await sleep(900); }
    check((await ev(`${D}.talkIndex()`)) === -1, "the dialog closes");
    await hideUi();
    const land = stage.pieces.find((p) => p.gateLanding), g = R.gate, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    await tp({ x: land.x - fx * 1.0, y: top(land), z: land.z - fz * 1.0 }, 1500);
    await shot("07c-closed-gate-close", 0);
    await run([[g.x + fx * 3, g.z + fz * 3, 0.4, 1.0]], "into the closed gate", 4);
    fails--; // (expected: she cannot get through)
    const p = await pos(), past = (p.x - g.x) * fx + (p.z - g.z) * fz;
    check(past < -0.3, `the closed gate blocks her (${past.toFixed(2)} m from it)`);
    await ev("window.__wp = []; true"); }
  // each seal's challenge, a lit seal
  { const pil = hop(8), t = tOf(pil); await tp({ ...railAt(t - 4.5), y: 8 }, 2200); await shot("08-seal1-pillar-hops", 0);
    const p0 = stage.pieces.find((p) => p.seal === 0);
    await ev(`${D}.teleport(${p0.x}, ${top(p0) + 0.3}, ${p0.z}); true`); await sleep(1200);
    check((await seals()).lit[0] === true, "standing on seal 1 lights it");
    const q = railAt(tOf(p0)), s = side(q, 5.5);
    await look([s.x - q.tx * 3.5, top(p0) + 2.6, s.z - q.tz * 3.5], [p0.x, top(p0) + 0.6, p0.z]); await sleep(900); await shot("08b-seal1-lit", 0); await ev(camFree); }
  { const t2 = hop(13), t = tOf(t2.from); await tp({ ...railAt(t - 4.5), y: 8 }, 2200); await shot("09-seal2-crumble-tiles", 0);
    const p1 = stage.pieces.find((p) => p.seal === 1);
    await ev(`${D}.teleport(${p1.x}, ${top(p1) + 0.3}, ${p1.z}); true`); await sleep(1200);
    check((await seals()).lit[1] === true, "standing on seal 2 lights it"); }
  { const m = stage.movers.find((q) => q.ferry), t = tOf(m.from); await tp({ ...railAt(t - 4.2), y: 8 }, 2200); await shot("10-seal3-moving-slab", 0);
    const q = railAt(t + 2), s = side(q, -7); await look([s.x, 11.5, s.z], [q.x, 7.2, q.z]); await sleep(1200); await shot("10b-moving-slab-side", 0); await ev(camFree);
    const p2 = stage.pieces.find((p) => p.seal === 2);
    await ev(`${D}.teleport(${p2.x}, ${top(p2) + 0.3}, ${p2.z}); true`); await sleep(400);
    const s3 = await seals(); check(s3.lit.every((v) => v) && (s3.phase === "opening" || s3.phase === "open"), `the third seal lit: the gate starts to open ${JSON.stringify(s3)}`);
    await sleep(3200);
    const so = await seals(); check(so.phase === "open" && so.open === 1 && so.doors.every((d) => d.open === 1), `the gate is open ${JSON.stringify(so)}`); }
  { const land = stage.pieces.find((p) => p.gateLanding), g = R.gate, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
    await tp({ x: land.x - fx * 6.5, y: 9.6, z: land.z - fz * 6.5 }, 2400); await shot("11-open-gate", 0);
    await tp({ x: land.x - fx * 1.0, y: top(land), z: land.z - fz * 1.0 }, 1500);
    await run([[g.x + fx * 3, g.z + fz * 3, 0.5]], "through the open gate", 8);
    const p = await pos(); check((p.x - g.x) * fx + (p.z - g.z) * fz > 2, `she walks through the open gate ${r2(p)}`); }
  // ---- beat C: the 90 degree turn, the collapse run, the chocolate-bar bridge ----
  { const t9 = tOf(R.gate) + 1.5; await tp(railAt(t9 - 1), 1800);
    const wps = []; for (let k = 1; k <= 6; k++) { const q = railAt(t9 + k * 1.5); wps.push([q.x, q.z, 0.5]); }
    await ev(`window.__wp = ${JSON.stringify(wps)}; window.__wpDone = false; true`); await sleep(1900);
    await shot("12-right-turn", 0); await sleep(1500); await ev("window.__wp = []; true"); }
  { const sp = stage.movers.filter((m) => m.look === "span"), a = sp[5], b = sp[6], ka = mIdx(a), t = tOf(a.from);
    await tp(railAt(t - 9), 2200); await shot("13-collapse-run", 0);
    await ev(`${D}.teleport(${a.from.x}, ${a.from.y + 0.3}, ${a.from.z}); ${D}.facePoint(${b.from.x}, ${b.from.z}); true`); await sleep(400);
    const jB = Math.hypot(b.from.x - a.from.x, b.from.z - a.from.z) - a.d / 2 + 0.4;
    await ev(`window.__wp = [[${b.from.x}, ${b.from.z}, 0.35, ${jB}]]; window.__wpDone = false; true`);
    await waitFor(c, `(() => { const n = ${D}.scene().getTransformNodeByName("mover-${ka}"); return !!n && n.position.y < ${a.from.y - 0.5}; })()`, "span dropping", 6);
    const p = await pos(); check(Math.abs(p.y - b.from.y) < 0.4 && Math.hypot(p.x - b.from.x, p.z - b.from.z) < 2.2, `she crossed onto the next span before the one behind her dropped ${r2(p)}`); // (standing still for the shots, the next one then crumbles too: as designed)
    await shot("13b-collapse-mid-crumble", 0);
    const q = railAt(t + 2), s = side(q, 9); await look([s.x, q.y + 2.5, s.z], [q.x, q.y - 1, q.z]); await sleep(100); await shot("13c-collapse-mid-crumble-side", 0); await ev(camFree);
    await sleep(1200);
    await ev("window.__wp = []; true");
    // her feet on a span from the side (a fresh span: it starts to shake; the camera low beside her)
    const c2 = sp[9]; await ev(`${D}.teleport(${c2.from.x}, ${c2.from.y + 0.3}, ${c2.from.z}); true`); await sleep(500);
    const pf = await pos(), qq = railAt(tOf(c2.from)), sf = { x: pf.x + qq.tz * 4.2, z: pf.z - qq.tx * 4.2 };
    await look([sf.x, pf.y + 0.7, sf.z], [pf.x, pf.y + 0.35, pf.z]); await sleep(150); await shot("13d-feet-on-a-span-side", 0); await ev(camFree);
    check(Math.abs(pf.y - c2.from.y) < 0.05, `her feet on the span's top (${pf.y.toFixed(3)} vs ${c2.from.y})`); }
  { const ch = R.choc.pts, t = tOf({ x: ch[3][0], z: ch[3][2] });
    await tp(railAt(t), 2200); await shot("14-chocolate-bar-bridge", 0);
    const q = railAt(t + 6), s = side(q, 8); await look([s.x, q.y + 2.2, s.z], [q.x, q.y - 0.8, q.z]); await sleep(1500); await shot("14b-chocolate-bridge-side", 0); await ev(camFree); }
  // ---- the key + end gate, then back to the hub ----
  { const goal = stage.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) }, spot = keySpot(goal, json.key);
    await tp({ x: goal.x - gf.x * 11, y: goal.y, z: goal.z - gf.z * 11 }, 3000);
    await shot("15-key-end-gate-ruin-platform", 0);
    await ev(`window.__hop = ${JSON.stringify({ x: goal.x, y: goal.y, z: goal.z })}; true`);
    await run([[spot.x, spot.z, 0.4]], "to the key", 20);
    await sleep(500);
    check((await des()).key.got === true, "key 4 picked up");
    await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.6]], "to the end gate", 30);
    await ev("window.__wp = []; window.__hop = null; true");
    await sleep(500);
    check(await ev(`${D}.interactShown()`), "the end gate button shows");
    await key("KeyE", 69);
    check(await waitFor(c, ready("candy"), "hub load after spoke 4", 150), "spoke 4 end gate -> the hub");
    await waitFor(c, `${D}.dessert().bannerOn`, "banner", 8);
    const d = await des(), p = await pos(), sp = (await ev(`${D}.hub()`)).spawns.gate4;
    check(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.6 && Math.abs(p.y - sp.y) < 0.6, `back in the hub at gate S4's spawn: ${r2(p)} vs ${r2(sp)}`);
    check(d.bannerOn && d.banner === "Key 4 found!", `banner "${d.banner}"`);
    check(d.keys[3] === true && d.done[3] === true, `key 4 saved ${JSON.stringify(d.keys)}, done ${JSON.stringify(d.done)}`);
    await showUi();
    await shot("16-hub-banner-key4-found", 300);
    await sleep(2500); await shot("16b-hub-gate-s4-lights-up", 0); }
  await sleep(1500);
  { const all = await linkState();
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length >= 3, `0 shader links during play after the first play frame over ${all.segs.length} loads (${all.links.length} links in all)`); }
  // ---- the overviews (back in the spoke; fog off, after the shader count) ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s4&stats&gfx=high` });
  check(await waitFor(c, ready("candy-s4"), "spoke 4 reload", 150), "spoke 4 reloads");
  await sleep(1500);
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length }; })()`)));
  await hideUi();
  { const xs = RAIL.map((p) => p[0]), zs = RAIL.map((p) => p[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; sc.fogMode = 0; cam.maxZ = 1200; return true; })()`);
    for (const t of [0.1, 0.35, 0.6, 0.85]) await tp(railAt(cum[cum.length - 1] * t), 1200); // stream the cells in
    await tp(railAt(cum[cum.length - 1] * 0.5), 2500);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; cam.upVector = new V(0, 0, 1); return true; })()`);
    await look([cx, 260, cz], [cx, 0, cz + 0.01]); await sleep(3500); await shot("17-overview-top-north-up", 0);
    await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor; cam.upVector = new V(0, 1, 0); return true; })()`);
    await look([cx - 60, 70, cz - 120], [cx + 10, 8, cz + 10]); await sleep(3000); await shot("18-overview-side", 0);
    const g = R.court.pts, m = g[Math.floor(g.length / 2)];
    await look([m[0] - 30, 34, m[2] - 26], [m[0] + 4, 7, m[2] + 4]); await sleep(3000); await shot("18b-overview-courtyard", 0);
    await ev(camFree); }
  log(`exceptions: ${c.logs.filter((l) => l.startsWith("EXC")).length} ${c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join(" | ")}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); fails++; } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n\n" + c.logs.join("\n")); c.close(); }

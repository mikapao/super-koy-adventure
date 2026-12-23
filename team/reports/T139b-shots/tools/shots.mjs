// T139b: the browser run of Spoke 4's new courtyard (headless Chrome, CDP, phone size 844 x 390 @2x) against a running dev server (PORT, 5180):
// hub gate S4 (E) -> spoke 4 -> the courtyard from the top of the steps (3 sparkle columns), an overview from above, the camera zone: walking
// down into it (the hand-over) and across to the left seal (she stays near the middle of the view), each seal's challenge, a seal close up
// dark and lit (the medallion sinks; she stands on its face), the gate's seal ring with 1 and 3 segments lit (the gate opens), biscuit close
// ups (her on the paving, a crumble tile, the steps, a collapse span), then key + end gate -> the hub -> 0 shader links during play over the
// three loads (hub, spoke, hub).   node shots.mjs [outDir]     env CHROME=<chrome binary>, TMPDIR, PORT
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { keySpot } from "../../../../src/logic/dessertKeys.js";
import { sealRingSpots } from "../../../../src/world/dessert/sealGeo.js";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";

const outDir = process.argv[2] || ".";
const devPort = process.env.PORT || 5180;
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s4.json", import.meta.url), "utf8"));
const stage = assembleStage(json), R = json.ruins, C = R.court, F = C.frame, YC = C.floorY;
const W = (u, v, y = YC) => ({ x: F.ox + u * Math.sin(F.yaw) - v * Math.cos(F.yaw), y, z: F.oz + u * Math.cos(F.yaw) + v * Math.sin(F.yaw) });
const top = (p) => p.y + p.h / 2;
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
// the stick bot: walk to [x, z, tol, jumpAt?] points in turn (camera-relative stick, through the real game)
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastJump = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const t = w[0], now = performance.now(), p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (t[2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    let jump = false; const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; } // (the end gate's slabs)
    if (t[3] && d < t[3] && now - lastJump > 900) { jump = true; lastJump = now; }
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;

const c = await openChrome(outDir);
const { send, ev, sleep, shot } = c;
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
const seals = () => ev(`${D}.seals()`);
const zone = () => ev(`${D}.zoneCam()`);
async function key(code, vk, ms = 120) { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); }
async function run(items, label, maxS = 60) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: done at ${r2(await pos())}`); return true; } }
  log(`${label}: NOT done, at ${r2(await pos())}`); fails++; return false;
}
async function tp(p, wait = 2500) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); await sleep(wait); }
const hideUi = () => ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`);
const nodeAt = (name) => ev(`(() => { const n = ${D}.scene().getTransformNodeByName(${JSON.stringify(name)}); return n ? { x: n.position.x, y: n.position.y, z: n.position.z, ay: n.getAbsolutePosition().y, on: n.isEnabled() } : null; })()`);
const meshOn = (name) => ev(`(() => { const m = ${D}.scene().getMeshByName(${JSON.stringify(name)}); return !!m && m.isEnabled(); })()`);
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);
const look = (from, to) => ev(camHook(from[0], from[1], from[2], to[0], to[1], to[2]));
const lookUV = (pu, pv, py, tu, tv, ty) => { const p = W(pu, pv), t = W(tu, tv); return look([p.x, py, p.z], [t.x, ty, t.z]); };
// how far (degrees) she is off the middle of the view
const offCentre = async () => { const cm = await ev(`${D}.camera()`), p = await pos(), f = [cm.lx - cm.x, cm.ly - cm.y, cm.lz - cm.z], h = [p.x - cm.x, p.y + 0.6 - cm.y, p.z - cm.z], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return (Math.acos(Math.min(1, d(f, h) / Math.sqrt(d(f, f) * d(h, h)))) * 180) / Math.PI; };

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
  { const s = await seals(); check(s && s.lit.every((v) => !v) && s.open === 0, `a fresh load: 3 seals dark, the gate shut ${JSON.stringify(s)}`); }
  for (const i of [0, 1, 2]) { check((await meshOn(`seal-${i}-column`)) && (await meshOn(`seal-${i}-dark`)) && !(await meshOn(`seal-${i}-lit`)), `seal ${i}: dark, its sparkle column shows`); }
  check(!(await zone()) || (await zone()).w === 0, "at the start: the rail camera");
  // ---- the courtyard from the top of the steps (all 3 columns in view), an overview from above ----
  await tp(W(-13.2, 0, 12), 3000); await shot("01-courtyard-from-the-steps-top", 0);
  { const z = await zone(); check(!z || z.w === 0, "on the steps: still the rail camera"); }
  await lookUV(-16, -26, 42, 22, 0, 6); await sleep(2500); await shot("02-courtyard-overview", 0);
  await lookUV(22, -0.01, 74, 22, 0, 8); await sleep(1500); await shot("02b-courtyard-top-down", 0); await ev(camFree);
  // ---- the camera zone: down the steps into the courtyard (the hand-over), then across to the left seal's challenge ----
  { await tp(W(-6, 0.5, 10), 2200);
    const bottom = W(2.5, 0.5), lip = C.lips.find((l) => l.group === "pillars"), mid = W(14, 2.5), app = { x: lip.x - Math.sin(lip.yaw) * 1.6, z: lip.z - Math.cos(lip.yaw) * 1.6 };
    await ev(`window.__wp = ${JSON.stringify([[bottom.x, bottom.z, 0.5], [mid.x, mid.z, 0.6], [app.x, app.z, 0.4]])}; window.__wpDone = false; true`);
    let shotBlend = false, ws = [];
    for (let i = 0; i < 300 && !shotBlend; i++) { const z = await zone(); if (z) ws.push(z.w); if (z && z.w > 0.25 && z.w < 0.8) { await shot("03-zone-handover", 0); shotBlend = true; log(`hand-over: weight ${z.w} at ${r2(await pos())}`); } await sleep(30); }
    check(shotBlend, "caught the camera mid hand-over");
    let worst = 0, n = 0;
    for (let i = 0; i < 400 && !(await ev("window.__wpDone")); i++) { const z = await zone(); if (z && z.w >= 0.999) { worst = Math.max(worst, await offCentre()); n++; if (n === 25) await shot("04-zone-walk-to-left-seal", 0); } await sleep(40); }
    check(n > 20 && worst < 14, `in the courtyard the zone camera keeps her near the middle (worst ${worst.toFixed(1)} deg over ${n} samples)`);
    const z = await zone(); check(z && z.zone === "court" && z.w === 1, `the zone camera is on ${JSON.stringify(z)}`); }
  // ---- each seal's challenge ----
  { const lip = C.lips.find((l) => l.group === "pillars"); await tp({ x: lip.x - Math.sin(lip.yaw) * 2.5, y: YC, z: lip.z - Math.cos(lip.yaw) * 2.5 }, 1200);
    await ev(`${D}.zoneCamYaw(${(lip.yaw * 180) / Math.PI - 35}); true`); await sleep(1500); await shot("05-seal1-pillar-hops", 0); }
  { const lip = C.lips.find((l) => l.group === "tilesC"); await tp({ x: lip.x - Math.sin(lip.yaw) * 2.5, y: YC, z: lip.z - Math.cos(lip.yaw) * 2.5 }, 1200);
    await ev(`${D}.zoneCamYaw(${(lip.yaw * 180) / Math.PI + 40}); true`); await sleep(1500); await shot("06-seal2-crumble-tiles", 0); }
  { const lip = C.lips.find((l) => l.group === "slab"); await tp({ x: lip.x - Math.sin(lip.yaw) * 2.0, y: YC, z: lip.z - Math.cos(lip.yaw) * 2.0 }, 1200);
    await ev(`${D}.zoneCamYaw(${(lip.yaw * 180) / Math.PI}); true`); await sleep(1500); await shot("07-seal3-slab-to-the-terrace", 0);
    const s = R.seals[2]; await lookUV(26, 2, 14.5, 38, 12, 8.6); await sleep(1500); await shot("07b-terrace-side", 0); await ev(camFree); }
  // ---- a seal close up, dark, then lit (she stands on its face; the medallion sinks; the column bursts; crystals float) ----
  { const s = R.seals[0], fx = Math.sin(F.yaw), fz = Math.cos(F.yaw);
    await tp(W(17, 10.5), 1500);
    await look([s.x - fx * 5.2 + fz * 2.2, s.top + 2.4, s.z - fz * 5.2 - fx * 2.2], [s.x, s.top + 0.4, s.z]); await sleep(1500); await shot("08-seal-closeup-dark", 0);
    await ev(`${D}.teleport(${s.x}, ${s.top + 0.3}, ${s.z}); true`); await sleep(1500);
    const sl = await seals(); check(sl.lit[0] === true && sl.lit.filter(Boolean).length === 1, `standing on the medallion lights seal 1 ${JSON.stringify(sl.lit)}`);
    const med = await nodeAt("seal-0-med"), p = await pos();
    check(Math.abs(med.y + 0.05) < 0.005, `the medallion sank (${med.y.toFixed(3)} m)`);
    check(Math.abs(p.y - (s.top - 0.05)) < 0.02, `she stands on the sunk face (feet ${p.y.toFixed(3)} vs ${(s.top - 0.05).toFixed(3)})`);
    check((await meshOn("seal-0-lit")) && (await meshOn("seal-0-crystals")) && !(await meshOn("seal-0-column")) && !(await meshOn("seal-0-dark")), "lit: the bright medallion and its crystals, no column");
    await ev(`${D}.teleport(${s.x + fx * 3.2}, ${YC + 0.3}, ${s.z + fz * 3.2}); true`); await sleep(400); // (off it, for the close up)
    await look([s.x - fx * 5.2 + fz * 2.2, s.top + 2.4, s.z - fz * 5.2 - fx * 2.2], [s.x, s.top + 0.4, s.z]); await sleep(1200); await shot("08b-seal-closeup-lit", 0); await ev(camFree); }
  // ---- the gate's seal ring: 1 lit, then all 3 (the gate opens) ----
  { const sp = sealRingSpots(R.gate), cc = sp[0].centre, fx = Math.sin(R.gate.yaw), fz = Math.cos(R.gate.yaw);
    await tp(W(C.exit.u - 4, C.exit.v + 1), 1200);
    await look([cc.x - fx * 7, cc.y - 1.2, cc.z - fz * 7], [cc.x, cc.y, cc.z]); await sleep(1500);
    check((await meshOn("seal-ring-0-lit")) && !(await meshOn("seal-ring-1-lit")) && !(await meshOn("seal-ring-2-lit")), "the ring: 1 of 3 segments lit");
    await shot("09-gate-ring-1-lit", 0);
    await ev(`${D}.lightSeals([1, 2]); true`); await sleep(3400);
    const so = await seals(); check(so.lit.every(Boolean) && so.phase === "open" && so.doors.every((d) => d.open === 1), `all 3 lit: the gate is open ${JSON.stringify(so)}`);
    check((await meshOn("seal-ring-0-lit")) && (await meshOn("seal-ring-1-lit")) && (await meshOn("seal-ring-2-lit")), "the ring: 3 of 3 lit");
    await shot("09b-gate-ring-3-lit-open", 0); await ev(camFree); }
  // ---- biscuit close ups: her on the paving, a crumble tile, the steps, a collapse span ----
  { const p0 = W(9, 1.5), fx = Math.sin(F.yaw), fz = Math.cos(F.yaw);
    await tp(p0, 1500); const p = await pos();
    await look([p.x - fx * 2.6 + fz * 1.2, p.y + 1.3, p.z - fz * 2.6 - fx * 1.2], [p.x, p.y + 0.2, p.z]); await sleep(1200); await shot("10-biscuit-paving-her-standing", 0);
    check(Math.abs(p.y - YC) < 0.01, `her feet on the paving (${p.y.toFixed(3)})`);
    const t = stage.movers.find((m) => m.part === "tilesA"); await ev(camFree); await tp({ x: t.from.x + 6, y: 12, z: t.from.z }, 300);
    await look([t.from.x - 2.6, t.from.y + 1.8, t.from.z - 2.2], [t.from.x, t.from.y - 0.2, t.from.z]); await sleep(1500); await shot("10b-biscuit-crumble-tile", 0);
    const st = stage.pieces.filter((q) => q.ruin === "step" && Number.isInteger(q.down)), s1 = st[1];
    await ev(camFree); await tp({ x: s1.x, y: top(s1), z: s1.z }, 1500); await lookUV(-13, 3.2, 13.6, -6.5, 0.5, 9.6); await sleep(1500); await shot("10c-biscuit-steps", 0); // (her on a step; re-shot with look.mjs from the same spot)
    const sp = stage.movers.filter((m) => m.look === "span")[3]; await ev(camFree); await tp({ x: sp.from.x, y: sp.from.y + 6, z: sp.from.z }, 200);
    await look([sp.from.x + 3.0, sp.from.y + 1.6, sp.from.z + 2.0], [sp.from.x, sp.from.y - 0.3, sp.from.z]); await sleep(1800); await shot("10d-biscuit-collapse-span", 0); await ev(camFree); }
  // ---- the key + end gate, then back to the hub ----
  { const goal = stage.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) }, spot = keySpot(goal, json.key);
    await tp({ x: goal.x - gf.x * 11, y: goal.y, z: goal.z - gf.z * 11 }, 2500);
    await ev(`window.__hop = ${JSON.stringify({ x: goal.x, y: goal.y, z: goal.z })}; true`);
    await run([[spot.x, spot.z, 0.4]], "to the key", 20);
    await sleep(500);
    check((await des()).key.got === true, "key 4 picked up");
    await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.6]], "to the end gate", 30);
    await ev("window.__wp = []; window.__hop = null; true");
    await sleep(500);
    check(await ev(`${D}.interactShown()`), "the end gate button shows");
    await key("KeyE", 69);
    check(await waitFor(c, ready("candy"), "hub load after spoke 4", 150), "spoke 4 end gate -> the hub"); }
  await sleep(2500);
  { const all = await linkState();
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length >= 3, `0 shader links during play after the first play frame over ${all.segs.length} loads (${all.links.length} links in all)`); }
  // ---- the stats of a fresh spoke load ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s4&stats&gfx=high` });
  check(await waitFor(c, ready("candy-s4"), "spoke 4 reload", 150), "spoke 4 reloads");
  await sleep(1500);
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length, biscuitMat: !!s.getMaterialByName("matSpokeBiscuit"), sealMats: s.materials.filter((m) => /^seal-/.test(m.name)).map((m) => m.name) }; })()`)));
  await tp(W(16, 0), 2500);
  log("in the courtyard: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { active: s.getActiveMeshes().length, triangles: Math.round(s.getActiveIndices() / 3) }; })()`)));
  log(`exceptions: ${c.logs.filter((l) => l.startsWith("EXC")).length} ${c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join(" | ")}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); fails++; } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n\n" + c.logs.join("\n")); c.close(); }

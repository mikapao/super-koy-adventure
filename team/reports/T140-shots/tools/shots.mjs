// T140: the browser run of Spoke 5 Candy Cane Sky-Bridge (headless Chrome, CDP, phone size 844 x 390 @2x) against a running dev server (PORT,
// 5180): hub gate S5 (E) -> spoke 5 at Y 28 -> the start on Tier 3 (the hub's summit behind), deck A with the wafer gate, the cloud hops,
// the patrol deck's gumball lanes + CP5-A, crosswind bridge 1 mid-gust (streaks on), the cookie island, CP5-B, crosswind bridge 2 mid-gust,
// deck C's pinwheel and cloud ferry, the frosting stairs, the arena with its 3 pads + CP BOSS + the end gate, a sign + its dialog, her feet on
// a deck from the side, a fall into the clouds (a heart), overviews; then the end gate -> the hub at gate S5 with "Sky-Bridge done!" (spoke 5
// done) -> 0 shader links during play over the three loads (hub, spoke, hub) -> a reload: stats, the overviews (fog off).   node shots.mjs [outDir]     env CHROME, TMPDIR, PORT
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assembleStage } from "../../../../src/world/assemble.js";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";

const outDir = process.argv[2] || ".";
const devPort = process.env.PORT || 5180;
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy-s5.json", import.meta.url), "utf8"));
const stage = assembleStage(json), SK = json.skybridge;
const r2 = (p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true; let lastJump = 0;
  g.setBotInput((inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const t = w[0], now = performance.now(), p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (t[2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    let jump = false; const h = window.__hop;
    if (h && Math.hypot(p.x - h.x, p.z - h.z) < 3.0 && p.y < h.y + 0.3 && now - lastJump > 700) { jump = true; lastJump = now; } // (the end gate's slabs)
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx, jumpPressed: jump || inp.jumpPressed, jumpHeld: now - lastJump < 450 || inp.jumpHeld }; }); })()`;

const c = await openChrome(outDir);
const { send, ev, sleep, shot } = c;
const pos = () => ev(`${D}.pos()`);
const des = () => ev(`${D}.dessert()`);
async function key(code, vk, ms = 120) { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); }
async function run(items, label, maxS = 60) {
  await ev(`window.__wp = ${JSON.stringify(items)}; window.__wpDone = false;`);
  for (let i = 0; i < maxS * 10; i++) { await sleep(100); if (await ev("window.__wpDone")) { log(`${label}: done at ${r2(await pos())}`); return true; } }
  log(`${label}: NOT done, at ${r2(await pos())}`); fails++; return false;
}
async function tp(p, wait = 2500, face = null) { await ev(`${D}.teleport(${p.x}, ${p.y + 0.3}, ${p.z}); true`); if (face) await ev(`${D}.facePoint(${face.x}, ${face.z}); true`); await sleep(wait); }
const hideUi = () => ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && !el.className.includes('dessert-banner')) el.style.visibility = 'hidden'; } return true; })()`);
const linkState = () => ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);
const look = (from, to) => ev(camHook(from[0], from[1], from[2], to[0], to[1], to[2]));
const wind = () => ev(`${D}.wind()`);
const railAt = (d) => { const R = stage.rail; let acc = 0; for (let i = 1; i < R.length; i++) { const L = Math.hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z); if (acc + L >= d) { const f = (d - acc) / L; return { x: R[i - 1].x + (R[i].x - R[i - 1].x) * f, y: R[i - 1].y + (R[i].y - R[i - 1].y) * f, z: R[i - 1].z + (R[i].z - R[i - 1].z) * f, tx: (R[i].x - R[i - 1].x) / L, tz: (R[i].z - R[i - 1].z) / L }; } acc += L; } return R[R.length - 1]; };
const dOf = (p) => { const R = stage.rail; let best = Infinity, t = 0, acc = 0; for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1e-9, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (L * L))), d = Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u); if (d < best) { best = d; t = acc + L * u; } acc += L; } return t; };
// a view from behind and above a rail spot (the follow camera's idea), at d m along the rail, looking ahead
const viewAt = (d, back = 7, up = 4.2, ahead = 6) => { const q = railAt(d), a = railAt(d + ahead); return look([q.x - q.tx * back, q.y + up, q.z - q.tz * back], [a.x, a.y + 0.6, a.z]); };
async function waitGust(zi, maxS = 12) { for (let i = 0; i < maxS * 20; i++) { const w = await wind(); if (w && w.zone === zi && w.phase === "gust" && w.look > 0.85) return w; await sleep(50); } return null; }

try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  // ---- the hub at gate S5 (Tier 3) -> spoke 5 ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&spawn=gate5&stats&gfx=high` });
  check(await waitFor(c, ready("candy"), "hub load", 150), "the hub loads at gate S5");
  await sleep(1500);
  await ev(BOT);
  { const g5 = (await des()).gates[4], u = { x: Math.sin(g5.yaw), z: Math.cos(g5.yaw) };
    await run([[g5.x - u.x * 0.55, g5.z - u.z * 0.55, 0.3]], "hub: into gate S5", 30);
    await sleep(400);
    check(await ev(`${D}.interactShown()`), "hub gate S5: the interact button shows");
    await key("KeyE", 69); }
  check(await waitFor(c, ready("candy-s5"), "spoke 5 load", 150), "gate S5 -> candy-s5 loaded");
  await sleep(3000);
  { const p = await pos(); check(Math.abs(p.y - 28) < 0.05 && p.z < 4, `the start on Tier 3: Y ${p.y.toFixed(2)} ${r2(p)}`); }
  await hideUi();
  await shot("01-start-tier3", 0);
  { const p = await pos(); await look([p.x + 5, p.y + 3.2, p.z + 9], [p.x - 1, p.y + 0.5, p.z - 8]); await sleep(1800); await shot("01b-start-hub-summit-behind", 0); await ev(camFree); }
  // ---- deck A: the wafer gate and the candy-cane arches; the cloud hops ----
  await tp({ x: SK.gate.x, y: 28, z: SK.gate.z - 6 }, 2500, { x: SK.gate.x, z: SK.gate.z + 10 }); await shot("02-deckA-wafer-gate", 0);
  { const c0 = SK.clouds[0]; await tp({ x: c0.x, y: 28, z: c0.z - 4.2 }, 2500, SK.clouds[3]); await shot("03-cloud-hops", 0);
    await look([c0.x + 7, 29.5, c0.z + 2], [SK.clouds[2].x, 27.6, SK.clouds[2].z]); await sleep(1500); await shot("03b-cloud-hops-side", 0); await ev(camFree); }
  // ---- the patrol deck: CP5-A and the gumball lanes ----
  { const cA = stage.checkpoints[0]; await tp(cA, 2500, SK.gumballs[1]);
    check((await des()).checkpoint && (await des()).checkpoint.index === 0, `CP5-A saved ${JSON.stringify((await des()).checkpoint)}`);
    await sleep(2500); await shot("04-patrol-deck-cp5a-gumballs", 0);
    const g = SK.gumballs[1]; await look([g.x + 6.5, 30.2, g.z - 5.5], [g.x + 2, 28.3, g.z + 1]); await sleep(1800); await shot("04b-gumball-lanes-side", 0); await ev(camFree); }
  // ---- crosswind bridge 1, mid-gust ----
  { const z = stage.wind[0], f = { x: Math.sin(z.yaw), z: Math.cos(z.yaw) };
    await tp({ x: z.x - f.x * (z.hl + 2.5), y: z.y, z: z.z - f.z * (z.hl + 2.5) }, 1200, z);
    const w = await waitGust(0); check(!!w && w.streaks, `bridge 1: a gust with the streaks on ${JSON.stringify(w && { phase: w.phase, look: w.look, streaks: w.streaks })}`);
    await shot("05-wind1-mid-gust", 0);
    await look([z.x - f.x * 11 + f.z * 6, z.y + 5, z.z - f.z * 11 - f.x * 6], [z.x, z.y, z.z]); await waitGust(0); await shot("05b-wind1-gust-side", 200); await ev(camFree); }
  // ---- the rest island ----
  { const I = SK.islands[0]; await tp({ x: I.x, y: I.y, z: I.z }, 2200); await shot("06-rest-island", 0);
    await look([I.x + 8, I.y + 4, I.z - 5], [I.x, I.y - 0.5, I.z]); await sleep(1500); await shot("06b-rest-island-planks-side", 0); await ev(camFree); }
  // ---- CP5-B and crosswind bridge 2, mid-gust ----
  { const cB = stage.checkpoints[1], z = stage.wind[1]; await tp(cB, 2500, z);
    check((await des()).checkpoint && (await des()).checkpoint.index === 1, `CP5-B saved ${JSON.stringify((await des()).checkpoint)}`);
    await shot("07-cp5b", 0);
    const f = { x: Math.sin(z.yaw), z: Math.cos(z.yaw) };
    await tp({ x: z.x - f.x * (z.hl + 2.5), y: z.y, z: z.z - f.z * (z.hl + 2.5) }, 1200, z);
    const w = await waitGust(1); check(!!w && w.streaks, `bridge 2: a gust with the streaks on`);
    await shot("08-wind2-mid-gust", 0); }
  // ---- deck C: the pinwheel carousel and the cloud ferry ----
  { const W0 = SK.pinwheel, m0 = stage.movers.find((m) => m.look === "pinwheel"), back = railAt(dOf(m0.from) - 3.5);
    await tp(back, 2500, W0); await shot("09-deckC-pinwheel", 0);
    await look([W0.x + 7.5, W0.y + 4.5, W0.z - 4], [W0.x, W0.y, W0.z]); await sleep(1500); await shot("09b-pinwheel-side", 0); await ev(camFree);
    const F = stage.movers.find((m) => m.ferry), fb = railAt(dOf(F.from) - 3.5); await tp(fb, 2500, F.to); await shot("09c-deckC-cloud-ferry", 0); }
  // ---- the frosting stairs, the arena ----
  { const ST = SK.stairs; await tp(railAt(dOf({ x: ST.x0, z: ST.z0 }) - 4), 2500, { x: ST.x1, z: ST.z1 }); await shot("10-frosting-stairs", 0);
    const A = SK.arena, f = { x: Math.sin(A.yaw), z: Math.cos(A.yaw) };
    await tp(stage.checkpoints[2], 2500, A);
    check((await des()).checkpoint && (await des()).checkpoint.index === 2, `CP BOSS saved ${JSON.stringify((await des()).checkpoint)}`);
    await shot("11-arena-cp-boss", 0);
    await look([A.x - f.x * 19 + f.z * 9, A.y + 14, A.z - f.z * 19 - f.x * 9], [A.x + f.x * 3, A.y, A.z + f.z * 3]); await sleep(1800); await shot("11b-arena-pads-gate-overview", 0); await ev(camFree); }
  // ---- a sign and its dialog (the wind 1 sign on the calm landing) ----
  { const sg = json.signs.find((s) => s.id === "s5-wind1"), q = railAt(dOf(sg) - 1.2);
    await tp(q, 1500); await run([[sg.x + (q.x - sg.x) * 0.25, sg.z + (q.z - sg.z) * 0.25, 0.35]], "to the wind 1 sign", 20); await sleep(500);
    check(await ev(`${D}.interactShown()`), "the talk button shows at the sign");
    await shot("12-sign-wind1", 0);
    await key("KeyE", 69); await sleep(900);
    check((await ev(`${D}.talkIndex()`)) >= 0 || (await ev(`${D}.signs()`)).open, "the sign's dialog opens");
    await shot("12b-sign-dialog", 0);
    for (let i = 0; i < 5 && (await ev(`${D}.signs()`)).open; i++) { await key("Enter", 13); await sleep(600); } // (Enter is also the talk key: stop once it is closed)
    check(!(await ev(`${D}.signs()`)).open, "the dialog closes"); }
  // ---- her feet on a deck from the side ----
  { const q = railAt(dOf(stage.checkpoints[0]) + 4); await tp(q, 2000); const p = await pos();
    check(Math.abs(p.y - 28) < 0.01, `her feet on the patrol deck (${p.y.toFixed(3)})`);
    await look([p.x + q.tz * 3.2, p.y + 0.55, p.z - q.tx * 3.2], [p.x, p.y + 0.35, p.z]); await sleep(1500); await shot("13-feet-on-deck-side", 0); await ev(camFree); }
  // ---- a fall off the island into the clouds costs a heart (T131) ----
  { const I = SK.islands[0]; await tp({ x: I.x, y: I.y, z: I.z }, 1500); const h0 = await ev(`(() => { try { return ${D}.health ? ${D}.health() : null; } catch (e) { return null; } })()`);
    await ev(`${D}.teleport(${I.x + 6}, ${I.y + 0.3}, ${I.z}); true`); await sleep(3500); const p = await pos();
    check(p.y > 25, `after the fall she is back on safe ground ${r2(p)}`); log(`health before ${JSON.stringify(h0)}`); }
  // ---- the end gate, then back to the hub ----
  { const goal = stage.goal, gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
    await tp({ x: goal.x - gf.x * 9, y: goal.y, z: goal.z - gf.z * 9 }, 2500);
    await ev(`window.__hop = ${JSON.stringify({ x: goal.x, y: goal.y, z: goal.z })}; true`);
    await run([[goal.x - gf.x * 0.55, goal.z - gf.z * 0.55, 0.6]], "to the end gate", 30);
    await ev("window.__wp = []; window.__hop = null; true");
    await sleep(500);
    check(await ev(`${D}.interactShown()`), "the end gate button shows");
    await shot("15-end-gate", 0);
    await ev(`(() => { for (const el of document.querySelectorAll('body > div')) el.style.visibility = ''; return true; })()`); // (the banner lives in the UI root)
    await key("KeyE", 69);
    check(await waitFor(c, ready("candy"), "hub load after spoke 5", 150), "spoke 5 end gate -> the hub");
    await sleep(700);
    const d = await des();
    check(d.banner === "Sky-Bridge done!" && d.bannerOn, `the hub banner "${d.banner}" (${d.bannerOn})`);
    check(d.done[4] === true && d.keys.every((k) => !k), `spoke 5 done, no key ${JSON.stringify({ done: d.done, keys: d.keys })}`);
    const p = await pos(); check(Math.hypot(p.x - d.gates[4].x, p.z - d.gates[4].z) < 4 && Math.abs(p.y - 28) < 0.2, `back at gate S5 ${r2(p)}`);
    await shot("16-hub-banner-sky-bridge-done", 0);
    await sleep(2600); const g5 = d.gates[4]; await look([g5.x + 4, 31, g5.z - 9], [g5.x, 29.5, g5.z]); await sleep(1500); await shot("16b-hub-gate-s5-lights-up", 0); await ev(camFree); }
  await sleep(1500);
  { const all = await linkState();
    let bad = 0; for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 160))) : ""}`); }
    check(bad === 0 && all.segs.length >= 3, `0 shader links during play after the first play frame over ${all.segs.length} loads (${all.links.length} links in all)`); }
  // ---- the stats of a fresh spoke load ----
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy-s5&stats&gfx=high` });
  check(await waitFor(c, ready("candy-s5"), "spoke 5 reload", 150), "spoke 5 reloads");
  await sleep(1500);
  await hideUi();
  log("stats: " + JSON.stringify(await ev(`(() => { const s = ${D}.scene(); return { meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length, names: s.materials.map((m) => m.name).filter((n) => /Spoke|gum|roller|pad|mallow/.test(n)) }; })()`)));
  for (const d of [40, 120, 200, 280]) { await tp(railAt(d), 2200); log(`at ${d} m: ` + JSON.stringify(await ev(`(() => { const s = ${D}.scene(), e = s.getEngine(); return { active: s.getActiveMeshes().length, triangles: Math.round(s.getActiveIndices() / 3), drawCalls: e._drawCalls ? e._drawCalls.current : null }; })()`))); }
  // ---- the overviews (back in the spoke; fog off: other shader defines, so after the shader count) ----
  { await ev(`${D}.scene().fogEnabled = false; true`);
    const mid = railAt(150); await tp(mid, 3000);
    await look([mid.x + 70, 175, mid.z - 10], [mid.x - 2, 20, mid.z + 2]); await sleep(2500); await shot("14-overview-top", 0);
    await look([mid.x + 120, 70, mid.z - 40], [mid.x - 10, 25, mid.z + 15]); await sleep(2500); await shot("14b-overview-side", 0);
    await ev(camFree); await ev(`${D}.scene().fogEnabled = true; true`); }
  log(`exceptions: ${c.logs.filter((l) => l.startsWith("EXC")).length} ${c.logs.filter((l) => l.startsWith("EXC")).slice(0, 3).join(" | ")}`);
  log("done fails=" + fails);
} catch (e) { log("ERROR " + (e && e.stack || e)); fails++; } finally { writeFileSync(join(outDir, "run-log.txt"), out.join("\n") + "\n\n" + c.logs.join("\n")); c.close(); }

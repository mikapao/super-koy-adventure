// T151: the Dessert Town residents in the hub, headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
//   node team/reports/T151-shots/tools/drive.mjs outDir [gfx high|low]      env PHONE=1 (the phone profile: Android user agent + touch)
// 1. numbers: per view, draw calls / active triangles from the ?stats overlay, without (?residents=0) and with the residents;
// 2. shots of each tier with its residents (the camera fixed per view);
// 3. play checks: every resident on its floor, the walkers move, a walker yields to Mikoy and she cannot walk through it, a standing guard
//    turns to watch her, the talk hint (speech bubble) over the baker, E opens his dialog (he faces her), Enter closes it, the patrol goes on;
// 4. shader links after the first play frame (0 = nothing compiled in play).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T151-shots", gfx = process.argv[3] || "high", PORT = Number(process.env.PORT || 5181);
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
const tag = `${gfx}${process.env.PHONE ? "-phone" : ""}`;
const VIEWS = [
  { name: "t1-bridge", at: [0, 0.3, -27], cam: [9, 6.5, -37, 4, 1.2, -22] },
  { name: "t1-baker", at: [25.5, 0.3, 4.0], cam: [25.2, 2.1, 5.0, 20.3, 0.8, 9.2] },
  { name: "t1-sad-child", at: [14.5, 0.3, 21], cam: [14.0, 2.4, 23.5, 19.5, 0.7, 18.0] },
  { name: "t1-children", at: [-10.5, 0.3, 10], cam: [-11.0, 2.6, 10.5, -16.5, 0.6, 16.5] },
  { name: "t1-gate-guard", at: [22.5, 0.3, -6.5], cam: [22.0, 2.4, -6.0, 27, 1.0, -3.4] },
  { name: "t2-deck-guard", at: [-8.07, 12.3, -16.6], cam: [-12, 15.5, -24, -5.5, 12.6, -16.5] },
  { name: "t2-gate-guard", at: [-13, 12.3, 3], cam: [-20, 14.5, 0, -14.5, 12.5, 7.5] },
  { name: "t2-messenger", at: [-6, 12.3, 13.5], cam: [0, 17.5, 27, 0, 12.5, 15] },
  { name: "t3-elder", at: [7.5, 28.3, -3.0], cam: [6.0, 29.9, -5.5, 1.5, 28.8, -1.2] },
  { name: "overview", at: [0, 0.3, -27], cam: [38, 48, -62, 0, 6, -4] },
];
const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
const parse = (t) => ({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const out = [], result = { gfx, phone: !!process.env.PHONE, views: {}, checks: [] };
const log = (s) => { out.push(s); console.log(s); };
let fails = 0;
const check = (ok, what) => { if (!ok) fails++; result.checks.push({ ok: !!ok, what }); log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const hideUi = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && el.style.top !== '72px') el.style.visibility = 'hidden'; } return true; })()`;
const showUi = `(() => { for (const el of document.querySelectorAll('body > div, button')) el.style.visibility = ''; return true; })()`;
const statsVis = (on) => `(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = '${on ? "" : "hidden"}'; return true; })()`;

async function load(c, residents) {
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy&dev&stats&gfx=${gfx}${residents ? "" : "&residents=0"}` });
  if (!(await waitFor(c, ready("candy"), "hub load", 300))) throw new Error("hub load timed out");
  await c.sleep(1500);
}
async function numbers(c, label, shots) {
  for (const v of VIEWS) {
    await c.ev(`${D}.teleport(${v.at.join(",")}); true`);
    await c.ev(camHook(...v.cam));
    await c.sleep(2200);
    const s = [];
    for (let k = 0; k < 4; k++) { s.push(parse(await c.ev(statsText))); await c.sleep(250); }
    const rec = (result.views[v.name] = result.views[v.name] || {});
    rec[label] = { dc: Math.max(...s.map((q) => q.dc)), tris: Math.max(...s.map((q) => q.tris)) };
    if (shots) { await c.ev(hideUi); await c.ev(statsVis(false)); await c.shot(`${v.name}-${tag}`, 300); await c.ev(statsVis(true)); }
    log(`${label} ${v.name} ${JSON.stringify(rec[label])}`);
  }
  await c.ev(camFree);
}
const key = async (c, code, vk, ms = 120) => { const k = code.replace("Key", "").toLowerCase(); await c.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); await c.sleep(ms); await c.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : k, windowsVirtualKeyCode: vk }); };
const BOT = `(() => { const g = window.skaGame.debug; window.__stick = null;
  g.setBotInput((inp) => { const t = window.__stick; if (!t) return { ...inp, x: 0, y: 0 };
    const p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx }; }); })()`;
const res = (c) => c.ev(`${D}.residents()`);
const byId = async (c, id) => (await res(c)).list.find((v) => v.id === id);

const c = await openChrome(outDir);
try {
  // ---- 1. numbers without the residents ----
  await load(c, false);
  check((await c.ev(`${D}.residents()`)) === null, "?residents=0: no residents built");
  await numbers(c, "before", false);
  // ---- 2. with the residents: numbers + shots ----
  await load(c, true);
  const playFrame = await c.ev("window.__playFrame || window.__frame");
  const r0 = await res(c);
  log(`residents: ${r0.total}, draws ${r0.draws}, tris ${r0.tris}, types ${JSON.stringify(r0.types)}`);
  check(r0.total === 13 && r0.draws <= 8, `13 residents built in ${r0.draws} draw calls (${r0.tris} tris)`);
  const floorY = { 1: 0, 2: 12, 3: 28 };
  check(r0.list.every((v) => v.y === floorY[v.tier]), "every resident stands on its tier's floor (y 0 / 12 / 28)");
  await numbers(c, "after", !process.env.PHONE || true);
  // ---- 3. play checks ----
  await c.ev(camFree);
  const a = await res(c); await c.sleep(6000); const b = await res(c); // (headless frames are slow: dt is capped at 0.25 s, game time runs behind the clock)
  const moved = a.list.filter((v) => !v.stand).map((v) => [v.id, Math.hypot(b.list.find((w) => w.id === v.id).x - v.x, b.list.find((w) => w.id === v.id).z - v.z)]);
  log(`walkers moved in 6 s: ${moved.map(([id, d]) => `${id} ${d.toFixed(2)} m`).join(", ")}`);
  check(moved.length === 4 && moved.every(([, d]) => d > 0.3), "the 4 walkers (2 messengers, 2 children) move");
  const still = a.list.filter((v) => v.stand).every((v) => { const w = b.list.find((q) => q.id === v.id); return Math.hypot(w.x - v.x, w.z - v.z) < 1e-6; });
  check(still, "the 9 standing residents stay on their spots");
  // a walker yields: Mikoy in front of messenger-1
  await c.ev(BOT);
  let m = await byId(c, "messenger-1");
  for (let k = 0; k < 40 && m.speed < 0.5; k++) { await c.sleep(100); m = await byId(c, "messenger-1"); } // walking (not paused)
  await c.ev(`${D}.teleport(${m.x + Math.sin(m.yaw) * 1.0}, 0.3, ${m.z + Math.cos(m.yaw) * 1.0}); true`);
  await c.sleep(1200);
  let m2 = await byId(c, "messenger-1");
  check(m2.speed < 0.05 && m2.state === "idle", `messenger-1 stops for Mikoy in its way (speed ${m2.speed.toFixed(2)}, ${m2.state})`);
  // she walks into it for 2 s: the gap stays >= its radius + hers
  await c.ev(`window.__stick = [${m2.x}, ${m2.z}]`);
  let minGap = Infinity;
  for (let k = 0; k < 20; k++) { await c.sleep(100); const p = await c.ev(`${D}.pos()`); const q = await byId(c, "messenger-1"); minGap = Math.min(minGap, Math.hypot(p.x - q.x, p.z - q.z)); }
  await c.ev("window.__stick = null");
  check(minGap >= 0.3 + 0.3 - 0.05, `she cannot walk through it (closest ${minGap.toFixed(2)} m, radii 0.30 + her ~0.3)`);
  await c.ev(`${D}.teleport(0, 0.3, -27); true`); await c.sleep(2500);
  m2 = await byId(c, "messenger-1");
  check(m2.speed > 0.3, `messenger-1 walks on when she has gone (speed ${m2.speed.toFixed(2)})`);
  // a standing guard watches her: guard-1 at the bridge (yaw 180 = south); Mikoy east of it
  const g1 = await byId(c, "guard-1");
  await c.ev(`${D}.teleport(${g1.x + 2.5}, 0.3, ${g1.z}); true`); await c.sleep(3500);
  const g1b = await byId(c, "guard-1");
  check(Math.abs(Math.sin(g1b.yaw) - 1) < 0.05, `guard-1 turns to look at her (yaw ${(g1b.yaw * 180 / Math.PI).toFixed(0)} deg, she is due east)`);
  // talk: the baker
  await c.ev(showUi);
  const bk = await byId(c, "baker"), fy = 77.42 * Math.PI / 180;
  await c.ev(`${D}.teleport(${bk.x + Math.sin(fy) * 1.5}, 0.3, ${bk.z + Math.cos(fy) * 1.5}); true`);
  await c.ev(camHook(bk.x + Math.sin(fy) * 5.5 - 1.5, 2.6, bk.z + Math.cos(fy) * 5.5 - 2.5, bk.x, 1.0, bk.z));
  await c.sleep(1800);
  check(await c.ev(`${D}.interactShown()`), "the talk hint / button shows next to the baker");
  await c.ev(statsVis(false)); await c.shot(`talk-bubble-${tag}`, 300);
  await key(c, "KeyE", 69); await c.sleep(1800);
  const ti = await c.ev(`${D}.talkIndex()`), list = (await res(c)).list;
  check(ti >= 0 && list[ti] && list[ti].id === "baker", `E opens the baker's dialog (talkIndex ${ti})`);
  const bk2 = list[ti] || bk, p = await c.ev(`${D}.pos()`);
  const want = Math.atan2(p.x - bk2.x, p.z - bk2.z), err = Math.abs(Math.atan2(Math.sin(bk2.yaw - want), Math.cos(bk2.yaw - want)));
  check(err < 0.1 && bk2.state === "talk", `the baker faces her while talking (error ${(err * 180 / Math.PI).toFixed(1)} deg, state ${bk2.state})`);
  await c.shot(`talk-open-${tag}`, 1500);
  for (let k = 0; k < 8 && (await c.ev(`${D}.talkIndex()`)) >= 0; k++) { await key(c, "Enter", 13); await c.sleep(900); }
  check((await c.ev(`${D}.talkIndex()`)) < 0, "Enter goes through the lines and closes the dialog");
  await c.ev(statsVis(true)); await c.ev(camFree);
  // phone-profile style shot with the stats overlay (draw calls) over the plaza
  await c.ev(showUi);
  await c.ev(`${D}.teleport(${VIEWS[1].at.join(",")}); true`); await c.ev(camHook(...VIEWS[1].cam)); await c.sleep(2000);
  await c.shot(`stats-${tag}`, 300);
  await c.ev(camFree);
  // ---- 4. shader links after the first play frame ----
  await c.sleep(500);
  const links = await c.ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 160) }))");
  const inPlay = links.filter((l) => l.frame > playFrame + 1);
  result.links = { total: links.length, inPlay: inPlay.length, sample: inPlay.slice(0, 3) };
  check(inPlay.length === 0, `0 shader links in play (${links.length} at the load)`);
  const exc = c.logs.filter((l) => l.startsWith("EXC"));
  check(exc.length === 0, `no exceptions ${exc.slice(0, 3).join(" | ")}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally {
  log(fails ? `${fails} FAILED` : "all OK");
  writeFileSync(join(outDir, `drive-${tag}.json`), JSON.stringify(result, null, 1));
  writeFileSync(join(outDir, `drive-${tag}.txt`), out.join("\n") + "\n\n" + c.logs.slice(-60).join("\n"));
  c.close();
}

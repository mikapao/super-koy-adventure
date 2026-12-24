// T149 (a copy of T145-shots/tools/swap.mjs, dev server 5181; in each spoke she first shoots the nearest dessert walker until it poofs: the hits, the
// tint copies and the poof bits in play). T145 (a copy of T144-shots/tools/swap.mjs; env RIVER=clean|polluted: the saved river flag set at the first hub load (debug riverClean), then
// switched live twice during play (the other way and back) before the gates: every later hub load uses the saved flag).
// T144 (a copy of T143-shots/tools/swap.mjs): T143: 0 shader compiles in play over hub -> each spoke -> hub (the real gates, the bot walks into them; the spoke walked end to end by
// teleports, every cell built and its AO baked), headless Chrome.   node swap.mjs outDir [spokes, e.g. 1,2,3,4,5] [gfx]    env PORT, PHONE
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || ".", list = (process.argv[3] || "1,2,3,4,5").split(",").map(Number), gfx = process.argv[4] || "high", devPort = process.env.PORT || 5181;
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const SEG = `(() => { window.__segs = []; let last = null;
  const tick = () => { try { const g = window.skaGame && window.skaGame.debug; if (g) { const s = g.state(); if (s !== last) { if (s === "playing") window.__segs.push({ start: window.__frame, stage: g.dessert().stage, end: Infinity }); else if (last === "playing" && window.__segs.length) window.__segs[window.__segs.length - 1].end = window.__frame; last = s; } } } catch (e) {}
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); })();`;
const BOT = `(() => { const g = window.skaGame.debug; window.__wp = []; window.__wpDone = true;
  g.setBotInput(window.__wpFn = (inp) => { const w = window.__wp; if (!w.length) { window.__wpDone = true; return { ...inp, x: 0, y: 0 }; }
    const t = w[0], p = g.pos(), c = g.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    let dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < (t[2] || 0.3)) { w.shift(); return { ...inp, x: 0, y: 0 }; }
    dx /= d || 1; dz /= d || 1;
    return { ...inp, y: dx * fx + dz * fz, x: dx * fz - dz * fx }; }); })()`;
const SHOOTBOT = `(() => { const g = window.skaGame.debug, prev = window.__botFn; window.__shoot = false; g.setBotInput((inp) => (window.__shoot ? { ...inp, x: 0, y: 0, shoot: true } : window.__wpFn(inp))); return true; })()`;
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
async function key(code, vk, ms = 120) { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }); }
async function walkTo(x, z, label) {
  await ev(`window.__wp = ${JSON.stringify([[x, z, 0.35]])}; window.__wpDone = false;`);
  for (let i = 0; i < 300; i++) { await sleep(100); if (await ev("window.__wpDone")) return true; }
  log(`${label}: walk not done`); return false;
}
try {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: SEG });
  await send("Page.navigate", { url: `http://localhost:${devPort}/?stage=candy&spawn=gate${list[0]}&stats&gfx=${gfx}` });
  check(await waitFor(c, ready("candy"), "hub load", 200), "the hub loads");
  await sleep(1500);
  if (process.env.RIVER) {
    const clean = process.env.RIVER === "clean";
    const r0 = await ev(`${D}.riverClean(${clean})`); await sleep(800);
    await ev(`${D}.riverClean(${!clean})`); await sleep(800); // live, during play: no compile expected
    const r1 = await ev(`${D}.riverClean(${clean})`); await sleep(800);
    check(r1.saved === clean && r1.mist && r1.mist.on === !clean, `river ${process.env.RIVER}: saved ${r1.saved}, mist on ${r1.mist && r1.mist.on} (live switched twice)`);
  }
  await ev(BOT);
  for (const n of list) {
    const des = await ev(`${D}.dessert()`), gt = des.gates[n - 1], u = { x: Math.sin(gt.yaw), z: Math.cos(gt.yaw) };
    await ev(`${D}.teleport(${gt.x - u.x * 3}, ${gt.y + 0.3}, ${gt.z - u.z * 3}); true`); await sleep(1200);
    await walkTo(gt.x - u.x * 0.55, gt.z - u.z * 0.55, `gate ${n}`); await sleep(400);
    check(await ev(`${D}.interactShown()`), `hub gate ${n}: the interact button shows`);
    await key("KeyE", 69);
    check(await waitFor(c, ready(`candy-s${n}`), `spoke ${n} load`, 200), `gate ${n} -> candy-s${n}`);
    await sleep(1500);
    { // T149: shoot the walker nearest to the spawn until it poofs
      await ev(SHOOTBOT);
      const roots = `${D}.scene().transformNodes.filter((q) => /^enemy-(gummy|cupcake|candycorn)$/.test(q.name))`;
      const w = await ev(`(() => { const p = ${D}.pos(); return ${roots}.map((q) => ({ x: q.position.x, y: q.position.y, z: q.position.z })).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; })()`);
      const n0 = await ev(`${roots}.length`);
      const at = await ev(`(() => { const r = ${D}.rail().map((q) => ({ x: q[0], y: q[1], z: q[2] })); const cum = [0]; for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z));
        let bd = 1e9, bs = 0; for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], L = cum[i] - cum[i - 1] || 1e-9, t = Math.max(0, Math.min(1, ((${w.x} - a.x) * (b.x - a.x) + (${w.z} - a.z) * (b.z - a.z)) / (L * L))), d = Math.hypot(${w.x} - a.x - (b.x - a.x) * t, ${w.z} - a.z - (b.z - a.z) * t); if (d < bd) { bd = d; bs = cum[i - 1] + L * t; } }
        const s = Math.max(0, bs - 4.5); let i = 1; while (i < r.length - 1 && cum[i] < s) i++; const a = r[i - 1], b = r[i], f = Math.max(0, Math.min(1, (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; })()`);
      await ev(`${D}.teleport(${at.x}, ${at.y + 0.4}, ${at.z}); ${D}.facePoint(${w.x}, ${w.z}); window.__shoot = true; true`);
      for (let k = 0; k < 60 && (await ev(`${roots}.length`)) >= n0; k++) { const q = await ev(`(() => { const p = ${D}.pos(); return ${roots}.map((r) => ({ x: r.position.x, z: r.position.z })).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; })()`); await ev(`${D}.facePoint(${q.x}, ${q.z}); true`); await sleep(150); }
      await ev("window.__shoot = false; true");
      check((await ev(`${roots}.length`)) === n0 - 1, `spoke ${n}: shot a walker until it poofed (${n0} -> ${n0 - 1})`);
    }
    const rail = await ev(`${D}.rail().map((p) => [p.x, p.y, p.z])`);
    for (let i = 0; i < rail.length; i += 3) { await ev(`${D}.teleport(${rail[i][0]}, ${rail[i][1] + 0.6}, ${rail[i][2]}); true`); await sleep(90); }
    await sleep(1500);
    const goal = await ev(`${D}.goal()`), gf = { x: Math.sin(goal.yaw), z: Math.cos(goal.yaw) };
    await ev(`${D}.teleport(${goal.x - gf.x * 0.6}, ${goal.y + 0.9}, ${goal.z - gf.z * 0.6}); true`); await sleep(1500); // (at the gate: the end gate's slabs need a hop to walk onto)
    check(await ev(`${D}.interactShown()`), `spoke ${n}: the end gate button shows`);
    await key("KeyE", 69);
    check(await waitFor(c, ready("candy"), `hub load after spoke ${n}`, 200), `spoke ${n} end gate -> the hub`);
    await sleep(2500);
    if (process.env.RIVER) { const r = await ev(`${D}.riverClean()`); check(r.mist && r.mist.on === (process.env.RIVER !== "clean"), `back in the hub: the river is ${process.env.RIVER} (mist on ${r.mist && r.mist.on})`); }
  }
  const all = await ev(`({ segs: window.__segs.map((s) => ({ ...s, end: s.end === Infinity ? 1e12 : s.end })), links: window.__links.map((l) => ({ frame: l.frame, defs: l.defs })) })`);
  let bad = 0;
  for (const sg of all.segs) { const n = all.links.filter((l) => l.frame > sg.start + 1 && l.frame < sg.end); bad += n.length; log(`play segment ${sg.stage} frames ${sg.start}..${sg.end >= 1e12 ? "now" : sg.end}: ${n.length} shader links ${n.length ? JSON.stringify(n.map((l) => l.defs.slice(0, 200))) : ""}`); }
  check(bad === 0 && all.segs.length >= 1 + 2 * list.length, `0 shader links during play over ${all.segs.length} play segments (${all.links.length} links in all, all at loads)`);
  log("exceptions: " + (c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5).join(" | ") || "none"));
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally {
  log(fails ? `${fails} FAILED` : "all OK");
  writeFileSync(join(outDir, `swap-log-${gfx}${process.env.PHONE ? "-phone" : ""}${process.env.RIVER ? "-" + process.env.RIVER : ""}.txt`), out.join("\n") + "\n\n" + c.logs.join("\n"));
  c.close();
}

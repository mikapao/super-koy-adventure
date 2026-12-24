// T149 shots + numbers (headless Chrome 844 x 390 @2x, dev server :5181): per spoke (?stage=candy-sN&stats)
//   1. draw calls at every walker: Mikoy 7 m before it on the rail, the frame's draw calls (camera + shadow passes) with the walkers shown and hidden;
//   2. sN-1-walkers: the play view on a safe stretch with walkers ahead; sN-2-shoot: she faces one and shoots it (held until it poofs);
//   3. 0 shader links after the first play frame (walking to every walker, the hits, the tint, the poof).
// Run from the repo root: CHROME=... TMPDIR=/tmp/ska PORT=5181 node team/reports/T149-shots/tools/shots.mjs team/reports/T149-shots [1,2,3,4,5] [high|low]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T149-shots", list = (process.argv[3] || "1,2,3,4,5").split(",").map(Number), gfx = process.argv[4] || "high", port = process.env.PORT || 5181;
const SHOW = { 1: 1, 2: 1, 3: 2, 4: 6, 5: 2 }; // the walker shown in shots 1 and 2 (index in the stage file's enemies)
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const RAIL = `(() => { const r = ${D}.rail().map((q) => ({ x: q[0], y: q[1], z: q[2] })); const cum = [0]; for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z));
  window.__rail = { r, cum, near(x, z) { let bd = 1e9, bs = 0; for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], L = cum[i] - cum[i - 1] || 1e-9; const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (L * L))); const d = Math.hypot(x - a.x - (b.x - a.x) * t, z - a.z - (b.z - a.z) * t); if (d < bd) { bd = d; bs = cum[i - 1] + L * t; } } return bs; },
    at(s) { let i = 1; while (i < r.length - 1 && cum[i] < s) i++; const a = r[i - 1], b = r[i], f = Math.max(0, Math.min(1, (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; } }; return true; })()`;
const DC = `(() => { const sc = ${D}.scene(), en = sc.getEngine(); window.__dc = []; sc.onAfterRenderObservable.add(() => { window.__dc.push(en._drawCalls ? en._drawCalls.current : 0); if (window.__dc.length > 400) window.__dc.shift(); }); return true; })()`;
const roots = `${D}.scene().transformNodes.filter((n) => /^enemy-(gummy|cupcake|candycorn)$/.test(n.name))`;
const hideHud = `(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden'; } return true; })()`;
const BOT = `(() => { window.__shoot = false; ${D}.setBotInput((inp) => ({ ...inp, x: 0, y: 0, shoot: !!window.__shoot })); return true; })()`;
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const summary = [];
for (const n of list) {
  const c = await openChrome(outDir);
  const { ev, sleep } = c;
  try {
    const id = `candy-s${n}`;
    await c.send("Page.navigate", { url: `http://localhost:${port}/?stage=${id}&stats&gfx=${gfx}` });
    if (!(await waitFor(c, ready(id), `${id} load`, 300))) { fails++; continue; }
    await sleep(2500);
    await ev(RAIL); await ev(DC); await ev(BOT);
    const defs = await ev(`fetch("/stages/${id}.json").then((r) => r.json()).then((j) => j.enemies)`);
    check((await ev(`${roots}.length`)) === defs.length, `${id}: ${defs.length} walkers drawn`);
    const tris = await ev(`${D}.scene().meshes.filter((m) => /^enemy-(gummy|cupcake|candycorn)-body$/.test(m.name)).map((m) => ({ name: m.name, tris: m.getTotalIndices() / 3, instances: m.instances.length, enabled: m.isEnabled() }))`);
    log(`${id}: templates ${JSON.stringify(tris)}`);
    // 1. draw calls at every walker
    let worst = 0;
    for (const [i, d] of defs.entries()) {
      const s = await ev(`window.__rail.near(${d.x}, ${d.z})`), p = await ev(`window.__rail.at(${Math.max(0, s - 7)})`);
      await ev(`${D}.teleport(${p.x}, ${p.y + 0.4}, ${p.z}); ${D}.facePoint(${d.x}, ${d.z}); true`);
      await sleep(3000);
      // exact: one camera draw per look with an instance in view (+ a tint copy if one is on), one shadow-map draw per look with a caster in the map
      const exact = await ev(`(() => { const sc = ${D}.scene(), act = sc.getActiveMeshes(), cam = new Set(), sh = new Set();
        for (let k = 0; k < act.length; k++) { const m = act.data[k]; if (/^enemy-(gummy|cupcake|candycorn)(-flash)?$/.test(m.name)) cam.add(m.sourceMesh ? m.sourceMesh.uniqueId : m.uniqueId); }
        for (const l of sc.lights) { const g = l.getShadowGenerator && l.getShadowGenerator(); if (!g) continue; for (const m of g.getShadowMap().renderList || []) if (m.isEnabled() && /^enemy-(gummy|cupcake|candycorn)(-flash)?$/.test(m.name)) sh.add(m.sourceMesh ? m.sourceMesh.uniqueId : m.uniqueId); }
        return { camera: cam.size, shadow: sh.size }; })()`);
      // measured: the frame's draw calls with the walkers shown and hidden, three times each (median)
      const ons = [], offs = [];
      for (let k = 0; k < 3; k++) {
        await sleep(1500); ons.push(avg(await ev("window.__dc.slice(-5)")));
        await ev(`${roots}.forEach((n) => n.setEnabled(false)); true`); await sleep(1500); offs.push(avg(await ev("window.__dc.slice(-5)")));
        await ev(`${roots}.forEach((n) => n.setEnabled(true)); true`);
      }
      const med = (a) => [...a].sort((x, y) => x - y)[1], on = med(ons), off = med(offs);
      const add = exact.camera + exact.shadow;
      worst = Math.max(worst, add);
      log(`${id} walker ${i} ${d.kind} (rail ${s.toFixed(0)} m): walker draws ${add} (camera ${exact.camera} + shadow ${exact.shadow}); frame ${on.toFixed(1)} shown / ${off.toFixed(1)} hidden (median of 3)`);
    }
    summary.push(`${id}: worst +${worst} draw calls (walker looks in view + in the shadow map) at a walker view`);
    check(worst <= 3, `${id}: walkers add at most +3 draw calls in every walker view (worst +${worst})`);
    // 2. the shots
    const d = defs[SHOW[n]], s = await ev(`window.__rail.near(${d.x}, ${d.z})`);
    let p = await ev(`window.__rail.at(${Math.max(0, s - 10)})`);
    await ev(`${D}.teleport(${p.x}, ${p.y + 0.4}, ${p.z}); true`); await sleep(2600);
    await ev(hideHud);
    await c.shot(`s${n}-1-walkers${gfx === "low" ? "-low" : ""}`, 200);
    p = await ev(`window.__rail.at(${Math.max(0, s - 4.5)})`);
    await ev(`${D}.teleport(${p.x}, ${p.y + 0.4}, ${p.z}); true`); await sleep(1200);
    const before = await ev(`${roots}.length`);
    await ev(`${D}.facePoint(${d.x}, ${d.z}); window.__shoot = true; true`);
    await sleep(650);
    await c.shot(`s${n}-2-shoot${gfx === "low" ? "-low" : ""}`, 0);
    for (let k = 0; k < 60 && (await ev(`${roots}.length`)) >= before; k++) { await ev(`${D}.facePoint(${d.x}, ${d.z}); true`); await sleep(150); }
    await ev("window.__shoot = false; true");
    const after = await ev(`${roots}.length`);
    check(after === before - 1, `${id}: the shown ${d.kind} poofed after its 4 shots (${before} -> ${after} walkers)`);
    await sleep(1500);
    // 3. shader links in play
    const playFrame = await ev("window.__playFrame"), links = await ev("window.__links.map((l) => ({ frame: l.frame, defs: l.defs.slice(0, 160) }))");
    const inPlay = links.filter((l) => l.frame > playFrame + 1);
    check(inPlay.length === 0, `${id}: ${inPlay.length} shader links during play (${links.length} in all)${inPlay.length ? " " + JSON.stringify(inPlay.slice(0, 3)) : ""}`);
    const exc = c.logs.filter((l) => l.startsWith("EXC"));
    check(exc.length === 0, `${id}: no exceptions ${exc.slice(0, 2).join(" | ")}`);
  } catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
}
for (const s of summary) log(s);
log(fails ? `${fails} FAILED` : "ALL CHECKS PASSED");
writeFileSync(join(outDir, `run-log-${gfx}.txt`), out.join("\n") + "\n");

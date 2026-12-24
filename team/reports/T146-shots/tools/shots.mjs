// T146: hub shots of the 5 gates with their name posts and of the Grand Sundae Fountain (headless Chrome, 844 x 390 @2x; the T145 CDP
// harness). node shots.mjs outDir [viewNames,comma]   env PORT (5181), RIVER=clean|polluted (live switch after the load; default: as saved)
// Per view: Mikoy teleported to `at` and turned to `face`, the camera fixed, a shot, the ?stats numbers. At the end: the shader links after
// the first play frame (0 = nothing compiled in play), also over a live river switch when SWITCH=1.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, ready, waitFor, camHook } from "../../T145-shots/tools/cdp.mjs";
import { assembleHub } from "../../../../src/world/dessert/hubPlan.js";
const outDir = process.argv[2], only = process.argv[3] ? process.argv[3].split(",") : null, port = process.env.PORT || 5181;
const json = JSON.parse(readFileSync(new URL("../../../../public/stages/candy.json", import.meta.url), "utf8"));
const hub = assembleHub(json).hub;
const views = [];
// the gates: from the hub side, a little to the left of the spoke, the post on the right (gate local +x)
for (const g of hub.gates) {
  const f = { x: Math.sin(g.goal.yaw), z: Math.cos(g.goal.yaw) }, r = { x: f.z, z: -f.x };
  const W = (lx, ly, lz) => [g.x + r.x * lx + f.x * lz, g.y + ly, g.z + r.z * lx + f.z * lz];
  const back = g.tier === 2 ? 5.4 : 8.2; // (Tier 2: the Tier 3 column stands 5.9 m behind the gate)
  views.push({ name: `gate-${g.id}`, at: W(-0.4, 0.3, -2.6), face: W(0, 0, 0), cam: [...W(-1.2, 2.6, -back), ...W(0.9, 1.5, 0.2)] });
}
// the fountain
const F = hub.props.fountain, fx = F.x, fz = F.z;
const pol = (r, b) => [r * Math.cos((b * Math.PI) / 180), r * Math.sin((b * Math.PI) / 180)];
{ // the key art's camera (team/art/dessert-fountain-ref.jpg): a narrower lens (vertical fov 0.62), low, ~14 m from the fountain along the
  // courtyard with the cake drum on the left; Koy at ~0.37 of the way, a little left of the line; the fountain right of the frame's centre
  const E = (k, d) => Number(process.env[k] || d);
  const C = pol(E("KR", 26.2), E("KB", 9.5)), d = [fx - C[0], fz - C[1]], L = Math.hypot(...d), u = [d[0] / L, d[1] / L], rt = [u[1], -u[0]];
  const K = [C[0] + u[0] * L * E("KK", 0.44) - rt[0] * E("KL", 1.1), C[1] + u[1] * L * E("KK", 0.44) - rt[1] * E("KL", 1.1)];
  const off = (E("KO", 11) * Math.PI) / 180, v = [u[0] * Math.cos(off) - rt[0] * Math.sin(off), u[1] * Math.cos(off) - rt[1] * Math.sin(off)];
  views.push({ name: "fountain-keyart", at: [K[0], 0.3, K[1]], face: [fx, 0, fz], fov: E("KF", 0.62), cam: [C[0], E("KH", 2.5), C[1], C[0] + v[0] * L, E("KT", 1.1), C[1] + v[1] * L] });
}
const around = (b, dist, h, ty, name, at) => { const p = pol(dist, b); return { name, at, face: [fx, 0, fz], cam: [fx + p[0], h, fz + p[1], fx, ty, fz] }; };
const koyFar = (() => { const p = pol(4.6, 200); return [fx + p[0], 0.3, fz + p[1]]; })();
views.push(around(205, 4.6, 2.6, 2.0, "fountain-cup-close", koyFar));
views.push(around(128, 9.5, 1.6, 1.6, "fountain-side", koyFar));
{ const p = pol(2.97 * (F.basinR / 3.4) * (3.4 / 3.0) * 0.98, -40); views.push({ ...around(-40, 6.2, 3.0, 0.9, "fountain-rim-koy", [fx + p[0], 0.9, fz + p[1]]) }); } // Koy standing on a rim block
views.push(around(70, 12, 7.5, 0.8, "fountain-pool-top", koyFar));
const sel = views.filter((v) => !only || only.includes(v.name));
const c = await openChrome(outDir);
const nums = {};
try {
  await c.send("Page.navigate", { url: `http://localhost:${port}/?stage=candy&dev&stats` });
  if (!(await waitFor(c, ready("candy"), "load", 300))) throw new Error("load timed out");
  const playFrame = await c.ev("window.__playFrame || window.__frame");
  await c.sleep(1500);
  if (process.env.GLOW) { await c.ev(`(() => { for (const m of ${D}.scene().meshes) if (/^dessert-gate-(glow|motes)-/.test(m.name)) m.setEnabled(true); return true; })()`); } // (GLOW=1: every gate's T137e glow on, to see the posts beside it)
  if (process.env.RIVER) { await c.ev(`${D}.riverClean(${process.env.RIVER === "clean"}); true`); await c.sleep(300); }
  await c.ev(`(() => { for (const el of document.querySelectorAll('body > div, button')) { if (!el.querySelector('canvas') && el.tagName !== 'CANVAS' && el.style.top !== '72px') el.style.visibility = 'hidden'; } return true; })()`);
  const statsText = `[...document.querySelectorAll('div')].filter(d=>d.style.top==='72px').map(d=>d.textContent).join('|')`;
  for (const v of sel) {
    const at = v.at;
    await c.ev(`${D}.teleport(${at[0]}, ${at[1]}, ${at[2]}); ${D}.facePoint(${v.face[0]}, ${v.face[2]}); true`);
    await c.ev(camHook(...v.cam));
    await c.ev(`(() => { const cam = ${D}.scene().activeCamera; if (window.__fov0 === undefined) window.__fov0 = cam.fov; cam.fov = ${v.fov || "window.__fov0"}; return true; })()`);
    await c.sleep(2200);
    const s = [];
    for (let k = 0; k < 4; k++) { const t = await c.ev(statsText); s.push({ dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] }); await c.sleep(300); }
    nums[v.name] = { dc: Math.max(...s.map((q) => q.dc)), tris: Math.max(...s.map((q) => q.tris)), pos: await c.ev(`${D}.pos()`) };
    await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = 'hidden'; return true; })()`);
    await c.shot(v.name + (process.env.RIVER ? "-" + process.env.RIVER : "") + (process.env.GLOW ? "-glow" : ""), 300);
    await c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (d.style.top === '72px') d.style.visibility = ''; return true; })()`);
    console.log(v.name, JSON.stringify(nums[v.name]));
  }
  if (process.env.SWITCH) { // live river switches during play (must not compile anything)
    for (const on of [true, false, true, false]) { await c.ev(`${D}.riverClean(${on}); true`); await c.sleep(700); }
  }
  await c.sleep(500);
  const links = await c.ev("window.__links.map((l) => ({ frame: l.frame }))");
  nums.links = { total: links.length, inPlay: links.filter((l) => l.frame > playFrame + 1).length };
  nums.exceptions = c.logs.filter((l) => l.startsWith("EXC")).slice(0, 5);
  console.log("links", JSON.stringify(nums.links), "exceptions", nums.exceptions.length);
} catch (e) { console.log("ERROR", e.stack || e); } finally { c.close(); }
writeFileSync(join(outDir, `numbers${process.env.RIVER ? "-" + process.env.RIVER : ""}${process.env.GLOW ? "-glow" : ""}.json`), JSON.stringify(nums, null, 1));

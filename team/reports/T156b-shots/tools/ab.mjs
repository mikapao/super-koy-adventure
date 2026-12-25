// T156b: A/B camera shots (T156 camera vs the T156b level camera at the same moments), the guide / halo / hazard triangle shots, on :5181.
//   CHROME=... TMPDIR=... node team/reports/T156b-shots/tools/ab.mjs <mode> [outDir]     env PHONE=1, GFX=low
// modes: ab (A/B pairs), guide (halo, triangle far / near x2, gone after steering), quick "<s,u,v>;..." (look at spots)
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "../../T145-shots/tools/cdp.mjs";
const mode = process.argv[2] || "ab", outDir = process.argv[3] || "team/reports/T156b-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const out = []; let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const jpg = async (name, wait = 300) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 86 }); const f = join(outDir, `${name}${tag}.jpg`); writeFileSync(f, Buffer.from(r.result.data, "base64")); console.log("shot", f); return f; };
const statsHide = (on) => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ${on ? "'hidden'" : "''"}; return true; })()`);
const fl = () => ev(`${D}.flight()`);
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: [true, true, true, true, false], done: [true, true, true, true, true], introSeen: true, story: 5 } };
const OLD = { fov: 58, back: 28, up: 18, ahead: 20, lookUp: -1, follow: { u: 0.5, v: 0.65 } };
const course = await (await fetch(`http://localhost:${PORT}/stages/candy-sky.json`)).json();
async function load(extra = "&cp=1") {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(700);
  await ev(`localStorage.removeItem("superKoyAdventure.dev"); localStorage.setItem("superKoyAdventure.progress", ${JSON.stringify(JSON.stringify(SAVE))}); true`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-sky&dev&stats&gfx=${GFX}${extra}` });
  if (!(await waitFor(c, `(() => { try { const f = ${D}.flight(); return ${D}.state() === "playing" && !!f && f.phase === "fly"; } catch (e) { return false; } })()`, "flight", 240))) throw new Error("flight load timed out");
  await ev(`(async () => { const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/src/logic/camera.js")) || "/src/logic/camera.js"; const m = await import(url); window.__FC = m.FLIGHT_CAMERA; window.__NEW = JSON.parse(JSON.stringify(m.FLIGHT_CAMERA)); return true; })()`);
  await sleep(300);
}
const setCam = (spec) => ev(`(() => { Object.assign(window.__FC, ${JSON.stringify(spec)}); const sc = ${D}.scene(); sc.activeCamera.fov = window.__FC.fov * Math.PI / 180; return true; })()`);
const newCam = () => ev(`(() => { Object.assign(window.__FC, window.__NEW); const sc = ${D}.scene(); sc.activeCamera.fov = window.__FC.fov * Math.PI / 180; return true; })()`);
// place the balloon (s, u, v), hold (everything stands still), let the camera settle
async function at(s, u, v, settle = 1600) { await ev(`${D}.flightHold(false)`); await ev(`${D}.flightPlace(${s}, ${u}, ${v})`); await ev(`${D}.flightHold(true)`); await sleep(settle); }
const pick = (pred) => course.obstacles.find(pred);
const key = async (code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code }); await sleep(80); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code }); };
try {
  if (mode !== "hub") await load();
  if (mode === "hub") {
    // T156b follow-up: the hub first (its balloon solid), then the sky zone from the dev panel (Sky flight CP1): 0 shader compiles once it flies
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(700);
    await ev(`localStorage.removeItem("superKoyAdventure.dev"); localStorage.setItem("superKoyAdventure.progress", ${JSON.stringify(JSON.stringify({ ...SAVE, dessert: { ...SAVE.dessert, story: 5 } }))}); true`);
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy&dev&stats&gfx=${GFX}` });
    check(await waitFor(c, `(() => { try { const d = ${D}.dessert(); return ${D}.state() === "playing" && !d.busy && d.stage === "candy"; } catch (e) { return false; } })()`, "hub", 240), "the hub loaded");
    await sleep(1500);
    const hubEnv = await ev(`(() => { const m = ${D}.scene().getMeshByName("dessert-balloon-envelope"); return m ? { alpha: m.hasVertexAlpha, mat: m.material.alpha } : null; })()`);
    check(!hubEnv || (hubEnv.alpha === false && hubEnv.mat === 1), `the hub's balloon envelope solid: ${JSON.stringify(hubEnv)}`);
    await key("Escape"); await sleep(600);
    await ev(`(() => { const b = [...document.querySelectorAll(".btn")].find((x) => x.textContent === "Dev" && x.offsetParent !== null); if (b) b.click(); return !!b; })()`); await sleep(1500);
    const clicked = await ev(`(() => { const row = [...document.querySelectorAll(".dev-row")].find((r) => /Sky flight/.test(r.textContent)); const b = row && [...row.querySelectorAll("button")].find((x) => x.textContent === "CP1"); if (b) b.click(); return !!b; })()`);
    check(clicked, "dev panel: Sky flight CP1");
    check(await waitFor(c, `(() => { try { const f = ${D}.flight(); return ${D}.state() === "playing" && !!f && f.phase === "fly"; } catch (e) { return false; } })()`, "flight", 240), "the sky zone after the hub: flying");
    const f0 = await ev("window.__frame"), n0 = await ev("window.__links.length");
    const skyEnv = await ev(`(() => { const m = ${D}.scene().getMeshByName("dessert-balloon-envelope"); return { alpha: m.hasVertexAlpha, mat: m.material.alpha, n: ${D}.scene().meshes.filter((x) => x.name === "dessert-balloon-envelope").length }; })()`);
    check(skyEnv.alpha === true && skyEnv.mat === 1 && skyEnv.n === 1, `the sky envelope see-through (vertex alpha), its material alpha 1, the hub's gone: ${JSON.stringify(skyEnv)}`);
    await ev(`${D}.flightAuto(true)`); await sleep(6000);
    await ev(`${D}.flightAuto(false)`);
    const gum = pick((o) => o.type === "gumball" && o.s > 650 && o.s < 700);
    await ev(`${D}.flightPlace(${gum.s - 14}, ${gum.u}, ${gum.v})`); await sleep(4000); // a bump, the triangles, the fade behind
    await statsHide(true); await jpg("hub-then-sky-flying", 0); await statsHide(false);
    const L = await ev(`window.__links.filter((l) => l.frame > ${f0}).map((l) => (l.defs || "").slice(0, 120))`);
    log(`links: ${n0} before the flight flew, ${L.length} after (frame ${f0} on)`);
    check(L.length === 0, `0 shader compiles in play after hub -> sky ${L.length ? JSON.stringify(L.slice(0, 2)) : ""}`);
    check((await fl()).bumps >= 1, "a bump happened in that stretch");
  } else if (mode === "ab") {
    const gum = pick((o) => o.type === "gumball" && o.s > 900), mill = pick((o) => o.type === "windmill"), wall = pick((o) => o.type === "wall"), mm = pick((o) => o.type === "marshmallow");
    const gemAbove = course.gems.find((g) => g.s > 700 && g.s < 800);
    const moments = [
      ["a-gumballs-level", gum.s - 26, gum.u, gum.v],       // straight at a gumball at her height
      ["b-gumballs-under", gum.s - 26, gum.u, gum.v + 9],   // 9 m over it
      ["c-windmill", mill.s - 28, mill.u + 6, mill.v + 2],
      ["d-wall-hole", wall.s - 30, wall.size.hole.u, wall.size.hole.v + 8],
      ["e-marshmallow", mm.s - 28, 0, 0],
      ["f-gems", gemAbove.s - 22, gemAbove.u, gemAbove.v - 6],
    ];
    for (const [name, s, u, v] of moments) {
      for (const [lab, spec] of [["A-old", OLD], ["B-new", null]]) {
        if (spec) await setCam(spec); else await newCam();
        await at(s, u, v);
        const f = await fl();
        log(`${name} ${lab}: s ${f.s} u ${f.u} v ${f.v} cam ${JSON.stringify(f.camera)} hazards ${JSON.stringify(f.hints)} guide ${JSON.stringify(f.guide)}`);
        await statsHide(true); await jpg(`ab-${name}-${lab}`, 0); await statsHide(false);
      }
    }
  } else if (mode === "guide") {
    // a gem on the guide with its halo
    const gem = course.gems.find((g) => g.s > 700 && g.s < 760) || course.gems[40]; // (after checkpoint 1: not counted yet)
    await at(gem.s - 20, gem.u, gem.v);
    let f = await fl();
    check(f.look.guide.halos.length > 0, `a gem on the guide gets a halo: ${JSON.stringify(f.look.guide.halos)} (guide ${JSON.stringify(f.guide)})`);
    await statsHide(true); await jpg("g1-gem-halo", 0); await statsHide(false);
    // a triangle far (slow blink) vs near (fast): two frames each
    const gum = pick((o) => o.type === "gumball" && o.s > 900);
    const tri = (F) => F.look.guide.triangles.find((t) => t.id === gum.id);
    await at(gum.s - 33, gum.u, gum.v);
    f = await fl(); let t = tri(f);
    check(t && t.rate < 1.3, `far: ${t && t.eta.toFixed(2)} s, ${t && t.rate.toFixed(2)} blinks/s`);
    await statsHide(true); await jpg("g2-triangle-far-a", 0); const w1 = tri(await fl()).wave; await jpg("g2-triangle-far-b", 220); const w2 = tri(await fl()).wave; await statsHide(false);
    log(`far waves ${w1.toFixed(2)} -> ${w2.toFixed(2)}`);
    await at(gum.s - 12, gum.u, gum.v);
    f = await fl(); t = tri(f);
    check(t && t.rate > 2.9 && t.rate <= 3, `near: ${t && t.eta.toFixed(2)} s, ${t && t.rate.toFixed(2)} blinks/s (cap 3)`);
    await statsHide(true); await jpg("g3-triangle-near-a", 0); const w3 = tri(await fl()).wave; await jpg("g3-triangle-near-b", 90); const w4 = tri(await fl()).wave; await statsHide(false);
    log(`near waves ${w3.toFixed(2)} -> ${w4.toFixed(2)}`);
    // steer away: gone
    await at(gum.s - 12, gum.u + 8, gum.v, 1200); // (8 m to the right: clear of it and of the cane beside it)
    f = await fl();
    check(f.hints.length === 0 && f.look.guide.triangles.length === 0 && f.guide.len === 30, `steered away: no triangle, the full trail (${JSON.stringify(f.hints)})`);
    await statsHide(true); await jpg("g4-steered-away", 0); await statsHide(false);
  } else if (mode === "see") {
    // T156b follow-up: the see-through envelope + the faded passed obstacles at the same moments as the ab / guide B shots ("today" copies:
    // followup/see-*-A-today = the T156b ab-*-B-new / g3-triangle-near-a shots); outDir = team/reports/T156b-shots/followup
    const gum = pick((o) => o.type === "gumball" && o.s > 900), mill = pick((o) => o.type === "windmill"), wall = pick((o) => o.type === "wall");
    const gemAbove = course.gems.find((g) => g.s > 700 && g.s < 800);
    const moments = [
      ["a-gumballs-level", gum.s - 26, gum.u, gum.v], ["c-windmill", mill.s - 28, mill.u + 6, mill.v + 2],
      ["d-wall-hole", wall.s - 30, wall.size.hole.u, wall.size.hole.v + 8], ["f-gems", gemAbove.s - 22, gemAbove.u, gemAbove.v - 6],
      ["g-near-triangle", gum.s - 12, gum.u, gum.v],
    ];
    for (const [name, s, u, v] of moments) {
      await at(s, u, v);
      const f = await fl();
      log(`${name}: s ${f.s} u ${f.u} v ${f.v} hazards ${JSON.stringify(f.hints)} guide ${JSON.stringify(f.guide)}`);
      await statsHide(true); await jpg(`see-${name}-B-seethrough`, 0); await statsHide(false);
    }
    // the passed-obstacle fade: just past a candy group (section 4) at its height, and just past the gumballs
    const candy = pick((o) => o.type === "candy" && o.s > 1800);
    await at(candy.s + 14, candy.u - 11, candy.v); await statsHide(true); await jpg("fade-past-candy-B-after", 0); await statsHide(false);
    await at(gum.s + 12, gum.u + 2, gum.v); await statsHide(true); await jpg("fade-past-gumballs-B-after", 0); await statsHide(false);
  } else if (mode === "quick") {
    for (const p of (process.argv[4] || "").split(";").filter(Boolean)) {
      const [s, u, v] = p.split(",").map(Number);
      await at(s, u, v);
      const f = await fl();
      log(`${p}: hazards ${JSON.stringify(f.hints)} guide ${JSON.stringify(f.guide)} tri ${JSON.stringify(f.look.guide.triangles.map((t) => [t.id, +t.eta.toFixed(2), +t.rate.toFixed(2), +t.wave.toFixed(2), +t.size.toFixed(1)]))} halos ${JSON.stringify(f.look.guide.halos)}`);
      await statsHide(true); await jpg(`q-${p.replace(/[,;]/g, "_")}`, 0); await statsHide(false);
    }
  }
} catch (e) { fails++; log("ERROR " + (e && e.stack || e)); }
finally {
  const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/favicon|404/.test(l));
  if (errs.length) log("console errors:\n" + errs.slice(0, 12).join("\n"));
  log(`${fails ? "FAILED " + fails : "ALL OK"} (${mode}${tag})`);
  writeFileSync(join(outDir, `${mode}-log${tag}.txt`), out.join("\n") + "\n");
  c.close();
  await new Promise((r) => setTimeout(r, 1200)); // (T156b: let Chrome quit, then remove its profile folder: cdp.mjs close() removes it on a timer that process.exit would cut)
  try { rmSync(c.profile, { recursive: true, force: true }); } catch (e) { /* busy */ }
  process.exit(fails ? 1 : 0);
}

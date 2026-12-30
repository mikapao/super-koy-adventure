// T167: Act 3 a little harder (the ramp per freed puppet, his star bolts), shot in headless Chrome (844 x 390 @2x) on the dev server :5181
// (never 5180 = the owner's phone). Part A, the real game with dev Skip story + cannot get hurt: ?stage=candy-castle&dev&cp=arena&act=3, the
// fight camera, Koy stands still at the stage front; his bolt wind-up (wand glow + red zone), a frozen mid-flight frame, then two puppets
// freed through the rules (debug.pupp().PB.damagePuppBoss) -> the last puppet's fast stomp; the pace is measured in the page (game clock);
// the last one freed -> tangled -> dizzy -> defeated. Shader links counted from after the warm-up to the defeat: must be 0.
// Part B, without Skip story: the boss story (Enter) -> the Act 3 clue box; Enter to its third line (the bolt warning) -> shot.
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T167-shots/tools/act3.mjs <outDir>      env PORT (5181), GFX=high|low
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T167-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = GFX === "low" ? "-low" : "";
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true, skyDone: true, castleArrived: true } };
const out = [], res = { gfx: GFX, shots: {} };
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const PI = `${D}.puppInfo()`;
const F = `${D}.pupp().fight`;
let c = null;
const info = () => c.ev(`(() => { const b = ${F}; return { phase: b.phase, step: b.step, t: +b.t.toFixed(2), star: b.star.phase, stomp: b.stomp.state, zones: b.zones.map((z) => z.source), walking: b.puppets.filter((p) => !p.freed).length, pose: b.her.pose, anim: b.her.anim }; })()`);
const shot = async (name, wait = 200) => { await c.sleep(wait); const r = await c.send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f} ${JSON.stringify(await info().catch(() => null))}`); res.shots[name] = f; };
const until = async (label, cond, maxS = 120) => { const ok = await waitFor(c, `(() => { try { const b = ${F}; const i = ${PI}; return ${cond}; } catch (e) { return false; } })()`, label, maxS); check(ok, `reached: ${label}`); return ok; };
const dmg = (expr) => c.ev(`(() => { const R = ${D}.pupp(); return R.PB.damagePuppBoss(R.fight, ${expr}); })()`);
const freePuppet = (p) => c.ev(`(() => { const R = ${D}.pupp(), b = R.fight; const out = []; for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) out.push(R.PB.damagePuppBoss(b, b.puppets[${p}].strings[s].target)); return out; })()`);
const enter = async () => { for (const type of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type, code: "Enter", key: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }); };
const hideStats = () => c.ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
// ---- Part A ----
c = await openChrome(outDir);
try {
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await c.sleep(500);
  await c.ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: true, invincible: true }))}); return true; })()`);
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&act=3&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return ${PI}.fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "dev &cp=arena&act=3: the fight runs");
  const n0 = await c.ev("window.__links.length");
  await hideStats();
  await c.ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0, shoot: false })); true`);
  // the Act 3 clock in the page (the engine's frame times; the speed on the rules' clock b.time): attack starts, bolt phases, a walking puppet's speed per count
  await c.ev(`(() => { const sc = ${D}.scene(); let t = 0, lastStar = "", lastStomp = false, prev = null; window.__a3 = { starts: [], bolts: [], speed: {}, frees: [] };
    sc.onBeforeRenderObservable.add(() => { const R = ${D}.pupp(); if (!R) return; const b = R.fight; if (b.phase !== "act3") return; t += sc.getEngine().getDeltaTime() / 1000; const A = window.__a3;
      const ph = b.star.active ? b.star.phase : ""; if (ph !== lastStar) { if (ph === "windup") { A.starts.push({ k: "bolt", t: +t.toFixed(2), walking: b.puppets.filter((p) => !p.freed).length }); A.bolts.push({ w: t }); } const q = A.bolts[A.bolts.length - 1]; if (q && ph === "fly") q.f = t; if (q && ph === "linger") q.l = t; lastStar = ph; }
      if (b.stomp.active && !lastStomp) A.starts.push({ k: "stomp", t: +t.toFixed(2), walking: b.puppets.filter((p) => !p.freed).length }); lastStomp = b.stomp.active;
      const n = b.puppets.filter((p) => !p.freed).length, pu = b.puppets.find((p) => p.state === "walk");
      if (pu && prev && prev.p === pu.p && prev.state === "walk" && prev.n === n) { const s = A.speed[n] || (A.speed[n] = { d: 0, t: 0 }); s.d += Math.abs(Math.atan2(Math.sin(pu.angle - prev.a), Math.cos(pu.angle - prev.a))) * pu.ringR; s.t += b.time - prev.time; }
      prev = pu ? { p: pu.p, a: pu.angle, state: pu.state, n, time: b.time } : null;
      if (b.zones.length > 1) A.twoZones = true; if (b.stomp.active && b.star.active) A.overlap = true; }); return true; })()`);
  await until("act 3 show", `b.phase === "act3" && b.step === "show"`, 60);
  // his bolt: the wand glow + the red zone round Koy
  // freeze the frame in the wind-up (t > 0.65 s): the fight-camera shot, then a close fixed camera on him (one frame rendered), then go on
  await c.ev(`(() => { const sc = ${D}.scene(), en = sc.getEngine(); window.__frozen = null; window.__loops = en._activeRenderLoops.slice();
    window.__fz = sc.onAfterRenderObservable.add(() => { const R = ${D}.pupp(), s = R.fight.star; if (R.fight.phase === "act3" && s.active && s.phase === "windup" && s.t > 0.65) { window.__frozen = { t: +s.t.toFixed(3) }; sc.onAfterRenderObservable.remove(window.__fz); en.stopRenderLoop(); } }); return true; })()`);
  check(await waitFor(c, "!!window.__frozen", "his bolt wind-up (frozen)", 40), "his bolt wind-up");
  const iw = await info();
  check(iw.zones.length === 1 && iw.zones[0] === "star" && iw.pose === "pullStrings", `one red zone (his bolt) round Koy, he keeps pulling the strings (${JSON.stringify(iw)})`);
  const a = await c.ev(`${PI}.arena`);
  check(a.star === "windup" && a.starShooter === 0 && a.strings, `the bolt drawn at his wand, the strings drawn (${a.star}, ${a.starShooter}, strings ${a.strings})`);
  await c.sleep(300);
  await shot("c1-act3-bolt-windup", 0);
  await c.ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor, h = ${F}.her; window.__keep = { p: cam.position.clone(), fov: cam.fov };
    window.__hi = sc.onBeforeRenderObservable.add(() => { cam.position.set(h.x + 2.6, h.y + 2.0, h.z - 4.2); cam.setTarget(new V(h.x + 0.2, h.y + 1.35, h.z)); }); sc.render(); return true; })()`);
  await shot("c1c-act3-bolt-windup-close", 300);
  await c.ev(`(() => { const sc = ${D}.scene(), en = sc.getEngine(); sc.onBeforeRenderObservable.remove(window.__hi); window.__hi = null; sc.activeCamera.position.copyFrom(window.__keep.p); for (const fn of window.__loops) en.runRenderLoop(fn); return true; })()`);
  // a frame mid-flight (frozen)
  let got = null;
  for (let tries = 0; tries < 5 && !got; tries++) {
    await c.ev(`(() => { const sc = ${D}.scene(), en = sc.getEngine(); window.__frozen = null; window.__loops = en._activeRenderLoops.slice();
      window.__fz = sc.onAfterRenderObservable.add(() => { const R = ${D}.pupp(), s = R.fight.star; if (R.fight.phase === "act3" && s.active && s.phase === "fly" && s.t > 0.2 * R.PB.PUPP.starFlight && s.t < 0.8 * R.PB.PUPP.starFlight) {
        const m = sc.getMeshByName("pupp-moon-ball"); window.__frozen = { t: +s.t.toFixed(3), shown: m.isEnabled(), ball: { x: +m.position.x.toFixed(2), y: +m.position.y.toFixed(2), z: +m.position.z.toFixed(2) }, zone: { x: +s.zone.x.toFixed(2), z: +s.zone.z.toFixed(2) }, anim: R.fight.her.anim };
        sc.onAfterRenderObservable.remove(window.__fz); en.stopRenderLoop(); } }); return true; })()`);
    if (await waitFor(c, "!!window.__frozen", "a frame mid-flight", 30)) got = await c.ev("window.__frozen");
    else await c.ev(`(() => { const sc = ${D}.scene(); sc.onAfterRenderObservable.remove(window.__fz); return true; })()`);
  }
  check(!!got && got.shown, `a frame with his bolt mid-flight: ${JSON.stringify(got)}`);
  if (got) { await c.sleep(300); await shot("c2-act3-bolt-midflight", 0); await c.ev(`(() => { const en = ${D}.scene().getEngine(); for (const fn of window.__loops) en.runRenderLoop(fn); return true; })()`); }
  // two puppets freed -> the last one walks fast and stomps often
  await until("no stomp now", `!b.stomp.active`, 20);
  log(`free puppet 0: ${JSON.stringify(await freePuppet(0))}`);
  await c.sleep(6000);
  await until("no stomp now", `!b.stomp.active`, 20);
  log(`free puppet 1: ${JSON.stringify(await freePuppet(1))}`);
  await until("the last puppet's stomp", `b.stomp.active && b.stomp.state === "windup" && b.stomp.t > 1.0 && b.puppets.filter((p) => !p.freed).length === 1`, 60);
  await shot("c3-act3-last-puppet-stomp", 0);
  await c.sleep(16000); // (the 1-walking pace: stomps and bolts)
  const A = await c.ev("window.__a3");
  const sp = Object.fromEntries(Object.entries(A.speed).map(([n, s]) => [n, +(s.d / Math.max(1e-6, s.t)).toFixed(2)]));
  res.a3 = { starts: A.starts, speed: sp, bolts: A.bolts.filter((q) => q.l).map((q) => ({ windup: +(q.f - q.w).toFixed(2), flight: +(q.l - q.f).toFixed(2) })), twoZones: !!A.twoZones, overlap: !!A.overlap };
  log(`act 3 clock ${JSON.stringify(res.a3)}`);
  check(Math.abs(sp[3] - 0.8) < 0.03 && Math.abs(sp[2] - 1.0) < 0.03 && Math.abs(sp[1] - 1.2) < 0.03, `walk speed per count walking ${JSON.stringify(sp)}`);
  check(!A.twoZones && !A.overlap, "never two zones, never a stomp and a bolt at once");
  check(A.starts.filter((s) => s.k === "bolt").length >= 3 && A.starts.some((s) => s.k === "stomp" && s.walking === 1), "bolts and last-puppet stomps seen");
  // the end
  await until("no stomp now", `!b.stomp.active`, 20);
  log(`free puppet 2: ${JSON.stringify(await freePuppet(2))}`);
  check((await info()).step === "tangled" && (await info()).zones.length === 0, "the last freed: tangled, no zone, his bolt stopped");
  await until("dizzy", `b.step === "dizzy"`, 10);
  for (let k = 0; k < 5; k++) { await dmg(`R.fight.bodyTarget`); await c.sleep(120); }
  await until("defeated", `b.phase === "defeated"`, 20);
  await c.sleep(1500);
  const n1 = await c.ev("window.__links.length");
  const L = await c.ev(`window.__links.slice(${n0}).map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 120) }))`);
  res.links = L.length;
  check(L.length === 0, `shader links in Act 3 after the warm-up (bolts, the fast stomps, the defeat): ${n1 - n0}${L.length ? " " + JSON.stringify(L.slice(0, 2)) : ""}`);
  const ex = c.logs.filter((l) => l.startsWith("EXC") || /\berror\b/i.test(l));
  check(ex.length === 0, `no exceptions / errors (${ex.length})${ex.length ? " " + ex.slice(0, 3).join(" | ") : ""}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }

// ---- Part B: the Act 3 clue box's third line ----
c = await openChrome(outDir);
try {
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await c.sleep(500);
  await c.ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: false, invincible: true }))}); return true; })()`);
  await c.send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&act=3&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return !!${D}.pupp() && ${D}.state() !== "loading"; } catch (e) { return false; } })()`, "castle", 200), "the castle loaded");
  await hideStats();
  let presses = 0;
  for (let k = 0; k < 150; k++) {
    let i = null; try { i = await c.ev(`${PI}`); } catch (e) { i = null; }
    if (i && i.clue === 3) break;
    if (i && i.storyDone) { await enter(); presses++; }
    await c.sleep(500);
  }
  log(`boss story: ${presses} Enter presses`);
  await until("the Act 3 clue box", `i.clue === 3 && i.introOpen`, 60);
  const text = () => c.ev(`(() => { const e = document.querySelector(".story-box.on"); return e ? e.textContent : ""; })()`);
  let found = false;
  for (let k = 0; k < 8 && !found; k++) { await c.sleep(1200); const t = await text(); if (/menembakkan bintang/.test(t)) found = true; else await enter(); }
  check(found, `the third line shows: ${JSON.stringify(await text())}`);
  if (found) { await c.sleep(1500); await shot("d1-clue-act3-bolt-line", 0); }
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
res.fails = fails;
writeFileSync(join(outDir, `act3-log${tag}.txt`), out.join("\n") + "\n");
writeFileSync(join(outDir, `act3-results${tag}.json`), JSON.stringify(res, null, 1));

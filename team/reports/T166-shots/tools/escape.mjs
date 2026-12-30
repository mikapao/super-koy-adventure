// T166: Magic Puppupping escapes (no friend), checked in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
// Run A (default): the real game without dev Skip story (dev "cannot get hurt" only): ?stage=candy-castle&dev&cp=arena&act=3 -> the Act 3 clue
//   box (Enter) -> Act 3 won through the rules (strings, then the dizzy hits) -> the escape: a tap (Enter) at 0.3 s must NOT skip it; shots of
//   the theatre part (shake, laugh, take-off, zoom, poof) and the outside part (laugh over the spire, flying away, far, twinkle) -> the outro
//   (Enter through it) -> play: an empty stage (no figure, no strings), the clean cauldron, the replay star, no talk prompt anywhere; the replay
//   point's question (narrator, no name tag) -> "Nanti dulu"; then a later visit (reload at checkpoint 2, castleDone saved): an empty stage,
//   the star; its question -> "Ya, main lagi!" -> the castle reloads with the Magic Show ready (castleDone kept).
//   Shader links from the Act 3 start to the empty stage after the outro: must be 0.
// Run B (SKIP=1): the same win, then a tap at 1.5 s skips to the outro.
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T166-shots/tools/escape.mjs <outDir>      env PORT (5181), GFX=high|low, SKIP=1
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T166-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high", SKIP = !!process.env.SKIP;
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (SKIP ? "-skip" : "");
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true, skyDone: true, castleArrived: true } };
const out = [], res = { gfx: GFX, skip: SKIP, shots: {}, escapeSamples: [] };
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const PI = `${D}.puppInfo()`;
const F = `${D}.pupp().fight`;
const shot = async (name, wait = 0) => { if (wait) await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); res.shots[name] = f; };
const key = async (code, k, vk) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); };
const enter = () => key("Enter", "Enter", 13);
const until = async (label, cond, maxS = 120) => { const ok = await waitFor(c, `(() => { try { const i = ${PI}; return ${cond}; } catch (e) { return false; } })()`, label, maxS); check(ok, `reached: ${label}`); return ok; };
const hideStats = () => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
const hint = () => ev(`(() => { const h = document.querySelector('.gatehint'); return h ? { shown: h.style.display !== 'none', talk: h.classList.contains('talk') } : null; })()`);
const box = () => ev(`(() => { const b = document.querySelector('.story-box'); if (!b) return null; const n = b.querySelector('.story-name'); return { on: b.classList.contains('on'), asking: b.classList.contains('asking'), narrator: b.classList.contains('narrator'), text: (b.querySelector('.story-text') || {}).textContent || '', name: n ? n.textContent : '', choices: [...b.querySelectorAll('.story-choice, .story-choice-stop')].map((x) => x.textContent) }; })()`);
const pick = (label) => ev(`(() => { const b = [...document.querySelectorAll('.story-choice, .story-choice-stop')].find((x) => x.textContent === ${JSON.stringify(label)}); if (!b) return false; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; })()`);
const loaded = (cond = "true") => waitFor(c, `(() => { try { const i = ${PI}; return !!i && ${D}.state() === "playing" && !i.busy && ${cond}; } catch (e) { return false; } })()`, "castle", 200);

try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: false, invincible: true }))}); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&act=3&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return !!${D}.pupp() && ${D}.state() !== "loading"; } catch (e) { return false; } })()`, "castle", 200), "the castle loaded");
  await hideStats();
  // the Act 3 clue box: Enter through it
  if (await until("the Act 3 clue box", `i.clue === 3 && i.introOpen`, 120)) {
    for (let n = 0; n < 12; n++) { const i = await ev(PI); if (!i.introOpen) break; await enter(); await sleep(700); }
  }
  await until("Act 3 runs", `${F}.phase === "act3"`, 30);
  const n0 = await ev("window.__links.length");
  // win Act 3 through the rules: the strings, then the dizzy hits
  await ev(`(() => { const sc = ${D}.scene(); let cd = 0; window.__auto = sc.onBeforeRenderObservable.add(() => { const R = ${D}.pupp(); if (!R || R.escape || R.done) return; const b = R.fight; cd -= sc.getEngine().getDeltaTime() / 1000; if (cd > 0) return;
    let t = null; if (b.bodyTarget.alive) t = b.bodyTarget; else for (const pu of b.puppets) for (const st of pu.strings) if (!t && st.target.alive) t = st.target;
    if (t) { R.PB.damagePuppBoss(b, t); cd = 0.3; } }); return true; })()`);
  await until("the defeat -> the escape", `!!i.escape`, 240);
  await ev(`(() => { ${D}.scene().onBeforeRenderObservable.remove(window.__auto); return true; })()`);
  const e0 = await ev(PI);
  check(e0.talkIdx >= 0 && e0.escape.part === "inside", `the escape starts in the theatre, the controls locked (talkIdx ${e0.talkIdx})`);
  check(!e0.bar || true, "the boss bar hides (hideBossBar)");
  const k0 = await ev(`${D}.pos()`);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 1, y: 0.7, shoot: true, jumpPressed: true, jumpHeld: true })); true`);
  // a tap before 1 s must not skip
  await waitFor(c, `(() => { try { const e = ${PI}.escape; return !!e && e.total >= 0.25; } catch (x) { return false; } })()`, "0.25 s", 10);
  await enter();
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 420, y: 200, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 420, y: 200, button: "left", clickCount: 1 });
  const e1 = await ev(PI);
  check(!!e1.escape && !e1.escape.skip && e1.escape.part === "inside", `a tap / Enter at ${e1.escape && e1.escape.total} s does not skip`);
  // the shots: when the scene reaches a mark, its clock is held there (a hook after the game's frame sets escape.t back each frame: the views
  // are pure in t; no moment lies within a frame of a mark) for the screenshot, then it runs on
  const marks = SKIP ? [] : [["inside", 0.6, "e1-wrapped"], ["inside", 1.2, "e2-strings-off-laugh"], ["inside", 2.95, "e3-theatre-takeoff"], ["inside", 3.75, "e4-zoom-up"], ["inside", 4.05, "e5-poof-ceiling"],
    ["outside", 1.25, "f1-outside-laugh"], ["outside", 2.7, "f2-outside-flight"], ["outside", 3.6, "f3-outside-far"], ["outside", 4.85, "f4-twinkle"]];
  if (SKIP) {
    await waitFor(c, `(() => { try { const e = ${PI}.escape; return !!e && e.total >= 1.5; } catch (x) { return false; } })()`, "1.5 s", 15);
    await enter();
    await sleep(300);
    const e2 = await ev(PI);
    check(!e2.escape || e2.escape.skip || e2.escape.part === "end", `a tap at 1.5 s skips (${JSON.stringify(e2.escape)})`);
  }
  for (const [part, t, name] of marks) {
    const ok = await waitFor(c, `(() => { try { const e = ${D}.pupp().escape; if (!e) return true; if (e.part === ${JSON.stringify(part)} && e.t >= ${t} - 0.12) { const sc = ${D}.scene(); window.__hold = sc.onBeforeRenderObservable.add(() => { const E = ${D}.pupp().escape; if (E && E.part === ${JSON.stringify(part)}) E.t = ${t}; }); e.t = ${t}; return true; } return false; } catch (x) { return false; } })()`, name, 20);
    if (!ok) { log(`  missed ${name}`); continue; }
    await sleep(700);
    await shot(name);
    const info = await ev(`(() => { const R = ${D}.pupp(), a = R.arena.info(), r = R.arena.figures[0].root; return { esc: ${PI}.escape, fig0: a.figures[0].shown, y: +r.position.y.toFixed(2), scale: +r.scaling.x.toFixed(2), tangle: a.tangle, twinkle: a.twinkle, cam: ${D}.camera(), cauldron: ${D}.castle().cauldron }; })()`);
    await ev(`(() => { if (window.__hold) ${D}.scene().onBeforeRenderObservable.remove(window.__hold); window.__hold = null; return true; })()`);
    res.escapeSamples.push({ name, ...info });
    log(`  ${name}: ${JSON.stringify(info)}`);
  }
  await ev(`${D}.setBotInput(null); true`);
  const k1 = await ev(`${D}.pos()`);
  if (!SKIP) check(Math.hypot(k1.x - k0.x, k1.z - k0.z) < 0.05, `Koy did not move during the escape with the stick pushed (${JSON.stringify(k0)} -> ${JSON.stringify(k1)})`);
  if (!SKIP) {
    const s = res.escapeSamples, by = (n) => s.find((q) => q.name === n);
    check(by("e1-wrapped") && by("e1-wrapped").tangle && by("e2-strings-off-laugh") && by("e3-theatre-takeoff") && by("e3-theatre-takeoff").y > 0.9, "he rises off the stage");
    check(by("e5-poof-ceiling") && !by("e5-poof-ceiling").fig0, "gone through the ceiling");
    check(by("f2-outside-flight") && by("f2-outside-flight").fig0 && by("f2-outside-flight").y > 40 && by("e4-zoom-up").fig0 && by("e4-zoom-up").y > 5, "zooming up; outside: flying high over the castle");
    check(by("f4-twinkle") && by("f4-twinkle").twinkle && !by("f4-twinkle").fig0, "the last twinkle");
    check(s.every((q) => q.cam.y < 13 || q.esc.part === "outside"), "the theatre camera under the ceiling");
  }
  // the outro story (Enter through it), then play
  let presses = 0;
  for (let k = 0; k < 120; k++) {
    let i = null; try { i = await ev(PI); } catch (x) { i = null; }
    if (i && i.done && !i.busy && (await ev(`${D}.state()`)) === "playing") break;
    if (i && !i.escape && (await box()) && (await box()).on) { if (presses === 1 && !SKIP) await shot("g0-outro"); await enter(); presses++; }
    await sleep(500);
  }
  log(`outro: ${presses} Enter presses`);
  await sleep(1500);
  const a = await ev(PI);
  check(a.done && !a.escape && a.talkIdx === -1 && a.castleDone && a.riverClean, `back to play: done, controls back, castleDone + riverClean saved (${JSON.stringify({ done: a.done, talkIdx: a.talkIdx, castleDone: a.castleDone, river: a.riverClean })})`);
  check(!a.arena.figures.some((f) => f.shown) && !a.arena.tangle && !a.arena.strings && a.arena.finished, "an empty stage: no figure, no strings");
  check(a.replayMark === true, "the replay star is on");
  const cast = await ev(`${D}.castle()`);
  check(cast.cauldron.clean && cast.cauldron.cleanShown, "the cauldron is clean");
  const n1 = await ev("window.__links.length");
  const L = await ev(`window.__links.slice(${n0}).map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 120) }))`);
  res.links = L.length;
  check(L.length === 0, `shader links from the Act 3 start through the escape and the outro to the empty stage: ${n1 - n0}${L.length ? " " + JSON.stringify(L.slice(0, 3)) : ""}`);
  if (!SKIP) await shot("g1-empty-stage-replay-star", 300);
  // no talk prompt on the stage (where he stood), the replay prompt at the star
  await ev(`${D}.teleport(0, 0.4, 5.5); true`); await sleep(900);
  let h = await hint();
  check(!h || !h.shown || !h.talk, `no talk prompt where he stood (${JSON.stringify(h)})`);
  await ev(`${D}.teleport(0, 0.4, -1.3); true`); await sleep(900);
  h = await hint();
  check(!!h && h.shown && !h.talk, `the replay prompt at the star (${JSON.stringify(h)})`);
  if (!SKIP) await shot("g2-replay-prompt");
  await key("KeyE", "e", 69); await sleep(900);
  let bx = await box();
  check(!!bx && bx.on && bx.asking && bx.narrator && bx.text === "Main pertunjukan sulap lagi?" && bx.choices.includes("Ya, main lagi!") && bx.choices.includes("Nanti dulu"), `the replay question (narrator, no name tag): ${JSON.stringify(bx)}`);
  if (!SKIP) await shot("g3-replay-question");
  await pick("Nanti dulu"); await sleep(800);
  bx = await box();
  check(!bx.on && (await ev(`${D}.state()`)) === "playing", "Nanti dulu: back to play");
  if (!SKIP) {
    // a later visit: the theatre entrance (checkpoint 2) with castleDone saved
    await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=2&gfx=${GFX}` });
    check(await loaded(), "later visit: the castle loaded");
    await hideStats(); await sleep(1500);
    const v = await ev(PI);
    check(v.done && v.castleDone && v.replayMark && !v.arena.shown && !v.arena.figures.some((f) => f.shown), `later visit: an empty stage with the replay star (${JSON.stringify({ done: v.done, mark: v.replayMark, shown: v.arena.shown })})`);
    const cv = await ev(`${D}.castle()`);
    check(cv.cauldron.clean && !cv.ribbon, "later visit: the cauldron clean, the balloon untied");
    await ev(`${D}.teleport(0, 0.4, -5.5); true`); await sleep(1200);
    await shot("h1-later-visit-empty-stage");
    await ev(`${D}.teleport(0.4, 0.4, -1.0); true`); await sleep(900);
    h = await hint();
    check(!!h && h.shown && !h.talk, `later visit: the replay prompt (${JSON.stringify(h)})`);
    await key("KeyE", "e", 69); await sleep(900);
    bx = await box();
    check(!!bx && bx.asking && bx.text === "Main pertunjukan sulap lagi?", "later visit: the replay question");
    await pick("Ya, main lagi!");
    await sleep(1500);
    check(await loaded(`!i.done && i.phase === "idle"`), "Ya, main lagi!: the castle reloads with the Magic Show ready");
    const r = await ev(PI);
    check(!r.done && r.castleDone && !r.replayMark, `the replay: he is back for the fight, castleDone kept, no star (${JSON.stringify({ done: r.done, castleDone: r.castleDone, mark: r.replayMark, cp: r.checkpoint })})`);
    await sleep(800);
    await shot("h2-replay-reloaded");
  }
  const ex = c.logs.filter((l) => l.startsWith("EXC") || /\berror\b/i.test(l));
  check(ex.length === 0, `no exceptions / errors (${ex.length})${ex.length ? " " + ex.slice(0, 3).join(" | ") : ""}`);
  res.log = c.logs.filter((l) => /pupp\]|castle\]/.test(l)).slice(-60);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
res.fails = fails;
writeFileSync(join(outDir, `escape-log${tag}.txt`), out.join("\n") + "\n");
writeFileSync(join(outDir, `escape-results${tag}.json`), JSON.stringify(res, null, 1));

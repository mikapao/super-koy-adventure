// T162: the ?puppdemo preview's shots and checks in ONE headless Chrome run (844 x 390 @2x, the phone size) on the dev server :5181 (never 5180).
//   CHROME=... TMPDIR=/tmp/ska [PHONE=1] node team/reports/T162-shots/tools/shoot.mjs [outDir]
// ?stage=candy-castle&stats&dev&cp=arena&puppdemo: the scripted bot plays the whole Magic Show (acts 1-3) to "defeated". A page-side hook stops
// the fight (and the visuals) on the frame a condition is met, the tool takes the shot (the fight-like zone camera behind / above Koy, or a close
// camera), then lets it run on. Also: draw calls / triangles, the shadow-tell check in every Act 1 round, the shader links after the warm-up (0).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor, camHook, camFree } from "../../T145-shots/tools/cdp.mjs";
const outDir = process.argv[2] || "team/reports/T162-shots", PORT = Number(process.env.PORT || 5181);
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const out = [], nums = {};
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const shot = async (name, wait = 250) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); };
const statsVis = (on) => ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = ${on ? "''" : "'hidden'"}; return true; })()`);
const statsText = `[...document.querySelectorAll('div')].filter(d=>/^(fps|draw calls)/.test(d.textContent)).map(d=>d.textContent).join('|')`;
const parse = (t) => ({ fps: +(t.match(/fps (\d+)/) || [0, 0])[1], dc: +(t.match(/draw calls (\d+)/) || [0, 0])[1], tris: +(t.match(/triangles (\d+)/) || [0, 0])[1] });
const numbers = async (where) => { await statsVis(true); const q = []; for (let k = 0; k < 5; k++) { q.push(parse(await ev(statsText))); await sleep(300); } await statsVis(false); const r = { fps: Math.min(...q.map((v) => v.fps)), dc: Math.max(...q.map((v) => v.dc)), tris: Math.max(...q.map((v) => v.tris)) }; nums[where] = r; log(`numbers ${where}: ${JSON.stringify(r)}`); return r; };
const PD = `${D}.puppDemo()`;
// stop on the frame pred(Dm, b, a) is true (runs after the game's own frame update: the render shows that state)
const ARM = `window.__arm = (src) => { const sc = ${D}.scene(); window.__stopped = false; const P = new Function("Dm", "b", "a", "return (" + src + ");");
  if (window.__armObs) sc.onBeforeRenderObservable.remove(window.__armObs);
  window.__armObs = sc.onBeforeRenderObservable.add(() => { const Dm = ${PD}; if (!Dm) return; let ok = false; try { ok = P(Dm, Dm.fight, Dm.arena); } catch (e) { ok = false; }
    if (ok) { Dm.freeze = true; Dm.still = true; window.__stopped = true; sc.onBeforeRenderObservable.remove(window.__armObs); window.__armObs = null; } }); return true; }`;
async function stopAt(label, pred, maxS = 150) {
  await ev(`${PD}.freeze = false; ${PD}.still = false; true`);
  await ev(`window.__arm(${JSON.stringify(pred)})`);
  const ok = await waitFor(c, "window.__stopped === true", label, maxS);
  check(ok, `reached: ${label}`);
  return ok;
}
const settle = async (ms) => { await ev(`${PD}.still = false; true`); await sleep(ms); await ev(`${PD}.still = true; true`); };
const go = () => ev(`${PD}.freeze = false; ${PD}.still = false; true`);
const fight = () => ev(`(() => { const b = ${PD}.fight; return { phase: b.phase, act: b.act, round: b.round, step: b.step, her: b.her, figs: b.figures.map((f) => ({ real: f.real, shown: f.shown, active: f.active, x: f.x, z: f.z })) }; })()`);
const info = () => ev(`${PD}.arena.info()`);
try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert: { keys: [true, true, true, true, true], done: [true, true, true, true, true], introSeen: true, story: 5, skyDone: true, castleDoor: true } })); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&stats&dev&cp=arena&puppdemo` });
  await sleep(800);
  check(await waitFor(c, `(() => { try { return ${D}.state() === "playing" && !!${PD} && !${D}.dessert().busy; } catch (e) { return false; } })()`, "castle + puppdemo ready", 90), "the theatre loads with ?puppdemo");
  const links0 = await ev("window.__links.length");
  await ev(ARM);
  await ev(`${PD}.startIn = 1e9; ${PD}.speed = 3; true`); // hold the start: first the theatre before the show
  await statsVis(false);
  let inf = await info();
  check(inf.shown === false && inf.audience > 80 && inf.steam === true, `before the show: hidden fight, ${inf.audience} audience puppets, steam ${inf.steam}`);
  check(JSON.stringify(inf.materials) === JSON.stringify(["pupp-show-glow", "pupp-show-candy", "pupp-show-zone", "pupp-show-shadow", "matPuppupping", "matPuppuppingOrb", "bear-dizzy-star"]), `materials ${inf.materials.join(", ")}`);
  await ev(camHook(0, 3.2, -4.5, 0, 0.8, -15.5)); await shot("e1-audience", 900);
  await ev(camHook(4.2, 3.4, 2.2, 8, 2.2, 6.9)); await shot("d0-cauldron-polluted", 600);
  await ev(camFree);
  await ev(`${PD}.startIn = 0.2; true`);
  // ---- Act 1 ----
  const tells = [];
  for (const round of [1, 2, 3]) {
    if (round === 1) {
      await stopAt("act 1 shuffle (mid swap)", `b.phase === "act1" && b.step === "shuffle" && b.swap.active && b.swap.t > b.swap.time * 0.45`);
      await shot("a1-shuffle", 400);
    }
    await stopAt(`act 1 round ${round} pose`, `b.phase === "act1" && b.round === ${round} && b.step === "pose" && b.t > 0.35`);
    const f = await fight(); inf = await info();
    const real = f.figs.findIndex((x) => x.real), sh = inf.shadows[0], shownCopies = inf.figures.filter((x, i) => i > 0 && x.shown);
    const under = Math.hypot(sh.x - f.figs[real].x, sh.z - f.figs[real].z) < 0.01, clear = shownCopies.every((x) => Math.hypot(x.x - sh.x, x.z - sh.z) > sh.r);
    tells.push({ round, figures: 1 + shownCopies.length, under, clear });
    check(under && clear && shownCopies.length === (round === 3 ? 3 : 2), `round ${round}: the blob (r ${sh.r}) under the real figure only (${1 + shownCopies.length} figures)`);
    await shot(`a2-pose-tell-r${round}`, 400);
    if (round === 1) {
      await numbers("act 1 pose (3 figures)");
      await ev(camHook(0, 2.6, -3.2, 0, 0.9, 2.4)); await shot("a2c-pose-tell-close", 500); await ev(camFree);
      await stopAt("a popped copy", `b.figures.some((f) => f.popped)`); await settle(380); await shot("a3-popped-copy", 200);
      await stopAt("act 1 dizzy", `b.phase === "act1" && b.step === "dizzy" && b.t > 0.7`); await shot("a4-dizzy-stars", 300);
      const h = (await fight()).her;
      await ev(camHook(h.x + 1.2, 2.9, h.z - 3.6, h.x, 2.0, h.z)); await shot("a4c-dizzy-stars-close", 500); await ev(camFree);
    }
    if (round === 3) await numbers("act 1 pose (4 figures)");
  }
  // ---- Act 2 (in the order it happens: rally 1 throw / ball / return / dizzy, rally 2 starts with a sour ball, then the bats) ----
  await stopAt("act 2 throw wind-up", `b.phase === "act2" && b.step === "windup" && b.t > 0.75`) && await shot("b1-throw", 300);
  await ev(camHook(2.5, 2.8, -1.5, 0, 2.6, 3.5)); await shot("b1c-throw-close", 500); await ev(camFree);
  await stopAt("moon ball in flight", `b.phase === "act2" && b.step === "ball" && b.ball.dir === "in" && b.ball.s > 0.2`) && await shot("b2-moon-ball", 300);
  await stopAt("moon ball returned", `b.phase === "act2" && b.ball.active && b.ball.dir === "out" && b.ball.s > 0.25`) && await shot("b3-return", 300);
  await stopAt("act 2 dizzy (sunk)", `b.phase === "act2" && b.step === "dizzy" && b.t > 1.2`) && await shot("b6-dizzy-act2", 300);
  await stopAt("sour ball and its zone", `b.phase === "act2" && b.step === "sour" && !b.sour.landed && b.sour.t > 1.0`) && await shot("b5-sour-ball", 300);
  await stopAt("she bats it back", `b.phase === "act2" && b.her.anim === "bat" && b.ball.active && b.ball.s > 0.08`) && await shot("b4-bat", 300);
  // ---- Act 3 (first cut ~2 s, a stomp ~9 s, a puppet seated ~10.5 s, tangled ~11 s) ----
  await ev(`${PD}.speed = 2; true`);
  await stopAt("act 3 puppets with strings", `b.phase === "act3" && b.step === "show" && b.t > 1.0`) && await shot("c1-puppets-strings", 400);
  await numbers("act 3 show (3 puppets, 6 strings)");
  await ev(camHook(-1.5, 4.2, -9.5, 0, 1.6, 2)); await shot("c1w-puppets-wide", 500); await ev(camFree);
  await stopAt("a string snapping", `b.puppets.some((pu) => pu.strings.some((s) => s.left <= 0))`) && (await settle(150), await shot("c3-string-snap", 200));
  await stopAt("a stomp zone", `b.stomp.active && b.stomp.state === "windup" && b.stomp.t > 1.0`) && await shot("c2-stomp-zone", 300);
  if (await stopAt("a puppet seated", `b.puppets.some((pu) => pu.state === "seated" && pu.t > 0.5)`)) {
    const seat = await ev(`(() => { const pu = ${PD}.fight.puppets.find((p) => p.state === "seated"); return { x: pu.x, z: pu.z }; })()`);
    await ev(camHook(seat.x * 0.7, 3.4, seat.z + 6.5, seat.x, 1.3, seat.z)); await shot("c4-puppet-seated", 600); await ev(camFree);
  }
  await stopAt("the tangle", `b.phase === "act3" && b.step === "tangled" && b.t > 0.9`) && await shot("c5-tangle", 300);
  await ev(camHook(0, 2.4, 1.2, 0, 1.0, 5.5)); await shot("c5c-tangle-close", 500); await ev(camFree);
  await stopAt("act 3 dizzy (stars + loops)", `b.phase === "act3" && b.step === "dizzy" && b.t > 0.6`);
  await ev(camHook(0.8, 2.6, 1.4, 0, 1.4, 5.5)); await shot("c6-dizzy-tangled-close", 500); await ev(camFree);
  await stopAt("defeated", `b.phase === "defeated"`); await go(); await sleep(4500);
  inf = await info();
  const cast = await ev(`${D}.castle()`);
  check(inf.clean && cast.cauldron.clean === true && cast.cauldron.cleanShown === true, `the cauldron clean after the defeat (arena ${inf.clean}, castle ${JSON.stringify(cast.cauldron)})`);
  check(!inf.ball && !inf.sour && !inf.zones && !inf.strings && !inf.tangle, "no fight pieces left after the defeat");
  await shot("d2-defeated-friendly", 200);
  await ev(camHook(4.2, 3.4, 2.2, 8, 2.2, 6.9)); await shot("d1-cauldron-clean", 700); await ev(camFree);
  const results = await ev(`${PD}.results.slice()`), events = await ev(`${PD}.events.map((e) => e.type)`);
  log(`results ${JSON.stringify(results.reduce((m, r) => ((m[r] = (m[r] || 0) + 1), m), {}))}`);
  check(events.includes("defeated") && !events.includes("restart"), "the demo ran to defeated (no restart)");
  const links = await ev(`window.__links.slice(${links0}).map((l) => (l.defs || "").slice(0, 160))`);
  check(links.length === 0, `shader links after the warm-up through the whole demo: ${links.length}`);
  for (const l of links) log("  link " + l);
  const errs = c.logs.filter((l) => /EXC|error/i.test(l));
  check(errs.length === 0, `page errors: ${errs.length}`);
  for (const e of errs.slice(0, 8)) log("  " + e);
  log(`tells ${JSON.stringify(tells)}`);
} catch (e) { fails++; log("FAIL exception " + (e && e.stack || e)); }
finally {
  writeFileSync(join(outDir, "results.json"), JSON.stringify({ fails, nums, out }, null, 1));
  log(`${fails} fail(s)`);
  c.close();
  setTimeout(() => process.exit(fails ? 1 : 0), 900);
}

// T165: the clue box before each act, checked in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone).
// The real game WITHOUT dev Skip story (dev "cannot get hurt" only): ?stage=candy-castle&dev&cp=arena -> the boss story (Enter through it)
// -> the Act 1 clue box: for 3 s the stick is pushed and the shoot button held: the fight must not move (phase pause, its clock, her), Koy
// must not move; shot; Enter through it -> Act 1 begins after the lead-in. Acts 1 and 2 are won through the rules (damagePuppBoss); the Act 2
// and Act 3 boxes are checked the same way. Shader links from after the warm-up: must be 0.
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T165-shots/tools/clue.mjs <outDir>      env PORT (5181), GFX=high|low
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T165-shots/after", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = GFX === "low" ? "-low" : "";
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true, skyDone: true, castleArrived: true } };
const out = [], res = { gfx: GFX, shots: {}, boxes: [] };
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const PI = `${D}.puppInfo()`;
const F = `${D}.pupp().fight`;
const shot = async (name, wait = 200) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); res.shots[name] = f; };
const enter = async () => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, code: "Enter", key: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }); };
const until = async (label, cond, maxS = 120) => { const ok = await waitFor(c, `(() => { try { const b = ${F}; const i = ${PI}; return ${cond}; } catch (e) { return false; } })()`, label, maxS); check(ok, `reached: ${label}`); return ok; };
const dmg = (expr) => ev(`(() => { const R = ${D}.pupp(); return R.PB.damagePuppBoss(R.fight, ${expr}); })()`);
const winDizzy = async () => { for (let k = 0; k < 5; k++) { await dmg(`R.fight.bodyTarget`); await sleep(120); } };
const snap = () => ev(`(() => { const b = ${F}, i = ${PI};
  return { phase: b.phase, act: b.act, round: b.round, step: b.step, time: +b.time.toFixed(4), her: JSON.stringify(b.her), zones: b.zones.length, clue: i.clue, introOpen: i.introOpen, hearts: i.hearts,
    talk: ${D}.talkIndex(), box: !!document.querySelector(".story-box.on") }; })()`);
const koy = () => ev(`(() => { const p = ${D}.pos(); return { x: +p.x.toFixed(3), z: +p.z.toFixed(3) }; })()`);
// a box: open -> 3 s of pushing the stick + holding shoot -> nothing moves -> shot -> Enter through it -> the act begins after the lead-in
async function box(act, name) {
  if (!(await until(`the Act ${act} clue box`, `i.clue === ${act} && i.introOpen`, 150))) return;
  await sleep(600);
  const s0 = await snap(), k0 = await koy();
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 1, y: 0.6, shoot: true, jumpPressed: true, jumpHeld: true })); true`);
  await sleep(3000);
  const s1 = await snap(), k1 = await koy();
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0, shoot: false, jumpPressed: false, jumpHeld: false })); true`);
  log(`box ${act}: before ${JSON.stringify(s0)} koy ${JSON.stringify(k0)}; after 3 s ${JSON.stringify(s1)} koy ${JSON.stringify(k1)}`);
  check(s0.phase === "pause" && s1.phase === "pause" && s0.time === s1.time && s0.her === s1.her && s0.step === s1.step && s1.zones === 0, `Act ${act} box: the fight holds (phase ${s1.phase}, clock ${s0.time} -> ${s1.time})`);
  check(!!k0 && !!k1 && Math.hypot(k1.x - k0.x, k1.z - k0.z) < 0.02, `Act ${act} box: Koy stands still with the stick pushed (${JSON.stringify(k0)} -> ${JSON.stringify(k1)})`);
  check(s1.talk >= 0 && s1.box, `Act ${act} box: the dialog box is on (talkIndex ${s1.talk}, box ${s1.box})`);
  await shot(name, 0);
  let n = 0;
  for (; n < 12; n++) { const s = await snap(); if (!s.introOpen) break; await enter(); await sleep(700); }
  const t0 = Date.now();
  const s2 = await snap();
  check(!s2.introOpen && s2.clue === 0, `Act ${act} box closed after ${n} Enter presses`);
  const ok = await waitFor(c, `(() => { try { return ${F}.phase === "act${act}"; } catch (e) { return false; } })()`, `act ${act}`, 20);
  check(ok, `Act ${act} began ${((Date.now() - t0) / 1000).toFixed(1)} s (real time) after the box closed`);
  res.boxes.push({ act, presses: n, s0, s1, k0, k1 });
}

try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: false, invincible: true }))}); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return !!${D}.pupp() && ${D}.state() !== "loading"; } catch (e) { return false; } })()`, "castle", 200), "the castle loaded");
  await ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
  // the boss story (story.play over black): Enter through it until the Act 1 box opens
  let presses = 0;
  for (let k = 0; k < 150; k++) {
    let i = null; try { i = await ev(`${PI}`); } catch (e) { i = null; }
    if (i && i.clue === 1) break;
    if (i && i.storyDone) { await enter(); presses++; }
    await sleep(500);
  }
  log(`boss story: ${presses} Enter presses`);
  const n0 = await ev("window.__links.length"); // (from the Act 1 box on: after the warm-up and the story)
  await box(1, "d1-clue-act1");
  await until("Act 1 round 1 pose", `b.phase === "act1" && b.step === "pose"`, 90);
  for (let r = 1; r <= 3; r++) {
    await until(`round ${r} pose`, `b.phase === "act1" && b.round === ${r} && b.step === "pose"`, 90);
    await dmg(`R.fight.figures[0].target`); await winDizzy();
  }
  const tDone = await ev(`(() => { const b = ${F}; return b.phase === "pause" ? +b.time.toFixed(2) : -1; })()`);
  log(`Act 1 done (pause clock ${tDone} s)`);
  await box(2, "d2-clue-act2");
  await ev(`(() => { const sc = ${D}.scene(); let cd = 0; window.__auto = sc.onBeforeRenderObservable.add(() => { const R = ${D}.pupp(); if (!R) return; const b = R.fight; cd -= sc.getEngine().getDeltaTime() / 1000; if (cd > 0) return;
    let t = null; if (b.bodyTarget.alive) t = b.bodyTarget; else if (b.ballTarget.alive && b.ball.s > 0.5) t = b.ballTarget;
    if (t) { R.PB.damagePuppBoss(b, t); cd = 0.35; } }); return true; })()`);
  await box(3, "d3-clue-act3");
  await sleep(1500);
  await shot("d4-act3-after-box", 0);
  const n1 = await ev("window.__links.length");
  const L = await ev(`window.__links.slice(${n0}).map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 120) }))`);
  res.links = L.length;
  check(L.length === 0, `shader links from the Act 1 box to Act 3 (boxes, acts 1-2, the gloomy theatre): ${n1 - n0}${L.length ? " " + JSON.stringify(L.slice(0, 2)) : ""}`);
  const ex = c.logs.filter((l) => l.startsWith("EXC") || /\berror\b/i.test(l));
  check(ex.length === 0, `no exceptions / errors (${ex.length})${ex.length ? " " + ex.slice(0, 3).join(" | ") : ""}`);
  res.log = c.logs.filter((l) => /pupp\]/.test(l)).slice(-60);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
res.fails = fails;
writeFileSync(join(outDir, `clue-log${tag}.txt`), out.join("\n") + "\n");
writeFileSync(join(outDir, `clue-results${tag}.json`), JSON.stringify(res, null, 1));

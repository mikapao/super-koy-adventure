// T164: Act 1 harder (mirror copies, "follow her" round 3, a wrong pick reshuffles, the posing figures' star bolts) in headless Chrome
// (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's phone). The real game: ?stage=candy-castle&dev&cp=arena (no story, dev
// "cannot get hurt" so Koy can stand in a red zone for the shots), the fight camera; the picks are made through the rules
// (debug.pupp().PB.damagePuppBoss), Koy stands still at the stage front. After Act 1 a page loop plays acts 2-3 to the end.
// Shader links are counted from after the load's warm-up to the defeat: must be 0.
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T164-shots/tools/drive.mjs [outDir]      env PORT (5181), GFX=high|low, PHONE=1
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T164-shots", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = (GFX === "low" ? "-low" : "") + (process.env.PHONE ? "-phone" : "");
const KEYP = "superKoyAdventure.progress", DEVK = "superKoyAdventure.dev";
const ALL = [true, true, true, true, true];
const SAVE = { unlocked: ["forest", "snow", "candy"], cleared: ["forest", "snow"], dessert: { keys: ALL, done: ALL, introSeen: true, story: 5, castleDoor: true, skyDone: true, castleArrived: true } };
const out = [], res = { gfx: GFX, shots: {}, timeline: [] };
let fails = 0;
const log = (s) => { out.push(s); console.log(s); };
const check = (ok, what) => { if (!ok) fails++; log(`${ok ? "OK  " : "FAIL"} ${what}`); };
const c = await openChrome(outDir);
const { send, ev, sleep } = c;
const PI = `${D}.puppInfo()`;
const F = `${D}.pupp().fight`;
const info = () => ev(`(() => { const b = ${F}; const i = ${PI}; return { phase: b.phase, act: b.act, round: b.round, step: b.step, tell: b.tell, reshuffles: b.reshuffles, star: b.star.phase, starI: b.star.i, hearts: i.hearts, figures: i.arena.figures, shadows: i.arena.shadows.slice(0, 1).concat(i.arena.shadows.slice(4)), zones: b.zones.map((z) => z.source) }; })()`);
const shot = async (name, wait = 200) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); res.shots[name] = f; res.timeline.push({ name, ...(await info()) }); };
const until = async (label, cond, maxS = 120) => { const ok = await waitFor(c, `(() => { try { const b = ${F}; return ${cond}; } catch (e) { return false; } })()`, label, maxS); check(ok, `reached: ${label}`); return ok; };
const dmg = (expr) => ev(`(() => { const R = ${D}.pupp(); return R.PB.damagePuppBoss(R.fight, ${expr}); })()`);
const winDizzy = async () => { for (let k = 0; k < 5; k++) { await dmg(`R.fight.bodyTarget`); await sleep(120); } };
// a crop of the live frame round two figures (feet to over the head), at 2x more pixels
const cropFigures = async (name, ia, ib) => {
  const box = await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor, M = sc.getTransformMatrix(), vp = cam.viewport.toGlobal(844, 390), I = M.constructor.Identity();
    const b = ${F}, g = b.def.groundY; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const i of [${ia}, ${ib}]) { const f = b.figures[i]; for (const dx of [-0.8, 0.8]) for (const dy of [-0.1, 2.5]) { const p = V.Project(new V(f.x + dx, g + dy, f.z), I, M, vp); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } }
    return { x: Math.max(0, x0 - 10), y: Math.max(0, y0 - 10), w: Math.min(844, x1 + 10) - Math.max(0, x0 - 10), h: Math.min(390, y1 + 10) - Math.max(0, y0 - 10) }; })()`);
  const r = await send("Page.captureScreenshot", { format: "png", clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 2 } });
  const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`crop ${f} ${JSON.stringify(box)}`); res.shots[name] = f;
};
// the nearest shown copy to the real one (for the crops / close-ups)
const nearCopy = () => ev(`(() => { const b = ${F}, r = b.figures[0]; let best = -1, bd = 1e9; for (const f of b.figures) if (!f.real && f.active && f.shown && !f.popped) { const d = Math.hypot(f.x - r.x, f.z - r.z); if (d < bd) { bd = d; best = f.i; } } return best; })()`);

try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: true, invincible: true }))}); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return ${PI}.fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "dev &cp=arena: the fight runs");
  const n0 = await ev("window.__links.length");
  await ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0, shoot: false })); true`);
  // ---- round 1: mirror copies ----
  await until("round 1 pose", `b.phase === "act1" && b.round === 1 && b.step === "pose" && b.t > 0.6`);
  let i1 = await info();
  check(i1.tell === "mirror" && i1.figures[0].mirror === false && i1.figures.slice(1, 3).every((f) => f.mirror), `round 1: copies drawn mirrored, the real one not (${JSON.stringify(i1.figures.map((f) => f.mirror))})`);
  check(i1.shadows.filter((s, k) => k === 0 || k <= 2).every((s) => Math.abs(s.r - i1.shadows[0].r) < 1e-3), `the same blob under every figure (${JSON.stringify(i1.shadows)})`);
  await shot("a1-r1-pose-mirror", 50);
  const nc = await nearCopy();
  await cropFigures("a1c-r1-mirror-crop", 0, nc);
  // a close camera in front of the real one and her nearest copy (who holds the wand in which hand, where the bangs start)
  const pair = await ev(`(() => { const b = ${F}, a = b.figures[0], q = b.figures[${nc}]; return { ax: a.x, az: a.z, qx: q.x, qz: q.z }; })()`);
  const mx = (pair.ax + pair.qx) / 2, mz = (pair.az + pair.qz) / 2;
  await ev(camHook(mx, 1.9, mz - 5.2, mx, 1.2, mz)); await sleep(1200);
  await shot("a1d-r1-mirror-close", 50);
  await ev(camFree); await sleep(600);
  // ---- the star bolts (section 6) ----
  await until("star wind-up", `b.star.phase === "windup" && b.star.t > 0.7`, 30);
  i1 = await info();
  check(i1.zones.length === 1 && i1.zones[0] === "star", `a star red zone round Koy during the wind-up (shooter figure ${i1.starI})`);
  await shot("a2-r1-star-windup", 0);
  await until("star in flight", `b.star.phase === "fly" && b.star.t > 0.45`, 10);
  await shot("a3-r1-star-flight", 0);
  await until("star landed", `!b.star.active || b.star.phase === "linger"`, 10);
  // ---- a wrong pick -> pop -> reshuffle ----
  await until("pose (no bolt)", `b.step === "pose" && !b.star.active`, 20);
  const copy = await ev(`(() => { const b = ${F}; const f = b.figures.find((x) => !x.real && x.target.alive); return f ? f.i : -1; })()`);
  check((await dmg(`R.fight.figures[${copy}].target`)) === "popped", `a copy shot (figure ${copy}): popped`);
  await shot("a4-wrong-pop", 180);
  check((await info()).step === "wrong" && (await dmg(`R.fight.figures[0].target`)) === "ignored", "the calm pause: shots ignored");
  await until("regroup", `b.step === "regroup" && b.t > 0.3`, 10);
  await shot("a5-regroup", 0);
  await until("reshuffle", `b.step === "shuffle" && b.swap.active && b.swap.t > 0.4`, 10);
  await shot("a6-reshuffle", 0);
  await until("pose again", `b.step === "pose" && b.t > 0.3`, 40);
  check((await info()).reshuffles === 1, "one reshuffle");
  check((await dmg(`R.fight.figures[0].target`)) === "dizzy", "the real one shot: dizzy");
  await winDizzy();
  // ---- round 2 ----
  await until("round 2 pose", `b.phase === "act1" && b.round === 2 && b.step === "pose" && b.t > 0.6`, 90);
  const i2 = await info();
  check(i2.tell === "mirror" && i2.figures.slice(1, 3).every((f) => f.mirror), "round 2: mirror copies");
  await shot("b1-r2-pose-mirror", 0);
  await dmg(`R.fight.figures[0].target`); await winDizzy();
  // ---- round 3: follow her ----
  await until("round 3 reveal (bow)", `b.phase === "act1" && b.round === 3 && b.step === "reveal" && b.t > 0.75`, 30);
  await shot("c1-r3-reveal-bow", 0);
  await until("round 3 split", `b.round === 3 && b.step === "split" && b.t > 0.9`, 10);
  await shot("c2-r3-split", 0);
  await until("round 3 pose", `b.round === 3 && b.step === "pose" && b.t > 0.6`, 60);
  const i3 = await info();
  check(i3.tell === "follow" && i3.figures.every((f) => !f.mirror), "round 3: exact copies (none mirrored)");
  await shot("c3-r3-pose", 0);
  const copy3 = await ev(`(() => { const b = ${F}; const f = b.figures.find((x) => !x.real && x.target.alive); return f ? f.i : -1; })()`);
  await dmg(`R.fight.figures[${copy3}].target`);
  await until("round 3 reveal again", `b.step === "reveal" && b.reshuffles === 1 && b.t > 0.75`, 15);
  await shot("c4-r3-reveal-again", 0);
  await until("round 3 pose again", `b.step === "pose" && b.reshuffles === 1`, 60);
  await dmg(`R.fight.figures[0].target`); await winDizzy();
  // ---- acts 2-3 by a page loop (moon balls back, body hits, strings) ----
  await ev(`(() => { const sc = ${D}.scene(); let cd = 0; window.__auto = sc.onBeforeRenderObservable.add(() => { const R = ${D}.pupp(); if (!R) return; const b = R.fight; cd -= sc.getEngine().getDeltaTime() / 1000; if (cd > 0) return;
    let t = null; if (b.bodyTarget.alive) t = b.bodyTarget; else if (b.ballTarget.alive && b.ball.s > 0.35) t = b.ballTarget; else if (b.phase === "act3") t = b.targets.find((x) => x.kind === "puppet" && x.alive) || null;
    if (t) { R.PB.damagePuppBoss(b, t); cd = 0.35; } }); return true; })()`);
  await until("act 2", `b.phase === "act2"`, 60);
  await until("defeated", `b.phase === "defeated"`, 400);
  const n1 = await ev("window.__links.length");
  const L = await ev(`window.__links.slice(${n0}).map((l) => ({ frame: l.frame, defs: (l.defs || '').slice(0, 120) }))`);
  res.links = L.length;
  check(L.length === 0, `shader links in the fight after the warm-up: ${n1 - n0}${L.length ? " " + JSON.stringify(L.slice(0, 2)) : ""}`);
  const ex = c.logs.filter((l) => l.startsWith("EXC") || /\berror\b/i.test(l));
  check(ex.length === 0, `no exceptions / errors (${ex.length})${ex.length ? " " + ex.slice(0, 3).join(" | ") : ""}`);
} catch (e) { log("ERROR " + (e.stack || e)); fails++; } finally { c.close(); }
log(fails ? `${fails} CHECK(S) FAILED` : "ALL CHECKS PASSED");
res.fails = fails;
writeFileSync(join(outDir, `drive-log${tag}.txt`), out.join("\n") + "\n");
writeFileSync(join(outDir, `drive-results${tag}.json`), JSON.stringify(res, null, 1));

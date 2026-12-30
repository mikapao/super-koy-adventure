// T165: the gloomier theatre + the faster star bolts, shot in headless Chrome (844 x 390 @2x) on the dev server :5181 (never 5180 = the owner's
// phone). The real game: ?stage=candy-castle&dev&cp=arena (dev Skip story: no boss story, no clue boxes; dev "cannot get hurt" so Koy can stand
// in a red zone for the shots), the fight camera; picks / hits through the rules (debug.pupp().PB.damagePuppBoss), Koy stands still at the
// stage front. Wide shots of the room (fixed cameras), then every act with the fight camera. The star bolt's flight is timed in the page (game
// clock: the engine's frame times). Shader links are counted from after the load's warm-up to the defeat: must be 0.
//   CHROME=... TMPDIR=/tmp/ska node team/reports/T165-shots/tools/drive.mjs <outDir>      env PORT (5181), GFX=high|low
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome, D, waitFor, camHook, camFree } from "./cdp.mjs";
const outDir = process.argv[2] || "team/reports/T165-shots/after", PORT = Number(process.env.PORT || 5181), GFX = process.env.GFX || "high";
if (PORT === 5180) throw new Error("5180 is the owner's phone server: use 5181");
mkdirSync(outDir, { recursive: true });
const tag = GFX === "low" ? "-low" : "";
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
const info = () => ev(`(() => { const b = ${F}; return { phase: b.phase, act: b.act, round: b.round, step: b.step, star: b.star.phase, zones: b.zones.map((z) => z.source) }; })()`);
const shot = async (name, wait = 200) => { await sleep(wait); const r = await send("Page.captureScreenshot", { format: "png" }); const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`shot ${f}`); res.shots[name] = f; res.timeline.push({ name, ...(await info()) }); };
const until = async (label, cond, maxS = 120) => { const ok = await waitFor(c, `(() => { try { const b = ${F}; return ${cond}; } catch (e) { return false; } })()`, label, maxS); check(ok, `reached: ${label}`); return ok; };
const dmg = (expr) => ev(`(() => { const R = ${D}.pupp(); return R.PB.damagePuppBoss(R.fight, ${expr}); })()`);
const winDizzy = async () => { for (let k = 0; k < 5; k++) { await dmg(`R.fight.bodyTarget`); await sleep(120); } };
const cropFigures = async (name, ia, ib) => {
  const box = await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, V = cam.position.constructor, M = sc.getTransformMatrix(), vp = cam.viewport.toGlobal(844, 390), I = M.constructor.Identity();
    const b = ${F}, g = b.def.groundY; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const i of [${ia}, ${ib}]) { const f = b.figures[i]; for (const dx of [-0.8, 0.8]) for (const dy of [-0.1, 2.5]) { const p = V.Project(new V(f.x + dx, g + dy, f.z), I, M, vp); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } }
    return { x: Math.max(0, x0 - 10), y: Math.max(0, y0 - 10), w: Math.min(844, x1 + 10) - Math.max(0, x0 - 10), h: Math.min(390, y1 + 10) - Math.max(0, y0 - 10) }; })()`);
  const r = await send("Page.captureScreenshot", { format: "png", clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 2 } });
  const f = join(outDir, `${name}${tag}.png`); writeFileSync(f, Buffer.from(r.result.data, "base64")); log(`crop ${f}`); res.shots[name] = f;
};
const nearCopy = () => ev(`(() => { const b = ${F}, r = b.figures[0]; let best = -1, bd = 1e9; for (const f of b.figures) if (!f.real && f.active && f.shown && !f.popped) { const d = Math.hypot(f.x - r.x, f.z - r.z); if (d < bd) { bd = d; best = f.i; } } return best; })()`);
// the mean brightness (0..255) of screen boxes (fractions of the frame): the room vs the stage, for the numbers
const lum = async (name, boxes) => {
  const r = await send("Page.captureScreenshot", { format: "png" });
  const v = await ev(`(async () => { const img = new Image(); img.src = "data:image/png;base64,${r.result.data}"; await img.decode(); const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const x = cv.getContext("2d"); x.drawImage(img, 0, 0);
    const out = {}; for (const [k, [fx0, fy0, fx1, fy1]] of Object.entries(${JSON.stringify(boxes)})) { const X0 = Math.round(fx0 * img.width), Y0 = Math.round(fy0 * img.height), W = Math.max(1, Math.round((fx1 - fx0) * img.width)), H = Math.max(1, Math.round((fy1 - fy0) * img.height)); const d = x.getImageData(X0, Y0, W, H).data; let s = 0, rr = 0, bb = 0; for (let i = 0; i < d.length; i += 4) { s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; rr += d[i]; bb += d[i + 2]; } const n = d.length / 4; out[k] = { lum: +(s / n).toFixed(1), r: +(rr / n).toFixed(1), b: +(bb / n).toFixed(1) }; } return out; })()`);
  res[`lum-${name}`] = v; log(`lum ${name} ${JSON.stringify(v)}`);
};

try {
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stats` }); await sleep(500);
  await ev(`(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEYP)}, ${JSON.stringify(JSON.stringify(SAVE))}); localStorage.setItem(${JSON.stringify(DEVK)}, ${JSON.stringify(JSON.stringify({ skipStory: true, invincible: true }))}); return true; })()`);
  await send("Page.navigate", { url: `http://localhost:${PORT}/?stage=candy-castle&dev&stats&cp=arena&gfx=${GFX}` });
  check(await waitFor(c, `(() => { try { return ${PI}.fighting && ${D}.state() === "playing"; } catch (e) { return false; } })()`, "fight", 200), "dev &cp=arena: the fight runs");
  const n0 = await ev("window.__links.length");
  await ev(`(() => { for (const d of document.querySelectorAll('div')) if (/^(fps|draw calls)/.test(d.textContent) && d.style.position === 'fixed') d.style.visibility = 'hidden'; return true; })()`);
  await ev(`${D}.setBotInput((i) => ({ ...i, x: 0, y: 0, shoot: false })); true`);
  // the star bolt timer (game clock): wind-up start -> fly -> landed, per bolt
  await ev(`(() => { const sc = ${D}.scene(); let t = 0, last = ""; window.__bolts = []; sc.onBeforeRenderObservable.add(() => { t += sc.getEngine().getDeltaTime() / 1000; const R = ${D}.pupp(); if (!R) return; const s = R.fight.star, ph = s.active ? s.phase : "";
    if (ph !== last) { if (ph === "windup") window.__bolts.push({ w: t }); const q = window.__bolts[window.__bolts.length - 1]; if (q && ph === "fly") { q.f = t; q.minY = 1e9; q.shown = 0; q.frames = 0; } if (q && ph === "linger") q.l = t; last = ph; }
    if (ph === "fly") { const q = window.__bolts[window.__bolts.length - 1]; const a = R.arena.info(); q.frames++; if (a.star) q.shown++; } }); return true; })()`);
  // ---- round 1 pose: the wide room shots (fixed cameras), then the fight camera ----
  await until("round 1 pose", `b.phase === "act1" && b.round === 1 && b.step === "pose" && b.t > 0.6`);
  await ev(camHook(0, 6.5, -21, 0, 2.2, 2)); await sleep(1200);
  await shot("w1-room-from-seats", 50);
  await lum("w1", { wallL: [0.0, 0.15, 0.12, 0.6], wallR: [0.88, 0.15, 1.0, 0.6], ceiling: [0.3, 0.0, 0.7, 0.08], seats: [0.2, 0.85, 0.8, 1.0], stage: [0.35, 0.62, 0.65, 0.72] });
  await ev(camHook(0, 4.2, 6.5, 0, 2.0, -14)); await sleep(1200);
  await shot("w2-seats-from-stage", 50);
  await lum("w2", { seats: [0.2, 0.55, 0.8, 0.8], wallL: [0.0, 0.1, 0.12, 0.5], ceiling: [0.3, 0.0, 0.7, 0.08], stageFloor: [0.3, 0.9, 0.7, 1.0] });
  await ev(camFree); await sleep(1200);
  await shot("a1-r1-pose", 50);
  await lum("a1", { left: [0.0, 0.0, 0.12, 0.5], right: [0.88, 0.0, 1.0, 0.5], floor: [0.35, 0.85, 0.65, 0.95] });
  await cropFigures("a1c-r1-mirror-crop", 0, await nearCopy());
  // ---- the star bolts ----
  await until("star wind-up", `b.star.phase === "windup" && b.star.t > 0.7`, 30);
  check((await info()).zones[0] === "star", "a star red zone round Koy during the wind-up");
  await shot("a2-r1-star-windup", 0);
  await until("star in flight", `b.star.phase === "fly" && b.star.t > 0.05`, 10);
  await shot("a3-r1-star-flight", 0);
  await until("star landed", `!b.star.active || b.star.phase === "linger"`, 10);
  await until("a second bolt landed", `!b.star.active && window.__bolts.filter((q) => q.l).length >= 2`, 20);
  const bolts = await ev("window.__bolts.filter((q) => q.l).map((q) => ({ windup: +(q.f - q.w).toFixed(2), flight: +(q.l - q.f).toFixed(2), shownFrames: q.shown, frames: q.frames }))");
  res.bolts = bolts; log(`bolts ${JSON.stringify(bolts)}`);
  check(bolts.length >= 2 && bolts.every((q) => q.shownFrames === q.frames && q.frames > 0), "the bolt mesh is shown in every frame of its flight");
  await until("pose (no bolt)", `b.step === "pose" && !b.star.active`, 20);
  check((await dmg(`R.fight.figures[0].target`)) === "dizzy", "the real one shot: dizzy");
  await winDizzy();
  await until("round 2 pose", `b.phase === "act1" && b.round === 2 && b.step === "pose" && b.t > 0.4`, 90);
  await dmg(`R.fight.figures[0].target`); await winDizzy();
  await until("round 3 pose", `b.round === 3 && b.step === "pose" && b.t > 0.6`, 90);
  await shot("a4-r3-pose", 0);
  await dmg(`R.fight.figures[0].target`); await winDizzy();
  // ---- Act 2: the moon ball (and a sour ball in rally 2) ----
  await until("act 2 moon ball", `b.phase === "act2" && b.ball.active && b.ball.dir === "in" && b.ball.s > 0.35`, 90);
  await shot("b1-act2-moon-ball", 0);
  await ev(`(() => { const sc = ${D}.scene(); let cd = 0; window.__auto = sc.onBeforeRenderObservable.add(() => { const R = ${D}.pupp(); if (!R || window.__hold) return; const b = R.fight; cd -= sc.getEngine().getDeltaTime() / 1000; if (cd > 0) return;
    let t = null; if (b.bodyTarget.alive) t = b.bodyTarget; else if (b.ballTarget.alive && b.ball.s > 0.6) t = b.ballTarget; else if (b.phase === "act3" && b.step === "show" && b.time > 9) t = b.targets.find((x) => x.kind === "puppet" && x.alive) || null;
    if (t) { R.PB.damagePuppBoss(b, t); cd = 0.35; } }); return true; })()`);
  if (await until("act 2 sour ball", `b.phase === "act2" && b.sour.active && !b.sour.landed && b.sour.t > 0.8`, 120)) await shot("b2-act2-sour-ball", 0);
  // ---- Act 3: the strings, a stomp zone ----
  await until("act 3 strings", `b.phase === "act3" && b.step === "show" && b.time > 2`, 120);
  await shot("c1-act3-strings", 0);
  if (await until("act 3 stomp zone", `b.phase === "act3" && b.stomp.active && b.stomp.t > 0.8`, 30)) await shot("c2-act3-stomp", 0);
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

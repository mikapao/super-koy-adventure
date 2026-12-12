// T128 headless drive: the Ice Wolf trial through the real game (?stage=snow&dev&cp=arena). A bot in the page pushes the stick (camera-relative,
// window.skaGame.debug.setBotInput) and the shoot button: its brain is the T127 demo bot (createWolfDemoBot), its shots are real star bolts
// (aimed by facing the target, picked by main.js pickWolfTarget). Run A: the boss story (Enter through it) -> the 4 rounds -> the end scenes ->
// the friendly wolf -> the stone gate (E) -> the clear menu. A hand camera turn (Q) in round 3. Run B: she stands in the middle of the lake,
// loses all hearts, comes back at the checkpoint, walks in again: round 1, no story. Shots + a log + shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T128-shots/drive.mjs [high|low]
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { gateFront } from "../../../src/logic/gate.js";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T128-shots";
const json = JSON.parse(readFileSync("public/stages/snow.json", "utf8")), st = assembleStage(json);
const GOAL = gateFront(st.goal);
const out = { gfx: GFX, A: { shots: {}, timeline: [], cam: [] }, B: { shots: {}, timeline: [] } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const BOT = (mode) => `(async () => {
  const D = window.skaGame.debug;
  const { createWolfDemoBot } = await import('/src/actors/boss/wolfArena.js');
  const sc = D.scene();
  const G = window.__bot = { mode: '${mode}', bot: null, fightRef: null, shot: null, shotFrames: 0, goal: ${JSON.stringify(GOAL)}, stick: { x: 0, y: 0, shoot: false }, shots: 0 };
  // a spot 4.5 m from the mirror whose line to it passes no other mirror / the wolf (and is not in the breath zone), nearest to her
  const spotFor = (mt, b, p, L) => {
    let best = null, bd = Infinity;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, s = { x: mt.x + Math.sin(a) * 4.5, z: mt.z + Math.cos(a) * 4.5 };
      if (Math.hypot(s.x - L.x, s.z - L.z) > L.r - 2) continue;
      if (b.breath.active && Math.hypot(s.x - b.breath.x, s.z - b.breath.z) < b.breath.r + 1.5) continue;
      const others = b.mirrors.map((m) => m.target).filter((t) => t !== mt).concat([b.bodyTarget]);
      const clear = others.every((t) => { const dx = mt.x - s.x, dz = mt.z - s.z, l2 = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((t.x - s.x) * dx + (t.z - s.z) * dz) / l2)); return Math.hypot(t.x - (s.x + dx * u), t.z - (s.z + dz * u)) > (t.radius || 0.8) + 0.6; });
      if (!clear) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best || { x: p.x, z: p.z };
  };
  let last = performance.now();
  sc.onBeforeRenderObservable.add(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
    const W = D.wolf();
    if (!W || D.state() !== 'playing' || G.off) { G.stick = { x: 0, y: 0, shoot: false }; return; }
    const p = D.pos(), b = W.fight;
    let want = null, shoot = false, jump = false;
    if (W.done) { want = G.goal; G.hop = (G.hop || 0) + dt; if (Math.hypot(G.goal.x - p.x, G.goal.z - p.z) < 4.5 && G.hop > 0.7) { jump = true; G.hop = 0; } } // up the gate's two slabs
    else if (b.phase === 'idle' || G.mode === 'still') want = { x: W.lake.x, z: W.lake.z };
    else {
      if (G.fightRef !== b) { G.bot = createWolfDemoBot(b, { mirrorEvery: 1.7, shotEvery: 0.6 }); G.fightRef = b; }
      const r = G.bot.step(Math.min(dt, 0.1), p);
      want = r.feet;
      const br = b.breath, danger = br.active && Math.hypot(p.x - br.x, p.z - br.z) < br.r + 1.2;
      if (b.phase === 'mirrors') { // a real bolt hits whatever it meets first: walk to a spot with a clear line to the mirror, then shoot
        if (G.aimRound !== b.round || (G.aim && !G.aim.t.alive)) { G.aim = null; G.aimRound = b.round; }
        const mt = r.shots.find((t) => t.wolf === 'mirror');
        if (mt && !G.aim) G.aim = { t: mt, spot: spotFor(mt, b, p, W.lake) };
        if (G.aim && !danger) {
          const sp = G.aim.spot;
          if (Math.hypot(sp.x - p.x, sp.z - p.z) < 0.4) { if (G.shotFrames <= 0) { G.shot = G.aim.t; G.shotFrames = 3; G.shots++; G.aim = null; } want = null; }
          else want = sp;
        }
      } else if (r.shots.length && G.shotFrames <= 0) { G.shot = r.shots[0]; G.shotFrames = 3; G.shots++; }
    }
    if (G.shotFrames > 0) { D.facePoint(G.shot.x, G.shot.z); shoot = true; G.shotFrames--; want = null; }
    let mx = 0, mz = 0;
    if (want) { const dx = want.x - p.x, dz = want.z - p.z, d = Math.hypot(dx, dz); if (d > 0.08) { const m = Math.min(1, d / 0.3); mx = dx / d * m; mz = dz / d * m; } }
    const c = D.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    G.stick = { x: mx * fz - mz * fx, y: mx * fx + mz * fz, shoot, jump };
  });
  D.setBotInput((inp) => { const j = !!G.stick.jump; G.stick.jump = false; return { ...inp, x: G.stick.x, y: G.stick.y, shoot: !!G.stick.shoot || inp.shoot, jumpPressed: j || inp.jumpPressed, jumpHeld: true }; });
  return true;
})()`;

async function session(tag, url, mode, R) {
  const b = await open(`t128-${tag}-${GFX}`);
  const { ev, D, send } = b;
  const key = async (code, ms = 60) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: code === "Enter" ? 13 : code.charCodeAt(3) }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: code === "Enter" ? 13 : code.charCodeAt(3) }); };
  const info = () => ev(`(() => { const i = ${D}.wolfInfo(); if (!i) return null; const W = ${D}.wolf(); const p = ${D}.pos(); return { ...i, state: ${D}.state(), x: +p.x.toFixed(2), z: +p.z.toFixed(2), wx: +W.fight.wolf.x.toFixed(2), wz: +W.fight.wolf.z.toFixed(2), melt: +W.fight.melt.toFixed(2), cracks: W.fight.cracks, hits: W.fight.crystalHits, beam: W.fight.beam.hitsWolf, bar: document.querySelector('.bossbar') && document.querySelector('.bossbar').style.display !== 'none', story: !!document.querySelector('.story') && getComputedStyle(document.querySelector('.story')).display !== 'none', interact: ${D}.interactShown(), pillars: W.fight.pillars.filter((q) => q.alive).length, gt: +performance.now().toFixed(0), fps: Math.round(${D}.scene().getEngine().getFps()) }; })()`);
  // swiftshader is slow: play at 640 x 360 (a few fps), take the shots at 1280 x 720
  const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const shot = async (name, file) => { await size(1280, 720); await sleep(900); await b.shot(`${OUT}/${file}${TAG}.png`); const s = await ev(`(() => { const sc = ${D}.scene(), e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draws: e._drawCalls ? e._drawCalls.current : -1 }; })()`); R.shots[name] = { file: `${file}${TAG}.png`, ...s, info: await info() }; console.log(tag, name, JSON.stringify(s)); await size(640, 360); };
  try {
    await b.nav(url);
    await b.waitPlay();
    await size(640, 360);
    await ev(BOT(mode));
    return { b, ev, D, key, info, shot };
  } catch (e) { b.close(); throw e; }
}

const done = new Set();
const once = async (name, cond, fn) => { if (done.has(name) || !cond) return; done.add(name); await fn(); };

// ---- Run A: the whole trial ----
{
  const S = await session("A", `http://localhost:5180/?stage=snow&stats&dev&cp=arena&gfx=${GFX}`, "fight", out.A);
  const { ev, D, key, info, shot, b } = S;
  const t0 = Date.now();
  let last = "", turnedAt = 0, prevPaused = false;
  try {
    while (Date.now() - t0 < 900000) {
      let i = null;
      try { i = await info(); } catch (e) { console.log("info failed", String(e).slice(0, 200)); await sleep(500); continue; }
      if (!i) { await sleep(300); continue; }
      const st = `${i.state} ${i.phase} r${i.round} ${i.state === "playing" ? i.state : ""} ${i.done ? "done" : ""} hearts ${i.hearts}`;
      const sig = `${i.state}|${i.phase}|${i.round}|${i.done}|${i.hearts}|${i.story}`;
      if (sig !== last) { out.A.timeline.push({ s: ((Date.now() - t0) / 1000).toFixed(1), state: i.state, phase: i.phase, round: i.round, wolf: i.state, done: i.done, hearts: i.hearts, story: i.story, starting: i.starting, music: i.bossMusic, stage: i.stageMusic }); last = sig; console.log("A", st, i.story ? "story" : "", "fps", i.fps); }
      if (i.cam && i.state === "playing" && !i.done) out.A.cam.push({ s: +((Date.now() - t0) / 1000).toFixed(2), view: +i.camYaw.toFixed(3), toWolf: +Math.atan2(i.wx - i.x, i.wz - i.z).toFixed(3), d: +Math.hypot(i.wx - i.x, i.wz - i.z).toFixed(2), offset: +i.cam.offset.toFixed(3), wolf: (await ev(`${D}.wolf().fight.wolf.state`)) });
      // the stories: a picture, then Enter through them
      if (i.state === "paused" && i.story) {
        if (!i.done) await once("boss story", true, async () => { await sleep(2500); await shot("the boss story (snow-boss.txt, placeholder picture)", "a01-boss-story"); });
        else await once("outro story", true, async () => { await sleep(2500); await shot("the end scenes (snow-outro.txt, placeholder picture)", "a10-outro-story"); });
        await key("Enter"); await sleep(250); continue;
      }
      prevPaused = i.state === "paused";
      const W = `${D}.wolf().fight.wolf`;
      const ws = i.state === "playing" ? await ev(`${W}.state + '|' + ${W}.t.toFixed(2)`) : "";
      const [wst, wt] = ws.split("|");
      await once("fight start", i.phase === "matador" && i.round === 1 && Number(wt) > 0.6 && wst === "watch", () => shot("the fight starts: wolf, pillars, bar, the fight camera", "a02-fight-start"));
      await once("crouch", wst === "crouch" && Number(wt) > 0.9, () => shot("crouch: the lane", "a03-crouch-lane"));
      await once("charge", wst === "charge" && Number(wt) > 0.1, () => shot("charge", "a04-charge"));
      await once("dizzy", wst === "dizzy" && i.hits >= 2, () => shot("dizzy: star shots on the forehead crystal, the bar", "a05-dizzy-crystal"));
      // the camera after the wolf ran past her (it turned round by itself)
      await once("cam after charge", i.round === 2 && (wst === "dizzy" || wst === "slide") && Number(wt) > 1.5, () => shot("the camera turned to the wolf after its charge", "a06-camera-after-charge"));
      await once("mirrors", i.phase === "mirrors" && i.round === 3 && i.beam && i.melt > 0.5, async () => {
        await shot("round 3: the moonbeam on the wolf", "a07-mirrors-beam");
        // a hand turn: Q held 0.6 s, then let go: the offset eases back to auto after 2.5 s
        await ev(`window.__bot.off = true`);
        await key("KeyQ", 600);
        const a = await info(); out.A.handTurn = { after: a.cam.offset };
        await sleep(300); await shot("a hand camera turn (Q)", "a07b-hand-turn");
        await ev(`window.__bot.off = false`);
        await sleep(5000); out.A.handTurn.later = (await info()).cam.offset;
        turnedAt = Date.now();
      });
      await once("breath", i.phase === "mirrors" && wst === "breathWindup" && Number(wt) > 0.05, () => shot("the frost breath warning zone", "a08-breath-zone"));
      await once("round 4", i.phase === "mirrors" && i.round === 4 && i.beam && i.melt > 2, () => shot("round 4: the armour melting", "a09-round4"));
      await once("defeated", i.phase === "defeated" && !i.done, async () => { await shot("won: the happy wolf, the full bar", "a09b-defeated"); });
      await once("friendly", i.done && i.state === "playing", async () => {
        await ev("window.__bot.off = true"); // she stands still; a view from beside her shows the wolf sitting at the lake side and the gate beyond
        await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, W = ${D}.wolf(), p = ${D}.pos(), f = W.friend, L = W.lake;
          const dx = L.x - f.x, dz = L.z - f.z, d = Math.hypot(dx, dz) || 1, sx = -dz / d, sz = dx / d; // from the lake, a little to the side, 8 m from the wolf
          window.__look = [f.x + dx / d * 7 + sx * 3.5, L.y + 4.2, f.z + dz / d * 7 + sz * 3.5, (f.x + p.x) / 2 * 0.3 + f.x * 0.7, L.y + 1.6, (f.z + p.z) / 2 * 0.3 + f.z * 0.7];
          if (!window.__lookObs) window.__lookObs = sc.onBeforeRenderObservable.add(() => { const k = window.__look; if (!k) return; cam.position.set(k[0], k[1], k[2]); cam.setTarget(new cam.position.constructor(k[3], k[4], k[5])); });
          return true; })()`);
        await sleep(1500); await shot("after the end scenes: the friendly wolf sitting at the lake side (a view from the lake)", "a11-friendly-wolf");
        await ev("window.__look = null; window.__bot.off = false");
      });
      if (i.done && i.state === "playing" && i.interact) {
        await once("gate", true, async () => { await shot("at the stone gate: the interact button", "a12-gate"); out.A.gateAt = (Date.now() - t0) / 1000; });
        await key("KeyE");
      }
      if (i.state === "clear") { await sleep(2500); await shot("the stage clear menu", "a13-clear"); break; }
      await sleep(200);
    }
    out.A.progress = await ev(`Object.fromEntries(Object.keys(localStorage).filter((k) => /progress|ska/i.test(k)).map((k) => [k, localStorage.getItem(k).slice(0, 400)]))`);
    out.A.botShots = await ev("window.__bot.shots");
    out.A.compilesAfterPlay = await b.compiles();
    out.A.links = await ev("window.__links.length");
    out.A.logs = b.logs.slice(0, 40);
    out.A.realSeconds = (Date.now() - t0) / 1000;
    const c = out.A.cam.filter((q) => q.d > 6);
    out.A.wolfInView = { samples: c.length, within35deg: c.filter((q) => Math.abs(wrap(q.toWolf - q.view)) < (35 * Math.PI) / 180).length };
    console.log("A compiles after the first play frame:", out.A.compilesAfterPlay, "wolf in view", JSON.stringify(out.A.wolfInView), "logs", out.A.logs.length);
  } finally { b.close(); }
}

// ---- Run B: all hearts lost -> back at the checkpoint -> round 1 again, no story ----
{
  done.clear();
  const S = await session("B", `http://localhost:5180/?stage=snow&stats&dev&cp=arena&gfx=${GFX}`, "still", out.B);
  const { ev, D, key, info, shot, b } = S;
  const t0 = Date.now();
  let last = "", depleted = false, storyAfter = false, restarted = false;
  try {
    while (Date.now() - t0 < 300000) {
      let i = null;
      try { i = await info(); } catch (e) { console.log("info failed", String(e).slice(0, 200)); await sleep(500); continue; }
      if (!i) { await sleep(300); continue; }
      const sig = `${i.state}|${i.phase}|${i.round}|${i.hearts}|${i.story}`;
      if (sig !== last) { out.B.timeline.push({ s: ((Date.now() - t0) / 1000).toFixed(1), state: i.state, phase: i.phase, round: i.round, hearts: i.hearts, story: i.story, x: i.x, z: i.z }); last = sig; console.log("B", sig); }
      if (i.state === "paused" && i.story) { if (depleted) storyAfter = true; await key("Enter"); await sleep(250); continue; }
      await once("hit", i.hearts === 2 && i.phase === "matador", () => shot("a charge hit: -1 heart, knock-back", "b1-hit"));
      if (!depleted && i.phase === "idle" && done.has("hit")) { depleted = true; await ev("window.__bot.off = true"); await shot("all hearts lost: back at the arena checkpoint, full hearts, the trial waits", "b2-back-at-checkpoint"); await ev("window.__bot.off = false"); }
      if (depleted && i.phase === "matador") { restarted = true; await sleep(1500); await shot("walked in again: round 1, all pillars, no story", "b3-restart-round1"); out.B.restart = await info(); break; }
      await sleep(200);
    }
    out.B.result = { depleted, restarted, storyAfterRestart: storyAfter };
    out.B.compilesAfterPlay = await b.compiles();
    out.B.logs = b.logs.slice(0, 40);
    console.log("B", JSON.stringify(out.B.result), "compiles", out.B.compilesAfterPlay);
  } finally { b.close(); }
}
writeFileSync(`${OUT}/drive-${GFX}.json`, JSON.stringify(out, null, 1));
for (const d of (await import("node:fs")).readdirSync(process.env.TMPDIR)) if (d.startsWith("t126-t128-")) rmSync(`${process.env.TMPDIR}/${d}`, { recursive: true, force: true });

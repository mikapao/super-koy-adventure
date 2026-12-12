// T130 headless drive: the Ice Wolf lamp rounds through the real game (?stage=snow&dev&cp=arena&wolfround=3: straight into round 3, no story).
// A bot in the page pushes the stick (camera-relative, window.skaGame.debug.setBotInput) and the shoot button; its brain is the demo bot
// (createWolfDemoBot: walks to the nearest unlit lamp, waits a moment, shoots; out of the breath zone), its shots are real star bolts (facing the
// lamp, picked by main.js pickWolfTarget within WOLF.lampReach). Rounds 3 + 4 -> defeated -> the end scenes (Enter) -> the friendly wolf -> the
// gate (E) -> the clear menu. Shots: round 3 with 0 / 1 / 3 lamps lit, a breath zone with lit lamps, round 4 all lit + melt. Logs the lamps
// before / after every breath and the shader compiles after the first play frame.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T130-shots/drive.mjs [high|low]
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { gateFront } from "../../../src/logic/gate.js";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T130-shots";
const json = JSON.parse(readFileSync("public/stages/snow.json", "utf8")), st = assembleStage(json);
const GOAL = gateFront(st.goal);
const out = { gfx: GFX, shots: {}, timeline: [], breaths: [] };

const BOT = `(async () => {
  const D = window.skaGame.debug;
  const { createWolfDemoBot } = await import('/src/actors/boss/wolfArena.js');
  const sc = D.scene();
  const G = window.__bot = { bot: null, fightRef: null, shot: null, shotFrames: 0, goal: ${JSON.stringify(GOAL)}, stick: { x: 0, y: 0, shoot: false }, shots: 0 };
  let last = performance.now();
  sc.onBeforeRenderObservable.add(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
    const W = D.wolf();
    if (!W || D.state() !== 'playing' || G.off) { G.stick = { x: 0, y: 0, shoot: false }; return; }
    const p = D.pos(), b = W.fight;
    let want = null, shoot = false, jump = false;
    if (W.done) { want = G.goal; G.hop = (G.hop || 0) + dt; if (Math.hypot(G.goal.x - p.x, G.goal.z - p.z) < 4.5 && G.hop > 0.7) { jump = true; G.hop = 0; } }
    else if (b.phase === 'idle') want = { x: W.lake.x, z: W.lake.z };
    else {
      if (G.fightRef !== b) { G.bot = createWolfDemoBot(b, { shotEvery: 0.6, lampEvery: 1.2, lampWait: 2.0 }); G.fightRef = b; }
      const r = G.bot.step(Math.min(dt, 0.1), p);
      want = r.feet;
      if (r.shots.length && G.shotFrames <= 0) { G.shot = r.shots[0]; G.shotFrames = 3; G.shots++; }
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

const b = await open(`t130-${GFX}`);
const { ev, D, send } = b;
const key = async (code, ms = 60) => { const k = code === "Enter" ? "Enter" : code.replace("Key", "").toLowerCase(), vk = code === "Enter" ? 13 : code.charCodeAt(3); await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk }); await sleep(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk }); };
const info = () => ev(`(() => { const i = ${D}.wolfInfo(); if (!i) return null; const W = ${D}.wolf(); const p = ${D}.pos(), f = W.fight, A = W.arena;
  const beamsOn = [0, 1, 2, 3].filter((k) => { const m = ${D}.scene().getMeshByName('wolf-beam-' + k); return m && m.isEnabled(); }).length;
  const litDrawn = A.lampViews.filter((v) => v.lit.isEnabled()).length;
  return { ...i, state: ${D}.state(), x: +p.x.toFixed(2), z: +p.z.toFixed(2), wstate: f.wolf.state, wt: +f.wolf.t.toFixed(2), melt: +f.melt.toFixed(2), beamsOn, litDrawn, armour: A.extras.armour.isEnabled(),
    story: !!document.querySelector('.story') && getComputedStyle(document.querySelector('.story')).display !== 'none', interact: ${D}.interactShown(), fps: Math.round(${D}.scene().getEngine().getFps()) }; })()`);
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const shot = async (name, file) => { await ev("window.__bot.off = true"); await size(1280, 720); await sleep(900); await b.shot(`${OUT}/${file}${TAG}.png`); const s = await ev(`(() => { const sc = ${D}.scene(), e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draws: e._drawCalls ? e._drawCalls.current : -1 }; })()`); out.shots[name] = { file: `${file}${TAG}.png`, ...s, info: await info() }; console.log(name, JSON.stringify(s), JSON.stringify({ lamps: out.shots[name].info.lamps, beams: out.shots[name].info.beamsOn, melt: out.shots[name].info.melt })); await size(640, 360); await ev("window.__bot.off = false"); };
const done = new Set();
const once = async (name, cond, fn) => { if (done.has(name) || !cond) return; done.add(name); await fn(); };
const lit = (s) => (s || "").split("").filter((c) => c === "1").length;
const t0 = Date.now();
try {
  await b.nav(`http://localhost:5180/?stage=snow&stats&dev&cp=arena&wolfround=3&gfx=${GFX}`);
  await b.waitPlay();
  await size(640, 360);
  await ev(BOT);
  let last = "", breath = null;
  while (Date.now() - t0 < 900000) {
    let i = null;
    try { i = await info(); } catch (e) { console.log("info failed", String(e).slice(0, 200)); await sleep(500); continue; }
    if (!i) { await sleep(300); continue; }
    const sig = `${i.state}|${i.phase}|${i.round}|${i.done}|${i.hearts}|${i.story}|${i.lamps}`;
    if (sig !== last) { const row = { s: +((Date.now() - t0) / 1000).toFixed(1), state: i.state, phase: i.phase, round: i.round, lamps: i.lamps, done: i.done, hearts: i.hearts, story: i.story, fps: i.fps }; out.timeline.push(row); last = sig; console.log(JSON.stringify(row)); }
    if (i.state === "paused" && i.story) { await once("outro", true, () => sleep(1500)); await key("Enter"); await sleep(250); continue; }
    // every breath: the lamps before (windup) and after (back to armoured)
    if (i.phase === "lamps" && i.wstate === "breathWindup" && !breath) breath = { round: i.round, before: i.lamps, litDrawnBefore: i.litDrawn };
    if (breath && (i.wstate === "armoured" || i.phase !== "lamps")) { breath.after = i.phase === "lamps" ? i.lamps : "(round over)"; breath.litDrawnAfter = i.litDrawn; out.breaths.push(breath); console.log("breath", JSON.stringify(breath)); breath = null; }
    const L = lit(i.lamps);
    await once("r3-0", i.phase === "lamps" && i.round === 3 && L === 0 && i.wt > 1.0, () => shot("round 3: 3 dark lamps round the lake, the armoured wolf", "c01-round3-0-lit"));
    await once("r3-1", i.phase === "lamps" && i.round === 3 && L === 1 && i.beamsOn === 1, async () => { await sleep(500); await shot("round 3: one lamp lit, its moonbeam on the wolf", "c02-round3-1-lit"); });
    await once("breath-lit", i.phase === "lamps" && i.wstate === "breathWindup" && i.wt > 0.6 && L >= 1, () => shot("the frost breath zone while lamps are lit (they stay lit)", "c03-breath-lit-lamps"));
    await once("r3-3", i.phase === "lamps" && i.round === 3 && L === 3 && i.melt > 0.8, () => shot("round 3: all 3 lamps lit, three beams, the armour melting", "c04-round3-3-lit-melt"));
    await once("r4-1", i.phase === "lamps" && i.round === 4 && L === 1, () => shot("round 4: the 4 lamps start dark again, one lit", "c05-round4-1-lit"));
    await once("r4-4", i.phase === "lamps" && i.round === 4 && L === 4 && i.melt > 1.2, () => shot("round 4: all 4 lamps lit, four beams, the armour melting", "c06-round4-4-lit-melt"));
    await once("defeated", i.phase === "defeated" && !i.done, () => shot("won: the happy wolf", "c07-defeated"));
    if (i.done && i.state === "playing" && i.interact) { await once("gate", true, () => shot("after the end scenes: at the stone gate", "c08-gate")); await key("KeyE"); }
    if (i.state === "clear") { await sleep(2000); await shot("the stage clear menu", "c09-clear"); break; }
    await sleep(200);
  }
  out.botShots = await ev("window.__bot.shots");
  out.compilesAfterPlay = await b.compiles();
  out.logs = b.logs.slice(0, 40);
  out.realSeconds = (Date.now() - t0) / 1000;
  out.progress = await ev(`Object.fromEntries(Object.keys(localStorage).filter((k) => /progress|ska/i.test(k)).map((k) => [k, localStorage.getItem(k).slice(0, 300)]))`);
  console.log("compiles after the first play frame:", out.compilesAfterPlay, "logs", out.logs.length, "breaths", out.breaths.length);
} finally { b.close(); }
writeFileSync(`${OUT}/drive-${GFX}.json`, JSON.stringify(out, null, 1));
await sleep(500);
for (const d of readdirSync(process.env.TMPDIR)) if (d.startsWith("t126-t130-")) rmSync(`${process.env.TMPDIR}/${d}`, { recursive: true, force: true });

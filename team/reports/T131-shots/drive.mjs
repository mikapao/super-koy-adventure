// T131 headless drive (CHROME=... TMPDIR=/tmp/ska node team/reports/T131-shots/drive.mjs [bridges|camera|all])
//  bridges: Snow Mountain, two of the three new wind bridges (4 and 5) from their landing A (Graphics High), and a blow-off: she stands
//           on bridge 4's deck through a gust -> back on the landing with one heart less (T131 owner addition: falls cost a heart).
//  camera:  the Ice Wolf trial from round 4 (?wolfround=4) with the T130 bot -> defeated -> end scenes (Enter) -> the first play frames:
//           the camera must be the normal follow camera at once (frame 1 == frame 60 while she stands still, looking along the rail).
// Writes drive-<part>.json and shots here; deletes its Chrome profile.
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
const PART = process.argv[2] || "all", OUT = "team/reports/T131-shots";
const json = JSON.parse(readFileSync("public/stages/snow.json", "utf8")), st = assembleStage(json);
const out = { part: PART };
const cleanup = () => { for (const d of readdirSync(process.env.TMPDIR)) if (d.startsWith("t126-t131-")) rmSync(`${process.env.TMPDIR}/${d}`, { recursive: true, force: true }); };

async function bridges() {
  const b = await open("t131-bridges");
  const { ev, D } = b;
  const res = { shots: [] };
  try {
    await b.nav("http://localhost:5180/?stage=snow&stats&dev&cp=3&gfx=high");
    await b.waitPlay();
    const hearts = () => ev("document.querySelectorAll('.heart:not(.empty)').length");
    const zones = st.wind;
    for (const [k, file] of [[1, "b4-landing"], [3, "b5-landing"]]) {
      const z = zones[k], fx = Math.sin(z.yaw), fz = Math.cos(z.yaw), back = z.hl + 7; // on landing A, 2 m in from its start
      await ev(`${D}.teleport(${z.x - fx * back}, ${z.y + 0.2}, ${z.z - fz * back})`);
      await ev(`${D}.setGameTime(${10 * 6.5 - z.phase + 1.6}, true)`); // hold the clock in a gust (streaks on)
      await sleep(2500);
      await b.shot(`${OUT}/${file}.png`);
      res.shots.push({ file: `${file}.png`, zone: k, phase: z.phase, blow: z.dirX.toFixed(2) + "," + z.dirZ.toFixed(2), wind: await ev(`(() => { const w = ${D}.wind(); return { look: w.look, push: w.push, zone: w.zone }; })()`) });
      await ev(`${D}.setGameTime(${10 * 6.5}, false)`);
    }
    // blow-off: stand in the middle of bridge 4's deck as a gust comes
    const z = zones[1];
    const h0 = await hearts();
    await ev(`${D}.teleport(${z.x}, ${z.y + 0.2}, ${z.z})`);
    await ev(`${D}.setGameTime(${20 * 6.5 - z.phase - 0.2}, false)`); // just before a warning
    let fell = null;
    for (let i = 0; i < 60; i++) { await sleep(150); const p = await ev(`${D}.pos()`); if (Math.hypot(p.x - z.x, p.z - z.z) > z.hl + 1.5 && p.y > z.y - 1) { fell = p; break; } }
    await sleep(600);
    res.blowOff = { heartsBefore: h0, heartsAfter: await hearts(), backAt: fell, deck: { x: z.x, z: z.z, hl: z.hl } };
    await b.shot(`${OUT}/b4-after-blowoff.png`);
    res.compilesAfterPlay = await b.compiles();
    res.logs = b.logs.slice(0, 20);
  } finally { b.close(); }
  return res;
}

const BOT = `(async () => {
  const D = window.skaGame.debug;
  const { createWolfDemoBot } = await import('/src/actors/boss/wolfArena.js');
  const sc = D.scene();
  const G = window.__bot = { bot: null, fightRef: null, shot: null, shotFrames: 0, stick: { x: 0, y: 0, shoot: false }, frames: [], lastFight: null };
  let last = performance.now();
  sc.onBeforeRenderObservable.add(() => {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
    const W = D.wolf();
    if (!W || D.state() !== 'playing' || W.done) { G.stick = { x: 0, y: 0, shoot: false }; return; }
    const p = D.pos(), b = W.fight;
    let want = null, shoot = false;
    if (b.phase === 'idle') want = { x: W.lake.x, z: W.lake.z };
    else {
      if (G.fightRef !== b) { G.bot = createWolfDemoBot(b, { shotEvery: 0.6, lampEvery: 1.2, lampWait: 2.0 }); G.fightRef = b; }
      const r = G.bot.step(Math.min(dt, 0.1), p);
      want = r.feet;
      if (r.shots.length && G.shotFrames <= 0) { G.shot = r.shots[0]; G.shotFrames = 3; }
    }
    if (G.shotFrames > 0) { D.facePoint(G.shot.x, G.shot.z); shoot = true; G.shotFrames--; want = null; }
    let mx = 0, mz = 0;
    if (want) { const dx = want.x - p.x, dz = want.z - p.z, d = Math.hypot(dx, dz); if (d > 0.08) { const m = Math.min(1, d / 0.3); mx = dx / d * m; mz = dz / d * m; } }
    const c = D.camera(); let fx = c.lx - c.x, fz = c.lz - c.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    G.stick = { x: mx * fz - mz * fx, y: mx * fx + mz * fz, shoot };
  });
  // after the camera update of each frame: the last fight frame, then the first 90 play frames after the end scenes
  sc.onAfterRenderObservable.add(() => {
    const W = D.wolf(); if (!W) return;
    const c = D.camera(), p = D.pos(), s = D.state();
    if (!W.done && s === 'playing') G.lastFight = c;
    if (W.done && s === 'playing' && G.frames.length < 90) G.frames.push({ c, p });
  });
  D.setBotInput((inp) => ({ ...inp, x: G.stick.x, y: G.stick.y, shoot: !!G.stick.shoot || inp.shoot }));
  return true;
})()`;

async function camera() {
  const b = await open("t131-camera");
  const { ev, D, send } = b;
  const key = async (code) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code, windowsVirtualKeyCode: 13 }); await sleep(60); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: 13 }); };
  const res = {};
  const t0 = Date.now();
  try {
    await b.nav("http://localhost:5180/?stage=snow&stats&dev&cp=arena&wolfround=4&gfx=high");
    await b.waitPlay();
    await send("Emulation.setDeviceMetricsOverride", { width: 640, height: 360, deviceScaleFactor: 1, mobile: false });
    await ev(BOT);
    let shotFight = false;
    while (Date.now() - t0 < 600000) {
      const i = await ev(`(() => { const i = ${D}.wolfInfo(); return i && { phase: i.phase, done: i.done, state: ${D}.state(), story: !!document.querySelector('.story') && getComputedStyle(document.querySelector('.story')).display !== 'none', n: window.__bot.frames.length }; })()`);
      if (i && i.phase === "defeated" && !i.done && !shotFight) { shotFight = true; await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sleep(400); await b.shot(`${OUT}/c1-defeated-fight-camera.png`); }
      if (i && i.state === "paused" && i.story) { await key("Enter"); await sleep(300); continue; }
      if (i && i.done && i.n >= 90) break;
      await sleep(250);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    await b.shot(`${OUT}/c2-after-outro-follow-camera.png`);
    const G = await ev("({ frames: window.__bot.frames, lastFight: window.__bot.lastFight })");
    const rail = st.rail;
    const tangentAt = (p) => { let best = 1e18, t = null; for (let k = 1; k < rail.length; k++) { const a = rail[k - 1], c = rail[k]; const d = (p.x - a.x) ** 2 + (p.z - a.z) ** 2; if (d < best) { best = d; const l = Math.hypot(c.x - a.x, c.z - a.z) || 1; t = [(c.x - a.x) / l, (c.z - a.z) / l]; } } return t; };
    const yawOf = (c) => Math.atan2(c.lx - c.x, c.lz - c.z);
    const f1 = G.frames[0], f60 = G.frames[59];
    const dist = (a, c) => Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z);
    const tg = tangentAt(f1.p);
    res.camera = {
      lastFightFrame: G.lastFight, firstPlayFrame: f1.c, frame60: f60.c,
      moveFrame1to60: +dist(f1.c, f60.c).toFixed(3), lookMove1to60: +Math.hypot(f1.c.lx - f60.c.lx, f1.c.ly - f60.c.ly, f1.c.lz - f60.c.lz).toFixed(3),
      fightToFirst: G.lastFight ? +dist(G.lastFight, f1.c).toFixed(2) : null,
      yawFirst: +yawOf(f1.c).toFixed(3), railYaw: +Math.atan2(tg[0], tg[1]).toFixed(3),
      playerMoved: +Math.hypot(f1.p.x - f60.p.x, f1.p.z - f60.p.z).toFixed(3),
      offAxisDegFirst: +((Math.atan2(f1.p.x - f1.c.x, f1.p.z - f1.c.z) - yawOf(f1.c)) * 180 / Math.PI).toFixed(2), // her direction vs the view direction (0 = centred)
      herOffRail: +(() => { let best = 1e18; for (const q of rail) best = Math.min(best, Math.hypot(q.x - f1.p.x, q.z - f1.p.z)); return best; })().toFixed(2),
    };
    res.compilesAfterPlay = await b.compiles();
    res.logs = b.logs.slice(0, 20);
    res.realSeconds = (Date.now() - t0) / 1000;
  } finally { b.close(); }
  return res;
}

try {
  if (PART === "bridges" || PART === "all") { out.bridges = await bridges(); console.log(JSON.stringify(out.bridges, null, 1)); }
  if (PART === "camera" || PART === "all") { out.camera = await camera(); console.log(JSON.stringify(out.camera.camera, null, 1), "compiles", out.camera.compilesAfterPlay); }
} finally {
  writeFileSync(`${OUT}/drive-${PART}.json`, JSON.stringify(out, null, 1));
  await sleep(500);
  cleanup();
}

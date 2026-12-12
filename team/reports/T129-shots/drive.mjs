// T129 headless drive (copy of the T127 one, trimmed): the ?wolfdemo fight at the 0.7x wolf size: crouch + lane, the gallop on the lake,
// the slide / crash, the dizzy wolf with the crystal target drawn over the shot (the T125 crystalTarget cylinder projected to the screen, the
// forehead crystal = arena.crownPoint() as a cross), and the shader compiles after the first play frame. Dev server on :5180.
// CHROME=... TMPDIR=/tmp/ska node team/reports/T129-shots/drive.mjs [high|low]   (then python3 team/reports/T129-shots/overlay.py)
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { wolfArenaLayout } from "../../../src/world/setpieces/wolfLake.js";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T129-shots";
const json = JSON.parse(readFileSync("public/stages/snow.json", "utf8")), st = assembleStage(json), L = st.wolfLake, lay = wolfArenaLayout(L, json.wolfArena);
const G = L.y;
const out = { gfx: GFX, spots: {}, notes: {} };
const b = await open("t129-" + GFX);
const { ev, D } = b;
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draws: e._drawCalls ? e._drawCalls.current : -1 }; })()`);
const look = async (c, t, wait = 2500) => { await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${c.join(",")}, ${t.join(",")}]; return true; })()`); await sleep(wait); };
const shot = async (name, file) => { await b.shot(`${OUT}/${file}${TAG}.png`); out.spots[name] = await stats(); console.log(name, JSON.stringify(out.spots[name])); };
try {
  await b.nav(`http://localhost:5180/?stage=snow&stats&dev&cp=arena&wolfdemo&gfx=${GFX}`);
  await b.waitPlay();
  const W = `${D}.wolfDemo()`;
  await ev(`(() => { const sc = ${D}.scene(); window.__cond = null; window.__hit = false; sc.onBeforeRenderObservable.add(() => { const D = ${W}; if (!D || !window.__cond || D.freeze) return; const f = D.fight, w = f.wolf; let ok = false; try { ok = window.__cond(f, w, D); } catch (e) {} if (ok) { D.freeze = true; window.__hit = true; } }); return true; })()`);
  const until = async (cond, speed, ms = 600000) => {
    await ev(`(() => { const D = ${W}; D.speed = ${speed}; window.__hit = false; window.__cond = ${cond}; D.freeze = false; return true; })()`);
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await ev("window.__hit")) return true; await sleep(150); }
    console.log("timeout", cond); return false;
  };
  const fight = () => ev(`(() => { const f = ${W}.fight; return { phase: f.phase, st: f.wolf.state, t: +f.wolf.t.toFixed(2), x: f.wolf.x, z: f.wolf.z, h: f.wolf.heading, lane: { ...f.lane, pillar: undefined }, crown: ${W}.arena.crownPoint(), tg: { ...f.crystalTarget }, cracks: f.cracks, hits: f.crystalHits }; })()`);
  const side = (f, d = 13, up = 3.5) => { const mx = (f.lane.sx + f.lane.ex) / 2, mz = (f.lane.sz + f.lane.ez) / 2; return [[mx + f.lane.uz * d, G + up, mz - f.lane.ux * d], [mx, G + 1.5, mz]]; };
  // the side of the wolf away from the lake centre (the pillar ring is round the centre), a little above
  const sideOf = (f, d = 10, up = 7.5) => { let sx = Math.cos(f.h), sz = -Math.sin(f.h); if ((f.x - L.x) * sx + (f.z - L.z) * sz < 0) { sx = -sx; sz = -sz; } return [[f.x + sx * d, G + up, f.z + sz * d], [f.x, G + 1.4, f.z]]; };
  const front = (f, d = 7, up = 3.5) => [[f.x + Math.sin(f.h) * d + Math.cos(f.h) * 2.5, G + up, f.z + Math.cos(f.h) * d - Math.sin(f.h) * 2.5], [f.crown.x, f.crown.y - 0.6, f.crown.z]];
  const keep = async (name, file, cam, extra = {}) => { const f = await fight(); const [c, t] = cam(f); await look(c, t, 3500); await shot(name, file); out.notes[name] = { ...extra, phase: f.phase, state: f.st, t: f.t }; return f; };
  await until("(f, w) => w.state === 'crouch' && w.t >= 0.95", 2);
  await keep("crouch with the lane", "c1-crouch-lane", (f) => side(f, 15, 6));
  for (const [k, tt] of [[1, 0.2], [2, 0.32], [3, 0.44]]) {
    await until(`(f, w) => w.state === 'charge' && w.t >= ${tt}`, 1);
    await ev(`${W}.still = true`);
    await keep(`charge ${k}`, `c2-charge-${k}`, (f) => sideOf(f));
    await ev(`${W}.still = false`);
  }
  await until("(f, w) => (w.state === 'crash' && w.t >= 0.1) || (w.state === 'slide' && w.t >= 0.2)", 1);
  await ev(`${W}.still = true`);
  await keep("crash / slide", "c3-crash-or-slide", (f) => sideOf(f, 12));
  await ev(`${W}.still = false`);
  await until("(f, w) => w.state === 'dizzy' && w.t >= 2", 1);
  await ev(`${W}.still = true`);
  const f = await keep("dizzy: crystal target vs crown", "d1-dizzy-crystal-target", (f) => front(f));
  // project the crystal target cylinder and the crown to the screen (overlay.py draws them on the shot)
  out.notes.proj = await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera, e = sc.getEngine(), V = cam.position.constructor, M = sc.getTransformMatrix(), I = M.constructor.Identity(), vp = cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight());
    const P = (x, y, z) => { const p = V.Project(new V(x, y, z), I, M, vp); return [p.x, p.y]; };
    const f = ${W}.fight, t = f.crystalTarget, c = ${W}.arena.crownPoint(), ring = (y) => Array.from({ length: 24 }, (_, i) => P(t.x + Math.cos(i / 24 * 6.2832) * t.radius, y, t.z + Math.sin(i / 24 * 6.2832) * t.radius));
    return { size: [e.getRenderWidth(), e.getRenderHeight()], bottom: ring(t.y), top: ring(t.y + t.height), crown: P(c.x, c.y, c.z), target: { x: t.x, y: t.y, z: t.z, r: t.radius, h: t.height }, crownW: c }; })()`);
  console.log("crown vs target", JSON.stringify(out.notes.proj.crownW), JSON.stringify(out.notes.proj.target));
  await ev(`${W}.still = false`);
  out.notes.compilesAfterPlay = await b.compiles();
  out.logs = b.logs.slice(0, 30);
  console.log("compiles after the first play frame:", out.notes.compilesAfterPlay, "logs", out.logs.length);
} finally {
  writeFileSync(`${OUT}/drive${TAG}.json`, JSON.stringify(out, null, 1));
  b.close();
}

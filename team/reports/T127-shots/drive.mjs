// T127 headless drive: the summit lake (arrival view, from above, the moon) and the ?wolfdemo fight (every state), with triangles / draw calls
// per shot and the shader compiles after the first play frame. Uses the T126 CDP helpers (dev server on :5180).
// CHROME=... TMPDIR=/tmp/ska node team/reports/T127-shots/drive.mjs [high|low]
import { open, sleep } from "../T126-shots/lib.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { assembleStage } from "../../../src/world/assemble.js";
import { wolfArenaLayout } from "../../../src/world/setpieces/wolfLake.js";
const GFX = process.argv[2] || "high", TAG = GFX === "high" ? "" : "-low", OUT = "team/reports/T127-shots";
const json = JSON.parse(readFileSync("public/stages/snow.json", "utf8")), st = assembleStage(json), L = st.wolfLake, lay = wolfArenaLayout(L, json.wolfArena);
const F = lay.fwd, Rt = lay.right, G = L.y;
const at = (s, lat, up = 0) => [L.x + F.x * s + Rt.x * lat, G + up, L.z + F.z * s + Rt.z * lat];
const out = { gfx: GFX, spots: {}, notes: {} };
const b = await open("t127-" + GFX);
const { ev, D } = b;
const stats = () => ev(`(() => { const sc = ${D}.scene(); const e = sc.getEngine(); return { tris: Math.round(sc.getActiveIndices() / 3), draws: e._drawCalls ? e._drawCalls.current : -1, meshes: sc.getActiveMeshes().length }; })()`);
const look = async (c, t, wait = 2500) => { await ev(`(() => { const sc = ${D}.scene(), cam = sc.activeCamera; if (!window.__lookObs) { window.__lookObs = sc.onBeforeRenderObservable.add(() => { if (!window.__look) return; const L = window.__look; cam.position.set(L[0], L[1], L[2]); cam.setTarget(new cam.position.constructor(L[3], L[4], L[5])); }); } window.__look = [${c.join(",")}, ${t.join(",")}]; return true; })()`); await sleep(wait); };
const shot = async (name, file) => { await b.shot(`${OUT}/${file}${TAG}.png`); out.spots[name] = await stats(); console.log(name, JSON.stringify(out.spots[name])); };
try {
  // ---- A. the summit lake on its own (no fight) ----
  await b.nav(`http://localhost:5180/?stage=snow&stats&cp=arena&gfx=${GFX}`);
  await b.waitPlay();
  const e = L.entry;
  await ev(`${D}.teleport(${e.x - F.x * 2}, ${G + 0.6}, ${e.z - F.z * 2})`); await ev(`${D}.facePoint(${L.x}, ${L.z})`); await sleep(4000);
  await shot("arrival (player camera)", "a1-summit-arrival");
  await look(at(-30, -3, 4.5), at(8, 0, 6), 3000); await shot("arrival, wide (the moon over the far side)", "a2-summit-arrival-wide");
  await look(at(-26, 14, 34), at(2, 0, 0)); await shot("from above", "a3-summit-above");
  await look(at(0, 0, 70), at(0.01, 0, 0)); await shot("straight down", "a4-summit-top");
  await look(at(34, 10, 6), at(0, 0, 1)); await shot("from the gate side (looking back)", "a5-summit-from-gate");
  out.notes.compilesLakeOnly = await b.compiles();
  // ---- B. the demo fight ----
  await ev("window.__look = false");
  await b.nav(`http://localhost:5180/?stage=snow&stats&dev&cp=arena&wolfdemo&gfx=${GFX}`);
  await b.waitPlay();
  const W = `${D}.wolfDemo()`;
  await ev(`(() => { const sc = ${D}.scene(); window.__cond = null; window.__hit = false; sc.onBeforeRenderObservable.add(() => { const D = ${W}; if (!D || !window.__cond || D.freeze) return; const f = D.fight, w = f.wolf; let ok = false; try { ok = window.__cond(f, w, D); } catch (e) {} if (ok) { D.freeze = true; window.__hit = true; } }); return true; })()`);
  // freeze: the fight and the bot stop (the poses keep moving); still: the arena stands still too
  const until = async (cond, speed, ms = 600000) => {
    await ev(`(() => { const D = ${W}; D.speed = ${speed}; window.__hit = false; window.__cond = ${cond}; D.freeze = false; return true; })()`);
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await ev("window.__hit")) return true; await sleep(150); }
    console.log("timeout", cond); return false;
  };
  const fight = () => ev(`(() => { const f = ${W}.fight; return { phase: f.phase, round: f.round, st: f.wolf.state, t: +f.wolf.t.toFixed(2), x: f.wolf.x, z: f.wolf.z, h: f.wolf.heading, lane: { ...f.lane, pillar: undefined }, melt: f.melt, cracks: f.cracks, hits: f.crystalHits, breath: { ...f.breath }, beam: { n: f.beam.points.length, hitsWolf: f.beam.hitsWolf }, frosted: f.mirrors.filter((m) => m.frosted).map((m) => ({ x: m.x, z: m.z })), pillars: f.pillars.filter((p) => p.alive).length, crown: ${W}.arena.crownPoint(), pos: ${D}.pos() }; })()`);
  const side = (f, d = 15, up = 9) => { const mx = (f.lane.sx + f.lane.ex) / 2, mz = (f.lane.sz + f.lane.ez) / 2; return [[mx + f.lane.uz * d, G + up, mz - f.lane.ux * d], [mx, G + 1, mz]]; };
  const front = (f, d = 9, up = 4.5) => [[f.x + Math.sin(f.h) * d, G + up, f.z + Math.cos(f.h) * d], [f.crown.x, f.crown.y - 0.8, f.crown.z]];
  const keep = async (name, file, cam, extra = {}) => { const f = await fight(); const [c, t] = cam(f); await look(c, t, 3500); await shot(name, file); out.notes[name] = { ...extra, phase: f.phase, round: f.round, state: f.st, t: f.t, melt: +f.melt.toFixed(2), cracks: f.cracks, hits: f.hits, pillars: f.pillars, beam: f.beam, frosted: f.frosted.length, counts: await ev(`${W}.arena.counts()`) }; return f; };
  await until("(f, w) => w.state === 'crouch' && w.t >= 0.95", 2);
  await keep("crouch with the lane", "b1-crouch-lane", (f) => side(f));
  await until("(f, w) => w.state === 'charge' && w.t >= 0.15", 1);
  await keep("charge", "b2-charge", (f) => side(f));
  await until("(f, w) => w.state === 'crash' && w.t >= 0.05", 1);
  await ev(`(() => { const D = ${W}; D.still = true; D.arena.update(0.12, D.fight, ${D}.pos()); return true; })()`); // a still: the shards stay in the air
  await keep("crash into a pillar (break)", "b3-crash-break", (f) => [[f.x - Math.sin(f.h) * 2 + Math.cos(f.h) * 12, G + 6, f.z - Math.cos(f.h) * 2 - Math.sin(f.h) * 12], [f.x + Math.sin(f.h) * 2, G + 2, f.z + Math.cos(f.h) * 2]]);
  await ev(`${W}.still = false`);
  await until("(f, w) => w.state === 'dizzy' && f.crystalHits >= 2", 1);
  await keep("dizzy + crystal (2 cracks)", "b4-dizzy-crystal", (f) => front(f));
  await until("(f) => f.phase === 'mirrors' && f.beam.hitsWolf && f.melt > 0.8", 4);
  await keep("mirrors: the beam reaches the wolf", "b5-mirrors-beam", () => [at(-24, -14, 16), at(0, 0, 0)]);
  await keep("armour melting (close)", "b6-armour-melting", (f) => front(f, 11, 5));
  await until("(f, w) => w.state === 'breathWindup' && w.t >= 1.0", 2);
  await keep("the breath zone (windup)", "b7-breath-zone", (f) => [[f.breath.x - (f.x - f.breath.x) * 0.6 + 4, G + 9, f.breath.z - (f.z - f.breath.z) * 0.6 + 4], [(f.x + f.breath.x) / 2, G + 1.5, (f.z + f.breath.z) / 2]]);
  await until("(f, w) => w.state === 'breath' && w.t >= 0.25", 1);
  await keep("the breath (cone into the zone)", "b8-breath", (f) => [[f.breath.x + (f.breath.z - f.z) * 0.9, G + 6, f.breath.z - (f.breath.x - f.x) * 0.9], [(f.x + f.breath.x) / 2, G + 2, (f.z + f.breath.z) / 2]]);
  await until("(f, w) => f.phase === 'mirrors' && f.mirrors.some((m) => m.frosted) && w.state === 'armoured'", 1);
  await keep("a frosted mirror (the beam stops at it)", "b9-frosted-mirror", (f) => { const m = f.frosted[0] || { x: L.x, z: L.z }; return [[m.x - F.x * 9 + Rt.x * 5, G + 5, m.z - F.z * 9 + Rt.z * 5], [m.x, G + 1.4, m.z]]; });
  await until("(f) => f.phase === 'mirrors' && f.round === 4 && f.beam.hitsWolf && f.melt > 2.6", 6);
  await keep("round 4: armour almost gone", "b10-armour-melting-round4", (f) => front(f, 11, 5));
  await until("(f) => f.phase === 'defeated'", 6);
  await ev(`(() => { window.__cond = null; ${W}.freeze = false; return true; })()`); await sleep(6000);
  await keep("the friendly sit", "b11-friendly-sit", (f) => front(f, 10, 3.5));
  out.notes.events = await ev(`${W}.events.map((e) => e.type).filter((t, i, a) => t !== a[i - 1]).join(" ")`);
  out.notes.compilesAfterPlay = await b.compiles();
  out.notes.links = await ev("window.__links.length");
  out.logs = b.logs.slice(0, 30);
  console.log("compiles after the first play frame:", out.notes.compilesAfterPlay, "logs", out.logs.length);
} finally {
  writeFileSync(`${OUT}/drive-${GFX}.json`, JSON.stringify(out, null, 1));
  b.close();
}

// Ice Wolf Guardian trial rules in src/logic/wolfBoss.js (T125; T130: the lamp rounds replace the mirror rounds). Pure logic, stepped in Node.
// Nothing is drawn.
// Run: node --test tests/wolf-boss.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WOLF, createWolfBoss, startWolfBoss, restartWolfBoss, resetWolfBoss, updateWolfBoss, damageWolfBoss, wolfBar,
  lampShotClear,
} from "../src/logic/wolfBoss.js";

const DT = 1 / 60;
const RADIUS = 0.35; // Mikha's radius (src/config.json)
const WALK = 4; // m/s (src/config.json walkSpeed)

// Test layout: a round frozen lake r 18 at the origin, the wolf at the north side, 6 pillars on a ring of 7 m. Round 3: 3 lamps
// round the edge, the wolf at (10, 6); round 4: 4 lamps, the wolf at (-4, 10).
const PILLARS = [0, 60, 120, 180, 240, 300].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.round(Math.cos(a) * 7 * 100) / 100, z: Math.round(Math.sin(a) * 7 * 100) / 100, r: 1.0 };
});
const DEF = {
  arena: { x: 0, z: 0, r: 18 },
  groundY: 0,
  wolfHome: { x: 0, z: 12 },
  pillars: PILLARS,
  lamps1: [{ x: -12, z: 8 }, { x: -6, z: -14 }, { x: 14, z: -6 }],
  lamps2: [{ x: 14, z: 4 }, { x: 4, z: -14 }, { x: -14, z: -4 }, { x: -9, z: 12 }],
  wolfSpot1: { x: 10, z: 6 },
  wolfSpot2: { x: -4, z: 10 },
};

// Seeded PRNG (mulberry32).
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fresh = (seed = 1) => createWolfBoss(DEF, mulberry32(seed));
const step = (b, feet) => updateWolfBoss(b, DT, feet, RADIUS);

// Step until pred(b) (or fail). Feet may be a function of b. Returns the events seen.
function until(b, pred, feet, limit = 60 * 120) {
  const events = [];
  for (let i = 0; i < limit; i++) {
    if (pred(b)) return events;
    events.push(...step(b, typeof feet === "function" ? feet(b) : feet));
  }
  assert.ok(pred(b), "condition reached");
  return events;
}

// Where the bot stands to light a lamp: 6 m from it toward the lake middle (turned when the wolf is in the way).
function lampSpot(b, l) {
  const base = Math.atan2(-l.x, -l.z);
  for (const off of [0, 0.5, -0.5, 1, -1]) {
    const p = { x: l.x + Math.sin(base + off) * 6, z: l.z + Math.cos(base + off) * 6 };
    if (lampShotClear(p, l, { wolf: b.wolf, lamps: b.lamps })) return p;
  }
  return null;
}

/**
 * A scripted player. Walks at 4 m/s. Matador: stands in front of a pillar (between it and the wolf), keeps still while the
 * lane can re-aim, steps aside in the fixed part, shoots the crystal while dizzy. Lamps: walks to the nearest unlit lamp and
 * lights it from within WOLF.lampReach with a clear line, walks out of breath zones. `shotEvery` = s between shots; `think` = s it
 * waits before acting after a change.
 */
function playBot(b, { shotEvery = 0.4, think = 0, limit = 60 * 60 * 15, stopAt = (x) => x.phase === "defeated" } = {}) {
  const feet = { x: 0, y: 0, z: 0 };
  const log = { time: 0, hits: [], events: [], results: [], bars: [], crashes: 0, slides: 0 };
  let shotCd = 0, stand = null, standKey = -1, waitT = 0, wasState = "";
  const moveTo = (x, z, dt) => {
    const dx = x - feet.x, dz = z - feet.z, d = Math.hypot(dx, dz);
    const s = Math.min(d, WALK * dt);
    if (d > 1e-9) { feet.x += (dx / d) * s; feet.z += (dz / d) * s; }
    return d <= 1e-6;
  };
  let watchCount = 0;
  for (let i = 0; i < limit && !stopAt(b); i++) {
    const w = b.wolf;
    if (w.state !== wasState) { if (w.state === "watch") watchCount++; wasState = w.state; waitT = think; }
    waitT -= DT;
    shotCd -= DT;
    if (b.phase === "matador") {
      if (w.state === "watch" && standKey !== watchCount) {
        standKey = watchCount;
        // the closest live pillar at least 7 m from the wolf; stand 2 m in front of it
        const live = b.pillars.filter((p) => p.alive);
        const far = live.filter((p) => Math.hypot(p.x - w.x, p.z - w.z) >= 7);
        const pool = far.length ? far : live;
        pool.sort((p, q) => Math.hypot(p.x - w.x, p.z - w.z) - Math.hypot(q.x - w.x, q.z - w.z));
        const p = pool[0];
        const d = Math.hypot(p.x - w.x, p.z - w.z), ux = (p.x - w.x) / d, uz = (p.z - w.z) / d;
        stand = { x: p.x - ux * (p.r + 1.0), z: p.z - uz * (p.r + 1.0) };
      }
      const L = b.lane;
      const fixed = (w.state === "crouch" && L.locked) || w.state === "charge";
      if (fixed) {
        // step aside: perpendicular to the lane, to the side nearer the arena centre
        let px = L.uz, pz = -L.ux;
        const ox = feet.x - L.sx, oz = feet.z - L.sz;
        const along = ox * L.ux + oz * L.uz;
        const cx = L.sx + L.ux * along, cz = L.sz + L.uz * along;
        if (px * (DEF.arena.x - cx) + pz * (DEF.arena.z - cz) < 0) { px = -px; pz = -pz; }
        moveTo(cx + px * 3, cz + pz * 3, DT);
      } else if (w.state !== "crouch" && stand && waitT <= 0) moveTo(stand.x, stand.z, DT);
      if (b.crystalTarget.alive && shotCd <= 0 && waitT <= 0) {
        log.results.push(damageWolfBoss(b, b.crystalTarget));
        shotCd = shotEvery;
      }
    } else if (b.phase === "lamps") {
      const br = b.breath;
      if (br.active && Math.hypot(feet.x - br.x, feet.z - br.z) < br.r + 1.0) {
        let dx = feet.x - br.x, dz = feet.z - br.z, d = Math.hypot(dx, dz);
        if (d < 1e-6) { dx = -b.wolf.x; dz = -b.wolf.z; d = Math.hypot(dx, dz) || 1; } // zone right on her: walk away from the wolf
        moveTo(br.x + (dx / d) * (br.r + 1.5), br.z + (dz / d) * (br.r + 1.5), DT);
      } else if (!br.active && waitT <= 0) {
        const l = b.lamps.filter((x) => !x.lit).sort((p, q) => Math.hypot(p.x - feet.x, p.z - feet.z) - Math.hypot(q.x - feet.x, q.z - feet.z))[0];
        const spot = l && lampSpot(b, l);
        if (spot) moveTo(spot.x, spot.z, DT);
      }
      if (shotCd <= 0 && waitT <= 0) {
        const l = b.lamps.find((x) => !x.lit && Math.hypot(x.x - feet.x, x.z - feet.z) <= WOLF.lampReach && lampShotClear(feet, x, { wolf: b.wolf, lamps: b.lamps }));
        if (l) { log.results.push(damageWolfBoss(b, l.target)); shotCd = shotEvery; }
      }
    }
    const ev = step(b, feet);
    log.time += DT;
    for (const e of ev) {
      log.events.push(e.type);
      if (e.type === "hit") log.hits.push(e);
      if (e.type === "crash") log.crashes++;
      if (e.type === "slide") log.slides++;
    }
    log.bars.push(wolfBar(b));
  }
  return log;
}

// Matador: start a fight, wait for the crouch with Mikha standing at `at`.
function toCrouch(b, at) {
  if (b.phase === "idle") startWolfBoss(b);
  return until(b, (x) => x.wolf.state === "crouch", at);
}

// The stand spot in front of pillar p as seen from the wolf, and the sideways unit vector.
function frontOf(b, p, gap = 2.0) {
  const w = b.wolf, d = Math.hypot(p.x - w.x, p.z - w.z), ux = (p.x - w.x) / d, uz = (p.z - w.z) / d;
  return { x: p.x - ux * gap, y: 0, z: p.z - uz * gap, sx: uz, sz: -ux };
}

// Bring a fight to round n (3 or 4) at its start, with the bot.
function toRound(b, n) {
  if (b.phase === "idle") startWolfBoss(b);
  playBot(b, { stopAt: (x) => x.round === n && x.phase !== "pause" });
  assert.equal(b.round, n);
  return b;
}

// ---------- full fight ----------

test("bot plays the whole fight: matador, matador, lamps, lamps -> defeated, never hit", () => {
  const b = fresh();
  const targets = b.targets.slice();
  const body = b.bodyTarget, crystal = b.crystalTarget;
  assert.equal(b.phase, "idle");
  assert.equal(b.wolf.state, "idle");
  startWolfBoss(b);
  assert.equal(b.phase, "matador");
  assert.equal(b.round, 1);
  const log = playBot(b);
  assert.equal(b.phase, "defeated");
  assert.equal(b.wolf.state, "defeated");
  assert.deepEqual(log.hits, [], "a careful player is never hit");
  assert.equal(log.crashes, 6, "3 crashes in each matador round");
  assert.equal(log.events.filter((e) => e === "crack").length, 6);
  assert.equal(log.events.filter((e) => e === "armourMelt").length, 2);
  assert.equal(log.events.filter((e) => e === "defeated").length, 1);
  const phases = [];
  for (const e of log.events) if (e === "phase") phases.push(e);
  assert.equal(phases.length, 3, "three 'phase' events: rounds 2, 3, 4 start");
  assert.equal(log.results.filter((r) => r === "lit").length, 3 + 4, "every lamp lit once");
  assert.equal(log.events.filter((e) => e === "lampLit").length, 7);
  assert.equal(log.events.filter((e) => e === "allLit").length, 2);
  // identity kept, all targets dead at the end, no more hits
  assert.deepEqual(b.targets, targets);
  assert.equal(b.bodyTarget, body);
  assert.equal(b.crystalTarget, crystal);
  assert.ok(b.targets.every((t) => !t.alive));
  assert.equal(damageWolfBoss(b, b.crystalTarget), "ignored");
  for (let i = 0; i < 600; i++) assert.deepEqual(step(b, { x: b.wolf.x, y: 0, z: b.wolf.z }), []);
  // bar rises 0 -> 1, never falls
  assert.equal(log.bars.at(-1), 1);
  for (let i = 1; i < log.bars.length; i++) assert.ok(log.bars[i] >= log.bars[i - 1] - 1e-12, "bar never falls");
  console.log(`  wolf fight, quick bot: ${log.time.toFixed(1)} s game time`);
});

test("a calm bot (a shot every 1.2 s, 1 s to react) also wins; game time logged", () => {
  const b = fresh();
  startWolfBoss(b);
  const log = playBot(b, { shotEvery: 1.2, think: 1.0 });
  assert.equal(b.phase, "defeated");
  console.log(`  wolf fight, calm bot: ${log.time.toFixed(1)} s game time, hits ${log.hits.length}`);
});

test("deterministic with a seeded rng: two runs give the same events", () => {
  const a = fresh(7), c = fresh(7);
  startWolfBoss(a); startWolfBoss(c);
  const la = playBot(a), lc = playBot(c);
  assert.deepEqual(la.events, lc.events);
  assert.equal(la.time, lc.time);
});

// ---------- matador ----------

test("re-aim: moving early makes the lane follow her and restarts the crouch", () => {
  const b = fresh();
  const at = { x: 0, y: 0, z: 2 };
  toCrouch(b, at);
  assert.ok(b.lane.active);
  assert.ok(Math.abs(b.lane.aimX - 0) < 1e-9 && Math.abs(b.lane.aimZ - 2) < 1e-9, "lane aims at her");
  assert.ok(b.lane.warn > 0 && b.lane.warn < 1);
  // small moves inside the circle do not re-aim
  let ev = until(b, (x) => x.wolf.t > 0.3, { x: 0.8, y: 0, z: 2 });
  assert.ok(!ev.some((e) => e.type === "reaim"));
  // a big move in the free part re-aims and the crouch starts again
  const moved = { x: 5, y: 0, z: 2 };
  ev = step(b, moved);
  assert.ok(ev.some((e) => e.type === "reaim"));
  assert.equal(b.wolf.state, "crouch");
  assert.ok(b.wolf.t < 0.05, "crouch timer restarted");
  assert.ok(Math.abs(b.lane.aimX - 5) < 1e-9);
  // the lane points from the wolf through her to the edge
  const L = b.lane;
  assert.ok(Math.abs(Math.hypot(L.ex - DEF.arena.x, L.ez - DEF.arena.z) - (DEF.arena.r - WOLF.edgeMargin)) < 1e-6);
  const cross = (5 - L.sx) * L.uz - (2 - L.sz) * L.ux;
  assert.ok(Math.abs(cross) < 1e-9);
  assert.equal(L.width, WOLF.laneWidth);
  // walking on keeps it re-aiming: no charge
  const walker = { x: 5, y: 0, z: 2 };
  ev = until(b, () => walker.x < -6, () => { walker.x -= WALK * DT; return walker; }, 60 * 5);
  assert.ok(!ev.some((e) => e.type === "charge"), "no charge while she keeps walking");
});

test("re-aim: standing still, then stepping aside in the fixed part -> crash into the pillar, no hit", () => {
  const b = fresh();
  startWolfBoss(b);
  const p = b.pillars[2]; // (-3.5, 6.06), the wolf is at (0, 12)
  const f = frontOf(b, p);
  const evA = toCrouch(b, f);
  let ev = until(b, (x) => x.lane.locked, f);
  assert.ok(!ev.some((e) => e.type === "reaim"));
  assert.ok(Math.abs(b.lane.aimX - f.x) < 1e-9);
  // step aside 3 m (at walking speed) in the fixed part: the lane stays fixed
  const side = { x: f.x, y: 0, z: f.z };
  let moved = 0;
  ev = until(b, (x) => x.wolf.state === "dizzy", () => {
    if (moved < 3) { side.x += f.sx * WALK * DT; side.z += f.sz * WALK * DT; moved += WALK * DT; }
    return side;
  });
  assert.ok(!ev.some((e) => e.type === "reaim"), "no re-aim in the fixed part");
  assert.ok(!ev.some((e) => e.type === "hit"), "she stepped aside in time");
  const crash = ev.find((e) => e.type === "crash");
  assert.ok(crash && crash.pillar === p, "crashed into that pillar");
  assert.ok(ev.some((e) => e.type === "pillarBreak" && e.pillar === p));
  assert.equal(p.alive, false, "the broken pillar is gone");
  assert.ok(!evA.some((e) => e.type === "crash"));
  assert.ok(b.crystalTarget.alive && !b.bodyTarget.alive);
});

test("no pillar on the lane: the wolf slides to the edge, turns round, recovers, watches again; no crash", () => {
  const b = fresh();
  startWolfBoss(b);
  toCrouch(b, { x: 0, y: 0, z: 0 }); // lane along x = 0, between the pillars
  until(b, (x) => x.lane.locked, { x: 0, y: 0, z: 0 });
  const aside = { x: 5, y: 0, z: 0 };
  const ev = until(b, (x) => x.wolf.state === "recover", aside);
  assert.ok(ev.some((e) => e.type === "slide"));
  assert.ok(!ev.some((e) => e.type === "crash" || e.type === "hit"));
  assert.ok(Math.abs(Math.hypot(b.wolf.x, b.wolf.z) - (DEF.arena.r - WOLF.edgeMargin)) < 1e-6, "at the lane end");
  assert.ok(Math.abs(Math.cos(b.wolf.heading) - 1) < 1e-6, "turned round (faces +z)");
  assert.ok(b.pillars.every((p) => p.alive));
  until(b, (x) => x.wolf.state === "watch", aside);
  assert.equal(b.crystalTarget.alive, false);
});

test("all pillars broken before the round is done -> they all grow back", () => {
  const b = fresh();
  startWolfBoss(b);
  const p = b.pillars[2];
  const f = frontOf(b, p);
  toCrouch(b, f);
  until(b, (x) => x.lane.locked, f);
  const aside = { x: f.x + f.sx * 3, y: 0, z: f.z + f.sz * 3 };
  until(b, (x) => x.wolf.state === "dizzy", aside);
  for (const q of b.pillars) q.alive = false; // as if all were broken
  const ev = until(b, (x) => x.wolf.state === "watch", aside);
  assert.ok(ev.some((e) => e.type === "pillarsBack"));
  assert.ok(b.pillars.every((q) => q.alive));
});

test("pillars grow back between the two matador rounds", () => {
  const b = fresh();
  startWolfBoss(b);
  playBot(b, { stopAt: (x) => x.phase === "pause" });
  assert.equal(b.round, 1);
  assert.equal(b.pillars.filter((p) => !p.alive).length, 3);
  const ev = until(b, (x) => x.phase === "matador", { x: 0, y: 0, z: 0 });
  assert.deepEqual(ev.filter((e) => e.type === "phase").map((e) => e.round), [2]);
  assert.equal(b.round, 2);
  assert.ok(b.pillars.every((p) => p.alive));
  assert.equal(b.cracks, 0);
});

test("charge hit only once per charge; jumping does not dodge it", () => {
  for (const y of [0, 1.6]) { // standing / at the top of a jump (jumpHeight 1.6)
    const b = fresh();
    const at = { x: 0, y: 0, z: 0 };
    toCrouch(b, at);
    const ev = until(b, (x) => x.wolf.state === "recover", { x: 0, y, z: 0 });
    assert.equal(ev.filter((e) => e.type === "hit").length, 1, `one hit (feet y ${y})`);
    assert.deepEqual(ev.find((e) => e.type === "hit"), { type: "hit", source: "charge" });
  }
  // the next charge can hit again
  const b = fresh();
  const at = { x: 0, y: 0, z: 0 };
  toCrouch(b, at);
  until(b, (x) => x.wolf.state === "recover", at);
  // wolf now at the south edge facing north; stay on its way (not near a pillar line)
  const at2 = { x: 0, y: 0, z: 2 };
  until(b, (x) => x.wolf.state === "crouch", at2);
  const ev = until(b, (x) => x.wolf.state === "recover" || x.wolf.state === "dizzy", at2);
  assert.equal(ev.filter((e) => e.type === "hit").length, 1);
});

test("off the lane (beside the wolf's body) is safe", () => {
  const b = fresh();
  toCrouch(b, { x: 0, y: 0, z: 0 });
  until(b, (x) => x.lane.locked, { x: 0, y: 0, z: 0 });
  const edge = WOLF.laneWidth / 2 + RADIUS;
  const ev = until(b, (x) => x.wolf.state === "recover", { x: edge + 0.05, y: 0, z: 0 });
  assert.ok(!ev.some((e) => e.type === "hit"));
});

// ---------- shots ----------

test("shots: bounce off the wolf when not dizzy; crack after 4 crystal hits; partial hits are kept", () => {
  const b = fresh();
  assert.equal(damageWolfBoss(b, b.bodyTarget), "ignored", "idle");
  startWolfBoss(b);
  assert.equal(b.wolf.state, "watch");
  assert.equal(damageWolfBoss(b, b.bodyTarget), "bounce");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "ignored", "crystal only while dizzy");
  const crashAt = (idx) => {
    const p = b.pillars[idx];
    const f = frontOf(b, p);
    until(b, (x) => x.wolf.state === "crouch", f);
    until(b, (x) => x.lane.locked, f);
    until(b, (x) => x.wolf.state === "dizzy", { x: f.x + f.sx * 3, y: 0, z: f.z + f.sz * 3 });
    return { x: f.x + f.sx * 3, y: 0, z: f.z + f.sz * 3 };
  };
  let aside = crashAt(2);
  assert.ok(b.crystalTarget.alive);
  assert.equal(damageWolfBoss(b, b.bodyTarget), "ignored", "the body target is off while dizzy");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "hit");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "hit");
  assert.equal(b.crystalHits, 2);
  // the wolf wakes before the crack: hits kept
  let ev = until(b, (x) => x.wolf.state === "recover", aside);
  assert.ok(ev.some((e) => e.type === "wake"));
  assert.equal(b.crystalHits, 2);
  assert.equal(b.cracks, 0);
  until(b, (x) => x.wolf.state === "watch", aside);
  // next crash: 2 more hits crack it
  const live = b.pillars.map((p, i) => i).filter((i) => b.pillars[i].alive && Math.hypot(b.pillars[i].x - b.wolf.x, b.pillars[i].z - b.wolf.z) > 6);
  aside = crashAt(live[0]);
  assert.equal(damageWolfBoss(b, b.crystalTarget), "hit");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "hit");
  assert.equal(b.cracks, 1);
  assert.equal(b.crystalHits, 0);
  assert.equal(b.wolf.state, "recover", "a crack wakes the wolf");
  assert.equal(b.crystalTarget.alive, false);
  ev = step(b, aside);
  assert.deepEqual(ev.filter((e) => e.type === "crack"), [{ type: "crack", cracks: 1 }]);
  assert.ok(wolfBar(b) > 0 && wolfBar(b) < 0.25);
});

test("lamps: the armoured wolf bounces shots; one shot lights a lamp; a lit lamp is no target any more", () => {
  const b = toRound(fresh(), 3);
  assert.equal(b.phase, "lamps");
  assert.equal(b.wolf.state, "armoured");
  assert.deepEqual({ x: b.wolf.x, z: b.wolf.z }, DEF.wolfSpot1);
  assert.ok(b.pillars.every((p) => !p.alive), "pillars are gone");
  assert.equal(b.lamps.length, 3);
  assert.ok(b.lamps.every((l) => !l.lit && l.target.alive), "round 3 starts with every lamp dark and shootable");
  assert.ok(b.lampSets[1].every((l) => !l.target.alive), "round-4 lamps not yet active");
  assert.equal(damageWolfBoss(b, b.bodyTarget), "bounce");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "ignored");
  const L = b.lamps[1];
  assert.equal(damageWolfBoss(b, L.target), "lit");
  assert.equal(L.lit, true);
  assert.equal(L.target.alive, false, "a lit lamp is no target");
  assert.equal(damageWolfBoss(b, L.target), "ignored", "a second shot does nothing");
  assert.deepEqual(b.beams.map((x) => x.lamp), [L], "its own moonbeam at once");
  assert.deepEqual([b.beams[0].x1, b.beams[0].z1], [b.wolf.x, b.wolf.z], "the beam ends at the wolf");
  const ev = step(b, { x: -15, y: 0, z: 0 });
  assert.deepEqual(ev.filter((e) => e.type === "lampLit").map((e) => [e.lamp, e.lit, e.total]), [[L, 1, 3]]);
  assert.equal(b.melt, 0, "no melting before all are lit");
  assert.equal(damageWolfBoss(b, b.lampSets[1][0].target), "ignored", "another round's lamp");
});

test("a lit lamp stays lit through breaths and the whole round; the breath never changes the lamps", () => {
  const b = toRound(fresh(), 3);
  damageWolfBoss(b, b.lamps[0].target);
  damageWolfBoss(b, b.lamps[2].target);
  const snap = () => b.lamps.map((l) => l.lit).join();
  const want = snap();
  assert.equal(want, "true,false,true");
  let breaths = 0, hits = 0;
  for (let i = 0; i < Math.round(40 / DT); i++) { // stand in every zone: 40 s, several breaths, hits
    for (const e of step(b, { x: -15, y: 0, z: 0 })) { if (e.type === "breath") breaths++; if (e.type === "hit") hits++; assert.notEqual(e.type, "frost"); }
    assert.equal(snap(), want, "lamps unchanged");
    assert.equal(b.beams.length, 2);
  }
  assert.ok(breaths >= 4 && hits >= 4, `breaths ${breaths}, hits ${hits}`);
  assert.equal(b.phase, "lamps");
  assert.equal(b.melt, 0, "two of three lamps: no melting");
});

test("the armour melts only when every lamp is lit (meltTime), then the round ends; no breath while it melts", () => {
  const b = toRound(fresh(), 4);
  assert.equal(b.lamps.length, 4);
  const at = { x: 0, y: 0, z: -2 };
  for (const l of b.lamps.slice(0, 3)) assert.equal(damageWolfBoss(b, l.target), "lit");
  for (let i = 0; i < 300; i++) step(b, at);
  assert.equal(b.melt, 0);
  assert.equal(b.melting, false);
  const bar3 = wolfBar(b);
  assert.ok(bar3 > 0.75 && bar3 < 1, `bar ${bar3}`);
  until(b, (x) => x.wolf.state === "breathWindup", at);
  assert.equal(damageWolfBoss(b, b.lamps[3].target), "lit");
  assert.equal(b.melting, true);
  assert.equal(b.breath.active, false, "the last lamp stops the breath");
  assert.equal(b.wolf.state, "armoured");
  let ev = step(b, at);
  assert.ok(ev.some((e) => e.type === "allLit" && e.round === 4));
  ev = until(b, (x) => x.melt >= WOLF.meltTime - 0.05, at);
  assert.equal(b.phase, "lamps");
  assert.ok(!ev.some((e) => e.type === "breathWindup" || e.type === "hit"), "no breath while it melts");
  assert.ok(!ev.some((e) => e.type === "armourMelt"));
  ev = until(b, (x) => x.phase === "defeated", at, 30);
  assert.ok(ev.some((e) => e.type === "armourMelt"));
  assert.ok(ev.some((e) => e.type === "defeated"));
  assert.ok(Math.abs(WOLF.meltTime - 3.5) < 1, "about 3-4 s");
  assert.equal(wolfBar(b), 1);
});

test("frost breath: red zone at her feet, hit only inside it, dodge only", () => {
  const b = toRound(fresh(), 3);
  const at = { x: -12, y: 0, z: -2 };
  let ev = until(b, (x) => x.wolf.state === "breathWindup", at);
  assert.ok(ev.some((e) => e.type === "breathWindup"));
  assert.ok(b.breath.active);
  assert.ok(Math.abs(b.breath.x - at.x) < 1e-9 && Math.abs(b.breath.z - at.z) < 1e-9);
  assert.equal(b.breath.r, WOLF.breathRadius);
  // inside the zone: hit
  ev = until(b, (x) => x.wolf.state === "breath", { x: at.x + 1.5, y: 0, z: at.z });
  assert.deepEqual(ev.filter((e) => e.type === "hit"), [{ type: "hit", source: "breath" }]);
  assert.ok(b.lamps.every((l) => !l.lit));
  // next breath: outside the zone, no hit; a jump high above the zone is also safe
  until(b, (x) => x.wolf.state === "armoured", at);
  until(b, (x) => x.wolf.state === "breathWindup", at);
  ev = until(b, (x) => x.wolf.state === "breath", { x: at.x + 2.2, y: 0, z: at.z });
  assert.ok(!ev.some((e) => e.type === "hit"));
  until(b, (x) => x.wolf.state === "armoured", at);
  until(b, (x) => x.wolf.state === "breathWindup", at);
  ev = until(b, (x) => x.wolf.state === "breath", { x: at.x, y: 1.4, z: at.z });
  assert.ok(!ev.some((e) => e.type === "hit"));
});

test("breath comes every ~7 s in round 3 and ~6 s in round 4, with a rising warning level", () => {
  for (const [round, every] of [[3, WOLF.breathEvery[0]], [4, WOLF.breathEvery[1]]]) {
    const b = toRound(fresh(), round);
    const at = { x: 0, y: 0, z: 0 };
    let t = 0;
    const times = [];
    let warnPrev = -1, rising = true;
    for (let i = 0; i < Math.round(30 / DT); i++) {
      t += DT;
      for (const e of step(b, at)) if (e.type === "breathWindup") times.push(t);
      if (b.wolf.state === "breathWindup") { if (b.breath.warn < warnPrev - 1e-12) rising = false; warnPrev = b.breath.warn; } else warnPrev = -1;
    }
    assert.ok(rising);
    assert.ok(Math.abs(times[0] - every) < 0.05, `first breath after ${every} s`);
    const gap = WOLF.breathWindup + WOLF.breathTime + every;
    for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i] - times[i - 1] - gap) < 0.05);
  }
});

test("each lamp round starts with every lamp dark (round 4 too, after round 3 was lit)", () => {
  const b = fresh();
  startWolfBoss(b);
  playBot(b, { stopAt: (x) => x.round === 3 && x.phase === "pause" });
  assert.ok(b.lampSets[0].every((l) => l.lit), "round 3 was lit");
  playBot(b, { stopAt: (x) => x.round === 4 && x.phase === "lamps" });
  assert.ok(b.lamps.every((l) => !l.lit && l.target.alive));
  assert.equal(b.beams.length, 0);
  assert.equal(b.melt, 0);
});

test("lampShotClear: the wolf's body, another lamp or a standing pillar on the line blocks the shot", () => {
  const lamp = { x: 10, z: 0 };
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp), true);
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp, { wolf: { x: 5, z: 0.5 } }), false);
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp, { wolf: { x: 5, z: 3 } }), true);
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp, { lamps: [lamp, { x: 4, z: 0.2 }] }), false);
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp, { pillars: [{ x: 4, z: 0, r: 1, alive: false }] }), true);
  assert.equal(lampShotClear({ x: 0, z: 0 }, lamp, { pillars: [{ x: 4, z: 0, r: 1, alive: true }] }), false);
});

// ---------- restart, bar, dt ----------

test("restartWolfBoss returns to round 1 with a clean state (all lamps dark); resetWolfBoss goes idle", () => {
  const b = toRound(fresh(), 4);
  damageWolfBoss(b, b.lamps[0].target);
  damageWolfBoss(b, b.lamps[1].target);
  for (let i = 0; i < 100; i++) step(b, { x: 0, y: 0, z: 0 });
  restartWolfBoss(b);
  assert.equal(b.phase, "matador");
  assert.equal(b.round, 1);
  assert.equal(b.cracks, 0);
  assert.equal(b.crystalHits, 0);
  assert.equal(b.melt, 0);
  assert.equal(b.wolf.state, "watch");
  assert.deepEqual({ x: b.wolf.x, z: b.wolf.z }, DEF.wolfHome);
  assert.ok(b.pillars.every((p) => p.alive));
  assert.deepEqual(b.lamps, []);
  assert.deepEqual(b.beams, []);
  for (const set of b.lampSets) for (const l of set) { assert.equal(l.lit, false); assert.equal(l.target.alive, false); }
  assert.equal(b.breath.active, false);
  assert.equal(b.lane.active, false);
  assert.equal(wolfBar(b), 0);
  // and the fight can be won again
  playBot(b);
  assert.equal(b.phase, "defeated");
  restartWolfBoss(b);
  assert.equal(b.phase, "defeated", "defeated stays");

  const c = fresh();
  restartWolfBoss(c);
  assert.equal(c.phase, "idle", "idle stays");
  startWolfBoss(c);
  for (let i = 0; i < 300; i++) step(c, { x: 0, y: 0, z: 0 });
  resetWolfBoss(c);
  assert.equal(c.phase, "idle");
  assert.equal(c.wolf.state, "idle");
  assert.ok(c.targets.every((t) => !t.alive));
  assert.deepEqual(step(c, { x: 0, y: 0, z: 0 }), []);
  startWolfBoss(c);
  assert.equal(c.phase, "matador");
});

test("wolfBar: 0 idle, quarters per round, 1 at the end", () => {
  const b = fresh();
  assert.equal(wolfBar(b), 0);
  startWolfBoss(b);
  assert.equal(wolfBar(b), 0);
  playBot(b, { stopAt: (x) => x.phase === "pause" });
  assert.equal(wolfBar(b), 0.25);
  playBot(b, { stopAt: (x) => x.round === 3 && x.phase === "lamps" });
  assert.equal(wolfBar(b), 0.5);
  playBot(b);
  assert.equal(wolfBar(b), 1);
});

test("NaN / negative / huge dt and bad feet are safe", () => {
  const b = fresh();
  startWolfBoss(b);
  const before = JSON.stringify({ w: b.wolf, t: b.time });
  for (const dt of [NaN, -1, 0, undefined, -Infinity]) assert.deepEqual(updateWolfBoss(b, dt, { x: 0, y: 0, z: 0 }, RADIUS), []);
  assert.equal(JSON.stringify({ w: b.wolf, t: b.time }), before);
  updateWolfBoss(b, Infinity, { x: 0, y: 0, z: 0 }, RADIUS);
  assert.ok(b.time <= 0.1 + 1e-12, "a long frame is cut");
  for (let i = 0; i < 600; i++) updateWolfBoss(b, DT, { x: NaN, y: NaN, z: NaN }, NaN);
  for (let i = 0; i < 600; i++) updateWolfBoss(b, DT, null, RADIUS);
  for (const v of [b.wolf.x, b.wolf.z, b.wolf.heading, b.lane.sx, b.lane.ex, b.lane.ez]) assert.ok(Number.isFinite(v));
  const r = toRound(fresh(), 3);
  for (let i = 0; i < 900; i++) updateWolfBoss(r, DT, { x: NaN, y: 0, z: 0 }, RADIUS);
  assert.ok(Number.isFinite(r.breath.x) && Number.isFinite(r.breath.z));
  assert.ok(Number.isFinite(wolfBar(r)));
});

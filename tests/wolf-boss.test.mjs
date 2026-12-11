// Ice Wolf Guardian trial rules in src/logic/wolfBoss.js (T125). Pure logic, stepped in Node. Nothing is drawn.
// Run: node --test tests/wolf-boss.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WOLF, createWolfBoss, startWolfBoss, restartWolfBoss, resetWolfBoss, updateWolfBoss, damageWolfBoss, wolfBar,
  traceBeamPath, stepHeading,
} from "../src/logic/wolfBoss.js";

const DT = 1 / 60;
const RADIUS = 0.35; // Mikha's radius (src/config.json)
const WALK = 4; // m/s (src/config.json walkSpeed)

// Test layout: a round frozen lake r 18 at the origin, the wolf at the north side, 6 pillars on a ring of 7 m, the moonstone
// at the south edge shining north. Phase 3: moon -> A (0,-8) -> B (10,-8) -> wolf (10,6). Phase 4: moon -> A (0,-8) ->
// B (-10,-8) -> C (-10,4) -> wolf (-4,10). One decoy mirror in each set.
const PILLARS = [0, 60, 120, 180, 240, 300].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.round(Math.cos(a) * 7 * 100) / 100, z: Math.round(Math.sin(a) * 7 * 100) / 100, r: 1.0 };
});
const DEF = {
  arena: { x: 0, z: 0, r: 18 },
  groundY: 0,
  wolfHome: { x: 0, z: 12 },
  pillars: PILLARS,
  moon: { x: 0, z: -17, dir: 0 },
  mirrors1: [{ x: 0, z: -8, step: 0 }, { x: 10, z: -8, step: 6 }, { x: -8, z: 0, step: 3 }],
  mirrors2: [{ x: 0, z: -8, step: 0 }, { x: -10, z: -8, step: 2 }, { x: -10, z: 4, step: 4 }, { x: 4, z: -4, step: 5 }],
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

// Brute force over the mirror steps: the solutions (step vectors) that put the beam on the wolf.
function solutions(mirrorDefs, wolf) {
  const ms = mirrorDefs.map((m) => ({ x: m.x, z: m.z, r: WOLF.mirrorRadius, step: 0, frosted: false }));
  const out = [];
  for (let c = 0; c < WOLF.mirrorSteps ** ms.length; c++) {
    let k = c;
    for (const m of ms) { m.step = k % WOLF.mirrorSteps; k = Math.floor(k / WOLF.mirrorSteps); }
    const t = traceBeamPath(DEF.moon, ms, wolf, DEF.arena);
    if (t.hitsWolf) out.push({ steps: ms.map((m) => m.step), used: t.used.length });
  }
  return out;
}

// The fewest shots from the current steps to a solution.
function bestSolution(b) {
  const spot = b.round === 3 ? DEF.wolfSpot1 : DEF.wolfSpot2;
  const defs = b.round === 3 ? DEF.mirrors1 : DEF.mirrors2;
  let best = null, cost = Infinity;
  for (const s of solutions(defs, spot)) {
    const c = s.steps.reduce((n, st, i) => n + ((st - b.mirrors[i].step + 8) % 8), 0);
    if (c < cost) { cost = c; best = s.steps; }
  }
  return best;
}

/**
 * A scripted player. Walks at 4 m/s. Matador: stands in front of a pillar (between it and the wolf), keeps still while the
 * lane can re-aim, steps aside in the fixed part, shoots the crystal while dizzy. Mirrors: defrosts, turns mirrors to a
 * solution, walks out of breath zones. `shotEvery` = s between shots; `think` = s it waits before acting after a change.
 */
function playBot(b, { shotEvery = 0.4, think = 0, limit = 60 * 60 * 15, stopAt = (x) => x.phase === "defeated" } = {}) {
  const feet = { x: 0, y: 0, z: 0 };
  const log = { time: 0, hits: [], events: [], results: [], bars: [], crashes: 0, slides: 0 };
  let shotCd = 0, stand = null, standKey = -1, waitT = 0, solution = null, solRound = 0, wasState = "";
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
    } else if (b.phase === "mirrors") {
      if (solRound !== b.round) { solRound = b.round; solution = bestSolution(b); }
      const br = b.breath;
      if (br.active && Math.hypot(feet.x - br.x, feet.z - br.z) < br.r + 1.0) {
        let dx = feet.x - br.x, dz = feet.z - br.z, d = Math.hypot(dx, dz);
        if (d < 1e-6) { dx = -b.wolf.x; dz = -b.wolf.z; d = Math.hypot(dx, dz) || 1; } // zone right on her: walk away from the wolf
        moveTo(br.x + (dx / d) * (br.r + 1.5), br.z + (dz / d) * (br.r + 1.5), DT);
      }
      if (shotCd <= 0 && waitT <= 0) {
        const frosted = b.mirrors.find((m) => m.frosted);
        const wrong = b.mirrors.find((m, k) => m.step !== solution[k]);
        const m = frosted || (!b.beam.hitsWolf ? wrong : null);
        if (m) { log.results.push(damageWolfBoss(b, m.target)); shotCd = shotEvery; }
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

test("bot plays the whole fight: matador, matador, mirrors, mirrors -> defeated, never hit", () => {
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
  assert.equal(log.results.filter((r) => r === "turn").length >= 4 + 5, true, "the mirrors were turned");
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

test("mirrors: the armoured wolf bounces shots; a shot turns a mirror one step; frosted mirror: one shot defrosts", () => {
  const b = toRound(fresh(), 3);
  assert.equal(b.phase, "mirrors");
  assert.equal(b.wolf.state, "armoured");
  assert.deepEqual({ x: b.wolf.x, z: b.wolf.z }, DEF.wolfSpot1);
  assert.ok(b.pillars.every((p) => !p.alive), "pillars are gone");
  assert.equal(damageWolfBoss(b, b.bodyTarget), "bounce");
  assert.equal(damageWolfBoss(b, b.crystalTarget), "ignored");
  const m = b.mirrors[1];
  assert.ok(m.target.alive);
  assert.ok(b.mirrorSets[1].every((x) => !x.target.alive), "phase-4 mirrors not yet active");
  assert.equal(damageWolfBoss(b, m.target), "turn");
  assert.equal(m.step, 7);
  assert.equal(damageWolfBoss(b, m.target), "turn");
  assert.equal(m.step, 0);
  m.frosted = true;
  assert.equal(damageWolfBoss(b, m.target), "defrost");
  assert.equal(m.frosted, false);
  assert.equal(m.step, 0, "defrost does not turn");
});

// ---------- beam ----------

test("beam: traced through redirectors onto the wolf; blocked by frost; melting kept when the beam leaves", () => {
  const b = toRound(fresh(), 3);
  const [A, B] = b.mirrors;
  const far = { x: -12, y: 0, z: -2 };
  step(b, far);
  assert.equal(b.beam.hitsWolf, false, "starts unsolved");
  assert.deepEqual(b.beam.points[0], { x: 0, z: -17 });
  assert.deepEqual(b.beam.used, [A], "the moon line reaches A first");
  // A -> east (step 2), B -> north (step 0)
  damageWolfBoss(b, A.target); damageWolfBoss(b, A.target);
  assert.equal(A.step, 2);
  damageWolfBoss(b, B.target); damageWolfBoss(b, B.target);
  assert.equal(B.step, 0);
  assert.equal(b.beam.hitsWolf, true);
  assert.deepEqual(b.beam.used, [A, B]);
  assert.deepEqual(b.beam.points, [{ x: 0, z: -17 }, { x: 0, z: -8 }, { x: 10, z: -8 }, { x: 10, z: 6 }]);
  // melt for ~2 s, then frost B: beam blocked, melting kept
  until(b, (x) => x.melt >= 2, far);
  B.frosted = true;
  step(b, far);
  assert.equal(b.beam.hitsWolf, false);
  assert.equal(b.beam.blockedBy, B);
  assert.equal(b.beam.points.at(-1).x, 10);
  const kept = b.melt;
  for (let i = 0; i < 120; i++) step(b, far);
  assert.equal(b.melt, kept, "melting kept while the beam is off");
  assert.equal(damageWolfBoss(b, B.target), "defrost");
  assert.equal(b.beam.hitsWolf, true);
  const ev = until(b, (x) => x.phase !== "mirrors", far);
  assert.ok(ev.some((e) => e.type === "armourMelt"));
  assert.equal(b.phase, "pause");
  assert.ok(Math.abs(wolfBar(b) - 0.75) < 1e-9);
});

test("frost breath: red zone at her feet, hit only inside it, frosts the first mirror on the beam", () => {
  const b = toRound(fresh(), 3);
  const [A] = b.mirrors;
  const at = { x: -12, y: 0, z: -2 };
  let ev = until(b, (x) => x.wolf.state === "breathWindup", at);
  assert.ok(ev.some((e) => e.type === "breathWindup"));
  assert.ok(b.breath.active);
  assert.ok(Math.abs(b.breath.x - at.x) < 1e-9 && Math.abs(b.breath.z - at.z) < 1e-9);
  assert.equal(b.breath.r, WOLF.breathRadius);
  // inside the zone: hit
  ev = until(b, (x) => x.wolf.state === "breath", { x: at.x + 1.5, y: 0, z: at.z });
  assert.deepEqual(ev.filter((e) => e.type === "hit"), [{ type: "hit", source: "breath" }]);
  assert.ok(ev.some((e) => e.type === "frost" && e.mirror === A), "frosts the first mirror on the beam");
  assert.equal(A.frosted, true);
  assert.equal(b.beam.blockedBy, A);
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

test("both mirror layouts are solvable, start unsolved and need 2 / 3 mirrors", () => {
  for (const [defs, spot, need] of [[DEF.mirrors1, DEF.wolfSpot1, 2], [DEF.mirrors2, DEF.wolfSpot2, 3]]) {
    const sols = solutions(defs, spot);
    assert.ok(sols.length > 0, "a solution exists");
    assert.equal(Math.min(...sols.map((s) => s.used)), need, `needs ${need} mirrors`);
    const start = traceBeamPath(DEF.moon, defs.map((m) => ({ ...m, r: WOLF.mirrorRadius, frosted: false })), spot, DEF.arena);
    assert.equal(start.hitsWolf, false, "starts unsolved");
  }
  // and in the fight, each mirror round starts unsolved
  for (const n of [3, 4]) {
    const b = toRound(fresh(), n);
    assert.equal(b.beam.hitsWolf, false);
    assert.equal(b.melt, 0);
  }
});

test("beam: no loops, ends at the arena edge, step headings are 45 degrees apart", () => {
  assert.ok(Math.abs(stepHeading(2) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(stepHeading(9) - Math.PI / 4) < 1e-12);
  // two mirrors pointing at each other: a ping-pong is cut (each mirror once)
  const ms = [{ x: 0, z: -8, r: 0.9, step: 0, frosted: false }, { x: 0, z: 0, r: 0.9, step: 4, frosted: false }];
  const t = traceBeamPath(DEF.moon, ms, null, DEF.arena);
  assert.ok(t.points.length <= WOLF.maxBeamSegments + 1);
  assert.equal(t.used.length, 2);
  const last = t.points.at(-1);
  assert.ok(Math.abs(Math.hypot(last.x, last.z) - DEF.arena.r) < 1e-6, "ends at the arena edge");
});

// ---------- restart, bar, dt ----------

test("restartWolfBoss returns to round 1 with a clean state; resetWolfBoss goes idle", () => {
  const b = toRound(fresh(), 4);
  damageWolfBoss(b, b.mirrors[0].target);
  b.mirrors[1].frosted = true;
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
  assert.deepEqual(b.mirrors, []);
  for (const set of b.mirrorSets) for (const m of set) { assert.equal(m.step, m.startStep); assert.equal(m.frosted, false); assert.equal(m.target.alive, false); }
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
  playBot(b, { stopAt: (x) => x.round === 3 && x.phase === "mirrors" });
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

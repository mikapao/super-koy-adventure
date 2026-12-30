// Magic Puppupping's Magic Show rules in src/logic/puppuppingBoss.js (T159). Pure logic, stepped in Node. Nothing is drawn.
// Run: node --test tests/puppupping-boss.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PUPP, DEFAULT_PUPP_ARENA as DEF, createPuppBoss, startPuppBoss, restartPuppBoss, resetPuppBoss, updatePuppBoss, damagePuppBoss,
  puppBar, puppRealFigure, setPuppIntro, closePuppIntro, puppIntroOpen, puppPace,
} from "../src/logic/puppuppingBoss.js";

const DT = 1 / 60;
const RADIUS = 0.35; // Mikoy's radius (src/config.json)
const WALK = 4; // m/s (src/config.json walkSpeed)
const STAND = { x: 0, z: -3.5 }; // where the bots stand: the front middle of the stage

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

const fresh = (seed = 1) => createPuppBoss(DEF, mulberry32(seed));
const step = (b, feet) => updatePuppBoss(b, DT, feet, RADIUS);
const at = (x, z, y = 0) => ({ x, y, z });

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
const types = (ev) => ev.map((e) => e.type);
const count = (ev, type) => ev.filter((e) => e.type === type).length;

function clampStage(x, z, margin = 0.6) {
  const S = DEF.stage, lim = S.r - margin, dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz);
  return d <= lim ? { x, z } : { x: S.x + (dx / d) * lim, z: S.z + (dz / d) * lim };
}

/**
 * A scripted player, 4 m/s. Stands at STAND; walks out of every stomp / sour zone (not the moon ball ring: it shoots the ball);
 * Act 1: shoots the real figure once they pose; Act 2: shoots the moon ball after `think` s of seeing it; Act 3: shoots the strings;
 * shoots her body while dizzy. `shotEvery` = s between shots, `think` = s it waits after a change before shooting.
 */
const act1Time = (l) => l.actAt[1] - l.actAt[0]; // s from Act 1's start to Act 2's (pauses included)
const lengths = (l) => {
  const a = [...l.actAt, l.time];
  return `${l.time.toFixed(1)} s game time (${(l.time / 60).toFixed(1)} min; acts ${a.slice(1).map((t, i) => (t - a[i]).toFixed(0)).join(" / ")} s incl. pauses)`;
};

// T164: guess = an rng: Act 1 shoots a random posed figure (a player who cannot tell them apart); every wrong pick reshuffles.
// T164 section 6: act1Think = s it watches the pose before it shoots in Act 1 (a patient player sees the star bolts and dodges them).
// T165: readClue = s the player reads an open clue box before it taps it shut (closePuppIntro); while a box is open it stands still and
// log.heldMoves counts any change of the fight (it must stay 0).
function playBot(b, { shotEvery = 0.5, think = 0.6, limit = 60 * 60 * 15, stopAt = (x) => x.phase === "defeated", guess = null, act1Think = null, readClue = null } = {}) {
  const feet = at(STAND.x, STAND.z);
  const log = { time: 0, hits: [], events: [], results: [], bars: [], maxZones: 0, both: 0, actAt: [], clues: [], heldMoves: 0, heldTime: 0 };
  let shotCd = 0, seen = 0, key = "", clueT = 0;
  const moveTo = (x, z) => {
    const dx = x - feet.x, dz = z - feet.z, d = Math.hypot(dx, dz), s = Math.min(d, WALK * DT);
    if (d > 1e-9) { feet.x += (dx / d) * s; feet.z += (dz / d) * s; }
  };
  let lastS = 0;
  for (let i = 0; i < limit && !stopAt(b); i++) {
    if (puppIntroOpen(b)) { // T165: the clue box: the player reads, the fight holds still
      if (readClue === null) throw new Error("a clue box opened: pass readClue");
      const snap = JSON.stringify([b.phase, b.act, b.round, b.step, b.t, b.time, b.her, b.figures.map((f) => [f.x, f.z, f.shown]), b.zones]);
      const ev = step(b, feet);
      log.time += DT; log.heldTime += DT; clueT += DT;
      log.events.push(...ev);
      for (const e of ev) if (e.type === "actIntro") log.clues.push({ act: e.act, t: log.time });
      if (ev.some((e) => e.type !== "actIntro") || snap !== JSON.stringify([b.phase, b.act, b.round, b.step, b.t, b.time, b.her, b.figures.map((f) => [f.x, f.z, f.shown]), b.zones])) log.heldMoves++;
      log.bars.push(puppBar(b));
      if (clueT >= readClue) { closePuppIntro(b); clueT = 0; }
      continue;
    }
    // what the player is looking at: a change restarts the reaction time
    const k = `${b.phase}/${b.step}/${b.ball.active ? b.ball.dir : "-"}`;
    if (k !== key || (b.ball.active && b.ball.s < lastS)) { key = k; seen = 0; }
    lastS = b.ball.active ? b.ball.s : 0;
    seen += DT;
    shotCd -= DT;
    const danger = b.zones.find((z) => z.source !== "ball" && Math.hypot(feet.x - z.x, feet.z - z.z) < z.r + 0.6);
    if (danger) {
      let dx = feet.x - danger.x, dz = feet.z - danger.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { dx = DEF.stage.x + 1 - danger.x; dz = DEF.stage.z - danger.z; d = Math.hypot(dx, dz) || 1; }
      const to = clampStage(danger.x + (dx / d) * (danger.r + 1.3), danger.z + (dz / d) * (danger.r + 1.3));
      moveTo(to.x, to.z);
    } else if (!b.zones.some((z) => z.source !== "ball")) moveTo(STAND.x, STAND.z);
    if (shotCd <= 0 && seen >= (b.phase === "act1" && b.step === "pose" && act1Think !== null ? act1Think : think)) {
      let t = null;
      if (b.bodyTarget.alive) t = b.bodyTarget;
      else if (b.phase === "act1" && guess) { const alive = b.figures.filter((f) => f.target.alive); t = alive.length ? alive[Math.floor(guess() * alive.length)].target : null; }
      else if (b.phase === "act1") t = b.figures.find((f) => f.real && f.target.alive)?.target || null;
      else if (b.phase === "act2" && b.ballTarget.alive) t = b.ballTarget;
      else if (b.phase === "act3") t = b.targets.find((x) => x.kind === "puppet" && x.alive) || null;
      if (t) { log.results.push(damagePuppBoss(b, t)); shotCd = shotEvery; }
    }
    const ev = step(b, feet);
    log.time += DT;
    for (const e of ev) {
      log.events.push(e);
      if (e.type === "hit") log.hits.push(e);
      if (e.type === "actStart") log.actAt.push(log.time);
      if (e.type === "actIntro") log.clues.push({ act: e.act, t: log.time });
    }
    log.maxZones = Math.max(log.maxZones, b.zones.length);
    if (b.ball.active && b.sour.active) log.both++;
    log.bars.push(puppBar(b));
  }
  return log;
}

// Step a fresh fight (Act 1 round 1) to the pose, recording the swaps.
function toPose(b, feet = at(STAND.x, STAND.z)) {
  if (b.phase === "idle") startPuppBoss(b);
  return until(b, (x) => x.phase === "act1" && x.step === "pose", feet);
}

// ---------- the arena ----------

test("DEFAULT_PUPP_ARENA: a round stage 16 m across; slots and puppets on it, seats and the entrance off it", () => {
  const S = DEF.stage, on = (p) => Math.hypot(p.x - S.x, p.z - S.z) < S.r;
  assert.equal(S.r * 2, 16);
  assert.equal(DEF.slots3.length, 3);
  assert.equal(DEF.slots4.length, 4);
  assert.ok([...DEF.slots3, ...DEF.slots4, DEF.home, DEF.float].every(on));
  assert.equal(DEF.puppets.length, 3);
  assert.equal(DEF.seats.length, 3);
  assert.ok(DEF.puppets.every((p) => Math.hypot(p.x - S.x, p.z - S.z) + PUPP.puppetRadius < S.r), "puppets walk on the stage");
  assert.ok(DEF.seats.every((p) => !on(p)), "seats are in the audience");
  assert.ok(!on(DEF.entrance) && finite(DEF.entrance.heading));
  assert.ok(DEF.float.y > 1.5);
});
function finite(v) { return typeof v === "number" && Number.isFinite(v); }

// ---------- full fight ----------

test("good player bot wins the whole fight with 0 hits; acts / rounds in order; bar 0 -> 1, never falls", () => {
  const b = fresh();
  const targets = b.targets.slice();
  assert.equal(b.phase, "idle");
  assert.equal(puppBar(b), 0);
  startPuppBoss(b);
  assert.equal(b.phase, "act1");
  assert.equal(b.round, 1);
  const log = playBot(b);
  assert.equal(b.phase, "defeated");
  assert.equal(b.her.pose, "tangled", "T166: still wrapped at the defeat (he escapes next, no friendly wave)");
  assert.deepEqual(log.hits, [], "a careful player is never hit");
  const ev = log.events;
  assert.deepEqual(ev.filter((e) => e.type === "roundStart").map((e) => [e.act, e.round]),
    [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1]]);
  assert.deepEqual(ev.filter((e) => e.type === "actStart").map((e) => e.act), [1, 2, 3]);
  assert.deepEqual(ev.filter((e) => e.type === "actDone").map((e) => e.act), [1, 2, 3]);
  assert.deepEqual(ev.filter((e) => e.type === "split").map((e) => e.figures), [3, 3, 4]);
  assert.equal(count(ev, "dizzy"), 7, "3 + 3 + 1 dizzies");
  assert.equal(count(ev, "bodyHit"), 7 * PUPP.dizzyHits);
  assert.equal(count(ev, "pop"), 0, "it never shot a copy");
  assert.equal(count(ev, "bat"), 0 + 1 + 2, "bats per rally 0, 1, 2");
  assert.equal(count(ev, "ballHitsHer"), 3);
  assert.ok(ev.filter((e) => e.type === "throw" && e.kind === "sour").length >= 2, "rallies 2 and 3 open with a sour ball");
  assert.equal(count(ev, "stringCut"), 6);
  assert.equal(count(ev, "puppetFreed"), 3);
  assert.equal(count(ev, "tangled"), 1);
  assert.equal(count(ev, "defeated"), 1);
  assert.ok(count(ev, "stomp") >= 1, "the puppets stomped (and it dodged)");
  assert.ok(log.maxZones <= 1, "never two red zones at once");
  assert.equal(log.both, 0, "never a moon ball and a sour ball at once");
  // identity kept, all targets dead at the end
  assert.deepEqual(b.targets, targets);
  assert.ok(b.targets.every((t) => !t.alive));
  assert.equal(damagePuppBoss(b, b.bodyTarget), "ignored");
  // the freed puppets walk on to their seats, then nothing more happens
  const after = until(b, (x) => x.puppets.every((p) => p.state === "seated"), at(0, 0), 60 * 30);
  assert.ok(after.every((e) => e.type === "puppetSeated"));
  for (let i = 0; i < 600; i++) assert.deepEqual(step(b, at(0, 0)), []);
  // bar
  assert.equal(log.bars.at(-1), 1);
  for (let i = 1; i < log.bars.length; i++) assert.ok(log.bars[i] >= log.bars[i - 1] - 1e-12, "bar never falls");
  console.log(`  puppupping fight, good bot: ${lengths(log)}; Act 1 ${act1Time(log).toFixed(1)} s`);
});

test("a calm bot (a shot every 1.0 s, 1.2 s to react) also wins with 0 hits; game time logged", () => {
  const b = fresh(3);
  startPuppBoss(b);
  const log = playBot(b, { shotEvery: 1.0, think: 1.2 });
  assert.equal(b.phase, "defeated");
  assert.deepEqual(log.hits, []);
  console.log(`  puppupping fight, calm bot: ${lengths(log)}; Act 1 ${act1Time(log).toFixed(1)} s`);
});

test("a slow bot (a shot every 1.5 s, 1.5 s to react) also wins with 0 hits; game time logged", () => {
  const b = fresh(4);
  startPuppBoss(b);
  const log = playBot(b, { shotEvery: 1.5, think: 1.5 });
  assert.equal(b.phase, "defeated");
  assert.deepEqual(log.hits, []);
  console.log(`  puppupping fight, slow bot: ${lengths(log)}; Act 1 ${act1Time(log).toFixed(1)} s`);
});

test("T164: a guesser bot (shoots a random figure in Act 1) still wins with 0 hits, just slower; it never locks up", () => {
  const good = fresh(11);
  startPuppBoss(good);
  const lg = playBot(good);
  const times = [];
  for (const seed of [11, 12, 13, 14, 15]) {
    const b = fresh(seed);
    startPuppBoss(b);
    const log = playBot(b, { guess: mulberry32(seed * 31 + 7) });
    assert.equal(b.phase, "defeated", `seed ${seed}`);
    assert.deepEqual(log.hits, [], "wrong picks never cost a heart");
    assert.equal(count(log.events, "dizzy"), 7);
    assert.equal(count(log.events, "regroup"), count(log.events, "pop"), "every wrong pick brings the copies back");
    assert.equal(count(log.events, "pop"), log.results.filter((r) => r === "popped").length);
    times.push({ seed, act1: act1Time(log), wrong: count(log.events, "pop"), total: log.time });
  }
  const mean = times.reduce((n, t) => n + t.act1, 0) / times.length;
  assert.ok(mean > act1Time(lg), "slower than the good bot");
  assert.ok(times.some((t) => t.wrong > 0));
  console.log(`  puppupping Act 1, guesser bot: ${times.map((t) => `${t.act1.toFixed(1)} s (${t.wrong} wrong)`).join(", ")}; mean ${mean.toFixed(1)} s (good bot ${act1Time(lg).toFixed(1)} s)`);
});

test("deterministic with a seeded rng: two runs give the same events; another seed shuffles differently", () => {
  const a = fresh(7), c = fresh(7), d = fresh(8);
  startPuppBoss(a); startPuppBoss(c); startPuppBoss(d);
  const la = playBot(a), lc = playBot(c), ld = playBot(d);
  assert.deepEqual(la.events, lc.events);
  assert.equal(la.time, lc.time);
  const swaps = (l) => JSON.stringify(l.events.filter((e) => e.type === "swap"));
  assert.notEqual(swaps(la), swaps(ld));
});

test("standing still, never shooting: Act 1 keeps posing (no timer, nothing locks up); T164: the star bolts hit her now and then, each telegraphed, one at a time; 3 hearts lost -> restart Act 1 round 1 cleanly", () => {
  const b = fresh();
  startPuppBoss(b);
  const feet = at(STAND.x, STAND.z);
  const ev = [];
  let zoneAge = 0, maxZones = 0, hearts = 3, restarts = 0;
  for (let i = 0; i < 60 * 60 * 10; i++) { // 10 minutes
    const before = b.zones.some((z) => z.source === "star");
    const e = step(b, feet);
    for (const x of e) if (x.type === "hit") {
      assert.equal(x.source, "star");
      assert.ok(before && zoneAge >= PUPP.starWindup + PUPP.starFlight - 2 * DT, `the red zone showed ${zoneAge.toFixed(2)} s first`);
      if (--hearts === 0 && restarts === 0) { // all hearts lost (the wiring): back to Act 1 round 1, everything reset
        restartPuppBoss(b); restarts++; hearts = 3;
        assert.ok(b.phase === "act1" && b.round === 1 && b.step === "split" && !b.star.active && b.zones.length === 0 && b.starQueue.length === 0);
      }
    }
    ev.push(...e);
    zoneAge = b.zones.some((z) => z.source === "star") ? zoneAge + DT : 0;
    maxZones = Math.max(maxZones, b.zones.length);
  }
  assert.equal(restarts, 1);
  assert.equal(b.phase, "act1");
  assert.equal(b.round, 1);
  assert.equal(b.step, "pose");
  assert.ok(count(ev, "hit") > 20, `a still player is hit now and then (${count(ev, "hit")})`);
  assert.equal(count(ev, "starWindup"), count(ev, "starLand") + (b.star.active && b.star.phase !== "linger" ? 1 : 0));
  assert.ok(maxZones <= 1, "never two red zones at once");
  assert.ok(b.figures.filter((f) => f.active).every((f) => f.target.alive), "every figure still waits to be shot");
});

test("standing still, never shooting: Acts 2 and 3 keep going calmly, every hit telegraphed by one red zone", () => {
  for (const act of [2, 3]) {
    const b = fresh(5);
    startPuppBoss(b, act);
    assert.equal(b.phase, `act${act}`);
    const feet = at(STAND.x, STAND.z);
    const age = { ball: 0, sour: 0, stomp: 0, star: 0 }; // (T167: his Act 3 star bolt)
    let hits = 0, attacks = 0, maxZones = 0;
    for (let i = 0; i < 60 * 60 * 5; i++) { // 5 minutes
      const before = new Set(b.zones.map((z) => z.source));
      const ev = step(b, feet);
      for (const e of ev) {
        if (e.type === "hit") {
          hits++;
          assert.ok(before.has(e.source), "a red zone showed before the hit");
          const min = e.source === "stomp" ? PUPP.stompWindup : e.source === "sour" ? PUPP.sourFlight : e.source === "star" ? PUPP.starWindup + PUPP.starFlight : 1.0;
          assert.ok(age[e.source] >= min - 2 * DT, `${e.source} zone shown for ${age[e.source].toFixed(2)} s`);
        }
        if (e.type === "throw" || e.type === "stompWindup" || e.type === "starWindup") attacks++;
      }
      for (const s of Object.keys(age)) age[s] = b.zones.some((z) => z.source === s) ? age[s] + DT : 0;
      maxZones = Math.max(maxZones, b.zones.length);
    }
    assert.equal(b.phase, `act${act}`, "still the same act: nothing was shot");
    assert.ok(attacks > 20, `act ${act}: she keeps attacking (${attacks})`);
    assert.ok(hits > 10, `act ${act}: a still player is hit now and then (${hits})`);
    assert.ok(maxZones <= 1);
  }
});

// ---------- Act 1 ----------

test("Act 1: the shuffle ends with every figure on a slot and the real one tracked through the swaps", () => {
  for (const seed of [1, 2, 3, 4]) {
    const b = fresh(seed);
    startPuppBoss(b);
    for (const round of [1, 2, 3]) {
      if (round > 1) {
        // win the round quickly, then go on
        damagePuppBoss(b, b.figures[puppRealFigure(b)].target);
        for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, { kind: "body" });
        until(b, (x) => x.phase === "act1" && x.round === round, at(0, -3));
      }
      assert.equal(b.step, PUPP.tells[round - 1] === "follow" ? "reveal" : "split", "T164: a follow round opens with her bow");
      const n = PUPP.figures[round - 1];
      const slot = b.figures.slice(0, n).map((f) => f.slot); // slot of figure i
      const ev = toPose(b);
      const swaps = ev.filter((e) => e.type === "swap");
      assert.equal(swaps.length, PUPP.swaps[round - 1], "the number of swaps for this round");
      for (const s of swaps) {
        assert.notEqual(s.sa, s.sb);
        assert.equal(slot[s.fa], s.sa); assert.equal(slot[s.fb], s.sb);
        slot[s.fa] = s.sb; slot[s.fb] = s.sa;
      }
      const slots = n >= 4 ? DEF.slots4 : DEF.slots3;
      const act = b.figures.filter((f) => f.active);
      assert.equal(act.length, n);
      assert.deepEqual(act.map((f) => f.slot).sort(), [...Array(n).keys()], "one figure per slot");
      for (const f of act) {
        assert.equal(f.slot, slot[f.i], "tracked through the swaps");
        assert.equal(f.x, slots[f.slot].x); assert.equal(f.z, slots[f.slot].z);
      }
      assert.equal(act.filter((f) => f.real).length, 1, "exactly one real figure");
      assert.equal(puppRealFigure(b), 0);
      assert.equal(b.her.x, b.figures[0].x);
    }
  }
});

test("Act 1: every swap moves along an arc at a calm speed, with a pause between swaps", () => {
  for (const round of [1, 3]) {
    const b = fresh(round);
    startPuppBoss(b);
    if (round === 3) {
      for (const r of [1, 2]) {
        toPose(b);
        damagePuppBoss(b, b.figures[0].target);
        for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
        until(b, (x) => x.phase === "act1" && x.round === r + 1, at(0, -3));
      }
    }
    until(b, (x) => x.step === "shuffle", at(0, -3));
    const slots = round === 3 ? DEF.slots4 : DEF.slots3;
    let swaps = 0, maxSpeed = 0, gap = 0, minGap = Infinity;
    while (b.step === "shuffle") {
      if (!b.swap.active) { gap += DT; step(b, at(0, -3)); continue; }
      if (swaps > 0) minGap = Math.min(minGap, gap);
      gap = 0;
      swaps++;
      const sw = b.swap, A = slots[sw.sa], B = slots[sw.sb], g = b.figures[sw.fa];
      let px = g.x, pz = g.z, maxOff = 0;
      while (b.swap.active) {
        step(b, at(0, -3));
        maxSpeed = Math.max(maxSpeed, Math.hypot(g.x - px, g.z - pz) / DT);
        px = g.x; pz = g.z;
        const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz);
        maxOff = Math.max(maxOff, Math.abs((g.x - A.x) * dz - (g.z - A.z) * dx) / l / (l / 2));
      }
      assert.ok(maxOff > PUPP.arcK * 0.9, `an arc, not a straight line (${maxOff.toFixed(2)} x half the distance off)`);
    }
    assert.equal(swaps, PUPP.swaps[round - 1]);
    assert.ok(maxSpeed < 5.5, `readable speed (${maxSpeed.toFixed(1)} m/s at most)`);
    assert.ok(minGap >= PUPP.swapPause - 2 * DT, "a short pause between swaps");
  }
});

test("Act 1: shots during the split and the shuffle are ignored; no attacks in Act 1", () => {
  const b = fresh();
  startPuppBoss(b);
  const ev = [];
  while (b.step !== "pose") {
    for (const f of b.figures) {
      assert.equal(f.target.alive, false);
      assert.equal(damagePuppBoss(b, { kind: "figure", i: f.i }), "ignored");
    }
    assert.equal(damagePuppBoss(b, { kind: "body" }), "ignored");
    ev.push(...step(b, at(0, -3)));
  }
  assert.ok(b.figures.every((f) => !f.popped));
  assert.equal(count(ev, "dizzy") + count(ev, "pop") + count(ev, "hit"), 0);
  assert.equal(b.zones.length, 0);
});

test("Act 1: a shot at a copy pops it (confetti + giggle, no heart); a shot at the real one: dizzy, the copies vanish", () => {
  const b = fresh();
  toPose(b);
  const copies = b.figures.filter((f) => f.active && !f.real);
  assert.equal(copies.length, 2);
  assert.equal(damagePuppBoss(b, copies[0].target), "popped");
  assert.equal(copies[0].popped, true);
  assert.equal(copies[0].target.alive, false);
  assert.equal(damagePuppBoss(b, copies[0].target), "ignored", "a popped copy is gone");
  assert.equal(damagePuppBoss(b, { kind: "figure", i: copies[0].i }), "ignored");
  let ev = step(b, at(0, -3));
  assert.deepEqual(types(ev), ["pop", "giggle"]);
  assert.equal(ev[0].i, copies[0].i);
  assert.equal(b.her.anim, "laugh");
  assert.equal(b.step, "wrong", "T164: a wrong pick: a calm pause, then a reshuffle");
  assert.equal(damagePuppBoss(b, b.figures[0].target), "ignored", "no shots until they pose again");
  ev = until(b, (x) => x.step === "pose", at(0, -3));
  assert.ok(copies.every((f) => f.shown && !f.popped), "the popped copy came back");
  assert.equal(count(ev, "regroup"), 1);
  assert.equal(damagePuppBoss(b, b.figures[0].target), "dizzy");
  ev = step(b, at(0, -3));
  assert.deepEqual(types(ev), ["copiesVanish", "dizzy"]);
  assert.equal(b.step, "dizzy");
  assert.equal(b.her.pose, "dizzy");
  assert.equal(copies[1].shown, false);
  assert.ok(b.figures.every((f) => !f.target.alive));
  assert.equal(b.bodyTarget.alive, true);
  assert.equal(b.bodyTarget.x, b.figures[0].x);
  // the popped copy comes back for the next round
  for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
  until(b, (x) => x.phase === "act1" && x.round === 2, at(0, -3));
  assert.ok(b.figures.slice(0, 3).every((f) => f.active && f.shown && !f.popped));
});

// T164: win the current Act 1 round at once and step to the next round's start
function winRound(b) {
  const r = b.round;
  if (b.step !== "dizzy") { until(b, (x) => x.step === "pose", at(0, -3)); damagePuppBoss(b, b.figures[0].target); }
  for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
  return until(b, (x) => x.phase === "act1" && x.round === r + 1, at(0, -3));
}

test("T164: the tells: copies drawn mirrored in rounds 1-2 (never the real one), exact copies in round 3", () => {
  assert.deepEqual(PUPP.tells, ["mirror", "mirror", "follow"]);
  assert.ok(PUPP.swaps[1] > PUPP.swaps[0], "round 2: more swaps than round 1");
  for (const seed of [1, 5]) {
    const b = fresh(seed);
    startPuppBoss(b);
    for (const round of [1, 2, 3]) {
      if (round > 1) winRound(b);
      assert.equal(b.round, round);
      assert.equal(b.tell, PUPP.tells[round - 1]);
      let wrong = round < 3; // one wrong pick (a reshuffle) in the mirror rounds
      for (let i = 0; i < 60 * 120 && b.step !== "dizzy"; i++) {
        const act = b.figures.filter((f) => f.active);
        assert.equal(act.length, PUPP.figures[round - 1]);
        for (const f of act) assert.equal(f.mirror, round < 3 && !f.real, `round ${round} figure ${f.i}`);
        assert.ok(b.figures.filter((f) => !f.active).every((f) => !f.mirror));
        if (b.step === "pose" && wrong) { damagePuppBoss(b, act.find((f) => !f.real).target); wrong = false; } // through a reshuffle too
        else if (b.step === "pose") damagePuppBoss(b, b.figures[0].target);
        step(b, at(0, -3));
      }
      assert.equal(b.step, "dizzy");
    }
  }
  const r = fresh(2);
  startPuppBoss(r);
  restartPuppBoss(r);
  assert.equal(r.tell, "mirror");
  assert.ok(r.figures.slice(1, 3).every((f) => f.mirror) && !r.figures[0].mirror, "a restart: round 1 mirror copies again");
});

test("T164: round 3 (follow her): she bows alone before the split, then glides to her slot while the copies pop in at theirs", () => {
  const b = fresh(3);
  startPuppBoss(b);
  winRound(b);
  let ev = winRound(b);
  assert.equal(b.round, 3);
  assert.equal(b.step, "reveal");
  assert.equal(b.her.pose, "bow");
  const i3 = ev.findIndex((e) => e.type === "roundStart" && e.round === 3);
  assert.deepEqual(types(ev.slice(i3)), ["roundStart", "reveal"], "the bow comes first (no split yet)");
  assert.equal(ev.at(-1).again, false);
  const n = b.nFigures, home = DEF.home;
  // during the bow: only she is shown (at her home spot), nothing can be shot
  while (b.step === "reveal") {
    assert.ok(b.figures.slice(1, n).every((f) => !f.shown), "the copies wait hidden");
    assert.ok(b.figures[0].shown && b.figures[0].x === home.x && b.figures[0].z === home.z);
    assert.ok(b.figures.every((f) => !f.target.alive));
    assert.equal(damagePuppBoss(b, b.figures[0].target), "ignored");
    ev = step(b, at(0, -3));
  }
  assert.ok(b.t < 0.05 && b.step === "split" && ev.some((e) => e.type === "split" && e.figures === 4));
  assert.ok(Math.abs(b.time - PUPP.revealTime) < 2 * DT, "the bow lasts PUPP.revealTime");
  assert.equal(b.her.pose, "shuffle");
  for (let i = 1; i < n; i++) { const f = b.figures[i], s = DEF.slots4[f.slot]; assert.ok(f.shown && f.x === s.x && f.z === s.z, "a copy pops in on its slot"); }
  const r0 = { x: b.figures[0].x, z: b.figures[0].z };
  step(b, at(0, -3));
  assert.ok(Math.hypot(b.figures[0].x - r0.x, b.figures[0].z - r0.z) > 0, "she glides out");
  ev = until(b, (x) => x.step === "pose", at(0, -3));
  assert.equal(count(ev, "swap"), PUPP.swaps[2]);
  assert.ok(b.figures.slice(0, n).every((f) => !f.mirror && f.shown && f.target.alive), "after the shuffle nothing tells them apart");
});

test("T164: a wrong pick reshuffles (every round): pop -> a calm pause -> the copies come back -> (round 3: her bow) -> a new shuffle -> pose", () => {
  for (const seed of [1, 4, 9]) {
    const b = fresh(seed);
    startPuppBoss(b);
    for (const round of [1, 2, 3]) {
      if (round > 1) winRound(b);
      const n = PUPP.figures[round - 1], slots = n >= 4 ? DEF.slots4 : DEF.slots3;
      until(b, (x) => x.step === "pose", at(0, -3));
      for (let pick = 0; pick < 2; pick++) { // two wrong picks in a row
        const copy = b.figures.find((f) => f.active && !f.real && f.target.alive);
        assert.equal(damagePuppBoss(b, copy.target), "popped");
        const slot = b.figures.slice(0, n).map((f) => f.slot);
        const t0 = b.time, ev = [], steps = [];
        let shotsTried = 0;
        while (b.step !== "pose") {
          if (!steps.includes(b.step)) steps.push(b.step);
          for (const f of b.figures) { if (f.target.alive) assert.fail(`a target alive in ${b.step}`); assert.equal(damagePuppBoss(b, { kind: "figure", i: f.i }), "ignored"); shotsTried++; }
          ev.push(...step(b, at(0, -3)));
        }
        assert.ok(shotsTried > 0);
        assert.deepEqual(steps, round === 3 ? ["wrong", "regroup", "reveal", "shuffle"] : ["wrong", "regroup", "shuffle"], `round ${round} steps`);
        assert.equal(count(ev, "hit"), 0, "no heart lost");
        assert.deepEqual(ev.find((e) => e.type === "regroup").figures, [copy.i], "the popped copy comes back");
        const tReg = ev.findIndex((e) => e.type === "regroup"), tShuf = ev.findIndex((e) => e.type === "shuffle");
        assert.ok(tReg >= 0 && tShuf > tReg && ev[tShuf].again === true);
        if (round === 3) { const rv = ev.findIndex((e) => e.type === "reveal"); assert.ok(rv > tReg && rv < tShuf && ev[rv].again === true, "her bow before each reshuffle"); }
        else assert.equal(count(ev, "reveal"), 0, "no bow in the mirror rounds");
        const swaps = ev.filter((e) => e.type === "swap");
        assert.equal(swaps.length, PUPP.reswaps[round - 1], "a new shuffle");
        for (const s of swaps) { assert.equal(slot[s.fa], s.sa); assert.equal(slot[s.fb], s.sb); slot[s.fa] = s.sb; slot[s.fb] = s.sa; }
        for (const f of b.figures.slice(0, n)) {
          assert.equal(f.slot, slot[f.i], "the real one (and every copy) tracked through the reshuffle");
          assert.ok(f.shown && !f.popped && f.target.alive && f.x === slots[f.slot].x && f.z === slots[f.slot].z);
        }
        assert.ok(b.time - t0 > PUPP.wrongPause + PUPP.regroupTime + (round === 3 ? PUPP.revealTime : 0), "calm pauses before the reshuffle");
        assert.equal(b.figures[0].real, true);
        assert.equal(b.her.x, b.figures[0].x);
      }
      assert.equal(b.reshuffles, 2);
      assert.equal(damagePuppBoss(b, b.figures[0].target), "dizzy", "the real one shot: dizzy as before");
    }
  }
});

// ---------- T164 section 6: the posing figures' star bolts ----------

test("T164 star bolts: pairs of shooters, one shot at a time (the 2nd wind-up after the 1st landed), a calm gap between pairs; the shooters are any posing figures (the real one too)", () => {
  let realShot = 0, copyOnly = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const b = fresh(seed);
    startPuppBoss(b);
    const ev = [];
    until(b, (x) => x.step === "pose", at(0, -3));
    const tPose = b.time;
    let maxZones = 0, firstAt = null;
    const log = [];
    for (let i = 0; i < 60 * 40; i++) { // 40 s of posing, standing at the front (hit or not: the wiring's hearts are not here)
      const e = step(b, at(0, -3));
      for (const x of e) { log.push({ ...x, t: b.time }); if (x.type === "starWindup" && firstAt === null) firstAt = b.time - tPose; }
      maxZones = Math.max(maxZones, b.zones.length);
      assert.ok(b.zones.every((z) => z.source === "star"));
      ev.push(...e);
    }
    assert.ok(Math.abs(firstAt - PUPP.starFirst) < 3 * DT, `the first wind-up ${firstAt.toFixed(2)} s after the pose`);
    assert.ok(maxZones <= 1, "never two zones at once");
    const w = log.filter((x) => x.type === "starWindup"), l = log.filter((x) => x.type === "starLand");
    assert.ok(w.length >= 6, `${w.length} wind-ups in 40 s`);
    for (let k = 1; k < w.length; k++) {
      const land = l[k - 1];
      assert.ok(land && land.t <= w[k].t, "the next wind-up only after the last bolt landed");
      const gap = w[k].t - land.t;
      const want = k % 2 === 1 ? PUPP.starLinger + PUPP.starGap : PUPP.starLinger + PUPP.starPairGap;
      assert.ok(Math.abs(gap - want) < 3 * DT, `gap ${gap.toFixed(2)} s (want ${want})`);
      if (k % 2 === 1) assert.notEqual(w[k].i, w[k - 1].i, "two different shooters in a pair");
    }
    for (const x of w) assert.ok(x.i >= 0 && x.i < b.nFigures);
    const pairs = [];
    for (let k = 0; k + 1 < w.length; k += 2) pairs.push([w[k].i, w[k + 1].i]);
    for (const p of pairs) { if (p.includes(0)) realShot++; else copyOnly++; }
    assert.ok(log.filter((x) => x.type === "star").every((x, k) => x.i === w[k].i), "the bolt from the shooter that wound up");
  }
  assert.ok(realShot > 0 && copyOnly > 0, `seeded runs show both: pairs with the real one ${realShot}, copies only ${copyOnly}`);
  // the bolt is no target: shooting it does nothing
  const b = fresh(1);
  assert.ok(b.targets.every((t) => t.kind !== "star"));
  toPose(b);
  until(b, (x) => x.star.phase === "fly", at(0, -3));
  assert.equal(damagePuppBoss(b, { kind: "star" }), "ignored");
  assert.equal(b.star.phase, "fly");
});

test("T164 star bolts: the zone is fixed where Koy stood at the wind-up; feet inside and low at the landing = one hit; a step out or a jump dodges", () => {
  const run = (feetAt) => { // feetAt(b, phase) -> feet; returns the hit events of the first bolt
    const b = fresh(2);
    toPose(b);
    until(b, (x) => x.star.active, at(1, -3));
    const z0 = { x: b.star.zone.x, z: b.star.zone.z };
    assert.ok(Math.abs(z0.x - 1) < 1e-9 && Math.abs(z0.z + 3) < 1e-9, "at her feet");
    const ev = until(b, (x) => x.star.phase === "linger", (x) => feetAt(x, x.star.phase));
    assert.deepEqual({ x: b.star.zone.x, z: b.star.zone.z }, z0, "it stays put");
    assert.equal(b.star.zone.r, PUPP.starRadius);
    return ev.filter((e) => e.type === "hit");
  };
  assert.deepEqual(run(() => at(1, -3)).map((e) => e.source), ["star"], "standing in it: hit");
  assert.equal(run((x, ph) => (ph === "fly" ? at(1 + PUPP.starRadius + 0.3, -3) : at(1, -3))).length, 0, "a step out dodges");
  assert.equal(run((x, ph) => (ph === "fly" && x.star.t > PUPP.starFlight - 0.3 ? at(1, -3, DEF.groundY + PUPP.hitY + 0.2) : at(1, -3))).length, 0, "a jump dodges");
});

test("T164 star bolts stop at once on a pop or the real one found; none in the split / shuffle / reveal / wrong / regroup / dizzy / pauses", () => {
  // a pop during a wind-up: gone at once, none until they pose again
  const b = fresh(3);
  toPose(b);
  until(b, (x) => x.star.phase === "windup", at(0, -3));
  damagePuppBoss(b, b.figures.find((f) => !f.real && f.target.alive).target);
  assert.ok(!b.star.active && b.zones.length === 0);
  let ev = until(b, (x) => x.step === "pose", at(0, -3));
  assert.equal(count(ev, "starLand") + count(ev, "starWindup") + count(ev, "hit"), 0);
  // the real one found mid-flight: gone at once
  until(b, (x) => x.star.phase === "fly", at(0, -3));
  assert.equal(damagePuppBoss(b, b.figures[0].target), "dizzy");
  assert.ok(!b.star.active && b.zones.length === 0);
  ev = [];
  for (let i = 0; i < 60 * 10; i++) ev.push(...step(b, at(0, -3)));
  assert.equal(count(ev, "starLand") + count(ev, "starWindup") + count(ev, "hit"), 0, "none while dizzy");
  // a whole careful-but-wrong-guessing fight: every wind-up happens in a pose
  for (const seed of [4, 5]) {
    const c = fresh(seed);
    startPuppBoss(c);
    let wrong = 0;
    const feet = at(STAND.x, STAND.z);
    for (let i = 0; i < 60 * 60 * 10 && c.phase !== "act2"; i++) {
      if (c.step === "pose" && c.t > 6) { // after a few bolts: one wrong pick, then the real one
        const copy = c.figures.find((f) => !f.real && f.target.alive);
        if (wrong < c.round && copy) { damagePuppBoss(c, copy.target); wrong++; } else damagePuppBoss(c, c.figures[0].target);
      }
      if (c.bodyTarget.alive) damagePuppBoss(c, c.bodyTarget);
      for (const e of step(c, feet)) if (e.type === "starWindup" || e.type === "star" || e.type === "starLand") assert.equal(c.step, "pose", `${e.type} in ${c.phase} / ${c.step}`);
      if (c.star.active) assert.equal(c.step, "pose");
    }
    assert.equal(c.phase, "act2");
  }
});

test("T164 star bolts: a patient bot (watches each pose 9 s before it shoots) dodges every bolt and wins with 0 hits", () => {
  for (const seed of [1, 6]) {
    const b = fresh(seed);
    startPuppBoss(b);
    const log = playBot(b, { act1Think: 9 });
    assert.equal(b.phase, "defeated");
    assert.deepEqual(log.hits, []);
    assert.ok(count(log.events, "starLand") >= 6, `it saw ${count(log.events, "starLand")} star bolts`);
    console.log(`  puppupping fight, patient bot (9 s per pose, dodging the star bolts): Act 1 ${act1Time(log).toFixed(1)} s, ${count(log.events, "starLand")} bolts dodged`);
  }
});

test("dizzy needs exactly 5 body hits, with no time limit", () => {
  const b = fresh();
  toPose(b);
  assert.equal(damagePuppBoss(b, b.bodyTarget), "ignored", "not dizzy yet");
  damagePuppBoss(b, b.figures[0].target);
  for (let i = 0; i < 60 * 60 * 5; i++) step(b, at(0, -3)); // 5 minutes
  assert.equal(b.step, "dizzy");
  for (let i = 1; i < PUPP.dizzyHits; i++) {
    assert.equal(damagePuppBoss(b, b.bodyTarget), "hit");
    assert.equal(b.step, "dizzy");
  }
  assert.equal(PUPP.dizzyHits, 5);
  assert.equal(damagePuppBoss(b, b.bodyTarget), "hit");
  assert.equal(b.phase, "pause");
  const ev = step(b, at(0, -3));
  assert.deepEqual(ev.filter((e) => e.type === "bodyHit").map((e) => e.hits), [1, 2, 3, 4, 5]);
  assert.ok(ev.some((e) => e.type === "roundDone" && e.act === 1 && e.round === 1));
  assert.equal(damagePuppBoss(b, b.bodyTarget), "ignored");
  // a short calm pause, then the next round
  const t = b.time;
  until(b, (x) => x.phase === "act1", at(0, -3));
  assert.ok(Math.abs(b.time - 0) < 1e-9 && t < PUPP.roundPause);
});

// ---------- Act 2 ----------

// Shoot every moon ball coming at her; walk out of the sour zones. Stops at the given step / phase.
function act2Play(b, stopAt, feet = at(STAND.x, STAND.z)) {
  const ev = [];
  for (let i = 0; i < 60 * 300 && !stopAt(b); i++) {
    if (b.ballTarget.alive && b.ball.s > 0.3) damagePuppBoss(b, b.ballTarget);
    if (b.bodyTarget.alive) damagePuppBoss(b, b.bodyTarget);
    const z = b.zones.find((q) => q.source === "sour");
    const f = z && Math.hypot(feet.x - z.x, feet.z - z.z) < z.r + 0.5 ? at(z.x + z.r + 1.5, z.z) : feet;
    ev.push(...step(b, f));
  }
  return ev;
}

test("Act 2: bats per rally 0, 1, 2, each bat a little faster (capped); the last return makes her dizzy", () => {
  const b = fresh();
  startPuppBoss(b, 2);
  assert.equal(b.her.y, DEF.groundY + DEF.float.y, "she floats");
  for (const rally of [1, 2, 3]) {
    const ev = act2Play(b, (x) => x.step === "dizzy");
    assert.equal(b.round, rally);
    const bats = ev.filter((e) => e.type === "bat");
    assert.equal(bats.length, PUPP.bats[rally - 1]);
    assert.equal(count(ev, "return"), PUPP.bats[rally - 1] + 1);
    assert.equal(count(ev, "ballHitsHer"), 1);
    assert.equal(count(ev, "hit"), 0);
    let last = PUPP.ballSpeed;
    for (const e of bats) { assert.ok(e.speed > last - 1e-9 && e.speed <= PUPP.batSpeedMax); last = e.speed; }
    assert.equal(b.ball.active, false);
    // she sinks while dizzy, 5 hits end the rally
    until(b, (x) => x.her.y <= DEF.groundY + PUPP.dizzyY + 1e-9, at(0, -3));
    assert.equal(b.bodyTarget.y, b.her.y);
    for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
    if (rally < 3) until(b, (x) => x.phase === "act2" && x.round === rally + 1, at(0, -3));
  }
  assert.equal(b.phase, "pause");
  assert.deepEqual(b.next, { act: 3, round: 1 });
});

test("Act 2: the bat speed stays capped and fair to shoot", () => {
  let s = PUPP.ballSpeed;
  for (let i = 0; i < 10; i++) s = Math.min(PUPP.batSpeedMax, s * PUPP.batSpeedUp);
  assert.ok(PUPP.batSpeedMax <= 5, "slower than a walk (4 m/s) plus a bit");
  assert.equal(s, PUPP.batSpeedMax);
});

test("Act 2: a moon ball that reaches Koy: one hit, it pops, she laughs and throws again after a pause (rally restarts)", () => {
  const b = fresh();
  startPuppBoss(b, 2);
  const feet = at(STAND.x, STAND.z);
  let ev = until(b, (x) => x.step === "ball", feet);
  assert.deepEqual(ev.filter((e) => e.type === "throw").map((e) => e.kind), ["moon"]);
  assert.equal(b.zones.length, 1);
  assert.equal(b.zones[0].source, "ball");
  ev = until(b, (x) => x.step === "wait", feet);
  assert.deepEqual(ev.filter((e) => e.type === "hit"), [{ type: "hit", source: "ball" }]);
  assert.equal(count(ev, "ballPop"), 1);
  assert.equal(b.her.anim, "laugh");
  assert.equal(b.ball.active, false);
  assert.equal(b.zones.length, 0);
  ev = until(b, (x) => x.step === "windup", feet);
  assert.ok(b.time > 0);
  ev = until(b, (x) => x.step === "ball", feet);
  assert.equal(count(ev, "throw"), 1);
  assert.equal(b.ball.batsLeft, PUPP.bats[0]);
  assert.equal(b.round, 1, "still rally 1: the hit costs a heart, not progress");
});

test("Act 2: the ring follows Koy gently, then stays put; walking away dodges it (ballLand, no hit)", () => {
  const b = fresh();
  startPuppBoss(b, 2);
  until(b, (x) => x.step === "ball", at(0, -3));
  const r = b.ball.ring;
  const walker = at(0, -3);
  let px = r.x, pz = r.z, moved = 0, lockedMoves = 0;
  const ev = [];
  while (b.step === "ball") {
    walker.x = Math.min(walker.x + WALK * DT, 6);
    ev.push(...step(b, walker));
    if (b.step !== "ball") break;
    const d = Math.hypot(r.x - px, r.z - pz);
    assert.ok(d <= PUPP.ringFollow * DT + 1e-9, "gently");
    moved += d;
    const left = ((1 - b.ball.s) * b.ball.len) / b.ball.speed;
    if (left < PUPP.ringLock - DT && d > 0) lockedMoves++;
    px = r.x; pz = r.z;
  }
  assert.ok(moved > 0.5, "it followed her");
  assert.equal(lockedMoves, 0, "fixed in the last part");
  assert.equal(count(ev, "hit"), 0);
  assert.equal(count(ev, "ballLand"), 1);
});

test("Act 2: sour balls from rally 2: a shot bounces off; the zone is fixed; it hits only feet inside and low", () => {
  // rally 1 never throws a sour ball
  const b = fresh();
  startPuppBoss(b, 2);
  const ev1 = [];
  for (let i = 0; i < 60 * 120; i++) ev1.push(...step(b, at(STAND.x, STAND.z))); // 2 min of moon balls hitting her
  assert.ok(ev1.filter((e) => e.type === "throw").every((e) => e.kind === "moon"));
  // rally 2 opens with a sour ball
  for (const [y, dz, hit] of [[0, 0, 1], [0, PUPP.sourRadius + 0.2, 0], [1.6, 0, 0]]) {
    const c = fresh();
    startPuppBoss(c, 2);
    act2Play(c, (x) => x.step === "dizzy");
    for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(c, c.bodyTarget);
    let ev = until(c, (x) => x.round === 2 && x.step === "sour", at(1, -2));
    assert.ok(ev.some((e) => e.type === "throw" && e.kind === "sour" && e.x === 1 && e.z === -2), "zone where she stood");
    assert.equal(c.ball.active, false, "never a moon ball at the same time");
    assert.equal(damagePuppBoss(c, c.sourTarget), "bounced");
    assert.equal(damagePuppBoss(c, { kind: "ball" }), "ignored");
    const z = c.sour.zone, zx = z.x, zz = z.z;
    ev = until(c, (x) => x.sour.landed, () => at(zx + 0.3, zz + dz, y)); // she moves a little: the zone stays
    assert.equal(z.x, zx); assert.equal(z.z, zz);
    assert.equal(ev[0].type, "bounce");
    assert.equal(count(ev, "sourLand"), 1);
    assert.equal(count(ev, "hit"), hit, `feet y ${y}, ${dz} m off`);
    if (hit) assert.equal(ev.find((e) => e.type === "hit").source, "sour");
    assert.equal(c.sourTarget.alive, false, "landed: no more a target");
    ev = until(c, (x) => x.step === "wait", at(zx, zz));
    assert.equal(count(ev, "hit"), 0, "no second hit while the zone lingers");
    // the next throw is a moon ball (never two sour balls in a row)
    ev = until(c, (x) => x.step === "ball" || x.step === "sour", at(-3, -3));
    assert.equal(c.step, "ball");
  }
});

test("Act 2: never two sour balls in a row, sour balls now and then, never two attacks at Koy at once", () => {
  const b = fresh(11);
  startPuppBoss(b, 2);
  act2Play(b, (x) => x.step === "dizzy");
  for (let i = 0; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
  until(b, (x) => x.round === 2 && x.phase === "act2", at(0, -3));
  // dodge everything, shoot nothing: many fresh throws in rally 2
  const kinds = [];
  for (let i = 0; i < 60 * 60 * 4; i++) {
    const z = b.zones[0], f = z ? at(z.x + z.r + 2 > 7 ? z.x - z.r - 2 : z.x + z.r + 2, z.z) : at(0, -3);
    for (const e of step(b, f)) if (e.type === "throw") kinds.push(e.kind);
    assert.ok(!(b.ball.active && b.sour.active));
    assert.ok(b.zones.length <= 1);
  }
  assert.ok(kinds.length > 20);
  for (let i = 1; i < kinds.length; i++) assert.ok(!(kinds[i] === "sour" && kinds[i - 1] === "sour"));
  const sours = kinds.filter((k) => k === "sour").length;
  assert.ok(sours >= 4 && sours < kinds.length / 2, `now and then (${sours} of ${kinds.length})`);
});

// ---------- Act 3 ----------

test("Act 3: strings take 3 shots each; both cut frees the puppet; it walks to its seat and is out of the fight", () => {
  const b = fresh();
  startPuppBoss(b, 3);
  assert.deepEqual(types(step(b, at(0, -3))), ["actStart", "roundStart"]);
  assert.equal(b.her.pose, "pullStrings");
  const pu = b.puppets[1];
  const res = [];
  for (let i = 0; i < 3; i++) res.push(damagePuppBoss(b, pu.strings[0].target));
  assert.deepEqual(res, ["hit", "hit", "cut"]);
  assert.equal(pu.strings[0].target.alive, false);
  assert.equal(damagePuppBoss(b, pu.strings[0].target), "ignored");
  assert.equal(damagePuppBoss(b, { kind: "puppet", p: 1, string: 0 }), "ignored");
  assert.equal(pu.freed, false);
  let ev = step(b, at(0, -3));
  assert.deepEqual(ev.map((e) => [e.type, e.left]), [["stringHit", 2], ["stringHit", 1], ["stringCut", undefined]]);
  damagePuppBoss(b, { kind: "puppet", p: 1, string: 1 });
  damagePuppBoss(b, { kind: "puppet", p: 1, string: 1 });
  assert.equal(damagePuppBoss(b, { kind: "puppet", p: 1, string: 1 }), "cut");
  assert.equal(pu.freed, true);
  ev = step(b, at(0, -3));
  assert.deepEqual(types(ev), ["stringHit", "stringHit", "stringCut", "puppetFreed"]);
  assert.equal(b.step, "show", "the other two still walk");
  ev = until(b, () => pu.state === "seated", at(0, -6), 60 * 30);
  assert.ok(ev.some((e) => e.type === "puppetSeated" && e.p === 1));
  assert.equal(pu.x, DEF.seats[1].x); assert.equal(pu.z, DEF.seats[1].z);
  // out of the fight: never stomps again, no targets
  ev = [];
  for (let i = 0; i < 60 * 60; i++) ev.push(...step(b, at(pu.x, pu.z + 3)));
  assert.ok(ev.filter((e) => e.type === "stompWindup").every((e) => e.p !== 1));
  assert.ok(pu.strings.every((s) => !s.target.alive));
  assert.equal(pu.x, DEF.seats[1].x);
});

test("Act 3: puppets walk slowly round the stage; a stomp shows its red zone first and hits only feet inside and low", () => {
  for (const [y, off, hit] of [[0, 0, 1], [0, PUPP.stompRadius + 0.2, 0], [1.6, 0, 0]]) {
    const b = fresh();
    startPuppBoss(b, 3);
    const p0 = { x: b.puppets[0].x, z: b.puppets[0].z };
    let ev = until(b, (x) => x.stomp.active, at(0, -3));
    assert.ok(Math.hypot(b.puppets[2].x - DEF.puppets[2].x, b.puppets[2].z - DEF.puppets[2].z) > 0.5, "they walked");
    assert.ok(Math.hypot(b.puppets[0].x - p0.x, b.puppets[0].z - p0.z) <= PUPP.puppetSpeed[0] * b.time + 1e-6, "slowly"); // (T167: the 3-walking pace)
    const w = ev.find((e) => e.type === "stompWindup");
    const st = b.stomp, pu = b.puppets[st.p];
    assert.equal(w.p, st.p);
    assert.equal(pu.state, "stompWindup");
    assert.ok(Math.hypot(st.x - pu.x, st.z - pu.z) <= PUPP.stompReach + 1e-6, "near the puppet");
    assert.deepEqual(b.zones.map((z) => z.source), ["stomp"]);
    const sx = st.x, sz = st.z;
    ev = until(b, (x) => x.stomp.state === "recover", at(sx + off, sz, y));
    assert.equal(count(ev, "stomp"), 1);
    assert.equal(count(ev, "hit"), hit, `feet y ${y}, ${off} m off`);
    until(b, (x) => !x.stomp.active, at(sx + off, sz, y));
    assert.equal(pu.state, "walk");
  }
});

test("Act 3: only one stomp wind-up at a time; freeing the stomping puppet cancels its stomp", () => {
  const b = fresh();
  startPuppBoss(b, 3);
  let max = 0;
  for (let i = 0; i < 60 * 60 * 2; i++) {
    step(b, at(0, -3));
    max = Math.max(max, b.puppets.filter((p) => p.state === "stompWindup").length);
  }
  assert.equal(max, 1);
  until(b, (x) => x.stomp.active && x.stomp.state === "windup", at(0, -3));
  const p = b.stomp.p;
  for (let s = 0; s < 2; s++) for (let i = 0; i < 3; i++) damagePuppBoss(b, { kind: "puppet", p, string: s });
  assert.equal(b.stomp.active, false);
  assert.equal(b.zones.length, 0);
  const ev = step(b, at(0, -3));
  assert.ok(types(ev).includes("stompCancel"));
  assert.equal(count(ev, "stomp"), 0);
  assert.ok(b.stompTimer > PUPP.stompEvery[1] - 0.1, "the next stomp comes after the usual wait (T167: the 2-walking pace)");
});

test("Act 3: all three freed -> the strings tangle her -> dizzy -> 5 hits -> defeated", () => {
  const b = fresh();
  startPuppBoss(b, 3);
  for (let p = 0; p < 3; p++) for (let s = 0; s < 2; s++) for (let i = 0; i < 3; i++) damagePuppBoss(b, { kind: "puppet", p, string: s });
  let ev = step(b, at(0, -3));
  assert.equal(count(ev, "puppetFreed"), 3);
  assert.equal(count(ev, "tangled"), 1);
  assert.equal(b.step, "tangled");
  assert.equal(b.her.pose, "tangled");
  assert.equal(b.bodyTarget.alive, false);
  assert.equal(b.zones.length, 0);
  ev = until(b, (x) => x.step === "dizzy", at(0, -3));
  assert.equal(count(ev, "dizzy"), 1);
  assert.ok(b.t < 0.05 && b.time >= PUPP.tangleTime);
  for (let i = 0; i < 4; i++) damagePuppBoss(b, b.bodyTarget);
  assert.equal(b.phase, "act3");
  damagePuppBoss(b, b.bodyTarget);
  assert.equal(b.phase, "defeated");
  ev = step(b, at(0, -3));
  assert.deepEqual(types(ev).filter((t) => t !== "puppetSeated"), ["bodyHit", "bodyHit", "bodyHit", "bodyHit", "bodyHit", "roundDone", "actDone", "defeated"]);
  assert.equal(puppBar(b), 1);
  restartPuppBoss(b);
  assert.equal(b.phase, "defeated", "restart does nothing once defeated");
  resetPuppBoss(b);
  assert.equal(b.phase, "defeated");
});

// ---------- restart / reset ----------

test("restart from any act goes back to Act 1 round 1 with everything reset", () => {
  for (const act of [1, 2, 3]) {
    const b = fresh();
    startPuppBoss(b);
    playBot(b, { stopAt: (x) => x.phase === `act${act}` && x.t > 0.5 });
    // mess things up in the act
    if (act === 1) { toPose(b); damagePuppBoss(b, b.figures[1].target); }
    if (act === 2) until(b, (x) => x.step === "ball", at(0, -3));
    if (act === 3) {
      damagePuppBoss(b, { kind: "puppet", p: 0, string: 0 });
      for (let i = 0; i < 6; i++) damagePuppBoss(b, { kind: "puppet", p: 2, string: i >> 1 & 1 });
      until(b, (x) => x.stomp.active, at(0, -3));
    }
    restartPuppBoss(b);
    assert.equal(b.phase, "act1");
    assert.equal(b.act, 1);
    assert.equal(b.round, 1);
    assert.equal(b.step, "split");
    assert.equal(b.dizzyHits, 0);
    assert.equal(b.ball.active, false);
    assert.equal(b.sour.active, false);
    assert.equal(b.stomp.active, false);
    assert.equal(b.zones.length, 0);
    assert.equal(b.stringShots, 0);
    assert.ok(b.figures.slice(0, 3).every((f) => f.active && f.shown && !f.popped));
    assert.ok(!b.figures[3].active);
    b.puppets.forEach((pu, p) => {
      assert.equal(pu.freed, false);
      assert.equal(pu.state, "walk");
      assert.equal(pu.x, DEF.puppets[p].x); assert.equal(pu.z, DEF.puppets[p].z);
      assert.ok(pu.strings.every((s) => s.left === PUPP.stringShots));
    });
    assert.equal(b.her.y, DEF.groundY);
    assert.equal(puppBar(b), 0);
    const ev = step(b, at(0, -3));
    assert.deepEqual(types(ev).slice(0, 4), ["restart", "actStart", "roundStart", "split"]);
    assert.ok(b.targets.every((t) => !t.alive));
    // and the fight can be won from there
    const log = playBot(b);
    assert.equal(b.phase, "defeated");
    assert.deepEqual(log.hits, []);
  }
});

test("resetPuppBoss goes idle (everything reset); restart in idle does nothing; startPuppBoss only from idle", () => {
  const b = fresh();
  restartPuppBoss(b);
  assert.equal(b.phase, "idle");
  assert.deepEqual(step(b, at(0, -3)), []);
  startPuppBoss(b, 3);
  damagePuppBoss(b, { kind: "puppet", p: 0, string: 0 });
  startPuppBoss(b); // ignored: already fighting
  assert.equal(b.phase, "act3");
  resetPuppBoss(b);
  assert.equal(b.phase, "idle");
  assert.equal(b.stringShots, 0);
  assert.ok(b.puppets.every((p) => p.strings.every((s) => s.left === PUPP.stringShots)));
  assert.ok(b.targets.every((t) => !t.alive));
  assert.equal(puppBar(b), 0);
  assert.deepEqual(step(b, at(0, -3)), [], "the pending events are dropped");
  for (let i = 0; i < 600; i++) assert.deepEqual(step(b, at(0, -3)), []);
  startPuppBoss(b);
  assert.equal(b.phase, "act1");
});

// ---------- bar / frames / bad input ----------

test("puppBar: 0 idle, a third per act, steps up with dizzy hits and string shots, 1 at the end", () => {
  const b = fresh();
  assert.equal(puppBar(b), 0);
  startPuppBoss(b);
  assert.equal(puppBar(b), 0);
  toPose(b);
  damagePuppBoss(b, b.figures[0].target);
  const d0 = puppBar(b);
  assert.ok(d0 > 0);
  damagePuppBoss(b, b.bodyTarget);
  assert.ok(puppBar(b) > d0);
  for (let i = 1; i < PUPP.dizzyHits; i++) damagePuppBoss(b, b.bodyTarget);
  assert.ok(Math.abs(puppBar(b) - 1 / 9) < 1e-9);
  const c = fresh();
  startPuppBoss(c, 2);
  assert.ok(Math.abs(puppBar(c) - 1 / 3) < 1e-9);
  const e = fresh();
  startPuppBoss(e, 3);
  assert.ok(Math.abs(puppBar(e) - 2 / 3) < 1e-9);
  damagePuppBoss(e, { kind: "puppet", p: 0, string: 0 });
  assert.ok(puppBar(e) > 2 / 3 && puppBar(e) < 1);
});

test("long frames are cut to 0.1 s; NaN / negative dt and bad feet are safe", () => {
  const b = fresh();
  startPuppBoss(b);
  step(b, at(0, -3)); // hand out the start events
  const t0 = b.time;
  updatePuppBoss(b, 5, at(0, -3), RADIUS);
  assert.ok(Math.abs(b.time - t0 - 0.1) < 1e-9, "a 5 s frame counts as 0.1 s");
  for (const dt of [NaN, -1, 0, undefined, Infinity]) {
    const t = b.time;
    assert.deepEqual(updatePuppBoss(b, dt, at(0, -3), RADIUS), []);
    assert.equal(b.time, t);
  }
  // bad feet in every act: no throws, no hits, it keeps going
  for (const act of [1, 2, 3]) {
    const c = fresh();
    startPuppBoss(c, act);
    for (const feet of [null, undefined, {}, { x: NaN, y: 0, z: 0 }, { x: 0, y: NaN, z: 0 }]) {
      for (let i = 0; i < 60 * 20; i++) {
        const ev = updatePuppBoss(c, DT, feet, NaN);
        assert.equal(count(ev, "hit"), 0);
      }
    }
    assert.equal(c.phase, `act${act}`);
    for (const v of [c.her.x, c.her.y, c.her.z, ...c.puppets.flatMap((p) => [p.x, p.z]), ...c.figures.flatMap((f) => [f.x, f.z])]) assert.ok(finite(v));
  }
  // bad targets
  assert.equal(damagePuppBoss(b, null), "ignored");
  assert.equal(damagePuppBoss(b, {}), "ignored");
  assert.equal(damagePuppBoss(b, { kind: "figure", i: 99 }), "ignored");
  assert.equal(damagePuppBoss(b, { kind: "puppet", p: 9, string: 0 }), "ignored");
});

// ---------- T165: the faster star bolts, the clue box before each act ----------

test("T165 star bolts: a quick zap (flight about 0.5 s on a low arc), the 1 s wind-up kept; the red zone shows from the wind-up's start", () => {
  assert.equal(PUPP.starWindup, 1.0, "the wind-up (the fair warning) is kept");
  assert.ok(PUPP.starFlight >= 0.45 && PUPP.starFlight <= 0.55, `flight ${PUPP.starFlight} s (was 1.3)`);
  assert.ok(PUPP.starArc >= 0.5 && PUPP.starArc <= 0.7, `arc ${PUPP.starArc} m (was 1.4)`);
  const b = fresh(2);
  toPose(b);
  until(b, (x) => x.star.active, at(1, -3));
  assert.equal(b.star.phase, "windup");
  assert.ok(b.zones.length === 1 && b.zones[0].source === "star" && b.zones[0].warn > 0, "the zone shows at once");
  let wind = 0, fly = 0, maxY = -Infinity;
  const g = DEF.groundY, y0 = g + PUPP.handY;
  while (b.star.phase === "windup") { step(b, at(1, -3)); wind += DT; assert.equal(b.zones.length, 1, "the zone stays all through the wind-up"); }
  assert.equal(b.star.phase, "fly");
  while (b.star.phase === "fly") { maxY = Math.max(maxY, b.star.y); step(b, at(1, -3)); fly += DT; }
  assert.equal(b.star.phase, "linger");
  assert.ok(Math.abs(wind - PUPP.starWindup) < 2 * DT, `wind-up ${wind.toFixed(3)} s`);
  assert.ok(Math.abs(fly - PUPP.starFlight) < 2 * DT, `wand -> floor ${fly.toFixed(3)} s`);
  assert.ok(maxY < y0 + PUPP.starArc + 1e-9 && maxY > y0, `a low arc: top ${(maxY - g).toFixed(2)} m over the floor`);
});

test("T165 clue hold: setPuppIntro on -> startPuppBoss opens the Act 1 clue (actIntro) and nothing moves until closePuppIntro; then a short lead-in; then Act 1", () => {
  const b = fresh();
  setPuppIntro(b, true);
  startPuppBoss(b);
  assert.equal(b.phase, "pause");
  assert.deepEqual(b.next, { act: 1, round: 1 });
  assert.ok(puppIntroOpen(b));
  assert.equal(puppBar(b), 0);
  let ev = step(b, at(0, -3));
  assert.deepEqual(types(ev), ["actIntro"]);
  assert.equal(ev[0].act, 1);
  const her = JSON.stringify(b.her);
  for (let i = 0; i < 60 * 60; i++) assert.deepEqual(step(b, at(0, -3)), [], "a minute with the box open: no events"); // (however long she reads)
  assert.equal(b.phase, "pause");
  assert.equal(b.time, 0, "the fight's clock stands still");
  assert.equal(JSON.stringify(b.her), her);
  assert.ok(b.figures.every((f) => !f.target.alive) && b.zones.length === 0 && !b.star.active);
  assert.equal(damagePuppBoss(b, b.figures[0].target), "ignored", "no shot counts");
  assert.equal(closePuppIntro(b), true);
  assert.equal(closePuppIntro(b), false, "only once");
  assert.ok(!puppIntroOpen(b));
  ev = [];
  let t = 0;
  while (b.phase === "pause") { ev.push(...step(b, at(0, -3))); t += DT; }
  assert.ok(Math.abs(t - PUPP.introLead) < 2 * DT, `the lead-in ${t.toFixed(2)} s`);
  assert.deepEqual(types(ev).slice(0, 4), ["actIntroDone", "actStart", "roundStart", "split"]);
  assert.equal(b.phase, "act1");
  assert.equal(b.round, 1);
});

test("T165 clue hold: before Act 2 and Act 3 (after a short calm pause), on a restart (Act 1 again) and on the dev start at Act 2 / 3; the good bot taps each box shut and wins with 0 hits", () => {
  const b = fresh();
  setPuppIntro(b, true);
  startPuppBoss(b);
  const log = playBot(b, { readClue: 3 });
  assert.equal(b.phase, "defeated");
  assert.deepEqual(log.hits, []);
  assert.deepEqual(log.clues.map((c) => c.act), [1, 2, 3], "one clue box before each act");
  assert.equal(log.heldMoves, 0, "nothing moved while a box was open");
  assert.ok(Math.abs(log.heldTime - 3 * 3) < 4 * DT, `held ${log.heldTime.toFixed(2)} s`);
  assert.deepEqual(log.events.filter((e) => e.type === "roundStart").map((e) => [e.act, e.round]), [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1]]);
  for (let i = 1; i < log.bars.length; i++) assert.ok(log.bars[i] >= log.bars[i - 1] - 1e-12, "bar never falls");
  // the box opens PUPP.introWait s after an act's last round, the act begins PUPP.introLead s after it closed
  const acts = log.events.filter((e) => e.type === "actDone" || e.type === "actIntro");
  assert.deepEqual(acts.map((e) => e.type + (e.act || "")), ["actIntro1", "actDone1", "actIntro2", "actDone2", "actIntro3", "actDone3"]);
  const intro2 = log.clues[1].t, start2 = log.actAt[1];
  assert.ok(Math.abs(start2 - intro2 - 3 - PUPP.introLead) < 3 * DT, `Act 2 starts ${(start2 - intro2).toFixed(2)} s after its box opened (read 3 s + lead-in)`);
  console.log(`  puppupping fight, good bot with the clue boxes (3 s each): ${lengths(log)}`);
  // a restart (all hearts lost) in any act: the Act 1 box again
  for (const act of [1, 2, 3]) {
    const c = fresh(act + 20);
    setPuppIntro(c, true);
    startPuppBoss(c);
    playBot(c, { readClue: 0.5, stopAt: (x) => x.phase === `act${act}` && x.t > 0.5 });
    restartPuppBoss(c);
    assert.ok(c.phase === "pause" && puppIntroOpen(c) && c.next.act === 1 && c.zones.length === 0 && !c.ball.active && !c.star.active);
    assert.deepEqual(types(step(c, at(0, -3))), ["restart", "actIntro"]);
  }
  // reset (the wiring after all hearts lost) clears a box; a new start opens it again
  const r = fresh();
  setPuppIntro(r, true);
  startPuppBoss(r);
  resetPuppBoss(r);
  assert.ok(!puppIntroOpen(r) && r.phase === "idle");
  // the dev start at Act 2 / 3: that act's box
  for (const act of [2, 3]) {
    const c = fresh();
    setPuppIntro(c, true);
    startPuppBoss(c, act);
    const ev = step(c, at(0, -3));
    assert.deepEqual(ev.map((e) => [e.type, e.act]), [["actIntro", act]]);
    closePuppIntro(c);
    until(c, (x) => x.phase === `act${act}`, at(0, -3));
    assert.equal(c.round, 1);
  }
});

test("T165 clue hold off (the default, dev Skip story): no boxes, the fight runs straight through as before", () => {
  const b = fresh();
  startPuppBoss(b);
  assert.equal(b.phase, "act1");
  assert.equal(puppIntroOpen(b), false);
  const log = playBot(b);
  assert.equal(b.phase, "defeated");
  assert.equal(count(log.events, "actIntro"), 0);
  setPuppIntro(b, false);
  assert.equal(closePuppIntro(b), false);
});

// ---------- T167: Act 3 ramps up as puppets are freed, and he shoots star bolts ----------

// Act 3 from its start (no clue hold), feet = a point or a function of b; each(b, events, t) every frame (t = s since the act began).
function act3Run(b, secs, feet, each = () => {}) {
  let t = 0;
  for (let i = 0; i < Math.round(secs * 60); i++) {
    const ev = step(b, typeof feet === "function" ? feet(b) : feet);
    t += DT;
    each(b, ev, t);
  }
  return t;
}
const freePuppet = (b, p) => { for (let s = 0; s < PUPP.strings; s++) for (let i = 0; i < PUPP.stringShots; i++) damagePuppBoss(b, b.puppets[p].strings[s].target); };
// a player who steps out of every red zone (as playBot) and never shoots
function dodger(b, feet) {
  return () => {
    const danger = b.zones.find((z) => Math.hypot(feet.x - z.x, feet.z - z.z) < z.r + 0.6);
    let to = STAND;
    if (danger) {
      let dx = feet.x - danger.x, dz = feet.z - danger.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { dx = 1; dz = 0; d = 1; }
      to = clampStage(danger.x + (dx / d) * (danger.r + 1.3), danger.z + (dz / d) * (danger.r + 1.3));
    } else if (b.zones.length) to = feet;
    const dx = to.x - feet.x, dz = to.z - feet.z, d = Math.hypot(dx, dz), s = Math.min(d, WALK * DT);
    if (d > 1e-9) { feet.x += (dx / d) * s; feet.z += (dz / d) * s; }
    return feet;
  };
}

// T167: the Act 3 attack clock. Every new stomp / bolt must start when it is due (its own gap after its last one ended, by the count walking
// then; the first ones at stompFirst / boltFirst), but never before the other one ended + attackGap, nor inside the calm after a freed
// puppet: start = max(due, other end + attackGap, freed + freeCalm). Returns the starts { kind, t, want } and the bolt gaps.
function scheduleRun(b, secs, feet, { freeAt = [] } = {}) {
  const last = { stomp: null, bolt: null }, due = { stomp: PUPP.stompFirst, bolt: PUPP.boltFirst }, starts = [];
  let calmUntil = -Infinity, prevStomp = false, prevBolt = false, maxZones = 0, overlap = 0;
  const todo = freeAt.slice();
  act3Run(b, secs, feet, (x, ev, t) => {
    for (const e of ev) {
      if (e.type === "stompWindup" || e.type === "starWindup") {
        const kind = e.type === "stompWindup" ? "stomp" : "bolt", other = kind === "stomp" ? "bolt" : "stomp";
        starts.push({ kind, t, want: Math.max(due[kind], last[other] === null ? -Infinity : last[other] + PUPP.attackGap, calmUntil), walking: x.puppets.filter((q) => !q.freed).length });
      }
    }
    if (x.stomp.active && x.star.active) overlap++;
    maxZones = Math.max(maxZones, x.zones.length);
    const n = x.puppets.filter((q) => q.freed).length;
    if (prevStomp && !x.stomp.active) { last.stomp = t; due.stomp = t + PUPP.stompEvery[n]; }
    if (prevBolt && !x.star.active) { last.bolt = t; due.bolt = t + PUPP.boltEvery[n]; }
    prevStomp = x.stomp.active; prevBolt = x.star.active;
    if (todo.length && t >= todo[0].t && !x.stomp.active) { // free a puppet (never the stomping one here: no cancel)
      const f = todo.shift();
      freePuppet(x, f.p);
      calmUntil = t + PUPP.freeCalm;
      const n2 = x.puppets.filter((q) => q.freed).length;
      due.stomp = Math.min(due.stomp, t + PUPP.stompEvery[n2]);
      if (!x.star.active) due.bolt = Math.min(due.bolt, t + PUPP.boltEvery[n2]);
      starts.push({ kind: "freed", t, walking: 3 - n2 });
    }
  });
  return { starts, maxZones, overlap };
}

test("T167 ramp: walk speed and stomp gap per count still walking (3 / 2 / 1); the stomp wind-up and the first stomp unchanged", () => {
  assert.deepEqual(PUPP.puppetSpeed, [0.8, 1.0, 1.2]);
  assert.deepEqual(PUPP.stompEvery, [4.5, 3.5, 2.6]);
  assert.equal(PUPP.stompWindup, 1.6, "the red zone warning is never shorter");
  assert.equal(PUPP.stompFirst, 3.5);
  const b = fresh();
  startPuppBoss(b, 3);
  const feet = dodger(b, at(STAND.x, STAND.z));
  for (const freed of [0, 1, 2]) {
    if (freed > 0) freePuppet(b, freed - 1);
    assert.equal(puppPace(b, PUPP.stompEvery), PUPP.stompEvery[freed]);
    assert.equal(puppPace(b, PUPP.puppetSpeed), PUPP.puppetSpeed[freed]);
    assert.equal(puppPace(b, PUPP.boltEvery), PUPP.boltEvery[freed]);
    const pu = b.puppets[2], speeds = [];
    let prev = { state: pu.state, angle: pu.angle }, stompT = 0, wind = 0;
    act3Run(b, 30, feet, (x) => {
      if (prev.state === "walk" && pu.state === "walk") speeds.push((Math.abs(Math.atan2(Math.sin(pu.angle - prev.angle), Math.cos(pu.angle - prev.angle))) * pu.ringR) / DT);
      prev = { state: pu.state, angle: pu.angle };
      if (x.stomp.state === "windup") wind = Math.max(wind, x.stomp.t);
      if (x.stomp.active) stompT += DT;
    });
    const mean = speeds.reduce((n, v) => n + v, 0) / speeds.length;
    assert.ok(Math.abs(mean - PUPP.puppetSpeed[freed]) < 1e-6, `${3 - freed} walking: ${mean.toFixed(3)} m/s`);
    assert.ok(wind >= PUPP.stompWindup - 2 * DT, "the full stomp wind-up at every pace");
    console.log(`  T167 Act 3, ${3 - freed} walking: ${mean.toFixed(2)} m/s`);
  }
  // the stomp gaps: a fresh act, both timers checked on the clock (scheduleRun), puppets freed at 20 s and 40 s
  const c = fresh(2);
  startPuppBoss(c, 3);
  const r = scheduleRun(c, 60, dodger(c, at(STAND.x, STAND.z)), { freeAt: [{ t: 20, p: 0 }, { t: 40, p: 1 }] });
  const st = r.starts.filter((s) => s.kind === "stomp");
  assert.ok(Math.abs(st[0].t - PUPP.stompFirst) < 2 * DT, `the first stomp at ${st[0].t.toFixed(2)} s, as before`);
  for (const s of st) assert.ok(Math.abs(s.t - s.want) < 2 * DT, `stomp at ${s.t.toFixed(2)} s, due ${s.want.toFixed(2)} s (${s.walking} walking)`);
  for (const w of [3, 2, 1]) assert.ok(st.filter((s) => s.walking === w).length >= 2, `${w} walking: stomps ${st.filter((s) => s.walking === w).length}`);
  console.log(`  T167 Act 3 clock: ${r.starts.map((s) => `${s.kind}${s.kind === "freed" ? "" : ""} ${s.t.toFixed(2)}`).join(", ")}`);
});

test("T167 his star bolts in Act 3: the first about 5 s in (after a stomp that runs then + attackGap), then 7 / 5.5 / 4.5 s between bolts by the count walking; one at a time; the Act 1 bolt (zone fixed at Koy, quick flight, hit source star)", () => {
  assert.equal(PUPP.boltFirst, 5.0);
  assert.deepEqual(PUPP.boltEvery, [7.0, 5.5, 4.5]);
  const b = fresh(3);
  startPuppBoss(b, 3);
  const r = scheduleRun(b, 70, dodger(b, at(STAND.x, STAND.z)), { freeAt: [{ t: 22, p: 1 }, { t: 45, p: 2 }] });
  const bolts = r.starts.filter((s) => s.kind === "bolt");
  // the first: due at boltFirst; the first stomp (3.5 s + 1.6 + 0.7) still runs then, so it waits until that ends + attackGap
  const firstWant = Math.max(PUPP.boltFirst, PUPP.stompFirst + PUPP.stompWindup + PUPP.stompRecover + PUPP.attackGap);
  assert.ok(Math.abs(bolts[0].t - firstWant) < 3 * DT, `the first bolt at ${bolts[0].t.toFixed(2)} s (${firstWant.toFixed(2)})`);
  assert.ok(bolts[0].t < 7, "about 5 s into the act");
  for (const s of bolts) assert.ok(Math.abs(s.t - s.want) < 2 * DT, `bolt at ${s.t.toFixed(2)} s, due ${s.want.toFixed(2)} s (${s.walking} walking)`);
  for (const w of [3, 2, 1]) assert.ok(bolts.filter((s) => s.walking === w).length >= 2, `${w} walking: bolts ${bolts.filter((s) => s.walking === w).length}`);
  assert.equal(r.overlap, 0, "never a stomp and a bolt at once");
  assert.ok(r.maxZones <= 1, "never two red zones");
  // the bolt itself: from his wand spot, the zone fixed where Koy stood at the wind-up, the T165 timing; standing in it = one star hit
  const c = fresh(4);
  startPuppBoss(c, 3);
  const koy = at(1.5, -3);
  until(c, (x) => x.star.active, koy, 60 * 20);
  assert.equal(c.star.phase, "windup");
  assert.equal(c.star.i, 0, "he shoots (figure 0)");
  assert.ok(Math.abs(c.star.fx - c.her.x) < 1e-9 && Math.abs(c.star.fz - c.her.z) < 1e-9 && c.her.pose === "pullStrings", "at his home spot, still pulling the strings");
  assert.deepEqual(c.zones.map((z) => [z.source, +z.x.toFixed(6), +z.z.toFixed(6), z.r]), [["star", 1.5, -3, PUPP.starRadius]]);
  assert.ok(c.puppets.every((pu) => pu.strings.every((s) => s.target.alive)), "the strings stay shootable during his shot");
  let wind = 0, fly = 0;
  const ev = [];
  while (c.star.phase === "windup") { ev.push(...step(c, koy)); wind += DT; }
  while (c.star.phase === "fly") { ev.push(...step(c, koy)); fly += DT; }
  assert.ok(Math.abs(wind - PUPP.starWindup) < 2 * DT && Math.abs(fly - PUPP.starFlight) < 2 * DT, `wind-up ${wind.toFixed(2)} s, flight ${fly.toFixed(2)} s`);
  assert.deepEqual(ev.filter((e) => ["star", "starLand", "hit"].includes(e.type)).map((e) => e.type + (e.source ? ":" + e.source : "")), ["star", "starLand", "hit:star"]);
  // a step out of the zone dodges it
  const d = fresh(4);
  startPuppBoss(d, 3);
  until(d, (x) => x.star.active, koy, 60 * 20);
  const ev2 = until(d, (x) => x.star.phase === "linger", at(1.5 + PUPP.starRadius + 0.3, -3));
  assert.equal(count(ev2, "hit"), 0);
});

test("T167: never two red zones, never a stomp and a bolt at once, each attack waits for the other + attackGap (still player, dodger, good bot)", () => {
  for (const seed of [1, 5, 9]) {
    const b = fresh(seed);
    startPuppBoss(b, 3);
    const r = scheduleRun(b, 300, at(STAND.x, STAND.z));
    assert.ok(r.maxZones <= 1 && r.overlap === 0);
    for (const s of r.starts) assert.ok(s.t >= s.want - 2 * DT, `${s.kind} at ${s.t.toFixed(2)} s not before ${s.want.toFixed(2)} s`);
    assert.ok(r.starts.filter((s) => s.kind === "bolt").length > 20 && r.starts.filter((s) => s.kind === "stomp").length > 20);
    const c = fresh(seed);
    startPuppBoss(c, 3);
    const r2 = scheduleRun(c, 120, dodger(c, at(STAND.x, STAND.z)), { freeAt: [{ t: 30, p: 0 }, { t: 70, p: 2 }] });
    assert.ok(r2.maxZones <= 1 && r2.overlap === 0);
    for (const s of r2.starts) if (s.want !== undefined) assert.ok(Math.abs(s.t - s.want) < 2 * DT, `${s.kind} at ${s.t.toFixed(2)} s, due ${s.want.toFixed(2)} s`);
  }
  const g = fresh(6);
  startPuppBoss(g, 3);
  const log = playBot(g);
  assert.equal(g.phase, "defeated");
  assert.ok(log.maxZones <= 1);
  assert.deepEqual(log.hits, []);
});

test("T167: no stomp or bolt while he is tangled or dizzy; freeing the last puppet stops his bolt at once", () => {
  const b = fresh();
  startPuppBoss(b, 3);
  freePuppet(b, 0); freePuppet(b, 1);
  until(b, (x) => x.star.active && x.star.phase === "windup", at(STAND.x, STAND.z), 60 * 30);
  freePuppet(b, 2);
  assert.equal(b.step, "tangled");
  assert.equal(b.star.active, false, "his bolt stops");
  assert.equal(b.zones.length, 0);
  const ev = [];
  act3Run(b, 40, at(STAND.x, STAND.z), (x, e) => { ev.push(...e); assert.equal(x.zones.length, 0, `no zone while ${x.step}`); });
  assert.equal(b.step, "dizzy", "dizzy and left alone (no body hits)");
  assert.equal(count(ev, "starWindup") + count(ev, "stompWindup") + count(ev, "hit"), 0);
  // the same with a stomp winding up at the last free
  const c = fresh(2);
  startPuppBoss(c, 3);
  until(c, (x) => x.stomp.active, at(STAND.x, STAND.z));
  for (let p = 0; p < 3; p++) freePuppet(c, p);
  assert.ok(c.step === "tangled" && !c.stomp.active && !c.star.active && c.zones.length === 0);
});

test("T167: a calm of freeCalm s after a freed puppet: an overdue stomp or bolt waits for it", () => {
  assert.ok(PUPP.freeCalm >= 1.2 && PUPP.freeCalm <= 1.8);
  // the first stomp is due at 3.5 s: free a puppet just before -> it comes freeCalm s after the free
  const b = fresh();
  startPuppBoss(b, 3);
  act3Run(b, 3.3, at(STAND.x, STAND.z));
  assert.equal(b.stomp.active, false);
  freePuppet(b, 0);
  let firstAttack = null;
  act3Run(b, 5, at(STAND.x, STAND.z), (x, ev, t) => { for (const e of ev) if ((e.type === "stompWindup" || e.type === "starWindup") && firstAttack === null) firstAttack = t; });
  assert.ok(Math.abs(firstAttack - PUPP.freeCalm) < 2 * DT, `the next attack ${firstAttack.toFixed(2)} s after the free`);
  // frees during play (a dodging player): no attack starts inside a calm, and the clock rule holds (scheduleRun)
  const e = fresh(7);
  startPuppBoss(e, 3);
  const r = scheduleRun(e, 40, dodger(e, at(STAND.x, STAND.z)), { freeAt: [{ t: 9, p: 0 }, { t: 18, p: 1 }] });
  const frees2 = r.starts.filter((s) => s.kind === "freed");
  assert.equal(frees2.length, 2);
  for (const f of frees2) for (const s of r.starts) if (s.kind !== "freed") assert.ok(!(s.t > f.t && s.t < f.t + PUPP.freeCalm - DT), `${s.kind} at ${s.t.toFixed(2)} s inside the calm after ${f.t.toFixed(2)} s`);
  for (const s of r.starts) if (s.kind !== "freed") assert.ok(Math.abs(s.t - s.want) < 2 * DT, `${s.kind} at ${s.t.toFixed(2)} s, due ${s.want.toFixed(2)} s`);
});

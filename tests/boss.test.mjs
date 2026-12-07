// Forest boss fight rules in src/logic/boss.js (T69). Pure logic, stepped in Node. Nothing is drawn.
// Covers acceptance items 1-8 of team/tasks/T69.md; each test name starts with its item number.
// Extra checks (not in the acceptance list) are marked "extra" in their names.
// Run: node --test tests/boss.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BOSS, createBoss, startBoss, updateBoss, damageBoss, restartBoss, rockPos, bossBar, zonePulse,
} from "../src/logic/boss.js";

const DT = 0.01; // step used by the tests (s)
const EPS = 1e-6;
const RADIUS = 0.4; // player radius passed to updateBoss
const DEF = { bear: { x: 0, z: -10 }, fence: { x: 0, z: -4 }, groundY: 0, arena: { x: 0, z: 0, r: 6 } };
const FAR = { x: 100, y: 0, z: 100 }; // Mikoy far outside the arena: no rock can hit him, every landing is clamped

// Seeded PRNG (mulberry32) so "random" throws are repeatable.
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

function fresh(rng = () => 0.5) {
  return createBoss(DEF, rng);
}

// One frame. Returns the events.
function tick(b, feet = FAR) {
  return updateBoss(b, DT, feet, RADIUS);
}

// Bot: each frame, hit the live target once (fence in "fence", bear in "open"), then step time,
// until the fight reaches `phase`. Records damage results, phase changes and events in `log`.
function play(b, phase, log = { results: [], phases: [], events: [] }, limit = 200000) {
  let last = b.phase;
  const note = () => {
    if (b.phase !== last) {
      log.phases.push(b.phase);
      last = b.phase;
    }
  };
  for (let i = 0; i < limit && b.phase !== phase; i++) {
    if (b.fenceTarget.alive) log.results.push(damageBoss(b, b.fenceTarget));
    else if (b.bearTarget.alive) log.results.push(damageBoss(b, b.bearTarget));
    note();
    if (b.phase === phase) break;
    log.events.push(...tick(b));
    note();
  }
  assert.equal(b.phase, phase, `bot should reach "${phase}"`);
  return log;
}

// Bring a fight to the fence phase of `round` (starts it if idle).
function toFence(b, round) {
  if (b.phase === "idle") startBoss(b);
  while (b.round < round || b.phase !== "fence") {
    if (b.phase === "fence") play(b, "open");
    else if (b.phase === "open") play(b, "rebuild");
    else play(b, "fence");
  }
  return b;
}

// Frames for `seconds`, collecting the time of each throw (time counted from the call).
function throwTimes(b, seconds, feet = FAR) {
  const times = [];
  let t = 0;
  let maxAir = 0;
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) {
    t += DT;
    for (const e of tick(b, feet)) if (e.type === "throw") times.push(t);
    maxAir = Math.max(maxAir, b.rocks.length);
  }
  return { times, maxAir };
}

// Snapshot of the fight state that a rejected action must not change.
function snap(b) {
  return JSON.stringify({
    phase: b.phase, round: b.round, time: b.time, fenceHp: b.fenceHp, bearHp: b.bearHp,
    rocks: b.rocks.length, fenceAlive: b.fenceTarget.alive, bearAlive: b.bearTarget.alive,
  });
}

// Throw one rock and return the landing event for it, with Mikoy's feet at feetAt(rock) during flight.
function landWith(feetAt) {
  const b = fresh();
  startBoss(b);
  let rock = null;
  for (let i = 0; i < 1000 && !rock; i++) {
    for (const e of tick(b, { x: 0, y: 0, z: 0 })) if (e.type === "throw") rock = e.rock;
  }
  assert.ok(rock, "a rock was thrown");
  for (let i = 0; i < 1000; i++) {
    const land = tick(b, feetAt(rock)).find((e) => e.type === "land" && e.rock === rock);
    if (land) return land;
  }
  throw new Error("rock never landed");
}

// ---------- Item 1 ----------

test("A1 full fight with a bot: fence -> open -> rebuild -> fence ... -> defeated, 3 rounds, damage strings", () => {
  const b = fresh();
  const fenceRef = b.fenceTarget;
  const bearRef = b.bearTarget;
  startBoss(b);
  // play() records phase changes after the call, so the starting "fence" is put in by hand.
  const log = play(b, "defeated", { results: [], phases: ["fence"], events: [] });

  const oneRound = (lastBear) => [...Array(24).fill("hit"), "broken", ...Array(19).fill("hit"), lastBear];
  assert.deepEqual(log.results, [...oneRound("stunned-over"), ...oneRound("stunned-over"), ...oneRound("defeated")]);
  assert.deepEqual(log.phases, ["fence", "open", "rebuild", "fence", "open", "rebuild", "fence", "open", "defeated"]);
  assert.equal(b.round, 3);
  assert.equal(b.phase, "defeated");
  const rebuilt = log.events.filter((e) => e.type === "rebuilt").map((e) => e.round);
  assert.deepEqual(rebuilt, [2, 3]);
  // Target objects keep their identity for the whole fight.
  assert.equal(b.fenceTarget, fenceRef);
  assert.equal(b.bearTarget, bearRef);
  assert.equal(damageBoss(b, b.bearTarget), "ignored", "extra: after defeat a hit changes nothing");
  assert.equal(b.phase, "defeated");
});

test("A1 extra: rebuild lasts BOSS.rebuild seconds and the fence is back to full hp", () => {
  const b = fresh();
  startBoss(b);
  play(b, "open");
  play(b, "rebuild");
  let t = 0;
  while (b.phase === "rebuild") {
    tick(b);
    t += DT;
    assert.ok(t < BOSS.rebuild + 1, "rebuild must not run much longer than BOSS.rebuild");
  }
  assert.equal(b.phase, "fence");
  assert.equal(b.round, 2);
  assert.equal(b.fenceHp, BOSS.fenceHp);
  assert.equal(b.bearHp, BOSS.bearHp);
  assert.ok(Math.abs(t - BOSS.rebuild) <= DT + EPS, `rebuild took ${t}s, expected ${BOSS.rebuild}s`);
});

// ---------- Item 2 ----------

test("A2 alive flags follow the phase; hits on non-alive targets are ignored and change nothing", () => {
  const b = fresh();
  const alive = () => [b.fenceTarget.alive, b.bearTarget.alive];

  // idle: neither can be hit
  assert.deepEqual(alive(), [false, false]);
  let s = snap(b);
  assert.equal(damageBoss(b, b.fenceTarget), "ignored");
  assert.equal(damageBoss(b, b.bearTarget), "ignored");
  assert.equal(snap(b), s, "idle: rejected hits change nothing");

  // fence: only the fence can be hit
  startBoss(b);
  assert.deepEqual(alive(), [true, false]);
  s = snap(b);
  assert.equal(damageBoss(b, b.bearTarget), "ignored");
  assert.equal(snap(b), s, "fence: bear hit changes nothing");
  assert.equal(damageBoss(b, null), "ignored");
  assert.equal(damageBoss(b, undefined), "ignored");
  assert.equal(damageBoss(b, { boss: "fence", alive: true }), "ignored", "a look-alike object is not a target");
  assert.equal(snap(b), s, "fence: null, undefined and look-alike hits change nothing");

  // open: only the bear can be hit
  play(b, "open");
  assert.deepEqual(alive(), [false, true]);
  s = snap(b);
  assert.equal(damageBoss(b, b.fenceTarget), "ignored");
  assert.equal(snap(b), s, "open: fence hit changes nothing");

  // rebuild: neither
  play(b, "rebuild");
  assert.deepEqual(alive(), [false, false]);
  s = snap(b);
  assert.equal(damageBoss(b, b.fenceTarget), "ignored");
  assert.equal(damageBoss(b, b.bearTarget), "ignored");
  assert.equal(snap(b), s, "rebuild: hits change nothing");

  // next round fence
  play(b, "fence");
  assert.deepEqual(alive(), [true, false]);

  // defeated: neither
  play(b, "defeated");
  assert.deepEqual(alive(), [false, false]);
  s = snap(b);
  assert.equal(damageBoss(b, b.fenceTarget), "ignored");
  assert.equal(damageBoss(b, b.bearTarget), "ignored");
  assert.equal(snap(b), s, "defeated: hits change nothing");
});

// ---------- Item 3 ----------

test("A3 throws: none in the first startDelay, then at each round's interval", () => {
  assert.deepEqual(BOSS.throwEvery, [3.0, 2.6, 2.2], "throw table matches the design");
  assert.equal(BOSS.startDelay, 2.0);

  for (const round of [1, 2, 3]) {
    const b = toFence(fresh(), round);
    assert.equal(b.round, round);
    const { times, maxAir } = throwTimes(b, 9);
    assert.ok(times.length >= 3, `round ${round}: at least 3 throws in 9 s, got ${times.length}`);
    // first throw after startDelay, not before
    assert.ok(times[0] >= BOSS.startDelay - EPS, `round ${round}: first throw at ${times[0]}s, before startDelay`);
    assert.ok(times[0] <= BOSS.startDelay + DT + EPS, `round ${round}: first throw at ${times[0]}s, after startDelay`);
    // then one every throwEvery[round-1]
    const want = BOSS.throwEvery[round - 1];
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1];
      assert.ok(Math.abs(gap - want) <= DT + EPS, `round ${round}: gap ${gap}s, expected ${want}s`);
    }
    assert.ok(maxAir <= BOSS.maxRocks, `round ${round}: ${maxAir} rocks in the air`);
  }
});

test("A3 no throws during open, rebuild or defeated", () => {
  const countThrowsOutsideFence = (b, seconds) => {
    let n = 0;
    const frames = Math.round(seconds / DT);
    for (let i = 0; i < frames; i++) {
      const before = b.phase;
      for (const e of tick(b)) if (e.type === "throw" && before !== "fence") n++;
    }
    return n;
  };

  const b = fresh();
  startBoss(b);
  play(b, "open");
  assert.equal(countThrowsOutsideFence(b, 6), 0, "open: no throws");
  assert.equal(b.phase, "open", "open lasts until the bear is hit");

  play(b, "rebuild");
  assert.equal(countThrowsOutsideFence(b, BOSS.rebuild - 0.1), 0, "rebuild: no throws");
  assert.equal(b.phase, "rebuild", "rebuild has not ended before its time");

  toFence(b, 3);
  play(b, "defeated");
  assert.equal(countThrowsOutsideFence(b, 6), 0, "defeated: no throws");
  let events = 0;
  for (let i = 0; i < 600; i++) events += tick(b).length;
  assert.equal(events, 0, "defeated: no events at all");
});

test("A3 landing targets stay inside the arena, even when Mikoy is far outside", () => {
  const b = fresh(mulberry32(7));
  startBoss(b);
  const throws = [];
  for (let i = 0; i < 4000; i++) {
    for (const e of tick(b, FAR)) if (e.type === "throw") throws.push(e.rock);
  }
  assert.ok(throws.length >= 10, `got ${throws.length} throws`);
  for (const r of throws) {
    const d = Math.hypot(r.to.x - DEF.arena.x, r.to.z - DEF.arena.z);
    assert.ok(d <= DEF.arena.r + EPS, `landing ${d} m from the centre, arena radius ${DEF.arena.r}`);
    assert.ok(Math.abs(d - DEF.arena.r) <= EPS, "far-away Mikoy: the landing is clamped to the arena edge");
  }
});

test("A3 landing targets are near Mikoy (within 1.0 m) and inside the arena when Mikoy stands inside it", () => {
  const feet = { x: 1, y: 0, z: 2 };
  const b = fresh(mulberry32(11));
  startBoss(b);
  const throws = [];
  for (let i = 0; i < 4000; i++) {
    for (const e of tick(b, feet)) if (e.type === "throw") throws.push(e.rock);
  }
  assert.ok(throws.length >= 10, `got ${throws.length} throws`);
  for (const r of throws) {
    const near = Math.hypot(r.to.x - feet.x, r.to.z - feet.z);
    assert.ok(near <= 1.0 + EPS, `landing ${near} m from Mikoy, max 1.0`);
    const inside = Math.hypot(r.to.x - DEF.arena.x, r.to.z - DEF.arena.z);
    assert.ok(inside <= DEF.arena.r + EPS, `landing ${inside} m from the centre`);
  }
});

test("A3 never more than maxRocks in the air, also when throws are due faster than rocks land", () => {
  const saved = BOSS.throwEvery.slice();
  try {
    BOSS.throwEvery[0] = 0.05; // throws due far faster than a rock lives (2.1 s)
    const b = fresh();
    startBoss(b);
    let maxAir = 0;
    let throws = 0;
    for (let i = 0; i < 1000; i++) {
      for (const e of tick(b)) if (e.type === "throw") throws++;
      maxAir = Math.max(maxAir, b.rocks.length);
    }
    assert.equal(BOSS.maxRocks, 2, "the cap in the design is 2");
    assert.equal(maxAir, BOSS.maxRocks, "the air fills up to the cap and no further");
    assert.ok(throws >= 5, `throws keep coming after the cap waits, got ${throws}`);
  } finally {
    BOSS.throwEvery.splice(0, BOSS.throwEvery.length, ...saved);
  }
});

// ---------- Item 4 ----------

test("A4 hitPlayer: true when standing on the target", () => {
  const land = landWith((rock) => ({ x: rock.to.x, y: 0, z: rock.to.z }));
  assert.equal(land.type, "land");
  assert.equal(land.hitPlayer, true);
});

test("A4 hitPlayer: false at zoneRadius + playerRadius + 0.1 away", () => {
  const far = BOSS.zoneRadius + RADIUS + 0.1;
  const land = landWith((rock) => ({ x: rock.to.x + far, y: 0, z: rock.to.z }));
  assert.equal(land.hitPlayer, false);
});

test("A4 hitPlayer: false when feet.y is 1.5 m above the ground (standing on the target)", () => {
  const land = landWith((rock) => ({ x: rock.to.x, y: 1.5, z: rock.to.z }));
  assert.equal(land.hitPlayer, false);
});

test("A4 extra: edges of the hit window and a jump under 1.0 m", () => {
  const inside = landWith((rock) => ({ x: rock.to.x + BOSS.zoneRadius + RADIUS - 0.05, y: 0, z: rock.to.z }));
  assert.equal(inside.hitPlayer, true, "0.05 m inside the edge is a hit");
  const lowJump = landWith((rock) => ({ x: rock.to.x, y: 0.9, z: rock.to.z }));
  assert.equal(lowJump.hitPlayer, true, "feet 0.9 m up still count (within 1.0 m)");
  const below = landWith((rock) => ({ x: rock.to.x, y: -1.5, z: rock.to.z }));
  assert.equal(below.hitPlayer, false, "feet 1.5 m below the ground do not count");
});

// ---------- Item 5 ----------

test("A5 restartBoss mid round 2 -> round 1 fence, full hp, no rocks", () => {
  const b = toFence(fresh(), 2);
  const fenceRef = b.fenceTarget;
  for (let i = 0; i < 5; i++) damageBoss(b, b.fenceTarget); // fence part down
  // wait until a rock is in the air
  for (let i = 0; i < 1000 && b.rocks.length === 0; i++) tick(b);
  assert.ok(b.rocks.length > 0, "a rock is in the air before the restart");
  assert.equal(b.fenceHp, BOSS.fenceHp - 5);

  restartBoss(b);
  assert.equal(b.phase, "fence");
  assert.equal(b.round, 1);
  assert.equal(b.fenceHp, BOSS.fenceHp);
  assert.equal(b.bearHp, BOSS.bearHp);
  assert.equal(b.rocks.length, 0, "rocks cleared");
  assert.equal(b.fenceTarget.alive, true);
  assert.equal(b.bearTarget.alive, false);
  assert.equal(b.fenceTarget, fenceRef, "target identity kept across the restart");

  // throws start again after startDelay
  const { times } = throwTimes(b, 3);
  assert.ok(times.length >= 1);
  assert.ok(Math.abs(times[0] - BOSS.startDelay) <= DT + EPS, `first throw after restart at ${times[0]}s`);
});

test("A5 extra: restartBoss from open and from rebuild also goes back to round 1", () => {
  const b = toFence(fresh(), 1);
  play(b, "open");
  restartBoss(b);
  assert.equal(b.phase, "fence");
  assert.equal(b.round, 1);
  assert.equal(b.bearHp, BOSS.bearHp);

  play(b, "open");
  play(b, "rebuild");
  restartBoss(b);
  assert.equal(b.phase, "fence");
  assert.equal(b.round, 1);
  assert.equal(b.fenceHp, BOSS.fenceHp);
});

test("A5 restartBoss does nothing when idle or defeated", () => {
  const idle = fresh();
  let s = snap(idle);
  restartBoss(idle);
  assert.equal(idle.phase, "idle");
  assert.equal(snap(idle), s, "idle: restart changes nothing");

  const done = fresh();
  startBoss(done);
  play(done, "defeated");
  s = snap(done);
  restartBoss(done);
  assert.equal(done.phase, "defeated");
  assert.equal(snap(done), s, "defeated: restart changes nothing");
});

test("A5 extra: startBoss does nothing outside idle", () => {
  const b = toFence(fresh(), 2);
  const s = snap(b);
  startBoss(b);
  assert.equal(snap(b), s);
});

// ---------- Item 6 ----------

test("A6 rockPos: at from during windup, at the target on the ground at landing, above both ends mid-flight", () => {
  const b = fresh();
  startBoss(b);
  let rock = null;
  for (let i = 0; i < 1000 && !rock; i++) {
    for (const e of tick(b)) if (e.type === "throw") rock = e.rock;
  }
  assert.ok(rock);
  assert.equal(rock.state, "windup");

  const p0 = rockPos(rock, DEF.groundY);
  assert.deepEqual(p0, rock.from, "windup: at from");
  assert.equal(p0.y, DEF.groundY + 3.2, "windup: over the bear's head");

  // landing: the same rock object comes back in the land event
  const land = landWith((r) => ({ x: r.to.x, y: 0, z: r.to.z }));
  const pEnd = rockPos(land.rock, DEF.groundY);
  assert.ok(Math.abs(pEnd.x - land.rock.to.x) <= EPS, "landing x is the target");
  assert.ok(Math.abs(pEnd.z - land.rock.to.z) <= EPS, "landing z is the target");
  assert.ok(Math.abs(pEnd.y - DEF.groundY) <= EPS, "landing y is on the ground");

  // mid-flight: higher than both ends, top 3 m above the higher end
  const mid = { state: "flying", t: BOSS.flight / 2, from: { x: 0, y: 3.2, z: -10 }, to: { x: 4, z: -10 } };
  const pm = rockPos(mid, 0);
  assert.ok(Math.abs(pm.x - 2) <= EPS && Math.abs(pm.z + 10) <= EPS, "mid-flight: halfway across");
  assert.ok(pm.y > mid.from.y && pm.y > 0, "mid-flight: higher than both ends");
  assert.ok(Math.abs(pm.y - (mid.from.y + 3)) <= EPS, `mid-flight top ${pm.y}, expected 3 m above ${mid.from.y}`);
});

test("A6 extra: rockPos reuses the output object when one is given", () => {
  const out = { x: 0, y: 0, z: 0 };
  const rock = { state: "windup", t: 0, from: { x: 1, y: 2, z: 3 }, to: { x: 0, z: 0 } };
  const got = rockPos(rock, 0, out);
  assert.equal(got, out);
  assert.deepEqual(out, { x: 1, y: 2, z: 3 });
});

// ---------- Item 7 ----------

test("A7 bossBar: fractions in fence and open, null otherwise", () => {
  const b = fresh();
  assert.equal(bossBar(b), null, "idle: no bar");

  startBoss(b);
  assert.deepEqual(bossBar(b), { label: "fence", frac: 1 });
  for (let i = 0; i < 5; i++) damageBoss(b, b.fenceTarget);
  const f = bossBar(b);
  assert.equal(f.label, "fence");
  assert.ok(Math.abs(f.frac - 20 / 25) <= EPS, `fence frac ${f.frac}`);

  play(b, "open");
  assert.deepEqual(bossBar(b), { label: "bear", frac: 1 });
  for (let i = 0; i < 5; i++) damageBoss(b, b.bearTarget);
  const o = bossBar(b);
  assert.equal(o.label, "bear");
  assert.ok(Math.abs(o.frac - 15 / 20) <= EPS, `bear frac ${o.frac}`);

  play(b, "rebuild");
  assert.equal(bossBar(b), null, "rebuild: no bar");

  play(b, "fence");
  assert.deepEqual(bossBar(b), { label: "fence", frac: 1 }, "round 2 fence: full again");

  play(b, "defeated");
  assert.equal(bossBar(b), null, "defeated: no bar");
});

// ---------- Item 8 ----------

test("A8 boss module has no Babylon, DOM or window references", () => {
  const src = readFileSync(new URL("../src/logic/boss.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /@babylonjs/);
  assert.doesNotMatch(src, /\bdocument\b/);
  assert.doesNotMatch(src, /\bwindow\b/);
  assert.doesNotMatch(src, /^\s*import\s/m, "no imports at all");
});

// ---------- Extras ----------

test("extra: a rock thrown before the fence breaks keeps flying and lands normally", () => {
  const b = fresh();
  startBoss(b);
  let rock = null;
  for (let i = 0; i < 1000 && !rock; i++) {
    for (const e of tick(b)) if (e.type === "throw") rock = e.rock;
  }
  assert.ok(rock);
  play(b, "open"); // fence broken within about 0.25 s, the rock is still in windup
  assert.equal(b.phase, "open");
  assert.ok(b.rocks.includes(rock), "rock still in the air after the break");

  let landed = null;
  let phaseAtLanding = null;
  for (let i = 0; i < 1000 && !landed; i++) {
    const before = b.phase;
    const ev = tick(b);
    const land = ev.find((e) => e.type === "land" && e.rock === rock);
    if (land) {
      landed = land;
      phaseAtLanding = before;
    }
  }
  assert.ok(landed, "the rock landed");
  assert.equal(phaseAtLanding, "open", "it landed during the open phase");
});

test("extra: zonePulse is 0 at the throw and 1 at the landing", () => {
  const land = landWith((rock) => ({ x: rock.to.x, y: 0, z: rock.to.z }));
  assert.equal(zonePulse({ state: "windup", t: 0 }), 0);
  assert.equal(zonePulse(land.rock), 1);
  const mid = zonePulse({ state: "flying", t: 0.5 });
  assert.ok(mid > 0 && mid < 1);
});

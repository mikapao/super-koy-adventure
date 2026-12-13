// T132: on the sled run a bump into a snowman / rock and a missed ramp (pit fall) each cost 1 heart through the T131 rule
// (logic/health.js hazardHit, called by main.js damagePlayer). The ride (logic/sled.js) only marks the events with damage: 1;
// these tests feed those events through hazardHit the way main.js rideStep does.
// Run: node --test tests/t132-sled-hearts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRide, startRide, stepRide, SLED } from "../src/logic/sled.js";
import { createHealth, hazardHit } from "../src/logic/health.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const def = assembleStage(json).sled;
const DT = 1 / 60;
const flat = { ...def, obstacles: [], pits: [] };
const man = { kind: "snowman", s: def.padS + 40, lat: 0, x: 0, y: 0, z: 0, r: 0.5, h: 1.9 };
const rock = { kind: "rock", s: def.padS + 40, lat: 0, x: 0, y: 0, z: 0, r: 0.6, h: 0.6 };

// Runs the ride for `secs`, every event with damage goes through hazardHit (main.js rideStep -> damagePlayer). Returns the counts.
function run(r, { secs = 14, steer = () => 0, jump = () => false, invincible = false, health = createHealth() } = {}) {
  let now = 0;
  const out = { health, results: [], bumps: 0, pitfalls: 0, damageEvents: 0 };
  while (r.phase === "riding" && now < secs) {
    const evs = stepRide(r, { steer: steer(r), jumpPressed: jump(r) }, DT);
    now += DT;
    for (const e of evs) {
      if (e.type === "bump") out.bumps++;
      if (e.type === "pitfall") out.pitfalls++;
      if (e.damage > 0) { out.damageEvents++; out.results.push(hazardHit(health, now, invincible)); }
    }
  }
  return out;
}

test("a snowman bump costs 1 heart (3 -> 2), hurt + blink", () => {
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  const o = run(r);
  assert.equal(o.bumps, 1);
  assert.deepEqual(o.results, ["hurt"]);
  assert.equal(o.health.hearts, 2);
});

test("a rock bump costs 1 heart; hopping over the low rock costs nothing", () => {
  const r = createRide({ ...flat, obstacles: [rock] }); startRide(r);
  assert.equal(run(r).health.hearts, 2);
  const r2 = createRide({ ...flat, obstacles: [rock] }); startRide(r2);
  const o2 = run(r2, { jump: (q) => rock.s - q.s < 3.0 && rock.s - q.s > 2.2 });
  assert.equal(o2.bumps, 0, "cleared with a hop");
  assert.equal(o2.health.hearts, 3);
});

test("steering round the obstacle (a miss) costs nothing", () => {
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  const o = run(r, { steer: (q) => (man.s - q.s < 14 && man.s - q.s > -4 ? 1 : 0) });
  assert.equal(o.bumps, 0);
  assert.equal(o.health.hearts, 3);
});

test("one bump = one heart: no chain while the sled slides on past / through the obstacle", () => {
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  const o = run(r, { secs: 40 }); // long after the hurt blink has ended
  assert.equal(o.damageEvents, 1);
  assert.equal(o.health.hearts, 2);
});

test("dev 'Can't get hurt': a bump and a pit fall cost nothing", () => {
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  const o = run(r, { invincible: true });
  assert.equal(o.bumps, 1);
  assert.deepEqual(o.results, ["ignored"]);
  assert.equal(o.health.hearts, 3);
  const p = pitRun(true);
  assert.equal(p.pitfalls, 1);
  assert.equal(p.health.hearts, 3);
});

// The first pit of the real lane, approached outside its ramp: a pit fall.
function pitRun(invincible = false, health = createHealth()) {
  const pit = def.pits[0], side = pit.ramp.lat1 + 0.5 <= def.width / 2 - SLED.margin ? pit.ramp.lat1 + 0.5 : pit.ramp.lat0 - 0.5;
  const r = createRide({ ...def, obstacles: [] }); startRide(r);
  r.s = pit.ramp.s0 - 22; r.lat = side; r.v = 8;
  let fallen = false;
  const o = run(r, {
    secs: 6, invincible, health,
    steer: (q) => { if (q.fall) fallen = true; return fallen ? 0 : Math.max(-1, Math.min(1, (side - q.lat) * 2)); },
  });
  o.ride = r;
  return o;
}

test("a missed ramp (pit fall) costs 1 heart; the sled comes back on the lane as before", () => {
  const o = pitRun();
  assert.equal(o.pitfalls, 1);
  assert.deepEqual(o.results, ["hurt"]);
  assert.equal(o.health.hearts, 2);
  assert.equal(o.ride.phase, "riding");
  assert.equal(o.ride.fall, null, "back on the lane");
});

test("a ramp jump (launch + soft landing) costs nothing", () => {
  const pit = def.pits[0], mid = (pit.ramp.lat0 + pit.ramp.lat1) / 2;
  const r = createRide({ ...def, obstacles: [] }); startRide(r);
  r.s = pit.ramp.s0 - 22; r.lat = mid; r.v = 8;
  const o = run(r, { secs: 5, steer: (q) => (q.s < pit.s0 ? Math.max(-1, Math.min(1, (mid - q.lat) * 2)) : 0) });
  assert.equal(o.pitfalls, 0);
  assert.equal(r.jumps, 1);
  assert.equal(o.health.hearts, 3);
});

test("the last heart lost on the sled is 'depleted' (main.js: back at the checkpoint, no game over)", () => {
  const h = createHealth(); h.hearts = 1;
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  assert.deepEqual(run(r, { health: h }).results, ["depleted"]);
  const h2 = createHealth(); h2.hearts = 1;
  assert.deepEqual(pitRun(false, h2).results, ["depleted"]);
});

test("main.js rideStep: bump and pitfall call damagePlayer(); on 'depleted' the rest of the step is dropped", () => {
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("function rideStep("), src.indexOf("function physicsStep("));
  assert.ok(body.length > 100, "rideStep found");
  const bump = body.slice(body.indexOf('e.type === "bump"'));
  const pit = body.slice(body.indexOf('e.type === "pitfall"'), body.indexOf('e.type === "respawn"'));
  assert.match(bump.slice(0, 600), /e\.damage > 0 && damagePlayer\(\) === "depleted"\)[^\n]*return;/);
  assert.match(pit, /e\.damage > 0 && damagePlayer\(\) === "depleted"\)[^\n]*return;/);
  // damagePlayer uses the T131 rule (hazardHit with the dev switch)
  assert.match(src, /hazardHit\(health, gameTime, devOpts\.invincible\)/);
});

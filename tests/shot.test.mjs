// Magic-shot cooldown and aim assist in src/logic/shot.js (T08, contract in team/02_design.md).
// Pure logic only: `now` is game seconds. Bolt flight, aim feel and the HUD are browser checks, not here.
// Run: node --test tests/shot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShooter, tryShoot, shootTick, pickTarget, steerBolt, AIM } from "../src/logic/shot.js";
import { ENEMY } from "../src/logic/enemy.js";

const RAD = Math.PI / 180;

// Enemy placed `dist` metres from the origin at `deg` degrees from straight ahead (yaw 0 = +z).
function at(id, deg, dist, extra = {}) {
  return {
    id,
    x: dist * Math.sin(deg * RAD),
    y: 0,
    z: dist * Math.cos(deg * RAD),
    alive: true,
    ...extra,
  };
}

const ORIGIN = { x: 0, y: 0, z: 0 };

// ---- cooldown ----

test("createShooter defaults to a 0.3 s cooldown", () => {
  const s = createShooter();
  assert.equal(s.cooldown, 0.3);
});

test("createShooter accepts a custom cooldown", () => {
  const s = createShooter({ cooldown: 0.5 });
  assert.equal(s.cooldown, 0.5);
  assert.equal(tryShoot(s, 0), true);
  assert.equal(tryShoot(s, 0.49), false);
  assert.equal(tryShoot(s, 0.5), true);
});

test("first shot fires at time 0", () => {
  const s = createShooter();
  assert.equal(tryShoot(s, 0), true);
});

test("first shot fires at any time, even a long way in", () => {
  const s = createShooter();
  assert.equal(tryShoot(s, 1234.5), true);
});

test("a second shot 0.2999 s later is refused", () => {
  const s = createShooter();
  tryShoot(s, 0);
  assert.equal(tryShoot(s, 0.2999), false);
});

test("a second shot at exactly 0.3 s is allowed", () => {
  const s = createShooter();
  tryShoot(s, 0);
  assert.equal(tryShoot(s, 0.3), true);
});

test("a refused attempt does not restart the cooldown", () => {
  const s = createShooter();
  assert.equal(tryShoot(s, 0), true);
  assert.equal(tryShoot(s, 0.1), false);
  assert.equal(tryShoot(s, 0.2), false);
  assert.equal(tryShoot(s, 0.3), true, "cooldown counts from the accepted shot at 0, not from the refusals");
});

test("cooldown runs from the last accepted shot", () => {
  const s = createShooter();
  assert.equal(tryShoot(s, 0), true);
  assert.equal(tryShoot(s, 0.3), true);
  assert.equal(tryShoot(s, 0.5), false);
  assert.equal(tryShoot(s, 0.6), true);
});

test("holding fire at 0.1 s ticks fires at 0, 0.3 and 0.6 s only", () => {
  const s = createShooter();
  const times = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
  const results = times.map((t) => tryShoot(s, t));
  assert.deepEqual(results, [true, false, false, true, false, false, true]);
});

test("cooldown 0 allows a shot on every call", () => {
  const s = createShooter({ cooldown: 0 });
  assert.equal(tryShoot(s, 1), true);
  assert.equal(tryShoot(s, 1), true);
});

// ---- pickTarget: nearest wins ----

test("nearest enemy wins regardless of array order", () => {
  const far = { id: "far", x: 0, y: 0, z: 10, alive: true };
  const near = { id: "near", x: 0, y: 0, z: 4, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [far, near]).id, "near");
  assert.equal(pickTarget(ORIGIN, 0, [near, far]).id, "near");
});

test("nearest is measured in flat x/z, ignoring height", () => {
  const high = { id: "high", x: 0, y: 50, z: 3, alive: true };
  const low = { id: "low", x: 0, y: 0, z: 5, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [low, high]).id, "high");
});

test("returns the same object that was passed in", () => {
  const e = { id: "a", x: 0, y: 0, z: 3, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

// ---- pickTarget: range edge (16 m, design section 2) ----

test("AIM constant is 16 m and 45 deg", () => {
  assert.deepEqual(AIM, { range: 16, coneDeg: 45 });
});

test("enemy at exactly 16 m is targeted (default range)", () => {
  const e = { id: "edge", x: 0, y: 0, z: 16, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at 16.01 m is not targeted (default range)", () => {
  const e = { id: "out", x: 0, y: 0, z: 16.01, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e]), null);
});

test("range is flat distance: 16 m away across x counts, height is ignored", () => {
  const e = { id: "side", x: 16, y: 30, z: 0, alive: true };
  assert.equal(pickTarget(ORIGIN, Math.PI / 2, [e]), e, "facing +x, 16 m ahead, very high up");
});

test("passing AIM gives the same answer as the defaults at 16 m and 45 deg", () => {
  const e = { id: "edge", x: 0, y: 0, z: 16, alive: true };
  const f = at("cone", 45, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e], AIM), e);
  assert.equal(pickTarget(ORIGIN, 0, [f], AIM), f);
});

test("custom range option shrinks the reach", () => {
  const e = { id: "six", x: 0, y: 0, z: 6, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e], { range: 5 }), null);
  assert.equal(pickTarget(ORIGIN, 0, [e], { range: 6 }), e);
});

// ---- pickTarget: 45 degree cone edge (default cone) ----

test("enemy at 44 degrees off facing is targeted", () => {
  const e = at("in", 44, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at exactly 45 degrees off facing is targeted", () => {
  const e = at("edge", 45, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at 46 degrees off facing is not targeted", () => {
  const e = at("out", 46, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), null);
});

test("cone is symmetric: -45 degrees is targeted, -46 is not", () => {
  const edge = at("edge", -45, 5);
  const out = at("out", -46, 5);
  assert.equal(pickTarget(ORIGIN, 0, [edge]), edge);
  assert.equal(pickTarget(ORIGIN, 0, [out]), null);
});

test("cone follows facing yaw: enemy 90 degrees to the side is not targeted, straight ahead of yaw PI/2 is", () => {
  const ahead = { id: "ahead", x: 5, y: 0, z: 0, alive: true };   // facing +x
  const side = { id: "side", x: 0, y: 0, z: 5, alive: true };     // 90 deg to the side
  assert.equal(pickTarget(ORIGIN, Math.PI / 2, [ahead]), ahead);
  assert.equal(pickTarget(ORIGIN, Math.PI / 2, [side]), null);
});

test("enemy on top of the origin (no direction) counts as in front", () => {
  const e = { id: "on-top", x: 0, y: 0, z: 0, alive: true };
  assert.equal(pickTarget(ORIGIN, 1.2, [e]), e);
});

test("custom coneDeg option narrows the cone", () => {
  const e = at("twenty", 20, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e], { coneDeg: 15 }), null);
  assert.equal(pickTarget(ORIGIN, 0, [e], { coneDeg: 20 }), e);
});

test("an out-of-cone enemy that is nearer does not beat an in-cone farther one", () => {
  const sideNear = at("sideNear", 60, 2);
  const frontFar = at("frontFar", 0, 9);
  assert.equal(pickTarget(ORIGIN, 0, [sideNear, frontFar]), frontFar);
});

// ---- pickTarget: dead enemies, none ----

test("dead enemies are skipped even when nearest", () => {
  const dead = { id: "dead", x: 0, y: 0, z: 2, alive: false };
  const alive = { id: "alive", x: 0, y: 0, z: 8, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [dead, alive]).id, "alive");
});

test("only dead enemies in range gives null", () => {
  const dead = { id: "dead", x: 0, y: 0, z: 2, alive: false };
  assert.equal(pickTarget(ORIGIN, 0, [dead]), null);
});

test("no enemies gives null", () => {
  assert.equal(pickTarget(ORIGIN, 0, []), null);
});

test("enemies all out of range gives null", () => {
  const list = [
    { id: "a", x: 0, y: 0, z: 17, alive: true },
    { id: "b", x: 0, y: 0, z: -20, alive: true },
  ];
  assert.equal(pickTarget(ORIGIN, 0, list), null);
});

test("enemies all out of cone gives null", () => {
  const list = [at("a", 90, 3), at("b", 180, 3)];
  assert.equal(pickTarget(ORIGIN, 0, list), null);
});

test("origin is used as the start point, not (0,0)", () => {
  const origin = { x: 100, y: 0, z: 100 };
  const e = { id: "near", x: 100, y: 0, z: 103, alive: true };
  assert.equal(pickTarget(origin, 0, [e]), e);
});

// ---- steerBolt: homing direction (T20, design section 2) ----

const BOLT_SPEED = 18;   // m/s, bolt.js
const HOME_Y = 0.6;      // bolt aims at target y + 0.6, bolt.js

test("steerBolt sets the direction to a unit vector pointing at the target", () => {
  const b = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1 };
  const r = steerBolt(b, { x: 3, y: 4, z: 0 }, 1 / 60);
  assert.equal(r, b, "returns the same bolt");
  assert.ok(Math.abs(b.dx - 0.6) < 1e-9, `dx ${b.dx}`);
  assert.ok(Math.abs(b.dy - 0.8) < 1e-9, `dy ${b.dy}`);
  assert.ok(Math.abs(b.dz) < 1e-9, `dz ${b.dz}`);
  assert.ok(Math.abs(Math.hypot(b.dx, b.dy, b.dz) - 1) < 1e-9, "unit length");
});

test("steerBolt works from a non-origin position and aims behind when the target is behind", () => {
  const b = { x: 1, y: 2, z: 3, dx: 1, dy: 0, dz: 0 };
  steerBolt(b, { x: 1, y: 2, z: -7 }, 1 / 60);
  assert.ok(Math.abs(b.dx) < 1e-9);
  assert.ok(Math.abs(b.dy) < 1e-9);
  assert.ok(Math.abs(b.dz + 1) < 1e-9, `dz ${b.dz}`);
});

test("steerBolt does not move the bolt, only turns it", () => {
  const b = { x: 1, y: 2, z: 3, dx: 0, dy: 0, dz: 1 };
  steerBolt(b, { x: 10, y: 2, z: 3 }, 1 / 60);
  assert.equal(b.x, 1);
  assert.equal(b.y, 2);
  assert.equal(b.z, 3);
});

test("steerBolt turns a bolt that is flying the wrong way straight at the target in one call (unlimited turn)", () => {
  const b = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1 };
  steerBolt(b, { x: 0, y: 0, z: 5 }, 1 / 60);
  assert.equal(b.dx, 0);
  assert.equal(b.dy, 0);
  assert.equal(b.dz, 1);
});

test("steerBolt leaves the direction unchanged when the bolt is on top of the target", () => {
  const b = { x: 2, y: 0.6, z: 5, dx: 0.6, dy: 0, dz: 0.8 };
  const r = steerBolt(b, { x: 2, y: 0.6, z: 5 }, 1 / 60);
  assert.equal(r, b);
  assert.equal(b.dx, 0.6);
  assert.equal(b.dy, 0);
  assert.equal(b.dz, 0.8);
});

test("steerBolt leaves the direction unchanged within 1e-7 m of the target", () => {
  const b = { x: 0, y: 0, z: 0, dx: 0, dy: 1, dz: 0 };
  steerBolt(b, { x: 1e-7, y: 0, z: 0 }, 1 / 60);
  assert.equal(b.dx, 0);
  assert.equal(b.dy, 1);
  assert.equal(b.dz, 0);
});

// Flies a bolt (18 m/s, stepped at dt) at a target that starts `dist` m away at bearing `deg` (yaw 0 = +z),
// moving at constant velocity `vel` (m/s, x/z). The bolt starts facing `facingDeg`. Hit = within ENEMY.radius.
function flyBolt({ dist, deg, facingDeg, vel, dt = 1 / 60, maxT = 3 }) {
  const tx0 = dist * Math.sin(deg * RAD), tz0 = dist * Math.cos(deg * RAD);
  const bolt = { x: 0, y: 1, z: 0, dx: Math.sin(facingDeg * RAD), dy: 0, dz: Math.cos(facingDeg * RAD) };
  const step = BOLT_SPEED * dt;
  let t = 0, travelled = 0;
  while (t <= maxT + 1e-9) {
    const target = { x: tx0 + vel.x * t, y: HOME_Y, z: tz0 + vel.z * t };
    const d = Math.hypot(target.x - bolt.x, target.y - bolt.y, target.z - bolt.z);
    if (d <= ENEMY.radius) return { hit: true, t, travelled };
    steerBolt(bolt, target, dt);
    bolt.x += bolt.dx * step; bolt.y += bolt.dy * step; bolt.z += bolt.dz * step;
    travelled += step;
    t += dt;
  }
  return { hit: false, t, travelled };
}

test("a simulated moving target is always reached within 3 s and 30 m of flight (bolt 18 m/s, 1 to 16 m, any side)", () => {
  const speeds = [
    { name: "still", kind: "still", v: 0 },
    { name: "crossing 1.5 m/s", kind: "perp", v: 1.5 },
    { name: "crossing 4 m/s", kind: "perp", v: 4 },
    { name: "crossing 8 m/s", kind: "perp", v: 8 },
    { name: "running away 8 m/s", kind: "away", v: 8 },
    { name: "coming in 4 m/s", kind: "toward", v: 4 },
  ];
  const sides = [
    { name: "bolt faces away", off: 180 },
    { name: "bolt faces 90 deg off", off: 90 },
  ];
  const fails = [];
  let worstT = 0, worstPath = 0, runs = 0;
  for (const sp of speeds) {
    for (const side of sides) {
      for (let deg = 0; deg < 360; deg += 30) {
        for (const dist of [1, 4, 8, 12, 16]) {
          const los = { x: Math.sin(deg * RAD), z: Math.cos(deg * RAD) };
          const perp = { x: Math.cos(deg * RAD), z: -Math.sin(deg * RAD) };
          const vel = sp.kind === "still" ? { x: 0, z: 0 }
            : sp.kind === "perp" ? { x: perp.x * sp.v, z: perp.z * sp.v }
            : sp.kind === "away" ? { x: los.x * sp.v, z: los.z * sp.v }
            : { x: -los.x * sp.v, z: -los.z * sp.v };
          const r = flyBolt({ dist, deg, facingDeg: deg + side.off, vel });
          runs++;
          worstT = Math.max(worstT, r.t);
          worstPath = Math.max(worstPath, r.travelled);
          if (!r.hit || r.t > 3 || r.travelled > 30) {
            fails.push(`${sp.name}, ${side.name}, bearing ${deg}, ${dist} m: hit=${r.hit} t=${r.t.toFixed(2)} path=${r.travelled.toFixed(1)}`);
          }
        }
      }
    }
  }
  console.log(`steerBolt sweep: ${runs} flights, worst hit time ${worstT.toFixed(2)} s, worst path ${worstPath.toFixed(1)} m`);
  assert.equal(fails.length, 0, `${fails.length} flights missed the limits, first: ${fails.slice(0, 5).join(" | ")}`);
});

test("a stationary target 16 m away is hit by a bolt that starts facing away from it", () => {
  const r = flyBolt({ dist: 16, deg: 0, facingDeg: 180, vel: { x: 0, z: 0 } });
  assert.equal(r.hit, true);
  assert.ok(r.t <= 3, `t ${r.t}`);
});

// ---- shootTick: press buffer and hold repeat (T39, src/logic/shot.js) ----
// Times are k / 60 (one 60 Hz frame each) so the cooldown edge is exact: 18 / 60 is the same double as 0.3.

test("shootTick: a press when ready fires at once", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, false, true), true);
});

test("shootTick: a press during the cooldown returns false, then fires on the first tick at readyAt", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, false, true), true);          // first shot, readyAt = 0.3
  assert.equal(shootTick(s, 0.1, false, true), false);       // tap inside the cooldown
  assert.equal(shootTick(s, 0.2, false, false), false);      // released, still cooling down
  assert.equal(shootTick(s, 0.29, false, false), false);
  assert.equal(shootTick(s, 0.3, false, false), true, "buffered tap fires at readyAt with pressed=false");
  assert.equal(shootTick(s, 0.31, false, false), false, "and only once");
});

test("shootTick: a buffered tap fires on the first 60 Hz frame at or after readyAt, even though released", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, false, true), true);
  let fired = null;
  // Tap at frame 6 (0.1 s), released from frame 7 on. Count which frame it fires on.
  for (let f = 1; f <= 60 && fired === null; f++) {
    const pressed = f === 6;
    if (shootTick(s, f / 60, false, pressed)) fired = f;
  }
  assert.equal(fired, 18, "frame 18 is 0.3 s, the first frame at readyAt");
});

test("shootTick: two quick taps give exactly two shots, the second at the cooldown end", () => {
  const s = createShooter();
  const shots = [];
  for (let f = 0; f <= 60; f++) {
    const pressed = f === 0 || f === 3;   // two taps 0.05 s apart
    if (shootTick(s, f / 60, false, pressed)) shots.push(f / 60);
  }
  assert.equal(shots.length, 2, `shots at ${shots.join(", ")}`);
  assert.equal(shots[0], 0);
  assert.equal(shots[1], 0.3, "second shot exactly at the cooldown end");
});

test("shootTick: a tap in the cooldown plus a second tap in the same window still gives one buffered shot", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, false, true), true);
  assert.equal(shootTick(s, 0.05, false, true), false);
  assert.equal(shootTick(s, 0.1, false, true), false, "a second press while already queued does not add a shot");
  assert.equal(shootTick(s, 0.3, false, false), true);
  assert.equal(shootTick(s, 0.6, false, false), false, "no third shot from the same two taps");
});

test("shootTick: holding repeats every 0.3 s (4 shots in 1 s of held frames)", () => {
  const s = createShooter();
  const shots = [];
  for (let f = 0; f < 60; f++) {
    if (shootTick(s, f / 60, true, false)) shots.push(f);
  }
  assert.deepEqual(shots, [0, 18, 36, 54], "frames 0, 0.3 s, 0.6 s, 0.9 s");
});

test("shootTick: holding with a press at the start gives the same repeat, not an extra shot", () => {
  const s = createShooter();
  const shots = [];
  for (let f = 0; f < 60; f++) {
    if (shootTick(s, f / 60, true, f === 0)) shots.push(f);
  }
  assert.deepEqual(shots, [0, 18, 36, 54]);
});

test("shootTick: pressed and held together on one tick fires once", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, true, true), true);
  assert.equal(shootTick(s, 0, true, true), false, "same instant, same frame: no second shot");
  assert.equal(shootTick(s, 0.1, true, true), false);
});

test("shootTick: press while held and queued during cooldown gives one shot at readyAt, then the hold repeat", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 0, true, false), true);
  assert.equal(shootTick(s, 0.1, true, true), false, "press during cooldown, still held");
  assert.equal(shootTick(s, 0.3, true, false), true, "one shot at readyAt (press and hold agree, not two)");
  assert.equal(shootTick(s, 0.3, true, false), false, "no second shot in the same instant");
  assert.equal(shootTick(s, 0.6, true, false), true, "hold repeat continues at the cooldown rate");
});

test("shootTick: nothing pressed or held never fires and leaves the cooldown untouched", () => {
  const s = createShooter();
  for (let f = 0; f < 60; f++) assert.equal(shootTick(s, f / 60, false, false), false);
  assert.equal(s.readyAt, -Infinity, "no shot, so the cooldown never started");
  assert.equal(shootTick(s, 0, false, true), true, "a press after idle still fires at once");
});

test("shootTick: a press whose release came before the cooldown ended still fires exactly once", () => {
  const s = createShooter();
  shootTick(s, 0, false, true);
  shootTick(s, 0.05, false, true);   // pressed then released within the cooldown
  shootTick(s, 0.1, false, false);
  const later = [0.2, 0.3, 0.4, 0.5].map((t) => shootTick(s, t, false, false));
  assert.deepEqual(later, [false, true, false, false]);
});

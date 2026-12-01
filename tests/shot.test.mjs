// Magic-shot cooldown and aim assist in src/logic/shot.js (T08, contract in team/02_design.md).
// Pure logic only: `now` is game seconds. Bolt flight, aim feel and the HUD are browser checks, not here.
// Run: node --test tests/shot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShooter, tryShoot, pickTarget } from "../src/logic/shot.js";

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

// ---- pickTarget: range edge (14 m) ----

test("enemy at exactly 14 m is targeted", () => {
  const e = { id: "edge", x: 0, y: 0, z: 14, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at 14.01 m is not targeted", () => {
  const e = { id: "out", x: 0, y: 0, z: 14.01, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e]), null);
});

test("range is flat distance: 14 m away across x counts, height is ignored", () => {
  const e = { id: "side", x: 14, y: 30, z: 0, alive: true };
  assert.equal(pickTarget(ORIGIN, Math.PI / 2, [e]), e, "facing +x, 14 m ahead, very high up");
});

test("custom range option shrinks the reach", () => {
  const e = { id: "six", x: 0, y: 0, z: 6, alive: true };
  assert.equal(pickTarget(ORIGIN, 0, [e], { range: 5 }), null);
  assert.equal(pickTarget(ORIGIN, 0, [e], { range: 6 }), e);
});

// ---- pickTarget: 35 degree cone edge ----

test("enemy at 34 degrees off facing is targeted", () => {
  const e = at("in", 34, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at exactly 35 degrees off facing is targeted", () => {
  const e = at("edge", 35, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), e);
});

test("enemy at 36 degrees off facing is not targeted", () => {
  const e = at("out", 36, 5);
  assert.equal(pickTarget(ORIGIN, 0, [e]), null);
});

test("cone is symmetric: -35 degrees is targeted, -36 is not", () => {
  const edge = at("edge", -35, 5);
  const out = at("out", -36, 5);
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
    { id: "a", x: 0, y: 0, z: 15, alive: true },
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

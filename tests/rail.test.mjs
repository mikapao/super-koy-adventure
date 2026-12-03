// Logic tests for src/logic/rail.js (T01).
// Run: node --test tests/rail.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closestOnRail, cameraTarget } from "../src/logic/rail.js";

const spec = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const RAIL = JSON.parse(readFileSync(new URL("../public/stages/proto.json", import.meta.url), "utf8")).rail.map((p) => [p.x, p.y || 0, p.z]);
const EPS = 1e-6;
const near = (a, b, tol = EPS) => Math.abs(a - b) <= tol;

// Simple left-turn rail: straight +z for 10 m, then -x for 10 m.
const CORNER = [[0, 0, 0], [0, 0, 10], [-10, 0, 10]];
const STRAIGHT = [[0, 0, 0], [0, 0, 20]];

// ---- closestOnRail ----

test("closestOnRail: straight rail, point beside the rail", () => {
  const r = closestOnRail(STRAIGHT, { x: 3, y: 1, z: 5 });
  assert.ok(near(r.t, 5), `t=${r.t}`);
  assert.ok(near(r.point.x, 0) && near(r.point.z, 5), JSON.stringify(r.point));
  assert.deepEqual(r.tangent, { x: 0, y: 0, z: 1 });
});

test("closestOnRail: point before the start clamps to t=0", () => {
  const r = closestOnRail(STRAIGHT, { x: 0, y: 0, z: -5 });
  assert.ok(near(r.t, 0), `t=${r.t}`);
  assert.ok(near(r.point.z, 0));
});

test("closestOnRail: point past the end clamps to the last point", () => {
  const r = closestOnRail(STRAIGHT, { x: 0, y: 0, z: 25 });
  assert.ok(near(r.t, 20), `t=${r.t}`);
  assert.ok(near(r.point.z, 20));
});

test("closestOnRail: tangent is a unit vector with y = 0", () => {
  const r = closestOnRail(CORNER, { x: -2, y: 0, z: 12 });
  const len = Math.hypot(r.tangent.x, r.tangent.z);
  assert.ok(near(len, 1), `len=${len}`);
  assert.equal(r.tangent.y, 0);
});

test("closestOnRail: corner, point on the first leg", () => {
  const r = closestOnRail(CORNER, { x: 1, y: 0, z: 4 });
  assert.ok(near(r.t, 4), `t=${r.t}`);
  assert.deepEqual(r.tangent, { x: 0, y: 0, z: 1 });
});

test("closestOnRail: corner, point on the second leg (turned left, -x)", () => {
  const r = closestOnRail(CORNER, { x: -5, y: 0, z: 12 });
  assert.ok(near(r.t, 15), `t=${r.t}`);
  assert.ok(near(r.point.x, -5) && near(r.point.z, 10), JSON.stringify(r.point));
  assert.ok(near(r.tangent.x, -1) && near(r.tangent.z, 0), JSON.stringify(r.tangent));
});

test("closestOnRail: corner, point outside the turn snaps to the corner", () => {
  // Beyond the corner on the outside of the turn: nearest point is the corner (0,0,10), t=10.
  const r = closestOnRail(CORNER, { x: 4, y: 0, z: 14 });
  assert.ok(near(r.t, 10), `t=${r.t}`);
  assert.ok(near(r.point.x, 0) && near(r.point.z, 10), JSON.stringify(r.point));
});

test("closestOnRail: spec corridor, point on the 90 degree turn gives arc length 80.4996 at x=-30", () => {
  const pts = RAIL;
  // Arc length to (-12,0,51.5) = 62.499587 (see segment sums); then 18 m more along -x to x=-30.
  const seg3 = Math.hypot(-0.5 - 0, 50.8 - 48);
  const seg4 = Math.hypot(-2 - -0.5, 51.5 - 50.8);
  const expected = 20 + 20 + 8 + seg3 + seg4 + 10 + 18;
  const r = closestOnRail(pts, { x: -30, y: 0, z: 51.5 });
  assert.ok(near(r.t, expected, 1e-6), `t=${r.t} expected ${expected}`);
  assert.ok(near(r.point.x, -30) && near(r.point.z, 51.5), JSON.stringify(r.point));
});

test("closestOnRail: spec, point in the first straight gives t = z", () => {
  const r = closestOnRail(RAIL, { x: 0.2, y: 0, z: 12 });
  assert.ok(near(r.t, 12), `t=${r.t}`);
});

test("closestOnRail: spec, point at the corridor entrance (z=45) is on the straight x=0", () => {
  const r = closestOnRail(RAIL, { x: 0.2, y: 0, z: 45 });
  assert.ok(near(r.t, 45), `t=${r.t}`);
  assert.ok(near(r.point.x, 0));
});

// ---- cameraTarget ----

test("cameraTarget: straight rail, player at z=10 sits 4 m back and 2.2 m up", () => {
  // T31b (owner: camera closer): distance 5 -> 4 m, height 2.8 -> 2.2 m, lookAhead 3 -> 2.5 m, lookHeight 0.6 -> 0.3 m.
  // (was: 5 m back, 2.8 m up, look 3 m ahead at z=13, look height 0.6 m)
  const t = cameraTarget(STRAIGHT, { x: 0, y: 0, z: 10 }, spec);
  assert.ok(near(t.position.x, 0) && near(t.position.z, 6), JSON.stringify(t.position));
  assert.ok(near(t.position.y, 2.2), `y=${t.position.y}`);
  assert.ok(near(t.lookAt.z, 12.5), `lookAt z=${t.lookAt.z}`);
  assert.ok(near(t.lookAt.y, 0.3), `lookAt y=${t.lookAt.y}`);
});

test("cameraTarget: accepts the whole spec or spec.camera", () => {
  const a = cameraTarget(RAIL, { x: 0, y: 0, z: 30 }, spec);
  const b = cameraTarget(RAIL, { x: 0, y: 0, z: 30 }, spec.camera);
  assert.deepEqual(a, b);
});

test("cameraTarget: player height raises camera and look point by the same amount", () => {
  const t = cameraTarget(STRAIGHT, { x: 0, y: 1, z: 10 }, spec);
  assert.ok(near(t.position.y, 3.2), `y=${t.position.y}`);   // 1 + 2.2 (T31b; was 1 + 2.8 = 3.8)
  assert.ok(near(t.lookAt.y, 1.3), `lookY=${t.lookAt.y}`);   // 1 + 0.3 (T31b; was 1 + 0.6 = 1.6)
});

test("cameraTarget: lateral offset is half the player's offset from the rail", () => {
  const t = cameraTarget(STRAIGHT, { x: 1, y: 0, z: 10 }, spec);
  assert.ok(near(t.position.x, 0.5), `camX=${t.position.x}`);
  assert.ok(near(t.lookAt.x, 0.5), `lookX=${t.lookAt.x}`);
});

test("cameraTarget: camera is always behind the player and looks forward (straight rail)", () => {
  for (const z of [5, 10, 15, 25, 30]) {
    const t = cameraTarget(STRAIGHT, { x: 0, y: 0, z }, spec);
    const fwd = t.lookAt.z - t.position.z;
    assert.ok(fwd > 0, `at z=${z} forward z=${fwd}`);
    assert.ok(t.position.z < z, `at z=${z} camera z=${t.position.z} not behind`);
  }
});

test("cameraTarget: walking backwards does not spin the camera (forward stays +z)", () => {
  // Walk backwards from z=30 to z=10 in small steps along the spec's first straight.
  let prevZ = Infinity;
  for (let z = 30; z >= 10; z -= 0.5) {
    const t = cameraTarget(RAIL, { x: 0, y: 0, z }, spec);
    assert.ok(near(t.lookAt.x - t.position.x, 0, 1e-9), `x offset at z=${z}`);
    assert.ok(t.lookAt.z - t.position.z > 0, `forward flipped at z=${z}`);
    assert.ok(t.position.z < prevZ, `camera did not retreat at z=${z}`);
    prevZ = t.position.z;
  }
});

test("cameraTarget: walking backwards across the spec corridor keeps forward direction consistent", () => {
  // Samples along the spec rail, from the goal side back toward the start, through the corner.
  const samples = [
    { x: -20, z: 51.5 }, { x: -12, z: 51.5 }, { x: -2, z: 51.5 }, { x: -1, z: 50.9 },
    { x: 0, z: 48 }, { x: 0, z: 44 }, { x: 0, z: 40 }, { x: 0, z: 30 },
  ];
  let prev = null;
  for (const p of samples) {
    const t = cameraTarget(RAIL, { x: p.x, y: 0, z: p.z }, spec);
    const f = { x: t.lookAt.x - t.position.x, z: t.lookAt.z - t.position.z };
    if (prev) {
      const dot = f.x * prev.x + f.z * prev.z;
      assert.ok(dot > 0, `forward reversed at (${p.x},${p.z}): ${JSON.stringify(f)} vs ${JSON.stringify(prev)}`);
    }
    prev = f;
  }
});

test("cameraTarget: corner, camera sits 4 m back along the rail, looks round the corner", () => {
  // Player at (-5,0,10) on the second leg, arc t=15. Camera at t=11 -> (-1,z=10), still on the second leg
  // (T31b: distance 5 -> 4 m; was t=10 -> (0,z=10), which was on the first leg). Look at t=17.5 -> (-7.5,z=10).
  const t = cameraTarget(CORNER, { x: -5, y: 0, z: 10 }, spec);
  assert.ok(near(t.position.x, -1) && near(t.position.z, 10), JSON.stringify(t.position));
  assert.ok(near(t.lookAt.x, -7.5) && near(t.lookAt.z, 10), JSON.stringify(t.lookAt));
});

test("cameraTarget: spec start, camera may extend behind the start (recorded behaviour)", () => {
  // At the spawn point z=2 the camera wants t=-2 (4 m back; T31b, was 5 m -> z=-3). railPointAt extrapolates backwards, so z=-2.
  const t = cameraTarget(RAIL, { x: 0, y: 0, z: 2 }, spec);
  assert.ok(near(t.position.z, -2), `camera z=${t.position.z}`);
});

// T30 forest animals logic checks (src/logic/animals.js). Pure: no Babylon, no DOM.
// Covers: placeAnimals drops defs near the rail, on box/ramp footprints (+0.5 m), unknown kinds and
// non-finite x/z; firefly cap (36 dots) and count clamp (1..12); y defaults to rail height; bunny wander
// stays in its area; flutterAt / fireflyAt are deterministic; activeRange (80 m) and shouldDispose (120 m).
// Run: node --test tests/animals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  placeAnimals, createWanderer, stepWander, flutterAt, fireflyAt, activeRange, shouldDispose,
  railDistanceOf, FIREFLY_CAP, FIREFLY_MAX_PER_SWARM, ACTIVE_RANGE, KEEP_RANGE,
} from "../src/logic/animals.js";

// Straight rail along +z at x = 0, rising from y = 1 to y = 2 over the second half.
const rail = [[0, 1, 0], [0, 1, 50], [0, 2, 100]];
const boxes = [{ type: "box", x: 10, y: 0, z: 20, w: 4, h: 1, d: 2 }];
// Ramp along +z at x = -10, from z = 40 to z = 60, 4 m wide.
const ramps = [{ type: "ramp", from: { x: -10, y: 0, z: 40 }, to: { x: -10, y: 0, z: 60 }, w: 4 }];
const stage = { rail, pieces: [...boxes, ...ramps] };
const place = (defs) => placeAnimals(defs, stage);

test("placeAnimals keeps an animal 3.5 m from the rail and drops one 3.0 m away", () => {
  assert.equal(place([{ kind: "bunny", x: 3.0, z: 10 }]).length, 0);
  assert.equal(place([{ kind: "bunny", x: 3.5, z: 10 }]).length, 1);
});

test("placeAnimals drops animals on a box floor footprint (+0.5 m margin) and keeps them just outside", () => {
  // Box centre (10, 20), w 4, d 2: footprint |dx| < 2 (+0.5), |dz| < 1 (+0.5).
  assert.equal(place([{ kind: "bunny", x: 10, z: 20 }]).length, 0, "centre");
  assert.equal(place([{ kind: "bunny", x: 12.4, z: 20 }]).length, 0, "inside margin in x");
  assert.equal(place([{ kind: "bunny", x: 10, z: 21.4 }]).length, 0, "inside margin in z");
  assert.equal(place([{ kind: "bunny", x: 12.6, z: 20 }]).length, 1, "outside margin in x");
  assert.equal(place([{ kind: "bunny", x: 10, z: 21.6 }]).length, 1, "outside margin in z");
});

test("placeAnimals drops animals on a ramp footprint (+0.5 m margin) and keeps them just outside", () => {
  // Ramp runs z 40..60, half width 2 (+0.5 margin on the sides and ends).
  assert.equal(place([{ kind: "bunny", x: -8, z: 50 }]).length, 0, "beside ramp, inside margin");
  assert.equal(place([{ kind: "bunny", x: -10, z: 39.6 }]).length, 0, "just before ramp start, inside margin");
  assert.equal(place([{ kind: "bunny", x: -10, z: 60.4 }]).length, 0, "just past ramp end, inside margin");
  assert.equal(place([{ kind: "bunny", x: -7.4, z: 50 }]).length, 1, "beside ramp, outside margin");
  assert.equal(place([{ kind: "bunny", x: -10, z: 39.4 }]).length, 1, "before ramp, outside margin");
});

test("placeAnimals drops unknown kinds, non-finite x/z and null defs", () => {
  const out = place([
    { kind: "dragon", x: 10, z: 10 },
    { kind: "bunny", x: NaN, z: 10 },
    { kind: "bunny", x: 10, z: Infinity },
    { kind: "bunny", z: 10 },
    { kind: "owl", x: 8, z: 10 },
    null,
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, "owl");
});

test("placeAnimals handles missing defs and empty input", () => {
  assert.deepEqual(placeAnimals(undefined, stage), []);
  assert.deepEqual(placeAnimals([], stage), []);
});

test("firefly swarms share a stage cap of 36 dots (12 + 12 + 10 + 2, then dropped)", () => {
  assert.equal(FIREFLY_CAP, 36);
  const defs = [
    { kind: "firefly", x: 10, z: 60, count: 12 },
    { kind: "firefly", x: 10, z: 70, count: 12 },
    { kind: "firefly", x: 10, z: 80, count: 10 },
    { kind: "firefly", x: 10, z: 90, count: 12 },
    { kind: "firefly", x: 10, z: 95, count: 6 },
  ];
  const out = place(defs);
  assert.deepEqual(out.map((a) => a.count), [12, 12, 10, 2]);
  assert.equal(out.reduce((s, a) => s + a.count, 0), 36);
});

test("firefly count is clamped to 1..12 and floored; missing or NaN count uses the default", () => {
  assert.equal(FIREFLY_MAX_PER_SWARM, 12);
  const count = (c) => place([{ kind: "firefly", x: 10, z: 60, count: c }])[0].count;
  assert.equal(count(0), 1);
  assert.equal(count(-5), 1);
  assert.equal(count(99), 12);
  assert.equal(count(3.7), 3);
  assert.equal(count(undefined), 6);
  assert.equal(count(NaN), 6);
});

test("non-firefly animals always have count 1", () => {
  const [a] = place([{ kind: "fawn", x: 10, z: 10, count: 9 }]);
  assert.equal(a.count, 1);
});

test("y defaults to the rail height at the nearest rail point; an explicit y is kept", () => {
  // (5, 75) is nearest to the second rail segment at its midpoint: y = 1.5.
  const [d] = place([{ kind: "bunny", x: 5, z: 75 }]);
  assert.ok(Math.abs(d.y - 1.5) < 1e-9, `default y was ${d.y}`);
  assert.ok(Math.abs(railDistanceOf(rail, 5, 75) - 75) < 1e-9, "rail distance");
  const [e] = place([{ kind: "bunny", x: 5, z: 75, y: 4.2 }]);
  assert.equal(e.y, 4.2);
});

test("bunny wander area is shrunk so it does not reach the path", () => {
  // 4 m from the rail: free distance is 4 - 3.4 - 0.2 = 0.4 m, below the requested 2.5 m.
  const [b] = place([{ kind: "bunny", x: 4, z: 10, area: 2.5 }]);
  assert.ok(Math.abs(b.area - 0.4) < 1e-9, `area was ${b.area}`);
});

test("stepWander keeps a bunny inside its area over 20,000 steps and it does move", () => {
  const animal = place([{ kind: "bunny", x: 20, z: 20, area: 2.5 }])[0];
  const w = createWanderer(animal, 12345);
  let maxD = 0, moved = 0;
  for (let i = 0; i < 20000; i++) {
    stepWander(w, 1 / 60);
    assert.ok(Number.isFinite(w.x) && Number.isFinite(w.z), `non-finite at step ${i}`);
    const d = Math.hypot(w.x - 20, w.z - 20);
    if (d > maxD) maxD = d;
    if (d > 0.5) moved++;
  }
  assert.ok(maxD <= 2.5 + 1e-9, `max distance from home ${maxD}`);
  assert.ok(moved > 0, "bunny never wandered more than 0.5 m from home");
});

test("stepWander with the same seed gives the same walk", () => {
  const animal = place([{ kind: "bunny", x: 20, z: 20, area: 2.5 }])[0];
  const a = createWanderer(animal, 7), b = createWanderer(animal, 7);
  for (let i = 0; i < 500; i++) { stepWander(a, 1 / 30); stepWander(b, 1 / 30); }
  assert.equal(a.x, b.x);
  assert.equal(a.z, b.z);
});

test("flutterAt is deterministic and stays within its area", () => {
  const [bf] = place([{ kind: "butterfly", x: 20, z: 20, area: 3 }]);
  for (const t of [0, 0.5, 1.7, 42.25]) {
    const p1 = flutterAt(bf, t), p2 = flutterAt(bf, t);
    assert.deepEqual(p1, p2);
    assert.ok(Math.abs(p1.x - 20) <= 3 + 1e-9, `x out of area at t=${t}`);
    assert.ok(Math.abs(p1.z - 20) <= 3 + 1e-9, `z out of area at t=${t}`);
    assert.ok(Number.isFinite(p1.y) && Number.isFinite(p1.yaw) && Number.isFinite(p1.flap));
  }
});

test("fireflyAt is deterministic and glow stays in 0.15..1", () => {
  const [sw] = place([{ kind: "firefly", x: 20, z: 20, count: 6 }]);
  for (let k = 0; k < sw.count; k++) {
    for (const t of [0, 3.3, 99.9]) {
      const p1 = fireflyAt(sw, k, t), p2 = fireflyAt(sw, k, t);
      assert.deepEqual(p1, p2);
      assert.ok(p1.glow >= 0.15 - 1e-9 && p1.glow <= 1 + 1e-9, `glow ${p1.glow}`);
      assert.ok(Number.isFinite(p1.x) && Number.isFinite(p1.y) && Number.isFinite(p1.z));
    }
  }
});

test("activeRange uses 80 m of rail distance (inclusive), either side of Mikoy", () => {
  assert.equal(ACTIVE_RANGE, 80);
  assert.equal(activeRange(100, 180), true);
  assert.equal(activeRange(100, 180.01), false);
  assert.equal(activeRange(100, 20), true);
  assert.equal(activeRange(100, 19.99), false);
});

test("shouldDispose uses 120 m of rail distance (strictly beyond)", () => {
  assert.equal(KEEP_RANGE, 120);
  assert.equal(shouldDispose(100, 220), false);
  assert.equal(shouldDispose(100, 220.01), true);
  assert.equal(shouldDispose(100, -20), false);
  assert.equal(shouldDispose(100, -20.01), true);
});

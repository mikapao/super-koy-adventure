// T23 set-piece library checks (src/world/setpieces/). Pure functions, no Babylon, no DOM.
// Each of the 12 v1 types is called with explicit params and a few cursors (different x/z, height and
// heading). Checks: the output shape, that the exit continues from the cursor, the kid-friendly clamps
// (gap <= 2 m, step rise <= 1 m, ramp slope <= 0.35, stones >= 1.5 m), and the enemy/gem/checkpoint data.
// The expected geometry below is written out by hand from the design (forward = (sin yaw, cos yaw),
// right = (cos yaw, -sin yaw); yaw 0 = +z, PI/2 = +x), not copied from the library code.
// Run: node --test tests/setpieces.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { SETPIECES } from "../src/world/setpieces/index.js";
import { MAX_GAP, MAX_STEP, MAX_SLOPE } from "../src/world/setpieces/util.js";

const TOL = 1e-4;
const Q = Math.PI / 2;
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0 };

const fwd = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
const right = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
// Headings compare modulo a full turn.
function sameYaw(a, b) {
  const d = Math.abs((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
  return d < TOL;
}
// z range / x range of a flat box, in the path's own axis (walls excluded by callers).
const boxSpan = (p, alongX) => (alongX
  ? [p.x - p.w / 2, p.x + p.w / 2]
  : [p.z - p.d / 2, p.z + p.d / 2]);

// Every v1 type with explicit params, the forward distance s it should cover, the height change dy and
// the heading change in quarter turns (turn: +1 right, -1 left, 0 straight on). lat = sideways offset.
const CASES = [
  { type: "straight", params: { length: 7 }, s: 7, dy: 0, turn: 0, lat: 0 },
  { type: "gapRun", params: { gaps: 3, gap: 1.5, platform: 5 }, s: 24.5, dy: 0, turn: 0, lat: 0 },
  { type: "steppingStones", params: { count: 4, stone: 2, gap: 1.2 }, s: 14, dy: 0, turn: 0, lat: 0 },
  { type: "stepsUp", params: { steps: 3, rise: 0.6, run: 3 }, s: 9, dy: 1.8, turn: 0, lat: 0 },
  { type: "stepsDown", params: { steps: 2, rise: 0.5, run: 3 }, s: 6, dy: -1, turn: 0, lat: 0 },
  { type: "bend", params: { dir: "right", width: 6 }, s: 3, dy: 0, turn: 1, lat: 3 },
  { type: "bend", params: { dir: "left", width: 6 }, s: 3, dy: 0, turn: -1, lat: -3 },
  { type: "rampUp", params: { length: 12, rise: 2 }, s: 12, dy: 2, turn: 0, lat: 0 },
  { type: "rampDown", params: { length: 10, rise: 1.5 }, s: 10, dy: -1.5, turn: 0, lat: 0 },
  { type: "bridge", params: { length: 10 }, s: 10, dy: 0, turn: 0, lat: 0 },
  { type: "enemyClearing", params: { length: 16 }, s: 16, dy: 0, turn: 0, lat: 0 },
  { type: "sideNook", params: { length: 10 }, s: 10, dy: 0, turn: 0, lat: 0 },
  { type: "checkpointPad", params: { length: 8 }, s: 8, dy: 0, turn: 0, lat: 0 },
];
const CURSORS = [
  { name: "origin, facing +z", c: { x: 0, y: 0, z: 0, yaw: 0 } },
  { name: "raised, facing +x", c: { x: 5, y: 2, z: -3, yaw: Q } },
  { name: "offset, facing -z", c: { x: -4, y: -0.5, z: 6, yaw: 2 * Q } },
];

// ---- every type: shape, exit continues from the cursor, rail runs from cursor to exit ----

test("set pieces: the library exposes the 12 v1 types", () => {
  const want = ["straight", "gapRun", "steppingStones", "stepsUp", "stepsDown", "bend", "rampUp", "rampDown",
    "bridge", "enemyClearing", "sideNook", "checkpointPad"];
  assert.deepEqual(Object.keys(SETPIECES).sort(), [...want].sort());
  for (const k of want) assert.equal(typeof SETPIECES[k], "function", k);
});

for (const c of CASES) {
  const label = c.type + (c.turn ? ` (${c.turn > 0 ? "right" : "left"})` : "");
  test(`set pieces: ${label} returns pieces, rail and exit with box or ramp pieces`, () => {
    const out = SETPIECES[c.type](c.params, ORIGIN);
    assert.ok(Array.isArray(out.pieces) && out.pieces.length > 0, "pieces");
    assert.ok(Array.isArray(out.rail) && out.rail.length >= 2, "rail has 2+ points");
    for (const [i, p] of out.pieces.entries()) {
      assert.ok(p.type === "box" || p.type === "ramp", `piece ${i} type ${p.type}`);
      if (p.type === "box") for (const k of ["x", "y", "z", "w", "h", "d"]) assert.equal(typeof p[k], "number", `piece ${i}.${k}`);
    }
    for (const k of ["x", "y", "z", "yaw"]) assert.equal(typeof out.exit[k], "number", `exit.${k}`);
  });
}

for (const c of CASES) {
  for (const { name, c: cur } of CURSORS) {
    const label = c.type + (c.turn ? (c.turn > 0 ? " right" : " left") : "");
    test(`set pieces: ${label} exit continues from the cursor (${name})`, () => {
      const out = SETPIECES[c.type](c.params, cur);
      const f = fwd(cur.yaw), r = right(cur.yaw);
      const ex = cur.x + f.x * c.s + r.x * c.lat;
      const ez = cur.z + f.z * c.s + r.z * c.lat;
      assert.ok(Math.abs(out.exit.x - ex) < TOL, `exit.x ${out.exit.x} expected ${ex}`);
      assert.ok(Math.abs(out.exit.z - ez) < TOL, `exit.z ${out.exit.z} expected ${ez}`);
      assert.ok(Math.abs(out.exit.y - (cur.y + c.dy)) < TOL, `exit.y ${out.exit.y} expected ${cur.y + c.dy}`);
      assert.ok(sameYaw(out.exit.yaw, cur.yaw + c.turn * Q), `exit.yaw ${out.exit.yaw} expected ${cur.yaw + c.turn * Q}`);
    });
  }
}

for (const c of CASES) {
  test(`set pieces: ${c.type} rail starts at the cursor and ends at the exit`, () => {
    const cur = { x: 2, y: 1, z: -2, yaw: Q };
    const out = SETPIECES[c.type](c.params, cur);
    const first = out.rail[0], last = out.rail[out.rail.length - 1];
    assert.ok(Math.abs(first.x - cur.x) < TOL && Math.abs(first.z - cur.z) < TOL && Math.abs(first.y - cur.y) < TOL,
      `rail start ${JSON.stringify(first)}`);
    assert.ok(Math.abs(last.x - out.exit.x) < TOL && Math.abs(last.z - out.exit.z) < TOL && Math.abs(last.y - out.exit.y) < TOL,
      `rail end ${JSON.stringify(last)} vs exit ${JSON.stringify(out.exit)}`);
  });
}

// ---- kid-friendly clamps ----

test("clamp: gap 5 m is capped at MAX_GAP (2 m) between gapRun platforms", () => {
  assert.equal(MAX_GAP, 2);
  const out = SETPIECES.gapRun({ gaps: 2, gap: 5, platform: 5, walls: false }, ORIGIN);
  assert.equal(out.pieces.length, 3, "three platforms for two gaps");
  const spans = out.pieces.map((p) => boxSpan(p, false));
  for (let i = 1; i < spans.length; i++) {
    const gap = spans[i][0] - spans[i - 1][1];
    assert.ok(Math.abs(gap - 2) < TOL, `gap ${i} is ${gap}, expected 2`);
  }
  // Exit follows the clamped gap: 3 platforms of 5 m plus 2 gaps of 2 m.
  assert.ok(Math.abs(out.exit.z - 19) < TOL, `exit z ${out.exit.z}, expected 19`);
});

test("clamp: default gapRun keeps its 1.5 m gaps and never exceeds 2 m", () => {
  const out = SETPIECES.gapRun({ walls: false }, ORIGIN);
  const spans = out.pieces.map((p) => boxSpan(p, false));
  for (let i = 1; i < spans.length; i++) {
    const gap = spans[i][0] - spans[i - 1][1];
    assert.ok(gap > 0 && gap <= MAX_GAP + TOL, `gap ${gap}`);
    assert.ok(Math.abs(gap - 1.5) < TOL, `default gap ${gap}`);
  }
});

test("clamp: a gap of 0 or less is raised to at least 0.5 m (the gap must stay open)", () => {
  const out = SETPIECES.gapRun({ gaps: 1, gap: 0, platform: 5, walls: false }, ORIGIN);
  const spans = out.pieces.map((p) => boxSpan(p, false));
  assert.ok(spans[1][0] - spans[0][1] >= 0.5 - TOL, `gap ${spans[1][0] - spans[0][1]}`);
});

test("clamp: stepping-stone gap 5 m is capped at 2 m", () => {
  const out = SETPIECES.steppingStones({ count: 3, stone: 2, gap: 5 }, ORIGIN);
  const spans = out.pieces.map((p) => boxSpan(p, false));
  for (let i = 1; i < spans.length; i++) {
    const gap = spans[i][0] - spans[i - 1][1];
    assert.ok(Math.abs(gap - 2) < TOL, `stone gap ${gap}`);
  }
});

test("clamp: stepping stones smaller than 1.5 m are widened to 1.5 m", () => {
  const out = SETPIECES.steppingStones({ count: 2, stone: 0.5, gap: 1 }, ORIGIN);
  for (const p of out.pieces) assert.ok(Math.abs(p.d - 1.5) < TOL, `stone along-path size ${p.d}`);
});

test("clamp: rise 3 m per step is capped to 1 m (stepsUp), and stepsDown caps the same way", () => {
  assert.equal(MAX_STEP, 1);
  const up = SETPIECES.stepsUp({ steps: 3, rise: 3, walls: false }, ORIGIN);
  const tops = up.pieces.map((p) => p.y + p.h / 2);
  assert.ok(Math.abs(tops[0] - 1) < TOL && Math.abs(tops[1] - 2) < TOL && Math.abs(tops[2] - 3) < TOL, `up tops ${tops}`);
  assert.ok(Math.abs(up.exit.y - 3) < TOL, `up exit y ${up.exit.y}`);

  const down = SETPIECES.stepsDown({ steps: 3, rise: 3, walls: false }, ORIGIN);
  const dtops = down.pieces.map((p) => p.y + p.h / 2);
  assert.ok(Math.abs(dtops[0] + 1) < TOL && Math.abs(dtops[2] + 3) < TOL, `down tops ${dtops}`);
});

test("clamp: every step of a default stepsUp is at most 1 m above the one before", () => {
  const out = SETPIECES.stepsUp({ steps: 8, rise: 0.9, run: 2, walls: false }, ORIGIN);
  const tops = out.pieces.map((p) => p.y + p.h / 2);
  let prev = 0;
  for (const t of tops) {
    assert.ok(t - prev <= MAX_STEP + TOL, `step rises ${t - prev}`);
    prev = t;
  }
});

test("clamp: a ramp rising 10 m over 12 m is capped at the slope limit (0.35), so rise 4.2 m", () => {
  assert.equal(MAX_SLOPE, 0.35);
  const out = SETPIECES.rampUp({ length: 12, rise: 10, walls: false }, ORIGIN);
  const ramp = out.pieces.find((p) => p.type === "ramp");
  assert.ok(Math.abs(ramp.to.y - 12 * MAX_SLOPE) < TOL, `ramp top ${ramp.to.y}`);
  assert.ok(Math.abs(out.exit.y - 4.2) < TOL, `exit y ${out.exit.y}`);
});

test("clamp: a 3 m rise over 12 m is left as asked (inside the slope limit)", () => {
  const out = SETPIECES.rampUp({ length: 12, rise: 3, walls: false }, ORIGIN);
  assert.ok(Math.abs(out.exit.y - 3) < TOL, `exit y ${out.exit.y}`);
});

test("gapRun: gaps + 1 platforms for any gap count", () => {
  for (const gaps of [1, 4]) {
    const out = SETPIECES.gapRun({ gaps, gap: 1.5, platform: 3, walls: false }, ORIGIN);
    assert.equal(out.pieces.length, gaps + 1, `gaps ${gaps}`);
  }
});

test("bridge: default plank is 3 m wide", () => {
  const def = SETPIECES.bridge({ length: 10, walls: false }, ORIGIN);
  // At yaw 0 the path runs along z, so the plank width is across x (w) and its length along z (d = 10).
  assert.ok(Math.abs(def.pieces[0].w - 3) < TOL, `default bridge width ${def.pieces[0].w}`);
  assert.ok(Math.abs(def.pieces[0].d - 10) < TOL, `bridge length ${def.pieces[0].d}`);
});

// ---- piece-specific data ----

test("sideNook: gems sit in the nook beside the path, one per requested gem, at the floor top", () => {
  const cur = { x: 0, y: 1, z: 0, yaw: 0 };
  const out = SETPIECES.sideNook({ length: 10, side: "left", gems: 3 }, cur);
  assert.equal(out.gems.length, 3);
  // Heading +z, side left = -x. Nook centre lateral = h + nd/2 = 3 + 2 = 5 m, so x = -5; the nook spans
  // z = 3..7 (length 10, nook width 4 centred).
  for (const g of out.gems) {
    assert.ok(Math.abs(g.y - cur.y) < TOL, `gem y ${g.y}`);
    assert.ok(Math.abs(g.x + 5) < TOL, `gem x ${g.x} expected -5 (left nook)`);
    assert.ok(g.z > 3 && g.z < 7, `gem z ${g.z} outside the nook opening`);
  }
});

test("sideNook: gems count is clamped to 0..10", () => {
  assert.equal(SETPIECES.sideNook({ gems: 99 }, ORIGIN).gems.length, 10);
  assert.equal(SETPIECES.sideNook({ gems: -4 }, ORIGIN).gems.length, 0);
});

test("checkpointPad: one checkpoint in the middle of the pad", () => {
  const cur = { x: 0, y: 0, z: 0, yaw: 0 };
  const out = SETPIECES.checkpointPad({ length: 8 }, cur);
  assert.equal(out.checkpoints.length, 1);
  assert.ok(Math.abs(out.checkpoints[0].z - 4) < TOL, `checkpoint z ${out.checkpoints[0].z}`);
  assert.ok(Math.abs(out.checkpoints[0].x) < TOL, `checkpoint x ${out.checkpoints[0].x}`);
});

test("enemyClearing: 2 blob enemies by default, each with a two-point patrol inside the clearing", () => {
  const out = SETPIECES.enemyClearing({ length: 16, width: 12, enemies: 2 }, ORIGIN);
  assert.equal(out.enemies.length, 2);
  for (const e of out.enemies) {
    assert.equal(e.type, "blob");
    assert.equal(e.patrol.length, 2, "two patrol points");
    for (const q of e.patrol) assert.ok(Math.abs(q.x) <= 6 && q.z >= 0 && q.z <= 16, `patrol point ${JSON.stringify(q)}`);
  }
});

test("enemyClearing: enemies count is clamped to 0..8", () => {
  assert.equal(SETPIECES.enemyClearing({ enemies: 50 }, ORIGIN).enemies.length, 8);
  assert.equal(SETPIECES.enemyClearing({ enemies: -1 }, ORIGIN).enemies.length, 0);
});

test("bend: default turn is to the right (exit heads +x from a +z start)", () => {
  const out = SETPIECES.bend({}, ORIGIN);
  assert.ok(sameYaw(out.exit.yaw, Q), `yaw ${out.exit.yaw}`);
  assert.ok(Math.abs(out.exit.x - 3) < TOL && Math.abs(out.exit.z - 3) < TOL, `exit ${JSON.stringify(out.exit)}`);
});

test("bend: a left turn from a +z start heads -x (yaw 3 quarter turns)", () => {
  const out = SETPIECES.bend({ dir: "left" }, ORIGIN);
  assert.ok(sameYaw(out.exit.yaw, 3 * Q), `yaw ${out.exit.yaw}`);
  assert.ok(Math.abs(out.exit.x + 3) < TOL && Math.abs(out.exit.z - 3) < TOL, `exit ${JSON.stringify(out.exit)}`);
});

test("ramps: a ramp piece runs from the cursor to the exit height", () => {
  const up = SETPIECES.rampUp({ length: 12, rise: 2, walls: false }, ORIGIN);
  const ramp = up.pieces.find((p) => p.type === "ramp");
  assert.ok(ramp, "ramp piece");
  assert.deepEqual([ramp.from.x, ramp.from.y, ramp.from.z], [0, 0, 0]);
  assert.ok(Math.abs(ramp.to.z - 12) < TOL && Math.abs(ramp.to.y - 2) < TOL, JSON.stringify(ramp.to));
  const down = SETPIECES.rampDown({ length: 10, rise: 1.5, walls: false }, ORIGIN);
  const rd = down.pieces.find((p) => p.type === "ramp");
  assert.ok(Math.abs(rd.to.y + 1.5) < TOL, `rampDown to.y ${rd.to.y}`);
});

test("walls: with walls on, each flat section adds wall pieces standing above the floor", () => {
  const out = SETPIECES.straight({ length: 10 }, ORIGIN);
  const walls = out.pieces.filter((p) => p.wall);
  assert.equal(walls.length, 2, "two side walls");
  for (const w of walls) assert.ok(w.y + w.h / 2 > 0.5, `wall top ${w.y + w.h / 2}`);
});

test("walls: walls=false gives the floor only", () => {
  const out = SETPIECES.straight({ length: 10, walls: false }, ORIGIN);
  assert.equal(out.pieces.length, 1);
  assert.equal(out.pieces[0].wall, undefined);
});

// T28 collision checks for moving platforms: createWorld({ player, pieces, movers }) with update(t, pos) and
// onMover(pos) (src/world/collision.js). The platform comes from the movingPlatform set piece, so the static
// floors (lead and tail) are the real pieces next to it.
// Layout (cursor at origin, facing +z): lead floor z 0..3, platform z 3..6 at the start (x -1.5..1.5, top y 0),
// tail floor z 9..12. The platform slides +z to z 6..9 over 2.2 s after a 0.8 s pause, and comes back.
// Run: node --test tests/movers-collision.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { movingPlatform } from "../src/world/setpieces/moving.js";
import { platformAt } from "../src/logic/movers.js";
import { createController, step } from "../src/logic/controller.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0 };
const DT = 1 / 120;
const piece = movingPlatform({}, ORIGIN);
const DEF = piece.movers[0];

// A fresh world each time (update() moves the platform in place).
const makeWorld = () => createWorld({ player: cfg.player, pieces: piece.pieces, movers: piece.movers });

test("collision: the platform starts at its `from` end, next to the lead floor", () => {
  assert.equal(DEF.from.z, 4.5);
  assert.equal(DEF.to.z, 7.5);
  assert.equal(DEF.w, 3, "width along x");
  assert.equal(DEF.d, 3, "length along z");
  const w = makeWorld();
  assert.equal(w.onMover({ x: 0, y: 0, z: 4.5 }), true, "placed at its start when the world is created");
  w.update(0, { x: 0, y: 0, z: 4.5 });
  assert.equal(w.onMover({ x: 0, y: 0, z: 4.5 }), true, "the platform's top is at y=0 at its start");
});

test("collision: a rider standing at the centre is carried the whole slide (update each step)", () => {
  const w = makeWorld();
  const pos = { x: 0, y: 0, z: 4.5 };
  let maxOffset = 0, last = 0;
  for (let t = 0; t <= 3.0 + 1e-9; t += DT) {
    const res = w.update(t, pos);
    assert.equal(res.onMoving, true, `onMoving at t=${t.toFixed(3)}`);
    const p = platformAt(DEF, t);
    maxOffset = Math.max(maxOffset, Math.abs(pos.z - p.z));
    last = pos.z;
  }
  assert.ok(maxOffset < 1e-6, `rider stayed at the platform centre (max offset ${maxOffset})`);
  assert.ok(Math.abs(last - 7.5) < 1e-6, `rider reached the far end (z=${last})`);
  assert.equal(pos.y, 0, "height unchanged while carried");
  assert.equal(pos.x, 0, "sideways unchanged");
});

test("collision: a rider standing still on the platform through the slide keeps standing (update + move)", () => {
  const w = makeWorld();
  const pos = { x: 0, y: 0, z: 4.5 };
  let fell = false;
  for (let t = 0; t <= 3.0 + 1e-9; t += DT) {
    w.update(t, pos);
    w.move(pos, 0, 0, 0, DT);
    if (!w.groundedAt(pos)) fell = true;
  }
  assert.equal(fell, false, "never left the ground");
  assert.ok(Math.abs(pos.z - 7.5) < 1e-6, `carried to z=${pos.z}`);
});

test("collision: a rider in the air up to 3 m above the platform is carried; 5 m above is not", () => {
  const w2 = makeWorld();
  const near = { x: 0, y: 2.5, z: 4.5 };
  const res2 = w2.update(1.9, near);
  assert.ok(Math.abs(near.z - 6.0) < 1e-6, `2.5 m above: carried to z=${near.z}`);
  assert.equal(res2.onMoving, false, "in the air, not standing on the platform");

  const w5 = makeWorld();
  const high = { x: 0, y: 5, z: 4.5 };
  w5.update(1.9, high);
  assert.equal(high.z, 4.5, "5 m above: not carried");
  assert.equal(high.y, 5, "5 m above: height unchanged");
});

test("collision: a player standing on the static lead floor is not carried", () => {
  const w = makeWorld();
  const pos = { x: 0, y: 0, z: 1 };
  const res = w.update(1.9, pos);
  assert.equal(pos.z, 1, "not moved");
  assert.equal(res.onMoving, false);
});

test("collision: a player beside the platform (outside its width) is not carried", () => {
  const w = makeWorld();
  const pos = { x: 3, y: 0, z: 4.5 };
  w.update(1.9, pos);
  assert.equal(pos.z, 4.5, "not carried sideways off the platform");
});

test("collision: onMover is true only while standing on a platform", () => {
  const w = makeWorld();
  w.update(0, { x: 0, y: 0, z: 4.5 });
  assert.equal(w.onMover({ x: 0, y: 0, z: 4.5 }), true, "on the platform");
  assert.equal(w.onMover({ x: 0, y: 0, z: 1 }), false, "on the lead floor (static)");
  assert.equal(w.onMover({ x: 0, y: 0, z: 10.5 }), false, "on the tail floor (static)");
  assert.equal(w.onMover({ x: 0, y: 0.5, z: 4.5 }), false, "0.5 m above the platform top (in the air)");
  assert.equal(w.onMover({ x: 0, y: 0, z: 8.5 }), false, "off the platform's far end at its start");
  w.update(1.9, { x: 0, y: 0, z: 0 });
  assert.equal(w.onMover({ x: 0, y: 0, z: 6.0 }), true, "on the platform once it has slid to z=6");
  assert.equal(w.onMover({ x: 0, y: 0, z: 1 }), false, "static lead floor still not a platform");
});

test("collision: update() without movers is a no-op", () => {
  const w = createWorld({ player: cfg.player, pieces: piece.pieces });
  const pos = { x: 0, y: 0, z: 4.5 };
  const res = w.update(2, pos);
  assert.deepEqual(pos, { x: 0, y: 0, z: 4.5 });
  assert.equal(res.onMoving, false);
  assert.equal(w.onMover(pos), false);
});

// Walks with the real controller (gravity, jump rules) for `seconds`, one fixed DT step at a time, the same order
// as the bots: update(t) -> groundedAt -> controller step -> move. `input` is the held direction (x, z).
function walk(w, pos, t0, seconds, ctrl, moveX, moveY) {
  let t = t0;
  const input = { moveX, moveY, jumpPressed: false, jumpHeld: false, sprint: false };
  for (let i = 0; i < Math.round(seconds / DT); i++, t += DT) {
    w.update(t, pos);
    const out = step(ctrl, input, DT, w.groundedAt(pos));
    w.move(pos, out.vx, out.vy, out.vz, DT);
  }
  return t;
}

test("collision: she can step off the open side over the gap and falls", () => {
  const w = makeWorld();
  const pos = { x: 1.4, y: 0, z: 4.5 }; // on the platform's open side (x edge at 1.5, no ground beyond)
  const ctrl = createController(cfg);
  w.update(0, pos);
  assert.equal(w.groundedAt(pos), true, "starts standing on the platform");
  walk(w, pos, 0, 1.0, ctrl, 1, 0); // walk +x at 4 m/s, off the edge
  assert.ok(pos.x > 1.5, `stepped past the open side (x=${pos.x.toFixed(2)})`);
  assert.ok(pos.y < -1, `fell into the gap (y=${pos.y.toFixed(2)})`);
});

test("collision: at the far end a rider may step onto the static tail floor (same height, beside the edge)", () => {
  const w = makeWorld();
  const pos = { x: 0, y: 0, z: 7.5 };
  w.update(3.0, pos); // platform at its far end: z 6..9, tail floor from z 9
  // Walk forward (+z) for 0.83 s at 4 m/s = 3.3 m, from the platform centre onto the tail floor (z 9..12).
  for (let i = 0; i < 20; i++) {
    w.update(3.0, pos);
    w.move(pos, 0, 0, 4, DT * 5);
  }
  assert.ok(pos.z > 9.2 && pos.z < 12, `stepped onto the tail floor (z=${pos.z})`);
  assert.equal(pos.y, 0, "same height, no fall");
});

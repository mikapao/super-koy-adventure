// T139: the seal switches of Spoke 4 Crumbly Biscuit Ruins (src/logic/seals.js) and the arch-gate doors they open (logic/movers.js `gate`).
//   - standing on a plinth's top lights its seal (once: one "lit" event), a jump over it or a walk beside it does not;
//   - all three lit: "allLit", the gate eases open over SEALS.open s, then "opened"; lit seals stay lit (a fall, a respawn at CP4);
//   - a new stage load (resetSeals / a fresh createSeals) starts dark and shut;
//   - the doors: closed = solid in the real collision world (she cannot pass), open = out of the way; without `gate` a platform is unchanged;
//   - T139b: a lit seal's medallion sinks SEALS.sink m and its collision follows (sealWorldPieces); any order lights all three; the gate's
//     ring shows the progress (litCount: one segment per lit seal).
// Run: node --test tests/seals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEALS, sealDefs, createSeals, stepSeals, onSeal, litCount, allLit, gateOpenK, resetSeals, sealWorldPieces } from "../src/logic/seals.js";
import { platformAt, platformProgress } from "../src/logic/movers.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const DT = 1 / 60;
const PIECES = [0, 1, 2].map((i) => ({ type: "disc", x: i * 10, y: 0, z: 0, r: 2, h: 1, seal: i, barrier: true, tight: true }));
const feetOn = (d, dx = 0) => ({ x: d.x + dx, y: d.top, z: d.z });

test("seals: sealDefs reads the seal plinths (sorted, their tops), nothing else", () => {
  const defs = sealDefs([PIECES[2], { type: "disc", x: 5, y: 0, z: 5, r: 1, h: 1 }, PIECES[0], PIECES[1], { type: "obox", seal: 3, x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 }]);
  assert.deepEqual(defs.map((d) => d.i), [0, 1, 2]);
  assert.deepEqual(defs[1], { i: 1, x: 10, z: 0, top: 0.5, r: 2 });
  assert.deepEqual(sealDefs(null), []);
});

test("seals: standing on a plinth's top lights its seal once (a chime); in the air over it, beside it or not grounded does not", () => {
  const S = createSeals(sealDefs(PIECES)), d = S.list[0];
  assert.deepEqual(stepSeals(S, { x: d.x, y: d.top + 1.2, z: d.z }, false, DT), [], "jumping over it");
  assert.deepEqual(stepSeals(S, feetOn(d, d.r + 0.4), true, DT), [], "beside it");
  assert.deepEqual(stepSeals(S, feetOn(d), false, DT), [], "not grounded (landing)");
  assert.deepEqual(stepSeals(S, feetOn(d, d.r * 0.9), true, DT), [{ type: "lit", i: 0, n: 1 }], "on its rim");
  assert.deepEqual(stepSeals(S, feetOn(d), true, DT), [], "already lit: no second chime");
  assert.equal(litCount(S), 1);
  assert.ok(onSeal(d, feetOn(d, d.r + SEALS.pad - 0.01)) && !onSeal(d, feetOn(d, d.r + SEALS.pad + 0.05)));
});

test("seals: all three lit -> allLit, the gate eases open over SEALS.open s, then opened; it never opens with two", () => {
  const S = createSeals(sealDefs(PIECES));
  stepSeals(S, feetOn(S.list[0]), true, DT); stepSeals(S, feetOn(S.list[2]), true, DT);
  for (let i = 0; i < 600; i++) stepSeals(S, null, true, DT);
  assert.equal(S.phase, "closed"); assert.equal(gateOpenK(S), 0, "two seals: still shut");
  assert.ok(!allLit(S));
  const ev = stepSeals(S, feetOn(S.list[1]), true, DT);
  assert.deepEqual(ev.map((e) => e.type), ["lit", "allLit"]);
  assert.ok(SEALS.open >= 1.5 && SEALS.open <= 3.5, "a readable slide (rumble)");
  let t = DT, opened = null, prev = gateOpenK(S);
  for (let i = 0; i < 400 && opened === null; i++) { const e = stepSeals(S, null, false, DT); t += DT; assert.ok(gateOpenK(S) >= prev - 1e-12, "it only opens"); prev = gateOpenK(S); if (e.some((q) => q.type === "opened")) opened = t; }
  assert.ok(Math.abs(opened - SEALS.open) < 2 * DT, `opened after ${opened && opened.toFixed(2)} s`);
  assert.equal(gateOpenK(S), 1); assert.equal(S.phase, "open");
  for (let i = 0; i < 200; i++) assert.deepEqual(stepSeals(S, feetOn(S.list[0]), true, DT), [], "nothing more happens");
});

test("seals: lit seals stay lit through a fall / a respawn at CP4 (only the state's own reset puts them out); a fresh load starts dark and shut", () => {
  const S = createSeals(sealDefs(PIECES));
  stepSeals(S, feetOn(S.list[1]), true, DT);
  for (let i = 0; i < 300; i++) stepSeals(S, { x: -40, y: -20, z: 0 }, false, DT); // falling far away, back at the checkpoint
  stepSeals(S, { x: -40, y: 0, z: 0 }, true, DT);
  assert.deepEqual(S.list.map((q) => q.lit), [false, true, false], "seal 2 is still lit");
  for (const q of S.list) stepSeals(S, feetOn(q), true, DT);
  for (let i = 0; i < 300; i++) stepSeals(S, null, true, DT);
  assert.equal(gateOpenK(S), 1);
  resetSeals(S);
  assert.deepEqual(S.list.map((q) => q.lit), [false, false, false]); assert.equal(gateOpenK(S), 0); assert.equal(S.phase, "closed");
  const fresh = createSeals(sealDefs(PIECES));
  assert.deepEqual(fresh.list.map((q) => q.lit), [false, false, false]); assert.equal(fresh.open, 0);
});

test("gate doors (movers `gate`): `open` 0 = at `from`, 1 = at `to`, time does not move them; closed they block her in the real collision world, open she walks through", () => {
  const door = { from: { x: 0, y: 4, z: 5 }, to: { x: 3.2, y: 4, z: 5 }, w: 3.2, h: 4, d: 0.7, period: 6, pause: 0, phase: 0, gate: true, open: 0 };
  const door2 = { ...door, from: { x: -3.1, y: 4, z: 5 }, to: { x: -6.3, y: 4, z: 5 } };
  for (const t of [0, 1.3, 7.7]) assert.deepEqual(platformAt(door, t), { x: 0, y: 4, z: 5 }, "closed at any time");
  door.open = 0.5; assert.ok(Math.abs(platformAt(door, 2).x - 1.6) < 1e-9); door.open = 1; assert.equal(platformProgress(door, 9), 1);
  door.open = 0;
  const floor = { type: "box", x: 0, y: -0.5, z: 5, w: 30, h: 1, d: 30 };
  const walk = (open) => {
    door.open = open; door2.open = open;
    const world = createWorld({ player: cfg.player, pieces: [floor], movers: [door, door2] });
    const pos = { x: -1.5, y: 0, z: 0 }, ctrl = createController(cfg);
    for (let i = 0; i < 240; i++) { world.update(i * DT, pos); const out = step(ctrl, { moveX: 0, moveY: 1, jumpPressed: i % 40 === 5, jumpHeld: true, sprint: false }, DT, world.groundedAt(pos)); world.move(pos, out.vx, out.vy, out.vz, DT); }
    return pos;
  };
  assert.ok(walk(0).z < 5 - 0.35 - 0.3, "the closed doors stop her (jumping too)");
  assert.ok(walk(1).z > 8, "the open gate lets her through");
  const plain = { from: { x: 0, y: 0, z: 0 }, to: { x: 3, y: 0, z: 0 }, w: 2, h: 0.4, d: 2, period: 6, pause: 0.8, phase: 0 };
  assert.deepEqual(platformAt(plain, 2), platformAt({ ...plain, gate: false, open: 1 }, 2), "without `gate` a platform moves as before");
});

test("seals (T139b): any order lights all three (the ring's progress counts up one by one); a lit medallion sinks a few cm and its collision follows; the rest is untouched", () => {
  for (const order of [[2, 0, 1], [1, 2, 0], [0, 1, 2]]) {
    const S = createSeals(sealDefs(PIECES)), seen = [];
    for (const i of order) { const ev = stepSeals(S, feetOn(S.list[i]), true, DT); seen.push(ev[0].n); }
    assert.deepEqual(seen, [1, 2, 3], `the progress in order ${order}`);
    assert.ok(allLit(S) && S.phase === "opening");
  }
  assert.ok(SEALS.sink >= 0.03 && SEALS.sink <= 0.08, "a few cm");
  const S = createSeals(sealDefs(PIECES)), other = { type: "obox", x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 }, list = [...PIECES, other];
  assert.equal(sealWorldPieces(list, S), list, "none lit: the same pieces");
  stepSeals(S, feetOn(S.list[1]), true, DT);
  const out = sealWorldPieces(list, S);
  assert.notEqual(out, list); assert.equal(out.length, list.length);
  const a = PIECES[1], b = out[1];
  assert.ok(Math.abs(b.y + b.h / 2 - (a.y + a.h / 2 - SEALS.sink)) < 1e-9 && Math.abs(b.y - b.h / 2 - (a.y - a.h / 2)) < 1e-9, "its top sinks, its bottom stays");
  assert.equal(out[0], PIECES[0]); assert.equal(out[2], PIECES[2]); assert.equal(out[3], other);
  assert.equal(PIECES[1].y, 0, "the stage's own pieces are never changed");
  const world = createWorld({ player: cfg.player, pieces: out, movers: [] });
  assert.ok(Math.abs(world.groundHeight(a.x, a.z, 5) - (a.y + a.h / 2 - SEALS.sink)) < 1e-9, "she stands on the sunk face");
});

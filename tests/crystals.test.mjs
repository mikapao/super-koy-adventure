// T113: the crystal light puzzles (src/logic/crystals.js, setpieces/crystal.js, assemble.js -> stage.crystals).
// Pure: the real collision world and controller on the assembled snow stage. Run: node --test tests/crystals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createSfx, EXTRA_SOUNDS } from "../src/audio/sfx.js";
import {
  CRYSTAL, createCrystalRun, createPuzzle, stepPuzzle, hitCrystal, crystalLevel, growth, segmentsShown, segmentsWalkable, doorBlocks,
  worldPieces, worldSignature, solveBefore, pickCrystal, markSolved,
} from "../src/logic/crystals.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const defs = stage.crystals;
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const DT = 1 / 60;
const fresh = () => createCrystalRun(defs);
const [D1, D2, DD] = defs;

test("stage: three puzzles (bridge 3, bridge 4, cave door 4), valid permutations, crystals off the walk line, bridge not in stage.pieces", () => {
  assert.deepEqual(defs.map((d) => [d.id, d.kind, d.order.length]), [["ice1", "bridge", 3], ["ice2", "bridge", 4], ["door", "door", 4]]);
  for (const d of defs) {
    assert.deepEqual([...d.order].sort(), d.crystals.map((_, i) => i), "the order uses every crystal once");
    assert.equal(new Set(d.crystals.map((c) => c.color)).size, d.crystals.length, "each crystal has its own colour");
    for (const c of d.crystals) assert.ok(Math.abs(c.lat) >= 2.9, `crystal ${c.lat} m off the middle: the walk line stays free`);
  }
  assert.notDeepEqual(DD.order, D2.order, "the door has its own order");
  assert.equal(D1.bridge.length, 24); assert.equal(D1.bridge.segs.length, 8);
  assert.equal(stage.pieces.filter((p) => p.crystalBridge || p.crystalDoor).length, 0, "bridge segments and the door are not static pieces");
  assert.ok(stage.pieces.filter((p) => p.pedestal).length === 3 + 4 + 4, "pedestals are static");
});

test("show: starts when she comes near, lights the order one by one (a chime event each), 2 s apart, repeats 4 s after the last glow start, stops when she leaves", () => {
  const p = createPuzzle(D1, 0);
  const ev = [], times = [];
  let t = 0;
  for (; t < 1 && !ev.length; t += DT) ev.push(...stepPuzzle(p, DT, true)); // arrives: the first glow comes at once
  assert.equal(ev[0].index, D1.order[0]);
  let guard = 0;
  while (p.showT >= 0 && guard++ < 2000) { for (const e of stepPuzzle(p, DT, true)) { ev.push(e); times.push(t); } t += DT; }
  assert.deepEqual(ev.map((e) => e.index), D1.order, "shown in the puzzle's order");
  assert.ok(Math.abs((times[1] - times[0]) - CRYSTAL.showStep) < 0.05, "one step apart");
  // quiet, then it shows again after the repeat time
  assert.equal(CRYSTAL.showStep, 2.0); assert.equal(CRYSTAL.loopGap, 4.0); // T116: 2 s between stones, 4 s from the last to the first
  assert.ok(CRYSTAL.glowDur >= 1.0 && CRYSTAL.glowDur <= 1.2);
  const tLast = times[times.length - 1]; let again = -1;
  for (let i = 0; i < 60 * 12 && again < 0; i++, t += DT) { stepPuzzle(p, DT, true).forEach(() => { if (again < 0) again = t; }); }
  assert.ok(Math.abs((again - tLast) - 4.0) < 0.1, `last glow start to first glow start ${(again - tLast).toFixed(2)} s`);
  for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i] - times[i - 1] - 2.0) < 0.05);
  // leaving stops it; no events while far
  const q = createPuzzle(D1, 0);
  stepPuzzle(q, DT, true); assert.ok(q.showT >= 0);
  for (let i = 0; i < 600; i++) assert.equal(stepPuzzle(q, DT, false).length, 0);
  assert.ok(q.showT < 0);
});

test("show timing is exact at any frame rate: 2 s glow to glow, 4 s from the last glow start to the first one (T116)", () => {
  for (const dt of [1 / 60, 0.1, 0.2, 0.37]) {
    const p = createPuzzle(D2, 0); // 4 crystals
    let t = 0; const starts = [];
    for (let i = 0; i < 60 / dt && starts.length < 3; i++) {
      const was = p.showT;
      stepPuzzle(p, dt, true); t += dt;
      if (p.showT >= 0 && (was < 0 || p.showT < was)) starts.push(t - p.showT); // the exact start of a show (frame time minus show time)
    }
    assert.equal(starts.length, 3);
    for (let i = 1; i < 3; i++) assert.ok(Math.abs((starts[i] - starts[i - 1]) - (3 * 2.0 + 4.0)) < 1e-6, `dt ${dt}: ${starts[i] - starts[i - 1]} s between show starts`);
  }
});

test("glow levels: one crystal glows at a time during the show, lit crystals are steady, quiet ones dim", () => {
  const p = createPuzzle(D2, 0);
  stepPuzzle(p, DT, true);
  p.showT = CRYSTAL.showStep * 1 + CRYSTAL.glowDur / 2; // the 2nd of the order is at its peak
  const lv = p.crystals.map((_, i) => crystalLevel(p, i));
  assert.equal(lv.filter((v) => v > 0.9).length, 1);
  assert.ok(lv[p.order[1]] > 0.9);
  p.showT = -1;
  assert.ok(p.crystals.every((_, i) => crystalLevel(p, i) === CRYSTAL.base));
  assert.equal(hitCrystal(p, p.order[0]), "right");
  assert.equal(crystalLevel(p, p.order[0]), 1);
  assert.equal(crystalLevel(p, p.order[1]), CRYSTAL.base);
});

test("hits: right ones light up, a wrong one dims everything and the order shows again, no penalty; a lit one is ignored", () => {
  const p = createPuzzle(D1, 0), o = D1.order;
  stepPuzzle(p, DT, true);
  assert.equal(hitCrystal(p, o[0]), "right"); assert.equal(p.progress, 1); assert.equal(p.showT, -1, "a hit ends the show");
  assert.equal(hitCrystal(p, o[0]), "ignored", "already lit");
  assert.equal(p.progress, 1);
  assert.equal(hitCrystal(p, o[2]), "wrong");
  assert.equal(p.progress, 0); assert.ok(p.crystals.every((c) => !c.lit), "all dim again");
  assert.ok(p.crystals.every((_, i) => crystalLevel(p, i) < CRYSTAL.base));
  assert.equal(hitCrystal(p, o[0]), "ignored", "while dim nothing counts");
  for (let i = 0; i < 60 * (CRYSTAL.wrongDim + 0.2); i++) stepPuzzle(p, DT, true);
  assert.ok(p.showT >= 0 || p.showN > 0, "the order shows again");
  assert.equal(p.solved, false);
  // starting over works
  p.showT = -1;
  assert.equal(hitCrystal(p, o[0]), "right"); assert.equal(hitCrystal(p, o[1]), "right"); assert.equal(hitCrystal(p, o[2]), "solved");
  assert.equal(p.solved, true); assert.ok(p.crystals.every((c) => c.lit && !c.alive));
  assert.equal(hitCrystal(p, o[0]), "ignored", "solved crystals take no more shots");
});

test("solve -> bridge: nothing for the chord delay, then segments appear one after another over the grow time; walkable only when fully grown", () => {
  const p = createPuzzle(D1, 0);
  assert.equal(growth(p), 0); assert.equal(segmentsShown(p), 0); assert.equal(segmentsWalkable(p), 0);
  for (const c of D1.order) hitCrystal(p, c);
  assert.ok(p.solved);
  stepPuzzle(p, CRYSTAL.chordDelay - 0.05, true);
  assert.equal(segmentsShown(p), 0, "still waiting for the chord");
  const seen = []; let prevW = 0;
  for (let t = 0; t < CRYSTAL.growTime + 0.5; t += DT) {
    stepPuzzle(p, DT, true);
    const sh = segmentsShown(p), w = segmentsWalkable(p);
    assert.ok(sh >= w && sh - w <= 1 && w >= prevW, "monotone, at most one growing segment");
    prevW = w; if (!seen.length || seen[seen.length - 1] !== sh) seen.push(sh);
  }
  assert.ok(seen.every((v, i) => i === 0 || v === seen[i - 1] + 1), `one segment at a time: ${seen}`);
  assert.equal(segmentsShown(p), 8); assert.equal(segmentsWalkable(p), 8);
  assert.equal(worldPieces({ puzzles: [p] }).length, 8 * 3, "deck + two rails per segment");
});

test("collision: before solving the chasm is open (she falls), after it she walks across; the side rails keep her on; the signature changes with each segment", () => {
  const run = fresh(), p = run.puzzles[0], b = D1.bridge, f = [Math.sin(b.yaw), Math.cos(b.yaw)], r = [Math.cos(b.yaw), -Math.sin(b.yaw)];
  const mk = () => createWorld({ player: cfg.player, pieces: stage.pieces.concat(worldPieces(run)), movers: [] });
  const along = (pos) => (pos.x - b.x) * f[0] + (pos.z - b.z) * f[1];
  const lat = (pos) => (pos.x - b.x) * r[0] + (pos.z - b.z) * r[1];
  const walk = (world, lateral = 0, secs = 9) => {
    const ctrl = createController(cfg), pos = { x: b.x - f[0] * 5, y: b.y + 0.05, z: b.z - f[1] * 5 };
    for (let i = 0; i < 60 * secs && pos.y > b.y - 6; i++) {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: f[0] + r[0] * lateral, moveY: f[1] + r[1] * lateral, jumpPressed: false, jumpHeld: false, sprint: false }, DT, g);
      world.move(pos, out.vx, out.vy, out.vz, DT);
    }
    return pos;
  };
  assert.equal(worldSignature(run), "0,0,d", "a fresh run: no bridge segments, the door shut");
  const open = mk();
  assert.equal(open.groundHeight(b.x + f[0] * 12, b.z + f[1] * 12, b.y + 1), -Infinity, "no floor over the chasm");
  assert.ok(walk(open).y < b.y - 5, "she falls into the open chasm");
  const sigs = new Set([worldSignature(run)]);
  for (const c of D1.order) hitCrystal(p, c);
  for (let t = 0; t < 4; t += DT) { stepPuzzle(p, DT, true); sigs.add(worldSignature(run)); }
  assert.equal(sigs.size, 1 + 8 + 0, "the signature changes once per grown segment (9 values incl. the start)");
  const solved = mk();
  assert.ok(Math.abs(solved.groundHeight(b.x + f[0] * 12, b.z + f[1] * 12, b.y + 1) - b.y) < 1e-6, "the deck is at the landing level");
  const end = walk(solved);
  assert.ok(along(end) > b.length + 3 && end.y > b.y - 0.1, `crossed: ${along(end).toFixed(1)} m, y ${end.y.toFixed(2)}`);
  for (const lateral of [-1.2, 1.2]) { // pushing hard sideways the whole way: the rail holds her on the deck
    const pos = { x: b.x + f[0] * 4, y: b.y + 0.05, z: b.z + f[1] * 4 }, ctrl = createController(cfg);
    for (let i = 0; i < 60 * 3; i++) {
      const out = step(ctrl, { moveX: r[0] * lateral, moveY: r[1] * lateral, jumpPressed: false, jumpHeld: false, sprint: false }, DT, solved.groundedAt(pos));
      solved.move(pos, out.vx, out.vy, out.vz, DT);
    }
    assert.ok(pos.y > b.y - 0.1 && Math.abs(lat(pos)) <= b.width / 2, `lat ${lat(pos).toFixed(2)}`);
  }
});

test("collision: a segment is solid only once it has fully grown", () => {
  const run = fresh(), p = run.puzzles[0], b = D1.bridge, f = [Math.sin(b.yaw), Math.cos(b.yaw)];
  for (const c of D1.order) hitCrystal(p, c);
  stepPuzzle(p, CRYSTAL.chordDelay + CRYSTAL.growTime * 0.5, true); // half grown: 4 segments
  assert.equal(segmentsWalkable(p), 4);
  const w = createWorld({ player: cfg.player, pieces: stage.pieces.concat(worldPieces(run)), movers: [] });
  assert.ok(w.groundHeight(b.x + f[0] * 10, b.z + f[1] * 10, b.y + 1) > b.y - 0.01, "segment 3 is solid");
  assert.equal(w.groundHeight(b.x + f[0] * 16, b.z + f[1] * 16, b.y + 1), -Infinity, "segment 5 is not there yet");
});

test("respawn keeps solved puzzles; a fresh run resets them", () => {
  const run = fresh();
  for (const c of D1.order) hitCrystal(run.puzzles[0], c);
  for (let i = 0; i < 60 * 4; i++) run.puzzles.forEach((p) => stepPuzzle(p, DT, false)); // she fell, respawned far away: the run goes on
  assert.equal(run.puzzles[0].solved, true);
  assert.equal(segmentsWalkable(run.puzzles[0]), 8);
  const again = fresh(); // Start / Continue from an earlier checkpoint
  assert.ok(again.puzzles.every((p) => !p.solved && p.progress === 0 && worldPieces({ puzzles: [p] }).length === (p.kind === "door" ? 1 : 0)));
});

test("checkpoint jumps (Stages panel / end zone) count the puzzles behind them as solved; Continue before them resets them", () => {
  const cps = stage.checkpoints, solvedAt = (i) => { const r = fresh(); solveBefore(r, RAIL, cps[i]); return r.puzzles.map((p) => p.solved); };
  assert.deepEqual(solvedAt(0), [false, false, false]);
  assert.deepEqual(solvedAt(2), [false, false, false], "checkpoint 3 starts section 4: both bridges still ahead");
  assert.deepEqual(solvedAt(3), [true, true, false], "checkpoint 4 is behind both bridges, the door is ahead");
  assert.deepEqual(solvedAt(4), [true, true, true], "the cave exit is behind the door");
  const r = fresh(); solveBefore(r, RAIL, { x: stage.goal.x, y: stage.goal.y, z: stage.goal.z });
  assert.ok(r.puzzles.every((p) => p.solved), "the end zone");
  assert.equal(worldPieces(r).length, 8 * 3 * 2, "solved: both bridges stand, the door is open");
  assert.equal(worldSignature(r), "8,8,o");
});

test("cave door: blocks while the puzzle is open, opens after the solve, blocker removed from the world", () => {
  const run = fresh(), p = run.puzzles[2], d = DD.door, f = [Math.sin(d.yaw), Math.cos(d.yaw)];
  assert.ok(doorBlocks(p));
  const walk = (w) => {
    const pos = { x: d.x - f[0] * 4, y: d.y + 0.05, z: d.z - f[1] * 4 }, ctrl = createController(cfg);
    for (let i = 0; i < 60 * 3; i++) { const out = step(ctrl, { moveX: f[0], moveY: f[1], jumpPressed: false, jumpHeld: false, sprint: false }, DT, w.groundedAt(pos)); w.move(pos, out.vx, out.vy, out.vz, DT); }
    return (pos.x - d.x) * f[0] + (pos.z - d.z) * f[1];
  };
  const mk = () => createWorld({ player: cfg.player, pieces: stage.pieces.concat(worldPieces(run)), movers: [] });
  assert.ok(walk(mk()) < -0.3, "the sealed door stops her");
  for (const c of DD.order) hitCrystal(p, c);
  assert.ok(doorBlocks(p), "still shut during the chord delay");
  stepPuzzle(p, CRYSTAL.chordDelay + CRYSTAL.doorTime + 0.05, true);
  assert.ok(!doorBlocks(p));
  assert.ok(walk(mk()) > 3, "open: she walks through");
});

test("aim: the crystal she faces most closely is picked (a row of crystals), solved crystals and far ones are not", () => {
  const run = fresh(), c = D2.crystals, from = { x: c[0].x, y: c[0].y, z: c[0].z };
  const f = [Math.sin(D2.yaw), Math.cos(D2.yaw)], o = { x: D2.x - f[0] * 7, y: D2.y, z: D2.z - f[1] * 7 };
  for (let i = 0; i < c.length; i++) {
    const yaw = Math.atan2(c[i].x - o.x, c[i].z - o.z);
    const got = pickCrystal(o, yaw, run);
    assert.ok(got && got.puzzle === 1 && got.id === i, `faces crystal ${i}, got ${got && got.id}`);
  }
  assert.equal(pickCrystal({ x: o.x - f[0] * 40, y: 0, z: o.z - f[1] * 40 }, D2.yaw, run), null, "too far");
  markSolved(run.puzzles[1]);
  assert.equal(pickCrystal(o, D2.yaw, run), null, "solved crystals are not targets");
  void from;
});

test("sounds: a chime per colour, a wrong tone and a chord exist and play without audio (no throw, respects mute)", () => {
  for (const n of ["crystalA", "crystalB", "crystalC", "crystalD", "crystalWrong", "crystalDone"]) assert.ok(Array.isArray(EXTRA_SOUNDS[n]) && EXTRA_SOUNDS[n].length, n);
  assert.ok(EXTRA_SOUNDS.crystalDone.length >= 4, "a chord");
  const sfx = createSfx(null);
  for (let i = 0; i < 6; i++) sfx.crystal(i);
  sfx.crystalWrong(); sfx.crystalDone();
});

// T101: the woodcutter quest (src/logic/woodQuest.js, src/world/village/woodGeo.js, woodTreePiece in area.js). Run: node --test tests/wood-quest.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArea, woodTreePiece, clampToArea } from "../src/world/area.js";
import { createWorld } from "../src/world/collision.js";
import { WOOD, woodTreeSpots, createWoodRun, hitTree, stepWood, collectBundles, solidTrees, standingCount, barTrees, treeFrac } from "../src/logic/woodQuest.js";
import { createQuests, startQuests, acceptQuest, addProgress, validateQuests } from "../src/logic/quests.js";
import { woodTreeLocal, woodBundleLocal } from "../src/world/village/woodGeo.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json"), PR = cfg.player.radius;
const area = assembleArea(read("../public/stages/village.json"));
const land = area.areaBounds.rects.find((r) => r.name === "landing");
const spots = woodTreeSpots(land, area.areaBounds.angle);

test("spots: 5 trees inside the clearing, off the spawn-to-bridge walk line, clear of each other and of the walls", () => {
  assert.equal(spots.length, WOOD.trees);
  for (const s of spots) {
    assert.ok(s.lat >= land.lat0 + 1.4 && s.lat <= land.lat1 - 1.4, `lat ${s.lat}`);
    assert.ok(s.t >= land.t0 + 1.5 && s.t <= land.t1 - 1, `t ${s.t}`);
    assert.ok(Math.abs(s.lat) > 1.5, "not on the walk line (lat 0)");
    const p = { x: s.x, z: s.z };
    assert.equal(clampToArea(p, area.areaBounds, PR + 0.35), false, "a tree stands where she can walk to it");
  }
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) > 3, `trees ${i} / ${j} too close`);
  const sp = area.spawn;
  for (const s of spots) assert.ok(Math.hypot(s.x - sp.x, s.z - sp.z) > 4, "not on top of the spawn");
});

test("HP: 6 shots fell a tree; hits count down, a felled tree stops being a target", () => {
  const run = createWoodRun(spots, 0), t = run.trees[0];
  assert.equal(standingCount(run), 5);
  for (let i = 1; i < WOOD.hp; i++) { assert.equal(hitTree(run, t), "hit"); assert.equal(t.hp, WOOD.hp - i); assert.ok(t.alive); }
  assert.equal(treeFrac(t), 1 / WOOD.hp);
  assert.equal(hitTree(run, t), "felled");
  assert.equal(t.hp, 0); assert.equal(t.alive, false); assert.equal(t.state, "falling");
  assert.equal(hitTree(run, t), "ignored"); // a fallen tree cannot be hit again
  assert.equal(hitTree(run, null), "ignored");
  assert.equal(standingCount(run), 4);
});

test("HP bars: only trees that were hit and still stand", () => {
  const run = createWoodRun(spots, 0);
  assert.equal(barTrees(run).length, 0);
  hitTree(run, run.trees[2]);
  assert.deepEqual(barTrees(run).map((t) => t.id), [2]);
  for (let i = 0; i < WOOD.hp; i++) hitTree(run, run.trees[2]);
  assert.equal(barTrees(run).length, 0, "no bar over a felled tree");
});

test("drop and pickup: the bundle appears when the tree falls, walking over it collects it once", () => {
  const run = createWoodRun(spots, 0), t = run.trees[1], b = run.bundles[1];
  assert.equal(b.state, "none");
  assert.equal(collectBundles(run, { x: b.x, z: b.z }), 0, "no bundle before the tree falls");
  for (let i = 0; i < WOOD.hp; i++) hitTree(run, t);
  assert.equal(b.state, "drop");
  assert.equal(collectBundles(run, { x: b.x + 3, z: b.z }), 0, "too far");
  assert.equal(collectBundles(run, { x: b.x + 0.5, z: b.z }), 1);
  assert.equal(b.state, "taken");
  assert.equal(collectBundles(run, { x: b.x, z: b.z }), 0, "only once");
  // the bundle lies on the walkable side of its tree, inside the clearing
  assert.equal(clampToArea({ x: b.x, z: b.z }, area.areaBounds, PR), false);
});

test("counter: 5 bundles fill the quest (wood goal 5) and the quest becomes done; nothing counts before the woodcutter explained it", () => {
  const q = createQuests();
  startQuests(q);
  assert.equal(addProgress(q, "wood", 1), 0, "offered: no progress yet");
  acceptQuest(q, "wood");
  const run = createWoodRun(spots, 0);
  let n = 0;
  for (const t of run.trees) {
    for (let i = 0; i < WOOD.hp; i++) hitTree(run, t);
    const b = run.bundles[t.id];
    n += collectBundles(run, { x: b.x, z: b.z });
    addProgress(q, "wood", 1);
  }
  assert.equal(n, 5);
  assert.equal(q.quests.wood.count, 5);
  assert.equal(q.quests.wood.state, "done");
});

test("saved progress: wood 3/5 -> only 2 trees stand, the chopped ones stay gone, a full counter leaves none", () => {
  for (const [count, left] of [[0, 5], [1, 4], [3, 2], [4, 1], [5, 0]]) {
    const q = validateQuests({ stage: "questsActive", quests: { wood: { state: count >= 5 ? "done" : "active", count } } }); // as loaded from the save
    const run = createWoodRun(spots, q.quests.wood.count);
    assert.equal(standingCount(run), left, `count ${count}`);
    assert.equal(solidTrees(run).length, left);
    assert.deepEqual(run.trees.filter((t) => t.state === "gone").map((t) => t.id), [0, 1, 2, 3, 4].slice(0, count));
    assert.ok(run.trees.filter((t) => t.state === "standing").every((t) => t.alive && t.hp === WOOD.hp));
    assert.ok(run.bundles.every((b) => b.state === "none"));
  }
  assert.equal(standingCount(createWoodRun(spots, -3)), 5, "a bad counter is read as 0");
  assert.equal(standingCount(createWoodRun(spots, 99)), 0);
});

test("falling: a tree keeps falling for the fall time, then is gone; the shake runs out", () => {
  const run = createWoodRun(spots, 0), t = run.trees[0];
  hitTree(run, t);
  assert.ok(t.hitT > 0);
  stepWood(run, WOOD.shakeTime + 0.01);
  assert.equal(t.hitT, 0);
  for (let i = 0; i < WOOD.hp; i++) hitTree(run, t);
  stepWood(run, WOOD.fellTime / 2);
  assert.equal(t.state, "falling");
  stepWood(run, WOOD.fellTime);
  assert.equal(t.state, "gone");
});

test("colliders: a standing tree blocks her, a fallen tree no longer does", () => {
  const run = createWoodRun(spots, 0), t = run.trees[3];
  const walk = (pieces) => {
    const world = createWorld({ player: cfg.player, pieces });
    const pos = { x: t.x - 3, y: 0, z: t.z };
    for (let i = 0; i < 300; i++) world.move(pos, 4, -1, 0, 0.02);
    return pos;
  };
  const withTrees = () => area.pieces.concat(solidTrees(run).map(woodTreePiece));
  const blocked = walk(withTrees());
  assert.ok(blocked.x < t.x - 0.35 - PR + 1e-3, `x ${blocked.x} vs tree ${t.x}`);
  for (let i = 0; i < WOOD.hp; i++) hitTree(run, t);
  assert.equal(solidTrees(run).some((q) => q.id === t.id), false, "a falling tree is not solid");
  const free = walk(withTrees());
  assert.ok(free.x > t.x + 1, `she walks through where the tree stood: x ${free.x}`);
  assert.equal(woodTreePiece(t).type, "disc");
});

test("geometry: one tree 30..70 tris and one bundle 30..70 tris, valid buffers, the 5 + 5 stay a few hundred triangles (2 draw calls)", () => {
  const tree = woodTreeLocal(), bundle = woodBundleLocal();
  for (const g of [tree, bundle]) {
    assert.equal(g.positions.length, g.normals.length);
    assert.equal(g.positions.length / 3 * 4, g.colors.length);
    assert.ok(g.indices.every((i) => i >= 0 && i < g.positions.length / 3));
    assert.ok(g.positions.every(Number.isFinite));
  }
  assert.ok(tree.tris >= 30 && tree.tris <= 70, `tree ${tree.tris}`);
  assert.ok(bundle.tris >= 30 && bundle.tris <= 70, `bundle ${bundle.tris}`);
  assert.ok(tree.markerFrom > 0 && tree.markerFrom < tree.positions.length / 3, "the marker is the last part of the tree");
  assert.ok(5 * (tree.tris + bundle.tris) <= 600, `${5 * (tree.tris + bundle.tris)} tris for the 5 trees and 5 bundles`);
  const maxY = Math.max(...tree.positions.filter((_, i) => i % 3 === 1));
  assert.ok(maxY > 3 && maxY < 5.5, `height ${maxY}`);
});

// T135: the Dessert Town spoke framework. Spoke stage files (public/stages/candy-s1..s5.json), the hub gate trigger and the spoke -> hub
// return (src/logic/dessertKeys.js), the saved spoke gems / checkpoint / keys / intro flag (src/logic/progress.js), the key look (keyGeo.js).
// Run: node --test tests/dessert-spokes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  STAGE_ORDER, SUBSTAGES, STORAGE_KEY, createProgress, nextStage, completeStage, recordGems, bestGems, saveCheckpoint, loadCheckpoint,
  clearCheckpoint, unlockAll, getDessertKeys, collectKey, dessertIntroSeen, markDessertIntroSeen,
} from "../src/logic/progress.js";
import { SPOKES, KEY_GATES, HUB_GATE, KEY, spokeOf, spokeOfGate, isSpoke, keyCount, keyGateOpen, hubGateAt, keySpot, touchesKey, keyPose, spokeReturn, introWanted } from "../src/logic/dessertKeys.js";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { nearGate, gatePieces } from "../src/logic/gate.js";
import { keyGeometry } from "../src/world/dessert/keyGeo.js";
import { THEMES, resolveTheme } from "../src/world/themes.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const hubJson = read("../public/stages/candy.json");
const hub = assembleHub(hubJson);
const spokeFile = (n) => new URL(`../public/stages/candy-s${n}.json`, import.meta.url);
const spokeJson = (n) => read(`../public/stages/candy-s${n}.json`);

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const log = [];
  return { map, log, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { log.push([k, v]); map.set(k, String(v)); } };
}
const saved = (st) => JSON.parse(st.map.get(STORAGE_KEY));

// ---- progress ----

test("progress: STAGE_ORDER is unchanged; the 5 spoke ids are SUBSTAGES, outside the unlock order", () => {
  assert.deepEqual(STAGE_ORDER, ["forest", "snow", "candy"]);
  assert.deepEqual(SUBSTAGES, ["candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"]);
  assert.deepEqual(SPOKES.map((s) => s.id), SUBSTAGES);
  for (const id of SUBSTAGES) assert.equal(nextStage(id), null, id);
  const st = fakeStorage(), p = createProgress(st);
  unlockAll(p);
  assert.deepEqual(p.unlocked, STAGE_ORDER, "Unlock all unlocks the 3 stages only");
  assert.equal(completeStage(p, "candy-s2"), null, "a spoke unlocks nothing");
  assert.ok(!p.cleared.includes("candy-s2") && !p.cleared.includes("candy"), "a spoke is never a cleared stage");
});

test("progress: spoke ids keep their best gem count and survive a reload", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  assert.equal(recordGems(p, "candy-s1", 3), 3);
  assert.equal(recordGems(p, "candy-s1", 2), 3, "best is kept");
  assert.equal(recordGems(p, "candy-s4", 4), 4);
  const q = createProgress(st);
  assert.equal(bestGems(q, "candy-s1"), 3);
  assert.equal(bestGems(q, "candy-s4"), 4);
  assert.equal(bestGems(q, "candy"), 0);
  assert.equal(recordGems(q, "candy-s9", 2), 0, "an unknown spoke id is still ignored");
});

test("progress: the one saved checkpoint may be in a spoke (with its gems) and in the hub (index 0 = the portal)", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  assert.equal(saveCheckpoint(p, "candy-s3", 0, [1, 2], 4), true);
  let q = createProgress(st);
  assert.deepEqual(loadCheckpoint(q), { stage: "candy-s3", index: 0, gems: [1, 2], gemTotal: 4 });
  // back in the hub: the hub's "last place" replaces it (only one checkpoint is kept)
  clearCheckpoint(q, "candy-s3");
  assert.equal(loadCheckpoint(q), null);
  saveCheckpoint(q, "candy", 0);
  q = createProgress(st);
  assert.deepEqual(loadCheckpoint(q), { stage: "candy", index: 0 });
  // a bad spoke id is not saved
  assert.equal(saveCheckpoint(q, "candy-s6", 0), false);
  assert.deepEqual(loadCheckpoint(createProgress(st)), { stage: "candy", index: 0 });
});

test("progress: dessert.keys saves and loads; a key is recorded once", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  assert.deepEqual(getDessertKeys(p), [false, false, false, false, false]);
  assert.equal(st.log.length, 0, "nothing written yet");
  assert.equal(collectKey(p, 2), true);
  assert.equal(collectKey(p, 2), false, "the second time is not new");
  const writes = st.log.length;
  assert.equal(collectKey(p, 2), false);
  assert.equal(st.log.length, writes, "no write for a key already found");
  for (const bad of [0, 6, -1, 1.5, "1", null, undefined]) assert.equal(collectKey(p, bad), false, String(bad));
  assert.deepEqual(saved(st).dessert.keys, [false, true, false, false, false]);
  collectKey(p, 1);
  const q = createProgress(st);
  assert.deepEqual(getDessertKeys(q), [true, true, false, false, false]);
  getDessertKeys(q)[3] = true; // a copy
  assert.deepEqual(getDessertKeys(q), [true, true, false, false, false]);
  assert.equal(keyCount(getDessertKeys(q)), 2);
});

test("progress: old saves (no dessert field) and broken dessert data load safely", () => {
  const old = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow", "candy"], gems: { forest: 12 }, checkpoint: { stage: "forest", index: 2 } }) });
  const p = createProgress(old);
  assert.deepEqual(getDessertKeys(p), [false, false, false, false, false]);
  assert.equal(dessertIntroSeen(p), false);
  assert.equal(bestGems(p, "forest"), 12);
  assert.deepEqual(loadCheckpoint(p), { stage: "forest", index: 2 });
  for (const bad of [null, 5, "x", [], { keys: "no" }, { keys: [1, "true", true, null, true, true, true] }, { introSeen: "yes" }]) {
    const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: bad }) });
    const q = createProgress(st);
    const k = getDessertKeys(q);
    assert.equal(k.length, 5, JSON.stringify(bad));
    assert.ok(k.every((v) => typeof v === "boolean"), JSON.stringify(bad));
    assert.equal(dessertIntroSeen(q), false, JSON.stringify(bad));
  }
  const odd = createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: { keys: [1, "true", true, null, true, true, true] } }) }));
  assert.deepEqual(getDessertKeys(odd), [false, false, true, false, true], "only real true values, 5 entries");
  // a save without dessert progress does not grow a dessert field
  const st = fakeStorage();
  const r = createProgress(st);
  completeStage(r, "forest");
  assert.equal(saved(st).dessert, undefined);
});

test("progress: key gating is recorded (2 -> Tier 2, 4 -> Tier 3, 5 -> boss), not enforced", () => {
  assert.deepEqual(KEY_GATES, { tier2: 2, tier3: 4, boss: 5 });
  const k = (n) => [0, 1, 2, 3, 4].map((i) => i < n);
  assert.equal(keyGateOpen(k(1), "tier2"), false);
  assert.equal(keyGateOpen(k(2), "tier2"), true);
  assert.equal(keyGateOpen(k(3), "tier3"), false);
  assert.equal(keyGateOpen(k(4), "tier3"), true);
  assert.equal(keyGateOpen(k(4), "boss"), false);
  assert.equal(keyGateOpen(k(5), "boss"), true);
  assert.equal(keyGateOpen(k(5), "nope"), false);
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  assert.ok(!/keyGateOpen\(/.test(src), "main.js does not gate anything on keys yet");
});

// ---- the hub gates ----

test("hub gates: S1..S5 each lead to their spoke file, and the spoke returns to the same gate's spawn", () => {
  assert.equal(hub.hub.gates.length, 5);
  hub.hub.gates.forEach((g, i) => {
    const sp = spokeOfGate(g.id);
    assert.ok(sp, g.id);
    assert.equal(sp.id, `candy-s${i + 1}`);
    assert.ok(existsSync(spokeFile(i + 1)), `${sp.id}.json exists`);
    const j = spokeJson(i + 1);
    assert.deepEqual(j.returnTo, { stage: "candy", spawn: `gate${i + 1}` });
    assert.equal(j.returnTo.spawn, sp.spawn);
    assert.ok(hub.spawns[j.returnTo.spawn], `the hub has spawn ${j.returnTo.spawn}`);
    const r = spokeReturn(sp.id, j.returnTo, j.key, true);
    assert.equal(r.stage, "candy");
    assert.equal(r.spawn, `gate${i + 1}`);
  });
  assert.equal(spokeOfGate("S9"), null);
});

test("hub gates: the trigger is in front of each arch, at that tier's floor, one gate at a time; the return spawn is outside it", () => {
  for (const g of hub.hub.gates) {
    const u = { x: Math.sin(g.goal.yaw), z: Math.cos(g.goal.yaw) }; // outward
    const front = { x: g.x - u.x * HUB_GATE.frontIn, y: g.y, z: g.z - u.z * HUB_GATE.frontIn };
    assert.equal(hubGateAt(hub.hub.gates, front)?.id, g.id, `${g.id} front`);
    assert.ok(nearGate(front, g.goal), `${g.id}: the trigger is where the stone-gate test says "in front"`);
    const sp = hub.spawns[`gate${spokeOfGate(g.id).n}`];
    assert.equal(hubGateAt(hub.hub.gates, sp), null, `${g.id}: arriving at the spawn does not stand in the trigger`);
    assert.equal(hubGateAt(hub.hub.gates, { ...front, y: g.y + 12 }), null, `${g.id}: not from the tier above`);
    assert.equal(hubGateAt(hub.hub.gates, { ...front, y: g.y - 12 }), null, `${g.id}: not from the tier below`);
    assert.equal(hubGateAt(hub.hub.gates, { x: g.x - u.x * 4, y: g.y, z: g.z - u.z * 4 }), null, `${g.id}: not 4 m inside`);
  }
  assert.equal(hubGateAt(hub.hub.gates, hub.spawns.portal), null);
  assert.equal(hubGateAt(null, { x: 0, y: 0, z: 0 }), null);
});

test("hub gates: Mikoy can walk from each gate's spawn into its trigger (real collision world)", () => {
  const world = createWorld({ player: cfg.player, pieces: hub.pieces, movers: [hub.hub.lift.mover] });
  for (const g of hub.hub.gates) {
    const sp = hub.spawns[`gate${spokeOfGate(g.id).n}`];
    const u = { x: Math.sin(g.goal.yaw), z: Math.cos(g.goal.yaw) };
    const target = { x: g.x - u.x * HUB_GATE.frontIn, z: g.z - u.z * HUB_GATE.frontIn };
    const ctrl = createController(cfg);
    const pos = { x: sp.x, y: sp.y + 0.02, z: sp.z };
    let t = 0, hit = null;
    while (!hit && t < 5) {
      const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz) || 1;
      const out = step(ctrl, { moveX: dx / d, moveY: dz / d, jumpPressed: false, jumpHeld: false, sprint: false }, 1 / 60, world.groundedAt(pos));
      world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
      if (world.groundedAt(pos)) hit = hubGateAt(hub.hub.gates, pos);
      t += 1 / 60;
    }
    assert.equal(hit && hit.id, g.id, `${g.id}: reached the trigger from the spawn`);
  }
});

// ---- the spoke files ----

for (const sp of SPOKES) {
  test(`${sp.id}.json: a short dessert greybox run with one checkpoint, a gate${sp.n < 5 ? " and key " + sp.n : " (no key)"}`, () => {
    const j = spokeJson(sp.n);
    assert.equal(j.id, sp.id);
    assert.equal(j.name, sp.name);
    assert.equal(j.version, 2);
    assert.equal(j.theme, "dessert");
    assert.equal(j.enemyDensity, 0, "no enemies in this milestone");
    assert.equal(j.fallCostsHeart, undefined);
    assert.deepEqual(j.fog, hubJson.fog, "the hub's pastel fog");
    assert.deepEqual(j.sky, hubJson.sky);
    const a = assembleStage(j);
    let L = 0;
    for (let i = 1; i < a.rail.length; i++) L += Math.hypot(a.rail[i].x - a.rail[i - 1].x, a.rail[i].z - a.rail[i - 1].z);
    if (sp.n === 1) assert.ok(L >= 350 && L <= 430, `run length ${L.toFixed(1)} m`); // T136: spoke 1 is the real run (about 390 m)
    else if (sp.n === 2) assert.ok(L >= 340 && L <= 416, `run length ${L.toFixed(1)} m`); // T137: spoke 2 is the real run (about 378 m)
    else assert.ok(L >= 60 && L <= 80, `run length ${L.toFixed(1)} m`);
    assert.equal(a.checkpoints.length, 1);
    assert.equal(a.enemies.length, 0);
    assert.ok(a.gems.length >= 3, "a few sugar drops");
    assert.ok(a.goal && Number.isFinite(a.goal.yaw), "the stone gate at the end");
    if (sp.n === 5) assert.equal(j.key, undefined, "spoke 5 has no key");
    else if (sp.n === 2) assert.deepEqual(j.key, { n: 2, color: sp.color, before: 4 }); // T137: the key 4 m before the gate = 7 m before the end (map)
    else assert.deepEqual(j.key, { n: sp.n, color: sp.color });
  });

  test(`${sp.id}: walkable from the spawn past the checkpoint${sp.n < 5 ? " and the key" : ""} to the end gate (real collision world)`, (ctx) => {
    if (sp.n === 1) { ctx.skip("T136: spoke 1 has rafts and ledges; its bot walk (moving rafts, jumps) is tests/dessert-s1.test.mjs"); return; }
    if (sp.n === 2) { ctx.skip("T137: spoke 2 has bounce drums, islands and a turntable; its bot walk is tests/dessert-s2.test.mjs"); return; }
    const j = spokeJson(sp.n), a = assembleStage(j);
    const world = createWorld({ player: cfg.player, pieces: a.pieces.concat(gatePieces(a.goal)), movers: a.movers || [] });
    const spot = j.key ? keySpot(a.goal, j.key) : null;
    if (spot) assert.ok(Math.abs(world.groundHeight(spot.x, spot.z, spot.floor + 1) - spot.floor) < 0.05, "the key floats over the floor");
    const ctrl = createController(cfg);
    const pos = { x: a.spawn.x, y: a.spawn.y + 0.02, z: a.spawn.z };
    const front = { x: a.goal.x - Math.sin(a.goal.yaw) * 0.55, z: a.goal.z - Math.cos(a.goal.yaw) * 0.55 };
    const wps = a.rail.filter((p) => Math.hypot(p.x - a.spawn.x, p.z - a.spawn.z) > 1).map((p) => ({ x: p.x, z: p.z }));
    // stop before the goal pad's far end: the last waypoint is the gate front
    const cut = wps.findIndex((p) => (p.x - a.goal.x) * Math.sin(a.goal.yaw) + (p.z - a.goal.z) * Math.cos(a.goal.yaw) > -2);
    const path = (cut >= 0 ? wps.slice(0, cut) : wps).concat([front]);
    let cp = false, key = false, t = 0, lastJump = -9;
    for (const wp of path) {
      while (Math.hypot(wp.x - pos.x, wp.z - pos.z) > 0.4) {
        const dx = wp.x - pos.x, dz = wp.z - pos.z, d = Math.hypot(dx, dz);
        const g = world.groundedAt(pos);
        // the stone gate stands on two 0.35 m slabs: hop onto them (as a player does)
        const atSlab = Math.hypot(pos.x - a.goal.x, pos.z - a.goal.z) < 3 && pos.y < a.goal.y + 0.3 && g && t - lastJump > 0.6;
        if (atSlab) lastJump = t;
        const out = step(ctrl, { moveX: dx / d, moveY: dz / d, jumpPressed: atSlab, jumpHeld: t - lastJump < 0.3, sprint: false }, 1 / 60, g);
        world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
        t += 1 / 60;
        assert.ok(t < 90, `stuck at (${pos.x.toFixed(1)}, ${pos.z.toFixed(1)})`);
        assert.ok(pos.y > a.killY, "fell off");
        const c = a.checkpoints[0];
        if (Math.hypot(pos.x - c.x, pos.z - c.z) < 3) cp = true;
        if (spot && touchesKey(spot, pos, cfg.player.radius)) key = true;
      }
    }
    assert.ok(cp, "passed the checkpoint");
    if (spot) assert.ok(key, "touched the key on the way");
    assert.ok(nearGate(pos, a.goal), "stands in front of the end gate");
  });
}

test("key spot: before the goal along its facing; touch radius; the pose spins and bobs gently", () => {
  const goal = { x: 10, y: 2, z: 5, yaw: Math.PI / 2 }; // facing +x
  const s = keySpot(goal, {});
  assert.ok(Math.abs(s.x - (10 - KEY.before)) < 1e-9 && Math.abs(s.z - 5) < 1e-9);
  assert.equal(s.y, 2 + KEY.float);
  assert.equal(s.floor, 2);
  assert.equal(touchesKey(s, { x: s.x, y: 2, z: s.z }), true);
  assert.equal(touchesKey(s, { x: s.x + 3, y: 2, z: s.z }), false);
  assert.equal(touchesKey(s, { x: s.x, y: 8, z: s.z }), false, "not from far above");
  for (let t = 0; t < 10; t += 0.37) { const p = keyPose(t); assert.ok(Math.abs(p.bob) <= KEY.bob + 1e-9 && p.yaw >= 0 && p.yaw < 2 * Math.PI); }
});

// ---- the end of a spoke ----

test("spoke return: key recorded once, gems kept, the spoke checkpoint dropped, no completeStage(\"candy\")", () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow", "candy"] }) });
  const p = createProgress(st);
  const j = spokeJson(1);
  saveCheckpoint(p, "candy-s1", 0, [0], 4);
  // what main.js returnFromSpoke does
  const finish = (keyGot, found) => {
    const r = spokeReturn("candy-s1", j.returnTo, j.key, keyGot);
    recordGems(p, "candy-s1", found);
    clearCheckpoint(p, "candy-s1");
    if (r.keyN) collectKey(p, r.keyN);
    return r;
  };
  let r = finish(true, 3);
  assert.deepEqual(r, { stage: "candy", spawn: "gate1", keyN: 1, banner: "Key 1 found!" });
  assert.deepEqual(getDessertKeys(p), [true, false, false, false, false]);
  assert.equal(bestGems(p, "candy-s1"), 3);
  assert.equal(loadCheckpoint(p), null);
  r = finish(true, 2);
  assert.deepEqual(getDessertKeys(p), [true, false, false, false, false], "a second run does not add a key");
  assert.equal(bestGems(p, "candy-s1"), 3);
  assert.ok(!p.cleared.includes("candy"), "Dessert Town is not cleared by a spoke");
  assert.deepEqual(saved(st).unlocked, ["forest", "snow", "candy"]);
  // without the key, and spoke 5 (no key at all)
  assert.deepEqual(spokeReturn("candy-s2", spokeJson(2).returnTo, spokeJson(2).key, false), { stage: "candy", spawn: "gate2", keyN: 0, banner: "Back to Dessert Town" });
  assert.deepEqual(spokeReturn("candy-s5", spokeJson(5).returnTo, spokeJson(5).key, true), { stage: "candy", spawn: "gate5", keyN: 0, banner: "Back to Dessert Town" });
});

test("main.js: the returnTo branch runs before the Stage Clear path and never calls completeStage", () => {
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const fin = src.slice(src.indexOf("function finishStage("), src.indexOf("function finishStage(") + 600);
  const iRet = fin.indexOf("stage.returnTo"), iDone = fin.indexOf("completeStage(");
  assert.ok(iRet > 0 && iDone > iRet, "finishStage checks returnTo first");
  assert.ok(/if \(stage\.returnTo\) \{ returnFromSpoke\(\); return; \}/.test(fin), "and returns");
  const a = src.indexOf("function returnFromSpoke("), body = src.slice(a, src.indexOf("\n  }\n", a));
  assert.ok(a > 0);
  assert.ok(!/completeStage\(/.test(body), "no completeStage in returnFromSpoke");
  assert.ok(!/showClear\(/.test(body), "no Stage Clear screen");
  assert.ok(/skipStory: true/.test(body) && /spawn: r\.spawn/.test(body), "loads the hub at the gate with no story");
});

// ---- story ----

test("story: candy-intro on the first hub visit only (saved flag); spokes never; other stages as before", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  assert.equal(introWanted("candy", dessertIntroSeen(p)), true);
  markDessertIntroSeen(p);
  assert.equal(introWanted("candy", dessertIntroSeen(p)), false);
  assert.equal(dessertIntroSeen(createProgress(st)), true, "saved");
  assert.equal(saved(st).dessert.introSeen, true);
  for (const id of SUBSTAGES) { assert.equal(introWanted(id, false), false, id); assert.equal(isSpoke(id), true); }
  for (const id of ["forest", "snow", "village"]) assert.equal(introWanted(id, true), true, id);
  assert.equal(spokeOf("candy"), null);
});

// ---- theme and key look ----

test("dessert theme: the hub's pastel light and a full trail / edging palette", () => {
  const t = resolveTheme("dessert");
  assert.deepEqual(t.light, { ...hubJson.light });
  assert.deepEqual(t.sky, hubJson.sky);
  for (const k of Object.keys(THEMES.forest.trail)) assert.ok(/^#[0-9a-f]{6}$/i.test(t.trail[k]), `trail.${k}`);
  for (const k of ["log", "logDark", "logEnd", "logRing", "rock", "rockDark", "moss", "plank", "plankDark", "rope", "post"]) assert.ok(/^#[0-9a-f]{6}$/i.test(t.edging[k]), `edging.${k}`);
  for (const k of ["hedge", "hedgeLight", "hedgeDark", "berry"]) assert.equal(t.edging[k].length, 3, k);
});

test("key look: a small flat-coloured mesh in each spoke colour", () => {
  for (const sp of SPOKES) {
    const g = keyGeometry(sp.color);
    const tris = g.indices.length / 3;
    assert.ok(tris > 40 && tris < 400, `${sp.color}: ${tris} tris`);
    assert.equal(g.positions.length, g.normals.length);
    assert.equal(g.colors.length / 4, g.positions.length / 3);
    assert.ok(g.positions.every(Number.isFinite));
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < g.positions.length; i += 3) { lo = Math.min(lo, g.positions[i]); hi = Math.max(hi, g.positions[i]); }
    assert.ok(hi - lo > 0.8 && hi - lo < 1.2, `height ${(hi - lo).toFixed(2)} m`);
  }
});

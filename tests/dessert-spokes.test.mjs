// T135: the Dessert Town spoke framework. Spoke stage files (public/stages/candy-s1..s5.json), the hub gate trigger and the spoke -> hub
// return (src/logic/dessertKeys.js), the saved spoke gems / checkpoint / keys / intro flag (src/logic/progress.js), the key look (keyGeo.js).
// Run: node --test tests/dessert-spokes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  STAGE_ORDER, SUBSTAGES, STORAGE_KEY, createProgress, nextStage, completeStage, recordGems, bestGems, saveCheckpoint, loadCheckpoint,
  clearCheckpoint, unlockAll, getDessertKeys, collectKey, dessertIntroSeen, markDessertIntroSeen, getDessertDone, markSpokeDone, setAllSpokesDone,
} from "../src/logic/progress.js";
import { SPOKES, KEY_GATES, HUB_GATE, KEY, spokeOf, spokeOfGate, isSpoke, keyCount, keyGateOpen, hubGateAt, keySpot, touchesKey, keyPose, spokeReturn, introWanted, glowFlags } from "../src/logic/dessertKeys.js";
import { assembleHub } from "../src/world/dessert/hubPlan.js";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { nearGate, gatePieces, GATE } from "../src/logic/gate.js";
import { keyGeometry } from "../src/world/dessert/keyGeo.js";
import { THEMES, resolveTheme } from "../src/world/themes.js";
import { parseScript, parseCast } from "../src/logic/story.js";
import { closestOnRail } from "../src/logic/rail.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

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
    assert.deepEqual(j.returnTo, { stage: "candy", spawn: `gate${i + 1}`, ...(i === 4 ? { banner: "Sky-Bridge done!" } : {}) }); // (T140: spoke 5 has no key: its own end banner)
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
    assert.equal(j.enemyDensity, 0, "no forest roadside patrols (T149: the dessert walkers are raw enemies)");
    assert.equal(j.fallCostsHeart, undefined);
    assert.deepEqual(j.fog, hubJson.fog, "the hub's pastel fog");
    assert.deepEqual(j.sky, hubJson.sky);
    const a = assembleStage(j);
    let L = 0;
    for (let i = 1; i < a.rail.length; i++) L += Math.hypot(a.rail[i].x - a.rail[i - 1].x, a.rail[i].z - a.rail[i - 1].z);
    if (sp.n === 1) assert.ok(L >= 350 && L <= 430, `run length ${L.toFixed(1)} m`); // T136: spoke 1 is the real run (about 390 m)
    else if (sp.n === 2) assert.ok(L >= 340 && L <= 416, `run length ${L.toFixed(1)} m`); // T137: spoke 2 is the real run (about 378 m)
    else if (sp.n === 3) assert.ok(L >= 387 && L <= 473, `run length ${L.toFixed(1)} m`); // T138: spoke 3 is the real run (about 430 m)
    else if (sp.n === 4) assert.ok(L >= 330 && L <= 453, `run length ${L.toFixed(1)} m`); // T139b: rail about 351 m; the courtyard seal detours make up the map walk (~409 m, checked in dessert-s4)
    else assert.ok(L >= 279 && L <= 341, `run length ${L.toFixed(1)} m`); // T140: spoke 5 is the real run (about 310 m)
    assert.equal(a.checkpoints.length, sp.n === 5 ? 4 : 2); // T140: spoke 5 has CP5-A, CP5-B and CP BOSS; T147: + one after each spoke's hardest challenge
    // T149: dessert walkers only (was 0 before T149: no enemies in that milestone); counts and rules in tests/dessert-enemies.test.mjs
    assert.ok(a.enemies.length >= 5 && a.enemies.length <= 25, `walkers ${a.enemies.length}`);
    assert.ok(a.enemies.every((e) => ["gummy", "cupcake", "candycorn"].includes(e.kind)), "dessert looks only");
    assert.ok(a.gems.length >= 3, "a few sugar drops");
    assert.ok(a.goal && Number.isFinite(a.goal.yaw), "the stone gate at the end");
    if (sp.n === 5) assert.equal(j.key, undefined, "spoke 5 has no key");
    else if (sp.n === 2) assert.deepEqual(j.key, { n: 2, color: sp.color, before: 4 }); // T137: the key 4 m before the gate = 7 m before the end (map)
    else if (sp.n === 3) assert.deepEqual(j.key, { n: 3, color: sp.color, before: 3 }); // T138: the key 3 m before the gate = 6 m before the end (map)
    else if (sp.n === 4) assert.deepEqual(j.key, { n: 4, color: sp.color, before: 5 }); // T139: the key 5 m before the gate = 8 m before the end (map)
    else assert.deepEqual(j.key, { n: sp.n, color: sp.color });
  });

  test(`${sp.id}: walkable from the spawn past the checkpoint${sp.n < 5 ? " and the key" : ""} to the end gate (real collision world)`, (ctx) => {
    if (sp.n === 1) { ctx.skip("T136: spoke 1 has rafts and ledges; its bot walk (moving rafts, jumps) is tests/dessert-s1.test.mjs"); return; }
    if (sp.n === 2) { ctx.skip("T137: spoke 2 has bounce drums, islands and a turntable; its bot walk is tests/dessert-s2.test.mjs"); return; }
    if (sp.n === 3) { ctx.skip("T138: spoke 3 has pits, liners, drips, a moving wafer and a lift; its bot walk is tests/dessert-s3.test.mjs"); return; }
    if (sp.n === 4) { ctx.skip("T139: spoke 4 has crumble tiles, a pinwheel, seals, a gate and a collapse run; its bot walk is tests/dessert-s4.test.mjs"); return; }
    if (sp.n === 5) { ctx.skip("T140: spoke 5 has cloud hops, gumballs, crosswind bridges, crumbling planks, a pinwheel and a cloud ferry; its bot walk is tests/dessert-s5.test.mjs"); return; }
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
  assert.deepEqual(spokeReturn("candy-s5", spokeJson(5).returnTo, spokeJson(5).key, true), { stage: "candy", spawn: "gate5", keyN: 0, banner: "Sky-Bridge done!" }); // T140: spoke 5 (no key) names its own friendly banner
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

// ================= T137e: glowing hub gates + sign posts =================

test("T137e progress: dessert.done saves and loads, a fresh and an old save have none, a key counts as done", () => {
  const st = fakeStorage(), p = createProgress(st);
  assert.deepEqual(getDessertDone(p), [false, false, false, false, false], "a fresh save: nothing glows");
  assert.equal(st.log.length, 0, "nothing saved yet");
  assert.equal(markSpokeDone(p, 2), true, "new");
  assert.equal(markSpokeDone(p, 2), false, "set once");
  assert.equal(markSpokeDone(p, 0), false); assert.equal(markSpokeDone(p, 6), false); assert.equal(markSpokeDone(p, 1.5), false);
  assert.deepEqual(saved(st).dessert.done, [false, true, false, false, false]);
  const q = createProgress(st);
  assert.deepEqual(getDessertDone(q), [false, true, false, false, false], "survives a reload");
  // old saves: no `done` field, keys only
  const old = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: { keys: [true, false, true, false, false], introSeen: true } }) });
  const o = createProgress(old);
  assert.deepEqual(getDessertDone(o), [true, false, true, false, false], "a collected key counts as done");
  assert.equal(markSpokeDone(o, 1), false, "already counted by its key: no new light-up");
  assert.equal(markSpokeDone(o, 2), true);
  assert.deepEqual(getDessertKeys(o), [true, false, true, false, false], "keys stay as they are");
  for (const bad of [null, "x", { done: "yes" }, { done: [1, "true", null] }, { keys: [], done: [true] }]) {
    const b = createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], dessert: bad }) }));
    assert.equal(getDessertDone(b).length, 5);
    assert.ok(getDessertDone(b).every((v) => typeof v === "boolean"));
  }
});

test("T137e progress: the spoke's return sets done before the key, only the first time (the key-implied rule cannot hide the burst)", () => {
  const st = fakeStorage(), p = createProgress(st);
  const first = markSpokeDone(p, 1); collectKey(p, 1); // the order of main.js returnFromSpoke
  assert.equal(first, true);
  assert.equal(markSpokeDone(p, 1), false, "the second return: no burst");
  assert.deepEqual(saved(st).dessert, { keys: [true, false, false, false, false], done: [true, false, false, false, false], introSeen: false });
  assert.deepEqual(getDessertDone(p), [true, false, false, false, false]);
  // spoke 5 has no key: done alone
  assert.equal(markSpokeDone(p, 5), true);
  assert.deepEqual(getDessertDone(p), [true, false, false, false, true]);
  setAllSpokesDone(p, true);
  assert.deepEqual(getDessertDone(p), [true, true, true, true, true]);
  setAllSpokesDone(p, false);
  assert.deepEqual(getDessertDone(p), [false, false, false, false, false]);
  assert.deepEqual(getDessertKeys(p), [false, false, false, false, false], "dev reset clears the keys (a key counts as done)");
  assert.equal(st.map.get(STORAGE_KEY).includes('"dessert"'), false, "nothing set: the field is not saved");
});

test("T137e hub: the glow flags are exactly the done spokes (none on a fresh save), a lighting gate waits dark", () => {
  assert.deepEqual(glowFlags([false, false, false, false, false]), [false, false, false, false, false]);
  assert.deepEqual(glowFlags(undefined), [false, false, false, false, false]);
  assert.deepEqual(glowFlags([true, true, false, false, false]), [true, true, false, false, false]);
  assert.deepEqual(glowFlags([true, true, false, false, true], 2), [true, false, false, false, true]);
  assert.deepEqual(glowFlags([true, false, false, false, false], 2), [true, false, false, false, false], "hiding a gate that is not done changes nothing");
  assert.equal(glowFlags([true, true, true, true, true]).length, hub.hub.gates.length);
});

test("T137e hub: the gate glow geometry is small, finite, additive-only (no negative colours) and sits on each gate's own frame", async () => {
  await loadMikoyEnv();
  const { gateGlowGeometry, GATE_GLOW } = await import("../src/world/dessert/hubGeo.js");
  const g = gateGlowGeometry();
  assert.ok(g.haloTris > 100 && g.haloTris < 400, `${g.haloTris} halo tris`);
  assert.ok(g.moteTris >= 40 && g.moteTris < 200, `${g.moteTris} mote tris`);
  for (const part of [g.halo, g.motes]) {
    assert.equal(part.positions.length, part.normals.length);
    assert.equal(part.colors.length / 4, part.positions.length / 3);
    assert.ok(part.positions.every(Number.isFinite) && part.normals.every(Number.isFinite));
    assert.ok(part.colors.every((c) => c >= 0 && c <= 1.0001), "intensities 0..1");
    assert.ok(part.indices.every((i) => i >= 0 && i < part.positions.length / 3));
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < g.halo.positions.length; i += 3) { lo = Math.min(lo, g.halo.positions[i]); hi = Math.max(hi, g.halo.positions[i]); }
  assert.ok(lo >= GATE_GLOW.floorY - 1e-6, "the halo never dips under the gate's floor");
  assert.ok(hi <= GATE_GLOW.cy + GATE_GLOW.rOut + 1e-6);
  let mlo = Infinity;
  for (let i = 1; i < g.motes.positions.length; i += 3) mlo = Math.min(mlo, g.motes.positions[i]);
  const reach = Math.max(...Array.from({ length: g.motes.positions.length / 3 }, (_, i) => Math.hypot(g.motes.positions[i * 3], g.motes.positions[i * 3 + 1])));
  assert.ok(GATE_GLOW.cy - reach > GATE_GLOW.floorY - 1e-6, `a turn never dips into the floor (reach ${reach.toFixed(2)} m)`);
  assert.equal(hub.hub.gates.length, 5);
  assert.ok(hub.hub.gates.every((gt) => Number.isFinite(gt.goal.yaw) && gt.goal.y < gt.y), "the sunk gate frame (floor = goal.y + 0.72) is what the glow is built on");
});

// ---- the sign posts ----
const SIGN_SPOKES = [1, 2].map((n) => { const json = spokeJson(n), st = assembleStage(json); return { n, json, st, rail: st.rail.map((p) => [p.x, p.y || 0, p.z]), world: createWorld({ player: cfg.player, pieces: st.pieces, movers: [] }) }; });

test("T137e signs: every S1 / S2 challenge has a sign 2.5-10 m (along the path) before it, on ground, beside the path, off the gems and the checkpoint", () => {
  const want = { 1: ["s1-raft", "s1-island", "s1-canal", "s1-logs", "s1-pillars", "s1-lift"], 2: ["s2-drum", "s2-court", "s2-pond", "s2-drift", "s2-pad", "s2-turn"] };
  for (const { n, json, st, rail, world } of SIGN_SPOKES) {
    assert.deepEqual(json.signs.map((s) => s.id), want[n], `spoke ${n} sign ids`);
    assert.equal(new Set(json.signs.map((s) => s.script)).size, json.signs.length, "one script each");
    const ts = json.signs.map((s) => closestOnRail(rail, s.at).t);
    json.signs.forEach((sg, i) => {
      const before = closestOnRail(rail, sg.at).t - closestOnRail(rail, sg).t;
      assert.ok(before >= 2.5 && before <= 10, `${sg.id} is ${before.toFixed(1)} m before ${sg.challenge}`);
      assert.ok(ts[i] > 0, "challenge on the rail");
      const g = world.groundHeight(sg.x, sg.z, sg.y + 1);
      assert.ok(Math.abs(g - sg.y) < 0.05, `${sg.id} stands on solid ground (${g} vs ${sg.y})`);
      const off = closestOnRail(rail, sg).dist ?? Math.hypot(closestOnRail(rail, sg).point.x - sg.x, closestOnRail(rail, sg).point.z - sg.z);
      assert.ok(off >= 1.3 && off <= 3.0, `${sg.id} is ${off.toFixed(2)} m off the centre line`);
      for (const q of json.gems) assert.ok(Math.hypot(q.x - sg.x, q.z - sg.z) >= 1.5, `${sg.id} not on a drop`);
      for (const c of st.checkpoints) assert.ok(Math.hypot(c.x - sg.x, c.z - sg.z) >= 2, `${sg.id} not on the checkpoint`);
      const d = st.pieces.find((p) => p.sign && Math.hypot(p.x - sg.x, p.z - sg.z) < 1e-3);
      assert.ok(d && d.type === "obox" && d.barrier && d.w >= 0.6 && d.h >= 2.5, `${sg.id}: an invisible solid square collider (not a disc: the S1 relay counts discs)`);
      assert.ok(world.groundHeight(sg.x, sg.z, sg.y + 3.5) <= sg.y + 0.01 || world.groundHeight(sg.x, sg.z, sg.y + 3.5) >= sg.y + 2.9, "nothing to climb on top");
      assert.ok(Number.isFinite(sg.yaw) && typeof sg.script === "string");
    });
    for (let i = 0; i < json.signs.length; i++) for (let j = i + 1; j < json.signs.length; j++) assert.ok(Math.hypot(json.signs[i].x - json.signs[j].x, json.signs[i].z - json.signs[j].z) > 6, "signs are well apart");
  }
});

test("T137e signs: no sign sits on a jump line (drum, island, pad and mover hops keep 1.2 m of clear ground at the sign)", () => {
  for (const { json, st } of SIGN_SPOKES) {
    const movers = st.movers || [];
    for (const sg of json.signs) {
      for (const m of movers) { // a mover's whole travel path (a sign is on fixed ground, so it can only touch a mover that sweeps over it)
        const pts = m.orbit ? [] : [m.from, m.to];
        for (let k = 0; k <= 8; k++) for (const [a, b] of [pts]) if (a && b) {
          const x = a.x + (b.x - a.x) * (k / 8), z = a.z + (b.z - a.z) * (k / 8);
          assert.ok(Math.hypot(x - sg.x, z - sg.z) > Math.max(m.w, m.d) / 2 + 0.6, `${sg.id} is clear of a mover`);
        }
      }
      for (const p of st.pieces) if (p.drum) assert.ok(Math.hypot(p.x - sg.x, p.z - sg.z) > p.r + 1.0, `${sg.id} is clear of a drum`);
    }
  }
  // the S1 / S2 bots and walk tests (dessert-s1 / dessert-s2) run on these files: they are the real proof that no lane is blocked
});

test("T137e signs: every sign script exists, has 1-2 narrator lines under 140 characters, a scene line and passes the story checker", () => {
  const cast = parseCast(readFileSync(new URL("../public/story/cast.txt", import.meta.url), "utf8"));
  for (const { json } of SIGN_SPOKES) for (const sg of json.signs) {
    const text = readFileSync(new URL(`../public/story/${sg.script}.txt`, import.meta.url), "utf8");
    assert.ok(/^\[scene forest_scene01\]/m.test(text), `${sg.script}: dummy scene line`);
    const lines = text.split("\n").filter((l) => /^narrator:/.test(l));
    assert.ok(lines.length >= 1 && lines.length <= 2, `${sg.script}: ${lines.length} lines`);
    for (const l of lines) assert.ok(l.length - "narrator: ".length < 140, `${sg.script}: line is ${l.length} characters`);
    const res = parseScript(text, cast.cast);
    assert.deepEqual(res.errors, [], sg.script);
    assert.ok(res.steps.some((st) => st.type === "say"), `${sg.script} says something`);
  }
});

test("T137e signs: the dessert sign geometry is small, flat-coloured and stands on its foot facing back along the path", async () => {
  await loadMikoyEnv();
  const { dessertSignGeometry, SIGN_VIEW } = await import("../src/world/signs.js");
  const one = { x: 10, y: 2, z: -4, yaw: Math.PI / 2 };
  const g = dessertSignGeometry([one]);
  assert.ok(g.tris > 100 && g.tris < 500, `${g.tris} tris for a post`);
  assert.equal(dessertSignGeometry([one, { ...one, x: 30 }]).tris, g.tris * 2);
  assert.equal(g.colors.length / 4, g.positions.length / 3);
  assert.ok(g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite) && g.colors.every(Number.isFinite));
  let lo = Infinity, hi = -Infinity, bx = 0, bn = 0;
  for (let i = 0; i < g.positions.length; i += 3) { lo = Math.min(lo, g.positions[i + 1]); hi = Math.max(hi, g.positions[i + 1]); }
  assert.ok(Math.abs(lo - one.y) < 0.05, "the foot is on the ground");
  assert.ok(hi - one.y > SIGN_VIEW.height - 0.1 && hi - one.y < SIGN_VIEW.height + 0.8, `height ${(hi - one.y).toFixed(2)} m`);
  // the board (the wafer boxes at local z ~ 0.1) lies in front of the post along the facing: yaw pi/2 turns local +z to world +x
  for (let i = 0; i < g.positions.length; i += 3) if (g.positions[i + 1] - one.y > 1.2 && g.positions[i + 1] - one.y < 1.9) { bx += g.positions[i] - one.x; bn++; }
  assert.ok(bx / bn > 0.02, "the board is on the +x side of the post for yaw pi/2");
});

test("T137e signs: a sign is solid (walking into it pushes her out)", () => {
  for (const { json, st, world } of SIGN_SPOKES) {
    for (const sg of json.signs) {
      const pos = { x: sg.x + 1.6 * Math.sin(sg.yaw), y: sg.y, z: sg.z + 1.6 * Math.cos(sg.yaw) }; // in front of the board
      for (let i = 0; i < 90; i++) world.move(pos, -3 * Math.sin(sg.yaw), 0, -3 * Math.cos(sg.yaw), 1 / 60);
      assert.ok(Math.hypot(pos.x - sg.x, pos.z - sg.z) >= 0.38 + cfg.player.radius - 0.05, `${sg.id}: solid`);
    }
  }
});

// ================= T137f: name signs at the 5 hub gates =================
test("T137f / T146 hub signs: one sign per gate right beside its right-hand pillar on the approach side: off the arch opening, the trigger, the spawn and the walk to the arch, clear of the glow, solid, clear of the props", async () => {
  await loadMikoyEnv();
  const { GATE_GLOW } = await import("../src/world/dessert/hubGeo.js"), { SIGN_VIEW } = await import("../src/world/signs.js");
  assert.equal(hub.hub.signs.length, 5);
  const solid = hub.pieces.filter((p) => p.tag === "sign");
  assert.equal(solid.length, 5, "one solid collider per sign");
  const world = createWorld({ player: cfg.player, pieces: hub.pieces, movers: [hub.hub.lift.mover] });
  hub.hub.gates.forEach((g, i) => {
    const sg = hub.hub.signs[i];
    assert.equal(sg.gate, g.id); assert.equal(sg.n, i + 1); assert.equal(sg.name, SPOKES[i].name, "the board shows the spoke's name");
    const yaw = g.goal.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), tx = g.x - fx * HUB_GATE.frontIn, tz = g.z - fz * HUB_GATE.frontIn;
    // T146: right beside the gate: in the gate's local frame (x to her right as she walks up, z along the spoke) the post stands beside
    // the right-hand pillar (x > the pillar's outer face), its centre within ~1.2 m of the pillar's box, not ahead of the gate's front
    // slab (z >= -1.0: not out on the approach) nor behind the pillar's front face, the same side for all five
    const rx = fz, rz = -fx, lx = (sg.x - g.x) * rx + (sg.z - g.z) * rz, lz = (sg.x - g.x) * fx + (sg.z - g.z) * fz, PL = GATE.pillar;
    const px0 = PL.cx - PL.w / 2, px1 = PL.cx + PL.w / 2, pz0 = PL.cz - PL.d / 2, pz1 = PL.cz + PL.d / 2;
    const dPillar = Math.hypot(Math.max(px0 - lx, 0, lx - px1), Math.max(pz0 - lz, 0, lz - pz1));
    assert.ok(lx > px1 + 0.38 + 0.2, `${g.id}: beside the right pillar, outside it (local x ${lx.toFixed(2)})`);
    assert.ok(dPillar <= 1.2, `${g.id}: ${dPillar.toFixed(2)} m from the pillar`);
    assert.ok(lz >= -1.0 && lz <= pz0, `${g.id}: on the approach side, level with the pillar's front (local z ${lz.toFixed(2)})`);
    assert.ok(Math.hypot(sg.x - g.x, sg.z - g.z) < 3.2, `${g.id}: right beside the gate`);
    // its drawn post and board clear the T137e glow (the halo's front band ends 2.3 m out at local z 0.11, the motes within 1.95 m of the
    // arch's axis on the approach side) and the arch's stones / leaf tufts (x <= 2.2)
    const board = SIGN_VIEW.boardW / 2 + 0.07;
    assert.ok(lx - board > 1.95 + 0.03, `${g.id}: the board clears the glow's motes (${(lx - board).toFixed(2)})`);
    assert.ok(lx - 0.22 > GATE_GLOW.rOut || lz + 0.22 < GATE_GLOW.cz - GATE_GLOW.face, `${g.id}: the post clears the glow band`);
    assert.ok(lz - 0.02 < GATE_GLOW.cz - GATE_GLOW.face, `${g.id}: the board (to 0.02 m behind the post's centre) stands in front of the glow band's plane`);
    assert.ok(Math.hypot(lx, lz + 0.7) - 0.22 >= GATE_GLOW.poolR * 0.97, `${g.id}: the post is out of the glow pool (centre 0.7 m in front of the gate; its rim fades to 0)`);
    assert.ok(Math.hypot(sg.x - tx, sg.z - tz) > HUB_GATE.r + 1.2, `${g.id}: off the trigger`);
    assert.equal(hub.hub.signs[i].yaw, sg.yaw);
    assert.equal(hubGateAt(hub.hub.gates, { x: sg.x, y: sg.y, z: sg.z }), null);
    assert.ok(Math.hypot(sg.x - g.spawn.x, sg.z - g.spawn.z) >= 1.5, `${g.id}: off the spawn`);
    assert.ok(Math.abs(sg.y - g.y) < 1e-9, "on the tier floor");
    // the board faces back along the spoke (toward the way she walks up)
    assert.ok(Math.sin(sg.yaw) * (-fx) + Math.cos(sg.yaw) * (-fz) > 0.99, `${g.id}: board faces inward`);
    // walking from the spawn straight to the trigger is never blocked by the sign
    const pos = { x: g.spawn.x, y: g.spawn.y, z: g.spawn.z };
    for (let k = 0; k < 400 && Math.hypot(tx - pos.x, tz - pos.z) > 0.25; k++) { const d = Math.hypot(tx - pos.x, tz - pos.z); world.move(pos, ((tx - pos.x) / d) * 3, 0, ((tz - pos.z) / d) * 3, 1 / 60); }
    assert.equal(hubGateAt(hub.hub.gates, pos) && hubGateAt(hub.hub.gates, pos).id, g.id, `${g.id}: the trigger is reachable`);
    // clear of every other solid (>= 0.6 m between footprints; the gate's own pillars are checked above: it stands beside them on purpose)
    for (const p of hub.pieces) {
      if (p === solid[i] || (p.type !== "disc" && p.type !== "obox") || /^tier|^plaza|^sign/.test(p.tag || "")) continue;
      if (p.tag === "gate-pillar" && Math.hypot(p.x - g.x, p.z - g.z) < 2) continue;
      const r = p.type === "disc" ? p.r : Math.hypot(p.w, p.d) / 2;
      assert.ok(Math.hypot(p.x - sg.x, p.z - sg.z) - r - 0.54 >= 0.6 || Math.abs(p.y - sg.y) > 8, `${g.id}: too close to ${p.tag}`);
    }
  });
});

test("T137f hub signs: the 5 scripts exist, the first line is the spoke's name, the second says what waits inside, and they pass the story checker", () => {
  const cast = parseCast(readFileSync(new URL("../public/story/cast.txt", import.meta.url), "utf8"));
  hub.hub.signs.forEach((sg, i) => {
    assert.equal(sg.script, `candy-hub-sign-${i + 1}`);
    const text = readFileSync(new URL(`../public/story/${sg.script}.txt`, import.meta.url), "utf8");
    assert.ok(/^\[scene forest_scene01\]/m.test(text), `${sg.script}: dummy scene line`);
    const lines = text.split("\n").filter((l) => /^narrator:/.test(l));
    assert.equal(lines.length, 2, sg.script);
    for (const l of lines) assert.ok(l.length - "narrator: ".length < 140, `${sg.script}: ${l.length} characters`);
    assert.ok(lines[0].includes(SPOKES[i].name), `${sg.script}: names ${SPOKES[i].name}`);
    const res = parseScript(text, cast.cast);
    assert.deepEqual(res.errors, [], sg.script);
  });
  assert.ok(/sky|langit|awan/i.test(readFileSync(new URL("../public/story/candy-hub-sign-5.txt", import.meta.url), "utf8")), "S5 says it leads up high");
});

test("T137f hub signs: the name board quad (uv inside the atlas cell of its spoke), no writing bars on a named sign, small triangle count", async () => {
  await loadMikoyEnv();
  const { signNameGeometry, nameUV, dessertSignGeometry, NAME_ATLAS } = await import("../src/world/signs.js");
  const ng = signNameGeometry(hub.hub.signs);
  assert.equal(ng.tris, 10);
  assert.ok(ng.positions.every(Number.isFinite) && ng.uvs.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  const cells = new Set();
  for (let s = 0; s < 5; s++) {
    const t = nameUV(s + 1);
    for (let k = 0; k < 4; k++) { const u = ng.uvs[(s * 4 + k) * 2]; assert.ok(u >= t.u0 - 1e-9 && u <= t.u1 + 1e-9, `sign ${s + 1} u`); }
    cells.add(`${t.u0},${t.v0}`);
    assert.ok(t.u1 <= 1 && t.v1 <= 1);
  }
  assert.equal(cells.size, 5, "5 different atlas cells");
  assert.ok(NAME_ATLAS.cols * NAME_ATLAS.rows >= 5);
  const named = dessertSignGeometry(hub.hub.signs.slice(0, 1)), plain = dessertSignGeometry([{ ...hub.hub.signs[0], name: "" }]);
  assert.ok(plain.tris > named.tris, `the three writing bars are left out of a named sign (${plain.tris} vs ${named.tris})`);
});

// ---- T147: one extra checkpoint per spoke, right after its hardest challenge ----
import { gemsBeforeCheckpoint } from "../src/logic/gems.js";
const T147_NEW = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 2 }; // the index of the new checkpoint in each spoke (S5: CP5-A, CP5-B, CP5-C, CP BOSS)
test("T147: every spoke has its extra checkpoint on a flat static pad (a checkpointPad section), the checkpoints lie in walking order, each Stages-panel jump pre-collects more drops than the one before", () => {
  for (const sp of SPOKES) {
    const j = spokeJson(sp.n), a = assembleStage(j), rail = a.rail.map((p) => [p.x, p.y || 0, p.z]);
    const pads = j.sections.filter((s) => s.type === "checkpointPad");
    assert.equal(pads.length, sp.n === 5 ? 3 : 2, `${sp.id}: one more checkpoint pad`);
    const d = a.checkpoints.map((c) => closestOnRail(rail, c).t);
    for (let i = 1; i < d.length; i++) assert.ok(d[i] > d[i - 1] + 20, `${sp.id}: checkpoint ${i} ${d[i].toFixed(1)} m comes after checkpoint ${i - 1} (${d[i - 1].toFixed(1)} m)`);
    const cp = a.checkpoints[T147_NEW[sp.n]];
    assert.ok(!cp.boss, `${sp.id}: the new one is a pad checkpoint`);
    // static: the world without movers holds her at the checkpoint, and no mover (raft, crumble tile, span, plank, lift, pad) is under it
    const world = createWorld({ player: cfg.player, pieces: a.pieces.filter((p) => !p.catch), movers: [] });
    assert.ok(Math.abs(world.groundHeight(cp.x, cp.z, cp.y + 1) - cp.y) < 0.01, `${sp.id}: static ground at the new checkpoint`);
    for (const m of a.movers || []) for (const q of [m.from, m.to]) assert.ok(Math.hypot(q.x - cp.x, q.z - cp.z) > 4, `${sp.id}: no mover at the new checkpoint`);
    for (const w of a.wind || []) assert.ok(Math.hypot(w.x - cp.x, w.z - cp.z) > 10, `${sp.id}: not on a wind deck`);
    const pre = a.checkpoints.map((c) => gemsBeforeCheckpoint(a.gems, rail, c).length);
    for (let i = 1; i < pre.length; i++) assert.ok(pre[i] >= pre[i - 1], `${sp.id}: drops before checkpoint ${i} (${pre[i]}) >= before ${i - 1} (${pre[i - 1]})`);
    assert.ok(pre[T147_NEW[sp.n]] > pre[T147_NEW[sp.n] - 1], `${sp.id}: the drops along the hardest challenge count as collected from the new checkpoint`);
  }
});

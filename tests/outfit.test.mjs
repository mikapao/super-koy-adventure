// T123: Mikoy's outfit rule (src/logic/outfit.js) and the outfit swap on the model (src/actors/mikoy.js setOutfit).
// Run: node --test tests/outfit.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { outfitFor, outfitOverride, snowCompleted, OUTFITS } from "../src/logic/outfit.js";
import { createProgress, completeStage, resetVillageQuests, getVillageQuests, unlockAll, saveVillageQuests } from "../src/logic/progress.js";
import { startQuests } from "../src/logic/quests.js";
import { makeMikoy } from "./babylon-node.mjs";

const mem = () => { const d = {}; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } }; };
const fresh = () => createProgress(mem());

test("OUTFITS lists dress and winter", () => {
  assert.deepEqual([...OUTFITS], ["dress", "winter"]);
});

test("forest, candy and unknown stages: dress", () => {
  const p = fresh();
  startQuests(getVillageQuests(p));
  for (const id of ["forest", "candy", "m2a-test", "", undefined, null]) assert.equal(outfitFor(p, id), "dress", String(id));
});

test("village before the elder's first talk: dress; after the quests start: winter", () => {
  const p = fresh();
  assert.equal(outfitFor(p, "village"), "dress");
  assert.ok(startQuests(getVillageQuests(p)));
  assert.equal(outfitFor(p, "village"), "winter");
});

test("village quests reset: dress again", () => {
  const p = fresh();
  startQuests(getVillageQuests(p));
  resetVillageQuests(p);
  assert.equal(outfitFor(p, "village"), "dress");
});

test("Snow Mountain: winter (even before the village quests)", () => {
  assert.equal(outfitFor(fresh(), "snow"), "winter");
});

test("after Snow Mountain is completed: Snow Mountain still winter, other stages dress (owner 2026-12-16)", () => {
  const p = fresh();
  completeStage(p, "forest");
  assert.equal(snowCompleted(p), false);
  completeStage(p, "snow");
  assert.equal(snowCompleted(p), true);
  assert.equal(outfitFor(p, "snow"), "winter");
  for (const id of ["village", "candy", "forest"]) assert.equal(outfitFor(p, id), "dress", id);
  startQuests(getVillageQuests(p)); // a new village visit: the elder hands out the jacket again
  assert.equal(outfitFor(p, "village"), "winter");
});

test("the rule survives a reload (saved progress)", () => {
  const s = mem();
  const p = createProgress(s);
  startQuests(getVillageQuests(p));
  completeStage(p, "forest"); // saves (quests included)
  assert.equal(outfitFor(createProgress(s), "village"), "winter");
  completeStage(p, "snow");
  assert.equal(outfitFor(createProgress(s), "snow"), "winter");
});

test("bad progress objects never throw: dress (snow: winter)", () => {
  for (const p of [null, undefined, {}, { unlocked: "x" }, { villageQuests: null }, { villageQuests: { stage: 5 } }]) {
    assert.equal(outfitFor(p, "village"), "dress");
    assert.equal(outfitFor(p, "forest"), "dress");
    assert.equal(outfitFor(p, "snow"), "winter");
  }
});

test("outfitOverride reads ?outfit=dress|winter only", () => {
  assert.equal(outfitOverride("?outfit=winter"), "winter");
  assert.equal(outfitOverride("?stage=village&outfit=dress"), "dress");
  assert.equal(outfitOverride("?outfit=coat"), null);
  assert.equal(outfitOverride(""), null);
  assert.equal(outfitOverride(undefined), null);
});

// ---- the model ----

const enabledNames = (mikoy) => mikoy.meshes.filter((m) => m.isEnabled()).map((m) => m.name);

test("createMikoy starts in the dress; opts.outfit = winter starts in the jacket", async () => {
  const a = await makeMikoy();
  assert.equal(a.mikoy.outfit(), "dress");
  assert.ok(enabledNames(a.mikoy).includes("mikoy-bodyCloth"));
  assert.ok(!enabledNames(a.mikoy).includes("mikoy-jacket"));
  const b = await makeMikoy({ outfit: "winter" });
  assert.equal(b.mikoy.outfit(), "winter");
  assert.ok(enabledNames(b.mikoy).includes("mikoy-jacket"));
  assert.ok(!enabledNames(b.mikoy).includes("mikoy-bodyCloth"));
  assert.ok(!enabledNames(b.mikoy).includes("mikoy-cape"), "the cape is hidden in the jacket");
});

test("setOutfit toggles meshes only: same mesh list, same materials, unknown names ignored", async () => {
  const { mikoy } = await makeMikoy();
  const list = mikoy.meshes.slice();
  const mats = new Set(list.map((m) => m.material));
  assert.equal(mats.size, 4);
  assert.equal(mikoy.setOutfit("winter"), "winter");
  assert.deepEqual(mikoy.meshes, list);
  assert.equal(mikoy.setOutfit("coat"), "winter");
  assert.equal(mikoy.outfit(), "winter");
  assert.equal(mikoy.setOutfit("dress"), "dress");
  assert.equal(new Set(mikoy.meshes.map((m) => m.material)).size, 4);
  // head, legs, hands, wand are shared: enabled in both
  for (const o of ["dress", "winter"]) {
    mikoy.setOutfit(o);
    const on = enabledNames(mikoy);
    for (const n of ["mikoy-headSkin", "mikoy-hairBack", "mikoy-leg", "mikoy-hand", "mikoy-wandStar"]) assert.ok(on.includes(n), `${n} off in ${o}`);
  }
});

test("winter jacket: feet stay on the ground in every state", async () => {
  for (const s of ["idle", "run", "sprint", "jump", "fall", "shoot", "hurt", "sit"]) {
    const env = await makeMikoy({ outfit: "winter" });
    env.mikoy.setState(s);
    for (let i = 0; i < 60; i++) env.mikoy.update(1 / 60, 0.8);
    env.mikoy.root.computeWorldMatrix(true);
    let minY = Infinity;
    for (const m of env.mikoy.meshes) {
      if (!m.isEnabled()) continue;
      m.computeWorldMatrix(true);
      const pos = m.getVerticesData(env.VertexBuffer.PositionKind), W = m.getWorldMatrix();
      for (let i = 0; i < pos.length; i += 3) minY = Math.min(minY, env.Vector3.TransformCoordinates(new env.Vector3(pos[i], pos[i + 1], pos[i + 2]), W).y);
    }
    assert.ok(Number.isFinite(minY) && minY >= -0.01 - (s === "sit" ? 0.2 : 0), `${s}: lowest y ${minY}`);
  }
});

test("Unlock all (every stage unlocked) does not count as Snow Mountain completed (owner bug 2026-12-12)", () => {
  const s = mem();
  const p = createProgress(s);
  unlockAll(p);
  startQuests(getVillageQuests(p));
  saveVillageQuests(p);
  assert.equal(snowCompleted(p), false);
  assert.equal(outfitFor(p, "village"), "winter");
  assert.equal(outfitFor(createProgress(s), "village"), "winter");
  completeStage(p, "snow");
  assert.equal(outfitFor(createProgress(s), "snow"), "winter"); // owner 2026-12-16: Snow Mountain always in the jacket
});

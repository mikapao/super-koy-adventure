// T126: finishing a quest plays the giver's thanks at once (logic/quests.js stepQuest / thanksTalk). Pure (no Babylon, no DOM).
// Run: node --test tests/t126-quest-thanks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { QUEST_IDS, QUEST_DEFS, createQuests, startQuests, acceptQuest, addProgress, completeQuest, thankQuest, routeTalk, stepQuest, thanksTalk, validateQuests } from "../src/logic/quests.js";

const active = () => { const q = createQuests(); startQuests(q); for (const id of QUEST_IDS) acceptQuest(q, id); return q; };

test("each quest: the step that fills the counter (wood 5th bundle, fish 3rd, maths 5th, cook 3rd round) returns the giver's thanks", () => {
  for (const id of QUEST_IDS) {
    const q = active(), goal = QUEST_DEFS[id].goal, { type, copy } = QUEST_DEFS[id].giver;
    for (let i = 1; i < goal; i++) {
      const r = stepQuest(q, id, 1);
      assert.deepEqual(r, { count: i, filled: false, thanks: null }, `${id} step ${i}`);
    }
    const r = stepQuest(q, id, 1);
    assert.equal(r.count, goal);
    assert.equal(r.filled, true);
    assert.equal(q.quests[id].state, "done");
    assert.deepEqual(r.thanks, { kind: "giver-done", script: `village-${type}-quest-done`, quest: id, after: "thank", giver: { type, copy } });
    assert.deepEqual(r.thanks, { ...routeTalk(q, type, copy), giver: { type, copy } }, "same talk as walking back to the giver");
  }
});

test("after the counter is full, more steps do not fill again; thanking ticks it", () => {
  const q = active();
  for (let i = 0; i < 5; i++) stepQuest(q, "wood", 1);
  assert.deepEqual(stepQuest(q, "wood", 1), { count: 5, filled: false, thanks: null });
  assert.equal(thankQuest(q, "wood"), true);
  assert.equal(q.quests.wood.state, "thanked");
  assert.equal(thanksTalk(q, "wood"), null);
});

test("no thanks for steps that do not count (offered, locked, bad n)", () => {
  const q = createQuests();
  assert.deepEqual(stepQuest(q, "fish", 1), { count: 0, filled: false, thanks: null }, "locked");
  startQuests(q);
  assert.deepEqual(stepQuest(q, "fish", 3), { count: 0, filled: false, thanks: null }, "offered (not explained yet)");
  acceptQuest(q, "fish");
  assert.deepEqual(stepQuest(q, "fish", 0), { count: 0, filled: false, thanks: null });
  assert.equal(stepQuest(q, "fish", 3).filled, true, "a step of 3 fills a goal of 3");
  assert.deepEqual(stepQuest(q, "nope", 1), { count: 0, filled: false, thanks: null });
});

test("old save stuck in done: not filled again by a step, the giver's talk still thanks it (fallback route)", () => {
  const q = validateQuests({ stage: "questsActive", quests: { wood: { state: "done", count: 5 }, fish: { state: "active", count: 1 }, maths: { state: "offered", count: 0 }, cook: { state: "active", count: 0 } } });
  assert.deepEqual(stepQuest(q, "wood", 1), { count: 5, filled: false, thanks: null });
  const r = routeTalk(q, "adult_man", 1);
  assert.equal(r.kind, "giver-done");
  assert.equal(r.after, "thank");
  assert.equal(thanksTalk(q, "wood").kind, "giver-done");
});

test("the last of the four thanked -> allDone (the elder's gate talk unchanged)", () => {
  const q = active();
  for (const id of QUEST_IDS) {
    let r; for (let i = 0; i < QUEST_DEFS[id].goal; i++) r = stepQuest(q, id, 1);
    assert.equal(r.filled, true);
    thankQuest(q, id);
  }
  assert.equal(q.stage, "allDone");
  assert.equal(routeTalk(q, "elder_man", 1).kind, "elder-done");
  assert.equal(thanksTalk(q, "wood"), null);
});

test("addProgress keeps its old contract (returns the count; done when full)", () => {
  const q = active();
  assert.equal(addProgress(q, "cook", 2), 2);
  assert.equal(addProgress(q, "cook", 5), 3);
  assert.equal(q.quests.cook.state, "done");
  assert.equal(completeQuest(q, "cook"), false);
});

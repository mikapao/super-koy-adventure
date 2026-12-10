// T100: the village quests: state machine, save / load / validation, talk routing, quest list rows. Pure (no Babylon, no DOM).
// Run: node --test tests/quests.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUEST_IDS, QUEST_DEFS, createQuests, validateQuests, startQuests, acceptQuest, addProgress, completeQuest, thankQuest, openGate, isGateOpen,
  questOfGiver, routeTalk, questRows, showsList,
} from "../src/logic/quests.js";
import { STORAGE_KEY, createProgress, getVillageQuests, saveVillageQuests, resetVillageQuests, completeStage } from "../src/logic/progress.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}
const thankAll = (q) => { for (const id of QUEST_IDS) { acceptQuest(q, id); completeQuest(q, id); thankQuest(q, id); } };

test("goals: wood 5, fish 3, maths 5, cook 3 (rounds); givers adult_man, elder_woman, child, adult_woman (copy 1)", () => {
  assert.deepEqual(QUEST_IDS.map((id) => QUEST_DEFS[id].goal), [5, 3, 5, 3]);
  assert.deepEqual(QUEST_IDS.map((id) => QUEST_DEFS[id].giver.type), ["adult_man", "elder_woman", "child", "adult_woman"]);
  assert.equal(questOfGiver("adult_man", 1), "wood");
  assert.equal(questOfGiver("adult_man", 2), null);
  assert.equal(questOfGiver("elder_man", 1), null);
});

test("fresh state: notStarted, all locked, list hidden", () => {
  const q = createQuests();
  assert.equal(q.stage, "notStarted");
  for (const id of QUEST_IDS) assert.deepEqual(q.quests[id], { state: "locked", count: 0 });
  assert.equal(showsList(q), false);
});

test("state machine: start -> offered -> accept -> active -> progress -> done -> thanked; all thanked -> allDone -> gateOpen", () => {
  const q = createQuests();
  assert.equal(addProgress(q, "wood", 1), 0, "no progress before the elder");
  assert.equal(startQuests(q), true);
  assert.equal(startQuests(q), false, "only once");
  assert.equal(q.stage, "questsActive");
  assert.ok(QUEST_IDS.every((id) => q.quests[id].state === "offered"));
  assert.equal(addProgress(q, "wood", 1), 0, "an offered quest does not count yet");
  assert.equal(acceptQuest(q, "wood"), true);
  assert.equal(acceptQuest(q, "wood"), false);
  for (let i = 1; i <= 4; i++) assert.equal(addProgress(q, "wood"), i);
  assert.equal(q.quests.wood.state, "active");
  assert.equal(addProgress(q, "wood"), 5);
  assert.equal(q.quests.wood.state, "done");
  assert.equal(addProgress(q, "wood"), 5, "never above the goal");
  assert.equal(thankQuest(q, "fish"), false, "cannot thank before done");
  assert.equal(thankQuest(q, "wood"), true);
  assert.equal(q.quests.wood.state, "thanked");
  assert.equal(q.stage, "questsActive");
  assert.equal(openGate(q), false, "gate stays shut until all four are thanked");
  for (const id of ["fish", "maths", "cook"]) { acceptQuest(q, id); completeQuest(q, id); thankQuest(q, id); }
  assert.equal(q.stage, "allDone");
  assert.equal(isGateOpen(q), false);
  assert.equal(openGate(q), true);
  assert.equal(q.stage, "gateOpen");
  assert.equal(isGateOpen(q), true);
  assert.equal(openGate(q), false);
});

test("completeQuest (dev): from offered or active to a full counter; not before the elder", () => {
  const q = createQuests();
  assert.equal(completeQuest(q, "fish"), false);
  startQuests(q);
  assert.equal(completeQuest(q, "fish"), true);
  assert.deepEqual(q.quests.fish, { state: "done", count: 3 });
  assert.equal(completeQuest(q, "fish"), false);
  acceptQuest(q, "cook"); addProgress(q, "cook", 2);
  assert.equal(completeQuest(q, "cook"), true);
  assert.equal(q.quests.cook.count, 3);
});

test("validateQuests: junk -> notStarted; repairs counts, states and the stage", () => {
  for (const bad of [null, undefined, 5, "x", [], {}, { stage: "nope" }, { stage: "notStarted", quests: { wood: { state: "done", count: 5 } } }]) assert.deepEqual(validateQuests(bad), createQuests());
  const v = validateQuests({ stage: "questsActive", quests: { wood: { state: "active", count: 99 }, fish: { state: "weird", count: -3 }, maths: { state: "done", count: 1 }, cook: { state: "active", count: 2.5 } } });
  assert.equal(v.stage, "questsActive");
  assert.deepEqual(v.quests.wood, { state: "done", count: 5 }, "a full counter is done");
  assert.deepEqual(v.quests.fish, { state: "offered", count: 0 });
  assert.deepEqual(v.quests.maths, { state: "done", count: 5 });
  assert.deepEqual(v.quests.cook, { state: "active", count: 0 });
  // T105: a save from before the rounds (no v) counted pairs: 6 pairs -> 1 round, fewer -> 0; a v2 save keeps its rounds
  const old = (cook) => validateQuests({ stage: "questsActive", quests: { cook } }).quests.cook;
  assert.deepEqual(old({ state: "active", count: 6 }), { state: "active", count: 1 });
  assert.deepEqual(old({ state: "active", count: 4 }), { state: "active", count: 0 });
  assert.deepEqual(old({ state: "done", count: 6 }), { state: "done", count: 3 });
  assert.deepEqual(validateQuests({ v: 2, stage: "questsActive", quests: { cook: { state: "active", count: 2 } } }).quests.cook, { state: "active", count: 2 });
  assert.equal(createQuests().v, 2);
  // a gate that is "open" without four thanks is downgraded; four thanks with a stage of questsActive become allDone
  const open = { stage: "gateOpen", quests: { wood: { state: "thanked", count: 5 } } };
  assert.equal(validateQuests(open).stage, "questsActive");
  const all = createQuests(); startQuests(all); thankAll(all);
  assert.equal(validateQuests({ ...all, stage: "questsActive" }).stage, "allDone");
  assert.equal(validateQuests({ ...all, stage: "gateOpen" }).stage, "gateOpen");
  const locked = validateQuests({ stage: "questsActive", quests: { wood: { state: "locked", count: 0 } } });
  assert.equal(locked.quests.wood.state, "offered", "nothing is locked while the stage runs");
});

test("save / load: stored in the progress save, old saves are notStarted, bad data ignored", () => {
  const s = fakeStorage();
  const p = createProgress(s);
  assert.equal(getVillageQuests(p).stage, "notStarted");
  completeStage(p, "forest");
  assert.equal("villageQuests" in JSON.parse(s.map.get(STORAGE_KEY)), false, "a normal save has no quest entry");
  const q = getVillageQuests(p);
  startQuests(q); acceptQuest(q, "wood"); addProgress(q, "wood", 2);
  saveVillageQuests(p);
  const back = createProgress(s);
  assert.equal(back.villageQuests.stage, "questsActive");
  assert.deepEqual(back.villageQuests.quests.wood, { state: "active", count: 2 });
  assert.equal(back.villageQuests.quests.fish.state, "offered");
  assert.deepEqual(back.unlocked, p.unlocked, "the other progress is untouched");
  resetVillageQuests(back);
  assert.equal(createProgress(s).villageQuests.stage, "notStarted");
  assert.equal("villageQuests" in JSON.parse(s.map.get(STORAGE_KEY)), false);
  assert.equal(createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"], villageQuests: { stage: 7 } }) })).villageQuests.stage, "notStarted");
  assert.equal(createProgress(fakeStorage({ [STORAGE_KEY]: "{broken" })).villageQuests.stage, "notStarted");
  assert.equal(createProgress(null).villageQuests.stage, "notStarted");
});

test("routeTalk: the elder (first talk, reminder, all done, afterwards)", () => {
  const q = createQuests();
  assert.deepEqual(routeTalk(q, "elder_man", 1, "village-elder_man"), { kind: "elder-first", script: "village-elder-quest", after: "start" });
  startQuests(q);
  assert.equal(routeTalk(q, "elder_man", 1, "village-elder_man").kind, "elder-reminder");
  assert.equal(routeTalk(q, "elder_man", 1).script, "village-elder_man-quest-progress");
  thankAll(q);
  assert.deepEqual(routeTalk(q, "elder_man", 1, "village-elder_man"), { kind: "elder-done", script: "village-elder-done", after: "openGate" });
  openGate(q);
  assert.deepEqual(routeTalk(q, "elder_man", 1, "village-elder_man"), { kind: "normal", script: "village-elder_man", after: null });
});

test("routeTalk: quest givers offer / progress / done / back to everyday lines; other villagers always everyday", () => {
  const q = createQuests();
  assert.equal(routeTalk(q, "adult_man", 1, "village-adult_man").kind, "normal", "before the elder: everyday lines");
  startQuests(q);
  assert.deepEqual(routeTalk(q, "adult_man", 1, "village-adult_man"), { kind: "giver-offer", script: "village-adult_man-quest-offer", quest: "wood", after: "accept" });
  acceptQuest(q, "wood");
  assert.deepEqual(routeTalk(q, "adult_man", 1, "village-adult_man"), { kind: "giver-progress", script: "village-adult_man-quest-progress", quest: "wood", after: null });
  completeQuest(q, "wood");
  assert.deepEqual(routeTalk(q, "adult_man", 1, "village-adult_man"), { kind: "giver-done", script: "village-adult_man-quest-done", quest: "wood", after: "thank" });
  thankQuest(q, "wood");
  assert.deepEqual(routeTalk(q, "adult_man", 1, "village-adult_man"), { kind: "normal", script: "village-adult_man", after: null });
  assert.equal(routeTalk(q, "elder_woman", 1, "village-elder_woman").script, "village-elder_woman-quest-offer");
  assert.equal(routeTalk(q, "child", 1, "village-child").script, "village-child-quest-offer");
  assert.equal(routeTalk(q, "adult_woman", 1, "village-adult_woman").script, "village-adult_woman-quest-offer");
  for (const [type, copy, script] of [["adult_man", 2, "village-adult_man-2"], ["child", 2, "village-child-2"], ["child", 4, "village-child-4"], ["adult_woman", 3, "village-adult_woman-3"], ["elder_woman", 2, "village-elder_woman-2"]]) {
    assert.deepEqual(routeTalk(q, type, copy, script), { kind: "normal", script, after: null }, `${type} #${copy}`);
  }
});

test("questRows: name + counter, tick when thanked, shown after the elder", () => {
  const q = createQuests();
  startQuests(q);
  assert.equal(showsList(q), true);
  assert.deepEqual(questRows(q).map((r) => r.text), ["Kayu 0/5", "Ikan 0/3", "Hitung 0/5", "Masak 0/3"]);
  acceptQuest(q, "wood"); addProgress(q, "wood", 2);
  assert.equal(questRows(q)[0].text, "Kayu 2/5");
  completeQuest(q, "fish");
  assert.equal(questRows(q)[1].text, "Ikan 3/3");
  assert.equal(questRows(q)[1].done, false);
  thankQuest(q, "fish");
  assert.deepEqual([questRows(q)[1].text, questRows(q)[1].done], ["Ikan", true]);
  assert.ok(questRows(q).every((r) => r.icon && r.id));
});

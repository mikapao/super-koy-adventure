// T104: the cooking memory card game logic and its quest counter. Run: node --test tests/memory-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { PAIRS, INGREDIENTS, ROUNDS, SETS, setOfRound, createMemory, flipCard, hideMismatch, isDone, moveCursor } from "../src/logic/memoryCards.js";
import { createQuests, startQuests, acceptQuest, addProgress, thankQuest, validateQuests, routeTalk } from "../src/logic/quests.js";

const where = (run, kind) => run.cards.map((c, i) => (c.kind === kind ? i : -1)).filter((i) => i >= 0);

test("deal: 12 cards = 6 pairs, all face down, seeded", () => {
  const a = createMemory({ seed: 7 }), b = createMemory({ seed: 7 }), c = createMemory({ seed: 8 });
  assert.equal(a.cards.length, 12);
  assert.equal(INGREDIENTS.length, PAIRS);
  for (let k = 0; k < PAIRS; k++) assert.equal(where(a, k).length, 2);
  assert.ok(a.cards.every((x) => x.state === "down"));
  assert.deepEqual(a.cards.map((x) => x.kind), b.cards.map((x) => x.kind));
  assert.notDeepEqual(a.cards.map((x) => x.kind), c.cards.map((x) => x.kind));
});

test("flip two: match stays open and counts, mismatch flips back, no third flip", () => {
  const run = createMemory({ seed: 3 });
  const [p, q] = where(run, 0), other = where(run, 1)[0];
  assert.equal(flipCard(run, p).result, "flip");
  assert.equal(flipCard(run, p).result, "none"); // the same card again
  assert.equal(flipCard(run, other).result, "mismatch");
  assert.equal(flipCard(run, q).result, "none"); // two are open: no third flip
  assert.equal(run.found, 0);
  assert.equal(hideMismatch(run), true);
  assert.ok(run.cards.every((x) => x.state === "down"));
  assert.equal(flipCard(run, p).result, "flip");
  assert.equal(flipCard(run, q).result, "match");
  assert.equal(run.found, 1);
  assert.equal(run.cards[p].state, "matched");
  assert.equal(flipCard(run, p).result, "none"); // matched cards stay
  assert.equal(flipCard(run, 99).result, "none");
});

test("finding all 6 pairs finishes the game", () => {
  const run = createMemory({ seed: 11 });
  for (let k = 0; k < PAIRS; k++) { const [a, b] = where(run, k); flipCard(run, a); assert.equal(flipCard(run, b).result, "match"); }
  assert.equal(isDone(run), true);
  assert.equal(run.found, 6);
});

test("resume: the found pairs start open, the rest down; found is clamped", () => {
  const run = createMemory({ seed: 5, found: 2 });
  assert.equal(run.found, 2);
  assert.equal(run.cards.filter((x) => x.state === "matched").length, 4);
  assert.equal(run.cards.filter((x) => x.state === "down").length, 8);
  const [a, b] = where(run, 5); flipCard(run, a); flipCard(run, b);
  assert.equal(run.found, 3);
  assert.equal(createMemory({ found: 9 }).found, 6);
  assert.equal(createMemory({ found: -1 }).found, 0);
  assert.equal(isDone(createMemory({ found: 6 })), true);
});

test("cursor stays in the grid (4 and 3 columns)", () => {
  assert.equal(moveCursor(0, "left", 4), 0);
  assert.equal(moveCursor(3, "right", 4), 3);
  assert.equal(moveCursor(0, "down", 4), 4);
  assert.equal(moveCursor(10, "down", 4), 10);
  assert.equal(moveCursor(0, "up", 3), 0);
  assert.equal(moveCursor(9, "down", 3), 9); // last row of 3 columns (4 rows): stays
  assert.equal(moveCursor(4, "right", 3), 5);
});

test("3 rounds: each round has its own set of 6 different ingredients and a fresh deal", () => {
  assert.equal(ROUNDS, 3);
  assert.equal(SETS.length, 3);
  const seen = new Set();
  for (const set of SETS) { assert.equal(set.items.length, PAIRS); for (const it of set.items) { assert.ok(!seen.has(it.id)); seen.add(it.id); } }
  assert.equal(setOfRound(0), SETS[0]); assert.equal(setOfRound(2), SETS[2]); assert.equal(setOfRound(9), SETS[2]); assert.equal(setOfRound(-1), SETS[0]);
  assert.equal(createMemory({ seed: 1, round: 2 }).round, 2);
  assert.equal(createMemory({ seed: 1 }).round, 0);
  assert.notDeepEqual(createMemory({ seed: 1 }).cards.map((c) => c.kind), createMemory({ seed: 2 }).cards.map((c) => c.kind));
});

test("cook quest counter counts ROUNDS: 3 rounds = done, thanked after", () => {
  const q = createQuests(); startQuests(q);
  assert.equal(routeTalk(q, "adult_woman", 1).kind, "giver-offer");
  acceptQuest(q, "cook");
  assert.equal(routeTalk(q, "adult_woman", 1).kind, "giver-progress");
  addProgress(q, "cook", 1);
  const back = validateQuests(JSON.parse(JSON.stringify(q)));
  assert.equal(back.quests.cook.count, 1);
  assert.equal(back.quests.cook.state, "active");
  assert.equal(createMemory({ found: 0, round: back.quests.cook.count }).round, 1, "the next round after the saved ones");
  addProgress(q, "cook", 1);
  assert.equal(q.quests.cook.state, "active");
  addProgress(q, "cook", 1);
  assert.equal(q.quests.cook.state, "done");
  assert.equal(routeTalk(q, "adult_woman", 1).kind, "giver-done");
  assert.equal(thankQuest(q, "cook"), true);
});

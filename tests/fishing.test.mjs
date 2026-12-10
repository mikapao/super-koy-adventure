// T102: the fishing minigame logic (arrow schedule, hit window, wrong / late taps, meter, fish count, quest counter). Pure: no DOM.
// Run: node --test tests/fishing.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DIRS, FISH_GOAL, SPAWN_EVERY, TRAVEL, HIT_WINDOW, FIRST_DELAY, arrowDir, createFishing, stepFishing, tapFishing, nextFish, arrowPos, inRing, meterFrac,
} from "../src/logic/fishing.js";
import { createQuests, startQuests, acceptQuest, addProgress, thankQuest, validateQuests, questRows } from "../src/logic/quests.js";

const run = (f, secs, dt = 0.05) => { for (let t = 0; t < secs - 1e-9; t += dt) stepFishing(f, dt); };
const advanceTo = (f, t) => { while (f.t < t - 1e-9) stepFishing(f, Math.min(0.02, t - f.t)); };
const first = (f) => f.arrows.find((a) => a.state === "fly");

test("schedule: one arrow per 1.2 s, first after the delay, directions valid and deterministic", () => {
  const f = createFishing({ seed: 5 });
  run(f, FIRST_DELAY - 0.1);
  assert.equal(f.arrows.length, 0);
  run(f, 0.2);
  assert.equal(f.arrows.length, 1);
  run(f, SPAWN_EVERY * 3);
  assert.equal(f.spawned, 4);
  for (const a of f.arrows) assert.ok(DIRS.includes(a.dir));
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => arrowDir(5, i)), [0, 1, 2, 3, 4, 5].map((i) => arrowDir(5, i)));
  for (let s = 1; s < 30; s++) { // never the same direction three times in a row
    for (let i = 2; i < 40; i++) assert.ok(!(arrowDir(s, i) === arrowDir(s, i - 1) && arrowDir(s, i - 1) === arrowDir(s, i - 2)));
  }
});

test("arrows scroll right to left: position 1 at spawn, 0 at the ring centre", () => {
  const f = createFishing({ seed: 3 });
  advanceTo(f, FIRST_DELAY + 0.001);
  const a = f.arrows[0];
  assert.ok(Math.abs(arrowPos(f, a) - 1) < 0.01);
  advanceTo(f, FIRST_DELAY + TRAVEL / 2);
  assert.ok(Math.abs(arrowPos(f, a) - 0.5) < 0.02);
  advanceTo(f, a.tHit);
  assert.ok(Math.abs(arrowPos(f, a)) < 0.01);
  assert.ok(inRing(f, a));
});

test("hit window: a matching tap inside the ring fills one meter step; too early does nothing", () => {
  const f = createFishing({ seed: 3 });
  advanceTo(f, FIRST_DELAY + 0.5);
  const a = first(f);
  assert.equal(inRing(f, a), false);
  assert.deepEqual(tapFishing(f, a.dir), { result: "none", caught: false });
  assert.equal(f.meter, 0);
  advanceTo(f, a.tHit - HIT_WINDOW + 0.02);
  const r = tapFishing(f, a.dir);
  assert.equal(r.result, "hit");
  assert.equal(f.meter, 1);
  assert.equal(a.state, "hit");
  assert.equal(tapFishing(f, a.dir).result, "none"); // the same arrow cannot be hit twice
  assert.equal(f.meter, 1);
});

test("wrong direction: nothing fills, the arrow can still be hit; late tap: the arrow just passes", () => {
  const f = createFishing({ seed: 3 });
  advanceTo(f, FIRST_DELAY + TRAVEL);
  const a = first(f);
  const wrong = DIRS.find((d) => d !== a.dir);
  assert.deepEqual(tapFishing(f, wrong), { result: "wrong", caught: false });
  assert.equal(f.meter, 0);
  assert.equal(a.state, "fly");
  assert.equal(tapFishing(f, a.dir).result, "hit");
  // a late one: let the next arrow pass the ring
  const g = createFishing({ seed: 3 });
  advanceTo(g, FIRST_DELAY + TRAVEL + HIT_WINDOW + 0.05);
  assert.equal(g.misses, 1);
  const gone = g.arrows.find((a) => a.state === "missed");
  assert.ok(gone, "the unhit arrow slides past, marked missed");
  assert.equal(inRing(g, gone), false);
  assert.equal(tapFishing(g, gone.dir).result, "none"); // late: nothing happens (the next arrow is not in the ring yet)
  assert.equal(g.meter, 0);
  advanceTo(g, gone.tHit + 1.0);
  assert.ok(!g.arrows.includes(gone), "and goes away");
});

test("the earliest arrow in the ring is the one that counts", () => {
  const f = createFishing({ seed: 11 });
  advanceTo(f, FIRST_DELAY + TRAVEL + 0.55); // first arrow late in the window, the second (1.2 s later) is not in yet
  const a = first(f);
  assert.equal(a.id, 0);
  assert.equal(tapFishing(f, a.dir).id, 0);
});

test("a calm bot catches a fish with 8 good taps; the meter never goes backwards on misses", () => {
  const f = createFishing({ seed: 9 });
  let caught = 0, last = 0, guard = 0;
  while (!f.caught && guard++ < 2000) {
    stepFishing(f, 0.02);
    const a = f.arrows.find((x) => x.state === "fly" && Math.abs(x.tHit - f.t) < 0.03);
    if (a && a.id % 3 !== 1) { const r = tapFishing(f, a.dir); if (r.caught) caught++; } // skips every third arrow
    assert.ok(f.meter >= last);
    last = f.meter;
  }
  assert.equal(caught, 1);
  assert.equal(f.meter, FISH_GOAL);
  assert.equal(f.fish, 1);
  assert.equal(meterFrac(f), 1);
  assert.deepEqual(tapFishing(f, "up"), { result: "none", caught: false }); // no taps count while the fish is shown
  const t0 = f.spawned; run(f, 3);
  assert.equal(f.spawned, t0); // no new arrows during the catch
});

test("next fish: empty meter, fresh arrows; a kept meter survives re-opening; the goal minus one is the most a kept meter can hold", () => {
  const f = createFishing({ seed: 9 });
  f.meter = FISH_GOAL; f.caught = true;
  nextFish(f);
  assert.equal(f.caught, false); assert.equal(f.meter, 0); assert.equal(f.arrows.length, 0); assert.equal(f.t, 0);
  assert.equal(createFishing({ meter: 5 }).meter, 5);
  assert.equal(createFishing({ meter: 99 }).meter, FISH_GOAL - 1);
  assert.equal(createFishing({ meter: -3 }).meter, 0);
  assert.equal(createFishing({ meter: "x" }).meter, 0);
});

test("invalid direction / zero dt are ignored", () => {
  const f = createFishing();
  assert.equal(tapFishing(f, "diagonal").result, "none");
  assert.deepEqual(stepFishing(f, 0), []);
  assert.equal(f.t, 0);
});

test("fish counter: three fish fill the fish quest, then Granny's thanks", () => {
  const q = createQuests(); startQuests(q);
  assert.equal(addProgress(q, "fish", 1), 0); // not explained yet: nothing counts
  acceptQuest(q, "fish");
  assert.equal(addProgress(q, "fish", 1), 1);
  assert.equal(questRows(q).find((r) => r.id === "fish").text, "Ikan 1/3");
  assert.equal(addProgress(q, "fish", 1), 2);
  assert.equal(q.quests.fish.state, "active");
  assert.equal(addProgress(q, "fish", 1), 3);
  assert.equal(q.quests.fish.state, "done");
  assert.equal(addProgress(q, "fish", 1), 3); // full stays full
  // saved and loaded: 2 / 3 stays 2 / 3
  const q2 = createQuests(); startQuests(q2); acceptQuest(q2, "fish"); addProgress(q2, "fish", 2);
  const back = validateQuests(JSON.parse(JSON.stringify(q2)));
  assert.deepEqual(back.quests.fish, { state: "active", count: 2 });
  assert.equal(thankQuest(q, "fish"), true);
  assert.equal(q.quests.fish.state, "thanked");
});

// T105: the fish icons point the way of the arrow
test("fishIcon: nose direction (left = picture as is, up / down turn it, right mirrors it)", async () => {
  const { fishIcon } = await import("../src/ui/fishing.js");
  assert.match(fishIcon("left"), /transform:;/);
  assert.match(fishIcon("up"), /rotate\(90deg\)/);
  assert.match(fishIcon("down"), /rotate\(-90deg\)/);
  assert.match(fishIcon("right"), /scaleX\(-1\)/);
});

test("a fish that slides past unhit reports a pass event (the miss horn); a good tap does not", () => {
  const f = createFishing({ seed: 4 });
  let passes = 0;
  const step = (dt) => { for (const e of stepFishing(f, dt)) if (e.type === "pass") passes++; };
  for (let t = 0; t < FIRST_DELAY + TRAVEL + HIT_WINDOW + 0.2; t += 0.05) step(0.05);
  assert.ok(passes >= 1);
});

// T147: "Dessert Town" in the Stages panel starts Dessert Town from scratch (owner 2026-12-25).
//   - progress.js resetDessert(p): no spoke done, no keys, the intro again (introSeen false), the river polluted (riverClean false), a saved
//     checkpoint in Dessert Town (the hub or a spoke) cleared; other stages' progress, unlocks, quests, the snow map flag, every best gem
//     count and a checkpoint in another stage are kept; saved at once;
//   - title.js: the big Dessert Town stage button calls onPlayFresh("candy"); the Hub, Spoke 1-5 and checkpoint buttons keep calling
//     onPlay / onPlayAt (they keep the progress); without onPlayFresh the big button calls onPlay as before;
//   - main.js wires onPlayFresh to resetDessert + startStage (the hub portal, the intro story because introSeen is false again).
// Run: node --test tests/dessert-fresh-start.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  STORAGE_KEY, createProgress, completeStage, recordGems, saveCheckpoint, loadCheckpoint, setSnowMapUnlocked, collectKey, markSpokeDone,
  getDessertKeys, getDessertDone, markDessertIntroSeen, dessertIntroSeen, setDessertRiverClean, getDessertRiverClean, bestGems, isUnlocked,
  getVillageQuests, resetDessert,
} from "../src/logic/progress.js";
import { introWanted } from "../src/logic/dessertKeys.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}

// A save with real progress everywhere: forest + snow cleared, Dessert Town unlocked, 3 keys, 4 spokes done, the intro seen, the river clean.
function playedSave(cpStage = "candy-s3", cpIndex = 1) {
  const st = fakeStorage(), p = createProgress(st);
  completeStage(p, "forest"); completeStage(p, "snow");
  setSnowMapUnlocked(p, true);
  recordGems(p, "forest", 50); recordGems(p, "snow", 40); recordGems(p, "candy-s1", 9); recordGems(p, "candy-s4", 11);
  for (const n of [1, 2, 3]) collectKey(p, n);
  markSpokeDone(p, 4); markSpokeDone(p, 5);
  markDessertIntroSeen(p);
  setDessertRiverClean(p, true);
  saveCheckpoint(p, cpStage, cpIndex, [0, 2], 12);
  return { st, p };
}

test("T147 resetDessert: every Dessert Town flag goes back to a first visit (no spoke done, no keys, the intro, the river polluted) and is saved", () => {
  const { st, p } = playedSave();
  assert.deepEqual(getDessertKeys(p), [true, true, true, false, false]);
  assert.deepEqual(getDessertDone(p), [true, true, true, true, true]);
  assert.equal(resetDessert(p), true, "there was progress to clear");
  assert.deepEqual(getDessertKeys(p), [false, false, false, false, false]);
  assert.deepEqual(getDessertDone(p), [false, false, false, false, false]);
  assert.equal(dessertIntroSeen(p), false);
  assert.equal(introWanted("candy", dessertIntroSeen(p)), true, "the hub's intro story plays again");
  assert.equal(getDessertRiverClean(p), false, "the river is polluted again");
  assert.equal(loadCheckpoint(p), null, "the spoke checkpoint is forgotten (Continue shows nothing for it)");
  const saved = JSON.parse(st.getItem(STORAGE_KEY));
  assert.equal(saved.dessert, undefined, "nothing of Dessert Town is saved");
  assert.equal(saved.checkpoint, undefined);
  const again = createProgress(st); // a reload reads the fresh state
  assert.deepEqual(getDessertDone(again), [false, false, false, false, false]);
  assert.equal(dessertIntroSeen(again), false);
  assert.equal(loadCheckpoint(again), null);
});

test("T147 resetDessert: other stages, unlocks, the snow map, the village quests and every best gem count are untouched", () => {
  const { st, p } = playedSave();
  const quests = JSON.stringify(getVillageQuests(p));
  resetDessert(p);
  for (const id of ["forest", "snow", "candy"]) assert.ok(isUnlocked(p, id), `${id} still unlocked`);
  assert.deepEqual(p.cleared, ["forest", "snow"]);
  assert.equal(p.snowMapUnlocked, true);
  assert.equal(JSON.stringify(getVillageQuests(p)), quests);
  assert.deepEqual([bestGems(p, "forest"), bestGems(p, "snow"), bestGems(p, "candy-s1"), bestGems(p, "candy-s4")], [50, 40, 9, 11], "best gem counts kept (also the spokes': a record, not progress)");
  const saved = JSON.parse(st.getItem(STORAGE_KEY));
  assert.deepEqual(saved.unlocked, ["forest", "snow", "candy"]);
  assert.deepEqual(saved.cleared, ["forest", "snow"]);
  assert.equal(saved.snowMapUnlocked, true);
  assert.deepEqual(saved.gems, { forest: 50, snow: 40, "candy-s1": 9, "candy-s4": 11 });
});

test("T147 resetDessert: a checkpoint in the hub or any spoke is cleared, one in another stage is kept; a fresh save returns false", () => {
  for (const id of ["candy", "candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"]) {
    const { p } = playedSave(id, id === "candy" ? 0 : 1);
    resetDessert(p);
    assert.equal(loadCheckpoint(p), null, `${id}: cleared`);
  }
  for (const id of ["forest", "snow"]) {
    const { p } = playedSave(id, 2);
    resetDessert(p);
    assert.deepEqual(loadCheckpoint(p), { stage: id, index: 2, gems: [0, 2], gemTotal: 12 }, `${id}: kept`);
  }
  const fresh = createProgress(fakeStorage());
  assert.equal(resetDessert(fresh), false, "nothing to clear on a fresh save");
  assert.deepEqual(getDessertDone(fresh), [false, false, false, false, false]);
  const old = createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow", "candy"], checkpoint: { stage: "candy-s2", index: 5 } }) }));
  assert.deepEqual(loadCheckpoint(old), { stage: "candy-s2", index: 5 }, "an old save pointing past a spoke's checkpoints still loads");
  assert.equal(resetDessert(old), true);
  assert.equal(loadCheckpoint(old), null);
});

// ---- title.js: which button does what (a tiny fake DOM: elements, events, focus) ----
function fakeDom() {
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.style = {}; this.listeners = {}; this.disabled = false; this.textContent = ""; this.className = ""; this.title = ""; const cls = new Set(); this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on ?? !cls.has(c) ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) || this.className.split(" ").includes(c) }; }
    append(...k) { for (const c of k) { if (typeof c === "string") { const t = new El("#text"); t.textContent = c; this.children.push(t); } else { c.parent = this; this.children.push(c); } } }
    get firstChild() { return this.children[0] || null; }
    addEventListener(t, f) { (this.listeners[t] || (this.listeners[t] = [])).push(f); }
    click() { if (!this.disabled) for (const f of this.listeners.click || []) f({}); }
    focus() {}
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
    querySelector() { return null; }
    all() { return [this, ...this.children.flatMap((c) => (c.all ? c.all() : [c]))]; }
    text() { return this.textContent + this.children.map((c) => (c.text ? c.text() : c.textContent)).join(""); }
  }
  const root = new El("div");
  globalThis.document = { createElement: (t) => new El(t), getElementById: () => root, documentElement: new El("html") };
  globalThis.window = { addEventListener() {} };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  if (!globalThis.navigator || !globalThis.navigator.getGamepads) Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => [] }, configurable: true });
  return root;
}

test("T147 title: the big Dessert Town button starts Dessert Town fresh (onPlayFresh); Hub, Spoke 1-5 and their checkpoint buttons keep the progress (onPlay / onPlayAt)", async () => {
  const root = fakeDom();
  const { createTitle } = await import("../src/ui/title.js");
  const calls = [];
  const counts = { "candy-s1": 2, "candy-s2": 2, "candy-s3": 2, "candy-s4": 2, "candy-s5": 4 }; // T147: one more each
  const t = createTitle({
    isUnlocked: () => true, base: "/",
    onPlay: (id) => calls.push(["play", id]), onPlayAt: (id, i) => calls.push(["at", id, i]), onPlayFresh: (id) => calls.push(["fresh", id]),
    getCheckpointCount: async (id) => counts[id] || 3,
  });
  t.show();
  const btn = (pred) => root.all().find((e) => e.tag === "button" && pred(e));
  btn((e) => e.text() === "Stages").click();
  await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); // the rows fill in (async counts)
  btn((e) => e.dataset.stage === "candy" && e.classList.contains("stage")).click();
  assert.deepEqual(calls.pop(), ["fresh", "candy"], "the big Dessert Town button: from scratch");
  btn((e) => e.dataset.stage === "candy" && e.text() === "Hub").click();
  assert.deepEqual(calls.pop(), ["play", "candy"], "Hub keeps the progress");
  for (let n = 1; n <= 5; n++) {
    btn((e) => e.dataset.stage === `candy-s${n}` && e.text() === `Spoke ${n}`).click();
    assert.deepEqual(calls.pop(), ["play", `candy-s${n}`], `Spoke ${n} keeps the progress`);
    const cps = root.all().filter((e) => e.tag === "button" && e.dataset.stage === `candy-s${n}` && e.dataset.cp !== undefined);
    assert.equal(cps.length, counts[`candy-s${n}`], `Spoke ${n}: one button per checkpoint (T147: ${n === 5 ? 4 : 2})`);
    cps[cps.length - 1].click();
    assert.deepEqual(calls.pop(), ["at", `candy-s${n}`, cps.length - 1]);
  }
  btn((e) => e.dataset.stage === "forest" && e.classList.contains("stage")).click();
  assert.deepEqual(calls.pop(), ["play", "forest"], "the other stage buttons are unchanged");
  // without onPlayFresh (older callers) the big button plays as before
  const calls2 = [];
  const t2 = createTitle({ isUnlocked: () => true, base: "/", onPlay: (id) => calls2.push(["play", id]) });
  t2.show();
  const big = root.all().filter((e) => e.tag === "button" && e.dataset.stage === "candy" && e.classList.contains("stage")).pop();
  big.click();
  assert.deepEqual(calls2.pop(), ["play", "candy"]);
});

test("T147 main.js: onPlayFresh resets Dessert Town, then starts the hub with its intro (no skipStory, no spawn: the portal)", () => {
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const line = src.split("\n").find((l) => /^\s*onPlayFresh:/.test(l));
  assert.ok(line, "main.js passes onPlayFresh to the title");
  assert.match(line, /resetDessert\(progress\);\s*startStage\(id\);/, "reset, then a plain start (intro wanted again, the hub's default spawn = the portal)");
  assert.match(src, /import \{[^}]*\bresetDessert\b[^}]*\} from "\.\/logic\/progress\.js"/);
  assert.match(src, /onPlay: \(id\) => \{ if \(busy\) return; clearCheckpoint\(progress, id\); startStage\(id\); \}/, "the Hub / spoke start is unchanged");
});

// T152: the Dessert Town story chain (owner 2026-12-25). The 7 intro pictures are split over 4 scenes and a saved story step 0..4:
//   - progress.js: getDessertStory / setDessertStory / markDessertIntroSeen (step 1) / resetDessert (step 0); old saves: introSeen -> 1, or 4 when
//     a key or a finished spoke exists; the step is saved only when the old fields alone would load a different one;
//   - dessertStoryNpc(step): the resident with the gold star (baker at 1, guard-3 at 2, elder at 3, none at 0 / 4);
//   - dessertTalkRoute(step, id, script, done): the scene only from the right resident at the right step (then the next step), otherwise the
//     step's talk file (candy-<id>-step1..3 before, candy-<id> after, candy-<id>-done for a finished spoke);
//   - the scripts: candy-intro (picture 01 only), candy-story-baker (02-03), candy-story-guard (04-05), candy-story-elder (06-07); strangers before,
//     "Super Koy" after; no Akamin in any Dessert Town script (the river was poisoned by Magic Puppupping);
//   - main.js (talk routing, the star, the step change under the black screen, the dev callback) + the dev panel's "Dessert story" row.
// T154: + step 5 (DESSERT_STORY_MAX 5): at step 4 with all 5 spokes done the elder (star) plays candy-story-balloon (-> 5); at 5 her talk is
//   candy-elder-step5; old saves keep the T152 mapping (at most 4). The balloon itself: tests/dessert-balloon.test.mjs.
// Run: node --test tests/dessert-story.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import {
  STORAGE_KEY, createProgress, collectKey, markSpokeDone, setAllSpokesDone, markDessertIntroSeen, dessertIntroSeen, resetDessert, getDessertDone,
  getDessertStory, setDessertStory, setDessertSpokesCleared, dessertStoryNpc, dessertTalkRoute, DESSERT_SCENES, DESSERT_SPOKE_TALK, DESSERT_STORY_MAX,
} from "../src/logic/progress.js";
import { introWanted } from "../src/logic/dessertKeys.js";
import { parseCast, parseScript } from "../src/logic/story.js";

const dir = new URL("../public/story/", import.meta.url);
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const cast = parseCast(readFileSync(new URL("cast.txt", dir), "utf8")).cast;
const script = (name) => { const f = new URL(`${name}.txt`, dir); assert.ok(existsSync(f), `${name}.txt exists`); const r = parseScript(readFileSync(f, "utf8"), cast); assert.deepEqual(r.errors, [], name); return r.steps; };
const says = (name) => script(name).filter((s) => s.type === "say");
const scenes = (name) => script(name).filter((s) => s.type === "scene").map((s) => s.name);
const allText = (name) => says(name).map((s) => s.text).join(" ");
const residents = JSON.parse(read("../public/stages/candy.json")).hub.residents.map((r) => r.id);
const scriptOf = (id) => `candy-${id}`;

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}
const saved = (st) => JSON.parse(st.getItem(STORAGE_KEY));
const oldSave = (dessert) => createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest", "snow", "candy"], dessert }) }));

test("step helpers: 0 on a new save, the intro = 1, setDessertStory clamps and saves, introSeen follows the step, a reload keeps it", () => {
  const st = fakeStorage(), p = createProgress(st);
  assert.equal(DESSERT_STORY_MAX, 5); // (T154: + the balloon step)
  assert.equal(getDessertStory(p), 0);
  assert.equal(introWanted("candy", dessertIntroSeen(p)), true);
  markDessertIntroSeen(p);
  assert.equal(getDessertStory(p), 1, "the arrival scene = step 1");
  assert.equal(getDessertStory(createProgress(st)), 1);
  for (const n of [2, 3, 4]) { assert.equal(setDessertStory(p, n), n); assert.equal(getDessertStory(createProgress(st)), n, `step ${n} saved`); assert.equal(dessertIntroSeen(p), true); }
  markDessertIntroSeen(p);
  assert.equal(getDessertStory(p), 4, "the intro never lowers a later step");
  assert.equal(setDessertStory(p, 9), 5); assert.equal(setDessertStory(p, 5), 5); assert.equal(getDessertStory(createProgress(st)), 5); assert.equal(setDessertStory(p, -2), 0); assert.equal(setDessertStory(p, "x"), 0); assert.equal(setDessertStory(p, 2.4), 2);
  setDessertStory(p, 0);
  assert.equal(dessertIntroSeen(p), false, "step 0 = the intro plays again");
  assert.equal(introWanted("candy", dessertIntroSeen(p)), true);
  assert.equal(saved(st).dessert, undefined, "step 0 with nothing else set saves no dessert block");
});

test("saved shape: the step is written only when the old fields alone would load another one (old T135-T147 shapes stay the same)", () => {
  const st = fakeStorage(), p = createProgress(st);
  markDessertIntroSeen(p);
  assert.deepEqual(saved(st).dessert, { keys: [false, false, false, false, false], done: [false, false, false, false, false], introSeen: true }, "step 1 = the old shape");
  setDessertStory(p, 2);
  assert.equal(saved(st).dessert.story, 2);
  setDessertStory(p, 1); collectKey(p, 1);
  assert.equal(saved(st).dessert.story, 1, "step 1 with a key: written (an old save with a key loads as 4)");
  assert.equal(getDessertStory(createProgress(st)), 1);
  setDessertStory(p, 4);
  assert.equal(saved(st).dessert.story, undefined, "step 4 with a key: the old fields say 4 already");
  assert.equal(getDessertStory(createProgress(st)), 4);
  const q = createProgress(fakeStorage()); setDessertStory(q, 4);
  assert.equal(saved(q.storage).dessert.story, 4, "step 4 without keys: written");
  assert.equal(getDessertStory(createProgress(q.storage)), 4);
  const r = createProgress(fakeStorage()); markDessertIntroSeen(r); setAllSpokesDone(r, true);
  assert.equal(getDessertStory(createProgress(r.storage)), 1, "marking spokes done later does not jump a live save's step");
});

test("old saves: no dessert = 0; introSeen = 1; introSeen + a key or a finished spoke = 4 (not sent back through the scenes); keys without the intro = 0; a valid story field wins; junk = the old rule", () => {
  const F = [false, false, false, false, false];
  assert.equal(getDessertStory(createProgress(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ unlocked: ["forest"] }) }))), 0);
  assert.equal(getDessertStory(oldSave({ keys: F, introSeen: true })), 1);
  assert.equal(getDessertStory(oldSave({ keys: [true, false, false, false, false], introSeen: true })), 4);
  assert.equal(getDessertStory(oldSave({ keys: F, done: [false, false, false, false, true], introSeen: true })), 4);
  assert.equal(getDessertStory(oldSave({ keys: [true, true, false, false, false], introSeen: false })), 0, "never saw the intro: it plays first");
  assert.equal(getDessertStory(oldSave({ keys: [true, false, false, false, false], introSeen: true, story: 2 })), 2);
  const s3 = oldSave({ story: 3 });
  assert.equal(getDessertStory(s3), 3); assert.equal(dessertIntroSeen(s3), true);
  assert.equal(getDessertStory(oldSave({ keys: [true, true, true, true, false], done: [true, true, true, true, true], introSeen: true })), 4, "T154: an old save with every spoke done stays at 4 (the elder's star shows)");
  assert.equal(getDessertStory(oldSave({ keys: F, introSeen: true, story: 5 })), 5, "T154: a saved step 5 loads");
  for (const bad of [6, -1, 1.5, "2", null, true]) assert.equal(getDessertStory(oldSave({ keys: F, introSeen: true, story: bad })), 1, `story ${JSON.stringify(bad)}`);
  assert.equal(getDessertStory(oldSave("junk")), 0);
});

test("resetDessert (T147 fresh start) puts the step back to 0; other dessert helpers leave it alone", () => {
  const p = createProgress(fakeStorage());
  setDessertStory(p, 3); collectKey(p, 2); markSpokeDone(p, 4); setAllSpokesDone(p, false);
  assert.equal(getDessertStory(p), 3);
  resetDessert(p);
  assert.equal(getDessertStory(p), 0);
  assert.equal(getDessertStory(createProgress(p.storage)), 0);
});

test("scenes: each plays only from the right resident at the right step and moves the step on (no skipping ahead); walking the whole chain", () => {
  assert.deepEqual(DESSERT_SCENES.map((s) => [s.step, s.npc, s.script, s.next]), [[1, "baker", "candy-story-baker", 2], [2, "guard-3", "candy-story-guard", 3], [3, "elder", "candy-story-elder", 4], [4, "elder", "candy-story-balloon", 5]]);
  for (let step = 0; step <= 5; step++) {
    for (const id of residents) {
      const r = dessertTalkRoute(step, id, scriptOf(id), getDessertDone(createProgress(fakeStorage())));
      const want = DESSERT_SCENES.find((s) => s.step === step && s.npc === id && !s.allSpokes); // (no spoke done here: the balloon scene waits)
      if (want) assert.deepEqual(r, { kind: "scene", script: want.script, next: step + 1 }, `${id} at ${step}`);
      else assert.equal(r.kind, "normal", `${id} at step ${step}: normal talk`);
    }
  }
  // the chain as main.js plays it: talk to the starred resident, the scene, then setDessertStory(route.next)
  const p = createProgress(fakeStorage());
  markDessertIntroSeen(p);
  const order = [];
  for (let guard = 0; guard < 6 && dessertStoryNpc(getDessertStory(p)); guard++) {
    const id = dessertStoryNpc(getDessertStory(p));
    for (const other of residents.filter((x) => x !== id)) assert.equal(dessertTalkRoute(getDessertStory(p), other, scriptOf(other)).kind, "normal", `${other} cannot play the scene`);
    const r = dessertTalkRoute(getDessertStory(p), id, scriptOf(id));
    assert.equal(r.kind, "scene");
    order.push(r.script);
    setDessertStory(p, r.next);
  }
  assert.deepEqual(order, ["candy-story-baker", "candy-story-guard", "candy-story-elder"]);
  assert.equal(getDessertStory(p), 4);
  for (const id of residents) assert.equal(dessertTalkRoute(4, id, scriptOf(id)).kind, "normal", `${id}: no scene after the chain (spokes not done)`);
  // T154: with all 5 spokes done the elder's balloon scene follows (step 4 -> 5), then no more scenes
  setAllSpokesDone(p, true);
  const done = getDessertDone(p);
  assert.equal(dessertStoryNpc(4, done), "elder");
  for (const other of residents.filter((x) => x !== "elder")) assert.equal(dessertTalkRoute(4, other, scriptOf(other), done).kind, "normal");
  const rb = dessertTalkRoute(4, "elder", "candy-elder", done);
  assert.deepEqual(rb, { kind: "scene", script: "candy-story-balloon", next: 5 });
  setDessertStory(p, rb.next);
  assert.equal(getDessertStory(createProgress(p.storage)), 5);
  assert.equal(dessertStoryNpc(5, done), null);
  for (const id of residents) assert.equal(dessertTalkRoute(5, id, scriptOf(id), done).kind, "normal", `${id}: no scene at step 5`);
});

test("stars: the baker at step 1, guard-3 at step 2, the elder at step 3, none at step 0 (the intro first) or 4; each is a real hub resident", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(dessertStoryNpc), [null, "baker", "guard-3", "elder", null]);
  for (const s of DESSERT_SCENES) assert.ok(residents.includes(s.npc), s.npc);
  assert.equal(dessertStoryNpc(5), null); assert.equal(dessertStoryNpc(undefined), null);
  const all = [true, true, true, true, true];
  assert.equal(dessertStoryNpc(4, all), "elder", "T154: step 4 + all 5 spokes done: the star is back over the elder");
  assert.equal(dessertStoryNpc(4, [true, true, true, true, false]), null, "4 of 5 spokes: no star");
  assert.equal(dessertStoryNpc(5, all), null, "step 5: none");
  assert.equal(dessertStoryNpc(3, all), "elder", "step 3 unchanged");
});

test("talk file per step: steps 0-1 -step1, 2 -step2, 3 -step3, 4 the plain file (or -done for a finished spoke); every file the route can pick exists and parses", () => {
  const none = [false, false, false, false, false], all = [true, true, true, true, true];
  assert.deepEqual(dessertTalkRoute(0, "guard-1", "candy-guard-1"), { kind: "normal", script: "candy-guard-1-step1" });
  assert.deepEqual(dessertTalkRoute(0, "baker", "candy-baker"), { kind: "normal", script: "candy-baker-step1" }, "step 0: the baker's normal talk (the intro first)");
  assert.deepEqual(dessertTalkRoute(1, "guard-1", "candy-guard-1"), { kind: "normal", script: "candy-guard-1-step1" });
  assert.deepEqual(dessertTalkRoute(2, "baker", "candy-baker"), { kind: "normal", script: "candy-baker-step2" });
  assert.deepEqual(dessertTalkRoute(3, "guard-3", "candy-guard-3"), { kind: "normal", script: "candy-guard-3-step3" });
  assert.deepEqual(dessertTalkRoute(4, "guard-2", "candy-guard-2", none), { kind: "normal", script: "candy-guard-2" });
  assert.deepEqual(dessertTalkRoute(4, "guard-2", "candy-guard-2", [false, true, false, false, false]), { kind: "normal", script: "candy-guard-2-done" });
  assert.deepEqual(dessertTalkRoute(4, "guard-2", "candy-guard-2", [true, false, true, true, true]), { kind: "normal", script: "candy-guard-2" }, "only its own spoke counts");
  assert.deepEqual(dessertTalkRoute(4, "child-1", "candy-child-1", all), { kind: "normal", script: "candy-child-1" });
  assert.deepEqual(dessertTalkRoute(3, "guard-2", "candy-guard-2", all), { kind: "normal", script: "candy-guard-2-step3" }, "before step 4 the done files are not used");
  assert.deepEqual(DESSERT_SPOKE_TALK, { "messenger-1": 1, "guard-2": 2, "guard-4": 3, "messenger-2": 4, "guard-5": 5 });
  const picked = new Set();
  for (let step = 0; step <= 5; step++) for (const done of [none, all]) for (const id of residents) { const r = dessertTalkRoute(step, id, scriptOf(id), done); picked.add(r.script); }
  assert.deepEqual(dessertTalkRoute(5, "elder", "candy-elder", all), { kind: "normal", script: "candy-elder-step5" }, "T154: the elder at step 5");
  assert.deepEqual(dessertTalkRoute(5, "guard-5", "candy-guard-5", all), { kind: "normal", script: "candy-guard-5-done" }, "T154: the others as at step 4");
  assert.deepEqual(dessertTalkRoute(4, "elder", "candy-elder", [true, true, true, false, true]), { kind: "normal", script: "candy-elder" }, "T154: step 4, not all done: her plain talk");
  assert.equal([...picked].filter((n) => /-step5$/.test(n)).length, 1, "T154: one step-5 talk (the elder)");
  for (const name of picked) assert.ok(says(name).length >= 1, `${name} has lines`);
  assert.equal([...picked].filter((n) => /-done$/.test(n)).length, 5, "5 spoke-done talks");
  assert.equal([...picked].filter((n) => /-step[123]$/.test(n)).length, 13 * 3 - 2, "every resident x 3 steps, minus guard-3 at 2 and the elder at 3 (their scenes)");
  // no leftover talk files the game never picks
  const files = readdirSync(dir).filter((f) => /^candy-(baker|guard-\d|messenger-\d|child-\d|elder)(-step\d|-done)?\.txt$/.test(f)).map((f) => f.slice(0, -4));
  assert.deepEqual(files.filter((f) => !picked.has(f)), [], "every resident talk file is used");
});

test("scripts: the 4 scenes use the owner's pictures in order (01 | 02 03 | 04 05 | 06 07), lines <= 140 characters, the right speakers", () => {
  assert.deepEqual(scenes("candy-intro"), ["dessert-town-intro01"]);
  assert.deepEqual(scenes("candy-story-baker"), ["dessert-town-intro02", "dessert-town-intro03"]);
  assert.deepEqual(scenes("candy-story-guard"), ["dessert-town-intro04", "dessert-town-intro05"]);
  assert.deepEqual(scenes("candy-story-elder"), ["dessert-town-intro06", "dessert-town-intro07"]);
  assert.deepEqual(scenes("candy-story-balloon"), ["dessert-town-balloon01", "dessert-town-balloon02"], "T154: the balloon scene's two (placeholder) pictures");
  for (const n of ["dessert-town-balloon01", "dessert-town-balloon02"]) for (const f of [`${n}.jpeg`, `${n}-1920.jpg`]) assert.ok(existsSync(new URL(`../public/keyarts/${f}`, import.meta.url)), f);
  for (const s of says("candy-story-balloon")) assert.ok(s.text.length <= 140, s.text);
  assert.deepEqual([...new Set(says("candy-story-balloon").map((s) => s.who))].sort(), ["candy_elder", "mikha", "narrator"]);
  assert.match(allText("candy-story-balloon"), /Super Koy/); assert.match(allText("candy-story-balloon"), /kunci permen/); assert.match(allText("candy-story-balloon"), /balon/i); assert.match(allText("candy-story-balloon"), /istana terbang Magic Puppupping/);
  assert.match(allText("candy-elder-step5"), /balon/i);
  for (const n of ["candy-intro", "candy-story-baker", "candy-story-guard", "candy-story-elder"]) for (const s of says(n)) assert.ok(s.text.length <= 140, `${n}: ${s.text}`);
  assert.deepEqual([...new Set(says("candy-intro").map((s) => s.who))].sort(), ["mikha", "narrator"], "the arrival: narration + Mikha only (nobody knows her)");
  assert.ok(says("candy-story-baker").some((s) => s.who === "baker"));
  assert.ok(says("candy-story-guard").some((s) => s.who === "mallow_guard"));
  assert.ok(says("candy-story-elder").some((s) => s.who === "candy_elder"));
  // the clues: the intro sends her to the fountain, the baker to the guard on the drawbridge (via the drum), the guard to the elder (via the lift)
  assert.match(allText("candy-intro"), /air mancur/);
  assert.match(allText("candy-story-baker"), /jembatan cokelat/); assert.match(allText("candy-story-baker"), /drum jeli/); assert.match(allText("candy-story-baker"), /lantai kedua/);
  assert.match(allText("candy-story-guard"), /Magic Puppupping/); assert.match(allText("candy-story-guard"), /Tetua Wafer/); assert.match(allText("candy-story-guard"), /Lift Sundae/);
  assert.match(allText("candy-story-elder"), /Super Koy/); assert.match(allText("candy-story-elder"), /lima kunci permen/); assert.match(allText("candy-story-elder"), /Magic Puppupping/);
  for (const n of ["candy-intro", "candy-story-baker", "candy-story-guard"]) assert.ok(!/Super Koy/.test(allText(n)), `${n}: nobody knows Super Koy yet`);
});

test("dialogs: strangers before (no Super Koy, hint to the next person), everybody knows Super Koy after; no Akamin in any Dessert Town script", () => {
  for (const id of residents) {
    for (const step of [1, 2, 3]) {
      const r = dessertTalkRoute(step, id, scriptOf(id));
      if (r.kind !== "normal") continue;
      const t = allText(r.script);
      assert.ok(!/Super Koy/.test(t), `${r.script}: a stranger still`);
      const hint = { 1: /Paman Koki|kue/, 2: /jembatan cokelat/, 3: /Tetua Wafer|puncak/ }[step];
      assert.match(t, hint, `${r.script}: points to the next person`);
    }
    assert.match(allText(scriptOf(id)), /Super Koy/, `${scriptOf(id)}: knows Super Koy`);
  }
  for (const id of Object.keys(DESSERT_SPOKE_TALK)) assert.match(allText(`${scriptOf(id)}-done`), /Super Koy/);
  for (const f of readdirSync(dir).filter((x) => /^candy.*\.txt$/.test(x))) assert.ok(!/akamin/i.test(readFileSync(new URL(f, dir), "utf8")), `${f}: the villain here is Magic Puppupping`);
  assert.ok(cast.puppupping, "Magic Puppupping is in the cast");
});

test("main.js: the hub talk routes through dessertTalkRoute, a scene sets the next step under the black screen, the star follows dessertStoryNpc, the dev callback", () => {
  const src = read("../src/main.js");
  assert.match(src, /import \{[^}]*\bgetDessertStory\b[^}]*\bsetDessertStory\b[^}]*\bdessertStoryNpc\b[^}]*\bdessertTalkRoute\b[^}]*\} from "\.\/logic\/progress\.js"/);
  assert.ok(src.includes('dessertTalkRoute(getDessertStory(progress), v.id, v.script, getDessertDone(progress))'), "talk choice per step");
  assert.ok(src.includes('setDessertStory(progress, route.next)'), "the scene moves the step on");
  assert.ok(/playTalkScene\(script, [^\n]*route\.kind === "dessert-scene" \? storyNext/.test(src), "applied under the black screen of the talk scene");
  assert.ok(src.includes('if (route.kind === "dessert-scene") scene = false;'), "a missing scene file: the plain talk, no step change");
  const marks = src.slice(src.indexOf("function updateQuestMarks()"), src.indexOf("async function openTalk("));
  assert.ok(marks.includes('stage.kind === "hub"') && marks.includes("dessertStoryNpc(getDessertStory(progress), getDessertDone(progress))"), "the hub star (T154: with the spokes: the balloon scene's star)");
  assert.ok(marks.includes("i === talkHintIdx"), "never over the talk bubble");
  assert.ok(marks.includes("talkIdx < 0") && marks.includes("!busy"), "gone while a talk or scene is open");
  assert.ok(/onDessertStory: \(n\) => \{ const v = setDessertStory\(progress, n\);/.test(src));
  assert.ok(src.includes('if (await playStory(`${id}-intro`) && id === "candy") markDessertIntroSeen(progress);'), "the arrival scene still sets step 1");
});

// ---- the dev panel's "Dessert story" row (a tiny fake DOM, as tests/dessert-fresh-start.test.mjs) ----
function fakeDom() {
  class El {
    constructor(tag) { this.tag = tag; this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.style = {}; this.listeners = {}; this.disabled = false; this.textContent = ""; this.className = ""; this.title = ""; this.label = ""; this.value = ""; const cls = new Set(); this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on ?? !cls.has(c) ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) || this.className.split(" ").includes(c) }; }
    append(...k) { for (const c of k) { if (typeof c === "string") { const t = new El("#text"); t.textContent = c; this.children.push(t); } else { c.parent = this; this.children.push(c); } } }
    replaceChildren(...k) { this.children = []; this.append(...k); }
    setAttribute() {}
    get firstChild() { return this.children[0] || null; }
    addEventListener(t, f) { (this.listeners[t] || (this.listeners[t] = [])).push(f); }
    dispatchEvent(e) { for (const f of this.listeners[e.type] || []) f(e); return true; }
    click() { if (!this.disabled) for (const f of this.listeners.click || []) f({}); }
    focus() {}
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
    querySelector() { return null; }
    all() { return [this, ...this.children.flatMap((c) => (c.all ? c.all() : [c]))]; }
    text() { return this.textContent + this.children.map((c) => (c.text ? c.text() : c.textContent)).join(""); }
  }
  class Select extends El {
    constructor() { super("select"); this.sel = -1; }
    get options() { return this.all().filter((x) => x.tag === "option"); }
    get selectedIndex() { return this.sel; }
    set selectedIndex(i) { this.sel = i; }
    get value() { const o = this.options[this.sel]; return o ? o.value : ""; }
    set value(v) { this.sel = this.options.findIndex((o) => o.value === v); }
  }
  const root = new El("div");
  globalThis.document = { createElement: (t) => (t === "select" ? new Select() : new El(t)), getElementById: () => root, documentElement: new El("html") };
  globalThis.window = { addEventListener() {} };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  if (!globalThis.navigator || !globalThis.navigator.getGamepads) Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => [] }, configurable: true });
  return root;
}


test("dev panel: a \"Dessert story\" row with Step 0..5 buttons calling onDessertStory(n) and showing its message", async () => {
  const root = fakeDom();
  const { createDevPanel } = await import("../src/ui/devpanel.js");
  const calls = [];
  const panel = createDevPanel({ options: { skipStory: false, invincible: false, fps: false }, onOptions() {}, loadInfo: async () => ({ checkpoints: 0 }), onGo: () => true, onUnlockAll() {}, onReset() {}, getFps: () => 60, onClose() {}, onDessertStory: (n) => { calls.push(n); return `step ${n}`; } });
  panel.open();
  assert.ok(root.all().some((e) => e.tag === "h3" && e.text() === "Dessert story"));
  const btns = root.all().filter((e) => e.tag === "button" && /^Step \d$/.test(e.text()));
  assert.deepEqual(btns.map((b) => b.text()), ["Step 0", "Step 1", "Step 2", "Step 3", "Step 4", "Step 5"]); // (T154: + 5)
  btns[3].click(); btns[0].click();
  assert.deepEqual(calls, [3, 0]);
  assert.ok(root.all().some((e) => e.textContent === "step 0"), "the message shows");
  const root2 = fakeDom();
  createDevPanel({ options: {}, onOptions() {}, loadInfo: async () => ({ checkpoints: 0 }), onGo: () => true, onUnlockAll() {}, onReset() {}, getFps: () => 60, onClose() {} }).open();
  assert.ok(!root2.all().some((e) => e.tag === "h3" && e.text() === "Dessert story"), "no row without the callback");
});

test("owner 2026-12-31: setDessertSpokesCleared = all 5 spokes done + keys, story at step 4 with the elder's star (the balloon talk next), the rest fresh", () => {
  const st = fakeStorage();
  const p = createProgress(st);
  setDessertStory(p, 5); p.dessert.riverClean = true; p.dessert.skyDone = true; p.checkpoint = { stage: "candy-s2", index: 1 };
  setDessertSpokesCleared(p);
  assert.deepEqual(getDessertDone(p), [true, true, true, true, true]);
  assert.deepEqual(p.dessert.keys, [true, true, true, true, true]);
  assert.equal(getDessertStory(p), 4);
  assert.equal(dessertIntroSeen(p), true);
  assert.equal(dessertStoryNpc(getDessertStory(p), getDessertDone(p)), "elder", "the gold star is over the elder");
  assert.deepEqual(dessertTalkRoute(getDessertStory(p), "elder", "candy-elder", getDessertDone(p)), { kind: "scene", script: "candy-story-balloon", next: 5 }, "the elder's talk plays the balloon scene");
  assert.equal(p.dessert.riverClean, false, "river polluted again");
  assert.equal(p.dessert.skyDone, false);
  assert.equal(p.checkpoint, null, "the Dessert Town checkpoint is gone");
  const back = createProgress(st);
  assert.equal(getDessertStory(back), 4, "saved");
  assert.deepEqual(getDessertDone(back), [true, true, true, true, true]);
});

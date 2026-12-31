// T148 / T148b: the Stages panel is two dropdowns (Stage, then Where: native <selects>) + Play + Back (owner 2026-12-25: the rows of buttons
// ran off the phone screen and could not be scrolled).
//   - stageEntries(): Magical Forest Start + Checkpoint 1..n; Snow Mountain Village (+ Start + checkpoints once the snow map is
//     ready); Dessert Town "start fresh", Hub, the 5 spokes by name, no Dessert Town checkpoints; locked stages hidden;
//   - defaultEntry(): the Continue place's stage, else the newest unlocked stage's first entry (Dessert Town: Hub, never the fresh start);
//   - title.js: Play calls onPlay / onPlayAt / onPlayFresh with the right arguments; the dropdown remembers the last choice;
//   - util.js createMenu: focus moves dropdown -> Play -> Back; up / down on the dropdown change the entry (keys + gamepad),
//     Enter / A on the dropdown moves on to Play, Enter / A on Play plays;
//   - main.js: startStage closes the title menu before the intro story, so Enter advances it (the title menu ate Enter before).
// Run: node --test tests/stages-dropdown.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPOKES } from "../src/logic/dessertKeys.js";

// ---- a tiny fake DOM: elements, <select> / <optgroup> / <option>, events, window keydown listeners, rAF, a fake gamepad ----
function fakeDom() {
  class El {
    constructor(tag) {
      this.tag = tag; this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.style = {}; this.listeners = {}; this.attrs = {};
      this.disabled = false; this.textContent = ""; this.className = ""; this.title = ""; this.label = ""; this.value = ""; this.focused = false;
      const cls = new Set();
      this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) || this.className.split(" ").includes(c) };
    }
    append(...k) { for (const c of k) { if (typeof c === "string") { const t = new El("#text"); t.textContent = c; this.children.push(t); } else { c.parent = this; this.children.push(c); } } }
    replaceChildren(...k) { this.children = []; this.append(...k); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    get firstChild() { return this.children[0] || null; }
    addEventListener(t, f) { (this.listeners[t] || (this.listeners[t] = [])).push(f); }
    dispatchEvent(e) { for (const f of this.listeners[e.type] || []) f(e); return true; }
    click() { if (!this.disabled) for (const f of this.listeners.click || []) f({}); }
    focus() { root.all().forEach((x) => { x.focused = false; }); this.focused = true; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
    querySelector() { return null; }
    all() { return [this, ...this.children.flatMap((c) => (c.all ? c.all() : [c]))]; }
    text() { return this.textContent + this.children.map((c) => (c.text ? c.text() : c.textContent)).join(""); }
  }
  class Select extends El {
    constructor() { super("select"); this.sel = -1; }
    get options() { return this.all().filter((x) => x.tag === "option"); }
    get selectedIndex() { return this.sel; }
    set selectedIndex(i) { this.sel = i >= 0 && i < this.options.length ? i : -1; }
    get value() { const o = this.options[this.sel]; return o ? o.value : ""; }
    set value(v) { this.sel = this.options.findIndex((o) => o.value === v); }
    replaceChildren(...k) { super.replaceChildren(...k); this.sel = this.options.length ? 0 : -1; } // like a real select: the first option
  }
  const root = new El("div");
  const winListeners = [];
  const frames = [];
  const pad = { connected: true, buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
  globalThis.document = { createElement: (t) => (t === "select" ? new Select() : new El(t)), getElementById: () => root, documentElement: new El("html") };
  globalThis.window = { addEventListener: (t, f) => { if (t === "keydown") winListeners.push(f); } };
  globalThis.requestAnimationFrame = (f) => { frames.push(f); return frames.length; };
  globalThis.cancelAnimationFrame = () => {};
  Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => [pad] }, configurable: true });
  const key = (code) => { const e = { code, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() {} }; for (const f of winListeners) f(e); return e; };
  const frame = () => { const f = frames.splice(0); for (const g of f) g(); }; // run the menu's gamepad tick once
  const padPress = (i) => { pad.buttons[i].pressed = true; frame(); pad.buttons[i].pressed = false; frame(); };
  return { root, key, frame, padPress };
}
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0)); };

async function makeTitle(opts = {}) {
  const dom = fakeDom();
  const { createTitle } = await import("../src/ui/title.js");
  const calls = [];
  const t = createTitle({
    isUnlocked: () => true, base: "/", hasSnowMap: () => true,
    onPlay: (id) => calls.push(["play", id]), onPlayAt: (id, i) => calls.push(["at", id, i]), onPlayFresh: (id) => calls.push(["fresh", id]), onPlaySpokesDone: (id) => calls.push(["spokes", id]),
    getCheckpointCount: async (id) => ({ forest: 5, snow: 6 })[id] ?? 2,
    ...opts,
  });
  t.show();
  const all = () => dom.root.all();
  const btn = (txt) => all().find((e) => e.tag === "button" && e.text() === txt);
  const stageSel = () => all().filter((e) => e.tag === "select")[0]; // T148b: Stage
  const select = () => all().filter((e) => e.tag === "select")[1]; // Where
  const pickStage = (id) => { stageSel().value = id; stageSel().dispatchEvent({ type: "change" }); };
  btn("Stages").click();
  await flush(); // the checkpoint counts arrive
  return { ...dom, t, calls, btn, select, stageSel, pickStage, all };
}

// ---- the pure list ----
test("T148 stageEntries: every stage unlocked + the snow map ready: the exact groups and entries (no Dessert Town checkpoints, spoke names)", async () => {
  const { stageEntries } = await import("../src/ui/title.js");
  const g = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true, counts: { forest: 3, snow: 2, candy: 9, "candy-s1": 2 } });
  assert.deepEqual(g.map((x) => x.name), ["Magical Forest", "Snow Mountain", "Dessert Town"]);
  assert.deepEqual(g[0].entries.map((e) => e.label), ["Start", "Checkpoint 1", "Checkpoint 2", "Checkpoint 3"]);
  assert.deepEqual(g[1].entries.map((e) => e.label), ["Village", "Start", "Checkpoint 1", "Checkpoint 2"]);
  assert.deepEqual(g[2].entries.map((e) => e.label), ["Dessert Town - start fresh", "Hub", "Caramel Riverbank", "Marshmallow Meadow", "Cupcake Cliffs", "Crumbly Biscuit Ruins", "Candy Cane Sky-Bridge", "Sky flight", "Castle", "Hub - 5 spokes cleared"]); // (T161: + the castle)
  assert.deepEqual(g[2].entries.slice(2, 7).map((e) => e.label), SPOKES.map((s) => s.name), "the spoke names come from SPOKES");
  assert.ok(g[2].entries.every((e) => e.kind !== "at"), "no Dessert Town checkpoint entries");
  // what each entry plays
  assert.deepEqual(g[0].entries.map((e) => [e.kind, e.stage, e.index]), [["play", "forest", undefined], ["at", "forest", 0], ["at", "forest", 1], ["at", "forest", 2]]);
  assert.deepEqual(g[1].entries.map((e) => [e.kind, e.stage, e.index]), [["play", "village", undefined], ["play", "snow", undefined], ["at", "snow", 0], ["at", "snow", 1]]);
  assert.deepEqual(g[2].entries.map((e) => [e.kind, e.stage]), [["fresh", "candy"], ["play", "candy"], ...SPOKES.map((s) => ["play", s.id]), ["play", "candy-sky"], ["play", "candy-castle"], ["spokes", "candy"]]); // T156: + the sky flight (T161: + the castle)
  const values = g.flatMap((x) => x.entries.map((e) => e.value));
  assert.equal(new Set(values).size, values.length, "every entry has its own value");
});

test("T148 stageEntries: locked stages are hidden; Snow Mountain without the snow map lists only Village; counts still loading = no checkpoints", async () => {
  const { stageEntries } = await import("../src/ui/title.js");
  const g1 = stageEntries({ isUnlocked: (id) => id === "forest", counts: { forest: 4 } });
  assert.deepEqual(g1.map((x) => x.id), ["forest"]);
  const g2 = stageEntries({ isUnlocked: (id) => id !== "candy", hasSnowMap: () => false, counts: { forest: 4, snow: 6 } });
  assert.deepEqual(g2.map((x) => x.id), ["forest", "snow"]);
  assert.deepEqual(g2[1].entries.map((e) => e.label), ["Village"]);
  const g3 = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true });
  assert.deepEqual(g3[0].entries.map((e) => e.label), ["Start"]);
  assert.deepEqual(g3[1].entries.map((e) => e.label), ["Village", "Start"]);
});

test("T148 defaultEntry: the Continue place's stage, else the newest unlocked stage's first entry; Dessert Town defaults to Hub (never the fresh start)", async () => {
  const { stageEntries, defaultEntry } = await import("../src/ui/title.js");
  const all = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true, counts: { forest: 3, snow: 2 } });
  assert.equal(defaultEntry(all, null), "play:candy");
  assert.equal(defaultEntry(all, { stage: "forest", index: 2 }), "play:forest");
  assert.equal(defaultEntry(all, { stage: "snow", index: 1 }), "play:snow");
  assert.equal(defaultEntry(all, { stage: "village", index: 0 }), "play:village");
  assert.equal(defaultEntry(all, { stage: "candy", index: 0 }), "play:candy");
  assert.equal(defaultEntry(all, { stage: "candy-s3", index: 1 }), "play:candy-s3");
  assert.equal(defaultEntry(all, { stage: "candy-sky", index: 2 }), "play:candy-sky", "T156: a sky flight checkpoint -> Sky flight");
  const two = stageEntries({ isUnlocked: (id) => id !== "candy", hasSnowMap: () => false });
  assert.equal(defaultEntry(two, null), "play:village", "Snow Mountain newest: its first entry (Village)");
  assert.equal(defaultEntry(stageEntries({ isUnlocked: (id) => id === "forest" }), null), "play:forest");
  assert.equal(defaultEntry([], null), null);
});

// ---- the panel ----
test("T148b title: the Stages panel = Stage dropdown + Where dropdown + Play + Back; Stage lists every unlocked stage; no old button rows", async () => {
  const { all, stageSel, select, btn } = await makeTitle();
  assert.equal(all().filter((e) => e.tag === "select").length, 2, "two dropdowns");
  assert.deepEqual(stageSel().options.map((o) => o.textContent), ["🌲 Magical Forest", "⛄ Snow Mountain", "🍭 Dessert Town"]);
  assert.deepEqual(stageSel().options.map((o) => o.value), ["forest", "snow", "candy"]);
  assert.deepEqual(all().filter((e) => e.className === "stage-label").map((e) => e.textContent), ["Stage", "Where"], "small labels");
  assert.ok(btn("Play") && btn("Back"));
  const panelButtons = all().filter((e) => e.tag === "button" && !["Continue", "Start", "Stages", "Play", "Back"].includes(e.text()));
  assert.deepEqual(panelButtons.map((b) => b.text()), [], "no per-stage buttons left");
  assert.equal(stageSel().value, "candy", "default: the newest stage (no Continue)");
  assert.equal(select().value, "play:candy", "Where: Hub, never the fresh start");
  assert.deepEqual(select().options.map((o) => o.textContent), ["Dessert Town - start fresh", "Hub", ...SPOKES.map((sp) => sp.name), "Sky flight", "Castle", "Hub - 5 spokes cleared"], "only Dessert Town's entries (T156: + Sky flight; T161: + Castle)");
});

test("T148b title: Where follows Stage (only the chosen stage's entries); changing Stage picks that stage's first non-fresh entry", async () => {
  const { stageSel, select, pickStage } = await makeTitle();
  pickStage("forest");
  assert.deepEqual(select().options.map((o) => o.textContent), ["Start", "Checkpoint 1", "Checkpoint 2", "Checkpoint 3", "Checkpoint 4", "Checkpoint 5"]);
  assert.equal(select().value, "play:forest");
  pickStage("snow");
  assert.deepEqual(select().options.map((o) => o.textContent), ["Village", "Start", ...[1, 2, 3, 4, 5, 6].map((n) => `Checkpoint ${n}`)]);
  assert.equal(select().value, "play:village");
  select().value = "at:snow:2"; select().dispatchEvent({ type: "change" });
  pickStage("candy");
  assert.equal(select().value, "play:candy", "Dessert Town -> Hub");
  assert.equal(stageSel().value, "candy");
});

test("T148b title: Play calls the right handler with the right arguments for every entry", async () => {
  const { select, btn, calls, pickStage } = await makeTitle();
  const want = {
    "play:forest": ["play", "forest"], "at:forest:0": ["at", "forest", 0], "at:forest:4": ["at", "forest", 4],
    "play:village": ["play", "village"], "play:snow": ["play", "snow"], "at:snow:5": ["at", "snow", 5],
    "fresh:candy": ["fresh", "candy"], "play:candy": ["play", "candy"], "spokes:candy": ["spokes", "candy"], // (owner 2026-12-31)
  };
  for (const sp of SPOKES) want[`play:${sp.id}`] = ["play", sp.id];
  want["play:candy-sky"] = ["play", "candy-sky"]; // T156
  want["play:candy-castle"] = ["play", "candy-castle"]; // T161
  let total = 0;
  for (const [v, call] of Object.entries(want)) {
    pickStage(v.includes("forest") ? "forest" : v.includes("village") || v.includes("snow") ? "snow" : "candy");
    select().value = v;
    assert.equal(select().value, v, `${v} is listed`);
    select().dispatchEvent({ type: "change" });
    btn("Play").click();
    assert.deepEqual(calls.pop(), call, v);
  }
  for (const id of ["forest", "snow", "candy"]) { pickStage(id); total += select().options.length; }
  assert.equal(total, 6 + 8 + 10, "nothing else listed"); // (T161: Dessert Town + Castle; 2026-12-31: + 5 spokes cleared)
});

test("T148b title: without onPlayFresh the fresh entry plays Dessert Town as before; locked stages are not in Stage", async () => {
  const { stageSel, select, btn, calls, pickStage } = await makeTitle({ onPlayFresh: null, isUnlocked: (id) => id !== "snow" });
  assert.deepEqual(stageSel().options.map((o) => o.textContent), ["🌲 Magical Forest", "🍭 Dessert Town"]);
  pickStage("candy");
  select().value = "fresh:candy";
  btn("Play").click();
  assert.deepEqual(calls.pop(), ["play", "candy"]);
  const one = await makeTitle({ isUnlocked: (id) => id === "forest" });
  assert.deepEqual(one.stageSel().options.map((o) => o.value), ["forest"]);
  assert.equal(one.select().value, "play:forest");
});

test("T148b title: both dropdowns remember the last choice while the game runs (Back, title again, refresh)", async () => {
  const { t, stageSel, select, btn, calls, pickStage } = await makeTitle();
  pickStage("candy");
  select().value = "play:candy-s3"; select().dispatchEvent({ type: "change" });
  btn("Back").click();
  btn("Stages").click(); await flush();
  assert.equal(stageSel().value, "candy", "Stage after Back");
  assert.equal(select().value, "play:candy-s3", "Where after Back");
  btn("Play").click();
  assert.deepEqual(calls.pop(), ["play", "candy-s3"]);
  t.hide(); t.show(); btn("Stages").click(); await flush();
  assert.equal(select().value, "play:candy-s3", "after the game came back to the title");
  t.refresh();
  assert.equal(stageSel().value, "candy");
  assert.equal(select().value, "play:candy-s3", "after a refresh");
  pickStage("forest"); select().value = "at:forest:1"; select().dispatchEvent({ type: "change" });
  btn("Back").click(); btn("Stages").click(); await flush();
  assert.equal(stageSel().value, "forest");
  assert.equal(select().value, "at:forest:1");
});

test("T148b title: the default follows the saved Continue place (both dropdowns)", async () => {
  const a = await makeTitle({ getContinue: () => ({ stage: "candy-s4", index: 1 }) });
  assert.equal(a.stageSel().value, "candy"); assert.equal(a.select().value, "play:candy-s4");
  const f = await makeTitle({ getContinue: () => ({ stage: "forest", index: 3 }) });
  assert.equal(f.stageSel().value, "forest"); assert.equal(f.select().value, "play:forest");
  const v = await makeTitle({ getContinue: () => ({ stage: "village", index: 0 }) });
  assert.equal(v.stageSel().value, "snow"); assert.equal(v.select().value, "play:village");
});

test("T148b keyboard: focus order Stage, Where, Play, Back; up / down change a dropdown, left / right move the focus, Enter on a dropdown moves on, Enter on Play plays", async () => {
  const { key, stageSel, select, btn, calls, all } = await makeTitle();
  const s = select(), st = stageSel();
  const focused = () => all().find((e) => e.focused);
  assert.equal(focused(), st, "the Stage dropdown has the focus first");
  assert.equal(key("ArrowUp").prevented, true, "the key is used (no native change on top)");
  assert.equal(st.value, "snow", "up on Stage: the previous stage"); assert.equal(s.value, "play:village", "Where followed");
  key("ArrowUp"); assert.equal(st.value, "forest"); assert.equal(s.value, "play:forest");
  key("ArrowUp"); assert.equal(st.value, "forest", "stops at the first stage");
  for (let i = 0; i < 5; i++) key("ArrowDown");
  assert.equal(st.value, "candy", "stops at the last stage"); assert.equal(s.value, "play:candy");
  key("Enter"); assert.equal(focused(), s, "Enter on Stage moves on to Where");
  assert.equal(calls.length, 0);
  key("ArrowDown"); assert.equal(s.value, "play:candy-s1");
  key("ArrowDown"); key("ArrowDown"); assert.equal(s.value, "play:candy-s3");
  for (let i = 0; i < 40; i++) key("ArrowUp");
  assert.equal(s.value, "fresh:candy", "stops at the first entry of the stage");
  for (let i = 0; i < 40; i++) key("ArrowDown");
  assert.equal(s.value, "spokes:candy", "stops at the last entry (T156: Sky flight; T161: Castle after it; 2026-12-31: 5 spokes cleared last)");
  assert.equal(st.value, "candy", "Where never changes Stage");
  key("ArrowRight"); assert.equal(focused(), btn("Play"));
  key("ArrowRight"); assert.equal(focused(), btn("Back"));
  key("ArrowLeft"); key("ArrowLeft"); assert.equal(focused(), s);
  key("ArrowLeft"); assert.equal(focused(), st);
  key("ArrowUp"); key("ArrowUp"); assert.equal(st.value, "forest");
  key("Enter"); assert.equal(focused(), s);
  key("ArrowDown"); key("ArrowDown"); // Checkpoint 2
  key("Enter");
  assert.equal(focused(), btn("Play"), "Enter on Where moves on to Play");
  assert.equal(calls.length, 0, "nothing played yet");
  key("ArrowDown"); assert.equal(focused(), btn("Back"), "down on a button moves the focus as before");
  key("ArrowUp"); assert.equal(focused(), btn("Play"));
  key("Enter");
  assert.deepEqual(calls.pop(), ["at", "forest", 1]);
  key("ArrowRight"); key("Enter"); // Back
  assert.ok(btn("Start").focused, "Back -> the title buttons (Start focused)");
});

test("T148b gamepad: d-pad up-down change a dropdown, left-right move the focus, A on a dropdown moves on, A on Play plays", async () => {
  const { padPress, stageSel, select, btn, calls, all } = await makeTitle();
  const s = select(), st = stageSel();
  const focused = () => all().find((e) => e.focused);
  padPress(12); assert.equal(st.value, "snow", "d-pad up on Stage"); assert.equal(s.value, "play:village");
  padPress(13); assert.equal(st.value, "candy"); assert.equal(s.value, "play:candy");
  padPress(0); assert.equal(focused(), s, "A on Stage");
  padPress(13); padPress(13); padPress(13); assert.equal(s.value, "play:candy-s3", "Cupcake Cliffs");
  padPress(12); padPress(13); assert.equal(s.value, "play:candy-s3", "d-pad up / down");
  padPress(15); assert.equal(focused(), btn("Play"), "d-pad right");
  padPress(14); assert.equal(focused(), s, "d-pad left");
  padPress(0); assert.equal(focused(), btn("Play"), "A on Where");
  assert.equal(calls.length, 0);
  padPress(0); assert.deepEqual(calls.pop(), ["play", "candy-s3"], "A on Play");
});

test("T148 other menus are unchanged: up / down / left / right still move the focus between buttons, Enter clicks", async () => {
  const dom = fakeDom();
  const { createMenu, el } = await import("../src/ui/util.js");
  const screen = el("div"), a = el("button", null, "a"), b = el("button", null, "b"), c = el("button", null, "c");
  const clicked = [];
  for (const x of [a, b, c]) x.addEventListener("click", () => clicked.push(x.textContent));
  const m = createMenu(screen, () => [a, b, c], () => clicked.push("back"));
  m.open();
  dom.key("ArrowDown"); dom.key("ArrowRight"); dom.key("Enter");
  dom.key("ArrowUp"); dom.key("Enter");
  dom.key("ArrowLeft"); dom.key("ArrowLeft"); dom.key("Enter");
  dom.key("Escape");
  assert.deepEqual(clicked, ["c", "b", "c", "back"]);
  m.close();
});

// ---- the Enter fix (main.js) ----
test("T148 main.js: startStage closes the title menu before the intro story (so Enter advances it); title.show opens it again", () => {
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("async function startStage("));
  const off = body.indexOf("title.setActive(false)"), story = body.indexOf("playStory(`${id}-intro`)");
  assert.ok(off > 0 && story > 0 && off < story, "title.setActive(false) comes before the intro story");
  assert.ok(off < body.indexOf("busy = true;") + 200, "right when the start begins");
  const title = readFileSync(new URL("../src/ui/title.js", import.meta.url), "utf8");
  assert.match(title, /show\(message\) \{[\s\S]*?menu\.open\(\);[\s\S]*?\n {4}\},/, "title.show opens the menu again");
});

test("T148 the story keys: Enter, NumpadEnter and Space advance a line (story.js); a closed title menu lets Enter through", async () => {
  const story = readFileSync(new URL("../src/ui/story.js", import.meta.url), "utf8");
  assert.match(story, /e\.code === "Space" \|\| e\.code === "Enter" \|\| e\.code === "NumpadEnter"/);
  // the title's menu, closed, must not use (and stop) Enter any more
  const dom = fakeDom();
  const t2 = (await import("../src/ui/title.js")).createTitle({ isUnlocked: () => true, onPlay: () => {}, base: "/" });
  t2.show();
  t2.setActive(false);
  assert.equal(dom.key("Enter").prevented, false, "a closed title menu leaves Enter to the story");
  t2.setActive(true);
  assert.equal(dom.key("Enter").prevented, true, "open again: the title uses Enter");
});

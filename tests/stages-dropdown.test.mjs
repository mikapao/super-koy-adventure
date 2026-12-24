// T148: the Stages panel is one dropdown (a native <select> grouped by stage) + Play + Back (owner 2026-12-25: the rows of buttons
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
    onPlay: (id) => calls.push(["play", id]), onPlayAt: (id, i) => calls.push(["at", id, i]), onPlayFresh: (id) => calls.push(["fresh", id]),
    getCheckpointCount: async (id) => ({ forest: 5, snow: 6 })[id] ?? 2,
    ...opts,
  });
  t.show();
  const all = () => dom.root.all();
  const btn = (txt) => all().find((e) => e.tag === "button" && e.text() === txt);
  const select = () => all().find((e) => e.tag === "select");
  btn("Stages").click();
  await flush(); // the checkpoint counts arrive
  return { ...dom, t, calls, btn, select, all };
}

// ---- the pure list ----
test("T148 stageEntries: every stage unlocked + the snow map ready: the exact groups and entries (no Dessert Town checkpoints, spoke names)", async () => {
  const { stageEntries } = await import("../src/ui/title.js");
  const g = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true, counts: { forest: 3, snow: 2, candy: 9, "candy-s1": 2 } });
  assert.deepEqual(g.map((x) => x.name), ["Magical Forest", "Snow Mountain", "Dessert Town"]);
  assert.deepEqual(g[0].entries.map((e) => e.label), ["Start", "Checkpoint 1", "Checkpoint 2", "Checkpoint 3"]);
  assert.deepEqual(g[1].entries.map((e) => e.label), ["Village", "Start", "Checkpoint 1", "Checkpoint 2"]);
  assert.deepEqual(g[2].entries.map((e) => e.label), ["Dessert Town - start fresh", "Hub", "Caramel Riverbank", "Marshmallow Meadow", "Cupcake Cliffs", "Crumbly Biscuit Ruins", "Candy Cane Sky-Bridge"]);
  assert.deepEqual(g[2].entries.slice(2).map((e) => e.label), SPOKES.map((s) => s.name), "the spoke names come from SPOKES");
  assert.ok(g[2].entries.every((e) => e.kind !== "at"), "no Dessert Town checkpoint entries");
  // what each entry plays
  assert.deepEqual(g[0].entries.map((e) => [e.kind, e.stage, e.index]), [["play", "forest", undefined], ["at", "forest", 0], ["at", "forest", 1], ["at", "forest", 2]]);
  assert.deepEqual(g[1].entries.map((e) => [e.kind, e.stage, e.index]), [["play", "village", undefined], ["play", "snow", undefined], ["at", "snow", 0], ["at", "snow", 1]]);
  assert.deepEqual(g[2].entries.map((e) => [e.kind, e.stage]), [["fresh", "candy"], ["play", "candy"], ...SPOKES.map((s) => ["play", s.id])]);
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
  const two = stageEntries({ isUnlocked: (id) => id !== "candy", hasSnowMap: () => false });
  assert.equal(defaultEntry(two, null), "play:village", "Snow Mountain newest: its first entry (Village)");
  assert.equal(defaultEntry(stageEntries({ isUnlocked: (id) => id === "forest" }), null), "play:forest");
  assert.equal(defaultEntry([], null), null);
});

// ---- the panel ----
test("T148 title: the Stages panel is one dropdown + Play + Back; the dropdown lists the groups; no old button rows", async () => {
  const { all, select, btn } = await makeTitle();
  const s = select();
  assert.ok(s, "a <select>");
  const groups = s.children.filter((c) => c.tag === "optgroup");
  assert.deepEqual(groups.map((g) => g.label), ["🌲 Magical Forest", "⛄ Snow Mountain", "🍭 Dessert Town"]);
  assert.deepEqual(groups.map((g) => g.children.length), [6, 8, 7], "forest Start + 5, snow Village + Start + 6, Dessert Town 7");
  assert.ok(btn("Play") && btn("Back"));
  const panelButtons = all().filter((e) => e.tag === "button" && !["Continue", "Start", "Stages", "Play", "Back"].includes(e.text()));
  assert.deepEqual(panelButtons.map((b) => b.text()), [], "no per-stage buttons left");
  assert.equal(s.value, "play:candy", "default: Hub of the newest stage (no Continue)");
  assert.equal(all().find((e) => e.className === "stage-pick-line").textContent, "🍭 Dessert Town");
});

test("T148 title: Play calls the right handler with the right arguments for every entry", async () => {
  const { select, btn, calls } = await makeTitle();
  const s = select();
  const want = {
    "play:forest": ["play", "forest"], "at:forest:0": ["at", "forest", 0], "at:forest:4": ["at", "forest", 4],
    "play:village": ["play", "village"], "play:snow": ["play", "snow"], "at:snow:5": ["at", "snow", 5],
    "fresh:candy": ["fresh", "candy"], "play:candy": ["play", "candy"],
  };
  for (const sp of SPOKES) want[`play:${sp.id}`] = ["play", sp.id];
  for (const [v, call] of Object.entries(want)) {
    s.value = v;
    assert.equal(s.value, v, `${v} is listed`);
    s.dispatchEvent({ type: "change" });
    btn("Play").click();
    assert.deepEqual(calls.pop(), call, v);
  }
  assert.equal(s.options.length, 6 + 8 + 7, "nothing else listed");
});

test("T148 title: without onPlayFresh the fresh entry plays Dessert Town as before; locked stages are not listed", async () => {
  const { select, btn, calls } = await makeTitle({ onPlayFresh: null, isUnlocked: (id) => id !== "snow" });
  const s = select();
  assert.deepEqual(s.children.map((g) => g.label), ["🌲 Magical Forest", "🍭 Dessert Town"]);
  s.value = "fresh:candy";
  btn("Play").click();
  assert.deepEqual(calls.pop(), ["play", "candy"]);
});

test("T148 title: the dropdown remembers the last choice while the game runs (Back, title again, refresh)", async () => {
  const { t, select, btn, calls } = await makeTitle();
  const s = select();
  s.value = "play:candy-s3"; s.dispatchEvent({ type: "change" });
  btn("Back").click();
  btn("Stages").click(); await flush();
  assert.equal(s.value, "play:candy-s3", "after Back");
  btn("Play").click();
  assert.deepEqual(calls.pop(), ["play", "candy-s3"]);
  t.hide(); t.show(); btn("Stages").click(); await flush();
  assert.equal(s.value, "play:candy-s3", "after the game came back to the title");
  t.refresh();
  assert.equal(s.value, "play:candy-s3", "after a refresh");
});

test("T148 title: the default follows the saved Continue place", async () => {
  const { select } = await makeTitle({ getContinue: () => ({ stage: "candy-s4", index: 1 }) });
  assert.equal(select().value, "play:candy-s4");
  const f = await makeTitle({ getContinue: () => ({ stage: "forest", index: 3 }) });
  assert.equal(f.select().value, "play:forest");
});

test("T148 keyboard: focus starts on the dropdown; up / down change the entry, left / right move the focus, Enter on the dropdown -> Play, Enter on Play plays", async () => {
  const { key, select, btn, calls, all } = await makeTitle();
  const s = select();
  const focused = () => all().find((e) => e.focused);
  assert.equal(focused(), s, "the dropdown has the focus");
  let changes = 0;
  s.addEventListener("change", () => changes++);
  const at = s.selectedIndex; // Hub
  assert.equal(key("ArrowDown").prevented, true, "the key is used (no native change on top)");
  assert.equal(s.value, "play:candy-s1"); assert.equal(focused(), s);
  key("ArrowDown"); assert.equal(s.value, "play:candy-s2");
  for (let i = 0; i < 4; i++) key("ArrowUp");
  assert.equal(s.selectedIndex, at - 2, "up goes back past the fresh start into the snow group");
  assert.equal(s.value, "at:snow:5");
  assert.equal(changes, 6, "each step fires change");
  assert.equal(all().find((e) => e.className === "stage-pick-line").textContent, "⛄ Snow Mountain", "the line follows the entry");
  for (let i = 0; i < 40; i++) key("ArrowDown");
  assert.equal(s.value, "play:candy-s5", "stops at the last entry");
  for (let i = 0; i < 40; i++) key("ArrowUp");
  assert.equal(s.value, "play:forest", "stops at the first entry");
  key("ArrowRight"); assert.equal(focused(), btn("Play"));
  key("ArrowRight"); assert.equal(focused(), btn("Back"));
  key("ArrowLeft"); key("ArrowLeft"); assert.equal(focused(), s);
  key("ArrowDown"); key("ArrowDown"); // Checkpoint 2
  key("Enter");
  assert.equal(focused(), btn("Play"), "Enter on the dropdown moves on to Play");
  assert.equal(calls.length, 0, "nothing played yet");
  key("ArrowDown"); assert.equal(focused(), btn("Back"), "down on a button moves the focus as before");
  key("ArrowUp"); assert.equal(focused(), btn("Play"));
  key("Enter");
  assert.deepEqual(calls.pop(), ["at", "forest", 1]);
  key("ArrowRight"); key("Enter"); // Back
  assert.ok(btn("Start").focused, "Back -> the title buttons (Start focused)");
});

test("T148 gamepad: d-pad / stick up-down change the entry on the dropdown, left-right move the focus, A on the dropdown -> Play, A plays", async () => {
  const { padPress, select, btn, calls, all } = await makeTitle();
  const s = select();
  const focused = () => all().find((e) => e.focused);
  padPress(13); assert.equal(s.value, "play:candy-s1", "d-pad down");
  padPress(13); padPress(13); assert.equal(s.value, "play:candy-s3", "Cupcake Cliffs");
  padPress(12); padPress(13); assert.equal(s.value, "play:candy-s3", "d-pad up / down");
  padPress(15); assert.equal(focused(), btn("Play"), "d-pad right");
  padPress(14); assert.equal(focused(), s, "d-pad left");
  padPress(0); assert.equal(focused(), btn("Play"), "A on the dropdown");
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

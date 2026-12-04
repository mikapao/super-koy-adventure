// T44: Graphics High/Low settings (src/settings.js) and the pause-menu Graphics button (src/ui/hud.js).
// settings.js is pure (fake storage only). hud.js needs a minimal fake DOM, same pattern as tests/hud-gems.test.mjs.
// Run: node --test tests/t44-graphics.test.mjs
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { loadGraphics, saveGraphics, createFpsWatch, GRAPHICS_KEY } from "../src/settings.js";

// ---- fake storage ----
function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const calls = [];
  return {
    data, calls,
    getItem(k) { calls.push(["get", k]); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { calls.push(["set", k, v]); data.set(k, String(v)); },
  };
}
const throwingStorage = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("quota"); },
};

test("key is ska.graphics", () => {
  assert.equal(GRAPHICS_KEY, "ska.graphics");
});

test("save then load round-trips high and low", () => {
  const s = fakeStorage();
  saveGraphics(s, "low");
  assert.equal(s.data.get("ska.graphics"), "low");
  assert.equal(loadGraphics(s), "low");
  saveGraphics(s, "high");
  assert.equal(loadGraphics(s), "high");
});

test("nothing stored returns null (never chosen), so the game uses its default High", () => {
  assert.equal(loadGraphics(fakeStorage()), null);
});

test("invalid stored value is not returned as a choice (null, so default High applies)", () => {
  for (const bad of ["ultra", "HIGH", "Low", "", "1", "true"]) {
    assert.equal(loadGraphics(fakeStorage({ "ska.graphics": bad })), null, `stored "${bad}"`);
  }
});

test("saveGraphics ignores invalid values and does not write them", () => {
  const s = fakeStorage();
  saveGraphics(s, "medium");
  saveGraphics(s, undefined);
  saveGraphics(s, null);
  assert.equal(s.calls.length, 0);
  assert.equal(loadGraphics(s), null);
});

test("null storage: load returns null, save does nothing, neither throws", () => {
  assert.doesNotThrow(() => saveGraphics(null, "low"));
  assert.equal(loadGraphics(null), null);
});

test("undefined storage: load returns null, save does nothing, neither throws", () => {
  assert.doesNotThrow(() => saveGraphics(undefined, "low"));
  assert.equal(loadGraphics(undefined), null);
});

test("throwing storage never throws and load falls back to null", () => {
  assert.doesNotThrow(() => saveGraphics(throwingStorage, "low"));
  assert.equal(loadGraphics(throwingStorage), null);
});

test("storage whose getItem returns a non-string falls back to null", () => {
  assert.equal(loadGraphics({ getItem() { return 42; }, setItem() {} }), null);
  assert.equal(loadGraphics({ getItem() { return undefined; }, setItem() {} }), null);
});

// ---- createFpsWatch ----
// Feed one sample per second; helper returns the list of results.
function feed(watch, samples) { return samples.map((f) => watch.sample(f)); }

test("createFpsWatch: 7 seconds under 30 fps does not trigger", () => {
  const w = createFpsWatch();
  const r = feed(w, Array(7).fill(20));
  assert.deepEqual(r, [false, false, false, false, false, false, false]);
});

test("createFpsWatch: 8 seconds in a row under 30 fps triggers on the 8th sample", () => {
  const w = createFpsWatch();
  const r = feed(w, Array(8).fill(20));
  assert.equal(r[6], false);
  assert.equal(r[7], true);
});

test("createFpsWatch: a short dip (fps recovers after 5 s) does not trigger, and the count restarts", () => {
  const w = createFpsWatch();
  const r = feed(w, [20, 20, 20, 20, 20, 60, 20, 20, 20, 20, 20, 20, 20]);
  // 5 low, recovery, then 7 low: 7 is not enough
  assert.ok(r.every((x) => x === false), `results: ${r}`);
});

test("createFpsWatch: after a recovery it needs a full 8 new seconds under 30 fps", () => {
  const w = createFpsWatch();
  feed(w, Array(7).fill(10));
  assert.equal(w.sample(45), false, "recovery sample resets");
  const r = feed(w, Array(7).fill(10));
  assert.ok(r.every((x) => x === false));
  assert.equal(w.sample(10), true, "8th low sample after recovery triggers");
});

test("createFpsWatch: exactly 30 fps counts as not low (strictly under 30)", () => {
  const w = createFpsWatch();
  const r = feed(w, Array(10).fill(30));
  assert.ok(r.every((x) => x === false));
});

test("createFpsWatch: 29.9 fps counts as low", () => {
  const w = createFpsWatch();
  const r = feed(w, Array(8).fill(29.9));
  assert.equal(r[7], true);
});

test("createFpsWatch: stays true once triggered (caller latches; main.js sets autoLow = null)", () => {
  const w = createFpsWatch();
  feed(w, Array(8).fill(10));
  assert.equal(w.sample(10), true);
  assert.equal(w.sample(10), true);
});

test("createFpsWatch: reset() clears the count", () => {
  const w = createFpsWatch();
  feed(w, Array(7).fill(10));
  w.reset();
  const r = feed(w, Array(7).fill(10));
  assert.ok(r.every((x) => x === false));
});

test("createFpsWatch: custom seconds and minFps are honoured", () => {
  const w = createFpsWatch({ minFps: 50, seconds: 3 });
  assert.deepEqual(feed(w, [40, 40, 40]), [false, false, true]);
  const w2 = createFpsWatch({ minFps: 50, seconds: 3 });
  assert.deepEqual(feed(w2, [55, 55, 55]), [false, false, false]);
});

// ---- hud.js Graphics button (fake DOM) ----
const byId = {};
function makeEl(tag, className) {
  const classes = new Set(className ? className.split(" ") : []);
  let text = "";
  const e = {
    tag,
    children: [],
    listeners: {},
    style: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        const on = force === undefined ? !classes.has(c) : !!force;
        if (on) classes.add(c); else classes.delete(c);
      },
      contains(c) { return classes.has(c); },
    },
    get className() { return [...classes].join(" "); },
    set className(v) { classes.clear(); v.split(" ").forEach((c) => classes.add(c)); },
    get textContent() { return text; },
    set textContent(v) { text = String(v); },
    setAttribute() {},
    append(...nodes) { e.children.push(...nodes); },
    addEventListener(type, fn) { (e.listeners[type] ??= []).push(fn); },
    focus() {},
  };
  return e;
}
globalThis.document = {
  createElement(tag) { return makeEl(tag); },
  getElementById(id) { return (byId[id] ??= makeEl("div", id)); },
};
globalThis.window = { addEventListener() {} };
// Menu open() asks for animation frames; stub them so the test does not need a browser. Nothing is run.
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

let createHud;
before(async () => {
  ({ createHud } = await import("../src/ui/hud.js"));
});

function findAll(root, pred, out = []) {
  if (pred(root)) out.push(root);
  for (const c of root.children) findAll(c, pred, out);
  return out;
}

// Build a HUD with a fake saved graphics state; returns the Graphics button and the spies.
function newHud(initial = "high") {
  delete byId.ui;
  const state = { value: initial, toggles: 0 };
  const hud = createHud({
    max: 3,
    getGraphics: () => state.value,
    onToggleGraphics: () => { state.toggles++; state.value = state.value === "high" ? "low" : "high"; },
  });
  const root = byId.ui;
  const gfx = findAll(root, (n) => typeof n.textContent === "string" && n.textContent.startsWith("Graphics"))[0];
  assert.ok(gfx, "Graphics button exists in the pause menu");
  return { hud, gfx, state };
}

test("hud: Graphics button shows \"Graphics: High\" by default", () => {
  const { gfx } = newHud("high");
  assert.equal(gfx.textContent, "Graphics: High");
});

test("hud: Graphics button shows \"Graphics: Low\" when the state is low", () => {
  const { gfx } = newHud("low");
  assert.equal(gfx.textContent, "Graphics: Low");
});

test("hud: clicking Graphics calls onToggleGraphics and the label toggles High -> Low -> High", () => {
  const { gfx, state } = newHud("high");
  const click = gfx.listeners.click[0];
  click();
  assert.equal(state.toggles, 1, "onToggleGraphics called once");
  assert.equal(state.value, "low");
  assert.equal(gfx.textContent, "Graphics: Low");
  click();
  assert.equal(state.toggles, 2);
  assert.equal(state.value, "high");
  assert.equal(gfx.textContent, "Graphics: High");
});

test("hud: showPause refreshes the Graphics label from getGraphics", () => {
  const { hud, gfx, state } = newHud("high");
  state.value = "low"; // changed outside the menu (e.g. auto-Low)
  hud.showPause();
  assert.equal(gfx.textContent, "Graphics: Low");
  hud.hidePause();
});

test("hud: Graphics button is in the pause menu list between Sound and Back to title", () => {
  newHud("high");
  const root = byId.ui;
  const pauseScreen = root.children.find((c) => c.classList.contains("pause"));
  assert.ok(pauseScreen, "pause screen exists");
  const labels = pauseScreen.children.map((c) => c.textContent).filter((t) => typeof t === "string" && t.length);
  const gi = labels.findIndex((t) => t.startsWith("Graphics"));
  const si = labels.findIndex((t) => t.startsWith("Sound"));
  const bi = labels.indexOf("Back to title");
  assert.ok(si >= 0 && gi > si && bi > gi, `order: ${labels.join(" | ")}`);
});

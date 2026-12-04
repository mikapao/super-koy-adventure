// Gem counter "N / M" in src/ui/hud.js (T41).
// hud.js and util.js touch document / window only when createHud() runs, so this file stubs a minimal fake DOM
// first and then imports the module. Every DOM write is logged so the tests can show "no DOM touch".
// What the counter looks like on screen (position, pop animation) is NOT covered here.
// Run: node --test tests/hud-gems.test.mjs
import { test, before } from "node:test";
import assert from "node:assert/strict";

const log = []; // every write to the fake DOM: { op, target, detail }

function makeEl(tag, className) {
  const classes = new Set(className ? className.split(" ") : []);
  const attrs = {};
  let text = "";
  const e = {
    tag,
    children: [],
    listeners: {},
    offsetWidth: 0,
    style: new Proxy({}, {
      set(t, k, v) { log.push({ op: "style", target: e, detail: `${String(k)}=${v}` }); t[k] = v; return true; },
    }),
    classList: {
      add(c) { log.push({ op: "add", target: e, detail: c }); classes.add(c); },
      remove(c) { log.push({ op: "remove", target: e, detail: c }); classes.delete(c); },
      toggle(c, force) {
        const on = force === undefined ? !classes.has(c) : !!force;
        log.push({ op: on ? "add" : "remove", target: e, detail: c });
        if (on) classes.add(c); else classes.delete(c);
      },
      contains(c) { return classes.has(c); },
    },
    get className() { return [...classes].join(" "); },
    set className(v) { log.push({ op: "className", target: e, detail: v }); classes.clear(); v.split(" ").forEach((c) => classes.add(c)); },
    get textContent() { return text; },
    set textContent(v) { log.push({ op: "text", target: e, detail: String(v) }); text = String(v); },
    setAttribute(k, v) { attrs[k] = v; },
    append(...nodes) { e.children.push(...nodes); },
    addEventListener(type, fn) { (e.listeners[type] ??= []).push(fn); },
  };
  return e;
}

const byId = {};
globalThis.document = {
  createElement(tag) { return makeEl(tag); },
  getElementById(id) { return (byId[id] ??= makeEl("div", id)); },
};
globalThis.window = { addEventListener() {} };

let createHud;
before(async () => {
  ({ createHud } = await import("../src/ui/hud.js"));
});

// Find the first element under `root` whose class list has `cls`.
function find(root, cls) {
  if (root.classList.contains(cls)) return root;
  for (const c of root.children) {
    const hit = find(c, cls);
    if (hit) return hit;
  }
  return null;
}

// Build a fresh HUD and return its gem parts.
function newHud() {
  delete byId.ui; // fresh #ui root so each HUD gets its own elements
  const hud = createHud({ max: 3 });
  const root = byId.ui;
  const gemBox = find(root, "gemcount");
  const gemText = find(root, "gem-text");
  assert.ok(gemBox, "gem counter element is created");
  assert.ok(gemText, "gem text element is created");
  return { hud, gemBox, gemText };
}

const shownText = (gemText) => gemText.textContent;

test("setGems(0, 28) shows \"0 / 28\" and the counter is visible", () => {
  const { hud, gemBox, gemText } = newHud();
  hud.setGems(0, 28);
  assert.equal(shownText(gemText), "0 / 28");
  assert.equal(gemBox.style.display, "flex");
  assert.equal(gemBox.classList.contains("pop"), false, "no pop on the first value");
});

test("setGems(1, 28) updates to \"1 / 28\" and adds the pop class", () => {
  const { hud, gemBox, gemText } = newHud();
  hud.setGems(0, 28);
  const before = log.length;
  hud.setGems(1, 28);
  assert.equal(shownText(gemText), "1 / 28");
  assert.equal(gemBox.classList.contains("pop"), true, "pop class added on pickup");
  assert.ok(log.slice(before).some((w) => w.op === "add" && w.detail === "pop" && w.target === gemBox));
});

test("same numbers again do not touch the DOM and do not re-pop", () => {
  const { hud, gemBox, gemText } = newHud();
  hud.setGems(0, 28);
  hud.setGems(1, 28);
  const before = log.length;
  hud.setGems(1, 28);
  hud.setGems(1, 28);
  assert.equal(log.length, before, "no DOM writes when nothing changed");
  assert.equal(shownText(gemText), "1 / 28");
  assert.equal(gemBox.classList.contains("pop"), true);
});

test("setGems(0, 0) hides the counter", () => {
  const { hud, gemBox } = newHud();
  hud.setGems(0, 28);
  hud.setGems(0, 0);
  assert.equal(gemBox.style.display, "none");
});

test("a new run (back to 0 / M) shows 0 without a pop", () => {
  const { hud, gemBox, gemText } = newHud();
  hud.setGems(0, 28);
  hud.setGems(3, 28);
  // Pop class from the last pickup is still on the element. Check that the reset does not add it again.
  const before = log.length;
  hud.setGems(0, 28);
  assert.equal(shownText(gemText), "0 / 28");
  assert.equal(gemBox.style.display, "flex");
  assert.equal(
    log.slice(before).some((w) => w.op === "add" && w.detail === "pop"),
    false,
    "reset does not add the pop class",
  );
});

test("a new run after a finished stage: 0 / M from a fresh HUD shows no pop", () => {
  const { hud, gemBox, gemText } = newHud();
  hud.setGems(2, 28);
  const { hud: hud2, gemBox: box2, gemText: text2 } = newHud();
  const before = log.length;
  hud2.setGems(0, 28);
  assert.equal(shownText(text2), "0 / 28");
  assert.equal(box2.classList.contains("pop"), false);
  assert.equal(log.slice(before).some((w) => w.op === "add" && w.detail === "pop"), false);
  assert.ok(gemBox && gemText && hud);
});

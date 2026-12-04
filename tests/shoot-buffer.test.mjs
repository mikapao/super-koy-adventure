// Shoot press latch in src/core/input.js (T39). A tap on Shoot, KeyJ or gamepad B is latched on the press
// and handed out once by takeShootPress(), so a tap between two readInput() calls is not lost.
// Uses the same fake window/document/navigator as tests/input.test.mjs. Real touch and pad hardware are not covered.
// Run: node --test tests/shoot-buffer.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

const listeners = {};
const els = {};
let pads = [];

function fakeEl(id) {
  return { id, style: {}, classList: { add() {}, remove() {} }, contains() { return false; } };
}
globalThis.window = {
  innerWidth: 1000,
  innerHeight: 600,
  addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
};
globalThis.document = {
  documentElement: { requestFullscreen() { return Promise.resolve(); } },
  getElementById(id) { return (els[id] ??= fakeEl(id)); },
  addEventListener() {},
};
globalThis.screen = { orientation: { lock() { return Promise.resolve(); } } };
Object.defineProperty(globalThis, "navigator", {
  value: { maxTouchPoints: 5, getGamepads: () => pads },
  configurable: true,
  writable: true,
});

let readInput, takeShootPress;
before(async () => {
  ({ readInput, takeShootPress } = await import("../src/core/input.js"));
});

const fire = (type, ev) => (listeners[type] || []).forEach((fn) => fn(ev));
const key = (code, repeat = false) => ({ code, repeat, preventDefault() {} });
const ptr = (pointerId, clientX, clientY, target = null) => ({ pointerId, clientX, clientY, target, pointerType: "touch" });
const pad = (o = {}) => ({ connected: true, axes: [0, 0, 0, 0], buttons: [], ...o });
const btn = (pressed) => ({ pressed });

const KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight", "KeyJ"];

// Clean state before every test: no keys, no touches, an idle connected pad, and no latched press left over.
beforeEach(() => {
  pads = [pad()];
  for (const c of KEYS) fire("keyup", key(c));
  for (const id of [1, 2, 3, 4]) fire("pointerup", ptr(id, 0, 0));
  readInput();
  takeShootPress();
});

// ---- Touch Shoot button ----

test("touch Shoot: pointerdown and pointerup both between two readInput() calls still latch one press", () => {
  readInput();
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  fire("pointerup", ptr(4, 900, 400));
  const mid = readInput();
  assert.equal(mid.shoot, false, "the button is already up, so the level signal is false");
  assert.equal(takeShootPress(), true, "the tap is still there for the game to take");
  assert.equal(takeShootPress(), false, "handed out once");
});

test("touch Shoot: readInput() does not consume the latched press", () => {
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  readInput();
  readInput();
  assert.equal(takeShootPress(), true);
});

test("touch Shoot: holding the button gives one press and a held level, not a new press each frame", () => {
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  assert.equal(readInput().shoot, true);
  assert.equal(takeShootPress(), true);
  assert.equal(readInput().shoot, true);
  assert.equal(takeShootPress(), false, "no new latch while the finger stays down");
  fire("pointerup", ptr(4, 900, 400));
});

test("touch Shoot: a second tap after the first was taken latches again", () => {
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  fire("pointerup", ptr(4, 900, 400));
  assert.equal(takeShootPress(), true);
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  fire("pointerup", ptr(4, 900, 400));
  assert.equal(takeShootPress(), true);
});

test("touch: a tap on the joystick side does not latch a shot", () => {
  fire("pointerdown", ptr(1, 200, 300));
  fire("pointerup", ptr(1, 200, 300));
  readInput();
  assert.equal(takeShootPress(), false);
});

// ---- Keyboard J ----

test("keyboard J: keydown between two readInput() calls latches one press; keyup does not add another", () => {
  readInput();
  fire("keydown", key("KeyJ"));
  fire("keyup", key("KeyJ"));
  readInput();
  assert.equal(takeShootPress(), true);
  assert.equal(takeShootPress(), false);
});

test("keyboard J: an auto-repeat keydown (no keyup in between) does not latch again", () => {
  fire("keydown", key("KeyJ"));
  assert.equal(takeShootPress(), true, "first press latches");
  fire("keydown", key("KeyJ", true));   // auto-repeat
  fire("keydown", key("KeyJ", true));
  assert.equal(takeShootPress(), false, "repeats do not latch");
  assert.equal(readInput().shoot, true, "the level is still held");
});

test("keyboard J: a repeat keydown after a held J that was already taken does not latch", () => {
  fire("keydown", key("KeyJ"));
  readInput();
  takeShootPress();
  fire("keydown", key("KeyJ", true));
  assert.equal(takeShootPress(), false);
});

// ---- Gamepad B (button 1) ----

test("gamepad B: a press edge latches once; holding B does not latch again", () => {
  pads = [pad({ buttons: [, btn(true)] })];
  readInput();
  assert.equal(takeShootPress(), true);
  readInput();
  assert.equal(takeShootPress(), false, "still held, no new edge");
  pads = [pad({ buttons: [, btn(false)] })];
  readInput();
  pads = [pad({ buttons: [, btn(true)] })];
  readInput();
  assert.equal(takeShootPress(), true, "release and press again is a new edge");
});

test("gamepad B: a press and release between two readInput() calls still latches one press", () => {
  pads = [pad({ buttons: [, btn(true)] })];
  readInput();
  pads = [pad({ buttons: [, btn(false)] })];
  readInput();
  assert.equal(takeShootPress(), true);
});

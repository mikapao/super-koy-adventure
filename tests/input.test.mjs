// Input helpers in src/core/input.js (T02): touch joystick dead zone, touch buttons, keyboard, gamepad.
// input.js reads window, document and navigator when it loads, so this file stubs those globals first and
// drives the handlers it registers. Real touch, real gamepad hardware and the touch-button flash are NOT
// covered here (see the report's browser checklist).
// Run: node --test tests/input.test.mjs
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
const fullscreenCalls = [];
const orientationLocks = [];
// Fullscreen mock (T67): requestFullscreen resolves, or rejects while fsRefuse is true. fullscreenElement is the
// current full-screen element (null = windowed). userActivation.isActive models Chrome's user activation.
const fsState = { refuse: false, activation: false };
globalThis.document = {
  fullscreenElement: null,
  documentElement: {
    requestFullscreen() {
      fullscreenCalls.push(1);
      return fsState.refuse ? Promise.reject(new Error("refused")) : Promise.resolve();
    },
  },
  getElementById(id) { return (els[id] ??= fakeEl(id)); },
  addEventListener() {},
};
globalThis.screen = { orientation: { lock(o) { orientationLocks.push(o); return Promise.resolve(); } } };
Object.defineProperty(globalThis, "navigator", {
  value: {
    maxTouchPoints: 5,
    getGamepads: () => pads,
    get userActivation() { return { isActive: fsState.activation }; },
  },
  configurable: true,
  writable: true,
});

let readInput;
before(async () => {
  ({ readInput } = await import("../src/core/input.js"));
});

const fire = (type, ev) => (listeners[type] || []).forEach((fn) => fn(ev));
const key = (code) => ({ code, preventDefault() {} });
const ptr = (pointerId, clientX, clientY, target = null) => ({ pointerId, clientX, clientY, target, pointerType: "touch" });
const pad = (o = {}) => ({ connected: true, axes: [0, 0, 0, 0], buttons: [], ...o });
const btn = (pressed) => ({ pressed });
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

const KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight", "KeyJ"];

// Clean state before every test: no keys, no touches, one idle connected pad (so its jump edge is cleared).
beforeEach(() => {
  pads = [pad()];
  for (const c of KEYS) fire("keyup", key(c));
  for (const id of [1, 2, 3, 4]) fire("pointerup", ptr(id, 0, 0));
  readInput();
});

// Touch the left half at (200, 300), then drag by (dx, dy). Returns the input.
function stickAt(dx, dy) {
  fire("pointerdown", ptr(1, 200, 300));
  fire("pointermove", ptr(1, 200 + dx, 300 + dy));
  return readInput();
}

// ---- Touch joystick ----

test("touch stick: moves of 5 px (inside the 10 % dead zone) give zero", () => {
  const i = stickAt(5, 0);
  assert.equal(i.x, 0);
  assert.equal(i.y, 0);
});

test("touch stick: 7 px just outside the dead zone gives a small value, not a jump to 0.1", () => {
  const i = stickAt(7, 0);
  // m = 7/60 = 0.1167; output = (m - 0.1) / 0.9
  assert.ok(near(i.x, (7 / 60 - 0.1) / 0.9, 1e-9), `x=${i.x}`);
});

test("touch stick: half deflection (30 px) gives (0.5 - 0.1) / 0.9 to the right", () => {
  const i = stickAt(30, 0);
  assert.ok(near(i.x, 0.4 / 0.9, 1e-9), `x=${i.x}`);
  assert.equal(i.y, 0);
});

test("touch stick: dragging up is forward (y positive), dragging left is x negative", () => {
  const up = stickAt(0, -30);
  assert.ok(near(up.y, 0.4 / 0.9, 1e-9) && up.x === 0, `up x=${up.x} y=${up.y}`);
  fire("pointerup", ptr(1, 0, 0));
  const left = stickAt(-30, 0);
  assert.ok(near(left.x, -0.4 / 0.9, 1e-9) && left.y === 0, `left x=${left.x} y=${left.y}`);
});

test("touch stick: a drag past the 60 px radius is clamped to full deflection", () => {
  const right = stickAt(200, 0);
  assert.ok(near(right.x, 1) && right.y === 0, `x=${right.x} y=${right.y}`);
  fire("pointerup", ptr(1, 0, 0));
  const down = stickAt(0, 200);
  assert.ok(near(down.y, -1) && down.x === 0, `down x=${down.x} y=${down.y}`);
});

test("touch stick: diagonal at the edge keeps its magnitude (no square-root overshoot)", () => {
  const i = stickAt(42, -42); // length 59.4 px, just inside the radius
  const m = Math.hypot(42, 42) / 60;
  assert.ok(near(Math.hypot(i.x, i.y), (m - 0.1) / 0.9, 1e-6), `len=${Math.hypot(i.x, i.y)}`);
  assert.ok(near(i.x, i.y, 1e-9), `x=${i.x} y=${i.y} should be equal`);
});

test("touch stick: releasing the finger returns it to zero", () => {
  stickAt(30, 0);
  fire("pointerup", ptr(1, 0, 0));
  const i = readInput();
  assert.equal(i.x, 0);
  assert.equal(i.y, 0);
});

test("touch stick: a touch on the right half does not start the stick", () => {
  fire("pointerdown", ptr(1, 700, 300));
  fire("pointermove", ptr(1, 760, 300));
  const i = readInput();
  assert.equal(i.x, 0);
});

test("touch stick: a second finger on the left does not take over an active stick", () => {
  fire("pointerdown", ptr(1, 200, 300));
  fire("pointermove", ptr(1, 230, 300)); // stick at +30 px
  fire("pointerdown", ptr(2, 100, 300)); // second finger, left half
  fire("pointermove", ptr(2, 100, 200)); // moving it must not change the stick
  const i = readInput();
  assert.ok(near(i.x, 0.4 / 0.9, 1e-9) && i.y === 0, `x=${i.x} y=${i.y}`);
});

// ---- Touch buttons and multi-touch ----

test("touch: move (stick) and jump (button) at the same time both work", () => {
  fire("pointerdown", ptr(1, 200, 300));
  fire("pointermove", ptr(1, 230, 300));
  fire("pointerdown", ptr(2, 900, 500, els["btn-jump"]));
  const first = readInput();
  assert.ok(near(first.x, 0.4 / 0.9, 1e-9), `stick x=${first.x}`);
  assert.equal(first.jumpPressed, true, "jump press on first frame");
  assert.equal(first.jumpHeld, true, "jump held");
  const second = readInput();
  assert.equal(second.jumpPressed, false, "jump press fires once");
  assert.equal(second.jumpHeld, true);
  assert.ok(near(second.x, 0.4 / 0.9, 1e-9), "stick still active");
});

test("touch: releasing the jump button clears jumpHeld", () => {
  fire("pointerdown", ptr(2, 900, 500, els["btn-jump"]));
  assert.equal(readInput().jumpHeld, true);
  fire("pointerup", ptr(2, 900, 500));
  assert.equal(readInput().jumpHeld, false);
});

// T50: sprint was removed. There is no sprint button; touching the jump and shoot buttons never sets sprint.
test("touch: no sprint (T50): touching jump and shoot leaves sprint false", () => {
  fire("pointerdown", ptr(3, 900, 500, els["btn-jump"]));
  const jump = readInput();
  assert.equal(jump.jumpPressed, true, "jump still works");
  assert.equal(jump.sprint, false, "jump does not sprint");
  fire("pointerup", ptr(3, 900, 500));
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  const shoot = readInput();
  assert.equal(shoot.shoot, true, "shoot still works");
  assert.equal(shoot.sprint, false, "shoot does not sprint");
  fire("pointerup", ptr(4, 900, 400));
});

test("touch: shoot button sets shoot while held", () => {
  fire("pointerdown", ptr(4, 900, 400, els["btn-shoot"]));
  assert.equal(readInput().shoot, true);
  fire("pointerup", ptr(4, 900, 400));
  assert.equal(readInput().shoot, false);
});

// ---- Fullscreen (T67) ----
// Full screen is requested from a touch pointerup (an activation event), never from a touch pointerdown.
// Each test resets the fullscreen mock first and leaves it reset, so the other tests are not affected.
const settle = () => new Promise((r) => setImmediate(r));
function fsReset() {
  fullscreenCalls.length = 0;
  orientationLocks.length = 0;
  fsState.refuse = false;
  fsState.activation = false;
  document.fullscreenElement = null;
}
const mouse = (pointerId, clientX, clientY) => ({ ...ptr(pointerId, clientX, clientY), pointerType: "mouse" });

test("fullscreen (a): a touch pointerdown does not request full screen, even with user activation", async () => {
  fsReset();
  fsState.activation = true;
  fire("pointerdown", ptr(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 0, `requestFullscreen calls: ${fullscreenCalls.length}`);
  fsReset();
});

test("fullscreen (b): a touch pointerup with user activation requests full screen", async () => {
  fsReset();
  fsState.activation = true;
  fire("pointerup", ptr(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 1, `requestFullscreen calls: ${fullscreenCalls.length}`);
  fsReset();
});

test("fullscreen (c): no request while document.fullscreenElement is set", async () => {
  fsReset();
  fsState.activation = true;
  document.fullscreenElement = { nodeName: "HTML" };
  fire("pointerup", ptr(1, 900, 500));
  fire("pointerup", ptr(2, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 0, `requestFullscreen calls: ${fullscreenCalls.length}`);
  fsReset();
});

test("fullscreen (d): after a rejected request, the next touch pointerup retries", async () => {
  fsReset();
  fsState.activation = true;
  fsState.refuse = true;
  fire("pointerup", ptr(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 1, `first attempt calls: ${fullscreenCalls.length}`);
  fsState.refuse = false;
  fire("pointerup", ptr(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 2, `calls after retry: ${fullscreenCalls.length}`);
  assert.ok(orientationLocks.includes("landscape"), `locks: ${JSON.stringify(orientationLocks)}`);
  fsReset();
});

test("fullscreen (e): after a successful request a landscape lock is attempted", async () => {
  fsReset();
  fsState.activation = true;
  fire("pointerup", ptr(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 1, `requestFullscreen calls: ${fullscreenCalls.length}`);
  assert.deepEqual(orientationLocks, ["landscape"], `locks: ${JSON.stringify(orientationLocks)}`);
  fsReset();
});

test("fullscreen (f): a mouse pointerup does not request full screen", async () => {
  fsReset();
  fsState.activation = true;
  fire("pointerup", mouse(1, 900, 500));
  await settle();
  assert.equal(fullscreenCalls.length, 0, `requestFullscreen calls: ${fullscreenCalls.length}`);
  fsReset();
});

// ---- Keyboard (desktop testing) ----

test("keyboard: Space is a jump press once, and held after that", () => {
  fire("keydown", key("Space"));
  const first = readInput();
  assert.equal(first.jumpPressed, true);
  assert.equal(first.jumpHeld, true);
  const second = readInput();
  assert.equal(second.jumpPressed, false);
  assert.equal(second.jumpHeld, true);
  fire("keyup", key("Space"));
  assert.equal(readInput().jumpHeld, false);
});

test("keyboard: key auto-repeat (second keydown with no keyup) does not queue a second jump", () => {
  fire("keydown", key("Space"));
  fire("keydown", key("Space"));
  assert.equal(readInput().jumpPressed, true);
  assert.equal(readInput().jumpPressed, false);
});

test("keyboard: WASD and arrows map to x/y", () => {
  fire("keydown", key("KeyW"));
  assert.equal(readInput().y, 1);
  fire("keyup", key("KeyW"));
  fire("keydown", key("ArrowLeft"));
  assert.equal(readInput().x, -1);
  fire("keyup", key("ArrowLeft"));
  fire("keydown", key("KeyD"));
  assert.equal(readInput().x, 1);
});

test("keyboard: diagonal W+D is normalised to length 1", () => {
  fire("keydown", key("KeyW"));
  fire("keydown", key("KeyD"));
  const i = readInput();
  assert.ok(near(Math.hypot(i.x, i.y), 1, 1e-9), `len=${Math.hypot(i.x, i.y)}`);
  assert.ok(near(i.x, Math.SQRT1_2) && near(i.y, Math.SQRT1_2));
});

// T50: Shift no longer sprints. J still shoots.
test("keyboard: Shift does not sprint (T50) and J is shoot", () => {
  fire("keydown", key("ShiftLeft"));
  fire("keydown", key("KeyJ"));
  const i = readInput();
  assert.equal(i.sprint, false, "Shift does not sprint");
  assert.equal(i.shoot, true);
  fire("keyup", key("ShiftLeft"));
  fire("keyup", key("KeyJ"));
});

test("combined: keyboard right plus a full stick right is clamped to length 1", () => {
  fire("keydown", key("KeyD"));
  stickAt(200, 0);
  const i = readInput();
  assert.ok(near(i.x, 1) && near(i.y, 0), `x=${i.x} y=${i.y}`);
});

// ---- Gamepad ----

test("gamepad: stick 0.5 right gives (0.5 - 0.15) / 0.85", () => {
  pads = [pad({ axes: [0.5, 0, 0, 0] })];
  const i = readInput();
  assert.ok(near(i.x, 0.35 / 0.85, 1e-9), `x=${i.x}`);
  assert.equal(i.y, 0);
});

test("gamepad: stick inside the 15 % dead zone gives zero", () => {
  pads = [pad({ axes: [0.1, 0.05, 0, 0] })];
  const i = readInput();
  assert.equal(i.x, 0);
  assert.equal(i.y, 0);
});

test("gamepad: full deflection right is 1, and stick up (axis -1) is forward (y = 1)", () => {
  pads = [pad({ axes: [1, 0, 0, 0] })];
  assert.ok(near(readInput().x, 1));
  pads = [pad({ axes: [0, -1, 0, 0] })];
  const up = readInput();
  assert.ok(near(up.y, 1) && up.x === 0, `y=${up.y}`);
});

test("gamepad: a disconnected pad is ignored", () => {
  pads = [pad({ connected: false, axes: [1, 0, 0, 0] })];
  assert.equal(readInput().x, 0);
});

test("gamepad: A (button 0) is a jump press on the edge, and held while down", () => {
  pads = [pad({ buttons: [btn(true)] })];
  const first = readInput();
  assert.equal(first.jumpPressed, true);
  assert.equal(first.jumpHeld, true);
  const second = readInput();
  assert.equal(second.jumpPressed, false, "no new press while still held");
  assert.equal(second.jumpHeld, true);
  pads = [pad({ buttons: [btn(false)] })];
  assert.equal(readInput().jumpHeld, false);
});

// T50: RT and X no longer sprint. B still shoots.
test("gamepad: B (button 1) shoots; RT (7) and X (2) do not sprint (T50)", () => {
  pads = [pad({ buttons: [, btn(true)] })];
  assert.equal(readInput().shoot, true);
  pads = [pad({ buttons: [, , , , , , , btn(true)] })];
  assert.equal(readInput().sprint, false, "RT does not sprint");
  pads = [pad({ buttons: [, , btn(true)] })];
  assert.equal(readInput().sprint, false, "X does not sprint");
  pads = [pad()];
});

test("gamepad: touch UI hides while a pad is in use and comes back on the next touch", () => {
  fire("pointerdown", ptr(5, 900, 500)); // a touch shows the touch UI first (earlier tests may have hidden it)
  assert.equal(els.touch.style.display, "block", "touch UI shown after a touch");
  fire("pointerup", ptr(5, 900, 500));
  pads = [pad({ axes: [1, 0, 0, 0] })];
  readInput();
  assert.equal(els.touch.style.display, "none", "hidden while pad in use");
  fire("pointerdown", ptr(5, 900, 500));
  assert.equal(els.touch.style.display, "block", "back on touch");
  fire("pointerup", ptr(5, 900, 500));
});

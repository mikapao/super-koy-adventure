// Input: keyboard (desktop), touch (floating joystick + buttons) and gamepad.
// Every source feeds the same shape: { x, y, jumpPressed, jumpHeld, sprint, shoot }.
import { requestFullscreenLandscape } from "../ui/util.js";
const keys = new Set();
let kbJumpQueued = false;
// A shoot press (key down, touch down, pad button edge) is latched here until main.js takes it, so a tap
// shorter than one frame (or one that lands during the cooldown) is never lost.
let shootPressLatched = false;
export function takeShootPress() { const p = shootPressLatched; shootPressLatched = false; return p; }
// T76: the gate's interaction button (touch), E / Enter (keyboard) and gamepad Y / triangle (button 3), latched the same way.
let interactLatched = false;
export function takeInteractPress() { const p = interactLatched; interactLatched = false; return p; }

// T102: while the fishing minigame is open (setDirCapture(true)) arrow / WASD key presses, d-pad presses and stick flicks are queued as
// "up" | "down" | "left" | "right" and main.js takes them with takeDirPresses(). Off the rest of the time (no queue growth while walking).
let dirCapture = false, dirQueue = [];
export function setDirCapture(on) { dirCapture = !!on; dirQueue = []; confirmLatched = false; }
export function takeDirPresses() { const q = dirQueue; dirQueue = []; return q; }
// T104: while an overlay captures directions, Enter / Space / E and pad A / Y are a "confirm" press (the memory cards), latched until taken.
let confirmLatched = false;
export function takeConfirmPress() { const p = confirmLatched; confirmLatched = false; return p; }
const KEY_DIR = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };

window.addEventListener("keydown", (e) => {
  if (dirCapture && KEY_DIR[e.code] && !keys.has(e.code)) dirQueue.push(KEY_DIR[e.code]);
  if (dirCapture && (e.code === "Enter" || e.code === "Space" || e.code === "KeyE") && !keys.has(e.code)) confirmLatched = true;
  if (e.code === "Space" && !keys.has("Space")) kbJumpQueued = true;
  if (e.code === "KeyJ" && !keys.has("KeyJ")) shootPressLatched = true;
  if ((e.code === "KeyE" || e.code === "Enter") && !keys.has(e.code)) interactLatched = true;
  keys.add(e.code);
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

// T82: camera turning (area stages only; main.js ignores it elsewhere). Drags add degrees here until the next readInput().
const TURN_DEG_PER_PX = 0.4, KEY_TURN_DEG_S = 120, PAD_TURN_DEG_S = 150, PAD_TURN_DEAD = 0.2;
let dragTurnDeg = 0;
let camTurnAcc = 0; // key / stick / drag degrees since main.js last took them
export function takeCamTurn() { const t = camTurnAcc; camTurnAcc = 0; return t; }
let lastReadMs = 0;
const camDrag = { id: null, x: 0 }; // the finger or mouse button that is turning the camera

const down = (...c) => c.some((k) => keys.has(k));

// ---- Touch ----
const STICK_RADIUS = 60; // px
const DEAD_ZONE = 0.1;

const ui = document.getElementById("touch");
const stickBase = document.getElementById("stick-base");
const stickKnob = document.getElementById("stick-knob");
const btns = { jump: document.getElementById("btn-jump"), shoot: document.getElementById("btn-shoot"), interact: document.getElementById("btn-interact") };
// T76: shown (pops in) while Mikoy stands in front of the gate. Touch buttons only; the DOM hint over the gate is in ui/hud.js.
export function setInteractButton(on, kind = "gate") { // kind "talk": speech-bubble icon (a villager); "fish" (T102): fishing rod; "sled" (T111): the sled; else the gate arch
  btns.interact.classList.toggle("show", !!on);
  if (on) {
    btns.interact.classList.toggle("talk", kind === "talk");
    btns.interact.classList.toggle("fish", kind === "fish");
    btns.interact.classList.toggle("sled", kind === "sled"); // T111: the sled icon
    btns.interact.setAttribute("aria-label", kind === "talk" ? "Talk" : kind === "fish" ? "Fish" : kind === "sled" ? "Ride the sled" : "Open the gate");
  }
}

const touch = {
  stickId: null, ox: 0, oy: 0, x: 0, y: 0,
  buttons: new Map(), // pointerId -> button name
  jumpQueued: false,
  shootFlash: 0,
};
let padActive = false;
ui.style.display = navigator.maxTouchPoints > 0 ? "block" : "none";

function showTouchUi(show) {
  ui.style.display = show ? "block" : "none";
}

function setStick(px, py) {
  let dx = px - touch.ox, dy = py - touch.oy;
  const len = Math.hypot(dx, dy);
  if (len > STICK_RADIUS) { dx = (dx / len) * STICK_RADIUS; dy = (dy / len) * STICK_RADIUS; }
  const m = Math.hypot(dx, dy) / STICK_RADIUS;
  if (m < DEAD_ZONE) { touch.x = 0; touch.y = 0; }
  else {
    // Rescale so the output rises smoothly from 0 just outside the dead zone.
    const s = (m - DEAD_ZONE) / (1 - DEAD_ZONE) / m;
    touch.x = dx / STICK_RADIUS * s;
    touch.y = -dy / STICK_RADIUS * s; // screen up = forward
  }
  stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function endStick() {
  touch.stickId = null;
  touch.x = 0; touch.y = 0;
  stickBase.style.display = "none";
}

function buttonAt(target) {
  for (const [name, el] of Object.entries(btns)) if (el === target || el.contains(target)) return name;
  return null;
}

// T67: full screen is requested from a touch pointerup (an activation event; pointerdown is not one for touch). The
// shared helper does nothing while already full screen, so every finger lift retries after a failure or after the
// player left full screen. The lifted touch already did its game job on pointerdown, so nothing is pressed twice.
window.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") requestFullscreenLandscape("pointerup"); });

window.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") {
    if ((e.button === 0 || e.button === 2) && camDrag.id === null && !buttonAt(e.target)) { camDrag.id = e.pointerId; camDrag.x = e.clientX; }
    return;
  }
  padActive = false;
  showTouchUi(true);
  const name = buttonAt(e.target);
  if (name) {
    touch.buttons.set(e.pointerId, name);
    btns[name].classList.add("on");
    if (name === "jump") touch.jumpQueued = true;
    if (name === "shoot") { touch.shootFlash = 0.15; shootPressLatched = true; }
    if (name === "interact") interactLatched = true;
    return;
  }
  if (touch.stickId === null && e.clientX < window.innerWidth / 2) {
    touch.stickId = e.pointerId;
    touch.ox = e.clientX; touch.oy = e.clientY;
    stickBase.style.display = "block";
    stickBase.style.left = `${e.clientX - STICK_RADIUS}px`;
    stickBase.style.top = `${e.clientY - STICK_RADIUS}px`;
    setStick(e.clientX, e.clientY);
  } else if (e.clientX >= window.innerWidth / 2 && camDrag.id === null) { // T82: the right half turns the camera
    camDrag.id = e.pointerId; camDrag.x = e.clientX;
  }
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerId === touch.stickId) setStick(e.clientX, e.clientY);
  if (e.pointerId === camDrag.id) { dragTurnDeg += (e.clientX - camDrag.x) * TURN_DEG_PER_PX; camDrag.x = e.clientX; }
});

function release(e) {
  if (e.pointerId === touch.stickId) endStick();
  if (e.pointerId === camDrag.id) camDrag.id = null;
  const name = touch.buttons.get(e.pointerId);
  if (name) {
    touch.buttons.delete(e.pointerId);
    btns[name].classList.remove("on");
  }
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);

// No scroll, zoom, context menu or selection.
// Exception: a finger drag inside a scrolling panel (the dev panel on a phone) may scroll it.
for (const type of ["touchmove", "gesturestart", "contextmenu", "selectstart", "dblclick"]) {
  document.addEventListener(type, (e) => {
    if (type === "touchmove" && e.target instanceof Element && e.target.closest(".dev-box")) return;
    e.preventDefault();
  }, { passive: false });
}

const touchHeld = (name) => [...touch.buttons.values()].includes(name);

// ---- Gamepad ----
const pad = { jumpWas: false, shootWas: false, interactWas: false, dirsWas: [false, false, false, false] };
const PAD_DIR_NAME = ["up", "down", "left", "right"];
const PAD_DEAD = 0.15;

function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of pads) {
    if (!g || !g.connected) continue;
    let x = g.axes[0] || 0, y = -(g.axes[1] || 0);
    const m = Math.hypot(x, y);
    if (m < PAD_DEAD) { x = 0; y = 0; }
    else { const s = (Math.min(m, 1) - PAD_DEAD) / (1 - PAD_DEAD) / m; x *= s; y *= s; }
    const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed);
    const jump = b(0);
    const shoot = b(1);
    const interact = b(3);
    if (dirCapture && ((b(0) && !pad.jumpWas) || (b(3) && !pad.interactWas))) confirmLatched = true; // T104: A / Y confirm
    if (dirCapture) { // T102: d-pad or the left stick flicked past 0.6 = one press (edge)
      const now = [b(12) || y > 0.6, b(13) || y < -0.6, b(14) || x < -0.6, b(15) || x > 0.6];
      now.forEach((v, i) => { if (v && !pad.dirsWas[i]) dirQueue.push(PAD_DIR_NAME[i]); });
      pad.dirsWas = now;
    } else pad.dirsWas = [false, false, false, false];
    const turn = Math.abs(g.axes[2] || 0) < PAD_TURN_DEAD ? 0 : g.axes[2];
    const any = turn !== 0 || x !== 0 || y !== 0 || jump || shoot || interact;
    const out = { x, y, jumpHeld: jump, jumpPressed: jump && !pad.jumpWas, shoot, any, turn };
    pad.jumpWas = jump;
    if (shoot && !pad.shootWas) shootPressLatched = true;
    pad.shootWas = shoot;
    if (interact && !pad.interactWas) interactLatched = true;
    pad.interactWas = interact;
    return out;
  }
  return null;
}

// Returns raw stick-style input: x right, y up (away from camera).
export function readInput() {
  const g = readPad();
  if (g && g.any && !padActive) { padActive = true; showTouchUi(false); }

  let x = (down("KeyD", "ArrowRight") ? 1 : 0) - (down("KeyA", "ArrowLeft") ? 1 : 0);
  let y = (down("KeyW", "ArrowUp") ? 1 : 0) - (down("KeyS", "ArrowDown") ? 1 : 0);
  x += touch.x; y += touch.y;
  if (g) { x += g.x; y += g.y; }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }

  // T82: camera turn in degrees (right = positive): Q / R, right stick X, plus the drags; main.js reads it with takeCamTurn().
  const nowMs = performance.now();
  const dtRead = lastReadMs ? Math.min(0.1, (nowMs - lastReadMs) / 1000) : 0;
  lastReadMs = nowMs;
  camTurnAcc += ((down("KeyR") ? 1 : 0) - (down("KeyQ") ? 1 : 0)) * KEY_TURN_DEG_S * dtRead + (g ? g.turn * PAD_TURN_DEG_S * dtRead : 0) + dragTurnDeg;
  dragTurnDeg = 0;

  const jumpPressed = kbJumpQueued || touch.jumpQueued || !!(g && g.jumpPressed);
  kbJumpQueued = false;
  touch.jumpQueued = false;

  const shoot = keys.has("KeyJ") || touchHeld("shoot") || !!(g && g.shoot);
  if (touch.shootFlash > 0 || shoot) btns.shoot.classList.add("flash");
  else btns.shoot.classList.remove("flash");
  if (touch.shootFlash > 0) touch.shootFlash = Math.max(0, touch.shootFlash - 1 / 60);

  return {
    x, y,
    jumpPressed,
    jumpHeld: keys.has("Space") || touchHeld("jump") || !!(g && g.jumpHeld),
    sprint: false, // sprint was removed (T50); the field stays so the controller contract is unchanged
    shoot,
  };
}

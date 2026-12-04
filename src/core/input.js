// Input: keyboard (desktop), touch (floating joystick + buttons) and gamepad.
// Every source feeds the same shape: { x, y, jumpPressed, jumpHeld, sprint, shoot }.
const keys = new Set();
let kbJumpQueued = false;
// A shoot press (key down, touch down, pad button edge) is latched here until main.js takes it, so a tap
// shorter than one frame (or one that lands during the cooldown) is never lost.
let shootPressLatched = false;
export function takeShootPress() { const p = shootPressLatched; shootPressLatched = false; return p; }

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !keys.has("Space")) kbJumpQueued = true;
  if (e.code === "KeyJ" && !keys.has("KeyJ")) shootPressLatched = true;
  keys.add(e.code);
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

const down = (...c) => c.some((k) => keys.has(k));

// ---- Touch ----
const STICK_RADIUS = 60; // px
const DEAD_ZONE = 0.1;

const ui = document.getElementById("touch");
const stickBase = document.getElementById("stick-base");
const stickKnob = document.getElementById("stick-knob");
const btns = { jump: document.getElementById("btn-jump"), sprint: document.getElementById("btn-sprint"), shoot: document.getElementById("btn-shoot") };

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

let fullscreenTried = false;
function tryFullscreen() {
  if (fullscreenTried) return;
  fullscreenTried = true;
  const el = document.documentElement;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen() : null;
    if (p && p.then) {
      p.then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); }).catch(() => {});
    }
  } catch (e) { /* fullscreen not allowed, ignore */ }
}

window.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") return;
  padActive = false;
  showTouchUi(true);
  tryFullscreen();
  const name = buttonAt(e.target);
  if (name) {
    touch.buttons.set(e.pointerId, name);
    btns[name].classList.add("on");
    if (name === "jump") touch.jumpQueued = true;
    if (name === "shoot") { touch.shootFlash = 0.15; shootPressLatched = true; }
    return;
  }
  if (touch.stickId === null && e.clientX < window.innerWidth / 2) {
    touch.stickId = e.pointerId;
    touch.ox = e.clientX; touch.oy = e.clientY;
    stickBase.style.display = "block";
    stickBase.style.left = `${e.clientX - STICK_RADIUS}px`;
    stickBase.style.top = `${e.clientY - STICK_RADIUS}px`;
    setStick(e.clientX, e.clientY);
  }
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerId === touch.stickId) setStick(e.clientX, e.clientY);
});

function release(e) {
  if (e.pointerId === touch.stickId) endStick();
  const name = touch.buttons.get(e.pointerId);
  if (name) {
    touch.buttons.delete(e.pointerId);
    btns[name].classList.remove("on");
  }
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);

// No scroll, zoom, context menu or selection.
for (const type of ["touchmove", "gesturestart", "contextmenu", "selectstart", "dblclick"]) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

const touchHeld = (name) => [...touch.buttons.values()].includes(name);

// ---- Gamepad ----
const pad = { jumpWas: false, shootWas: false };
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
    const sprint = b(7) || b(2);
    const shoot = b(1);
    const any = x !== 0 || y !== 0 || jump || sprint || shoot;
    const out = { x, y, jumpHeld: jump, jumpPressed: jump && !pad.jumpWas, sprint, shoot, any };
    pad.jumpWas = jump;
    if (shoot && !pad.shootWas) shootPressLatched = true;
    pad.shootWas = shoot;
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
    sprint: down("ShiftLeft", "ShiftRight") || touchHeld("sprint") || !!(g && g.sprint),
    shoot,
  };
}

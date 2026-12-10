// Pure player movement logic. No Babylon imports.
import { horizontalRate } from "./ice.js";
// Axes: moveX is world x, moveY is world z (camera-relative input already resolved by the caller).

export function createController(spec) {
  const p = spec.player || spec;
  return {
    p,
    vx: 0, vy: 0, vz: 0,
    coyote: 0,
    buffer: 0,
    jumping: false,   // currently in the rising part of a jump
    cut: false,       // variable-jump cut already applied
  };
}

function approach(v, target, rate) {
  if (v < target) return Math.min(v + rate, target);
  return Math.max(v - rate, target);
}

// `surface` (T109, optional): "ice" = slippery floor under the feet (logic/ice.js); anything else is the normal floor.
// `push` (T112, optional): { x, z } m/s of wind (logic/wind.js) added to the returned horizontal velocity only; the stored velocity is
// her own, so she keeps her control and the push ends the moment the gust does.
export function step(state, input, dt, grounded, surface = null, push = null) {
  const p = state.p;

  // Horizontal: accelerate toward target velocity, decelerate when no input.
  let mx = input.moveX || 0, mz = input.moveY || 0;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const speed = input.sprint ? p.sprintSpeed : p.walkSpeed;
  const tx = mx * speed, tz = mz * speed;
  const rate = horizontalRate(p, surface, len > 0, state.vx, state.vz, mx, mz) * dt;
  const dvx = tx - state.vx, dvz = tz - state.vz;
  const dist = Math.hypot(dvx, dvz);
  if (dist <= rate || dist === 0) {
    state.vx = tx; state.vz = tz;
  } else {
    state.vx += (dvx / dist) * rate;
    state.vz += (dvz / dist) * rate;
  }

  // Ground contact only counts when not moving up (so a fresh jump is not "grounded").
  const onGround = grounded && state.vy <= 0;
  if (onGround) {
    state.coyote = p.coyoteTime;
    state.vy = 0;
    state.jumping = false;
    state.cut = false;
  } else {
    state.coyote = Math.max(0, state.coyote - dt);
  }

  state.buffer = input.jumpPressed ? p.jumpBuffer : Math.max(0, state.buffer - dt);

  let jumped = false;
  if (state.buffer > 0 && (onGround || state.coyote > 0)) {
    state.vy = Math.sqrt(2 * p.gravity * p.jumpHeight);
    state.buffer = 0;
    state.coyote = 0;
    state.jumping = true;
    state.cut = false;
    jumped = true;
  } else if (!onGround) {
    const g = state.vy < 0 ? p.gravity * p.fallGravityMultiplier : p.gravity;
    state.vy -= g * dt;
  }

  // Variable jump height: releasing early cuts the rise once.
  if (state.jumping && !state.cut && !input.jumpHeld && state.vy > 0 && !jumped) {
    state.vy *= p.jumpCutMultiplier;
    state.cut = true;
  }

  return { vx: state.vx + (push ? push.x : 0), vy: state.vy, vz: state.vz + (push ? push.z : 0), jumped };
}

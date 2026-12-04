// Pure motion rules for the moving set pieces (team/02_design.md "New set pieces"). No Babylon, no DOM.
// Times are game seconds. Used by world/collision.js (platform boxes), actors/hazards.js (drawing) and the
// set pieces (limits).
//
// Moving platform def (made by the movingPlatform set piece):
//   { from: { x, y, z }, to: { x, y, z }, w, h, d, period, pause, phase, yaw? }
//   yaw (optional, radians like obox) turns the box: w along its local x, d along its local z (collision.js).
//   from / to = top-centre of the platform at its two ends (y = top surface); w / d = size in x / z; h = thickness.
//   One cycle (period s): pause at `from`, slide to `to`, pause at `to`, slide back. Constant speed while sliding.
//
// Rolling lane def (made by the rollingLane set piece):
//   { from: { x, y, z }, to: { x, y, z }, length, radius, speed, rest }
//   from = where each log appears (y = floor top), to = where it pops; length = log length across the lane.
//   A log shakes for ROLL.warn s at `from`, rolls to `to` at `speed`, pops, then the lane rests `rest` s.

export const MOVER = { pause: 0.8, minPeriod: 4, maxPeriod: 6, maxSpeed: 1.5 };
export const ROLL = { warn: 1.5, pop: 0.35, maxSpeed: 3, minSpeed: 1, hold: 3, rest: 2 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Seconds spent sliding one way.
export function travelTime(def) {
  return Math.max(0.1, def.period / 2 - def.pause);
}

// Distance (m, x/y/z) between the two ends.
export function travelDistance(def) {
  return Math.hypot(def.to.x - def.from.x, def.to.y - def.from.y, def.to.z - def.from.z);
}

// Sliding speed in m/s.
export function platformSpeed(def) {
  return travelDistance(def) / travelTime(def);
}

// 0 at `from`, 1 at `to`, at game time t.
export function platformProgress(def, t) {
  const P = def.period, pause = def.pause, T = travelTime(def);
  const u = ((((t + (def.phase || 0)) % P) + P) % P);
  if (u < pause) return 0;
  if (u < pause + T) return (u - pause) / T;
  if (u < 2 * pause + T) return 1;
  return clamp(1 - (u - 2 * pause - T) / T, 0, 1);
}

// Top-centre { x, y, z } of the platform at game time t.
export function platformAt(def, t) {
  const k = platformProgress(def, t);
  return {
    x: def.from.x + (def.to.x - def.from.x) * k,
    y: def.from.y + (def.to.y - def.from.y) * k,
    z: def.from.z + (def.to.z - def.from.z) * k,
  };
}

// ---- Rolling logs ----

// Logic state for one lane's log. It doubles as a shot target ({ x, y, z, alive, radius }, see logic/shot.js).
// phase: "rest" (nothing shown) -> "warn" (shaking at `from`) -> "roll" -> "pop" -> "rest" ...
export function createRoller(def) {
  return {
    roller: true, phase: "rest", t: def.rest ?? ROLL.rest, s: 0, popped: "end",
    x: def.from.x, y: def.from.y, z: def.from.z, alive: false, radius: 0.7,
  };
}

// Advances the log by dt. `feet` (optional) = the player's feet; while the player is within ROLL.hold metres
// of the spot where logs appear, no new log is released (the warning keeps shaking instead).
export function stepRoller(r, def, dt, feet) {
  const near = !!feet && Math.hypot(feet.x - def.from.x, feet.z - def.from.z) < ROLL.hold && Math.abs(feet.y - def.from.y) < 2;
  const len = Math.hypot(def.to.x - def.from.x, def.to.z - def.from.z);
  r.t += dt;
  if (r.phase === "rest") {
    if (r.t >= (def.rest ?? ROLL.rest) && !near) { r.phase = "warn"; r.t = 0; r.s = 0; }
  } else if (r.phase === "warn") {
    if (r.t >= ROLL.warn && !near) { r.phase = "roll"; r.t = 0; }
  } else if (r.phase === "roll") {
    r.s = Math.min(len, r.s + clamp(def.speed, ROLL.minSpeed, ROLL.maxSpeed) * dt);
    if (r.s >= len) { r.phase = "pop"; r.t = 0; r.popped = "end"; }
  } else if (r.phase === "pop") {
    if (r.t >= ROLL.pop) { r.phase = "rest"; r.t = 0; r.s = 0; }
  }
  const k = len > 0 ? r.s / len : 0;
  r.x = def.from.x + (def.to.x - def.from.x) * k;
  r.z = def.from.z + (def.to.z - def.from.z) * k;
  r.y = def.from.y + (def.to.y - def.from.y) * k;
  r.alive = r.phase === "warn" || r.phase === "roll";
  return r;
}

// A magic shot hit the log (1 hit pops it). Returns "defeated" or "ignored" (nothing to hit).
export function hitRoller(r) {
  if (!r.alive) return "ignored";
  r.phase = "pop"; r.t = 0; r.alive = false; r.popped = "shot";
  return "defeated";
}

// True when a rolling log touches the player. feet = { x, y, z }; player = { radius, height }.
// Slightly forgiving: a jump that clears most of the log counts as clear.
export function rollerTouches(r, def, feet, player) {
  if (r.phase !== "roll") return false;
  const dx = def.to.x - def.from.x, dz = def.to.z - def.from.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const ox = feet.x - r.x, oz = feet.z - r.z;
  const along = ox * ux + oz * uz, across = oz * ux - ox * uz;
  const rad = def.radius;
  if (Math.abs(along) > rad + player.radius * 0.7) return false;
  if (Math.abs(across) > def.length / 2 + player.radius * 0.5) return false;
  return feet.y < r.y + rad * 1.7 && feet.y + player.height > r.y;
}

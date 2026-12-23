// Pure motion rules for the moving set pieces (team/02_design.md "New set pieces"). No Babylon, no DOM.
// Times are game seconds. Used by world/collision.js (platform boxes), actors/hazards.js (drawing) and the
// set pieces (limits).
//
// Moving platform def (made by the movingPlatform set piece):
//   { from: { x, y, z }, to: { x, y, z }, w, h, d, period, pause, phase, yaw? }
//   yaw (optional, radians like obox) turns the box: w along its local x, d along its local z (collision.js).
//   from / to = top-centre of the platform at its two ends (y = top surface); w / d = size in x / z; h = thickness.
//   One cycle (period s): pause at `from`, slide to `to`, pause at `to`, slide back. Constant speed while sliding.
//   T136b options (all optional; without them a platform moves exactly as before):
//     drift { sink, edge }  one way only: from `from` to `to` at constant speed over the whole period, then again from `from` (no pause; a
//                           Dessert Town candy log drifting down the caramel river). It is `sink` m lower at both ends of its run, rising
//                           over the first `edge` of the cycle and sinking over the last `edge` (0..0.5), so it comes up from under the
//                           water and goes back under (out in the haze), never popping in.
//     over [defs], lift     plain platform defs (copies of the rafts it crosses): while its footprint meets one of them at time t it is
//                           `lift` m higher (eased over LIFT_RAMP m before the touch), so a log rolls up onto a raft deck and across it.
//     sog                   a live soggy-raft state (logic/soggy.js createSoggy, attached at load): the top is `sog.dy` m lower (it sinks
//                           and comes back up; the motion along from -> to is unchanged).
//   T137 options (all optional; without them a platform moves exactly as before):
//     bob { amp, period }   a marshmallow island bobbing on the syrup: the top is amp * sin(2 PI (t + phase) / period) m higher (on top of the
//                           from -> to motion; a bobbing island that does not drift has from = to).
//     orbit { x, z, r, dir } the cone-cap turntable: the platform rides round the pivot (x, z) on radius r at constant speed, one turn per
//                           `period` s (dir +1 = clockwise seen from above, -1 = the other way; the angle starts at `a0` radians, 0 = +z), at
//                           from.y; the box keeps its yaw (only its centre moves), so it is a carousel pad, not a spinning box.
//   T139 option (optional; without it a platform moves exactly as before):
//     gate (true)           a Spoke 4 arch-gate door slab: it stands at `from` (closed) and slides to `to` (open) as its live `def.open`
//                           (0..1, set by the game from the seal state, logic/seals.js gateOpenK) says; game time does not move it.
//
// Rolling lane def (made by the rollingLane set piece):
//   { from: { x, y, z }, to: { x, y, z }, length, radius, speed, rest }
//   from = where each log appears (y = floor top), to = where it pops; length = log length across the lane.
//   A log shakes for ROLL.warn s at `from`, rolls to `to` at `speed`, pops, then the lane rests `rest` s.
//   T136d (optional): delay (s, default 0) = extra wait before the first release (several logs taking turns on one lane, rollingLane count).
//   T138 (optional): noHold (true) = the lane keeps its rhythm while she stands near `from` (a Cupcake Cliffs frosting drip sliding across a
//   switchback ledge: it starts on time, she times her crossing); without it a log waits while she is within ROLL.hold m, as before.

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
  if (def.gate) return clamp(def.open || 0, 0, 1); // T139: an arch-gate door (the seals open it)
  const u = ((((t + (def.phase || 0)) % P) + P) % P);
  if (def.drift) return u / P; // T136b: one way, constant speed
  if (u < pause) return 0;
  if (u < pause + T) return (u - pause) / T;
  if (u < 2 * pause + T) return 1;
  return clamp(1 - (u - 2 * pause - T) / T, 0, 1);
}

// Top-centre { x, y, z } of the platform at game time t.
export function platformAt(def, t) {
  if (def.orbit) { // T137: the cone-cap turntable
    const a = orbitAngle(def, t), o = def.orbit;
    return { x: o.x + Math.sin(a) * o.r, y: def.from.y + bobOffset(def, t), z: o.z + Math.cos(a) * o.r };
  }
  const k = platformProgress(def, t);
  const p = {
    x: def.from.x + (def.to.x - def.from.x) * k,
    y: def.from.y + (def.to.y - def.from.y) * k,
    z: def.from.z + (def.to.z - def.from.z) * k,
  };
  if (def.drift) { // T136b: under the water at both ends of the run
    const e = clamp(def.drift.edge ?? 0.1, 0.01, 0.5), f = clamp(Math.min(k, 1 - k) / e, 0, 1);
    p.y -= (def.drift.sink || 0) * (1 - f * f * (3 - 2 * f));
  }
  if (def.over && def.lift) p.y += def.lift * overLift(def, p, t); // T136b: up onto a raft deck
  if (def.sog) p.y -= def.sog.dy || 0; // T136b: a soggy raft dunking under
  if (def.bob) p.y += bobOffset(def, t); // T137: a bobbing marshmallow island
  return p;
}

// T137: the bob of a marshmallow island (0 without `bob`).
export function bobOffset(def, t) {
  const b = def.bob;
  if (!b || !(b.period > 0)) return 0;
  return (b.amp || 0) * Math.sin((2 * Math.PI * (t + (def.phase || 0))) / b.period);
}
// T137: the turntable's angle (radians, 0 = the pad straight +z of the pivot; like Babylon rotation.y: x = sin, z = cos) at time t.
export function orbitAngle(def, t) {
  const o = def.orbit;
  return (o.a0 || 0) + (o.dir === -1 ? -1 : 1) * (2 * Math.PI * (t + (def.phase || 0))) / def.period;
}

// T136b: how far (0..1) a drifting def at p is up on one of its `over` platforms at time t: 1 while their footprints overlap, easing to 0
// over LIFT_RAMP m of clearance.
export const LIFT_RAMP = 0.6;
export function overLift(def, p, t) {
  let best = 0;
  const yaw = def.yaw || 0;
  for (const o of def.over) {
    const q = platformAt(o, t), oy = o.yaw || 0, c = Math.cos(oy), s = Math.sin(oy);
    const dx = p.x - q.x, dz = p.z - q.z, lx = dx * c - dz * s, lz = dx * s + dz * c; // the def's centre in o's frame (collision.js oboxLocal)
    const rel = yaw - oy, rc = Math.abs(Math.cos(rel)), rs = Math.abs(Math.sin(rel));
    const ex = rc * def.w / 2 + rs * def.d / 2, ez = rs * def.w / 2 + rc * def.d / 2; // the def's half extents in o's frame
    const out = Math.max(0, Math.abs(lx) - o.w / 2 - ex, Math.abs(lz) - o.d / 2 - ez);
    const f = clamp(1 - out / LIFT_RAMP, 0, 1);
    best = Math.max(best, f * f * (3 - 2 * f));
  }
  return best;
}

// ---- Rolling logs ----

// Logic state for one lane's log. It doubles as a shot target ({ x, y, z, alive, radius }, see logic/shot.js).
// phase: "rest" (nothing shown) -> "warn" (shaking at `from`) -> "roll" -> "pop" -> "rest" ...
export function createRoller(def) {
  return {
    roller: true, phase: "rest", t: (def.rest ?? ROLL.rest) - (def.delay || 0), s: 0, popped: "end",
    x: def.from.x, y: def.from.y, z: def.from.z, alive: false, radius: 0.7,
  };
}

// Advances the log by dt. `feet` (optional) = the player's feet; while the player is within ROLL.hold metres
// of the spot where logs appear, no new log is released (the warning keeps shaking instead).
export function stepRoller(r, def, dt, feet) {
  const near = !def.noHold && !!feet && Math.hypot(feet.x - def.from.x, feet.z - def.from.z) < ROLL.hold && Math.abs(feet.y - def.from.y) < 2;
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

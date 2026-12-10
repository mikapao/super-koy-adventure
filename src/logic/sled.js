// T111: the Snow Mountain sled ride. Pure: no Babylon, no DOM, testable in Node.
// While she rides, the sled moves along the lane's centre line (`def.line`, [[x, y, z], ...], arc length = horizontal length) on its
// own; the stick only steers left / right inside the lane; jump = a small hop. Snowmen and small rocks (obstacles) in the lane only
// SLOW the sled for about a second and make a poof: there is no health in this module on purpose, a bump never hurts.
//   createLine(points)            -> { points, cum, length, at(s) }   at(s) = { x, y, z, tx, tz, slope } (slope > 0 = downhill)
//   createRide(def, spec?)        -> ride state, phase "ready" (the sled waits at the pad)
//   startRide(ride)               "ready" -> "riding"
//   stepRide(ride, { steer, jumpPressed }, dt) -> events [{ type: "hop" | "land" | "bump" | "end" }]
//   ridePose(ride)                -> { x, y, z, gy, yaw, pitch, roll, v, s, lat, h }
//   resetRide(ride)               back to the pad, obstacles back, phase "ready"
//   padPoint(ride)                the waiting sled { x, y, z, yaw }
//   dismountPoint(ride)           where she lands when she hops off at the end { x, y, z, yaw }
// def (made by setpieces/sled.js): { line, width, padS, endS, length, obstacles: [{ kind, s, lat, x, y, z, r, h }] }
export const SLED = {
  vMin: 7,          // m/s on a gentle slope
  vMax: 9,          // m/s on the steepest part (never scary)
  slopeGain: 10,    // extra m/s per unit of downhill slope
  accel: 4.5,       // m/s^2 speeding up
  decel: 25,        // m/s^2 when a bump slows the sled (a quick but soft drop)
  v0: 1.5,          // m/s the moment she sits down
  steerMax: 5.5,    // m/s sideways at full stick
  steerAccel: 18,   // m/s^2 sideways
  margin: 1.0,      // m kept between the sled's centre and the lane edge (the soft snow banks)
  hopV: 6.0,        // m/s up for a hop (about 1 m high, 0.7 s in the air: a low rock is cleared over about 0.3 s of timing)
  gravity: 17,      // m/s^2
  bumpSecs: 1.0,    // seconds a bump keeps the sled slow
  bumpFactor: 0.3,  // target speed multiplier while slow
  bodyR: 0.45,      // m radius of the sled for bumps
  brake: 3.5,       // m/s^2 on the run-out
  stopDist: 0.15,   // m from endS counts as stopped
  look: 6,          // m ahead for the slope that sets the speed
  reach: 2.8,       // m from the waiting sled where the ride button shows
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const approach = (v, target, rate) => (v < target ? Math.min(v + rate, target) : Math.max(v - rate, target));

export function createLine(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const length = cum[cum.length - 1];
  function at(s) {
    const t = clamp(s, 0, length);
    let lo = 0, hi = points.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= t) lo = m; else hi = m - 1; }
    const a = points[lo], b = points[lo + 1], len = cum[lo + 1] - cum[lo] || 1, f = clamp((t - cum[lo]) / len, 0, 1);
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / len, tz: (b[2] - a[2]) / len, slope: -(b[1] - a[1]) / len };
  }
  return { points, cum, length, at };
}

export function createRide(def, spec = {}) {
  const ride = {
    S: { ...SLED, ...spec },
    def,
    line: createLine(def.line),
    hw: def.width / 2,
    padS: def.padS,
    endS: def.endS,
    obstacles: def.obstacles.map((o, id) => ({ ...o, id, hit: false })),
    phase: "ready", s: 0, lat: 0, latV: 0, v: 0, h: 0, vy: 0, bumpT: 0, bumps: 0, time: 0,
  };
  resetRide(ride);
  return ride;
}

export function resetRide(ride) {
  ride.phase = "ready";
  ride.s = ride.padS; ride.lat = 0; ride.latV = 0; ride.v = 0; ride.h = 0; ride.vy = 0; ride.bumpT = 0; ride.bumps = 0; ride.time = 0;
  for (const o of ride.obstacles) o.hit = false;
}

export function startRide(ride) {
  if (ride.phase !== "ready") return false;
  ride.phase = "riding"; ride.v = ride.S.v0; ride.s = ride.padS; ride.lat = 0; ride.latV = 0; ride.h = 0; ride.vy = 0; ride.bumpT = 0; ride.time = 0;
  return true;
}

// The speed the sled wants at s: gentle on flat parts, a little faster on steep ones, slower while a bump lasts, braking on the run-out.
export function targetSpeed(ride) {
  const S = ride.S, here = ride.line.at(ride.s), ahead = ride.line.at(ride.s + S.look);
  const slope = clamp((here.y - ahead.y) / S.look, 0, 1);
  let t = clamp(S.vMin + S.slopeGain * slope, S.vMin, S.vMax);
  if (ride.bumpT > 0) t *= S.bumpFactor;
  const left = ride.endS - ride.s;
  if (left < 40) t = Math.min(t, Math.max(0.8, Math.sqrt(2 * S.brake * Math.max(0, left))));
  return t;
}

export function stepRide(ride, input, dt) {
  const events = [];
  if (ride.phase !== "riding" || !(dt > 0)) return events;
  const S = ride.S;
  ride.time += dt;
  // speed
  const target = targetSpeed(ride);
  ride.v = approach(ride.v, target, (ride.v > target ? S.decel : S.accel) * dt);
  ride.bumpT = Math.max(0, ride.bumpT - dt);
  // steering inside the lane (the banks stop her softly at the edge)
  const lim = Math.max(0.5, ride.hw - S.margin);
  const steer = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
  ride.latV = approach(ride.latV, steer * S.steerMax, S.steerAccel * dt);
  ride.lat += ride.latV * dt;
  if (ride.lat > lim) { ride.lat = lim; ride.latV = Math.min(0, ride.latV); }
  if (ride.lat < -lim) { ride.lat = -lim; ride.latV = Math.max(0, ride.latV); }
  // hop
  if (input.jumpPressed && ride.h <= 0 && ride.vy <= 0) { ride.vy = S.hopV; events.push({ type: "hop" }); }
  if (ride.h > 0 || ride.vy > 0) {
    ride.vy -= S.gravity * dt;
    ride.h += ride.vy * dt;
    if (ride.h <= 0) { ride.h = 0; ride.vy = 0; events.push({ type: "land" }); }
  }
  // forward
  ride.s = Math.min(ride.endS, ride.s + ride.v * dt);
  // bumps: snowmen and rocks. A hop over a low rock clears it. No damage, ever.
  for (const o of ride.obstacles) {
    if (o.hit || Math.abs(o.s - ride.s) > o.r + S.bodyR + 0.5) continue;
    if (Math.hypot(o.s - ride.s, o.lat - ride.lat) >= o.r + S.bodyR) continue;
    if (ride.h >= o.h - 0.05) continue;
    o.hit = true;
    ride.bumpT = S.bumpSecs;
    ride.bumps++;
    events.push({ type: "bump", obstacle: o, damage: 0 });
  }
  // the end: stopped on the flat run-out
  if (ride.endS - ride.s <= S.stopDist) {
    ride.s = ride.endS; ride.v = 0; ride.latV = 0; ride.phase = "stopped";
    events.push({ type: "end" });
  }
  return events;
}

export function ridePose(ride) {
  const p = ride.line.at(ride.s);
  const rx = p.tz, rz = -p.tx; // the lane's right
  const ahead = ride.line.at(ride.s + 4);
  return {
    x: p.x + rx * ride.lat, y: p.y + ride.h, z: p.z + rz * ride.lat, gy: p.y,
    yaw: Math.atan2(p.tx, p.tz),
    pitch: Math.atan2(p.y - ahead.y, 4), // nose down on a descent
    roll: (ride.latV / ride.S.steerMax) * 0.12,
    v: ride.v, s: ride.s, lat: ride.lat, h: ride.h,
  };
}

export function padPoint(ride) {
  const p = ride.line.at(ride.padS), ahead = ride.line.at(ride.padS + 4);
  return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.tx, p.tz), pitch: Math.atan2(p.y - ahead.y, 4), roll: 0 };
}

// Where she lands after the ride: just ahead of the stopped sled, a little to its right, still on the lane.
export function dismountPoint(ride) {
  const s = Math.min(ride.line.length - 0.5, ride.s + 1.6), p = ride.line.at(s), lat = clamp(ride.lat + 1.3, -(ride.hw - 1), ride.hw - 1);
  return { x: p.x + p.tz * lat, y: p.y, z: p.z - p.tx * lat, yaw: Math.atan2(p.tx, p.tz) };
}

// True when feet (x, y, z) are within reach of the waiting sled.
export function nearPad(ride, feet) {
  if (ride.phase !== "ready") return false;
  const p = padPoint(ride);
  return Math.hypot(feet.x - p.x, feet.z - p.z) < ride.S.reach && Math.abs(feet.y - p.y) < 1.5;
}

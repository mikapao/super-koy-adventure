// T111: the Snow Mountain sled ride. Pure: no Babylon, no DOM, testable in Node.
// While she rides, the sled moves along the lane's centre line (`def.line`, [[x, y, z], ...], arc length = horizontal length) on its
// own; the stick only steers left / right inside the lane; jump = a small hop. Snowmen and small rocks (obstacles) in the lane
// SLOW the sled for about a second and make a poof. T132: a bump and a pit fall each carry `damage: 1` (one event per obstacle / per
// fall); main.js turns that into one damagePlayer() (logic/health.js hazardHit). This module itself still holds no health.
//   createLine(points)            -> { points, cum, length, at(s) }   at(s) = { x, y, z, tx, tz, slope } (slope > 0 = downhill)
//   createRide(def, spec?)        -> ride state, phase "ready" (the sled waits at the pad)
//   startRide(ride)               "ready" -> "riding"
//   stepRide(ride, { steer, jumpPressed }, dt) -> events [{ type: "hop" | "land" | "bump" | "end" | "ramp" | "launch" | "pitfall" | "respawn" }]
//   ridePose(ride)                -> { x, y, z, gy, yaw, pitch, roll, v, s, lat, h }
//   resetRide(ride)               back to the pad, obstacles back, phase "ready"
//   padPoint(ride)                the waiting sled { x, y, z, yaw }
//   dismountPoint(ride)           where she lands when she hops off at the end { x, y, z, yaw }
// T117 pits: def.pits = [{ s0, s1, w, ramp: { s0, s1 (= pit s0, the lip), lat0, lat1, h } }] (arc length of the near lip and of the far lip; the
// lane is broken between them). The ramp covers only lat0..lat1 of the lane. A sled whose centre is inside that range when it reaches
// ramp.s0 rides the ramp (locked to its sides, h rises to ramp.h) and at the lip LAUNCHES: an air phase of T seconds (T = (w + landAfter) / v,
// clamped to airMin..airMax) in which h(t) = ramp.h + vy t - airGravity t^2 / 2 lands it landAfter metres past the far lip; the stick steers
// at half strength, the hop does nothing. Anything else that is over the gap (no launch, a hop, a short flight) is a PITFALL: the sled
// sinks for fallSecs, then comes back riding respawnBack m before that ramp at respawnV m/s (T132: the pitfall event has damage: 1).
// def (made by setpieces/sled.js): { line, width, padS, endS, length, obstacles: [{ kind, s, lat, x, y, z, r, h }], pits }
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
  airGravity: 12,   // m/s^2 in a ramp flight (floaty)
  airSteer: 0.5,    // share of the steering that works in the air
  airMin: 0.9,      // s: shortest ramp flight
  airMax: 1.6,      // s: longest (only a slow sled needs more than about 1.3)
  landAfter: 2.5,   // m past the far lip where a normal ramp jump comes down
  rampEdge: 0.4,    // m: on the ramp the sled centre stays this far inside its sides
  lipGrace: 0.2,    // m past the near lip before an un-launched sled drops
  fallSecs: 1.1,    // s in the pit before the sled comes back
  respawnBack: 25,  // m before the ramp where it comes back
  respawnV: 4.5,    // m/s on coming back (it speeds up on the run-up)
  camRate: 3,       // 1/s: how fast the air camera blends in and out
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
    pits: def.pits || [],
    phase: "ready", s: 0, lat: 0, latV: 0, v: 0, h: 0, vy: 0, bumpT: 0, bumps: 0, time: 0, air: null, onRamp: null, fall: null, camF: 0, pitfalls: 0, jumps: 0,
  };
  resetRide(ride);
  return ride;
}

export function resetRide(ride) {
  ride.phase = "ready";
  ride.s = ride.padS; ride.lat = 0; ride.latV = 0; ride.v = 0; ride.h = 0; ride.vy = 0; ride.bumpT = 0; ride.bumps = 0; ride.time = 0;
  ride.air = null; ride.onRamp = null; ride.fall = null; ride.camF = 0; ride.pitfalls = 0; ride.jumps = 0;
  for (const o of ride.obstacles) o.hit = false;
}

export function startRide(ride) {
  if (ride.phase !== "ready") return false;
  ride.phase = "riding"; ride.v = ride.S.v0; ride.s = ride.padS; ride.lat = 0; ride.latV = 0; ride.h = 0; ride.vy = 0; ride.bumpT = 0; ride.time = 0;
  ride.air = null; ride.onRamp = null; ride.fall = null; ride.camF = 0;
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
  if (ride.fall) { stepFall(ride, dt, events); return events; }
  const air = ride.air, ramp = ride.onRamp ? ride.onRamp.ramp : null;
  // speed (held constant in a flight)
  if (!air) {
    const target = targetSpeed(ride);
    ride.v = approach(ride.v, target, (ride.v > target ? S.decel : S.accel) * dt);
  }
  ride.bumpT = Math.max(0, ride.bumpT - dt);
  // steering inside the lane (the banks stop her softly at the edge; on a ramp its sides; in the air half strength)
  let lo = -Math.max(0.5, ride.hw - S.margin), hi = -lo;
  if (ramp) { lo = Math.max(lo, ramp.lat0 + S.rampEdge); hi = Math.min(hi, ramp.lat1 - S.rampEdge); }
  const steer = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
  ride.latV = approach(ride.latV, steer * S.steerMax * (air ? S.airSteer : 1), S.steerAccel * dt);
  ride.lat += ride.latV * dt;
  if (ride.lat > hi) { ride.lat = hi; ride.latV = Math.min(0, ride.latV); }
  if (ride.lat < lo) { ride.lat = lo; ride.latV = Math.max(0, ride.latV); }
  // hop (not on a ramp, not in a flight)
  if (!air && !ramp) {
    if (input.jumpPressed && ride.h <= 0 && ride.vy <= 0) { ride.vy = S.hopV; events.push({ type: "hop" }); }
    if (ride.h > 0 || ride.vy > 0) {
      ride.vy -= S.gravity * dt;
      ride.h += ride.vy * dt;
      if (ride.h <= 0) { ride.h = 0; ride.vy = 0; events.push({ type: "land" }); }
    }
  }
  // forward
  const sPrev = ride.s;
  ride.s = Math.min(ride.endS, ride.s + ride.v * dt);
  // ramps and pits (T117)
  for (const pit of ride.pits) {
    const r = pit.ramp;
    if (!air && !ride.onRamp && sPrev < r.s0 && ride.s >= r.s0 && ride.s < pit.s0 && ride.lat >= r.lat0 && ride.lat <= r.lat1) {
      ride.onRamp = pit; ride.vy = 0; // the centre is on the ramp: it rides it (a hop in progress is cancelled)
      events.push({ type: "ramp", pit });
    }
  }
  if (ride.onRamp) {
    const pit = ride.onRamp, r = pit.ramp;
    ride.h = r.h * clamp((ride.s - r.s0) / (r.s1 - r.s0), 0, 1);
    if (ride.s >= r.s1) { // the lip: launch
      const T = clamp((pit.w + S.landAfter) / Math.max(1, ride.v), S.airMin, S.airMax);
      ride.air = { pit, t: 0, T };
      ride.vy = (S.airGravity * T) / 2 - ride.h / T; // lands (h = 0) exactly T seconds later
      ride.onRamp = null; ride.jumps++;
      events.push({ type: "launch", pit, T });
    }
  } else if (ride.air) {
    const f = ride.air;
    f.t += dt;
    ride.vy -= S.airGravity * dt;
    ride.h += ride.vy * dt;
    if (ride.h <= 0 && ride.vy < 0) {
      if (ride.s >= f.pit.s1) { ride.h = 0; ride.vy = 0; ride.air = null; events.push({ type: "land", soft: true, pit: f.pit }); }
      else { startFall(ride, f.pit, events); }
    }
  } else {
    for (const pit of ride.pits) if (ride.s > pit.s0 + S.lipGrace && ride.s < pit.s1) { startFall(ride, pit, events); break; } // over the gap without a launch (a hop does not carry it over)
  }
  if (ride.fall) { camBlend(ride, dt); return events; }
  // bumps: snowmen and rocks (on the ground). A hop over a low rock clears it. T132: a bump costs 1 heart (o.hit: one event per obstacle).
  if (!ride.air && !ride.onRamp) for (const o of ride.obstacles) {
    if (o.hit || Math.abs(o.s - ride.s) > o.r + S.bodyR + 0.5) continue;
    if (Math.hypot(o.s - ride.s, o.lat - ride.lat) >= o.r + S.bodyR) continue;
    if (ride.h >= o.h - 0.05) continue;
    o.hit = true;
    ride.bumpT = S.bumpSecs;
    ride.bumps++;
    events.push({ type: "bump", obstacle: o, damage: 1 });
  }
  // the end: stopped on the flat run-out
  if (ride.endS - ride.s <= S.stopDist) {
    ride.s = ride.endS; ride.v = 0; ride.latV = 0; ride.phase = "stopped";
    events.push({ type: "end" });
  }
  camBlend(ride, dt);
  return events;
}

function camBlend(ride, dt) { // 0 on the ground, up to 1 in a flight: the camera looks further ahead so the landing stays in view
  const target = ride.air ? 1 : ride.onRamp ? 0.6 : 0;
  ride.camF += (target - ride.camF) * Math.min(1, ride.S.camRate * dt);
}

function startFall(ride, pit, events) {
  ride.fall = { pit, t: 0, vy: 0 };
  ride.air = null; ride.onRamp = null; ride.vy = 0; ride.pitfalls++;
  events.push({ type: "pitfall", pit, damage: 1 }); // T132: a missed ramp costs 1 heart
}

// The sled sinks into the pit; after fallSecs it is back on the lane before the ramp, riding at respawnV.
function stepFall(ride, dt, events) {
  const S = ride.S, f = ride.fall, pit = f.pit;
  f.t += dt;
  f.vy -= S.gravity * dt;
  ride.h += f.vy * dt;
  ride.s = Math.min(pit.s1 - 0.6, ride.s + ride.v * 0.35 * dt);
  camBlend(ride, dt);
  if (f.t >= S.fallSecs) {
    ride.s = Math.max(ride.padS + 1, pit.ramp.s0 - S.respawnBack);
    ride.lat = 0; ride.latV = 0; ride.v = S.respawnV; ride.h = 0; ride.vy = 0; ride.bumpT = 0; ride.camF = 0;
    ride.fall = null;
    events.push({ type: "respawn", pit, s: ride.s });
  }
}

export function ridePose(ride) {
  const p = ride.line.at(ride.s);
  const rx = p.tz, rz = -p.tx; // the lane's right
  const ahead = ride.line.at(ride.s + 4);
  let pitch = Math.atan2(p.y - ahead.y, 4); // nose down on a descent
  if (ride.onRamp) pitch -= Math.atan(ride.onRamp.ramp.h / (ride.onRamp.ramp.s1 - ride.onRamp.ramp.s0)); // nose up on the ramp
  else if (ride.air) pitch += 0.5 * Math.atan2(-ride.vy, Math.max(1, ride.v)); // up on the way up, down on the way down
  else if (ride.fall) pitch += 0.6;
  return {
    x: p.x + rx * ride.lat, y: p.y + ride.h, z: p.z + rz * ride.lat, gy: p.y,
    yaw: Math.atan2(p.tx, p.tz),
    pitch,
    roll: (ride.latV / ride.S.steerMax) * 0.12,
    v: ride.v, s: ride.s, lat: ride.lat, h: ride.h, air: !!ride.air, onRamp: !!ride.onRamp, falling: !!ride.fall, camF: ride.camF,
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

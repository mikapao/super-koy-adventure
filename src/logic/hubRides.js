// T133: the three Dessert Town hub rides as pure functions of time (no Babylon, no DOM). main.js only copies the results to Mikoy.
//   bounceArc(def, t, start)   the Jelly Bounce Drum: a fixed arc (about 1.1 s, input locked, collision off) onto the drawbridge deck
//   createLift / stepLift      the Sundae Lift: a cabin that rides up / down its shaft (4 s ease with a small bob); it is a moving platform
//                              in the collision world, driven by liftMoverTime() (logic/movers.js platformAt maps that time to its height)
//   slidePath(def, t)          the Syrup Spiral Slide: a ¾-turn spiral down the outside of the cake drum (about 5 s, ease in / out)
// The defs come from world/dessert/hubPlan.js assembleHub(): hub.bounce, hub.lift, hub.slide.
// T137: the spoke bounce drums (Spoke 2 Marshmallow Meadow): a jelly drum in a rail stage is a disc piece with `drum: true` and `bounce` (m: how
// high a landing throws her over the drum top). Unlike the hub drum it is not a scripted ride: landing on it gives her an upward speed and
// she keeps her own steering in the air (the mid-air choice of the drum chain). padUnder / padSpeed are the rules; main.js and the tests
// apply them after each physics step. The drum look (breath, squash) reuses drumBreath / drumSquash.
// Positions are Mikoy's feet ({ x, y, z }); yaw is like Babylon rotation.y (she faces (sin yaw, cos yaw)).
import { travelTime } from "./movers.js";

export const BOUNCE = { dwell: 0.15, squash: 0.7, squashIn: 0.08, spring: 0.55 };
export const LIFT = { ride: 4, dwell: 0.6, bob: 0.03, bobHz: 1.5 };

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeInOut = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));

// ---- the Jelly Bounce Drum ----

/** Where the arc starts: her feet clamped onto the drum top (at most 1.8 m from its centre). */
export function bounceStart(def, feet) {
  const dx = feet.x - def.launch.x, dz = feet.z - def.launch.z, d = Math.hypot(dx, dz), lim = Math.min(1.8, def.drumR - 0.2);
  const k = d > lim ? lim / d : 1;
  return { x: def.launch.x + dx * k, y: def.launch.y, z: def.launch.z + dz * k };
}

/**
 * The bounce at t seconds after launch. Horizontal: a quadratic curve from the start through a control point behind the drum (away from
 * the wall) to the landing spot, so she swings out past the deck's lower edge before coming down on it. Vertical: one parabola through the
 * start, the apex (def.apex) and the landing height. Returns { x, y, z, yaw, u, done } (u = 0..1, done at t >= def.time).
 */
export function bounceArc(def, t, start = def.launch) {
  const u = clamp01(t / def.time), a = start, c = def.ctrl, b = def.land;
  const w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
  const x = w0 * a.x + w1 * c.x + w2 * b.x, z = w0 * a.z + w1 * c.z + w2 * b.z;
  const A = Math.max(def.apex, a.y + 0.1, b.y + 0.1);
  const ua = 1 / (1 + Math.sqrt((A - b.y) / (A - a.y))); // apex time so that y(0) = a.y and y(1) = b.y
  const k = (A - a.y) / (ua * ua);
  const y = A - k * (u - ua) * (u - ua);
  // facing: the curve's direction, or straight at the landing spot while she rises almost straight up
  const dx = 2 * (1 - u) * (c.x - a.x) + 2 * u * (b.x - c.x), dz = 2 * (1 - u) * (c.z - a.z) + 2 * u * (b.z - c.z);
  const toLand = Math.atan2(b.x - a.x, b.z - a.z);
  const yaw = u < 0.6 || Math.hypot(dx, dz) < 1e-6 ? toLand : Math.atan2(dx, dz);
  return { x, y, z, yaw, u, done: t >= def.time };
}

/** The drum's jelly top y-scale at `t` seconds after a launch (squash to 0.7, then a wobbly spring back); 1 after the spring. */
export function drumSquash(t) {
  if (!(t >= 0)) return 1;
  if (t < BOUNCE.squashIn) return 1 - (1 - BOUNCE.squash) * (t / BOUNCE.squashIn);
  const s = t - BOUNCE.squashIn;
  if (s >= BOUNCE.spring) return 1;
  const f = s / BOUNCE.spring;
  return 1 - (1 - BOUNCE.squash) * Math.cos(f * Math.PI * 2.5) * (1 - f) * (1 - f);
}

/** Idle breathing of the jelly top (y-scale 0.97 .. 1.03, about one breath per 2.4 s). */
export const drumBreath = (time) => 1 + 0.03 * Math.sin((time * Math.PI * 2) / 2.4);

// ---- the Sundae Lift ----

/** A lift at rest at the bottom (k = 0 bottom, 1 top). */
export function createLift(def) {
  return { def, phase: "bottom", k: 0, t: 0, from: 0, to: 0, dwell: 0, armed: true, rider: false, bob: 0, cogs: 0 };
}

/** The cabin floor's height (top of the cup floor) for the lift's state. */
export const liftHeight = (L) => L.def.bottomTop + (L.def.topTop - L.def.bottomTop) * L.k + L.bob;

/** The game time to give the collision world (collision.js update(t)) so that its platform (def.mover) stands at liftHeight(L). */
export function liftMoverTime(L) {
  const m = L.def.mover, span = L.def.topTop - L.def.bottomTop;
  const k = clamp01((liftHeight(L) - L.def.bottomTop) / span);
  return m.pause + k * travelTime(m);
}

/**
 * One step of the lift. `inp` = { inCup: her feet are on the cabin floor, level: "top" | "bottom" (where she is), blocked: an empty
 * cabin would come down on her (she stands in the shaft under it) }. Rules:
 *  - at rest: standing in the cup for LIFT.dwell s starts the ride (with her); after a ride she must step out once before it goes again.
 *  - at rest on the other level than hers: the empty cabin comes to her level (a call), unless it is blocked.
 *  - riding: k eases from one end to the other over LIFT.ride s, with a small bob (zero at both ends); an empty cabin waits while blocked.
 * Returns the events of this step: [{ type: "start", rider }, { type: "arrive", at, rider }].
 */
export function stepLift(L, dt, inp = {}) {
  const ev = [];
  L.cogs += dt * (L.phase === "moving" ? 2.4 : 0.35); // the cookie cogs turn slowly at rest, faster while it moves
  if (L.phase === "moving") {
    if (!(L.blockedWait = !L.rider && !!inp.blocked)) L.t += dt;
    const u = clamp01(L.t / LIFT.ride);
    L.k = L.from + (L.to - L.from) * easeInOut(u);
    L.bob = LIFT.bob * Math.sin(L.t * Math.PI * 2 * LIFT.bobHz) * Math.sin(Math.PI * u);
    if (u >= 1) {
      L.k = L.to; L.bob = 0;
      L.phase = L.to === 1 ? "top" : "bottom";
      L.armed = !L.rider; // a rider steps out first
      L.dwell = 0;
      ev.push({ type: "arrive", at: L.phase, rider: L.rider });
      L.rider = false;
    }
    return ev;
  }
  if (inp.inCup) {
    if (!L.armed) return ev;
    L.dwell += dt;
    if (L.dwell >= LIFT.dwell) { start(L, true); ev.push({ type: "start", rider: true }); }
    return ev;
  }
  L.armed = true; L.dwell = 0;
  if (inp.level && inp.level !== L.phase && !inp.blocked) { start(L, false); ev.push({ type: "start", rider: false }); }
  return ev;
}
function start(L, rider) {
  L.from = L.phase === "top" ? 1 : 0;
  L.to = 1 - L.from;
  L.t = 0; L.dwell = 0; L.rider = rider; L.phase = "moving";
}

/** True while an empty cabin moving down would reach her: she stands inside the shaft (x/z), not on it, below it and close under it. */
export function liftBlocked(L, feet, inShaftXZ, height = 1.2) {
  if (!inShaftXZ) return false;
  const top = liftHeight(L), bottomOfCabin = top - L.def.mover.h;
  return feet.y < top - 0.05 && bottomOfCabin - (feet.y + height) < 0.4;
}

// ---- the Syrup Spiral Slide ----

/** The point at arc length s (clamped) on the slide's polyline, with its direction. */
function along(def, s) {
  const { pts, cum } = def, L = cum[cum.length - 1];
  const q = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < q) i++;
  const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1, f = (q - cum[i - 1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, dx: b[0] - a[0], dz: b[2] - a[2] };
}

/** The slide at t seconds after the start: { x, y, z, yaw, u, done } (eases in and out over def.time). */
export function slidePath(def, t) {
  const u = clamp01(t / def.time), s = easeInOut(u) * def.length;
  const p = along(def, Math.max(s, 1e-6));
  return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.dx, p.dz), u, done: t >= def.time };
}

/**
 * T134d: the chute is down-only. When her feet stand on the chute (or its run-out, where it is still above the floor) the syrup is too
 * slippery: returns { x, z } m/s that carries her down the chute (toward the larger bearing), faster than she can walk up, else null.
 * Add it as the controller's `push` (her own control stays; a jump still hops, then she slips on landing).
 */
export const SLIDE_SLIP = 1.5; // m/s faster than her walk speed
export function slideSlip(def, feet, walkSpeed = 4) {
  const dx = feet.x, dz = feet.z, r = Math.hypot(dx, dz);
  if (r < def.r - def.w / 2 - 0.15 || r > def.r + def.w / 2 + 0.15) return null;
  const b = Math.atan2(dz, dx) * 180 / Math.PI;
  if (b < def.b0 || b > def.b1 + def.runout) return null;
  const y = def.yAt(b);
  if (y < 0.08 || Math.abs(feet.y - y) > 0.5) return null;
  const v = walkSpeed + SLIDE_SLIP, rad = b * Math.PI / 180;
  return { x: -Math.sin(rad) * v, z: Math.cos(rad) * v };
}

// ---- T137: the spoke bounce drums ----
export const PAD = { minBounce: 1, maxBounce: 5, onTop: 0.06 };
/** The drum (a `drum: true` disc piece) her feet stand on (her centre over its top, feet within PAD.onTop of it), or null. */
export function padUnder(pads, feet) {
  for (const d of pads) {
    const top = d.y + d.h / 2;
    if (Math.abs(feet.y - top) <= PAD.onTop && Math.hypot(feet.x - d.x, feet.z - d.z) <= d.r) return d;
  }
  return null;
}
/** The upward speed (m/s) a drum gives her: enough to rise `bounce` m (clamped to PAD) under `gravity` (config.player.gravity). */
export function padSpeed(pad, gravity) {
  const h = Math.max(PAD.minBounce, Math.min(PAD.maxBounce, Number(pad.bounce) || 2));
  return Math.sqrt(2 * gravity * h);
}
/** One physics step's drum rule on the controller state (logic/controller.js): standing on a drum (grounded, not rising) throws her up.
 *  Returns the drum that launched her, or null. Her horizontal speed and steering stay her own; the rise is never cut (jumping = false). */
export function padBounce(ctrl, pads, feet, grounded, gravity) {
  if (!pads.length || !grounded || ctrl.vy > 0) return null;
  const d = padUnder(pads, feet);
  if (!d) return null;
  ctrl.vy = padSpeed(d, gravity);
  ctrl.jumping = false; ctrl.cut = false; ctrl.coyote = 0; ctrl.buffer = 0;
  return d;
}

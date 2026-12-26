// T81: the fixed 3/4 adventure camera for area stages (the snow village). Pure: no Babylon, no DOM, testable in Node.
// (T82: it orbits Mikoy horizontally, see stepAreaYaw; pitch and height stay fixed.) It looks along `yaw` (0 = north, +z; 90 deg = east) from `distance` metres behind and `height` metres
// above a focus point. The focus trails Mikoy: inside a soft dead zone (`deadzone` m round the focus) she can move without
// the camera following; past it the focus is pulled to keep her on the zone's rim, and it eases there with exponential
// damping (`damping` per second). Movement stays screen-relative: stick up = along `yaw` = away from the camera.
import { closestOnRail } from "./rail.js";
export const AREA_CAMERA = { yaw: 0, distance: 7.2, height: 3.4, fov: 55, deadzone: 1.2, damping: 6, lookHeight: 1.7, turnDamping: 8 };
// T133: the Dessert Town hub preset (on top of AREA_CAMERA): further back and a little higher, looking a bit higher, so a 12 m tier wall
// in front of her reads as a wall with its top in view, and a ride (the 11 m bounce, the lift) stays framed while the focus follows y.
export const HUB_CAMERA = { distance: 9.5, height: 4.6, lookHeight: 2.2, fov: 55, deadzone: 1.0, damping: 5 };

// playerPos = Mikoy's feet { x, y, z }. prev = the focus returned last time ({ x, y, z }) or null (first frame / after a
// respawn: the camera snaps). spec = AREA_CAMERA values (missing keys use the defaults). dt = seconds since the last call.
// Returns { focus, position, lookAt } (plain { x, y, z } objects); pass `focus` back in as `prev`.
export function areaCameraTarget(playerPos, prev, spec = {}, dt = 1 / 60) {
  const s = { ...AREA_CAMERA, ...spec };
  let focus;
  if (!prev) {
    focus = { x: playerPos.x, y: playerPos.y, z: playerPos.z };
  } else {
    // Where the focus has to be at least so that she is inside the dead zone.
    let dx = playerPos.x - prev.x, dz = playerPos.z - prev.z;
    const d = Math.hypot(dx, dz);
    let tx = prev.x, tz = prev.z;
    if (d > s.deadzone) { tx = playerPos.x - (dx / d) * s.deadzone; tz = playerPos.z - (dz / d) * s.deadzone; }
    const k = 1 - Math.exp(-s.damping * Math.max(0, dt));
    focus = { x: prev.x + (tx - prev.x) * k, y: prev.y + (playerPos.y - prev.y) * k, z: prev.z + (tz - prev.z) * k };
  }
  const yaw = (s.yaw * Math.PI) / 180;
  const fx = Math.sin(yaw), fz = Math.cos(yaw); // looking direction on the ground
  return {
    focus,
    position: { x: focus.x - fx * s.distance, y: focus.y + s.height, z: focus.z - fz * s.distance },
    lookAt: { x: focus.x, y: focus.y + s.lookHeight, z: focus.z },
  };
}

// T82: the horizontal orbit. state = { yaw, target } in degrees (yaw 0 = north; turning right is positive). `turnDeg` is the
// input this frame (degrees). The target takes the input at once; the shown yaw eases to it with exponential damping, so
// turning is smooth and never snaps. Any angle is allowed. Returns a new state ({ yaw, target }).
export function stepAreaYaw(state, turnDeg, dt, damping = AREA_CAMERA.turnDamping) {
  const target = state.target + (turnDeg || 0);
  const k = 1 - Math.exp(-damping * Math.max(0, dt));
  return { yaw: state.yaw + (target - state.yaw) * k, target };
}

// ---- T110: the climb look-up for rail stages (the Snow Mountain cliff climb) ----
// On a climbing rail the camera pulls back and up a little and looks higher, so the next ledge above is visible. The strength
// `f` (0..1) follows the rail slope over the next `window` metres (only uphill counts: a flat run or a descent gives f = 0, so
// the forest and the sled run keep the normal camera). Pure: no Babylon, no DOM.
export const CLIMB_CAMERA = { window: 40, fullSlope: 0.05, lookUp: 3.2, pull: 3, lift: 1.2, ahead: 2.5 };

// Rail height at arc length t (points = [[x, y, z], ...]; clamped at both ends).
export function railHeightAt(points, t) {
  let run = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-9) continue;
    if (t <= run + len) return a[1] + (b[1] - a[1]) * Math.max(0, (t - run) / len);
    run += len;
  }
  return points.length ? points[points.length - 1][1] : 0;
}

// Climb strength 0..1 at rail distance t.
export function climbFactor(points, t, opts = CLIMB_CAMERA) {
  const o = { ...CLIMB_CAMERA, ...opts };
  const slope = (railHeightAt(points, t + o.window) - railHeightAt(points, t)) / o.window;
  const u = Math.max(0, Math.min(1, slope / o.fullSlope));
  return u * u * (3 - 2 * u);
}

// The camera spec of rail.js cameraTarget with the climb look-up added: `pos` = Mikoy ({ x, z } at least); `spec` = config.camera.
// Returns a new spec ({ distance, height, lookHeight, lookAhead raised by f * the CLIMB_CAMERA amounts }) and `f`.
export function climbCameraSpec(points, pos, spec, opts = CLIMB_CAMERA) {
  const o = { ...CLIMB_CAMERA, ...opts };
  const t = closestOnRail(points, pos).t, f = climbFactor(points, t, o);
  return { ...spec, distance: spec.distance + o.pull * f, height: spec.height + o.lift * f, lookHeight: spec.lookHeight + o.lookUp * f, lookAhead: spec.lookAhead + o.ahead * f, f };
}

// ---- T131: the follow camera on the summit lake (outside the Ice Wolf fight) ----
// The lake is a wide open round arena: with the normal lateralFollow (0.5) the rail camera leaves Mikha at the screen edge when she walks far
// off the rail (owner 2026-12-13: after the fight the camera must lock on her). On the plateau the camera follows her sideways in full
// (lateralFollow 1: straight behind her, still looking along the rail); over LAKE_FOLLOW.ramp m beyond the plateau's edge it eases back to `base`.
// lake = { x, z, plateau } (assemble.js wolfLake); feet = { x, z }. Pure.
export const LAKE_FOLLOW = { full: 1, ramp: 6 };
export function lakeLateralFollow(base, feet, lake) {
  if (!lake || !Number.isFinite(lake.x) || !Number.isFinite(lake.z)) return base;
  const r = Number.isFinite(lake.plateau) ? lake.plateau : lake.r || 0;
  const d = Math.hypot(feet.x - lake.x, feet.z - lake.z);
  if (d <= r) return LAKE_FOLLOW.full;
  if (d >= r + LAKE_FOLLOW.ramp) return base;
  return LAKE_FOLLOW.full + ((base - LAKE_FOLLOW.full) * (d - r)) / LAKE_FOLLOW.ramp;
}

// ---- T111: the sled ride camera (rail stages) ----
// Behind and a little above the sled, looking well down the lane so the next curve is visible. The same rail camera rule as the walk
// (rail.js cameraTarget), with these amounts instead of the config's: base = config.camera.
export const SLED_CAMERA = { distance: 5.2, height: 2.7, lookAhead: 8, lookHeight: 0.8, lateralFollow: 0.4 };
// T117: in a ramp flight (f = 1) the camera pulls back and up and looks further ahead so the landing past the pit stays in view; f blends 0..1.
export const SLED_AIR_CAMERA = { distance: 6.6, height: 3.6, lookAhead: 12, lookHeight: 1.2 };
export const sledCameraSpec = (base, f = 0) => {
  const k = Math.max(0, Math.min(1, f || 0)), out = { ...base, ...SLED_CAMERA };
  for (const key of Object.keys(SLED_AIR_CAMERA)) out[key] = SLED_CAMERA[key] !== undefined ? SLED_CAMERA[key] + (SLED_AIR_CAMERA[key] - SLED_CAMERA[key]) * k : out[key] + (SLED_AIR_CAMERA[key] - out[key]) * k;
  return out;
};

// ---- T128: the Ice Wolf fight camera (the summit lake, rail stage) ----
// A higher, wider camera behind Mikha that turns round the lake by itself so the wolf (and, in the lamp rounds, the lamp she is after, T130) stays
// in front of her, also when the action is behind her (owner feedback 2026-12-12). It never snaps: the heading eases toward the wanted one and
// its turn speed is capped (no motion sickness). The player can still turn it by hand (T82 controls: drag right half, Q / R, pad right stick):
// a manual offset on top of the auto heading, which eases back to 0 after `manualHold` seconds without input.
// Headings as everywhere: 0 = looking toward +z, PI/2 = +x. Pure: no Babylon, no DOM.
export const WOLF_CAMERA = {
  distance: 7.5,     // m behind Mikha (grows with the spread up to maxDistance)
  height: 6.0,       // m over her feet (grows with the distance; high enough to look over the 4.2 m ice pillars)
  spread: 0.16,      // extra metres back per metre between her and the point of interest
  maxDistance: 10.5,
  lookHeight: 1.0,   // the look point: over her feet ...
  lead: 0.3,         // ... moved ahead along the view by this share of her distance to the point of interest ...
  maxLead: 5,        // ... at most this far
  turnEase: 2.5,     // 1/s: how fast the heading closes the gap to the wanted one
  turnRate: 1.6,     // rad/s: the most it ever turns (about 90 degrees a second: half round in about 2.5 s)
  near: 3.0,         // m: closer than this the point of interest does not steer (it would swing round her)
  manualHold: 2.5,   // s without hand turning before the camera eases back to auto
  manualReturn: 0.8, // rad/s: the most the hand offset eases back per second
};

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A fresh fight camera looking along `yaw` (radians; e.g. the rail camera's heading at the fight start, so nothing snaps). */
export function wolfCameraInit(yaw = 0) {
  return { yaw: wrapPi(yaw || 0), offset: 0, idle: 0 };
}

/**
 * One step of the fight camera.
 * @param {{yaw:number, offset:number, idle:number}} state from wolfCameraInit / the last call
 * @param {{player:{x:number,y:number,z:number}, interest:Array<{x:number,z:number,w?:number}>, turn?:number}} input  interest = points to keep in
 *   view (weighted; e.g. the wolf w 1, the lamp she is after w 0.8); turn = hand turning this frame in radians (right = positive)
 * @param {number} dt seconds
 * @returns {{state:object, yaw:number, focus:{x:number,z:number}, position:{x:number,y:number,z:number}, lookAt:{x:number,y:number,z:number}}}
 */
export function stepWolfCamera(state, input, dt, spec = {}) {
  const s = { ...WOLF_CAMERA, ...spec };
  const p = input.player, t = Math.max(0, Number.isFinite(dt) ? dt : 0);
  let yaw = Number.isFinite(state.yaw) ? state.yaw : 0, offset = Number.isFinite(state.offset) ? state.offset : 0, idle = state.idle || 0;
  // the point of interest: the weighted middle of the interest points
  let cx = 0, cz = 0, sw = 0;
  for (const q of input.interest || []) { const w = q.w ?? 1; if (!(w > 0) || !Number.isFinite(q.x) || !Number.isFinite(q.z)) continue; cx += q.x * w; cz += q.z * w; sw += w; }
  const focus = sw > 0 ? { x: cx / sw, z: cz / sw } : { x: p.x + Math.sin(yaw), z: p.z + Math.cos(yaw) };
  const dx = focus.x - p.x, dz = focus.z - p.z, d = sw > 0 ? Math.hypot(dx, dz) : 0;
  // auto heading: from behind her toward the point of interest; eased, capped; weaker while it is close to her
  if (d > 1e-6) {
    const want = Math.atan2(dx, dz), gap = wrapPi(want - yaw);
    const u = Math.max(0, Math.min(1, (d - s.near) / s.near)), weight = u * u * (3 - 2 * u);
    const cap = s.turnRate * t;
    yaw = wrapPi(yaw + Math.max(-cap, Math.min(cap, gap * (1 - Math.exp(-s.turnEase * t)) * weight)));
  }
  // hand turning: an offset that eases back to 0 after a pause
  const turn = Number.isFinite(input.turn) ? input.turn : 0;
  if (turn !== 0) { offset = wrapPi(offset + turn); idle = 0; }
  else {
    idle += t;
    if (idle > s.manualHold && offset !== 0) {
      const back = Math.min(Math.abs(offset), Math.min(s.manualReturn * t, Math.max(Math.abs(offset) * (1 - Math.exp(-1.5 * t)), 0.05 * t)));
      offset -= Math.sign(offset) * back;
      if (Math.abs(offset) < 1e-4) offset = 0;
    }
  }
  const view = wrapPi(yaw + offset), fx = Math.sin(view), fz = Math.cos(view);
  const dist = Math.max(s.distance, Math.min(s.maxDistance, s.distance + s.spread * d));
  const height = s.height * (dist / s.distance);
  const lead = Math.min(s.maxLead, s.lead * d);
  return {
    state: { yaw, offset, idle },
    yaw: view,
    focus,
    position: { x: p.x - fx * dist, y: p.y + height, z: p.z - fz * dist },
    lookAt: { x: p.x + fx * lead, y: p.y + s.lookHeight, z: p.z + fz * lead },
  };
}

// ---- T163: the Magic Show fight camera (the castle theatre: a round stage 16 m across, the curtain at +z, the seats at -z) ----
// The Ice Wolf camera (stepWolfCamera: behind her, turning by itself toward the point of interest, eased and capped, hand turning eases back)
// tuned for the small stage: closer, a little lower, a narrower field of view (Puppupping and her copies read bigger), and kept on the audience
// side of the hall: the auto heading stays within yawLimit of north (it never swings round to look out from behind the curtain), the view
// (with a hand turn) within viewLimit, and the camera inside `bounds` (the hall's inside: it slides in along the view line when it would
// leave it). Point of interest (main.js): Act 1 every figure shown (all weigh the same: nothing gives the real one away), Act 2 her (+ the
// ball's red ring), Act 3 her + the puppets on the stage, dizzy her only.
export const PUPP_CAMERA = {
  distance: 6.0, height: 4.4, spread: 0.12, maxDistance: 7.6, lookHeight: 1.2, lead: 0.5, maxLead: 4.0,
  turnEase: 2.0, turnRate: 1.2, near: 2.5, manualHold: 2.5, manualReturn: 0.8,
  fov: 52,            // degrees (vertical; the castle's rail camera has 60)
  yawCenter: 0,       // radians: the auto heading's middle (north, toward the curtain)
  yawLimit: 1.05,     // radians each way for the auto heading (about 60 degrees)
  viewLimit: 1.7,     // radians each way for the view with a hand turn (about 97 degrees)
  bounds: { x0: -15, x1: 15, z0: -21, z1: 8.6 }, // the camera stays inside (world x / z), m
  minDistance: 2.5,   // m: the bounds never pull it closer than this
  floatLook: 2.3,     // m: the look height while she floats over the stage (Act 2: her, the bar and the balls in view)
  floatHeight: 4.0,   // m: the camera height then (a little lower: it looks up at her more)
};

/** The fight camera's spec overrides for the fight's phase (Act 2: she floats 2.4 m up: the view looks higher). */
export function puppCameraSpec(phase) {
  return phase === "act2" ? { lookHeight: PUPP_CAMERA.floatLook, height: PUPP_CAMERA.floatHeight } : {};
}

/** One step of the Magic Show fight camera: input / state as stepWolfCamera (wolfCameraInit for a fresh one). */
export function stepPuppCamera(state, input, dt, spec = {}) {
  const s = { ...PUPP_CAMERA, ...spec };
  const r = stepWolfCamera(state, input, dt, s);
  const c = s.yawCenter, p = input.player;
  const clampYaw = (a, lim) => c + Math.max(-lim, Math.min(lim, wrapPi(a - c)));
  const yaw = clampYaw(r.state.yaw, s.yawLimit);
  let offset = r.state.offset;
  const view = clampYaw(yaw + offset, s.viewLimit);
  offset = wrapPi(view - yaw);
  const fx = Math.sin(view), fz = Math.cos(view);
  const d0 = Math.hypot(r.position.x - p.x, r.position.z - p.z), h0 = r.position.y - p.y;
  let dist = d0;
  const B = s.bounds;
  if (B) { // slide in along the view line until the camera is inside the box
    const lim = (v, lo, hi, dir) => (dir > 1e-9 ? (v - lo) / dir : dir < -1e-9 ? (v - hi) / dir : Infinity); // how far back from p it may go
    dist = Math.min(dist, Math.max(0, lim(p.x, B.x0, B.x1, fx)), Math.max(0, lim(p.z, B.z0, B.z1, fz)));
    dist = Math.max(Math.min(s.minDistance, d0), dist);
  }
  const height = h0 * (d0 > 1e-6 ? Math.max(0.75, dist / d0) : 1);
  const lead = Math.hypot(r.lookAt.x - p.x, r.lookAt.z - p.z);
  return {
    state: { yaw, offset, idle: r.state.idle },
    yaw: view,
    focus: r.focus,
    position: { x: p.x - fx * dist, y: p.y + height, z: p.z - fz * dist },
    lookAt: { x: p.x + fx * lead, y: r.lookAt.y, z: p.z + fz * lead },
  };
}

// ---- T139b: camera zones on rail stages (Spoke 4's open seal courtyard) ----
// In a wide open place the rail follow camera loses her (it stays behind the rail and follows only half her sideways offset). A stage file may
// list `cameraZones`: [{ id, rect: { x, z, w, d, yaw } | poly: [[x, z], ...], y0?, y1?, view (deg, the area camera's look heading: 0 = north,
// 90 = east), camera?: { distance, height, lookHeight, deadzone, damping } }]. While her feet are inside a zone the game hands over to the
// area / hub-style follow camera (areaCameraTarget with ZONE_CAMERA on top of AREA_CAMERA + HUB_CAMERA, heading `view`, turnable like the
// hub); leaving it hands back to the rail camera. The hand-over blends both cameras over ZONE_CAMERA.blend s (eased, never a snap).
// rect: w across its local x, d along its local z, yaw like an obox (radians). Pure: no Babylon, no DOM. Stages without zones are unchanged.
export const ZONE_CAMERA = { blend: 0.6, distance: 8.5, height: 5.2, lookHeight: 1.3, deadzone: 0.7, damping: 6 };

/** Is the point { x, y, z } (her feet) inside the zone? */
export function inCameraZone(zone, p) {
  if (!zone || !p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  if (Number.isFinite(zone.y0) && !(p.y >= zone.y0)) return false;
  if (Number.isFinite(zone.y1) && !(p.y <= zone.y1)) return false;
  if (zone.rect) {
    const r = zone.rect, c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0), dx = p.x - r.x, dz = p.z - r.z;
    return Math.abs(dx * c - dz * s) <= r.w / 2 && Math.abs(dx * s + dz * c) <= r.d / 2;
  }
  if (Array.isArray(zone.poly) && zone.poly.length >= 3) { // even-odd rule
    let inside = false;
    for (let i = 0, j = zone.poly.length - 1; i < zone.poly.length; j = i++) {
      const [xi, zi] = zone.poly[i], [xj, zj] = zone.poly[j];
      if ((zi > p.z) !== (zj > p.z) && p.x < ((xj - xi) * (p.z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }
  return false;
}
/** The first zone that holds the point, or null. */
export function cameraZoneAt(zones, p) {
  for (const z of zones || []) if (inCameraZone(z, p)) return z;
  return null;
}
/**
 * One step of the zone hand-over. state = the last result (or null: a fresh stage), p = her feet, dt = s. opts.snap: jump straight to the
 * end state (a respawn / a teleport: the camera snaps anyway). Returns { zone (the zone in use: kept while it blends out), k (0..1 linear
 * progress), w (0..1 eased weight of the area camera), entered (true on the step she came in from outside) }.
 */
export function stepCameraZone(state, zones, p, dt, opts = {}) {
  const prev = state || { zone: null, k: 0 };
  const now = cameraZoneAt(zones, p), zone = now || (prev.k > 0 ? prev.zone : null);
  const blend = Math.max(1e-3, (zone && zone.blend) || ZONE_CAMERA.blend);
  let k = opts.snap ? (now ? 1 : 0) : prev.k + ((now ? 1 : -1) * Math.max(0, dt || 0)) / blend;
  k = Math.max(0, Math.min(1, k));
  const entered = !!now && (prev.k <= 0 || prev.zone !== now);
  return { zone: k > 0 || now ? (now || zone) : null, k, w: k * k * (3 - 2 * k), entered };
}
/** The area-camera spec inside a zone (yaw = the zone's view heading in degrees, or `yawDeg` when the player has turned it). */
export function zoneCameraSpec(zone, yawDeg) {
  return { ...AREA_CAMERA, ...HUB_CAMERA, ...ZONE_CAMERA, ...((zone && zone.camera) || {}), yaw: Number.isFinite(yawDeg) ? yawDeg : (zone && Number.isFinite(zone.view) ? zone.view : 0) };
}
/** Blends two camera targets ({ position, lookAt }) by w (0 = a, 1 = b). */
export function blendCameraTargets(a, b, w) {
  const k = Math.max(0, Math.min(1, w || 0)), L = (p, q) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k });
  return { position: L(a.position, b.position), lookAt: L(a.lookAt, b.lookAt) };
}

// ---- T156: the balloon sky zone's flight camera (stage candy-sky; design team/plans/balloon-sky-zone.md 2.3) ----
// T156b LEVEL CAMERA (owner 2026-12-25: "hard to tell if I am above / under the gems / obstacles"). T156 sat 18 m up and looked down over the
// envelope: a thing at the balloon's own height 30 m ahead showed about 10 m (in balloon metres) ABOVE the balloon on screen, over its crown.
// Now the camera sits just over the crown (up 8.5 m over the hit centre; the crown is 7.4 m) and looks dead level (lookUp = up: no tilt), a
// bit further back with a narrower view, so the balloon is smaller and in the lower middle (its crown just under the horizon) and the sky
// over it is free. A thing at the balloon's height 1-3 s ahead now shows within the envelope's height on screen (2-5 m over the hit centre
// instead of 10), a thing over the balloon shows over it, a thing well under it shows under it.
// It follows the balloon's sideways / up-down moves only partly (follow.u / follow.v, eased over `damping`): sideways half (a move reads
// clearly), up-down 0.85 (T156: 0.65): with a level camera the camera's height over the balloon is what bends the above / below reading,
// so it should stay nearly the same (8.5 m over the centre in the middle of the window, 6.6 at its top, 10.4 at its bottom); a climb still
// moves the balloon a little on screen. Along the course it keeps exactly `back` m behind (the speed is constant). Numbers checked for the
// phone (844 x 390), 16:9 and 4:3 in tests/balloon-sky-zone.test.mjs: with the balloon anywhere in its window (balloonCourse.js: the
// window limits the balloon's centre; the drawing reaches BODY.drawn beyond it) the whole drawn balloon is in view and every part of the
// window 4 s (40 m) ahead is in view. The way straight ahead at the balloon's height is behind the envelope from here: the flight-path guide
// and the hazard triangles (world/sky/hints.js) are drawn over it.
// `end` (0..1, eased by the caller's 0 -> 1 at the glide into the dock) blends to the arrival view: further back, lower, looking up ahead at the
// castle and its dock. Pure: the course frame (s along the line, u right, v up); main.js maps it to the world (balloonCourse.js toWorld).
export const FLIGHT_CAMERA = {
  fov: 54,                        // degrees (vertical)
  back: 38, up: 8.5, ahead: 60, lookUp: 8.5, // lookUp = up: level (T156: back 28, up 18, ahead 20, lookUp -1, fov 58: 21.6 degrees down)
  follow: { u: 0.5, v: 0.85 },
  damping: 3.5,                   // 1/s: the follow eases this fast
  end: { back: 34, up: 7, ahead: 80, lookUp: 24, rate: 0.7 }, // the arrival view; rate = 1/s of the blend's ease
  minZ: 0.5, maxZ: 800,           // the castle is drawn up to castle.far (520) m away
};
/** A fresh camera state for the balloon at pose { s, u, v } (snapped). */
export function flightCameraInit(pose, spec = FLIGHT_CAMERA) {
  return { u: spec.follow.u * (pose.u || 0), v: spec.follow.v * (pose.v || 0), e: 0 };
}
/** One step: state from flightCameraInit (or the last call), pose = the balloon's centre { s, u, v }, end = the arrival blend's target 0..1.
 *  Returns { state, position: { s, u, v }, lookAt: { s, u, v } }. */
export function stepFlightCamera(state, pose, dt, spec = FLIGHT_CAMERA, end = 0) {
  const st = state || flightCameraInit(pose, spec), k = 1 - Math.exp(-spec.damping * Math.max(0, dt || 0));
  const u = st.u + (spec.follow.u * (pose.u || 0) - st.u) * k, v = st.v + (spec.follow.v * (pose.v || 0) - st.v) * k;
  const E = spec.end, ke = 1 - Math.exp(-E.rate * Math.max(0, dt || 0)), e = st.e + ((end > 0 ? Math.min(1, end) : 0) - st.e) * ke;
  const w = e * e * (3 - 2 * e), mix = (a, b) => a + (b - a) * w;
  const back = mix(spec.back, E.back), up = mix(spec.up, E.up), ahead = mix(spec.ahead, E.ahead), lookUp = mix(spec.lookUp, E.lookUp);
  return { state: { u, v, e }, position: { s: pose.s - back, u, v: v + up }, lookAt: { s: pose.s + ahead, u, v: v + lookUp } };
}

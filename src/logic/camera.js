// T81: the fixed 3/4 adventure camera for area stages (the snow village). Pure: no Babylon, no DOM, testable in Node.
// (T82: it orbits Mikoy horizontally, see stepAreaYaw; pitch and height stay fixed.) It looks along `yaw` (0 = north, +z; 90 deg = east) from `distance` metres behind and `height` metres
// above a focus point. The focus trails Mikoy: inside a soft dead zone (`deadzone` m round the focus) she can move without
// the camera following; past it the focus is pulled to keep her on the zone's rim, and it eases there with exponential
// damping (`damping` per second). Movement stays screen-relative: stick up = along `yaw` = away from the camera.
import { closestOnRail } from "./rail.js";
export const AREA_CAMERA = { yaw: 0, distance: 7.2, height: 3.4, fov: 55, deadzone: 1.2, damping: 6, lookHeight: 1.7, turnDamping: 8 };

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

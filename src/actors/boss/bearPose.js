// T73: the boss bear's body language, as pure numbers (no Babylon, no DOM: Node tests use it too).
//
//   bearPose(input, out) -> { body, head, jaw, armL, armR, legL, legR, tail, skirt: {x, y, z} radians, rootDrop m, rootTilt rad }
//     input: { phase, time, throwT, launchT, t }
//       phase   the fight phase (src/logic/boss.js): idle | fence | open | rebuild | defeated
//       time    seconds since the phase started (the caller's clock for "defeated", where the logic stops counting)
//       throwT  0..1 progress of the rock windup (null when no rock is in windup)
//       launchT 0..1 progress of the first LAUNCH_TIME s of a rock's flight (null otherwise)
//       t       free-running seconds (breathing, dizzy sway)
//   Rotations are Babylon TransformNode Euler angles (applied z, then x, then y) of each part around its joint, with the
//   rig of rigParents(): head, arms and tail hang on the body, the jaw on the head; legs, skirt and body on the root.
//   Signs (bear faces +z, +x is its right): rotation.x < 0 swings an arm or leg forward / up; body.x > 0 leans forward;
//   jaw.x > 0 opens the mouth; armR.z < 0 swings the right hand inwards (armL mirrors: y and z negated).
//   rootDrop lowers the whole bear (sitting); rootTilt leans it around the feet (x, > 0 = forward).
//
//   turnToward(yaw, rest, target, dt) -> the root's next yaw (max TURN_RATE rad/s, within +-TURN_CLAMP of rest).
//   bearPoint(pose, part, local) -> a point of a part in the root's frame (forward kinematics; tests and the rock).

export const PARTS = ["body", "head", "jaw", "armL", "armR", "legL", "legR", "tail", "skirt"];
/** Joint pivots of the T65 mesh (root frame, metres); tests check them against bearModel.js. */
export const PIVOTS = {
  body: [0, 1.4405, 0], head: [0, 2.6236, 0.2593], jaw: [0, 2.7359, 0.2818],
  armL: [-0.8259, 2.2088, -0.0576], armR: [0.8259, 2.2088, -0.0576],
  legL: [-0.4418, 1.0372, -0.1921], legR: [0.4418, 1.0372, -0.1921],
  tail: [0, 1.1908, -0.6915], skirt: [0, 1.3253, 0],
};
/** The rig: each part's parent (null = the root). */
export const PARENT = { body: null, head: "body", jaw: "head", armL: "body", armR: "body", tail: "body", legL: null, legR: null, skirt: null };
/** Centre of the right paw, local to the right shoulder (the left paw is its mirror, x negated). */
export const HAND_R = [0.713, -1.298, 0.434];

export const LAUNCH_TIME = 0.35; // seconds of flight the throw follow-through lasts
export const SIT_DOWN = 0.4; // seconds to sit down when the fence breaks
export const STAND_UP = 0.6; // seconds to stand back up in "rebuild"
export const TURN_RATE = (120 * Math.PI) / 180; // rad/s
export const TURN_CLAMP = (70 * Math.PI) / 180; // rad from the rest facing

// ---- key poses (right side; the left arm / leg mirrors it) ----
const Z = () => ({ x: 0, y: 0, z: 0 });
function key(o) {
  const p = { rootDrop: 0, rootTilt: 0 };
  for (const n of PARTS) p[n] = Object.assign(Z(), o[n] || {});
  if (o.arm) { p.armR = { ...Z(), ...o.arm }; p.armL = { x: p.armR.x, y: -p.armR.y, z: -p.armR.z }; }
  if (o.leg) { p.legR = { ...Z(), ...o.leg }; p.legL = { x: p.legR.x, y: -p.legR.y, z: -p.legR.z }; }
  p.rootDrop = o.rootDrop || 0;
  p.rootTilt = o.rootTilt || 0;
  return p;
}
const GUARD = key({ body: { x: 0.04 }, head: { x: 0.02 }, jaw: { x: 0.04 }, arm: { x: -0.85, y: 0.15, z: -0.12 } });
const WINDUP = key({ body: { x: -0.16 }, head: { x: -0.06 }, jaw: { x: 0.32 }, tail: { x: 0.3 }, arm: { x: -2.8, y: 0.25, z: -0.8 } });
const LAUNCH = key({ body: { x: 0.3 }, head: { x: 0.1 }, jaw: { x: 0.2 }, tail: { x: -0.2 }, arm: { x: -1.4, y: 0.2, z: -0.5 } });
const SIT = key({
  rootDrop: 0.5, rootTilt: -0.06, body: { x: -0.06 }, head: { x: 0.12, z: 0.18 }, jaw: { x: 0.14 },
  arm: { x: -0.35, y: 0, z: -0.08 }, leg: { x: -1.3, y: 0, z: 0.14 }, skirt: { x: -0.15 }, tail: { x: -0.4 },
});
export const KEY_POSES = { guard: GUARD, windup: WINDUP, launch: LAUNCH, sit: SIT };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };

/** A fresh pose object (all zero). */
export function emptyPose() { return key({}); }

function copy(out, p) {
  for (const n of PARTS) { out[n].x = p[n].x; out[n].y = p[n].y; out[n].z = p[n].z; }
  out.rootDrop = p.rootDrop; out.rootTilt = p.rootTilt;
  return out;
}
/** out = a + (b - a) * w (out may be a). */
export function blendPose(out, a, b, w) {
  for (const n of PARTS) {
    const A = a[n], B = b[n], O = out[n];
    O.x = A.x + (B.x - A.x) * w; O.y = A.y + (B.y - A.y) * w; O.z = A.z + (B.z - A.z) * w;
  }
  out.rootDrop = a.rootDrop + (b.rootDrop - a.rootDrop) * w;
  out.rootTilt = a.rootTilt + (b.rootTilt - a.rootTilt) * w;
  return out;
}

const tmpA = emptyPose(), tmpB = emptyPose();

/** How far the bear is sitting (0 = standing, 1 = sitting) for a phase and the time in it. */
export function sitAmount(phase, time) {
  if (phase === "open") return smooth(time / SIT_DOWN);
  if (phase === "rebuild") return 1 - smooth(time / STAND_UP);
  if (phase === "defeated") return 1 - smooth(time / 0.3); // jumps up into the happy bounce
  return 0;
}

/**
 * The bear's pose for one moment. See the file header.
 * @param {{phase:string,time?:number,throwT?:number|null,launchT?:number|null,t?:number}} input
 * @param {object} [out] reused if given (from emptyPose())
 */
export function bearPose(input, out = emptyPose()) {
  const { phase = "idle", time = 0, throwT = null, launchT = null, t = 0 } = input;
  // Standing: guard with breathing, the throw on top.
  const stand = copy(tmpA, GUARD);
  const br = Math.sin(t * 1.9);
  stand.body.x += 0.025 * br;
  stand.head.x -= 0.03 * br;
  stand.armR.x += 0.05 * Math.sin(t * 1.9 + 0.6); stand.armL.x += 0.05 * Math.sin(t * 1.9 + 0.9);
  if (throwT !== null && throwT !== undefined) {
    // arms up first, the lean and the roar follow
    blendPose(stand, stand, WINDUP, smooth(throwT / 0.85));
  } else if (launchT !== null && launchT !== undefined) {
    const u = clamp01(launchT);
    if (u < 0.35) blendPose(stand, WINDUP, LAUNCH, smooth(u / 0.35)); // the whip: fast
    else blendPose(stand, LAUNCH, stand, smooth((u - 0.35) / 0.65)); // ease back to guard
  }
  const s = sitAmount(phase, time);
  if (s <= 0) return copy(out, stand);
  // Sitting: dizzy, slow sway of the head and body.
  const sit = copy(tmpB, SIT);
  sit.body.z = 0.07 * Math.sin(t * 2.3);
  sit.body.x += 0.03 * Math.sin(t * 1.7 + 1);
  sit.head.z += 0.14 * Math.sin(t * 2.3 + 0.9);
  sit.head.x += 0.06 * Math.sin(t * 1.6);
  sit.head.y = 0.12 * Math.sin(t * 1.15);
  return blendPose(out, stand, sit, s);
}

// ---- facing ----
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * The root's next yaw, turning towards `target` (null = back to `rest`) at most TURN_RATE rad/s, and never more than
 * TURN_CLAMP from `rest`. All angles are Babylon yaws (rotation.y; the model faces +z, so yaw = atan2(dx, dz)).
 */
export function turnToward(yaw, rest, target, dt, rate = TURN_RATE, limit = TURN_CLAMP) {
  const goal = target === null || target === undefined ? 0 : Math.max(-limit, Math.min(limit, wrap(target - rest)));
  const cur = wrap(yaw - rest);
  const step = Math.max(-rate * dt, Math.min(rate * dt, goal - cur));
  return rest + cur + step;
}
/** Yaw that faces from (fx, fz) towards (tx, tz). */
export const yawTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);

// ---- forward kinematics (same maths as Babylon's RotationYawPitchRoll: z, then x, then y) ----
function rot(v, r) {
  let [x, y, z] = v;
  let c = Math.cos(r.z), s = Math.sin(r.z);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(r.x); s = Math.sin(r.x);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(r.y); s = Math.sin(r.y);
  [x, z] = [x * c + z * s, -x * s + z * c];
  return [x, y, z];
}
/**
 * A point given local to a part's joint, in the bear root's frame (with rootDrop and rootTilt, without the yaw).
 * @param {object} pose from bearPose
 * @param {string} part
 * @param {number[]} local [x, y, z]
 */
export function bearPoint(pose, part, local) {
  let v = local, n = part;
  while (n) {
    v = rot(v, pose[n]);
    const par = PARENT[n], pv = PIVOTS[n], pp = par ? PIVOTS[par] : [0, 0, 0];
    v = [v[0] + pv[0] - pp[0], v[1] + pv[1] - pp[1], v[2] + pv[2] - pp[2]];
    n = par;
  }
  v = rot(v, { x: pose.rootTilt, y: 0, z: 0 });
  return [v[0], v[1] - pose.rootDrop, v[2]];
}
/** Centre of a paw ("R" or "L") in the root's frame. */
export const bearHand = (pose, side) => bearPoint(pose, "arm" + side, side === "R" ? HAND_R : [-HAND_R[0], HAND_R[1], HAND_R[2]]);

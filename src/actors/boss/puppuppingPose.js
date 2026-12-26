// T160: Magic Puppupping's body language for the Magic Show fight, as pure numbers (no Babylon, no DOM: Node tests use it too). Poses on the
// T158 rig (src/actors/boss/puppuppingGeo.js: one rigidly skinned mesh, the bones are the named pivots), one per pose the T159 rules
// (src/logic/puppuppingBoss.js) set on b.her.pose, plus the short one-shots on b.her.anim. Pattern: wolfPose.js (T127).
//
//   puppuppingPose(input, out) -> pose
//     input: { state, t, time, anim, animT }
//       state  idle | shuffle | pose | float | throw | dizzy | tangled | pull | friendly   ("pullStrings", the T159 name, = "pull")
//       t      seconds in that state;  time  free-running seconds (breathing, bun bob, wand sway, float bob);
//       anim   "" | laugh | bat (a one-shot over the upper body; the legs and the root stay the state's);  animT  seconds into the anim
//   pose = { bones: { <pivot name>: { x, y, z } }, offset: { x, y, z }, ground }
//     bones   Babylon bone Euler angles (applied z, then x, then y, like Bone.rotation / setYawPitchRoll) round each pivot; rest = all zero.
//             Every pivot of PUPPUPPING_BONES, the root bone (boss_magic_puppupping_root) too: its rotation tips the whole body round her feet.
//             Signs (she faces +z, +x is her right): x > 0 swings a hanging part's lower end backward (head / torso: nod / lean forward);
//             arm_R z > 0 raises the right arm, arm_L z < 0 the left; arm_R y < 0 swings the right arm forward, arm_L y > 0 the left.
//     offset  the root bone's position (metres, in the root's frame): y = the grounding (the lowest sole on the floor) + a hop / the
//             float bob; x / z a small sway. The caller's root node (T163) stays at her feet spot (b.her.x / y / z, heading).
//     ground  1 = the state stands on the floor (offset.y keeps the lowest sole at 0), 0 = she floats (dangling legs, a bob round 0:
//             her height is b.her.y, PUPP.floatY over the floor in Act 2).
//   blendPose(out, a, b, w)               out = a + (b - a) w
//   pupPoint(pose, bone, local)            a point given local to a bone's pivot -> the root's frame (her feet spot; with the offset)
//   boneFrame(pose, bone)                  { m (3 x 3, rows), t }: root-frame point = m * local + t (forward kinematics)
//   handPoint(pose, side)  wandPoint(pose, which)   her paw grip ("R" holds the wand) / a point of the wand: "orb" (the moon ball leaves
//                                          and meets her there: about PUPP.handY over her feet at the throw's release), "top", "bottom", ...
//   groundOffset(pose)                     the root height that puts the lowest sole on the floor
//   toBone(pose, bone, p)                  a root-frame point -> local to a bone's pivot (the tests' clash check uses it)
//   aimArm(side, D)  aimWand(arm, W)       Euler angles that point an arm / the wand along a direction in the torso's frame (the key poses)
//   blendPoseWand(out, a, b, w)            blendPose, but the wand turns along its pointing directions (never through her head)
//   createPuppuppingPoser()                { step(dt, state, anim, time) -> pose }: crossfades BLEND s from the pose shown at a state change
//                                          (or a one-shot cut short); the wand turns along its pointing direction, slower for a big turn
// Several Puppuppings in step (Act 1's copies): the same state, t and time give the same pose (deterministic, no randomness).
import { PUPP } from "../../logic/puppuppingBoss.js";

export const ROOT = "boss_magic_puppupping_root";
export const BONES = [ROOT, "torso_pivot", "head_pivot", "bun_R_pivot", "bun_L_pivot", "arm_R_pivot", "arm_L_pivot", "leg_R_pivot", "leg_L_pivot", "prop_crescent_wand_root"];
/** The T158d pivots (model space, metres; puppuppingGeometry().pivots, a test checks them). */
export const PIVOTS = {
  [ROOT]: [0, 0, 0], torso_pivot: [0, 0.1749, 0], head_pivot: [0, 0.8135, 0],
  bun_R_pivot: [0.3759, 1.6417, -0.169], bun_L_pivot: [-0.3759, 1.6417, -0.169],
  arm_R_pivot: [0.2362, 0.6473, 0], arm_L_pivot: [-0.2362, 0.6473, 0],
  leg_R_pivot: [0.1662, 0.1749, 0], leg_L_pivot: [-0.1662, 0.1749, 0],
  prop_crescent_wand_root: [0.4937, 0.4986, 0],
};
export const PARENT = {
  [ROOT]: null, torso_pivot: ROOT, head_pivot: "torso_pivot", bun_R_pivot: "head_pivot", bun_L_pivot: "head_pivot",
  arm_R_pivot: "torso_pivot", arm_L_pivot: "torso_pivot", leg_R_pivot: ROOT, leg_L_pivot: ROOT, prop_crescent_wand_root: "arm_R_pivot",
};
export const STATES = ["idle", "shuffle", "pose", "float", "throw", "dizzy", "tangled", "pull", "friendly"];
export const ANIMS = ["laugh", "bat"];
export const ALIAS = { pullStrings: "pull" }; // T159's her.pose name for the Act 3 string pulling
export const BLEND = 0.4; // s of crossfade between two states
export const WAND_TURN = 1.0; // rad the wand turns in one BLEND at most (a bigger turn crossfades over proportionally longer)
const D2R = Math.PI / 180;
const ARM_DOWN = 30 * D2R; // the rest arm points out and 30 deg down (puppuppingGeo.js ARM.down)
const WAND_LEAN = 18 * D2R; // the wand leans 18 deg out of the grip (baked into the mesh)
const WAND_GRIP = 0.42; // m from the wand's bottom to the grip (the bone's origin); the wand is 1.30 m long
/** The right paw grip, local to arm_R_pivot (the wand bone's origin; puppuppingGeometry().handSocket). */
export const HAND_LOCAL = [PIVOTS.prop_crescent_wand_root[0] - PIVOTS.arm_R_pivot[0], PIVOTS.prop_crescent_wand_root[1] - PIVOTS.arm_R_pivot[1], 0];
const WD = [Math.sin(WAND_LEAN), Math.cos(WAND_LEAN), 0], WN = [Math.cos(WAND_LEAN), -Math.sin(WAND_LEAN), 0]; // the wand's axis and its side
const along = (a, s = 0) => [WD[0] * a + WN[0] * s, WD[1] * a + WN[1] * s, 0];
/** Points of the wand, local to prop_crescent_wand_root (its axis leans WAND_LEAN out; the crescent is about 0.55-0.88 m up). */
export const WAND_POINTS = {
  bottom: along(-WAND_GRIP), grip: [0, 0, 0], low: along(-0.2), shaft: along(0.2), bow: along(0.32), mid: along(0.45),
  crescentIn: along(0.62, -0.15), crescentOut: along(0.62, 0.17), orb: [0.167, 0.692, 0], top: along(0.88),
};
/** The sole of each foot (8 points round the peg's bottom ring + its centre, local to the leg pivot). */
const SOLE_R = [[0.0871, 0.0369], [0.0412, 0.0966], [-0.0237, 0.0966], [-0.0696, 0.0369], [-0.0696, -0.0474], [-0.0237, -0.1071], [0.0412, -0.1071], [0.0871, -0.0474], [0.0087, -0.0052]];
export const CONTACTS = [
  ...SOLE_R.map(([x, z]) => ["leg_R_pivot", [x, -0.1749, z]]),
  ...SOLE_R.map(([x, z]) => ["leg_L_pivot", [-x, -0.1749, z]]),
];

const Z = () => ({ x: 0, y: 0, z: 0 });
/** A fresh pose (rest: every bone zero, no offset, grounded). */
export function emptyPose() {
  const bones = {};
  for (const n of BONES) bones[n] = Z();
  return { bones, offset: Z(), ground: 1 };
}
/** out = a + (b - a) * w (out may be a or b). */
export function blendPose(out, a, b, w) {
  for (const n of BONES) {
    const A = a.bones[n], B = b.bones[n], O = out.bones[n];
    O.x = A.x + (B.x - A.x) * w; O.y = A.y + (B.y - A.y) * w; O.z = A.z + (B.z - A.z) * w;
  }
  const A = a.offset, B = b.offset, O = out.offset;
  O.x = A.x + (B.x - A.x) * w; O.y = A.y + (B.y - A.y) * w; O.z = A.z + (B.z - A.z) * w;
  out.ground = a.ground + (b.ground - a.ground) * w;
  return out;
}
/** out = a copy of p. */
export function copyPose(out, p) { return blendPose(out, p, p, 0); }
/** The wand's axis in the torso's frame. */
export function wandDir(pose) {
  const B = pose.bones;
  return mv(rotMat(B.arm_R_pivot), mv(rotMat(B.prop_crescent_wand_root), WD));
}
// after a blend of a and b into out: the wand turns from a's pointing direction to b's (a slerp through their middle, nudged forward,
// so it swings round in front of her, out of the way of her head and body; Euler angles blended one by one can sweep it through her head); out's arm is
// kept, the wand's angles are solved again
const WAND_OUT = [0, 0, 0.4];
function slerp(a, b, t) {
  const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), th = Math.acos(d);
  if (th < 1e-5) return a.slice();
  const s = Math.sin(th), ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
}
/** The angle (rad) the wand turns between two poses (by way of the nudged middle, as blendWand turns it). */
export function wandAngle(a, b) {
  const A = wandDir(a), B = wandDir(b), M = nrm([A[0] + B[0] + WAND_OUT[0], A[1] + B[1] + WAND_OUT[1], A[2] + B[2] + WAND_OUT[2]]);
  const ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])));
  return ang(A, M) + ang(M, B);
}
function blendWand(out, a, b, w) {
  const A = wandDir(a), Bd = wandDir(b), M = nrm([A[0] + Bd[0] + WAND_OUT[0], A[1] + Bd[1] + WAND_OUT[1], A[2] + Bd[2] + WAND_OUT[2]]);
  const ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])));
  const a1 = ang(A, M), a2 = ang(M, Bd), h = a1 + a2 > 1e-6 ? a1 / (a1 + a2) : 0.5; // an even turning speed over both legs
  const d = w < h ? slerp(A, M, w / h) : slerp(M, Bd, (w - h) / (1 - h || 1));
  const r = aimWand(out.bones.arm_R_pivot, d), W = out.bones.prop_crescent_wand_root;
  W.x = r.x; W.y = r.y; W.z = r.z;
  return out;
}
/** blendPose with the wand turned along its pointing directions. */
export function blendPoseWand(out, a, b, w) { blendPose(out, a, b, w); return blendWand(out, a, b, w); }

// ---- forward kinematics (Babylon's RotationYawPitchRoll: z, then x, then y) ----
function rotMat(r) {
  const cz = Math.cos(r.z), sz = Math.sin(r.z), cx = Math.cos(r.x), sx = Math.sin(r.x), cy = Math.cos(r.y), sy = Math.sin(r.y);
  // M = Ry * Rx * Rz (rows)
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]], Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  return mm(Ry, mm(Rx, Rz));
}
const mm = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
const mv = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
const mtv = (M, v) => [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
/** The bone's frame in the root's frame: a point local to the bone's pivot -> m * local + t. */
export function boneFrame(pose, bone) {
  const par = PARENT[bone];
  const R = rotMat(pose.bones[bone]);
  if (!par) { const o = pose.offset; return { m: R, t: [o.x, o.y, o.z] }; }
  const P = boneFrame(pose, par), pv = PIVOTS[bone], pp = PIVOTS[par];
  const t = mv(P.m, [pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2]]);
  return { m: mm(P.m, R), t: [t[0] + P.t[0], t[1] + P.t[1], t[2] + P.t[2]] };
}
/** A point given local to a bone's pivot, in the root's frame (her feet spot; the offset included). */
export function pupPoint(pose, bone, local = [0, 0, 0]) {
  const f = boneFrame(pose, bone), p = mv(f.m, local);
  return [p[0] + f.t[0], p[1] + f.t[1], p[2] + f.t[2]];
}
/** A root-frame point -> local to a bone's pivot (the inverse of pupPoint). */
export function toBone(pose, bone, p) {
  const f = boneFrame(pose, bone);
  return mtv(f.m, [p[0] - f.t[0], p[1] - f.t[1], p[2] - f.t[2]]);
}
/** Her paw grip ("R" holds the wand), in the root's frame. */
export function handPoint(pose, side = "R") {
  return side === "R" ? pupPoint(pose, "prop_crescent_wand_root") : pupPoint(pose, "arm_L_pivot", [-HAND_LOCAL[0], HAND_LOCAL[1], 0]);
}
/** A point of the wand (WAND_POINTS: "orb" = where the moon ball leaves / meets her), in the root's frame. */
export function wandPoint(pose, which = "orb") { return pupPoint(pose, "prop_crescent_wand_root", WAND_POINTS[which]); }
/** The root height that puts the lowest sole on the floor (the pose's offset.y left out). */
export function groundOffset(pose) {
  const oy = pose.offset.y;
  pose.offset.y = 0;
  let lo = Infinity;
  for (const [b, l] of CONTACTS) lo = Math.min(lo, pupPoint(pose, b, l)[1]);
  pose.offset.y = oy;
  return -lo;
}

// ---- aiming helpers: Euler angles from a direction (in the parent's frame) ----
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** An arm's Euler angles that point it along D (torso frame; x = 0, z then y). side "R" | "L". */
export function aimArm(side, D) {
  const s = side === "R" ? 1 : -1, d = nrm([D[0] * s, D[1], D[2]]); // the left arm: solve its mirror image, then mirror the angles
  const z = ARM_DOWN + Math.asin(Math.max(-1, Math.min(1, d[1]))), y = Math.atan2(-d[2], d[0]);
  return { x: 0, y: y * s, z: z * s };
}
/** The wand bone's Euler angles (relative to the right arm's rotation `arm`) that point the wand's axis along W (torso frame). */
export function aimWand(arm, W) {
  const w = mtv(rotMat(arm), nrm(W)); // into the arm's frame
  const phi = Math.asin(Math.max(-1, Math.min(1, w[0])));
  return { x: Math.atan2(w[2], w[1]), y: 0, z: WAND_LEAN - phi };
}

// a key pose from a short description: Euler triples for the body parts, aim directions for the arms and the wand
//   { torso, head, bunR, bunL, legR, legL, root: [x, y, z],  armR, armL, wand: [dx, dy, dz] (torso frame),  off: [x, y, z], ground }
function key(o) {
  const p = emptyPose(), B = p.bones, e = (v) => (v ? { x: v[0], y: v[1], z: v[2] } : Z());
  B.torso_pivot = e(o.torso); B.head_pivot = e(o.head); B.bun_R_pivot = e(o.bunR); B.bun_L_pivot = e(o.bunL);
  B.leg_R_pivot = e(o.legR); B.leg_L_pivot = e(o.legL); B[ROOT] = e(o.root);
  B.arm_R_pivot = o.armR ? aimArm("R", o.armR) : Z();
  B.arm_L_pivot = o.armL ? aimArm("L", o.armL) : Z();
  B.prop_crescent_wand_root = o.wand ? aimWand(B.arm_R_pivot, o.wand) : Z();
  if (o.off) Object.assign(p.offset, { x: o.off[0], y: o.off[1], z: o.off[2] });
  p.ground = o.ground === 0 ? 0 : 1;
  return p;
}
const IDLE = key({ torso: [-0.05, 0.1, 0], head: [-0.04, -0.1, -0.06], armR: [0.9, -0.12, 0.4], wand: [0.38, 0.9, 0.2], armL: [-0.55, -0.75, -0.2], legR: [0, 0, 0.05], legL: [0, 0, -0.05] });
const TADA = key({ torso: [-0.14, 0, 0.08], head: [-0.14, 0.05, -0.16], armR: [0.97, 0.22, 0.12], wand: [0.46, 0.88, 0.1], armL: [-0.7, 0.68, 0.15], legR: [0.02, 0, 0.04], legL: [-0.1, 0, -0.32], root: [0, 0, -0.05] });
const FLOAT = key({ torso: [0.05, 0, 0], head: [-0.06, 0, 0], armR: [0.9, -0.05, 0.4], wand: [0.38, 0.9, 0.25], armL: [-0.85, -0.05, 0.25], legR: [0.25, 0, 0.06], legL: [0.25, 0, -0.06], ground: 0 });
const WINDUP = key({ torso: [-0.12, 0.35, 0.05], head: [-0.05, -0.1, 0], armR: [0.85, 0.15, -0.5], wand: [0.35, 0.45, -0.82], armL: [-0.8, 0.2, 0.45], legR: [0.3, 0, 0.04], legL: [0.0, 0, -0.04], ground: 0 });
const RELEASE = key({ torso: [0.1, -0.25, -0.03], head: [0.0, 0.1, 0], armR: [0.8, 0.4, 0.45], wand: [0.3, 0.82, 0.5], armL: [-0.75, 0.1, -0.4], legR: [-0.1, 0, 0.04], legL: [0.3, 0, -0.04], ground: 0 });
const FOLLOW = key({ torso: [0.16, -0.32, -0.03], head: [0.05, 0.12, 0], armR: [0.75, 0.15, 0.65], wand: [0.35, 0.45, 0.85], armL: [-0.75, 0.0, -0.45], legR: [-0.15, 0, 0.04], legL: [0.35, 0, -0.04], ground: 0 });
const BAT_BACK = key({ torso: [-0.05, 0.3, 0], head: [0, -0.1, 0], armR: [0.9, 0.25, -0.3], wand: [0.38, 0.9, -0.15], armL: [-0.8, 0.0, 0.4] });
const BAT_HIT = key({ torso: [0.1, -0.3, 0], head: [0.05, 0.1, 0], armR: [0.75, 0.15, 0.65], wand: [0.35, 0.35, 0.87], armL: [-0.8, 0.0, -0.3] });
const LAUGH = key({ torso: [-0.18, 0.1, 0.06], head: [-0.32, 0.12, -0.12], armR: [0.8, 0.1, 0.6], wand: [0.35, 0.3, 0.89], armL: [-0.6, 0.6, 0.55] });
const DIZZY = key({ torso: [0.12, 0, 0], head: [0.15, 0, 0], armR: [0.9, -0.35, 0.2], wand: [0.45, -0.2, 0.87], armL: [-0.6, -0.8, 0.05], legR: [0, 0, 0.1], legL: [0, 0, -0.1] });
const TANGLED = key({ torso: [0, 0, 0], head: [-0.1, 0, 0], armR: [0.58, -0.8, -0.1], wand: [0.33, 0.68, 0.65], armL: [-0.58, -0.8, -0.1], legR: [0, 0, 0.02], legL: [0, 0, -0.02] });
const PULL = key({ torso: [-0.05, 0, 0], head: [-0.12, 0, 0], armR: [0.75, 0.35, 0.55], wand: [0.3, 0.45, 0.85], armL: [-0.7, 0.35, 0.62], legR: [0, 0, 0.06], legL: [0, 0, -0.06] });
const FRIENDLY = key({ torso: [-0.06, -0.1, 0.03], head: [-0.06, 0.12, -0.1], armR: [0.65, -0.7, 0.3], wand: [0.4, 0.0, 0.92], armL: [-0.8, 0.45, 0.3], legR: [0, 0, 0.05], legL: [0, 0, -0.05] });
export const KEY_POSES = { idle: IDLE, pose: TADA, float: FLOAT, windup: WINDUP, release: RELEASE, follow: FOLLOW, batBack: BAT_BACK, batHit: BAT_HIT, laugh: LAUGH, dizzy: DIZZY, tangled: TANGLED, pull: PULL, friendly: FRIENDLY };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const add = (p, n, x = 0, y = 0, z = 0) => { const b = p.bones[n]; b.x += x; b.y += y; b.z += z; };
const UPPER = ["torso_pivot", "head_pivot", "bun_R_pivot", "bun_L_pivot", "arm_R_pivot", "arm_L_pivot", "prop_crescent_wand_root"];
const TAU = Math.PI * 2;
/** The skip of the shuffle (steps per second) and its hop (m). */
export const SKIP = { rate: 1.8, hop: 0.06 };
/** The float bob (m, Hz). */
export const BOB = { amp: 0.06, rate: 0.7 };

// a little life on any pose: breathing (torso / head), the buns bobbing a beat behind, the wand swaying
function life(p, time, k = 1) {
  const br = Math.sin(time * 1.8);
  add(p, "torso_pivot", 0.015 * br * k); add(p, "head_pivot", -0.012 * br * k);
  add(p, "bun_R_pivot", 0.05 * Math.sin(time * 1.8 - 0.7) * k, 0, -0.03 * Math.sin(time * 1.1) * k);
  add(p, "bun_L_pivot", 0.05 * Math.sin(time * 1.8 - 0.9) * k, 0, 0.03 * Math.sin(time * 1.1 + 0.4) * k);
  add(p, "prop_crescent_wand_root", 0.03 * Math.sin(time * 1.3 + 0.5) * k, 0, 0.05 * Math.sin(time * 1.3) * k);
  add(p, "arm_R_pivot", 0, 0, 0.03 * br * k); add(p, "arm_L_pivot", 0, 0, -0.03 * br * k);
}
// buns jiggle after a bounce (amp rad, phase)
const jiggle = (p, a, ph) => { add(p, "bun_R_pivot", a * Math.sin(ph), 0, -a * 0.6 * Math.sin(ph + 0.8)); add(p, "bun_L_pivot", a * Math.sin(ph + 0.3), 0, a * 0.6 * Math.sin(ph + 1.1)); };
const floatLegs = (p, time) => { // dangling, swinging a little (out of phase)
  add(p, "leg_R_pivot", 0.25 * Math.sin(time * 1.6)); add(p, "leg_L_pivot", 0.25 * Math.sin(time * 1.6 + 1.7));
};
const bob = (time) => BOB.amp * Math.sin(time * TAU * BOB.rate);

// the base pose of a state (whole body; grounded states get offset.y from groundOffset at the end)
function statePose(state, t, time, out) {
  switch (state) {
    case "shuffle": { // a light skipping glide: little hops, legs scissoring, arms swinging, leaning into the glide
      const ph = time * TAU * SKIP.rate * 0.5, s = Math.sin(ph), hop = SKIP.hop * Math.abs(Math.sin(ph));
      const k = key({ torso: [0.08, 0.1 * s, 0.04 * s], head: [-0.06 + 0.04 * Math.cos(2 * ph), -0.08 * s, -0.03 * s],
        armR: [0.9, -0.15 + 0.1 * s, 0.4 - 0.15 * s], wand: [0.38, 0.9, 0.25], armL: [-0.8, -0.3 - 0.1 * s, 0.3 + 0.2 * s],
        legR: [-0.32 * s, 0, 0.04], legL: [0.32 * s, 0, -0.04] });
      copyPose(out, k);
      life(out, time, 0.5);
      jiggle(out, 0.1, 2 * ph - 1);
      out.offset.y = hop;
      break;
    }
    case "pose": { // "ta-da!": arms out, wand up; a little pop when it starts, then a held twinkle
      copyPose(out, TADA);
      const pop = Math.exp(-t * 6) * Math.sin(Math.min(t, 1) * 14) * 0.18;
      add(out, "arm_R_pivot", 0, 0, pop); add(out, "arm_L_pivot", 0, 0, -pop); add(out, "prop_crescent_wand_root", 0, 0, -pop); // (the wand stays upright)
      add(out, "prop_crescent_wand_root", 0, 0, 0.07 * Math.sin(time * 5));
      add(out, "head_pivot", 0, 0, 0.04 * Math.sin(time * 1.3));
      life(out, time, 0.8);
      break;
    }
    case "float": { // hovering: legs dangling and swinging, arms out for balance, a gentle bob
      copyPose(out, FLOAT);
      floatLegs(out, time);
      life(out, time);
      add(out, ROOT, 0.03 * Math.sin(time * 0.9 + 1), 0, 0.035 * Math.sin(time * 0.9));
      add(out, "arm_R_pivot", 0, 0, 0.06 * Math.sin(time * TAU * BOB.rate + 0.6)); add(out, "arm_L_pivot", 0, 0, -0.06 * Math.sin(time * TAU * BOB.rate + 0.6));
      out.offset.y = bob(time);
      break;
    }
    case "throw": { // the wind-up (wand arm back) for PUPP.throwWindup s, the toss at its end (the ball leaves at the orb), then the follow-through
      const W = PUPP.throwWindup, u = t / W;
      if (t <= W) {
        if (u < 0.62) blendPoseWand(out, FLOAT, WINDUP, smooth(u / 0.6));
        else blendPoseWand(out, WINDUP, RELEASE, smooth((u - 0.62) / 0.38));
        if (u < 0.62) add(out, "prop_crescent_wand_root", 0, 0, 0.06 * Math.sin(t * 18) * smooth((u - 0.3) / 0.15) * smooth((0.62 - u) / 0.1)); // the wand trembles, charged
      } else blendPoseWand(out, RELEASE, FOLLOW, smooth((t - W) / 0.25));
      floatLegs(out, time);
      life(out, time, 0.4);
      out.offset.y = bob(time);
      break;
    }
    case "dizzy": { // wobbling round her feet, head lolling in a slow circle, arms loose, wand drooping
      copyPose(out, DIZZY);
      const w = time * 2.2, h = time * 1.7;
      add(out, ROOT, 0.05 * Math.sin(w + 1.57), 0, 0.07 * Math.sin(w));
      add(out, "torso_pivot", 0.08 * Math.cos(w), 0, 0.08 * Math.sin(w));
      add(out, "head_pivot", 0.15 * Math.sin(h), 0.1 * Math.sin(h * 0.5), 0.22 * Math.cos(h));
      add(out, "arm_R_pivot", 0, 0.12 * Math.sin(w + 0.5), 0.1 * Math.sin(w + 2)); add(out, "arm_L_pivot", 0, 0.12 * Math.sin(w + 0.9), 0.1 * Math.sin(w + 2.4));
      add(out, "prop_crescent_wand_root", 0.12 * Math.sin(w + 1.2), 0, 0.1 * Math.sin(w + 0.4));
      jiggle(out, 0.08, w);
      break;
    }
    case "tangled": { // arms pinned to her sides, wriggling to get free
      copyPose(out, TANGLED);
      const a = time * 7, b2 = time * 5.3;
      add(out, "torso_pivot", 0.04 * Math.sin(b2), 0.12 * Math.sin(b2), 0.1 * Math.sin(a));
      add(out, "head_pivot", 0.06 * Math.sin(a + 1), 0.15 * Math.sin(b2 + 0.5), -0.08 * Math.sin(a));
      add(out, "arm_R_pivot", 0, 0, 0.06 * Math.sin(time * 9)); add(out, "arm_L_pivot", 0, 0, 0.06 * Math.sin(time * 9 + 1));
      add(out, "leg_R_pivot", 0.15 * Math.sin(a)); add(out, "leg_L_pivot", -0.15 * Math.sin(a));
      jiggle(out, 0.1, a);
      break;
    }
    case "pull": { // the puppeteer: both arms up and working the strings in turn, the wand hand leading
      copyPose(out, PULL);
      const a = time * 3.2;
      add(out, "arm_R_pivot", 0, 0.1 * Math.sin(a + 0.8), 0.18 * Math.sin(a)); add(out, "arm_L_pivot", 0, -0.1 * Math.sin(a + Math.PI + 0.8), -0.18 * Math.sin(a + Math.PI));
      add(out, "prop_crescent_wand_root", 0.2 * Math.sin(a + 0.6), 0, 0.05 * Math.sin(a + 0.3));
      add(out, "torso_pivot", 0.03 * Math.sin(a * 2), 0.08 * Math.sin(time * 1.6), 0.04 * Math.sin(a));
      add(out, "head_pivot", 0.04 * Math.sin(a * 2 + 0.5), 0.1 * Math.sin(time * 1.6 + 0.4), 0);
      add(out, "leg_R_pivot", 0, 0, 0.03 * Math.sin(time * 1.6)); add(out, "leg_L_pivot", 0, 0, 0.03 * Math.sin(time * 1.6));
      life(out, time, 0.6);
      break;
    }
    case "friendly": { // a happy wave with the free hand, a little bounce (up on her toes), wand lowered
      copyPose(out, FRIENDLY);
      const wv = Math.sin(time * TAU * 1.4), bn = Math.max(0, Math.sin(time * TAU * 1.0));
      add(out, "arm_L_pivot", 0, 0.1 * wv, -0.16 * wv);
      add(out, "leg_R_pivot", -0.25 * bn); add(out, "leg_L_pivot", -0.25 * bn); // up onto her toes: the feet tip, she rises a little
      add(out, "torso_pivot", 0.05 * bn, 0, 0); add(out, "head_pivot", -0.06 * bn, 0, 0.05 * wv);
      jiggle(out, 0.1, time * TAU - 0.8);
      life(out, time, 0.7);
      break;
    }
    default: { // idle: a confident stance, wand held up a little, a small sway
      copyPose(out, IDLE);
      const sw = Math.sin(time * 1.1);
      add(out, "torso_pivot", 0, 0.03 * sw, 0.03 * sw); add(out, "head_pivot", 0, -0.02 * sw, -0.025 * sw);
      out.offset.x = 0.01 * sw;
      life(out, time);
    }
  }
  return out;
}

// a one-shot over the upper body of `out` (the state's pose): weight in at the start, out at the end
function animPose(anim, at, time, out) {
  if (anim === "laugh") { // "Hihihi!": leaning back, head tipped back, shoulders shaking, a paw up by her mouth
    const L = PUPP.laughTime, w = smooth(at / 0.32) * smooth((L - at) / 0.36);
    if (w <= 0) return out;
    const k = copyPose(scratch, LAUGH), sh = Math.sin(at * 26);
    add(k, "torso_pivot", 0.05 * sh, 0, 0.025 * Math.sin(at * 13)); add(k, "head_pivot", 0.06 * Math.sin(at * 26 + 0.5), 0, 0.03 * sh);
    add(k, "arm_L_pivot", 0, 0, 0.05 * sh); add(k, "arm_R_pivot", 0, 0, 0.04 * Math.sin(at * 26 + 1));
    add(k, "bun_R_pivot", 0.12 * Math.sin(at * 26 - 0.6)); add(k, "bun_L_pivot", 0.12 * Math.sin(at * 26 - 0.9));
    mixUpper(out, k, w);
  } else if (anim === "bat") { // a quick wand swing: back, a forehand across her front, a little follow-through
    const T = PUPP.batTime, back = 0.3 * T, swing = 0.47 * T; // (0.4 s: 0.12 s back, 0.19 s swing, then held)
    let k;
    if (at < back) k = blendPoseWand(scratch, out, BAT_BACK, smooth(at / back));
    else k = blendPoseWand(scratch, BAT_BACK, BAT_HIT, smooth((at - back) / swing));
    const w = smooth((T + 0.12 - at) / 0.12); // past its time (the rules cleared it) it lets go; the poser crossfades
    mixUpper(out, k, w);
  }
  return out;
}
const scratch = emptyPose();
const scratch2 = emptyPose();
function mixUpper(out, k, w) {
  copyPose(scratch2, out);
  for (const n of UPPER) { const O = out.bones[n], K = k.bones[n]; O.x += (K.x - O.x) * w; O.y += (K.y - O.y) * w; O.z += (K.z - O.z) * w; }
  blendWand(out, scratch2, k, w);
}

/**
 * Her pose for one moment (see the header). Deterministic: the same input gives the same pose.
 * @param {{state?:string,t?:number,time?:number,anim?:string,animT?:number}} input
 * @param {object} [out] reused if given (from emptyPose())
 */
export function puppuppingPose(input, out = emptyPose()) {
  let { state = "idle", t = 0, time = 0, anim = "", animT = 0 } = input;
  state = ALIAS[state] || state;
  if (!STATES.includes(state)) state = "idle";
  out.offset.x = out.offset.y = out.offset.z = 0;
  statePose(state, t, time, out);
  out.ground = state === "float" || state === "throw" ? 0 : 1;
  if (anim) animPose(anim, animT, time, out);
  if (out.ground) out.offset.y += groundOffset(out);
  return out;
}

/** A stateful poser: crossfades BLEND s from the pose shown at a state change (or an anim cut short) into the new live pose. */
export function createPuppuppingPoser() {
  const from = emptyPose(), live = emptyPose(), out = emptyPose();
  let state = null, anim = "", t = 0, at = 0, fade = 1, wfade = 1, wblend = BLEND;
  return {
    get state() { return state; },
    get anim() { return anim; },
    step(dt, next = "idle", nextAnim = "", time = 0) {
      next = ALIAS[next] || next;
      nextAnim = nextAnim || "";
      let cut = false;
      if (next !== state) { cut = state !== null; state = next; t = 0; } else t += dt;
      if (nextAnim !== anim) { if (anim) cut = true; anim = nextAnim; at = 0; } else at += dt; // a new one-shot weights itself in; one that ends crossfades out
      puppuppingPose({ state, t, time, anim, animT: at }, live);
      if (cut) { copyPose(from, out); fade = 0; wfade = 0; wblend = BLEND * Math.max(1, wandAngle(from, live) / WAND_TURN); }
      fade = Math.min(1, fade + dt / BLEND);
      wfade = Math.min(1, wfade + dt / wblend);
      if (fade >= 1 && wfade >= 1) return copyPose(out, live);
      const k = smooth(fade);
      blendPose(out, from, live, k);
      blendWand(out, from, live, smooth(wfade)); // (a long wand turn takes longer: its tip never whips round)
      // a blend between two standing poses never sinks a sole into the floor; landing from a float the floor's push fades in (no pop)
      if (live.ground >= 1) { const g = groundOffset(out); if (out.offset.y < g) out.offset.y += (g - out.offset.y) * (from.ground >= 1 ? 1 : k); }
      return out;
    },
  };
}

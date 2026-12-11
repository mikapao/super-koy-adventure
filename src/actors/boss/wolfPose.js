// T127: the Ice Wolf Guardian's body language, as pure numbers (no Babylon, no DOM: Node tests use it too). Poses on the T124 rig (28 bones,
// src/actors/boss/wolfModel.js), one per fight state of src/logic/wolfBoss.js (T125).
//
//   wolfPose(input, out) -> { bones: { <bone>: { x, y, z } }, tilt, pz, lift }
//     input: { state, t, time, look }
//       state  idle | watch | crouch | charge | slide | crash | dizzy | recover | armoured | breathWindup | breath | defeated
//       t      seconds in that state;  time  free-running seconds (breathing, gallop, sway);  look  head turn (radians, + = to its right)
//     bones  Babylon bone Euler angles (applied z, then x, then y, like Bone.rotation) round each joint; the rest pose is all zero.
//            Signs (the wolf faces +z, +x is its right): a leg's x > 0 swings it backward, x < 0 forward; spine / neck / head x > 0 = nose
//            down; Jaw x > 0 opens the mouth; Ear x < 0 lays the ear back; Tail1 x > 0 lifts the tail; Head y > 0 turns to its right.
//     tilt   the whole body's pitch (rad, < 0 = nose up, sitting) round the point (0, 0, pz) of the model (pz = between the hind paws)
//     lift   metres the lowest contact point floats above the ice (a gallop's flight phase); groundOffset() puts that point on the ice.
//   blendPose(out, a, b, w)            out = a + (b - a) w
//   groundOffset(pose)                 the root's height so the lowest paw / hock / rump touches the ice (+ pose.lift)
//   wolfPoint(pose, bone, local)       a point given local to a bone's joint, in the root's frame (forward kinematics, with tilt; no ground offset)
//   createWolfPoser()                  { step(dt, state, look, time) -> pose }: crossfades BLEND s from the pose shown when the state changed
//   turnToward(yaw, target, dt, rate)  the root's next yaw toward a target heading (max rate rad/s)
export const BONES = [
  "Root", "Pelvis", "Spine1", "Spine2", "Neck", "Head", "Jaw", "Ear_L", "Ear_R", "Tail1", "Tail2", "Tail3",
  "FrontLeg_L_Clavicle", "FrontLeg_L_UpperArm", "FrontLeg_L_Forearm", "FrontLeg_L_Paw", "HindLeg_L_Thigh", "HindLeg_L_Calf", "HindLeg_L_Hock", "HindLeg_L_Paw",
  "FrontLeg_R_Clavicle", "FrontLeg_R_UpperArm", "FrontLeg_R_Forearm", "FrontLeg_R_Paw", "HindLeg_R_Thigh", "HindLeg_R_Calf", "HindLeg_R_Hock", "HindLeg_R_Paw",
];
/** Joint pivots of the T124 mesh (model space, metres); a test checks them against wolfModel.js. */
export const PIVOTS = {
  Root: [0, 0, 0], Pelvis: [0, 3.28, -1.29], Spine1: [0, 3.23, -0.4], Spine2: [0, 3.28, 0.6], Neck: [0, 3.88, 1.54], Head: [0, 4.66, 2.18],
  Jaw: [0, 4.43, 2.67], Ear_L: [-0.42, 5.37, 2.32], Ear_R: [0.42, 5.37, 2.32], Tail1: [0, 3.6, -1.94], Tail2: [0, 2.93, -2.49], Tail3: [0, 2.14, -3.1],
  FrontLeg_L_Clavicle: [-0.48, 3.73, 1.09], FrontLeg_L_UpperArm: [-0.66, 3.18, 1.35], FrontLeg_L_Forearm: [-0.72, 1.94, 1.21], FrontLeg_L_Paw: [-0.78, 0.5, 1.49],
  HindLeg_L_Thigh: [-0.6, 3.23, -1.54], HindLeg_L_Calf: [-0.68, 1.84, -1.07], HindLeg_L_Hock: [-0.72, 1.14, -1.97], HindLeg_L_Paw: [-0.75, 0.34, -1.85],
  FrontLeg_R_Clavicle: [0.48, 3.73, 1.09], FrontLeg_R_UpperArm: [0.66, 3.18, 1.35], FrontLeg_R_Forearm: [0.72, 1.94, 1.21], FrontLeg_R_Paw: [0.78, 0.5, 1.49],
  HindLeg_R_Thigh: [0.6, 3.23, -1.54], HindLeg_R_Calf: [0.68, 1.84, -1.07], HindLeg_R_Hock: [0.72, 1.14, -1.97], HindLeg_R_Paw: [0.75, 0.34, -1.85],
};
export const PARENT = {
  Root: null, Pelvis: "Root", Spine1: "Pelvis", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", Jaw: "Head", Ear_L: "Head", Ear_R: "Head",
  Tail1: "Pelvis", Tail2: "Tail1", Tail3: "Tail2",
};
for (const S of ["L", "R"]) {
  Object.assign(PARENT, { [`FrontLeg_${S}_Clavicle`]: "Spine2", [`FrontLeg_${S}_UpperArm`]: `FrontLeg_${S}_Clavicle`, [`FrontLeg_${S}_Forearm`]: `FrontLeg_${S}_UpperArm`, [`FrontLeg_${S}_Paw`]: `FrontLeg_${S}_Forearm` });
  Object.assign(PARENT, { [`HindLeg_${S}_Thigh`]: "Pelvis", [`HindLeg_${S}_Calf`]: `HindLeg_${S}_Thigh`, [`HindLeg_${S}_Hock`]: `HindLeg_${S}_Calf`, [`HindLeg_${S}_Paw`]: `HindLeg_${S}_Hock` });
}
/** The points that can touch the ice: the four soles, the hocks and the rump (bone, local offset from its joint). */
export const CONTACTS = [
  ["FrontLeg_L_Paw", [0, -0.5, 0.1]], ["FrontLeg_R_Paw", [0, -0.5, 0.1]], ["HindLeg_L_Paw", [0, -0.34, 0.05]], ["HindLeg_R_Paw", [0, -0.34, 0.05]],
  ["FrontLeg_L_Paw", [0, -0.45, 0.45]], ["FrontLeg_R_Paw", [0, -0.45, 0.45]], ["HindLeg_L_Paw", [0, -0.3, 0.42]], ["HindLeg_R_Paw", [0, -0.3, 0.42]], // the toes
  ["HindLeg_L_Hock", [0, -0.15, -0.2]], ["HindLeg_R_Hock", [0, -0.15, -0.2]], ["Pelvis", [0, -0.95, -0.55]],
];
/** The forehead crystal's seat on the Head bone (local to its joint) and its outward axis (wolf.js puts the crystal there). */
export const CROWN = { at: [0, 0.6, 0.9], axis: [0, 0.57, 0.82] };
export const STATES = ["idle", "watch", "crouch", "charge", "slide", "crash", "dizzy", "recover", "armoured", "breathWindup", "breath", "defeated"];
export const BLEND = 0.25; // s of crossfade between two states
export const TURN_RATE = 3.0; // rad/s the body turns toward the fight heading
const HIND_PZ = -1.8; // the tilt pivot: between the hind paws

const Z = () => ({ x: 0, y: 0, z: 0 });
/** A fresh pose (rest: every bone zero). */
export function emptyPose() {
  const bones = {};
  for (const n of BONES) bones[n] = Z();
  return { bones, tilt: 0, pz: HIND_PZ, lift: 0 };
}
// a key pose from a short description: both legs of a pair share x (and mirror y / z) unless given per side
function key(o) {
  const p = emptyPose();
  for (const [n, v] of Object.entries(o.b || {})) {
    if (n.includes("_S_")) for (const [S, m] of [["L", -1], ["R", 1]]) Object.assign(p.bones[n.replace("_S_", `_${S}_`)], { x: v.x || 0, y: (v.y || 0) * m, z: (v.z || 0) * m });
    else if (n === "Ear_S") for (const [S, m] of [["L", -1], ["R", 1]]) Object.assign(p.bones[`Ear_${S}`], { x: v.x || 0, y: (v.y || 0) * m, z: (v.z || 0) * m });
    else Object.assign(p.bones[n], v);
  }
  p.tilt = o.tilt || 0;
  return p;
}
const STAND = key({});
const CROUCH = key({ tilt: 0.03, b: {
  Spine1: { x: 0.06 }, Spine2: { x: 0.14 }, Neck: { x: 0.1 }, Head: { x: -0.05 }, Ear_S: { x: -0.7 }, Tail1: { x: -0.25 },
  FrontLeg_S_UpperArm: { x: -1.5 }, FrontLeg_S_Forearm: { x: 1.91 }, FrontLeg_S_Paw: { x: -0.59 },
  HindLeg_S_Thigh: { x: -0.48 }, HindLeg_S_Calf: { x: 0.64 }, HindLeg_S_Hock: { x: -0.1 },
} });
const SLIDE = key({ tilt: 0.08, b: {
  Spine2: { x: -0.05 }, Neck: { x: -0.3 }, Head: { x: 0.1 }, Jaw: { x: 0.18 }, Ear_S: { x: -0.8 }, Tail1: { x: 0.35 },
  FrontLeg_S_UpperArm: { x: -0.64 }, FrontLeg_S_Forearm: { x: -0.13 }, FrontLeg_S_Paw: { x: 0.55 },
  HindLeg_S_Thigh: { x: -0.7 }, HindLeg_S_Calf: { x: 0.43 }, HindLeg_S_Hock: { x: 0.12 },
} });
// sitting (dizzy and the friendly sit): the body tipped up round the hind paws, hind legs folded under, front legs straight down
const SIT = key({ tilt: -0.45, b: {
  Neck: { x: 0.35 }, Head: { x: 0.18 }, Tail1: { x: 0.2 }, Tail2: { x: 1.2 }, Tail3: { x: -0.6 }, // the tail lies along the ice
  FrontLeg_S_UpperArm: { x: -0.36 }, FrontLeg_S_Forearm: { x: 0.1 }, FrontLeg_S_Paw: { x: 0.52 },
  HindLeg_S_Thigh: { x: -1.05 }, HindLeg_S_Calf: { x: 0.83 }, HindLeg_S_Hock: { x: -0.66 }, HindLeg_S_Paw: { x: 0.93 },
} });
const PROUD = key({ tilt: 0, b: {
  Spine2: { x: -0.06 }, Neck: { x: -0.3 }, Head: { x: 0.12 }, Ear_S: { x: 0.12 }, Tail1: { x: 0.45 }, Tail2: { x: -0.2 },
  FrontLeg_S_UpperArm: { x: -0.18 }, FrontLeg_S_Forearm: { x: 0.25 }, FrontLeg_S_Paw: { x: -0.07 },
  HindLeg_S_Thigh: { x: 0.2 }, HindLeg_S_Calf: { x: -0.2 }, HindLeg_S_Hock: { x: -0.22 },
} });
const WINDUP = key({ tilt: -0.02, b: {
  Spine2: { x: -0.12 }, Neck: { x: -0.55 }, Head: { x: -0.4 }, Jaw: { x: 0.12 }, Ear_S: { x: -0.35 }, Tail1: { x: 0.2 },
  FrontLeg_S_UpperArm: { x: -0.46 }, FrontLeg_S_Forearm: { x: 0.59 }, FrontLeg_S_Paw: { x: -0.08 },
  HindLeg_S_Thigh: { x: 0.25 }, HindLeg_S_Calf: { x: -0.14 }, HindLeg_S_Hock: { x: -0.41 },
} });
const BREATH = key({ tilt: 0.11, b: {
  Spine2: { x: 0.08 }, Neck: { x: 0.4 }, Head: { x: 0.15 }, Jaw: { x: 0.6 }, Ear_S: { x: -0.6 }, Tail1: { x: 0.1 },
  FrontLeg_S_UpperArm: { x: -0.87 }, FrontLeg_S_Forearm: { x: 1.32 }, FrontLeg_S_Paw: { x: -0.52 },
  HindLeg_S_Thigh: { x: 0.06 }, HindLeg_S_Calf: { x: -0.08 }, HindLeg_S_Hock: { x: -0.06 },
} });
export const KEY_POSES = { stand: STAND, crouch: CROUCH, slide: SLIDE, sit: SIT, proud: PROUD, breathWindup: WINDUP, breath: BREATH };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };

/** out = a + (b - a) * w (out may be a or b). */
export function blendPose(out, a, b, w) {
  for (const n of BONES) {
    const A = a.bones[n], B = b.bones[n], O = out.bones[n];
    O.x = A.x + (B.x - A.x) * w; O.y = A.y + (B.y - A.y) * w; O.z = A.z + (B.z - A.z) * w;
  }
  out.tilt = a.tilt + (b.tilt - a.tilt) * w;
  out.pz = a.pz + (b.pz - a.pz) * w;
  out.lift = a.lift + (b.lift - a.lift) * w;
  return out;
}
/** out = a copy of p. */
export function copyPose(out, p) { return blendPose(out, p, p, 0); }
const add = (p, n, x = 0, y = 0, z = 0) => { const b = p.bones[n]; b.x += x; b.y += y; b.z += z; };
const both = (p, n, x = 0, y = 0, z = 0) => { add(p, n.replace("_S", "_L"), x, -y, -z); add(p, n.replace("_S", "_R"), x, y, z); };
const lookHead = (p, look, k = 1) => { const l = Math.max(-0.75, Math.min(0.75, look || 0)) * k; add(p, "Neck", 0, l * 0.45); add(p, "Head", 0, l * 0.55); };

/**
 * The wolf's pose for one moment (see the header).
 * @param {{state?:string,t?:number,time?:number,look?:number}} input
 * @param {object} [out] reused if given (from emptyPose())
 */
export function wolfPose(input, out = emptyPose()) {
  const { state = "idle", t = 0, time = 0, look = 0 } = input;
  const br = Math.sin(time * 1.6);
  const breathe = (p, k = 1) => { add(p, "Spine2", -0.02 * br * k); add(p, "Neck", 0.025 * br * k); add(p, "Head", -0.02 * br * k); add(p, "Tail1", 0, 0.12 * Math.sin(time * 1.1) * k); add(p, "Tail3", 0, 0.1 * Math.sin(time * 1.1 - 0.8) * k); };
  switch (state) {
    case "watch": copyPose(out, STAND); breathe(out); lookHead(out, look); both(out, "Ear_S", 0.08); break;
    case "crouch": {
      copyPose(out, CROUCH);
      const q = 0.04 * Math.sin(time * 9); // a tense shiver in the haunches
      both(out, "HindLeg_S_Thigh", q); add(out, "Tail1", 0, 0.25 * Math.sin(time * 6));
      lookHead(out, look, 0.4);
      break;
    }
    case "charge": { // a gallop: about 2.4 strides a second
      const ph = time * 2.4 * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      copyPose(out, STAND);
      out.tilt = 0.05 + 0.07 * Math.sin(2 * ph); out.lift = 0.25 * Math.max(0, Math.sin(2 * ph + 0.6));
      add(out, "Spine1", 0.1 * s); add(out, "Spine2", -0.12 * s); add(out, "Neck", 0.3 + 0.1 * c); add(out, "Head", 0.05); add(out, "Jaw", 0.12);
      both(out, "Ear_S", -0.8); add(out, "Tail1", 0.55 + 0.1 * c); add(out, "Tail2", -0.2);
      for (const [S, o] of [["L", 0], ["R", 0.35]]) {
        const fs = Math.sin(ph + o), hs = Math.sin(ph + Math.PI + o);
        add(out, `FrontLeg_${S}_UpperArm`, -0.75 * fs); add(out, `FrontLeg_${S}_Forearm`, 0.55 + 0.55 * Math.sin(ph + o + 1.2)); add(out, `FrontLeg_${S}_Paw`, -0.3 * fs);
        add(out, `HindLeg_${S}_Thigh`, -0.7 * hs); add(out, `HindLeg_${S}_Calf`, 0.45 + 0.4 * Math.sin(ph + Math.PI + o + 1.2)); add(out, `HindLeg_${S}_Hock`, -0.35 * hs);
      }
      break;
    }
    case "slide": copyPose(out, SLIDE); add(out, "Tail1", 0, 0.3 * Math.sin(time * 10)); break;
    case "crash": { // the head snaps back and the body jolts, then it sinks toward the dizzy sit
      const j = Math.exp(-t * 7), k = smooth((t - 0.15) / 0.45);
      blendPose(out, SLIDE, SIT, k * 0.85);
      add(out, "Neck", -0.5 * j); add(out, "Head", -0.4 * j + 0.15 * Math.sin(t * 30) * j); add(out, "Jaw", 0.3 * j);
      out.tilt -= 0.12 * j;
      both(out, "Ear_S", -0.6);
      break;
    }
    case "dizzy": { // sitting, the head swaying round in slow circles, ears flopping
      copyPose(out, SIT);
      add(out, "Spine2", 0, 0, 0.06 * Math.sin(time * 2.3));
      add(out, "Neck", 0.08 * Math.sin(time * 1.7), 0.12 * Math.sin(time * 1.15), 0.1 * Math.sin(time * 2.3 + 0.5));
      add(out, "Head", 0.06 * Math.sin(time * 1.6), 0.15 * Math.sin(time * 1.15 + 0.6), 0.25 * Math.sin(time * 2.3 + 0.9));
      add(out, "Jaw", 0.15 + 0.05 * Math.sin(time * 3));
      add(out, "Ear_L", -0.3, 0, 0.35 + 0.15 * Math.sin(time * 2.3)); add(out, "Ear_R", -0.3, 0, -0.35 - 0.15 * Math.sin(time * 2.3 + 1));
      add(out, "Tail2", 0, 0.1 * Math.sin(time * 1.3));
      break;
    }
    case "recover": { // standing back up with a shake of the head
      const k = smooth(t / 0.6);
      blendPose(out, SIT, STAND, k);
      const sh = Math.exp(-t * 3) * Math.sin(t * 22);
      add(out, "Head", 0, 0.35 * sh, 0.2 * sh); add(out, "Neck", 0, 0.15 * sh);
      breathe(out, k);
      break;
    }
    case "armoured": copyPose(out, PROUD); breathe(out, 0.7); lookHead(out, look, 0.8); break;
    case "breathWindup": { // the head goes back as it draws in a breath
      blendPose(out, PROUD, WINDUP, smooth(t / 0.6));
      add(out, "Spine2", -0.04 * Math.sin(time * 5));
      lookHead(out, look, 0.5);
      break;
    }
    case "breath": { // head thrust forward, jaw wide open
      blendPose(out, WINDUP, BREATH, smooth(t / 0.15));
      add(out, "Head", 0.04 * Math.sin(time * 25));
      break;
    }
    case "defeated": { // the friendly sit: head tilted, ears up, tail wagging
      copyPose(out, SIT);
      add(out, "Neck", -0.35); add(out, "Head", -0.1, 0, 0.32); add(out, "Jaw", 0.12);
      both(out, "Ear_S", 0.15);
      add(out, "Tail1", 0.1, 0.55 * Math.sin(time * 9)); add(out, "Tail2", 0, 0.35 * Math.sin(time * 9 - 0.7)); add(out, "Tail3", 0, 0.3 * Math.sin(time * 9 - 1.3));
      add(out, "Spine2", 0.02 * Math.sin(time * 9 * 2));
      break;
    }
    default: copyPose(out, STAND); breathe(out);
  }
  return out;
}

// ---- forward kinematics (Babylon's RotationYawPitchRoll: z, then x, then y) ----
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
/** The whole body's tilt round (0, 0, pz): a model point -> the root's frame. */
export function tiltPoint(pose, v) {
  const r = rot([v[0], v[1], v[2] - pose.pz], { x: pose.tilt, y: 0, z: 0 });
  return [r[0], r[1], r[2] + pose.pz];
}
/** A point given local to a bone's joint, in the root's frame (with the tilt, without the ground offset). */
export function wolfPoint(pose, bone, local = [0, 0, 0]) {
  let v = local, n = bone;
  while (n) {
    v = rot(v, pose.bones[n]);
    const par = PARENT[n], pv = PIVOTS[n], pp = par ? PIVOTS[par] : [0, 0, 0];
    v = [v[0] + pv[0] - pp[0], v[1] + pv[1] - pp[1], v[2] + pv[2] - pp[2]];
    n = par;
  }
  return tiltPoint(pose, v);
}
/** The root's height (above the ice) that puts the lowest contact point on the ice, plus the pose's lift. */
export function groundOffset(pose) {
  let lo = Infinity;
  for (const [b, l] of CONTACTS) lo = Math.min(lo, wolfPoint(pose, b, l)[1]);
  return -lo + (pose.lift || 0);
}

/** A stateful poser: crossfades BLEND s from the pose shown at a state change into the new state's live pose. */
export function createWolfPoser() {
  const from = emptyPose(), live = emptyPose(), out = emptyPose();
  let state = null, t = 0, fade = 1;
  return {
    get state() { return state; },
    step(dt, next, look = 0, time = 0) {
      if (next !== state) {
        if (state !== null) { copyPose(from, out); fade = 0; } else fade = 1;
        state = next; t = 0;
      } else t += dt;
      fade = Math.min(1, fade + dt / BLEND);
      wolfPose({ state, t, time, look }, live);
      return fade >= 1 ? copyPose(out, live) : blendPose(out, from, live, smooth(fade));
    },
  };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The root's next yaw toward `target` (a heading), at most `rate` rad/s. */
export function turnToward(yaw, target, dt, rate = TURN_RATE) {
  const d = wrap(target - yaw), m = rate * dt;
  return wrap(yaw + Math.max(-m, Math.min(m, d)));
}

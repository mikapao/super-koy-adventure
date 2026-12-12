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
import { WOLF_SCALE } from "./wolfModel.js";
import { WOLF } from "../../logic/wolfBoss.js";

const S = WOLF_SCALE; // T129: the wolf is 0.7x its T124 sculpt; every length here (pivots, contacts, the crown seat) is scaled by it
const scaled = (v) => v.map((x) => x * S);
export const BONES = [
  "Root", "Pelvis", "Spine1", "Spine2", "Neck", "Head", "Jaw", "Ear_L", "Ear_R", "Tail1", "Tail2", "Tail3",
  "FrontLeg_L_Clavicle", "FrontLeg_L_UpperArm", "FrontLeg_L_Forearm", "FrontLeg_L_Paw", "HindLeg_L_Thigh", "HindLeg_L_Calf", "HindLeg_L_Hock", "HindLeg_L_Paw",
  "FrontLeg_R_Clavicle", "FrontLeg_R_UpperArm", "FrontLeg_R_Forearm", "FrontLeg_R_Paw", "HindLeg_R_Thigh", "HindLeg_R_Calf", "HindLeg_R_Hock", "HindLeg_R_Paw",
];
/** Joint pivots of the T124 mesh (model space, metres, before WOLF_SCALE); PIVOTS below are the scaled ones. */
const T124_PIVOTS = {
  Root: [0, 0, 0], Pelvis: [0, 3.28, -1.29], Spine1: [0, 3.23, -0.4], Spine2: [0, 3.28, 0.6], Neck: [0, 3.88, 1.54], Head: [0, 4.66, 2.18],
  Jaw: [0, 4.43, 2.67], Ear_L: [-0.42, 5.37, 2.32], Ear_R: [0.42, 5.37, 2.32], Tail1: [0, 3.6, -1.94], Tail2: [0, 2.93, -2.49], Tail3: [0, 2.14, -3.1],
  FrontLeg_L_Clavicle: [-0.48, 3.73, 1.09], FrontLeg_L_UpperArm: [-0.66, 3.18, 1.35], FrontLeg_L_Forearm: [-0.72, 1.94, 1.21], FrontLeg_L_Paw: [-0.78, 0.5, 1.49],
  HindLeg_L_Thigh: [-0.6, 3.23, -1.54], HindLeg_L_Calf: [-0.68, 1.84, -1.07], HindLeg_L_Hock: [-0.72, 1.14, -1.97], HindLeg_L_Paw: [-0.75, 0.34, -1.85],
  FrontLeg_R_Clavicle: [0.48, 3.73, 1.09], FrontLeg_R_UpperArm: [0.66, 3.18, 1.35], FrontLeg_R_Forearm: [0.72, 1.94, 1.21], FrontLeg_R_Paw: [0.78, 0.5, 1.49],
  HindLeg_R_Thigh: [0.6, 3.23, -1.54], HindLeg_R_Calf: [0.68, 1.84, -1.07], HindLeg_R_Hock: [0.72, 1.14, -1.97], HindLeg_R_Paw: [0.75, 0.34, -1.85],
};
/** Joint pivots of the wolf (model space, metres, WOLF_SCALE applied); a test checks them against wolfModel.js. */
export const PIVOTS = Object.fromEntries(Object.entries(T124_PIVOTS).map(([n, v]) => [n, scaled(v)]));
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
].map(([b, l]) => [b, scaled(l)]);
/** The forehead crystal's seat on the Head bone (local to its joint) and its outward axis (wolf.js puts the crystal there). */
export const CROWN = { at: scaled([0, 0.6, 0.9]), axis: [0, 0.57, 0.82] };
export const STATES = ["idle", "watch", "crouch", "charge", "slide", "crash", "dizzy", "recover", "armoured", "breathWindup", "breath", "defeated"];
export const BLEND = 0.25; // s of crossfade between two states
export const TURN_RATE = 3.0; // rad/s the body turns toward the fight heading
const HIND_PZ = -1.8 * S; // the tilt pivot: between the hind paws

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
  const { state = "idle", t = 0, time = 0, look = 0, prev = null } = input;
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
    case "charge": gallop(out, time); break;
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
    case "recover": { // standing back up with a shake of the head (T129: from the slide it straightens up from the braced slide, not from a sit)
      const k = smooth(t / 0.6);
      blendPose(out, prev === "slide" ? SLIDE : SIT, STAND, k);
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

// ---- T129: the charge, a canine rotary gallop ----
// The paws follow foot paths in the root frame and the legs are solved onto them (2-bone IK in the leg's side plane), so a paw on the ice
// stays put while the body runs over it (it moves back at the charge speed: no skating) and the soles are flat on the ice. One stride:
//   hind L lands, hind R lands (the hind legs push, the body stretches, the front legs reach far forward), front R lands, front L lands
//   (the chest dips, the body gathers: the hind legs swing forward under the belly), then a short flight with the legs tucked.
// The spine flexes and extends with the stride, the back rises and falls a little, the head and neck counter the body's pitch and bob
// (steadier than the body), the ears lie back, the tail streams behind with a lag.
/** Gallop timing (fractions of one stride). */
export const GALLOP = {
  rate: 2.4,           // strides per second (14 m/s at this size: a 5.8 m stride)
  speed: WOLF.chargeSpeed,
  // each paw: the moment it lands and the part of the stride it stays on the ice (rotary order: hind L, hind R, front R, front L, flight)
  feet: {
    HindLeg_L: { land: 0.0, duty: 0.3 }, HindLeg_R: { land: 0.1, duty: 0.3 },
    FrontLeg_R: { land: 0.38, duty: 0.22 }, FrontLeg_L: { land: 0.5, duty: 0.22 },
  },
};
const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const lerp = (a, b, k) => a + (b - a) * k;
// planar (side view) vectors as [y, z]; a rotation about x by a turns the angle atan2(z, y) by +a (Babylon's x rotation)
const ang = (y, z) => Math.atan2(z, y);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // joint angles in (-PI, PI] so the crossfades never spin a leg round
const LEG = {};
for (const [name, chain] of [["HindLeg", ["Thigh", "Calf", "Hock", "Paw"]], ["FrontLeg", ["UpperArm", "Forearm", "Paw"]]]) {
  const P = (j) => PIVOTS[`${name}_R_${j}`], d = (a, b) => [P(b)[1] - P(a)[1], P(b)[2] - P(a)[2]];
  const d1 = d(chain[0], chain[1]), d2 = d(chain[1], chain[2]), d3 = name === "HindLeg" ? d("Hock", "Paw") : null;
  LEG[name] = { d1, d2, d3, l1: Math.hypot(...d1), l2: Math.hypot(...d2), bend: Math.sign(d1[0] * d2[1] - d1[1] * d2[0]), pawY: P("Paw")[1], pawZ: P("Paw")[2] };
}
// smooth keyframes [[w, v], ...] (cosine ease between keys)
const keys = (k, w) => {
  for (let i = 1; i < k.length; i++) if (w <= k[i][0]) { const u = (w - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return lerp(k[i - 1][1], k[i][1], 0.5 - 0.5 * Math.cos(Math.PI * u)); }
  return k[k.length - 1][1];
};
/** 2-bone IK in the side plane: from joint `p` ([y, z]) to target `t`; abs = the parent's absolute angle; returns the two absolute angles. */
function solve2(L, p, t) {
  let dy = t[0] - p[0], dz = t[1] - p[1];
  const dist = Math.min(L.l1 + L.l2 - 1e-4, Math.max(Math.abs(L.l1 - L.l2) + 1e-4, Math.hypot(dy, dz)));
  const base = ang(dy, dz), a = Math.acos(Math.min(1, Math.max(-1, (L.l1 * L.l1 + dist * dist - L.l2 * L.l2) / (2 * L.l1 * dist))));
  // the two knee / elbow solutions: keep the one that bends like the rest pose
  let best = null;
  for (const sgn of [1, -1]) {
    const th = base + sgn * a, k = [p[0] + Math.cos(th) * L.l1, p[1] + Math.sin(th) * L.l1];
    const e = [p[0] + Math.cos(base) * dist, p[1] + Math.sin(base) * dist];
    const s2 = [e[0] - k[0], e[1] - k[1]], s1 = [k[0] - p[0], k[1] - p[1]];
    if (Math.sign(s1[0] * s2[1] - s1[1] * s2[0]) === L.bend || best === null) best = [th - ang(...L.d1), ang(...s2) - ang(...L.d2)];
  }
  return best;
}
/** The pose of one moment of the gallop (`time` drives the stride). Pure; writes `out`. */
export function gallop(out, time) {
  const ph = frac(time * GALLOP.rate);
  copyPose(out, STAND);
  // the body: height of the root over the ice (low as the front legs catch it, highest in the flight), pitch, spine flex (+1 gathered, -1 stretched)
  const H = (-0.12 - 0.1 * Math.cos(TAU * (ph - 0.45))) * S / 0.7;
  const flex = (p) => Math.cos(TAU * (p - 0.9));
  const f = flex(ph);
  out.tilt = 0.045 * Math.cos(TAU * (ph - 0.55));
  const B = out.bones;
  B.Pelvis.x = -0.14 * f; B.Spine1.x = 0.1 * f; B.Spine2.x = 0.07 * f;
  // head and neck: low and forward, countering the body's pitch and bob so the head runs steadier than the body
  const bodyPitch = out.tilt + B.Pelvis.x + B.Spine1.x + B.Spine2.x, bob = (H / S + 0.12 / 0.7) * 1.4;
  B.Neck.x = 0.3 - bodyPitch * 0.85 + bob;
  B.Head.x = -0.12 - bob * 0.9 - bodyPitch * 0.1;
  B.Jaw.x = 0.12 + 0.04 * Math.sin(TAU * ph);
  for (const S2 of ["L", "R"]) B[`Ear_${S2}`].x = -0.9;
  // the tail streams behind, following the spine with a lag
  B.Tail1.x = 0.75 - 0.12 * flex(ph - 0.08); B.Tail2.x = -0.2 - 0.12 * flex(ph - 0.16); B.Tail3.x = -0.12 - 0.12 * flex(ph - 0.24);
  B.Tail1.y = 0.05 * Math.sin(TAU * ph);
  // the legs
  for (const side of ["L", "R"]) {
    for (const name of ["HindLeg", "FrontLeg"]) {
      const L = LEG[name], ft = GALLOP.feet[`${name}_${side}`], hind = name === "HindLeg";
      const s = (GALLOP.speed * ft.duty) / GALLOP.rate / 2; // half the ground the paw covers under the body while it is down
      const zc = L.pawZ + (hind ? 0.12 : 0.1) * S / 0.7;
      const u = frac(ph - ft.land), stance = u < ft.duty, w = stance ? u / ft.duty : (u - ft.duty) / (1 - ft.duty);
      let z, y, pawAbs, M = 0, clav = 0;
      if (stance) { // on the ice: the paw moves back at the ground speed, flat
        z = zc + s - 2 * s * w; y = -H + L.pawY; pawAbs = 0;
        M = lerp(-0.2, 0.45, w); clav = lerp(-0.25, 0.3, w);
      } else { // in the air: lift and fold, swing forward, reach, land
        let prog, lift; // prog: 0 = where it left the ice .. 1 = where it lands (a little past it first, then back: it meets the ice moving back)
        if (hind) { // kicked up behind, then swung forward under the belly, reaching to land
          const ov = 0.15 * S / 0.7;
          prog = smooth(w / 0.8) * (1 + ov / (2 * s)) - (ov / (2 * s)) * smooth((w - 0.8) / 0.2);
          lift = 0.6 * Math.sin(Math.PI * Math.pow(w, 0.6));
          M = keys([[0, 0.45], [0.25, 1.1], [0.8, -0.35], [1, -0.2]], w);
          pawAbs = 0.7 * Math.sin(Math.PI * w);
        } else { // tucked up under the chest (paw folded back), then reaching far forward, paw open, to land
          prog = keys([[0, 0], [0.3, 0.3], [0.72, 1.1], [1, 1]], w);
          lift = keys([[0, 0], [0.3, 0.85], [0.75, 0.42], [1, 0]], w);
          clav = keys([[0, 0.3], [0.7, -0.32], [1, -0.25]], w);
          pawAbs = keys([[0, 0], [0.3, 1.5], [0.65, 0.2], [1, -0.08]], w);
        }
        z = zc - s + 2 * s * prog;
        y = -H + L.pawY + lift * S / 0.7;
      }
      if (hind) {
        const A0 = out.tilt + B.Pelvis.x, hip = wolfPoint(out, `HindLeg_${side}_Thigh`);
        const ma = ang(...L.d3) + M, ml = Math.hypot(...L.d3);
        const [b1, b2] = solve2(L, [hip[1], hip[2]], [y - Math.cos(ma) * ml, z - Math.sin(ma) * ml]);
        B[`HindLeg_${side}_Thigh`].x = wrapA(b1 - A0); B[`HindLeg_${side}_Calf`].x = wrapA(b2 - b1); B[`HindLeg_${side}_Hock`].x = wrapA(M - b2); B[`HindLeg_${side}_Paw`].x = wrapA(pawAbs - M);
      } else {
        B[`FrontLeg_${side}_Clavicle`].x = clav;
        const A0 = bodyPitch + clav, sh = wolfPoint(out, `FrontLeg_${side}_UpperArm`);
        const [b1, b2] = solve2(L, [sh[1], sh[2]], [y, z]);
        B[`FrontLeg_${side}_UpperArm`].x = wrapA(b1 - A0); B[`FrontLeg_${side}_Forearm`].x = wrapA(b2 - b1); B[`FrontLeg_${side}_Paw`].x = wrapA(pawAbs - b2);
      }
    }
  }
  // the root stands H over the ice; in the flight (no paw down) `lift` keeps it there
  let lo = Infinity;
  for (const [b, l] of CONTACTS) lo = Math.min(lo, wolfPoint(out, b, l)[1]);
  out.lift = Math.max(0, H + lo);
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
  let state = null, prev = null, t = 0, fade = 1, gFrom = 0;
  return {
    get state() { return state; },
    step(dt, next, look = 0, time = 0) {
      if (next !== state) {
        if (state !== null) { copyPose(from, out); gFrom = groundOffset(out); fade = 0; } else fade = 1;
        prev = state; state = next; t = 0;
      } else t += dt;
      fade = Math.min(1, fade + dt / BLEND);
      wolfPose({ state, t, time, look, prev }, live);
      if (fade >= 1) return copyPose(out, live);
      // T129: the root height fades too (from the old pose's to the new one's), so a blend never drops or pops the body when the lowest
      // paw changes (e.g. crouch -> gallop); it only rises if a blended paw would go under the ice
      const k = smooth(fade);
      blendPose(out, from, live, k);
      out.lift = 0;
      const lo = -groundOffset(out);
      out.lift = Math.max(0, gFrom + (groundOffset(live) - gFrom) * k + lo);
      return out;
    },
  };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The root's next yaw toward `target` (a heading), at most `rate` rad/s. */
export function turnToward(yaw, target, dt, rate = TURN_RATE) {
  const d = wrap(target - yaw), m = rate * dt;
  return wrap(yaw + Math.max(-m, Math.min(m, d)));
}

// T150: the poses of the Dessert Town residents (pure: no Babylon, no DOM). Like the village npcPose (world/village/npcGeo.js): rotations
// (radians, [x, y, z], Babylon order) per pivot bone plus a root bob, on top of the bind pose (the neutral A-pose of residentGeo.js).
//   residentPose(type, state, t) -> { rootY, torso, head, armL, armR, legL, legR }
// state: "idle" (breathing: a slow torso sway, a little head bob, the arms float out and in), "walk" (t = the walk phase in radians: legs and
// arms swing opposite, a bob twice per stride), "talk" (t = seconds since the talk began: a nod in the first second, then small head turns,
// and the free hand gestures in a slow beat). The prop bones (prop_<item>_root) keep their rest pose: a prop follows the arm that holds it.
// Rotation convention (as the village): a positive rotation about x swings a hanging part's lower end backwards (+x on the head = a nod
// forward, on a leg = the foot goes back). R = the character's right = +x.
export const POSE_LIMIT = 0.7;
// [left, right] arm swing while walking (an arm that holds a long prop swings less) and the free hand that gestures in "talk"
const ARMS = {
  baker: { swing: [1, 0.5], talk: "armL" },
  guard: { swing: [0.25, 0.2], talk: "armL" }, // halberd in the right hand, the wafer shield on the left arm
  messenger: { swing: [1, 0.6], talk: "armL" },
  elder: { swing: [0.6, 0.12], talk: "armL" }, // the pretzel staff in the right hand
  child: { swing: [1, 0.5], talk: "armL" },
};
// stride amplitude (rad) and bob height (m) per type (short legs: a quicker, smaller stride)
const STRIDE = { baker: [0.42, 0.018], guard: [0.4, 0.02], messenger: [0.45, 0.02], elder: [0.22, 0.008], child: [0.48, 0.018] };

export function residentPose(type, state, t = 0) {
  const A = ARMS[type] || ARMS.baker, [amp, bob] = STRIDE[type] || STRIDE.baker;
  t = Number.isFinite(t) ? t : 0;
  const p = { rootY: 0, torso: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0] };
  const br = Math.sin(t * 1.6); // breathing
  if (state === "walk") {
    const s = Math.sin(t) * amp;
    p.legR[0] = -s; p.legL[0] = s;
    p.armR[0] = s * A.swing[1]; p.armL[0] = -s * A.swing[0];
    p.rootY = bob * (1 + Math.cos(2 * t)) * 0.5;
    p.torso[0] = 0.04; p.torso[1] = 0.05 * Math.sin(t);
    p.torso[2] = type === "baker" || type === "child" ? 0.03 * Math.sin(t) : 0; // a little waddle for the round ones
    p.head[0] = -0.02; p.head[1] = -p.torso[1] * 0.6;
    return p;
  }
  // idle (and the base of talk): breathing
  p.torso[0] = 0.015 * br; p.head[0] = 0.025 * Math.sin(t * 1.6 + 0.7);
  p.armL[2] = -0.02 * br; p.armR[2] = 0.02 * br; // the A-pose arms float out and in (L: -z = out, R: +z = out)
  p.rootY = 0.002 * (1 + br);
  if (state === "talk") {
    const e = Math.min(1, Math.max(0, t / 1.0));
    p.head[0] += 0.28 * Math.abs(Math.sin(Math.PI * 2 * e)) * (1 - 0.5 * e); // the nod (twice, smaller)
    p.head[1] = 0.12 * Math.sin(t * 1.3) * Math.min(1, t); // small turns while talking
    const g = 0.5 + 0.5 * Math.sin(t * 2.4 - Math.PI / 2); // 0..1, the gesture beat
    const arm = p[A.talk], side = A.talk === "armL" ? -1 : 1;
    arm[0] = -0.45 * g * Math.min(1, t * 2); // the free hand comes up in front
    arm[2] += side * 0.12 * g; // and a little out
  }
  return p;
}

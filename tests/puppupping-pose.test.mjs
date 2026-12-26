// T160: Magic Puppupping's fight poses (src/actors/boss/puppuppingPose.js, pure) and applyPose (src/actors/boss/puppupping.js).
// Every state and one-shot has a pose, the angles stay sane, the paws and the wand never go through her head, buns, body or legs (slice
// boxes measured off the real T158d mesh), the crossfades never jump, float / grounded / throw heights, determinism, and the Babylon side.
// Run: node --test tests/puppupping-pose.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as PP from "../src/actors/boss/puppuppingPose.js";
import { puppuppingGeometry, puppuppingParents, PUPPUPPING_BONES } from "../src/actors/boss/puppuppingGeo.js";
import { PUPP } from "../src/logic/puppuppingBoss.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const g = puppuppingGeometry(); // the game model: the wand in her right hand
const m = g.mesh;
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---- the obstacles: per 5 cm slice (rest model space) the x / z extent of each body part's triangles (sampled densely) ----
const OBSTACLES = ["head_pivot", "bun_R_pivot", "bun_L_pivot", "torso_pivot", "leg_R_pivot", "leg_L_pivot"];
const SLICE = 0.05;
const slices = {};
for (const bn of OBSTACLES) {
  const bi = g.bones.indexOf(bn), S = {};
  for (let t = 0; t < m.indices.length; t += 3) {
    const [i0, i1, i2] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    if (m.bones[i0] !== bi) continue;
    const Q = (i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
    const a = Q(i0), b = Q(i1), c = Q(i2);
    for (let u = 0; u <= 1; u += 0.125) for (let v = 0; u + v <= 1.0001; v += 0.125) {
      const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
      const k = Math.floor(p[1] / SLICE), s = (S[k] ||= [9, -9, 9, -9]);
      s[0] = Math.min(s[0], p[0]); s[1] = Math.max(s[1], p[0]); s[2] = Math.min(s[2], p[2]); s[3] = Math.max(s[3], p[2]);
    }
  }
  slices[bn] = S;
}
// the checked points: the paw grips, the paw tips and the middle of each arm, and the wand's points (shaft ends, bow, crescent horns, orb, top)
const armAt = (s, a) => [s * Math.cos(Math.PI / 6) * a, -Math.sin(Math.PI / 6) * a, 0];
const CHECK = [
  ["handR", "arm_R_pivot", armAt(1, 0.297)], ["tipR", "arm_R_pivot", armAt(1, 0.36)], ["midR", "arm_R_pivot", armAt(1, 0.2)],
  ["handL", "arm_L_pivot", armAt(-1, 0.297)], ["tipL", "arm_L_pivot", armAt(-1, 0.36)], ["midL", "arm_L_pivot", armAt(-1, 0.2)],
  ...Object.entries(PP.WAND_POINTS).map(([k, v]) => ["wand." + k, "prop_crescent_wand_root", v]),
];
// a point is "through" a part when it lies deeper than TOL inside that part's slice box (the boxes are a little bigger than the rounded,
// faceted parts: the wand's inner crescent horn already touches the head's box by 4 mm in the T158 rest pose)
const TOL = 0.03;
const TOL_BLEND = 0.06; // mid-crossfade (a few frames of a 0.4 s blend: the wand's 3 cm stub end may graze her bodice)
function clashes(pose, tol = TOL) {
  const out = [];
  for (const [name, bone, local] of CHECK) {
    const p = PP.pupPoint(pose, bone, local);
    for (const bn of OBSTACLES) {
      const l = PP.toBone(pose, bn, p), pv = PP.PIVOTS[bn], r = [l[0] + pv[0], l[1] + pv[1], l[2] + pv[2]];
      const s = slices[bn][Math.floor(r[1] / SLICE)];
      if (!s) continue;
      const depth = Math.min(r[0] - s[0], s[1] - r[0], r[2] - s[2], s[3] - r[2]);
      if (depth > tol) out.push(`${name} in ${bn} by ${depth.toFixed(3)}`);
    }
    if (name.startsWith("wand") && pose.ground >= 1 && p[1] < -0.02) out.push(`${name} under the floor (${p[1].toFixed(3)})`);
  }
  return out;
}
const lowestSole = (pose) => Math.min(...PP.CONTACTS.map(([b, l]) => PP.pupPoint(pose, b, l)[1]));
// samples of every state (t, time) and every one-shot over the states the T159 rules play it on: the laugh over pose (Act 1 wrong guess),
// float (Act 2 hits) and pull (Act 3 stomp hits), plus idle; the bat only while she floats (Act 2)
const ANIM_BASES = { laugh: ["idle", "pose", "float", "pull"], bat: ["float"] };
function samples() {
  const out = [];
  for (const state of PP.STATES) for (let i = 0; i < 48; i++) out.push({ state, t: state === "throw" ? i * 0.03 : i * 0.11, time: i * 0.173 });
  for (const anim of PP.ANIMS) for (const state of ANIM_BASES[anim]) {
    const L = anim === "bat" ? PUPP.batTime + 0.1 : PUPP.laughTime;
    for (let i = 0; i <= 30; i++) out.push({ state, t: 2, time: i * 0.21, anim, animT: (L * i) / 30 });
  }
  return out;
}
const LIMITS = { // |angle| per pivot (rad)
  boss_magic_puppupping_root: 0.15, torso_pivot: 0.6, head_pivot: 0.7, bun_R_pivot: 0.4, bun_L_pivot: 0.4,
  arm_R_pivot: 2.2, arm_L_pivot: 2.2, leg_R_pivot: 0.6, leg_L_pivot: 0.6, prop_crescent_wand_root: 2.6,
};

test("the rig: pivots, parents, the hand socket, the wand points and the soles match the T158d model", () => {
  assert.deepEqual(PP.BONES, PUPPUPPING_BONES);
  const parents = puppuppingParents("hand");
  PP.BONES.forEach((bn, i) => {
    for (let k = 0; k < 3; k++) assert.ok(near(PP.PIVOTS[bn][k], g.pivots[i][k], 1e-3), `${bn} pivot`);
    assert.equal(PP.PARENT[bn], parents[i] >= 0 ? PP.BONES[parents[i]] : null, `${bn} parent`);
  });
  const hs = PP.pupPoint(PP.emptyPose(), "arm_R_pivot", PP.HAND_LOCAL);
  for (let k = 0; k < 3; k++) assert.ok(near(hs[k], g.handSocket[k], 1e-3), "the right paw grip = the wand bone");
  // every wand point lies on the wand (within 5 cm of one of its vertices, rest pose)
  const wi = g.bones.indexOf("prop_crescent_wand_root"), P = PP.PIVOTS.prop_crescent_wand_root, wv = [];
  for (const mm of [g.mesh, g.orbMesh]) for (let i = 0; i < mm.bones.length; i++) if (mm.bones[i] === wi) wv.push([mm.positions[i * 3] - P[0], mm.positions[i * 3 + 1] - P[1], mm.positions[i * 3 + 2] - P[2]]);
  const oc = [0, 1, 2].map((k) => g.orbMesh.positions.filter((_, i) => i % 3 === k).reduce((a, b) => a + b, 0) / (g.orbMesh.positions.length / 3) - P[k]);
  assert.ok(Math.hypot(...oc.map((v, k) => v - PP.WAND_POINTS.orb[k])) < 0.01, "the orb point is the orb's centre");
  for (const [n, p] of Object.entries(PP.WAND_POINTS)) {
    if (n === "orb") continue;
    const d = Math.min(...wv.map((v) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2])));
    assert.ok(d < 0.05, `wand point ${n} is ${d.toFixed(3)} m off the wand`);
  }
  assert.ok(near(lowestSole(PP.emptyPose()), 0, 1e-3), "the soles are on y 0 at rest");
  assert.ok(near(PP.groundOffset(PP.emptyPose()), 0, 1e-3));
});

test("every state and one-shot has a pose: finite, every pivot, angles inside sane limits, small offsets", () => {
  for (const s of PP.STATES) assert.ok(typeof s === "string");
  assert.deepEqual(PP.ANIMS, ["laugh", "bat"]);
  // the T159 pose names all have a pose
  for (const s of ["idle", "shuffle", "pose", "float", "throw", "pullStrings", "tangled", "dizzy", "friendly"]) assert.ok(PP.STATES.includes(PP.ALIAS[s] || s), s);
  for (const inp of samples()) {
    const p = PP.puppuppingPose(inp);
    for (const bn of PP.BONES) for (const k of ["x", "y", "z"]) {
      const v = p.bones[bn][k];
      assert.ok(Number.isFinite(v), `${inp.state}/${inp.anim || ""} ${bn}.${k} finite`);
      assert.ok(Math.abs(v) <= LIMITS[bn], `${inp.state}/${inp.anim || ""} ${bn}.${k} = ${v.toFixed(3)} > ${LIMITS[bn]}`);
    }
    assert.ok(Math.abs(p.offset.x) <= 0.05 && Math.abs(p.offset.z) <= 0.05, "a small sway only");
    assert.ok(p.offset.y >= -0.08 && p.offset.y <= 0.15, `${inp.state} offset.y ${p.offset.y}`);
  }
  // the alias
  const a = PP.puppuppingPose({ state: "pullStrings", t: 1, time: 2 }), b = PP.puppuppingPose({ state: "pull", t: 1, time: 2 });
  assert.deepEqual(a, b, "pullStrings (T159) = pull");
});

test("no paw or wand through her head, buns, body or legs, and the wand never under the floor, in every pose and one-shot", () => {
  const bad = [];
  for (const inp of samples()) { const c = clashes(PP.puppuppingPose(inp)); if (c.length) bad.push(`${inp.state}${inp.anim ? "+" + inp.anim : ""} t ${inp.t} time ${inp.time.toFixed(2)} animT ${(inp.animT || 0).toFixed(2)}: ${c.join(", ")}`); }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} clashes`);
});

// a poser run through a list of [state, anim, seconds] at 60 fps; returns every frame's pose (copies)
function run(steps, t0 = 0) {
  const poser = PP.createPuppuppingPoser(), frames = [];
  let time = t0;
  for (const [state, anim, secs] of steps) for (let i = 0; i < Math.round(secs * 60); i++) {
    time += 1 / 60;
    const p = poser.step(1 / 60, state, anim, time);
    frames.push({ state, anim, t: (i + 1) / 60, pose: PP.copyPose(PP.emptyPose(), p) });
  }
  return frames;
}
const MAX_ANGLE_STEP = 0.3; // rad per 60 fps frame (every pivot but the wand's)
const MAX_OFFSET_STEP = 0.03; // m per frame
// the wand is checked by how far its points move per frame: it often points almost along her arm, where its Euler angles swing fast
// while the wand itself only rolls a little (the crescent twirls)
const MAX_WAND_STEP = 0.12; // m per frame (7 m/s: the wand top is 1.5 m out from her hips)
const MAX_SWING_STEP = 0.35; // m per frame in her two quick swings: the bat (0.4 s swat) and the throw (wind-up 0.6 s, toss 0.4 s, then
                              // the follow-through): the wand top at up to 20 m/s, no teleport
const WAND_TRACK = ["bottom", "orb", "top", "crescentIn", "crescentOut"];

test("the crossfades never jump: every state change (all pairs) and every one-shot start / end, at 60 fps; no clashes mid-blend", () => {
  const seqs = [];
  for (const a of PP.STATES) for (const b of PP.STATES) if (a !== b) seqs.push([[a, "", 1.3], [b, "", 0.8]]);
  for (const an of PP.ANIMS) for (const s of ANIM_BASES[an]) seqs.push([[s, "", 0.5], [s, an, an === "bat" ? PUPP.batTime : PUPP.laughTime], [s, "", 0.6]]);
  seqs.push([["pose", "", 0.5], ["pose", "laugh", 0.5], ["idle", "", 0.6]]); // a laugh cut short by a state change
  seqs.push([["float", "", 0.5], ["throw", "", PUPP.throwWindup], ["float", "", 1]]); // the toss, as the T159 rules run it
  let worst = 0, worstAt = "", worstOff = 0, worstWand = 0, worstWandAt = "", worstSwing = 0;
  const bad = [];
  for (const sq of seqs) {
    const fr = run(sq);
    for (let i = 1; i < fr.length; i++) {
      const A = fr[i - 1].pose, B = fr[i].pose;
      for (const w of WAND_TRACK) {
        const pa = PP.wandPoint(A, w), pb = PP.wandPoint(B, w), d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]);
        if (fr[i].anim === "bat" || fr[i].state === "throw") { worstSwing = Math.max(worstSwing, d); continue; }
        if (d > worstWand) { worstWand = d; worstWandAt = `${sq.map((s) => s[0] + (s[1] ? "+" + s[1] : "")).join(">")} frame ${i} ${w}`; }
      }
      for (const bn of PP.BONES) for (const k of ["x", "y", "z"]) {
        if (bn === "prop_crescent_wand_root") continue;
        const d = Math.abs(B.bones[bn][k] - A.bones[bn][k]);
        if (d > worst) { worst = d; worstAt = `${sq.map((s) => s[0] + (s[1] ? "+" + s[1] : "")).join(">")} frame ${i} ${bn}.${k}`; }
      }
      for (const k of ["x", "y", "z"]) worstOff = Math.max(worstOff, Math.abs(B.offset[k] - A.offset[k]));
      // (mid-blend clashes into the throw only from the float: the rules throw only from there)
      if (i % 3 === 0 && (fr[i].state !== "throw" || sq[0][0] === "float")) { const c = clashes(B, TOL_BLEND); if (c.length) bad.push(`${sq.map((s) => s[0] + (s[1] ? "+" + s[1] : "")).join(">")} frame ${i}: ${c.join(", ")}`); }
      if (fr[i].pose.ground >= 1 && fr[i - 1].pose.ground >= 1) assert.ok(lowestSole(B) >= -0.003, `no sole under the floor mid-blend (${lowestSole(B)})`);
    }
  }
  console.log(`crossfades: largest angle step ${worst.toFixed(3)} rad (${worstAt}), largest offset step ${worstOff.toFixed(4)} m, largest wand point step ${worstWand.toFixed(3)} m (${worstWandAt})`);
  assert.ok(worstWand <= MAX_WAND_STEP, `wand step ${worstWand} at ${worstWandAt}`);
  assert.ok(worstSwing <= MAX_SWING_STEP, `swing step ${worstSwing}`);
  console.log(`  the bat and the toss: wand points up to ${worstSwing.toFixed(3)} m per frame`);
  assert.ok(worst <= MAX_ANGLE_STEP, `angle step ${worst} at ${worstAt}`);
  assert.ok(worstOff <= MAX_OFFSET_STEP, `offset step ${worstOff}`);
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} clashes mid-blend`);
});

test("float: her feet stay near PUPP.floatY (the bob and the dangling legs only add a little); throw / bat in the air too", () => {
  let lo = Infinity, hi = -Infinity;
  for (const state of ["float", "throw"]) for (let i = 0; i < 200; i++) {
    const p = PP.puppuppingPose({ state, t: state === "throw" ? (i % 40) * 0.03 : i * 0.05, time: i * 0.05, anim: i % 3 ? "" : "bat", animT: (i % 7) * 0.05 });
    assert.equal(p.ground, 0, "a floating pose");
    const feet = PUPP.floatY + lowestSole(p); // the root node at b.her.y = floatY over the floor
    lo = Math.min(lo, feet); hi = Math.max(hi, feet);
  }
  console.log(`float: feet between ${lo.toFixed(3)} and ${hi.toFixed(3)} m (floatY ${PUPP.floatY})`);
  assert.ok(lo >= PUPP.floatY - 0.15 && hi <= PUPP.floatY + 0.1, `${lo} .. ${hi}`);
  assert.ok(hi - lo >= 0.05, "she bobs");
});

test("idle / pose / friendly stay on the floor (the lowest sole at 0); every other standing pose never sinks into it", () => {
  for (const state of PP.STATES) {
    if (state === "float" || state === "throw") continue;
    for (let i = 0; i < 120; i++) {
      const p = PP.puppuppingPose({ state, t: i * 0.05, time: i * 0.05 }), lo = lowestSole(p);
      if (["idle", "pose", "friendly"].includes(state)) assert.ok(Math.abs(lo) < 0.002, `${state} lowest sole ${lo}`);
      else assert.ok(lo >= -0.002 && lo <= 0.08, `${state} lowest sole ${lo}`);
    }
  }
  // the laugh over a standing pose keeps her feet down
  for (let i = 0; i <= 28; i++) assert.ok(Math.abs(lowestSole(PP.puppuppingPose({ state: "idle", anim: "laugh", animT: i * 0.05, time: i * 0.05 }))) < 0.002);
});

test("throw: the wand arm goes back in the wind-up, the toss leaves at the orb about PUPP.handY over her feet at t = PUPP.throwWindup", () => {
  const W = PUPP.throwWindup;
  const wind = PP.puppuppingPose({ state: "throw", t: 0.6 * W, time: 0 }), rel = PP.puppuppingPose({ state: "throw", t: W, time: 0 });
  assert.ok(PP.wandPoint(wind, "top")[2] < -0.5, "wind-up: the wand reaches back behind her");
  assert.ok(PP.handPoint(wind, "R")[2] < -0.1, "wind-up: the wand paw back");
  const orb = PP.wandPoint(rel, "orb");
  console.log(`throw release: orb at ${orb.map((v) => v.toFixed(2)).join(", ")} (PUPP.handY ${PUPP.handY})`);
  assert.ok(near(orb[1], PUPP.handY, 0.12), `release height ${orb[1]}`);
  assert.ok(orb[2] > 0.4, "released in front of her");
  // over the whole float bob the release height stays near handY
  for (let i = 0; i < 20; i++) assert.ok(near(PP.wandPoint(PP.puppuppingPose({ state: "throw", t: W, time: i * 0.13 }))[1], PUPP.handY, 0.18));
});

test("the poses read as asked", () => {
  const P = (state, o = {}) => PP.puppuppingPose({ state, t: 1, time: 1, ...o });
  const idle = P("idle");
  // pose: "ta-da!" arms out wide, the wand up
  const tada = P("pose");
  assert.ok(PP.handPoint(tada, "R")[0] > 0.45 && PP.handPoint(tada, "L")[0] < -0.42, "ta-da: both arms out");
  assert.ok(PP.handPoint(tada, "L")[1] > 0.75, "ta-da: the free arm up");
  assert.ok(PP.wandPoint(tada, "top")[1] > 1.45 && PP.wandPoint(tada, "top")[1] > PP.wandPoint(idle, "top")[1], "ta-da: the wand up");
  // laugh: the head tipped back, a paw up by her face, shaking
  const la = (at) => P("idle", { anim: "laugh", animT: at, time: at });
  assert.ok(la(0.7).bones.head_pivot.x < -0.25 && la(0.7).bones.torso_pivot.x < -0.1, "laugh: leaning back, head back");
  assert.ok(PP.handPoint(la(0.7), "L")[1] > 0.75, "laugh: a paw up by her mouth");
  const shake = [0.6, 0.62, 0.64, 0.66, 0.68, 0.7].map((a) => la(a).bones.torso_pivot.x);
  assert.ok(Math.max(...shake) - Math.min(...shake) > 0.04, "laugh: the shoulders shake");
  assert.deepEqual(la(PUPP.laughTime).bones.head_pivot, P("idle", { time: PUPP.laughTime }).bones.head_pivot, "laugh: back to the base pose at its end");
  // bat: the wand swings from behind to in front within PUPP.batTime
  const bat = (at) => P("float", { anim: "bat", animT: at });
  assert.ok(PP.wandPoint(bat(0.1), "top")[2] < -0.1 && PP.wandPoint(bat(0.25), "top")[2] > 0.5, "bat: a quick forehand swing");
  // dizzy: the head circles (both nod and tilt change), the wand droops
  const dz = [0, 0.5, 1, 1.5, 2, 2.5, 3].map((t) => P("dizzy", { time: t }).bones.head_pivot);
  assert.ok(Math.max(...dz.map((h) => h.x)) - Math.min(...dz.map((h) => h.x)) > 0.2 && Math.max(...dz.map((h) => h.z)) - Math.min(...dz.map((h) => h.z)) > 0.3, "dizzy: the head lolls round");
  const dzz = P("dizzy");
  assert.ok(PP.wandPoint(dzz, "top")[1] < PP.handPoint(dzz, "R")[1], "dizzy: the wand droops (its top below her paw)");
  // tangled: both paws down by her sides, wriggling
  const tg = P("tangled");
  assert.ok(PP.handPoint(tg, "R")[1] < 0.46 && PP.handPoint(tg, "L")[1] < 0.46 && PP.handPoint(tg, "R")[1] < PP.handPoint(idle, "R")[1] - 0.15 && Math.abs(PP.handPoint(tg, "R")[0]) < 0.46 && Math.abs(PP.handPoint(tg, "L")[0]) < 0.46, "tangled: arms pinned");
  const wr = [0, 0.1, 0.2, 0.3].map((t) => P("tangled", { time: t }).bones.torso_pivot.z);
  assert.ok(Math.max(...wr) - Math.min(...wr) > 0.08, "tangled: wriggling");
  // pull: both paws up in front, working in turn, the wand hand leading
  const pl = P("pull");
  for (const s of ["R", "L"]) { const h = PP.handPoint(pl, s); assert.ok(h[1] > 0.68 && h[2] > 0.1, `pull: the ${s} paw up in front`); }
  const pr = [0, 0.5, 1, 1.5].map((t) => { const q = P("pull", { time: t }); return PP.handPoint(q, "R")[1] - PP.handPoint(q, "L")[1]; });
  assert.ok(Math.max(...pr) > 0.03 && Math.min(...pr) < -0.03, "pull: the paws work up and down in turn");
  assert.ok(PP.wandPoint(pl, "top")[2] > 0.6, "pull: the wand points ahead");
  // friendly: the free paw up and waving, the wand lowered
  const fr = [0, 0.18, 0.36, 0.54].map((t) => PP.handPoint(P("friendly", { time: t }), "L"));
  assert.ok(Math.min(...fr.map((h) => h[1])) > 0.62, "friendly: the waving paw is up");
  assert.ok(Math.max(...fr.map((h) => h[1])) - Math.min(...fr.map((h) => h[1])) > 0.05, "friendly: it waves");
  assert.ok(PP.wandPoint(P("friendly"), "top")[1] < 0.8, "friendly: the wand lowered");
  // idle: the wand held up a little, a small sway
  assert.ok(PP.wandPoint(idle, "top")[1] > 1.4, "idle: wand up");
  const sw = [1.43, 4.28].map((t) => P("idle", { time: t }).bones.torso_pivot.z);
  assert.ok(Math.max(...sw) - Math.min(...sw) > 0.04, "idle: a small sway");
  // shuffle: hops and scissoring legs
  const sh = [0, 0.07, 0.14, 0.21, 0.28].map((t) => P("shuffle", { time: t }));
  assert.ok(Math.max(...sh.map((q) => q.offset.y)) > 0.04, "shuffle: little hops");
  assert.ok(Math.max(...sh.map((q) => q.bones.leg_R_pivot.x)) - Math.min(...sh.map((q) => q.bones.leg_R_pivot.x)) > 0.3, "shuffle: skipping legs");
});

test("deterministic: the same input gives the same pose, and two posers fed the same frames agree (Act 1 copies move in step)", () => {
  for (const inp of samples().filter((_, i) => i % 7 === 0)) assert.deepEqual(PP.puppuppingPose(inp), PP.puppuppingPose(inp));
  const steps = [["shuffle", "", 2], ["pose", "", 1], ["pose", "laugh", 1.4], ["dizzy", "", 1]];
  const a = run(steps, 3), b = run(steps, 3);
  assert.deepEqual(a, b);
});

test("applyPose: the Babylon bones follow the pure pose (forward kinematics agree), 4 copies share the two materials", async () => {
  const env = await loadMikoyEnv();
  const { createPuppupping } = await import("../src/actors/boss/puppupping.js");
  const { Vector3 } = env;
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const m0 = scene.materials.length;
  const four = [0, 1, 2, 3].map((i) => createPuppupping(scene, { name: `pup-${i}` }));
  assert.equal(scene.materials.length - m0, 2, "two materials for four of her");
  assert.equal(new Set(four.flatMap((r) => r.meshes.map((mm) => mm.material))).size, 2);
  const r = four[0];
  assert.equal(typeof r.applyPose, "function");
  for (const inp of [{ state: "throw", t: 0.6, time: 0.3 }, { state: "dizzy", t: 1, time: 1.7 }, { state: "pose", t: 1, time: 0.4, anim: "laugh", animT: 0.5 }, { state: "float", t: 1, time: 2.2 }]) {
    const pose = PP.puppuppingPose(inp);
    r.applyPose(pose);
    r.skeleton.computeAbsoluteMatrices(true);
    for (const bn of PP.BONES) {
      const want = PP.pupPoint(pose, bn), got = r.pivots[bn].getAbsoluteTransform().getTranslation();
      assert.ok(near(got.x, want[0], 1e-4) && near(got.y, want[1], 1e-4) && near(got.z, want[2], 1e-4), `${inp.state} ${bn}: ${got} vs ${want}`);
    }
    const orb = Vector3.TransformCoordinates(new Vector3(...PP.WAND_POINTS.orb), r.pivots.prop_crescent_wand_root.getAbsoluteTransform()), want = PP.wandPoint(pose);
    assert.ok(near(orb.x, want[0], 1e-4) && near(orb.y, want[1], 1e-4) && near(orb.z, want[2], 1e-4), `${inp.state} orb`);
  }
  assert.ok(r.root.position.equalsToFloats(0, 0, 0), "the root node is left to the caller");
  engine.dispose();
});

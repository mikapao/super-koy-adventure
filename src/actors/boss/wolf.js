// T124: the Ice Wolf Guardian (Snow Mountain boss) as a Babylon skinned mesh. The geometry comes from wolfModel.js (pure data).
// ONE skinned Mesh for the body (non-indexed, face normals, vertex colours; rigid skinning: every vertex has weight 1.0 on one
// bone, like the T95 villagers) plus a small eye mesh on the same skeleton (all its vertices on the Head bone), so the eyes
// follow the head. Two materials, both made once here and never cloned, with the light plugin at creation (seeThrough), so
// warmShaders compiles them before play: the body StandardMaterial (vertex colours, no specular, a soft emissive like the
// bear) and an unlit glow material for the eyes (emissive white x the cyan vertex colour), so a glow layer can target it later.
// Not placed in any stage yet (a dev viewer, ?model=wolf, shows it).
//
// createWolf(scene) -> { root, mesh, eyes, skeleton, bones, meshes, bounds, tris, dispose() }
//   root: TransformNode at the ground between the paws, facing +Z (the caller sets position / rotation.y).
//   bones: { <name>: Bone } (rotate a bone to pose its part: bones.Head.rotation = new Vector3(0, 0.5, 0)).
//   bounds: the rest-pose boxes from wolfModel.js (whole wolf and each paw, model space) for collisions later.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { Bone } from "@babylonjs/core/Bones/bone";
import { buildWolf, WOLF_SCALE } from "./wolfModel.js";
import { seeThrough } from "../../world/pieces.js";
import { PIVOTS, CROWN } from "./wolfPose.js";

export function createWolf(scene) {
  const model = buildWolf();
  const root = new TransformNode("ice-wolf", scene);

  const mat = new StandardMaterial("ice-wolf-mat", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.5, 0.5, 0.5); // the flat, soft game look (like the bear)
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  const glowMat = new StandardMaterial("ice-wolf-eyes-mat", scene);
  glowMat.diffuseColor = Color3.Black();
  glowMat.specularColor = Color3.Black();
  glowMat.emissiveColor = Color3.White();
  glowMat.disableLighting = true;
  seeThrough(glowMat);

  // the skeleton: rest pose = translations from the parent's pivot (like the villagers)
  const skeleton = new Skeleton("ice-wolf-skel", "ice-wolf-skel", scene);
  const byName = {}, list = [];
  model.bones.forEach((b, i) => {
    const parent = b.parent ? byName[b.parent] : null;
    const pp = b.parent ? model.bones.find((o) => o.name === b.parent).pivot : [0, 0, 0];
    const local = Matrix.Translation(b.pivot[0] - pp[0], b.pivot[1] - pp[1], b.pivot[2] - pp[2]);
    const bone = new Bone(b.name, skeleton, parent, local, local.clone(), local.clone(), i);
    byName[b.name] = bone;
    list.push(bone);
  });

  const meshes = [];
  const build = (name, f0, f1, material) => {
    const n = f1 - f0; // triangles
    const positions = new Float32Array(n * 9), normals = new Float32Array(n * 9), colors = new Float32Array(n * 12);
    const indices = new Uint32Array(n * 3), mi = new Float32Array(n * 12), mw = new Float32Array(n * 12);
    positions.set(model.positions.subarray(f0 * 9, f1 * 9));
    colors.set(model.colors.subarray(f0 * 12, f1 * 12));
    for (let f = 0; f < n; f++) {
      const o = f * 9, P = positions;
      const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2];
      const bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) {
        normals[o + k * 3] = nx; normals[o + k * 3 + 1] = ny; normals[o + k * 3 + 2] = nz;
        mi[(f * 3 + k) * 4] = model.boneOf[(f0 + f) * 3 + k];
        mw[(f * 3 + k) * 4] = 1;
      }
      // the model is counter-clockwise from outside (right-handed); Babylon is left-handed: swap two indices
      indices[f * 3] = f * 3; indices[f * 3 + 1] = f * 3 + 2; indices[f * 3 + 2] = f * 3 + 1;
    }
    const vd = new VertexData();
    vd.positions = positions; vd.normals = normals; vd.colors = colors; vd.indices = indices;
    vd.matricesIndices = mi; vd.matricesWeights = mw;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh, true);
    mesh.material = material;
    mesh.skeleton = skeleton;
    mesh.numBoneInfluencers = 1;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // the skinned shape follows the bones; never cull it by its rest box
    meshes.push(mesh);
    return mesh;
  };
  const mesh = build("ice-wolf-body", 0, model.eyeStart, mat);
  const eyes = build("ice-wolf-eyes", model.eyeStart, model.tris, glowMat);

  return {
    root, mesh, eyes, skeleton, bones: byName, boneList: list, meshes, bounds: model.bounds, tris: model.tris, glowMat, model,
    dispose() { for (const m of meshes) m.dispose(); skeleton.dispose(); mat.dispose(); glowMat.dispose(); root.dispose(); },
  };
}

// ---- T127: the fight extras (built once, before the shader warm-up; all on the eyes' glow material: no new material, the same skinned shader) ----
// createWolfExtras(scene, wolf) -> { crystal, cracks: [3 meshes], armour, meshes, tris, setCrystal(scale), setCracks(n), setArmour(melt), dispose() }
//   crystal  the glowing forehead crystal (a faceted diamond on the Head bone at wolfPose CROWN): the target while it is dizzy. setCrystal(s)
//            scales it about its seat (0 = gone: shattered; the arena grows it back).
//   cracks   three dark crack lines across the crystal, shown one more per star hit (setCracks(0..3)).
//   armour   the frost-crystal shell of the lamp rounds (T130; T127: mirror rounds): ~45 shards standing out of the back, shoulders, neck, head and upper legs, each skinned to
//            the bone under it. setArmour(melt 0..1) melts it away (each shard shrinks into its seat at its own moment; all gone at 1).
const CRYSTAL_RGB = [[0.62, 0.97, 1.0], [0.42, 0.85, 1.0], [0.8, 1.0, 1.0], [0.5, 0.9, 1.0]];
const ARMOUR_BONES = ["Pelvis", "Spine1", "Spine2", "Neck", "Head", "FrontLeg_L_Clavicle", "FrontLeg_R_Clavicle", "FrontLeg_L_UpperArm", "FrontLeg_R_UpperArm", "HindLeg_L_Thigh", "HindLeg_R_Thigh"];
const frac = (v) => v - Math.floor(v);
const hsh = (a, b = 0) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
export function createWolfExtras(scene, wolf) {
  const model = wolf.model || buildWolf();
  const headIdx = model.bones.findIndex((b) => b.name === "Head");
  const meshes = [];
  // a skinned mesh from flat triangles (model space, counter-clockwise from outside like wolfModel), every vertex on bone[v]
  const skinned = (name, P, C, B) => {
    const n = P.length / 9, normals = new Float32Array(n * 9), idx = new Uint32Array(n * 3), mi = new Float32Array(n * 12), mw = new Float32Array(n * 12);
    for (let f = 0; f < n; f++) {
      const o = f * 9;
      const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { normals[o + k * 3] = nx; normals[o + k * 3 + 1] = ny; normals[o + k * 3 + 2] = nz; mi[(f * 3 + k) * 4] = B[f * 3 + k]; mw[(f * 3 + k) * 4] = 1; }
      idx[f * 3] = f * 3; idx[f * 3 + 1] = f * 3 + 2; idx[f * 3 + 2] = f * 3 + 1; // right-handed model -> Babylon
    }
    const vd = new VertexData();
    vd.positions = new Float32Array(P); vd.normals = normals; vd.colors = new Float32Array(C); vd.indices = idx; vd.matricesIndices = mi; vd.matricesWeights = mw;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh, true);
    mesh.material = wolf.glowMat;
    mesh.skeleton = wolf.skeleton;
    mesh.numBoneInfluencers = 1;
    mesh.parent = wolf.root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    meshes.push(mesh);
    return { mesh, rest: new Float32Array(P) };
  };
  // a closed pyramid / bipyramid helper: ring of points round an axis, faces wound outward
  const out = () => ({ P: [], C: [], B: [] });
  const face = (o, a, b, c, rgb, bone, centre) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const m = [(a[0] + b[0] + c[0]) / 3 - centre[0], (a[1] + b[1] + c[1]) / 3 - centre[1], (a[2] + b[2] + c[2]) / 3 - centre[2]];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { const t = b; b = c; c = t; }
    o.P.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) { o.C.push(rgb[0], rgb[1], rgb[2], 1); o.B.push(bone); }
  };
  const basis = (ax) => { // two unit vectors perpendicular to the axis
    const l = Math.hypot(...ax), a = ax.map((v) => v / l), t = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]]; const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const w = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
    return { a, u, w };
  };
  const shard = (o, base, ax, r, len, sides, bone, shade, tipCol, inset = 0.25) => { // a pointed crystal standing on `base` along `ax`
    const { a, u, w } = basis(ax), ring = [], centre = [base[0] + a[0] * len * 0.3, base[1] + a[1] * len * 0.3, base[2] + a[2] * len * 0.3];
    const foot = [base[0] - a[0] * len * inset, base[1] - a[1] * len * inset, base[2] - a[2] * len * inset];
    for (let i = 0; i < sides; i++) { const t = (i / sides) * Math.PI * 2; ring.push([base[0] + (u[0] * Math.cos(t) + w[0] * Math.sin(t)) * r, base[1] + (u[1] * Math.cos(t) + w[1] * Math.sin(t)) * r, base[2] + (u[2] * Math.cos(t) + w[2] * Math.sin(t)) * r]); }
    const tip = [base[0] + a[0] * len, base[1] + a[1] * len, base[2] + a[2] * len];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides, k = 0.82 + 0.18 * ((i % 2) ? 1 : 0.4);
      face(o, ring[i], ring[j], tip, [tipCol[0] * k * shade, tipCol[1] * k * shade, tipCol[2] * Math.min(1, k * shade + 0.1)], bone, centre);
      face(o, ring[j], ring[i], foot, [tipCol[0] * 0.7 * shade, tipCol[1] * 0.75 * shade, tipCol[2] * 0.9 * shade], bone, centre);
    }
  };
  const hp = PIVOTS.Head;
  // the forehead crystal: a six-sided bipyramid sitting on the brow
  const seat = [hp[0] + CROWN.at[0], hp[1] + CROWN.at[1], hp[2] + CROWN.at[2]];
  const cr = out();
  const S = WOLF_SCALE, CR = 0.2 * S, CL = 0.42 * S; // T129: the extras' sizes follow the wolf's scale
  shard(cr, seat, CROWN.axis, CR, CL, 6, headIdx, 1, [0.62, 0.97, 1.0], 0.55);
  const crystal = skinned("ice-wolf-crystal", cr.P, cr.C, cr.B);
  // three crack lines: thin dark slivers lying just outside the crystal's faces, zig-zagging from the tip
  const { a: ca, u: cu, w: cw } = basis(CROWN.axis);
  const cracks = [0, 1, 2].map((k) => {
    const o = out(), t0 = (k / 3) * Math.PI * 2 + 0.4, pts = [];
    for (let s = 0; s <= 3; s++) {
      const along = (0.36 - s * 0.14) * S, rr = CR * 0.93 * (along >= 0 ? 1 - along / CL : 1 + along / (CL * 0.55)) + 0.014 * S, t = t0 + (s % 2 ? 0.25 : -0.1);
      pts.push([seat[0] + ca[0] * along + (cu[0] * Math.cos(t) + cw[0] * Math.sin(t)) * rr, seat[1] + ca[1] * along + (cu[1] * Math.cos(t) + cw[1] * Math.sin(t)) * rr, seat[2] + ca[2] * along + (cu[2] * Math.cos(t) + cw[2] * Math.sin(t)) * rr]);
    }
    for (let s = 0; s + 1 < pts.length; s++) { // a thin strip lying on the crystal's surface along each crack step (facing out)
      const p = pts[s], q = pts[s + 1], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], rad = [mid[0] - seat[0], mid[1] - seat[1], mid[2] - seat[2]];
      let t = [d[1] * rad[2] - d[2] * rad[1], d[2] * rad[0] - d[0] * rad[2], d[0] * rad[1] - d[1] * rad[0]]; const tl = Math.hypot(...t) || 1; t = t.map((v) => (v / tl) * 0.022 * S);
      const p0 = [p[0] - t[0], p[1] - t[1], p[2] - t[2]], p1 = [p[0] + t[0], p[1] + t[1], p[2] + t[2]], q0 = [q[0] - t[0], q[1] - t[1], q[2] - t[2]], q1 = [q[0] + t[0], q[1] + t[1], q[2] + t[2]];
      face(o, p0, q0, q1, [0.06, 0.18, 0.4], headIdx, seat); face(o, p0, q1, p1, [0.06, 0.18, 0.4], headIdx, seat);
    }
    const m = skinned("ice-wolf-crack-" + k, o.P, o.C, o.B);
    m.mesh.setEnabled(false);
    return m.mesh;
  });
  // the armour: shards on the upper body, standing out along the surface normal (sampled from the body's own triangles)
  const ar = out(), seats = [];
  const P = model.positions, boneIdx = new Map(ARMOUR_BONES.map((n) => [model.bones.findIndex((b) => b.name === n), n]));
  for (let f = 0; f < model.eyeStart; f++) {
    const o = f * 9, b = model.boneOf[f * 3];
    if (!boneIdx.has(b) || hsh(f, 3) > 0.16) continue;
    const c = [(P[o] + P[o + 3] + P[o + 6]) / 3, (P[o + 1] + P[o + 4] + P[o + 7]) / 3, (P[o + 2] + P[o + 5] + P[o + 8]) / 3];
    const e1 = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], e2 = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n) || 1;
    if (n[1] / nl < -0.15 || c[1] < 2.2 * S) continue; // the top and the sides only, nothing under the belly or on the lower legs
    if (seats.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < 0.42 * S)) continue;
    if (boneIdx.get(b) === "Head" && c[2] > 3.25 * S) continue; // keep the snout and the eyes clear
    seats.push(c);
    const ax = [n[0] / nl + 0.15 * (hsh(f, 1) - 0.5), n[1] / nl + 0.35, n[2] / nl - 0.25]; // leaning up and back a little, like the mane tiers
    const len = (0.38 + 0.4 * hsh(f, 2)) * S, rgb = CRYSTAL_RGB[f % CRYSTAL_RGB.length];
    const start = ar.P.length;
    shard(ar, c, ax, (0.13 + 0.1 * hsh(f, 5)) * S, len, 4, b, 0.85, rgb, 0.4);
    ar.groups = ar.groups || [];
    ar.groups.push({ v0: start / 3, v1: ar.P.length / 3, seat: c, at: 0.08 + 0.84 * hsh(f, 9) }); // `at`: melt progress at which this shard is half gone
  }
  const armour = skinned("ice-wolf-armour", ar.P, ar.C, ar.B);
  armour.mesh.setEnabled(false);
  const groups = ar.groups || [];
  let crystalScale = 1, armourMelt = -1;
  const scaleGroup = (buf, rest, v0, v1, c, s) => { for (let v = v0; v < v1; v++) for (let k = 0; k < 3; k++) buf[v * 3 + k] = c[k] + (rest[v * 3 + k] - c[k]) * s; };
  const crBuf = new Float32Array(crystal.rest), arBuf = new Float32Array(armour.rest);
  const tris = meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0);
  return {
    crystal: crystal.mesh, cracks, armour: armour.mesh, meshes, tris, armourShards: groups.length,
    /** 0 = shattered (gone) .. 1 = whole. */
    setCrystal(s) {
      s = Math.max(0, Math.min(1, s));
      if (Math.abs(s - crystalScale) < 1e-3) return;
      crystalScale = s;
      scaleGroup(crBuf, crystal.rest, 0, crBuf.length / 3, seat, Math.max(0.001, s));
      crystal.mesh.updateVerticesData("position", crBuf);
      crystal.mesh.setEnabled(s > 0.01);
    },
    /** n of the 3 crack lines shown (n = star hits on the crystal so far). */
    setCracks(n) { cracks.forEach((m, i) => { const on = i < n && crystalScale > 0.5; if (m.isEnabled() !== on) m.setEnabled(on); }); },
    /** melt 0..1 (null / negative = no armour). */
    setArmour(melt) {
      const on = melt !== null && melt >= 0 && melt < 1;
      if (armour.mesh.isEnabled() !== on) armour.mesh.setEnabled(on);
      if (!on) { armourMelt = -1; return; }
      if (Math.abs(melt - armourMelt) < 0.004) return;
      armourMelt = melt;
      for (const g of groups) { const s = 1 - Math.max(0, Math.min(1, (melt - g.at) / 0.16 + 0.5)); scaleGroup(arBuf, armour.rest, g.v0, g.v1, g.seat, Math.max(0.001, s)); }
      armour.mesh.updateVerticesData("position", arBuf);
    },
    dispose() { for (const m of meshes) m.dispose(); },
  };
}

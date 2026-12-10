// T95: Babylon side of the village NPCs (geometry: npcGeo.js, pure; poses: npcPose in npcGeo.js).
// Each NPC is ONE skinned mesh (rigid skinning: every vertex has weight 1.0 on one of 7 bones, a tiny skeleton: root, torso, head, armL,
// armR, legL, legR), so a villager is 1 draw call (+1 for the elder's lantern core on the emissive material, +1 for the blob contact
// shadow). It uses the shared village materials (houses.js createVillageMaterials): no new material, never cloned. All NPCs have the
// same bone count, so they share one skinned shader variant (which warmShaders compiles with the other scene meshes before play).
// No shadow caster; the blob shadow is a disc on the shared `shadowMat` (Mikoy's blob material) when one is passed.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { Bone } from "@babylonjs/core/Bones/bone";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { npcGeometry, npcPose, npcVariantCount } from "./npcGeo.js";

// buildNpc(scene, mats, type, { parent, name, shadowMat, variant }) -> { root, meshes, skeleton, bones, tris, height, shadow, setPose(pose), pose(state, t) }
// root: TransformNode at the feet, facing +Z (the caller sets position and rotation.y).
export function buildNpc(scene, mats, type, { parent = null, name = "npc-" + type, shadowMat = null, variant = 0 } = {}) {
  const g = npcGeometry(type, { variant });
  const root = new TransformNode(name, scene);
  if (parent) root.parent = parent;
  const skeleton = new Skeleton(name + "-skel", name + "-skel", scene);
  const bones = [];
  g.bones.forEach((bn, i) => {
    const pi = g.parents[i], p = g.pivots[i], pp = pi >= 0 ? g.pivots[pi] : [0, 0, 0];
    const local = Matrix.Translation(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    bones.push(new Bone(bn, skeleton, pi >= 0 ? bones[pi] : null, local, local.clone(), local.clone(), i));
  });
  const meshes = [];
  for (const [key, mat] of [["opaque", mats.opaque], ["emissive", mats.emissive]]) {
    const m = g[key];
    if (!m.indices.length) continue;
    const mesh = new Mesh(`${name}-${key}`, scene);
    const vd = new VertexData();
    const n = m.positions.length / 3;
    const idx = new Float32Array(n * 4), wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { idx[i * 4] = m.bones[i]; wt[i * 4] = 1; }
    vd.positions = m.positions; vd.normals = m.normals; vd.colors = m.colors; vd.indices = m.indices;
    vd.matricesIndices = idx; vd.matricesWeights = wt;
    vd.applyToMesh(mesh, true);
    mesh.material = mat;
    mesh.skeleton = skeleton;
    mesh.numBoneInfluencers = 1;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // the skinned bounds follow the bones; never cull a villager by its rest box
    meshes.push(mesh);
  }
  let shadow = null;
  if (shadowMat) {
    shadow = CreateDisc(name + "-shadow", { radius: 0.3 * Math.sqrt(g.height / 1.3), tessellation: 20 }, scene);
    shadow.material = shadowMat;
    shadow.rotation.x = Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.parent = root;
    shadow.isPickable = false;
  }
  const names = ["root", "torso", "head", "armL", "armR", "legL", "legR"];
  const setPose = (pose) => {
    for (let i = 1; i < names.length; i++) { const r = pose[names[i]]; bones[i].rotation = new Vector3(r[0], r[1], r[2]); }
    bones[0].position = new Vector3(0, pose.rootY || 0, 0);
  };
  return { root, meshes, skeleton, bones, tris: g.tris, height: g.height, shadow, geo: g, setPose, pose: (state, t) => setPose(npcPose(type, state, t)) };
}

// T97: buildNpcGroup(scene, mats, type, count, { name }) -> { meshes, skeleton, count, tris, height, variants[], setPose(i, pose, x, z, yaw) }
// ALL copies of one type are ONE skinned mesh per material (1 draw call for the group, +1 for the elder's lantern core) with ONE
// skeleton of 7 * count rigid bones (<= 28 for the 4 children). Copy k uses colour variant k % variantCount (npcGeometry variants:
// same shapes, other colours) and bones 7k..7k+6; its root bone carries the copy's world position (x, rootY, z) and yaw, so the
// meshes sit at the origin and never move. The villagers' bone count differs per type, so there is one skinned shader variant per
// bone count; warmShaders compiles each before play.
export function buildNpcGroup(scene, mats, type, count, { name = "villagers-" + type } = {}) {
  const geos = [], variants = [];
  for (let k = 0; k < count; k++) { const v = k % npcVariantCount(type); variants.push(v); geos.push(npcGeometry(type, { variant: v })); }
  const g0 = geos[0], nb = g0.bones.length;
  const skeleton = new Skeleton(name + "-skel", name + "-skel", scene);
  const bones = [];
  for (let k = 0; k < count; k++) {
    g0.bones.forEach((bn, i) => {
      const pi = g0.parents[i], p = g0.pivots[i], pp = pi >= 0 ? g0.pivots[pi] : [0, 0, 0];
      const local = Matrix.Translation(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      bones.push(new Bone(`${bn}-${k}`, skeleton, pi >= 0 ? bones[k * nb + pi] : null, local, local.clone(), local.clone(), k * nb + i));
    });
  }
  const meshes = [];
  for (const [key, mat] of [["opaque", mats.opaque], ["emissive", mats.emissive]]) {
    const parts = geos.map((g) => g[key]);
    const nv = parts.reduce((s, m) => s + m.positions.length / 3, 0), ni = parts.reduce((s, m) => s + m.indices.length, 0);
    if (!ni) continue;
    const positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3), colors = new Float32Array(nv * 4), indices = new Uint32Array(ni);
    const idx = new Float32Array(nv * 4), wt = new Float32Array(nv * 4);
    let vo = 0, io = 0;
    parts.forEach((m, k) => {
      const n = m.positions.length / 3;
      positions.set(m.positions, vo * 3); normals.set(m.normals, vo * 3); colors.set(m.colors, vo * 4);
      for (let i = 0; i < n; i++) { idx[(vo + i) * 4] = m.bones[i] + k * nb; wt[(vo + i) * 4] = 1; }
      for (let i = 0; i < m.indices.length; i++) indices[io + i] = m.indices[i] + vo;
      vo += n; io += m.indices.length;
    });
    const mesh = new Mesh(`${name}-${key}`, scene);
    const vd = new VertexData();
    vd.positions = positions; vd.normals = normals; vd.colors = colors; vd.indices = indices;
    vd.matricesIndices = idx; vd.matricesWeights = wt;
    vd.applyToMesh(mesh, true);
    mesh.material = mat;
    mesh.skeleton = skeleton;
    mesh.numBoneInfluencers = 1;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    meshes.push(mesh);
  }
  const names = ["root", "torso", "head", "armL", "armR", "legL", "legR"];
  const setPose = (k, pose, x, z, yaw) => {
    const b = k * nb;
    for (let i = 1; i < names.length; i++) { const r = pose[names[i]]; bones[b + i].rotation = new Vector3(r[0], r[1], r[2]); }
    bones[b].position = new Vector3(x, pose.rootY || 0, z);
    bones[b].rotation = new Vector3(0, yaw, 0);
  };
  return { meshes, skeleton, bones, count, variants, tris: geos.reduce((s, g) => s + g.tris, 0), height: g0.height, boneCount: nb * count, setPose };
}

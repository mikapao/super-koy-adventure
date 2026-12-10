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
import { npcGeometry, npcPose } from "./npcGeo.js";

// buildNpc(scene, mats, type, { parent, name, shadowMat }) -> { root, meshes, skeleton, bones, tris, height, shadow, setPose(pose), pose(state, t) }
// root: TransformNode at the feet, facing +Z (the caller sets position and rotation.y).
export function buildNpc(scene, mats, type, { parent = null, name = "npc-" + type, shadowMat = null } = {}) {
  const g = npcGeometry(type);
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

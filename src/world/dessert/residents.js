// T150: the Babylon side of the Dessert Town residents (geometry: residentGeo.js, pure; atlas: residentTex.js; poses: logic/residentPose.js).
// ONE material for all five types: matResident (StandardMaterial, white diffuse x vertex colours x the detail atlas, emissive 0.4 like
// matDessertOpaque, specular 0 = matte, the light plugin at creation, a natural-light material), with ONE texture: the atlas (512 x 512
// RawTexture, painted once). Both are made once per scene (cached), never cloned; build them (and every resident) before the shader warm-up.
// A resident is ONE rigidly skinned mesh (every vertex weight 1.0 on one bone: root, torso, head, arms, legs and the prop grips): 1 draw call.
// buildResidentGroup merges every copy of a type into ONE skinned mesh (one skeleton, the copies' bones side by side) like the village
// villagers (village/npcs.js buildNpcGroup), so 14 residents of 5 types cost 5 draw calls.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { Bone } from "@babylonjs/core/Bones/bone";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { seeThrough, naturalMaterial } from "../pieces.js";
import { residentGeometry, residentVariantCount } from "./residentGeo.js";
import { residentAtlas } from "./residentTex.js";
import { residentPose } from "../../logic/residentPose.js";

const POSE_BONES = ["torso", "head", "armL", "armR", "legL", "legR"]; // bones 1..6

// createResidentMaterial(scene) -> { mat, tex } (one per scene, cached)
const matCache = new Map();
export function createResidentMaterial(scene) {
  if (matCache.has(scene.uid)) return matCache.get(scene.uid);
  const img = residentAtlas();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "residentAtlas";
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const mat = new StandardMaterial("matResident", scene);
  mat.diffuseTexture = tex;
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black(); // matte: no plastic gloss
  seeThrough(mat); // the light plugin at creation (never cloned)
  naturalMaterial(mat); // its self-light follows the stage's naturalLight block like the hub's materials
  const out = { mat, tex };
  matCache.set(scene.uid, out);
  if (scene.onDisposeObservable) scene.onDisposeObservable.addOnce(() => matCache.delete(scene.uid));
  return out;
}

// the vertex data of one resident mesh (rigid skin: one bone index per vertex, weight 1)
function vertexData(m, boneOffset = 0) {
  const n = m.positions.length / 3, vd = new VertexData();
  const idx = new Float32Array(n * 4), wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = m.bones[i] + boneOffset; wt[i * 4] = 1; }
  vd.positions = m.positions; vd.normals = m.normals; vd.colors = m.colors; vd.uvs = m.uvs; vd.indices = m.indices;
  vd.matricesIndices = idx; vd.matricesWeights = wt;
  return vd;
}
function makeBones(skeleton, g, nameOf, offset = 0, list = []) {
  g.bones.forEach((bn, i) => {
    const pi = g.parents[i], p = g.pivots[i], pp = pi >= 0 ? g.pivots[pi] : [0, 0, 0];
    const local = Matrix.Translation(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    list.push(new Bone(nameOf(bn), skeleton, pi >= 0 ? list[offset + pi] : null, local, local.clone(), local.clone(), offset + i));
  });
  return list;
}

// buildResident(scene, type, { parent, name, variant, props, pass }) -> { root, mesh, skeleton, bones, tris, height, geo, setPose(pose), pose(state, t) }
// root: TransformNode at the feet (named npc_<snake>_root), facing +Z; the caller sets position / rotation.y.
export function buildResident(scene, type, { parent = null, name = null, variant = 0, props = "hand", pass = 4 } = {}) {
  const g = residentGeometry(type, { variant, props, pass });
  const { mat } = createResidentMaterial(scene);
  const root = new TransformNode(name || g.name, scene);
  if (parent) root.parent = parent;
  const skeleton = new Skeleton(root.name + "-skel", root.name + "-skel", scene);
  const bones = makeBones(skeleton, g, (bn) => bn);
  const mesh = new Mesh(root.name + "-mesh", scene);
  vertexData(g.mesh).applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.skeleton = skeleton;
  mesh.numBoneInfluencers = 1;
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true; // the skinned bounds follow the bones; never cull by the rest box
  const setPose = (pose) => {
    for (let i = 0; i < POSE_BONES.length; i++) { const r = pose[POSE_BONES[i]]; bones[i + 1].rotation = new Vector3(r[0], r[1], r[2]); }
    bones[0].position = new Vector3(0, pose.rootY || 0, 0);
  };
  return { root, mesh, skeleton, bones, tris: g.tris, height: g.height, geo: g, setPose, pose: (state, t) => setPose(residentPose(type, state, t)) };
}

// buildPropMesh(scene, g, k, { parent }) -> a plain (unskinned) mesh of prop k of residentGeometry output g, in the prop's own frame
// (the QA view's PROP column; in the game the props are part of the skinned mesh, in the hands).
export function buildPropMesh(scene, g, k, { parent = null } = {}) {
  const m = g.propMeshes[k], mesh = new Mesh(`${g.name}-${m.item}`, scene), vd = new VertexData();
  vd.positions = m.positions; vd.normals = m.normals; vd.colors = m.colors; vd.uvs = m.uvs; vd.indices = m.indices;
  vd.applyToMesh(mesh);
  mesh.material = createResidentMaterial(scene).mat;
  mesh.parent = parent;
  mesh.isPickable = false;
  return mesh;
}

// buildResidentGroup(scene, type, count, { name, variants }) -> { mesh, skeleton, bones, count, variants[], tris, height, boneCount, setPose(k, pose, x, z, yaw, y), pose(k, state, t, x, z, yaw, y) }
// (T151: y = the copy's floor height, default 0: the hub's tiers stand at y 0 / 12 / 28)
// ALL copies of one type in ONE skinned mesh (1 draw call) with ONE skeleton (bones per copy x count). Copy k wears colour variant
// variants[k] (default k % variantCount) and owns bones nb*k .. nb*k + nb - 1; its root bone carries the copy's world x / z and yaw (+ the
// pose's bob), so the mesh sits at the origin and never moves. Props are in the hands.
export function buildResidentGroup(scene, type, count, { name = "residents-" + type, variants = null } = {}) {
  const vs = [], geos = [];
  for (let k = 0; k < count; k++) { const v = variants ? variants[k] : k % residentVariantCount(type); vs.push(v); geos.push(residentGeometry(type, { variant: v })); }
  const g0 = geos[0], nb = g0.bones.length;
  const { mat } = createResidentMaterial(scene);
  const skeleton = new Skeleton(name + "-skel", name + "-skel", scene);
  const bones = [];
  for (let k = 0; k < count; k++) makeBones(skeleton, g0, (bn) => `${bn}-${k}`, k * nb, bones);
  const nv = geos.reduce((s, g) => s + g.mesh.positions.length / 3, 0), ni = geos.reduce((s, g) => s + g.mesh.indices.length, 0);
  const positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3), colors = new Float32Array(nv * 4), uvs = new Float32Array(nv * 2), indices = new Uint32Array(ni);
  const idx = new Float32Array(nv * 4), wt = new Float32Array(nv * 4);
  let vo = 0, io = 0;
  geos.forEach((g, k) => {
    const m = g.mesh, n = m.positions.length / 3;
    positions.set(m.positions, vo * 3); normals.set(m.normals, vo * 3); colors.set(m.colors, vo * 4); uvs.set(m.uvs, vo * 2);
    for (let i = 0; i < n; i++) { idx[(vo + i) * 4] = m.bones[i] + k * nb; wt[(vo + i) * 4] = 1; }
    for (let i = 0; i < m.indices.length; i++) indices[io + i] = m.indices[i] + vo;
    vo += n; io += m.indices.length;
  });
  const mesh = new Mesh(name, scene), vd = new VertexData();
  vd.positions = positions; vd.normals = normals; vd.colors = colors; vd.uvs = uvs; vd.indices = indices; vd.matricesIndices = idx; vd.matricesWeights = wt;
  vd.applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.skeleton = skeleton;
  mesh.numBoneInfluencers = 1;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const setPose = (k, pose, x, z, yaw, y = 0) => {
    const b = k * nb;
    for (let i = 0; i < POSE_BONES.length; i++) { const r = pose[POSE_BONES[i]]; bones[b + i + 1].rotation = new Vector3(r[0], r[1], r[2]); }
    bones[b].position = new Vector3(x, (y || 0) + (pose.rootY || 0), z);
    bones[b].rotation = new Vector3(0, yaw, 0);
  };
  return { mesh, skeleton, bones, count, variants: vs, tris: geos.reduce((s, g) => s + g.tris, 0), height: g0.height, boneCount: nb * count, setPose,
    pose: (k, state, t, x, z, yaw, y = 0) => setPose(k, residentPose(type, state, t), x, z, yaw, y) };
}

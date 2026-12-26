// T158: the Babylon side of Magic Puppupping (geometry: puppuppingGeo.js, pure; atlas: puppuppingTex.js). Model only: she is not placed in
// any stage yet (the Dessert Town boss fight comes later).
// TWO materials, made once per scene (cached), never cloned, both with the light plugin at creation; build them (and her) before the shader
// warm-up so play compiles nothing:
//   matPuppupping     StandardMaterial: white diffuse x vertex colours x the painted atlas (one 512 x 512 RawTexture), emissive 0.4 like the
//                     residents' matResident, specular 0 = matte (no plastic gloss), a natural-light material (its self-light follows a stage's
//                     naturalLight block);
//   matPuppuppingOrb  the wand's crystal orb: unlit (disableLighting), a soft low lavender emissive (0.75, 0.55, 0.95) x the orb's facet-shaded
//                     vertex colours, specular 0 (a matte glow, no reflection).
// She is ONE rigidly skinned mesh (every vertex weight 1.0 on one bone; the bones are the prompt's pivots, see puppuppingGeo.js) + the small
// orb mesh on the same skeleton (the prop bone), so the wand in her hand follows arm_R_pivot. No outlines (no edges renderer, no hull).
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
import { seeThrough, naturalMaterial } from "../../world/pieces.js";
import { puppuppingGeometry } from "./puppuppingGeo.js";
import { puppuppingAtlas } from "./puppuppingTex.js";

export const ORB_GLOW = [0.75, 0.55, 0.95]; // the prompt's orb emissive

// createPuppuppingMaterials(scene) -> { mat, orbMat, tex } (one set per scene, cached)
const matCache = new Map();
export function createPuppuppingMaterials(scene) {
  if (matCache.has(scene.uid)) return matCache.get(scene.uid);
  const img = puppuppingAtlas();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "puppuppingAtlas";
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const mat = new StandardMaterial("matPuppupping", scene);
  mat.diffuseTexture = tex;
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black(); // matte: no plastic gloss
  seeThrough(mat); // the light plugin at creation (never cloned)
  naturalMaterial(mat);
  const orbMat = new StandardMaterial("matPuppuppingOrb", scene);
  orbMat.diffuseColor = Color3.Black();
  orbMat.specularColor = Color3.Black();
  orbMat.emissiveColor = new Color3(ORB_GLOW[0], ORB_GLOW[1], ORB_GLOW[2]);
  orbMat.disableLighting = true; // a shader define: set here, before the warm-up
  seeThrough(orbMat);
  const out = { mat, orbMat, tex };
  matCache.set(scene.uid, out);
  if (scene.onDisposeObservable) scene.onDisposeObservable.addOnce(() => matCache.delete(scene.uid));
  return out;
}

function vertexData(m) {
  const n = m.positions.length / 3, vd = new VertexData();
  const idx = new Float32Array(n * 4), wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = m.bones[i]; wt[i * 4] = 1; }
  vd.positions = m.positions; vd.normals = m.normals; vd.colors = m.colors; vd.uvs = m.uvs; vd.indices = m.indices;
  vd.matricesIndices = idx; vd.matricesWeights = wt;
  return vd;
}
// the orb's colours: lavender-white per facet, lighter on the facets facing up / toward the viewer (a faceted crystal under an unlit glow)
function orbColours(m) {
  const out = new Float32Array((m.positions.length / 3) * 4);
  for (let i = 0; i < m.positions.length / 3; i++) {
    const ny = m.normals[i * 3 + 1], nz = m.normals[i * 3 + 2], k = Math.max(0.78, Math.min(1.12, 0.92 + 0.16 * ny + 0.06 * nz));
    out[i * 4] = k; out[i * 4 + 1] = k; out[i * 4 + 2] = k; out[i * 4 + 3] = 1;
  }
  return out;
}

// createPuppupping(scene, { parent, name, props, pass }) -> { root, mesh, orb, skeleton, bones, pivots { name: Bone }, meshes, tris, height, geo, setPivot(name, [rx, ry, rz]),
//   applyPose(pose) (T160: a puppuppingPose.js pose) }
// root: TransformNode boss_magic_puppupping_root at her feet with an identity transform (scale and grounding are baked in the buffers), facing
// +Z; the caller sets position / rotation.y. props: "hand" (default: the wand in her right hand), "apart" (standing beside her), "none".
export function createPuppupping(scene, { parent = null, name = null, props = "hand", pass = 4 } = {}) {
  const g = puppuppingGeometry({ props, pass });
  const { mat, orbMat } = createPuppuppingMaterials(scene);
  const root = new TransformNode(name || g.name, scene);
  if (parent) root.parent = parent;
  const skeleton = new Skeleton(root.name + "-skel", root.name + "-skel", scene);
  const bones = [];
  g.bones.forEach((bn, i) => {
    const pi = g.parents[i], p = g.pivots[i], pp = pi >= 0 ? g.pivots[pi] : [0, 0, 0];
    const local = Matrix.Translation(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    bones.push(new Bone(bn, skeleton, pi >= 0 ? bones[pi] : null, local, local.clone(), local.clone(), i));
  });
  const skinned = (meshName, m, material) => {
    const mesh = new Mesh(meshName, scene);
    vertexData(m).applyToMesh(mesh, false);
    mesh.material = material;
    mesh.skeleton = skeleton;
    mesh.numBoneInfluencers = 1;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // the skinned bounds follow the bones; never cull by the rest box
    return mesh;
  };
  const mesh = skinned(root.name + "-mesh", g.mesh, mat);
  let orb = null;
  if (g.orbMesh.indices.length) {
    // (passes 1-2 are the grey blockout: the orb wears the body material there, so it is grey too)
    orb = pass <= 2 ? skinned(root.name + "-orb", g.orbMesh, mat) : skinned(root.name + "-orb", { ...g.orbMesh, colors: orbColours(g.orbMesh) }, orbMat);
  }
  const pivots = Object.fromEntries(g.bones.map((bn, i) => [bn, bones[i]]));
  const setPivot = (bn, r) => { const b = pivots[bn]; if (!b) throw new Error("no pivot " + bn); b.rotation = new Vector3(r[0], r[1], r[2]); }; // (the bone's rotation getter returns a copy: assign)
  // T160: a pose from puppuppingPose.js ({ bones: { <pivot>: { x, y, z } }, offset: { x, y, z } }): every pivot's Euler angles (z, then x, then
  // y) and the root bone's position = the offset (the root node stays where the caller put it). Bones only: no material or shader change.
  const offset = new Vector3();
  const applyPose = (pose) => {
    for (const bn in pose.bones) { const b = pivots[bn], r = pose.bones[bn]; if (b) b.setYawPitchRoll(r.y, r.x, r.z); }
    const o = pose.offset;
    if (o) { offset.set(o.x, o.y, o.z); pivots[g.name].position = offset; }
  };
  return { root, mesh, orb, skeleton, bones, pivots, meshes: orb ? [mesh, orb] : [mesh], tris: g.tris, height: g.height, geo: g, setPivot, applyPose };
}

// buildWandMesh(scene, g, { parent }) -> { wand, orb }: plain (unskinned) meshes of the wand in its own frame (the QA sheet's PROP callout;
// in the game the wand is part of her skinned mesh).
export function buildWandMesh(scene, g, { parent = null } = {}) {
  const { mat, orbMat } = createPuppuppingMaterials(scene);
  const plain = (meshName, m, material, colors) => {
    const mesh = new Mesh(meshName, scene), vd = new VertexData();
    vd.positions = m.positions; vd.normals = m.normals; vd.colors = colors || m.colors; vd.uvs = m.uvs; vd.indices = m.indices;
    vd.applyToMesh(mesh);
    mesh.material = material; mesh.parent = parent; mesh.isPickable = false;
    return mesh;
  };
  const grey = g.pass <= 2;
  return { wand: plain("puppupping-wand", g.wandMesh, mat), orb: grey ? plain("puppupping-wand-orb", g.wandOrbMesh, mat) : plain("puppupping-wand-orb", g.wandOrbMesh, orbMat, orbColours(g.wandOrbMesh)) };
}

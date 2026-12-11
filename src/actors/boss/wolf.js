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
import { buildWolf } from "./wolfModel.js";
import { seeThrough } from "../../world/pieces.js";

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
    root, mesh, eyes, skeleton, bones: byName, boneList: list, meshes, bounds: model.bounds, tris: model.tris,
    dispose() { for (const m of meshes) m.dispose(); skeleton.dispose(); mat.dispose(); glowMat.dispose(); root.dispose(); },
  };
}

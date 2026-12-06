// T62: the skull-helmet bear boss as a Babylon mesh set. The geometry comes from bearModel.js (pure data).
// One flat-shaded Mesh per part (non-indexed, face normals, vertex colours) under a TransformNode root at the feet, facing +Z.
// One StandardMaterial for all parts (never cloned): vertex colours, no specular, the light plugin from the start.
// Eyes: they glow through their bright vertex colour (the material's emissive adds on top of the lighting, so the red
// stays bright in shade); no second material. Not part of any stage yet (a dev viewer, ?model=bear, shows it).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { buildBear } from "./bearModel.js";
import { seeThrough } from "../../world/pieces.js";

export function createBear(scene, opts = {}) {
  const model = buildBear(opts); // opts.pass: dev renders of the build passes only
  const root = new TransformNode("bear", scene);
  const mat = new StandardMaterial("bear-mat", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4); // the flat, soft game look (same idea as flatMaterial)
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)

  const parts = {};
  const meshes = [];
  for (const p of model.parts) {
    const n = p.positions.length / 9; // triangles
    const positions = Array.from(p.positions);
    const normals = new Array(positions.length);
    const indices = new Array(n * 3);
    for (let f = 0; f < n; f++) {
      const o = f * 9;
      const ax = positions[o + 3] - positions[o], ay = positions[o + 4] - positions[o + 1], az = positions[o + 5] - positions[o + 2];
      const bx = positions[o + 6] - positions[o], by = positions[o + 7] - positions[o + 1], bz = positions[o + 8] - positions[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { normals[o + k * 3] = nx; normals[o + k * 3 + 1] = ny; normals[o + k * 3 + 2] = nz; }
      // the model is counter-clockwise from outside (right-handed); Babylon is left-handed: swap two indices
      indices[f * 3] = f * 3; indices[f * 3 + 1] = f * 3 + 2; indices[f * 3 + 2] = f * 3 + 1;
    }
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.colors = Array.from(p.colors);
    vd.indices = indices;
    const mesh = new Mesh("bear-" + p.name, scene);
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.position.set(p.pivot[0], p.pivot[1], p.pivot[2]); // the mesh's own origin is its joint
    mesh.parent = root;
    mesh.isPickable = false;
    parts[p.name] = mesh;
    meshes.push(mesh);
  }

  return {
    root, parts, meshes, tris: model.tris,
    dispose() { for (const m of meshes) m.dispose(); mat.dispose(); root.dispose(); },
  };
}

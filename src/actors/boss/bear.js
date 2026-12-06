// T62: the skull-helmet bear boss as a Babylon mesh set. The geometry comes from bearModel.js (pure data).
// One flat-shaded Mesh per part (non-indexed, face normals, vertex colours) under a TransformNode root at the feet, facing +Z.
// One StandardMaterial for all parts (never cloned): vertex colours, no specular, the light plugin from the start.
// T65 eyes: the eye faces (BEAR_COLORS eye / eyeCore) are split off into a small glow mesh per part with a second,
// unlit material (emissive white x vertex colour = full-strength red-orange in any light, never cloned, light plugin at
// creation). Not part of any stage yet (a dev viewer, ?model=bear, shows it).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { buildBear, BEAR_COLORS } from "./bearModel.js";
import { seeThrough } from "../../world/pieces.js";

export function createBear(scene, opts = {}) {
  const model = buildBear(); // T65: baked mesh (opts are not used by the model any more)
  const root = new TransformNode("bear", scene);
  const mat = new StandardMaterial("bear-mat", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4); // the flat, soft game look (same idea as flatMaterial)
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  const glowMat = new StandardMaterial("bear-glow-mat", scene);
  glowMat.diffuseColor = Color3.Black();
  glowMat.specularColor = Color3.Black();
  glowMat.emissiveColor = Color3.White();
  glowMat.disableLighting = true;
  seeThrough(glowMat);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const GLOW = [hex(BEAR_COLORS.eye), hex(BEAR_COLORS.eyeCore)];
  const isGlow = (c, o) => GLOW.some((g) => Math.abs(c[o] - g[0]) < 1e-4 && Math.abs(c[o + 1] - g[1]) < 1e-4 && Math.abs(c[o + 2] - g[2]) < 1e-4);

  const parts = {};
  const meshes = [];
  const build = (name, pos, col, material, parent, at) => {
    const n = pos.length / 9; // triangles
    const positions = Array.from(pos);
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
    vd.colors = Array.from(col);
    vd.indices = indices;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh);
    mesh.material = material;
    if (at) mesh.position.set(at[0], at[1], at[2]); // the mesh's own origin is its joint
    mesh.parent = parent;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };
  for (const p of model.parts) {
    // split the glowing eye faces off into their own mesh (same pivot, child of the part)
    const keep = [], glow = [];
    for (let f = 0; f < p.positions.length / 9; f++) (isGlow(p.colors, f * 12) ? glow : keep).push(f);
    const pick = (fs, arr, w) => { const out = new Float32Array(fs.length * w * 3); fs.forEach((f, i) => out.set(arr.subarray(f * w * 3, (f + 1) * w * 3), i * w * 3)); return out; };
    const mesh = build("bear-" + p.name, pick(keep, p.positions, 3), pick(keep, p.colors, 4), mat, root, p.pivot);
    if (glow.length) build("bear-" + p.name + "-glow", pick(glow, p.positions, 3), pick(glow, p.colors, 4), glowMat, mesh, null);
    parts[p.name] = mesh;
  }

  return {
    root, parts, meshes, tris: model.tris,
    dispose() { for (const m of meshes) m.dispose(); mat.dispose(); glowMat.dispose(); root.dispose(); },
  };
}

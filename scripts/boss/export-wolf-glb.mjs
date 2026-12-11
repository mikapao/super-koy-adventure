// T124: writes public/models/ice-wolf.glb from the pure wolf geometry (src/actors/boss/wolfModel.js). No dependencies.
//   node scripts/boss/export-wolf-glb.mjs [outFile]
// Scene: root node IceWolf_Root -> the skinned mesh node IceWolf_Mesh (skin IceWolf_Skin) and the joint hierarchy (Root ->
// Pelvis -> ...). Mesh IceWolf_Mesh: two primitives, the body (material IceWolf_Mat) and the eyes (IceWolf_Eyes_Mat), each
// with POSITION, flat NORMAL, COLOR_0 (linear RGBA, converted from the sRGB palette), JOINTS_0 / WEIGHTS_0 (rigid: one joint,
// weight 1). Joints: translation from the parent's pivot only (identity rotation and scale); inverse bind matrices =
// translation(-pivot). Both materials unlit (KHR_materials_unlit), metallic 0, roughness 1. Non-indexed triangles,
// counter-clockwise from outside.
// glTF axes: +Y up, the wolf faces +Z, and +X is the model's LEFT; the game model has its *_R side on +x (Babylon is
// left-handed), so x is mirrored here (and the winding kept counter-clockwise): the *_R joints sit on the glTF right (-x).
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildWolf } from "../../src/actors/boss/wolfModel.js";

const here = dirname(fileURLToPath(import.meta.url));
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function buildWolfGlb(model = buildWolf()) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [], accessors = [];
  const view = (typed, target) => {
    const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    chunks.push(b);
    if (b.length % 4) chunks.push(Buffer.alloc(4 - (b.length % 4)));
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, ...(target ? { target } : {}) });
    offset += b.length + (b.length % 4 ? 4 - (b.length % 4) : 0);
    return bufferViews.length - 1;
  };
  const accessor = (typed, componentType, type, count, extra = {}, target = 34962) => {
    accessors.push({ bufferView: view(typed, target), componentType, count, type, ...extra });
    return accessors.length - 1;
  };

  const prim = (f0, f1, material) => {
    const n = (f1 - f0) * 3; // vertices
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4);
    const joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let f = f0; f < f1; f++) {
      const o = (f - f0) * 3;
      for (const [k, src] of [[0, 0], [1, 2], [2, 1]]) { // mirror x and swap two corners: still counter-clockwise
        const s = f * 3 + src, d = o + k;
        pos[d * 3] = -model.positions[s * 3]; pos[d * 3 + 1] = model.positions[s * 3 + 1]; pos[d * 3 + 2] = model.positions[s * 3 + 2];
        for (let a = 0; a < 3; a++) col[d * 4 + a] = toLinear(model.colors[s * 4 + a]);
        col[d * 4 + 3] = 1;
        joints[d * 4] = model.boneOf[s];
        weights[d * 4] = 1;
      }
      const P = (k, a) => pos[(o + k) * 3 + a];
      const ax = P(1, 0) - P(0, 0), ay = P(1, 1) - P(0, 1), az = P(1, 2) - P(0, 2);
      const bx = P(2, 0) - P(0, 0), by = P(2, 1) - P(0, 1), bz = P(2, 2) - P(0, 2);
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1;
      for (let k = 0; k < 3; k++) { nor[(o + k) * 3] = nx / l; nor[(o + k) * 3 + 1] = ny / l; nor[(o + k) * 3 + 2] = nz / l; }
    }
    for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[v * 3 + a]); hi[a] = Math.max(hi[a], pos[v * 3 + a]); }
    return {
      attributes: {
        POSITION: accessor(pos, 5126, "VEC3", n, { min: lo, max: hi }),
        NORMAL: accessor(nor, 5126, "VEC3", n),
        COLOR_0: accessor(col, 5126, "VEC4", n),
        JOINTS_0: accessor(joints, 5121, "VEC4", n),
        WEIGHTS_0: accessor(weights, 5126, "VEC4", n),
      },
      material, mode: 4,
    };
  };
  const primitives = [prim(0, model.eyeStart, 0), prim(model.eyeStart, model.tris, 1)];

  // joints: node 2 + bone index; translation = pivot - parent pivot (x mirrored)
  const B = model.bones, J0 = 2;
  const piv = (b) => [-b.pivot[0], b.pivot[1], b.pivot[2]];
  const r6 = (x) => Math.round(x * 1e6) / 1e6 + 0; // + 0: no -0 in the JSON
  const jointNodes = B.map((b) => {
    const p = piv(b), pp = b.parent ? piv(B.find((o) => o.name === b.parent)) : [0, 0, 0];
    const kids = B.map((o, i) => (o.parent === b.name ? J0 + i : -1)).filter((i) => i >= 0);
    return { name: b.name, translation: [0, 1, 2].map((a) => r6(p[a] - pp[a])), ...(kids.length ? { children: kids } : {}) };
  });
  const ibm = new Float32Array(B.length * 16);
  B.forEach((b, i) => { const p = piv(b); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16); });
  const ibmAcc = accessor(ibm, 5126, "MAT4", B.length, {}, null);
  const rootJoint = J0 + B.findIndex((b) => !b.parent);

  const bin = Buffer.concat(chunks);
  const json = {
    asset: { version: "2.0", generator: "super-koy-adventure T124 export-wolf-glb" },
    extensionsUsed: ["KHR_materials_unlit"],
    scene: 0,
    scenes: [{ name: "ice-wolf", nodes: [0] }],
    nodes: [
      { name: "IceWolf_Root", children: [1, rootJoint] },
      { name: "IceWolf_Mesh", mesh: 0, skin: 0 },
      ...jointNodes,
    ],
    meshes: [{ name: "IceWolf_Mesh", primitives }],
    skins: [{ name: "IceWolf_Skin", inverseBindMatrices: ibmAcc, skeleton: rootJoint, joints: B.map((_, i) => J0 + i) }],
    materials: [
      { name: "IceWolf_Mat", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } },
      { name: "IceWolf_Eyes_Mat", pbrMetallicRoughness: { baseColorFactor: [0.49, 0.976, 1, 1].map(toLinear).map((x, i) => (i === 3 ? 1 : x)), metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } },
    ],
    accessors, bufferViews,
    buffers: [{ byteLength: bin.length }],
  };
  const pad = (b, byte) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), byte)]));
  const jsonBuf = pad(Buffer.from(JSON.stringify(json), "utf8"), 0x20);
  const binBuf = pad(bin, 0);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
  head.writeUInt32LE(jsonBuf.length, 12); head.writeUInt32LE(0x4e4f534a, 16); // "JSON"
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binBuf.length, 0); binHead.writeUInt32LE(0x004e4942, 4); // "BIN\0"
  return Buffer.concat([head, jsonBuf, binHead, binBuf]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = resolve(process.argv[2] || resolve(here, "../../public/models/ice-wolf.glb"));
  mkdirSync(dirname(out), { recursive: true });
  const glb = buildWolfGlb();
  writeFileSync(out, glb);
  console.log(`wrote ${out} (${glb.length} bytes)`);
}

// T62: writes public/models/boss-bear.glb from the pure bear geometry (src/actors/boss/bearModel.js). No dependencies.
//   node scripts/boss/export-glb.mjs [outFile]
// One node per part at its pivot under a root node at the origin; POSITION, NORMAL (flat) and COLOR_0 per part; one material
// with KHR_materials_unlit and a white base colour, so the vertex colours show. Non-indexed triangles, counter-clockwise
// from outside (glTF's convention; the model already is). Axes as in glTF: +Y up, +Z forward.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildBear } from "../../src/actors/boss/bearModel.js";

const here = dirname(fileURLToPath(import.meta.url));

export function buildGlb(model = buildBear()) {
  const chunks = []; // binary pieces, each 4-byte aligned
  let offset = 0;
  const bufferViews = [], accessors = [], meshes = [], nodes = [{ name: "bear", children: [] }];
  const push = (f32) => { const b = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength); chunks.push(b); const at = offset; offset += b.length; return { at, len: b.length }; };

  for (const p of model.parts) {
    const count = p.positions.length / 3;
    const normals = new Float32Array(p.positions.length);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let f = 0; f < count / 3; f++) {
      const o = f * 9, P = p.positions;
      const ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2];
      const bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { normals[o + k * 3] = nx; normals[o + k * 3 + 1] = ny; normals[o + k * 3 + 2] = nz; }
    }
    for (let v = 0; v < count; v++) for (let a = 0; a < 3; a++) { const x = p.positions[v * 3 + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
    const views = [[p.positions, 34962], [normals, 34962], [p.colors, 34962]].map(([arr, target]) => {
      const { at, len } = push(arr);
      bufferViews.push({ buffer: 0, byteOffset: at, byteLength: len, target });
      return bufferViews.length - 1;
    });
    const base = accessors.length;
    accessors.push({ bufferView: views[0], componentType: 5126, count, type: "VEC3", min: lo, max: hi });
    accessors.push({ bufferView: views[1], componentType: 5126, count, type: "VEC3" });
    accessors.push({ bufferView: views[2], componentType: 5126, count, type: "VEC4" });
    meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: base, NORMAL: base + 1, COLOR_0: base + 2 }, material: 0, mode: 4 }] });
    nodes.push({ name: p.name, mesh: meshes.length - 1, translation: p.pivot.map((x) => Math.round(x * 1e6) / 1e6) });
    nodes[0].children.push(nodes.length - 1);
  }

  const bin = Buffer.concat(chunks);
  const json = {
    asset: { version: "2.0", generator: "super-koy-adventure T62 export-glb" },
    extensionsUsed: ["KHR_materials_unlit"],
    scene: 0,
    scenes: [{ name: "boss-bear", nodes: [0] }],
    nodes, meshes, accessors, bufferViews,
    materials: [{ name: "bear-flat", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } }],
    buffers: [{ byteLength: bin.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  const pad = (b, byte) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), byte)]));
  jsonBuf = pad(jsonBuf, 0x20);
  const binBuf = pad(bin, 0);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const head = Buffer.alloc(12 + 8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  head.writeUInt32LE(jsonBuf.length, 12); head.writeUInt32LE(0x4e4f534a, 16); // "JSON"
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binBuf.length, 0); binHead.writeUInt32LE(0x004e4942, 4); // "BIN\0"
  return Buffer.concat([head, jsonBuf, binHead, binBuf]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = resolve(process.argv[2] || resolve(here, "../../public/models/boss-bear.glb"));
  mkdirSync(dirname(out), { recursive: true });
  const glb = buildGlb();
  writeFileSync(out, glb);
  console.log(`wrote ${out} (${glb.length} bytes)`);
}

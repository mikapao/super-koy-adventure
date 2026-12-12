// T124: the Snow Mountain boss, the Ice Wolf Guardian, as pure geometry (no Babylon, no DOM: Node tests and the glb exporter
// use it too). The mesh is sculpted offline (scripts/boss/sculpt-wolf.mjs: SDF -> surface nets -> quadric decimation ->
// hand-built ice shards, ears, eyes, nose, toes and tail crystal) and baked into wolf-mesh.js. This file only unpacks it.
//
//   buildWolf() -> { positions, colors, bones: [{ name, parent, pivot }], boneOf, tris, eyeStart, keys, bounds }
//     positions: flat, non-indexed triangles in metres (x y z per vertex, every triangle its own 3 vertices: flat shading).
//     colors: one RGBA per vertex, the same for the 3 vertices of a face: a WOLF_COLORS key scaled by the face's small value
//       variation (-3..3 %), so the facets read.
//     bones: the quadruped skeleton (parent = a bone name or null; pivot = the joint in model space, rest pose).
//     boneOf: Uint8Array, the bone index of every vertex (rigid skinning: weight 1 on that bone).
//     eyeStart: faces from this index on are the glowing eyes (the eye mesh on the glow material; all on the Head bone).
//     keys: the WOLF_COLORS key of every face. bounds: { min, max, paws: { <paw bone>: { min, max } } } for collisions.
//
// Model space: metres (after WOLF_SCALE), y up, the wolf faces +Z (nose at the largest z), the root (0,0,0) is on the ground centred between
// the four paws. The geometry is mirror-symmetric across x = 0; the *_R bones are on +x (the wolf's right in the game,
// like the bear). Winding: every face is counter-clockwise seen from outside (right-handed), like glTF; the Babylon mesh
// (wolf.js) swaps two indices per face because Babylon is left-handed.
import MESH from "./wolf-mesh.js";

export const WOLF_COLORS = {
  frost: "#e8f4f8", // upper fur, mane tips
  ice: "#b8d8e8", // body, flanks
  slate: "#8ab4cc", // lower fur, recessed facets
  slateDark: "#5e8aa8", // underbelly, deepest facets, inner ears
  deep: "#2a4054", // nose tip, paw pads
  eye: "#7df9ff", // the glowing eyes (glow material only)
};
// T129: the wolf is 70 % of its T124 sculpt (owner 2026-12-12). The baked mesh (wolf-mesh.js) stays at the sculpt's size; buildWolf()
// scales positions and bone pivots by WOLF_SCALE, so everything built from it (the Babylon wolf, the glb, wolfPose PIVOTS) is the new size.
export const WOLF_SCALE = 0.7;
export const WOLF_HEIGHT = 6.0 * WOLF_SCALE; // the tips of the ears (4.2 m, 3.5x Mikoy)
export const WOLF_JITTER = 0.03; // the largest per-face value variation (fraction)

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export function buildWolf() {
  const n = MESH.key.length;
  const positions = new Float32Array(n * 9), colors = new Float32Array(n * 12), boneOf = new Uint8Array(n * 3), keys = [];
  for (let f = 0; f < n; f++) {
    const k = MESH.keys[MESH.key[f]];
    keys.push(k);
    const s = 1 + MESH.jit[f] / 100;
    const c = hex(WOLF_COLORS[k]).map((x) => Math.min(1, x * s));
    for (let j = 0; j < 3; j++) {
      const v = MESH.idx[f * 3 + j];
      for (let a = 0; a < 3; a++) positions[f * 9 + j * 3 + a] = (MESH.pos[v * 3 + a] / 10000) * WOLF_SCALE;
      colors.set([c[0], c[1], c[2], 1], f * 12 + j * 4);
      boneOf[f * 3 + j] = MESH.bone[f * 3 + j];
    }
  }
  const bones = MESH.bones.map((b) => ({ name: b.name, parent: b.parent, pivot: b.pivot.map((v) => v * WOLF_SCALE) }));
  // bounds: the whole wolf and each paw (for collisions later)
  const box = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  const grow = (b, i) => { for (let a = 0; a < 3; a++) { b.min[a] = Math.min(b.min[a], positions[i * 3 + a]); b.max[a] = Math.max(b.max[a], positions[i * 3 + a]); } };
  const all = box(), paws = {};
  for (let i = 0; i < n * 3; i++) {
    grow(all, i);
    const name = bones[boneOf[i]].name;
    if (name.endsWith("_Paw")) grow(paws[name] || (paws[name] = box()), i);
  }
  return { positions, colors, bones, boneOf, tris: n, eyeStart: MESH.eyeStart, keys, bounds: { ...all, paws } };
}

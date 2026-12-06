// T65: the skull-helmet bear boss, as pure geometry (no Babylon, no DOM: Node tests and the glb exporter use it too).
// The mesh is sculpted offline (scripts/boss/sculpt.mjs: SDF -> surface nets -> quadric decimation -> hand-built
// low-poly pieces) and baked into bear-mesh.js. This file only unpacks it.
//
//   buildBear() -> { parts: [{ name, pivot:[x,y,z], positions, colors }], tris }
//     positions: flat, non-indexed triangles in metres, local to the part's pivot (x y z per vertex).
//     colors: one RGBA per vertex, the same for the 3 vertices of a face: a BEAR_COLORS key scaled by the face's small
//     value variation (-4..4 %), so the facets read without bands.
//     Parts: body, head, jaw, armL, armR, legL, legR, tail, skirt (pivot at the joint: shoulder, hip, neck, jaw hinge).
//
// World of the model: metres, y up, +z is forward (the bear faces +Z), the root is at (0,0,0) on the ground between the
// soles of the hind feet. The geometry is left-right symmetric: armR / legR are on +x and armL / legL are their mirror
// images. Only the colour may differ between the sides (the chest scar is on the left, x < 0, only).
// Winding: every face is counter-clockwise seen from outside (right-handed cross product points out), like glTF. The
// Babylon mesh (bear.js) swaps two indices per face because Babylon is left-handed.
import MESH from "./bear-mesh.js";

export const BEAR_COLORS = {
  fur: "#6b442a", furDark: "#4a2e1b", tail: "#5c3a24", muzzle: "#a57b55",
  bone: "#ebe2cc", boneShade: "#cdbc9f", socket: "#3a0e09", eye: "#ff3a14", eyeCore: "#ffa040", nose: "#1f1a18",
  mouth: "#5e1a1c", palate: "#561719", tongue: "#cf6f78", fang: "#f6f0df",
  claw: "#262220", pad: "#3d3835", leaf: "#62833e", leafDark: "#4e6b31", belt: "#5a4128", scar: "#9e7563",
};
export const BEAR_HEIGHT = 3.55; // nominal: the top of the head including the ears (about 3x Mikoy; test: 3.3 to 3.8 m)
export const BEAR_JITTER = 0.05; // the largest per-face value variation (fraction)

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export function buildBear() {
  const parts = MESH.parts.map((p) => {
    const n = p.key.length;
    const positions = new Float32Array(n * 9), colors = new Float32Array(n * 12);
    for (let f = 0; f < n; f++) {
      const base = hex(BEAR_COLORS[MESH.keys[p.key[f]]]), s = 1 + p.jit[f] / 100;
      const c = base.map((x) => Math.min(1, x * s));
      for (let k = 0; k < 3; k++) {
        const v = p.idx[f * 3 + k];
        for (let a = 0; a < 3; a++) positions[f * 9 + k * 3 + a] = p.pos[v * 3 + a] / 10000 - p.pivot[a];
        colors.set([c[0], c[1], c[2], 1], f * 12 + k * 4);
      }
    }
    return { name: p.name, pivot: p.pivot.slice(), positions, colors };
  });
  return { parts, tris: parts.reduce((s, p) => s + p.positions.length / 9, 0) };
}

// The model as a flat list of faces in world space (pivot added back): handy for tests and the exporter checks.
export function bearFaces(model) {
  const faces = [];
  for (const p of model.parts) {
    for (let f = 0; f < p.positions.length / 9; f++) {
      const v = [];
      for (let k = 0; k < 3; k++) v.push([p.positions[f * 9 + k * 3] + p.pivot[0], p.positions[f * 9 + k * 3 + 1] + p.pivot[1], p.positions[f * 9 + k * 3 + 2] + p.pivot[2]]);
      faces.push({ part: p.name, v, color: Array.from(p.colors.slice(f * 12, f * 12 + 4)) });
    }
  }
  return faces;
}

// T116: wooden sign posts of the Snow Mountain (data: setpieces/wind.js signPost -> stage.signs; the solid disc collider is already in
// stage.pieces). A painted-wood post with a small board on top (an arrow-less plank board with a darker frame, a lighter cross plank and a nail
// head at each corner), merged into ONE mesh on the shared painted-wood material matVillageWood (made once by the snow decor with the light plugin;
// no new material). Built once before warmShaders. Stand within SIGN.near of a post and the interact button / E / Enter / pad Y opens its script
// (public/story/<script>.txt) in the gold dialog box, like the villagers.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { newAcc, ctxFor, box, COL as COLS } from "./village/propsGeo.js";
import { hex } from "./village/terrainGeo.js";
import { woodUVs } from "./village/woodTex.js";
import { SIGN } from "./setpieces/wind.js";

const COL = Object.fromEntries(Object.entries(COLS).map(([k, v]) => [k, hex(v)]));
export const SIGN_VIEW = { show: 120, boardY: 1.62, boardW: 1.2, boardH: 0.62, height: 1.95 };

// One post at the ground, local origin = its foot, the board faces +z (placed with { x, y, z, yaw }). Everything goes to acc.wood.
export function addSignPost(acc, at) {
  const k = ctxFor(acc, at), V = SIGN_VIEW, post = { w: 0.16, d: 0.16 };
  k.put("wood", box(0, V.height / 2 - 0.05, 0, post.w, V.height, post.d), COL.wood);                       // the post
  k.put("wood", box(0, 0.06, 0, 0.5, 0.12, 0.5), COL.woodDark);                                           // a low footing plank
  k.put("wood", box(0, V.boardY, 0.1, V.boardW, V.boardH, 0.08), COL.woodLight);                          // the board
  k.put("wood", box(0, V.boardY + V.boardH / 2 + 0.02, 0.1, V.boardW + 0.12, 0.07, 0.12), COL.woodDark); // frame: top
  k.put("wood", box(0, V.boardY - V.boardH / 2 - 0.02, 0.1, V.boardW + 0.12, 0.07, 0.12), COL.woodDark); // frame: bottom
  k.put("wood", box(-V.boardW / 2 - 0.03, V.boardY, 0.1, 0.07, V.boardH + 0.16, 0.12), COL.woodDark);    // frame: left
  k.put("wood", box(V.boardW / 2 + 0.03, V.boardY, 0.1, 0.07, V.boardH + 0.16, 0.12), COL.woodDark);     // frame: right
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.put("wood", box(sx * (V.boardW / 2 - 0.1), V.boardY + sy * (V.boardH / 2 - 0.1), 0.15, 0.06, 0.06, 0.04), COL.woodDark); // nails
  k.put("wood", box(0, V.boardY, 0.15, V.boardW - 0.3, 0.07, 0.03), COL.wood);                            // a line of "writing"
  k.put("wood", box(0, V.boardY + 0.15, 0.15, V.boardW - 0.5, 0.05, 0.03), COL.wood);
  k.put("wood", box(0, V.boardY - 0.15, 0.15, V.boardW - 0.7, 0.05, 0.03), COL.wood);
  k.put("wood", box(0, V.height + 0.0, 0, 0.26, 0.06, 0.26), COL.woodDark);                               // a cap on the post
}

// The merged geometry of all posts: { positions, normals, colors, indices, uvs, tris }.
export function signsGeometry(signs) {
  const acc = newAcc();
  for (const s of signs || []) addSignPost(acc, { x: s.x, y: s.y, z: s.z, yaw: s.yaw });
  const g = acc.wood;
  return { positions: g.positions, normals: g.normals, colors: g.colors, indices: g.indices, uvs: woodUVs(g), tris: g.indices.length / 3 };
}

// The sign she can talk to: the nearest post within SIGN.near m (horizontal) and about her own height. Returns { index, sign, dist } or null.
export function nearestSign(signs, pos, range = SIGN.near) {
  let best = null;
  (signs || []).forEach((s, index) => {
    const d = Math.hypot(s.x - pos.x, s.z - pos.z);
    if (d <= range && Math.abs(pos.y - s.y) < 2.5 && (!best || d < best.dist)) best = { index, sign: s, dist: d };
  });
  return best;
}

// Returns { meshes, tris, headPoint(i), dispose() }. `mat` = matVillageWood.
export function buildSigns(scene, signs, mat) {
  const g = signsGeometry(signs);
  const mesh = new Mesh("snow-signs", scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices; vd.uvs = g.uvs;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.checkCollisions = false;
  mesh.freezeWorldMatrix();
  return {
    meshes: [mesh], tris: g.tris,
    headPoint: (i) => ({ x: signs[i].x, y: signs[i].y + SIGN_VIEW.height + 0.9, z: signs[i].z }), // where the speech-bubble hint floats
    dispose() { mesh.dispose(); },
  };
}

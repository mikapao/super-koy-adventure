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
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough } from "./pieces.js";
import { newGeo, box as kbox, canePost, ball } from "./dessert/kit.js"; // T137e: the dessert sign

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

// T137e: the Dessert Town sign: a candy-cane post with a wafer board (a toasted-wafer frame, three lines of "writing" in tan, a strawberry icing
// cap and a cherry on top). Same size and same talk behaviour as the wooden sign (SIGN_VIEW), flat vertex colours from the kit palette.
// Built in the sign's local frame (origin = its foot, the board faces +z) and turned / moved like the wood version.
export function dessertSignGeometry(signs) {
  const V = SIGN_VIEW, out = { positions: [], normals: [], colors: [], indices: [] };
  for (const sg of signs || []) {
    const g = newGeo({});
    g.part = "sign";
    canePost(g, 0, 0, 0, V.height - 0.05, 0.14);                                                         // the candy-cane post (red / white, wafer plinth ring)
    kbox(g, 0, V.boardY, 0.1, V.boardW, V.boardH, 0.08, 0, "waferB");                                    // the wafer board
    kbox(g, 0, V.boardY + V.boardH / 2 + 0.02, 0.1, V.boardW + 0.12, 0.07, 0.12, 0, "toasted");          // frame: top, bottom, left, right
    kbox(g, 0, V.boardY - V.boardH / 2 - 0.02, 0.1, V.boardW + 0.12, 0.07, 0.12, 0, "toasted");
    kbox(g, -V.boardW / 2 - 0.03, V.boardY, 0.1, 0.07, V.boardH + 0.16, 0.12, 0, "toasted");
    kbox(g, V.boardW / 2 + 0.03, V.boardY, 0.1, 0.07, V.boardH + 0.16, 0.12, 0, "toasted");
    kbox(g, 0, V.boardY + 0.15, 0.15, V.boardW - 0.5, 0.05, 0.03, 0, "waferTan");                       // three lines of "writing"
    kbox(g, 0, V.boardY, 0.15, V.boardW - 0.3, 0.07, 0.03, 0, "waferTan");
    kbox(g, 0, V.boardY - 0.15, 0.15, V.boardW - 0.7, 0.05, 0.03, 0, "waferTan");
    kbox(g, 0, V.boardY + V.boardH / 2 + 0.1, 0.1, V.boardW + 0.04, 0.1, 0.16, 0, "straw");             // the strawberry icing cap
    ball(g, 0, V.boardY + V.boardH / 2 + 0.22, 0.1, 0.09, 6, "cherry");                                   // a cherry on top
    const c = Math.cos(sg.yaw || 0), s = Math.sin(sg.yaw || 0), k0 = out.positions.length / 3, n = g.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2], nx = g.normals[i * 3], ny = g.normals[i * 3 + 1], nz = g.normals[i * 3 + 2];
      out.positions.push(sg.x + x * c + z * s, sg.y + y, sg.z - x * s + z * c);
      out.normals.push(nx * c + nz * s, ny, -nx * s + nz * c);
      out.colors.push(g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2], 1);
    }
    for (const i of g.indices) out.indices.push(k0 + i);
  }
  out.tris = out.indices.length / 3;
  return out;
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

// Returns { meshes, tris, headPoint(i), dispose() }. `mat` = matVillageWood. look "dessert" (T137e): the candy sign, with its own flat-colour
// material made here (the light plugin at creation, never cloned, disposed with the signs); the caller builds it before the shader warm-up.
export function buildSigns(scene, signs, mat, look = "wood") {
  const dessert = look === "dessert";
  const g = dessert ? dessertSignGeometry(signs) : signsGeometry(signs);
  let own = null;
  if (dessert) {
    own = new StandardMaterial("matDessertSign", scene);
    own.diffuseColor = Color3.White();
    own.emissiveColor = new Color3(0.4, 0.4, 0.4);
    own.specularColor = Color3.Black();
    seeThrough(own);
  }
  const mesh = new Mesh(dessert ? "dessert-signs" : "snow-signs", scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices; if (!dessert) vd.uvs = g.uvs;
  vd.applyToMesh(mesh);
  mesh.material = own || mat;
  mesh.isPickable = false;
  mesh.checkCollisions = false;
  mesh.freezeWorldMatrix();
  return {
    meshes: [mesh], tris: g.tris,
    headPoint: (i) => ({ x: signs[i].x, y: signs[i].y + SIGN_VIEW.height + 0.9, z: signs[i].z }), // where the speech-bubble hint floats
    dispose() { mesh.dispose(); if (own) own.dispose(); },
  };
}

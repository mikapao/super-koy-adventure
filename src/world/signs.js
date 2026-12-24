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
import { seeThrough, shadowReceiver, naturalMaterial } from "./pieces.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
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
    if (!sg.name) { // three lines of "writing" (a named sign (T137f) carries its painted name board instead)
      kbox(g, 0, V.boardY + 0.15, 0.15, V.boardW - 0.5, 0.05, 0.03, 0, "waferTan");
      kbox(g, 0, V.boardY, 0.15, V.boardW - 0.3, 0.07, 0.03, 0, "waferTan");
      kbox(g, 0, V.boardY - 0.15, 0.15, V.boardW - 0.7, 0.05, 0.03, 0, "waferTan");
    }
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

// T137f: the painted name boards of the hub's signs: one quad per named sign, just in front of the wafer board, uv into the 2 x 3 name atlas
// (NAME_ATLAS: cell n-1 holds spoke n's name + number badge). Returns { positions, normals, uvs, indices, tris }.
export const NAME_ATLAS = { size: 1024, cols: 2, rows: 3, cellW: 512, cellH: 256 };
const NAME_BREAK = { "Candy Cane Sky-Bridge": 2 }; // "Candy Cane / Sky-Bridge"; the others break after the first word ("Crumbly / Biscuit Ruins")
export function nameUV(n) { // the uv rectangle of spoke n (1..): { u0, v0, u1, v1 } (v measured from the TOP of the canvas, 0..1)
  const A = NAME_ATLAS, i = Math.max(0, (n | 0) - 1), cx = i % A.cols, cy = Math.floor(i / A.cols);
  return { u0: (cx * A.cellW) / A.size, u1: ((cx + 1) * A.cellW) / A.size, v0: (cy * A.cellH) / A.size, v1: ((cy + 1) * A.cellH) / A.size };
}
export function signNameGeometry(signs) {
  const V = SIGN_VIEW, out = { positions: [], normals: [], uvs: [], indices: [] };
  for (const sg of signs || []) {
    if (!sg.name) continue;
    const c = Math.cos(sg.yaw || 0), s = Math.sin(sg.yaw || 0), k0 = out.positions.length / 3, hw = V.boardW / 2 + 0.02, hh = V.boardH / 2, z = 0.146, t = nameUV(sg.n);
    // Babylon is left-handed: seen from +z (the board side) local +x runs to the LEFT, so the left-hand corner is x = +hw
    const corners = [[hw, V.boardY + hh, t.u0, t.v0], [-hw, V.boardY + hh, t.u1, t.v0], [-hw, V.boardY - hh, t.u1, t.v1], [hw, V.boardY - hh, t.u0, t.v1]];
    for (const [x, y, u, v] of corners) {
      out.positions.push(sg.x + x * c + z * s, sg.y + y, sg.z - x * s + z * c);
      out.normals.push(s, 0, c);
      out.uvs.push(u, v); // canvas row 0 = the top; the texture is not flipped (invertY false): v counts down from the top
    }
    out.indices.push(k0, k0 + 2, k0 + 1, k0, k0 + 3, k0 + 2);
  }
  out.tris = out.indices.length / 3;
  return out;
}

// Paints the 5 spoke names into one canvas texture (made once at build): friendly dark brown rounded lettering on a wafer-tan plate with a
// red number badge. Browser only (DynamicTexture). `names` = [{ n, name }].
export function drawNameAtlas(scene, names) {
  const A = NAME_ATLAS, tex = new DynamicTexture("texDessertSignNames", { width: A.size, height: A.size }, scene, true, Texture.TRILINEAR_SAMPLINGMODE, undefined, false);
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const ctx = tex.getContext(), font = '"Arial Rounded MT Bold","Nunito","Trebuchet MS",Verdana,sans-serif';
  ctx.fillStyle = "#EBD3A1"; ctx.fillRect(0, 0, A.size, A.size);
  for (const { n, name } of names) {
    const t = nameUV(n), x0 = t.u0 * A.size, y0 = t.v0 * A.size, W = A.cellW, H = A.cellH;
    ctx.fillStyle = "#F4E2B8"; ctx.fillRect(x0, y0, W, H); // the plate
    ctx.strokeStyle = "#D9B77A"; ctx.lineWidth = 8; ctx.strokeRect(x0 + 8, y0 + 8, W - 16, H - 16);
    ctx.beginPath(); ctx.arc(x0 + 62, y0 + H / 2, 44, 0, Math.PI * 2); ctx.fillStyle = "#D8435B"; ctx.fill(); // the number badge
    ctx.lineWidth = 6; ctx.strokeStyle = "#FFF4DC"; ctx.stroke();
    ctx.fillStyle = "#FFFFFF"; ctx.font = `bold 64px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(n), x0 + 62, y0 + H / 2 + 4);
    const words = name.split(" "), cut = NAME_BREAK[name] ?? 1; // the line break after `cut` words
    const lines = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")], maxW = W - 160 - 24, cx = x0 + 120 + maxW / 2;
    let px = 72;
    ctx.font = `bold ${px}px ${font}`;
    const wide = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (wide > maxW) px = Math.floor((px * maxW) / wide);
    ctx.font = `bold ${px}px ${font}`; ctx.fillStyle = "#4A2A14";
    lines.forEach((l, i) => ctx.fillText(l, cx, y0 + H / 2 + (i - 0.5) * (px * 1.08) + 4));
  }
  tex.update(false);
  return tex;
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
  let nameMesh = null, nameMat = null, nameTex = null;
  const ng = dessert ? signNameGeometry(signs) : null;
  if (ng && ng.tris > 0) { // T137f: one shared name material (never cloned, the light plugin at creation), the atlas drawn once
    nameTex = drawNameAtlas(scene, signs.filter((q) => q.name).map((q) => ({ n: q.n, name: q.name })));
    nameMat = new StandardMaterial("matDessertSignName", scene);
    nameMat.diffuseTexture = nameTex;
    nameMat.diffuseColor = Color3.White();
    nameMat.emissiveColor = new Color3(0.4, 0.4, 0.4);
    nameMat.specularColor = Color3.Black();
    seeThrough(nameMat);
    nameMesh = new Mesh("dessert-sign-names", scene);
    const nv = new VertexData();
    nv.positions = ng.positions; nv.normals = ng.normals; nv.uvs = ng.uvs; nv.indices = ng.indices;
    nv.applyToMesh(nameMesh);
    nameMesh.material = nameMat; nameMesh.isPickable = false; nameMesh.checkCollisions = false; nameMesh.freezeWorldMatrix();
  }
  const mesh = new Mesh(dessert ? "dessert-signs" : "snow-signs", scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices; if (!dessert) vd.uvs = g.uvs;
  vd.applyToMesh(mesh);
  mesh.material = own || mat;
  mesh.isPickable = false;
  mesh.checkCollisions = false;
  mesh.freezeWorldMatrix();
  if (dessert) { naturalMaterial(own); shadowReceiver(mesh); } // T143: the stage's self-light; the props' and her shadows fall on the sign (the name plate stays as bright as made)
  return {
    meshes: nameMesh ? [mesh, nameMesh] : [mesh], tris: g.tris + (ng ? ng.tris : 0),
    headPoint: (i) => ({ x: signs[i].x, y: signs[i].y + SIGN_VIEW.height + 0.9, z: signs[i].z }), // where the speech-bubble hint floats
    dispose() { mesh.dispose(); if (own) own.dispose(); if (nameMesh) nameMesh.dispose(); if (nameMat) nameMat.dispose(); if (nameTex) nameTex.dispose(); },
  };
}

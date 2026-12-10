// T111: the sled and the lane's obstacles (Babylon side; geometry from the village props, pure parts in world/village/propsGeo.js).
// createSledView(scene, def) -> { node, place(pose), park(pose), setVisible(on), hideObstacle(id), reset(pad), dispose(), tris }
//   def = the assembled stage's `sled` (see setpieces/sled.js): `pad` and `obstacles` [{ kind, x, y, z, yaw }] are used here.
// Render rules (T48 / T49): the three materials are made ONCE here (createVillageMaterials: opaque, snow, painted wood), each with the
// light plugin at creation, never cloned, and every mesh exists before warmShaders. The sled is 3 meshes (wood, snow, opaque) on one
// node. All snowmen and rocks are merged into 2 meshes (opaque, snow); a bumped one is collapsed to a point (the vertices of that
// obstacle move to its foot) and comes back on reset, so the lane costs 2 draw calls however many obstacles it has.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { createVillageMaterials } from "../world/village/houses.js";
import { newAcc, ctxFor, box, frustum, prism, addSnowman, COL } from "../world/village/propsGeo.js";
import { woodUVs } from "../world/village/woodTex.js";
import { hex } from "../world/village/terrainGeo.js";

const PAINT = { deck: hex("#E5708F"), deckEdge: hex("#C9547A"), runner: hex("#F1E6CC"), post: hex("#B98A58"), rope: hex("#3A3842"), nose: hex("#F1E6CC") };

// The sled in its own frame: origin on the snow under its middle, forward +z, 1.9 m long, 0.9 m wide, deck top at y = 0.26.
export function sledGeometry() {
  const acc = newAcc(), k = ctxFor(acc);
  for (const sx of [-1, 1]) {
    k.put("wood", box(sx * 0.34, 0.07, -0.02, 0.1, 0.1, 1.7), PAINT.runner);                          // runner
    k.put("wood", prism([[0, 0], [0.34, 0.2], [0.34, 0.3], [0, 0.1]], -0.05, 0.05, -Math.PI / 2, sx * 0.34, 0.02, 0.83), PAINT.runner); // curled nose (a ramp up in front)
    k.put("snow", box(sx * 0.34, 0.135, -0.1, 0.12, 0.035, 1.35), COL_SNOW());                       // snow on the runner
    for (const z of [-0.6, 0.55]) k.put("wood", box(sx * 0.34, 0.16, z, 0.07, 0.12, 0.08), PAINT.post); // posts
  }
  for (let i = 0; i < 3; i++) k.put("wood", box((i - 1) * 0.28, 0.225, -0.05, 0.25, 0.07, 1.45), i === 1 ? PAINT.deckEdge : PAINT.deck, { top: i === 1 ? PAINT.deck : null }); // painted planks
  k.put("wood", box(0, 0.25, 0.8, 0.88, 0.1, 0.12), PAINT.deckEdge);                                    // front board
  k.put("opaque", box(0, 0.27, 0.95, 0.8, 0.035, 0.035), PAINT.rope);                                   // the rope across the nose
  for (const sx of [-1, 1]) k.put("opaque", box(sx * 0.2, 0.28, 0.86, 0.03, 0.03, 0.16), PAINT.rope);  // the rope to her hands
  k.put("snow", box(0.0, 0.265, -0.55, 0.5, 0.03, 0.18), COL_SNOW());                                   // a little snow on the back
  const tris = acc.opaque.indices.length / 3 + acc.snow.indices.length / 3 + acc.wood.indices.length / 3;
  return { ...acc, tris };
}
const COL_SNOW = () => hex(COL.snow);

// A snowman or a small rock at the origin (the caller offsets it).
function obstacleGeometry(o) {
  const acc = newAcc();
  if (o.kind === "snowman") addSnowman(acc, { x: 0, z: 0, yaw: o.yaw || 0, y: 0 });
  else {
    const k = ctxFor(acc, { x: 0, z: 0, yaw: o.yaw || 0 });
    k.put("opaque", frustum(0, 0, 0, 0.55, 0.34, 0.42, 6, { phase: 0.4 }), hex(COL.stone), { top: hex(COL.stoneLight) });
    k.put("snow", frustum(0.04, 0.3, 0, 0.4, 0.24, 0.17, 6, { phase: 0.4 }), hex(COL.snow));
    k.put("opaque", frustum(0.5, 0, 0.18, 0.24, 0.15, 0.22, 5, { phase: 1.1 }), hex(COL.stoneDark), { top: hex(COL.stone) });
  }
  return acc;
}

function meshOf(scene, name, g, mat, uvs = null) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (uvs) vd.uvs = uvs;
  vd.applyToMesh(m, true); // updatable: bumped obstacles are collapsed
  m.material = mat;
  m.isPickable = false;
  m.checkCollisions = false;
  return m;
}

export function createSledView(scene, def) {
  const vm = createVillageMaterials(scene);
  vm.emissive.dispose(); // not used here
  const node = new TransformNode("sled", scene);
  const g = sledGeometry(), sledMeshes = [];
  for (const key of ["wood", "snow", "opaque"]) {
    if (!g[key].indices.length) continue;
    const m = meshOf(scene, `sled-${key}`, g[key], vm[key], key === "wood" ? woodUVs(g[key]) : null);
    m.parent = node;
    sledMeshes.push(m);
  }
  // all obstacles in 2 meshes; remember each one's vertex range per mesh
  const merged = { opaque: { positions: [], normals: [], colors: [], indices: [] }, snow: { positions: [], normals: [], colors: [], indices: [] } };
  const ranges = [];
  for (const o of def.obstacles) {
    const src = obstacleGeometry(o), r = { origin: [o.x, o.y, o.z], opaque: null, snow: null };
    for (const key of ["opaque", "snow"]) {
      const s = src[key], d = merged[key], v0 = d.positions.length / 3;
      for (let i = 0; i < s.positions.length; i += 3) d.positions.push(s.positions[i] + o.x, s.positions[i + 1] + o.y - 0.02, s.positions[i + 2] + o.z);
      for (let i = 0; i < s.normals.length; i++) d.normals.push(s.normals[i]);
      for (let i = 0; i < s.colors.length; i++) d.colors.push(s.colors[i]);
      for (let i = 0; i < s.indices.length; i++) d.indices.push(s.indices[i] + v0);
      r[key] = [v0, d.positions.length / 3];
    }
    ranges.push(r);
  }
  const obsMeshes = {};
  for (const key of ["opaque", "snow"]) {
    if (!merged[key].indices.length) continue;
    const m = meshOf(scene, `sled-obstacles-${key}`, merged[key], vm[key]);
    m.freezeWorldMatrix();
    obsMeshes[key] = m;
  }
  const base = {};
  for (const key of Object.keys(obsMeshes)) base[key] = Float32Array.from(merged[key].positions);
  const hidden = new Set();
  const cur = {};
  for (const key of Object.keys(base)) cur[key] = Float32Array.from(base[key]);
  const push = (key) => { if (obsMeshes[key]) obsMeshes[key].updateVerticesData(VertexBuffer.PositionKind, cur[key]); };
  const tris = g.tris + (merged.opaque.indices.length + merged.snow.indices.length) / 3;

  function place(p) {
    node.position.set(p.x, p.y, p.z);
    node.rotation.set(p.pitch || 0, p.yaw || 0, p.roll || 0);
  }
  return {
    node, tris,
    place,
    // the parked sled at a pose (the pad or where the ride ended)
    park: place,
    hideObstacle(id) {
      const r = ranges[id];
      if (!r || hidden.has(id)) return;
      hidden.add(id);
      for (const key of ["opaque", "snow"]) {
        if (!r[key]) continue;
        for (let v = r[key][0]; v < r[key][1]; v++) { cur[key][v * 3] = r.origin[0]; cur[key][v * 3 + 1] = r.origin[1] - 0.05; cur[key][v * 3 + 2] = r.origin[2]; }
        push(key);
      }
    },
    reset(padPose) {
      if (hidden.size) { for (const key of Object.keys(base)) { cur[key].set(base[key]); push(key); } hidden.clear(); }
      if (padPose) place(padPose);
    },
    dispose() {
      sledMeshes.forEach((m) => m.dispose());
      Object.values(obsMeshes).forEach((m) => m.dispose());
      node.dispose();
      if (vm.wood.diffuseTexture) vm.wood.diffuseTexture.dispose();
      [vm.opaque, vm.snow, vm.wood].forEach((m) => m.dispose());
    },
  };
}

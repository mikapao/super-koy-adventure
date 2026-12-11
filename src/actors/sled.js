// T111: the sled and the lane's obstacles (Babylon side; geometry from the village props, pure parts in world/village/propsGeo.js).
// createSledView(scene, def) -> { node, place(pose, dt), park(pose), setVisible(on), hideObstacle(id), reset(pad), setBarrier(on), squash(), dispose(), tris }
//   def = the assembled stage's `sled` (see setpieces/sled.js): `pad`, `obstacles` [{ kind, x, y, z, yaw }], `pits` and `barrier` are used here.
// T117: the lane furniture (all in world space, static, built once): per pit a snow ramp in a painted-wood frame with orange stripes, two
// marker posts with pennants at its sides, a funnel of small flags before it, and the rock lips of the gap (a snow-capped overhang on each
// side of the lane, two stepped rock faces, two side walls); at the pad a wooden barrier across the lane (own 2 meshes: it is switched
// off while she rides, the ride moves along the line and ignores the collider). Same 3 materials as the sled; 3 + 2 more meshes.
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
import { createLine } from "../logic/sled.js";

const FLAG = { red: hex("#FF5A3C"), yellow: hex("#FFD23C"), orange: hex("#E8762C") };
const SQUASH_S = 0.28; // s of the landing squash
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


// T117: the lane furniture of every pit: ramp, marker posts, flag funnel, rock lips. World coordinates (the lane line gives the frame).
export function furnitureGeometry(def) {
  const acc = newAcc(), k = ctxFor(acc), line = createLine(def.line), W = def.width;
  const P = (s, lat, dy = 0) => { const a = line.at(s); return { x: a.x + a.tz * lat, y: a.y + dy, z: a.z - a.tx * lat, rot: Math.atan2(-a.tz, a.tx) }; }; // lat: to the right; rot turns a box's x axis along the travel
  const stone = hex(COL.stone), stoneDark = hex(COL.stoneDark), stoneLight = hex(COL.stoneLight), snow = hex(COL.snow);
  for (const pit of def.pits || []) {
    const r = pit.ramp, mid = (r.lat0 + r.lat1) / 2, hw = (r.lat1 - r.lat0) / 2, len = r.s1 - r.s0;
    const base = P(r.s0, mid), dyLip = line.at(r.s1).y - line.at(r.s0).y, top = (u) => (dyLip + r.h) * (u / len); // the ramp's top surface above the lane line at u m from its foot
    // the ramp: a snow wedge between two painted-wood side frames, three orange stripes across it
    const wedge = (raise, z0, z1) => prism([[0, -0.05], [len, dyLip - 0.05], [len, dyLip + r.h + raise], [0, raise]], z0, z1, base.rot, base.x, base.y, base.z);
    k.put("snow", wedge(0, -(hw - 0.14), hw - 0.14), snow, { top: hex("#D5E2F5") });
    for (const sz of [-1, 1]) k.put("wood", wedge(0.16, sz > 0 ? hw - 0.14 : -hw, sz > 0 ? hw : -(hw - 0.14)), PAINT.post);
    for (const u of [1.0, 2.5, 4.0]) {
      const y0 = top(u), y1 = top(u + 0.5);
      k.put("opaque", prism([[u, y0 + 0.005], [u + 0.5, y1 + 0.005], [u + 0.5, y1 + 0.04], [u, y0 + 0.04]], -(hw - 0.2), hw - 0.2, base.rot, base.x, base.y, base.z), FLAG.orange);
    }
    // marker posts with big pennants at the ramp's two sides, and the funnel of small flags before it
    const flag = (s, lat, tall, w, h, col) => {
      const b = P(s, lat);
      k.put("wood", box(b.x, b.y + tall / 2, b.z, 0.1 * (tall > 1.5 ? 1.4 : 0.7), tall, 0.1 * (tall > 1.5 ? 1.4 : 0.7), b.rot), PAINT.post);
      const q = P(s, lat + (lat < mid ? -w / 2 : w / 2));
      k.put("opaque", box(q.x, b.y + tall - h / 2 - 0.05, q.z, 0.03, h, w, b.rot), col);
    };
    flag(r.s1 - 0.8, r.lat0 - 0.5, 2.4, 0.7, 0.42, FLAG.red);
    flag(r.s1 - 0.8, r.lat1 + 0.5, 2.4, 0.7, 0.42, FLAG.yellow);
    for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) flag(r.s0 - 3 - 3 * i, mid + sz * (hw + 0.1 + 0.4 * i), 0.95, 0.34, 0.2, i % 2 ? FLAG.yellow : FLAG.red);
    // the gap: snow-capped rock lips on both sides, stepped faces, and rock walls along the lane's two sides
    const lipW = W + 3;
    for (const [s, dir, yy] of [[pit.s0, 1, line.at(pit.s0).y], [pit.s1, -1, line.at(pit.s1).y]]) { // dir: +1 = the lip faces forward (near lip), -1 = faces back (far lip)
      const c = P(s - dir * 0.5, 0, 0), c2 = P(s - dir * 0.7, 0, 0), c3 = P(s + dir * 0.0, 0, 0);
      k.put("opaque", box(c.x, yy - 0.06 - 1.2, c.z, 1.75, 2.4, lipW, c.rot), stone, { top: stoneLight });
      k.put("opaque", box(c2.x, yy - 0.06 - 2.4 - 1.1, c2.z, 1.5, 2.2, lipW - 0.8, c2.rot), stoneDark, { top: stone });
      k.put("snow", box(c3.x + Math.cos(c3.rot) * dir * 0.0, yy - 0.05 - 0.11, c3.z - Math.sin(c3.rot) * dir * 0.0, 0.9, 0.22, lipW - 0.3, c3.rot), snow);
    }
    const yA = line.at(pit.s0).y, yB = line.at(pit.s1).y, bot = Math.min(yA, yB) - 3.6, wall = P(pit.s0 - 0.4, 0);
    for (const [a, b] of [[W / 2 + 0.05, W / 2 + 2.6], [-(W / 2 + 2.6), -(W / 2 + 0.05)]]) { // lat a..b (to the right)
      const q = P(pit.s0 - 0.4, 0), run = pit.s1 - pit.s0 + 0.8, mid2 = (a + b) / 2;
      const o = P(pit.s0 - 0.4, mid2);
      k.put("opaque", prism([[0, yA - 0.06 - o.y], [run, yB - 0.06 - o.y], [run, bot - o.y], [0, bot - o.y]], -(b - a) / 2, (b - a) / 2, o.rot, o.x, o.y, o.z), stone, { top: snow });
    }
  }
  return { ...acc, tris: acc.opaque.indices.length / 3 + acc.snow.indices.length / 3 + acc.wood.indices.length / 3 };
}

// T117: the wooden barrier across the lane at the pad: low fence with a pink board, a snow drift at its foot.
export function barrierGeometry(def) {
  const acc = newAcc(), k = ctxFor(acc), b = def.barrier, line = createLine(def.line);
  if (!b) return { ...acc, tris: 0 };
  const a = line.at(b.s), rot = Math.atan2(-a.tz, a.tx), span = def.width + 3;
  const P = (lat, dy) => ({ x: a.x + a.tz * lat, y: a.y + dy, z: a.z - a.tx * lat });
  for (let lat = -span / 2; lat <= span / 2 + 0.01; lat += span / 7) { const q = P(lat, 0.75); k.put("wood", box(q.x, q.y, q.z, 0.2, 1.5, 0.2, rot), PAINT.post); }
  for (const dy of [0.55, 1.05]) { const q = P(0, dy); k.put("wood", box(q.x, q.y, q.z, 0.12, 0.16, span + 0.3, rot), PAINT.runner); }
  { const q = P(0, 0.8); k.put("wood", box(q.x - Math.sin(rot) * 0.0, q.y, q.z, 0.08, 0.5, 2.4, rot), PAINT.deck); }
  { const q = P(0, 1.16); k.put("snow", box(q.x, q.y, q.z, 0.3, 0.07, span, rot), hex(COL.snow)); }
  { const q = P(0, 0.17); k.put("snow", box(q.x, q.y, q.z, 0.9, 0.34, span, rot), hex(COL.snow)); }
  return { ...acc, tris: acc.opaque.indices.length / 3 + acc.snow.indices.length / 3 + acc.wood.indices.length / 3 };
}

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

function meshOf(scene, name, g, mat, uvs = null, updatable = true) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (uvs) vd.uvs = uvs;
  vd.applyToMesh(m, updatable); // updatable: bumped obstacles are collapsed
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
  // T117: the lane furniture (static, world space) and the barrier (its own meshes: switched off while she rides)
  const fg = furnitureGeometry(def), bg = barrierGeometry(def), furn = [], barrier = [];
  for (const key of ["wood", "snow", "opaque"]) {
    if (fg[key].indices.length) { const m = meshOf(scene, `sled-furniture-${key}`, fg[key], vm[key], key === "wood" ? woodUVs(fg[key]) : null, false); m.freezeWorldMatrix(); furn.push(m); }
    if (bg[key].indices.length && key !== "opaque") { const m = meshOf(scene, `sled-barrier-${key}`, bg[key], vm[key], key === "wood" ? woodUVs(bg[key]) : null, false); m.freezeWorldMatrix(); barrier.push(m); }
  }
  const tris = g.tris + (merged.opaque.indices.length + merged.snow.indices.length) / 3 + fg.tris + bg.tris;
  let squashT = 0;

  function place(p, dt = 0) {
    node.position.set(p.x, p.y, p.z);
    node.rotation.set(p.pitch || 0, p.yaw || 0, p.roll || 0);
    if (squashT > 0) { squashT = Math.max(0, squashT - dt); const f = Math.sin((squashT / SQUASH_S) * Math.PI); node.scaling.set(1 + 0.08 * f, 1 - 0.22 * f, 1 + 0.08 * f); } // a soft landing: a little squash
    else if (node.scaling.y !== 1) node.scaling.set(1, 1, 1);
  }
  return {
    node, tris, furniture: furn, barrier,
    place,
    squash() { squashT = SQUASH_S; },
    setBarrier(on) { barrier.forEach((m) => m.setEnabled(!!on)); },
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
      squashT = 0;
      barrier.forEach((m) => m.setEnabled(true));
      if (padPose) place(padPose);
    },
    dispose() {
      sledMeshes.forEach((m) => m.dispose());
      Object.values(obsMeshes).forEach((m) => m.dispose());
      furn.forEach((m) => m.dispose());
      barrier.forEach((m) => m.dispose());
      node.dispose();
      if (vm.wood.diffuseTexture) vm.wood.diffuseTexture.dispose();
      [vm.opaque, vm.snow, vm.wood].forEach((m) => m.dispose());
    },
  };
}

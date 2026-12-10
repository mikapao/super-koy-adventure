// T81: the greybox look of the snow village (V1): plain coloured boxes for buildings, the bridge, the landing, the north gate,
// a palisade ring, the snow ground and a recessed frozen river. Real models come in V2-V4.
// Render rules (T48 / T49): THREE shared materials, each made once here with the light plugin (seeThrough) at creation and never
// cloned; every mesh is built here, before warmShaders (main.js), so nothing compiles during play. Each material is one merged
// mesh (flat shading and colours come from the vertices).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough, shadowReceiver } from "../pieces.js";
import { createVillageMaterials, buildHouses } from "./houses.js";
import { buildHall } from "./hall.js"; // T85: the clock-tower town hall

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];

const newGeo = () => ({ positions: [], normals: [], colors: [], indices: [] });
function quad(g, p0, p1, p2, p3, n, col) { // counter-clockwise seen from outside (normal n)
  const b = g.positions.length / 3;
  for (const p of [p0, p1, p2, p3]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
}
// A box centred at (x, y, z) turned by yaw (Babylon rotation.y): w along local x, h up, d along local z.
// `top` colours the upper face, `side` the walls (darker toward the foot is left to the lights).
export function addBox(g, { x, y, z, w, h, d, yaw = 0 }, side, top = side) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const N = (lx, lz) => [lx * c + lz * s, 0, -lx * s + lz * c];
  quad(g, P(-hw, hh, -hd), P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), [0, 1, 0], top);
  quad(g, P(-hw, -hh, hd), P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), [0, -1, 0], shade(side, 0.6));
  quad(g, P(hw, -hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(hw, -hh, hd), N(1, 0), shade(side, 0.92));   // +x
  quad(g, P(-hw, -hh, hd), P(-hw, hh, hd), P(-hw, hh, -hd), P(-hw, -hh, -hd), N(-1, 0), shade(side, 0.82)); // -x
  quad(g, P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), P(-hw, -hh, hd), N(0, 1), side);                  // +z (front)
  quad(g, P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, -hh, -hd), N(0, -1), shade(side, 0.88)); // -z
}
// An upright 12-sided cylinder (the well).
export function addCylinder(g, { x, y, z, r, h }, side, top = side) {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
    const p = (a, yy) => [x + Math.sin(a) * r, yy, z + Math.cos(a) * r];
    quad(g, p(a0, y - h / 2), p(a0, y + h / 2), p(a1, y + h / 2), p(a1, y - h / 2), [Math.sin(am), 0, Math.cos(am)], side);
    const b = g.positions.length / 3;
    for (const q of [[x, y + h / 2, z], p(a1, y + h / 2), p(a0, y + h / 2)]) { g.positions.push(q[0], q[1], q[2]); g.normals.push(0, 1, 0); g.colors.push(top[0], top[1], top[2], 1); }
    g.indices.push(b, b + 1, b + 2);
  }
}
// The village snow disc: a fan with a short skirt.
function addDisc(g, r, y, col, sides = 64) {
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
    const b = g.positions.length / 3;
    for (const q of [[0, y, 0], [Math.sin(a1) * r, y, Math.cos(a1) * r], [Math.sin(a0) * r, y, Math.cos(a0) * r]]) { g.positions.push(q[0], q[1], q[2]); g.normals.push(0, 1, 0); g.colors.push(col[0], col[1], col[2], 1); }
    g.indices.push(b, b + 1, b + 2);
    const p = (a, yy) => [Math.sin(a) * r, yy, Math.cos(a) * r];
    quad(g, p(a0, y - 0.5), p(a0, y), p(a1, y), p(a1, y - 0.5), [Math.sin(am), 0, Math.cos(am)], shade(col, 0.8));
  }
}

const COLORS = {
  hall: "#9fb4d8",
  step: "#cfd6e6", well: "#a9a4c8", hearth: "#6a5e78", deck: "#b0805a", rail: "#7d5638", wall: "#8a6a4a", palisade: "#9a7452",
  bank: "#e4edf8", gate: "#9a96b8", gateDoor: "#6c4b3a", snowTop: "#ffffff", ground: "#f4fbff", plain: "#dfeaf5", ice: "#9fe3f0", iceDeep: "#74c4dc",
};

function material(scene, name, emissive) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(emissive, emissive, emissive);
  m.specularColor = Color3.Black();
  seeThrough(m); // the light plugin at creation (never cloned)
  return m;
}

function meshOf(scene, name, g, mat, receive = true) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.metadata = { track: true }; // Mikoy's blob shadow ray hits it (the fixed camera does not use rays)
  if (receive) shadowReceiver(mesh); // T82: the snow ground is not a receiver (the shadow map made grey blotches on it; Mikoy keeps her blob shadow)
  mesh.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();
  return mesh;
}

// area = assembleArea(...) output. Returns { meshes, materials, tris, dispose() }.
export function buildGreybox(scene, area) {
  const build = newGeo(), ground = newGeo(), ice = newGeo();
  const top = hex(COLORS.snowTop);
  const bAngle = area.areaBounds.angle, R = area.areaBounds.radius;
  const u = { x: Math.sin(bAngle), z: Math.cos(bAngle) }, v = { x: Math.cos(bAngle), z: -Math.sin(bAngle) };
  const at = (lat, t) => ({ x: u.x * t + v.x * lat, z: u.z * t + v.z * lat });

  // -- everything that has collision, from the pieces --
  for (const p of area.pieces) {
    if (p.type === "disc") {
      if (p.tag === "well") addCylinder(build, { x: p.x, y: p.y, z: p.z, r: p.r, h: p.h }, hex(COLORS.well), top);
      continue; // the ground disc is drawn below
    }
    const spec = { x: p.x, y: p.y, z: p.z, w: p.w, h: p.h, d: p.d, yaw: p.yaw };
    switch (p.tag) {
      case "hall": break; // T85: drawn as the clock-tower hall model below (collision stays these oboxes)
      case "house": break; // T83: drawn as the log cabins below (collision stays this obox)
      case "step": break; // T85: the hall's stair is part of the hall model
      case "hearth": addBox(build, spec, hex(COLORS.hearth), hex("#ff9a4a")); break;
      case "deck": case "landing": addBox(build, spec, hex(COLORS.deck), shade(hex(COLORS.deck), 1.1)); break;
      case "bridge-rail": addBox(build, spec, hex(COLORS.rail), top); break;
      case "landing-wall": addBox(build, spec, hex(COLORS.bank), top); break; // T82: pale snow bank
      case "gate-door": addBox(build, spec, hex(COLORS.gateDoor)); break;
      default: addBox(build, spec, hex(COLORS.gate), top); // gate pillars and lintel
    }
  }

  // -- the palisade ring (visual only; the edge is the clamp in area.js), open at the bridge and at the north gate --
  const SEG = 72;
  const angDiff = (a, b) => Math.abs((((a - b) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const rr = R + 0.3 + 0.15;
  const chord = 2 * rr * Math.sin(Math.PI / SEG) + 0.1;
  for (let i = 0; i < SEG; i++) {
    const th = (i / SEG) * Math.PI * 2;
    if (angDiff(th, bAngle) < 0.11 || angDiff(th, area.areaBounds.gateAngle) < 0.11) continue;
    addBox(build, { x: Math.sin(th) * rr, y: 1.1, z: Math.cos(th) * rr, w: chord, h: 2.2, d: 0.6, yaw: th }, shade(hex(COLORS.palisade), 0.9 + 0.2 * ((i * 37) % 7) / 7), top);
  }

  // -- snow: the village disc, the plain either side of the river, and the recessed frozen river between them --
  addDisc(ground, R + 1, 0, hex(COLORS.ground));
  const tNear = R + 1, tFar = area.areaBounds.rects[1].t0; // river band in the bridge frame (the landing starts where the bridge ends)
  const big = 140;
  const plain = (t0, t1) => { const c = at(0, (t0 + t1) / 2); addBox(ground, { x: c.x, y: -0.33, z: c.z, w: big * 2, h: 0.6, d: t1 - t0, yaw: bAngle }, shade(hex(COLORS.plain), 0.95), hex(COLORS.plain)); };
  plain(-big, tNear);
  plain(tFar, big);
  const rc = at(0, (tNear + tFar) / 2);
  addBox(ice, { x: rc.x, y: -0.5, z: rc.z, w: big * 2, h: 0.3, d: tFar - tNear + 0.2, yaw: bAngle }, hex(COLORS.iceDeep), hex(COLORS.ice));

  const mats = [material(scene, "village-build", 0.42), material(scene, "village-ground", 0.4), material(scene, "village-ice", 0.5)];
  const meshes = [meshOf(scene, "village-build", build, mats[0]), meshOf(scene, "village-ground", ground, mats[1], false), meshOf(scene, "village-ice", ice, mats[2])];
  // T83: the five log cabins (variants a-e = the house ids), merged into one mesh per shared material; made once, before warmShaders
  const vm = createVillageMaterials(scene);
  const houses = buildHouses(scene, vm, area.buildings.filter((b) => b.kind === "house").map((b) => ({ variant: b.id, x: b.x, z: b.z, yaw: b.yaw, w: b.w, d: b.d })));
  const hallB = area.buildings.find((b) => b.kind === "hall");
  const hall = hallB && hallB.model ? buildHall(scene, vm, hallB.model) : { meshes: [] };
  mats.push(vm.opaque, vm.snow, vm.emissive);
  meshes.push(...houses.meshes, ...hall.meshes);
  const tris = meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0);
  return {
    meshes, materials: mats, tris,
    dispose() { meshes.forEach((m) => m.dispose()); mats.forEach((m) => m.dispose()); },
  };
}

// T81: the greybox look of the snow village (V1): plain coloured boxes for the bridge, the landing, the north gate and the palisade ring
// (T86: the ground, river, bluffs, mountains and sky are environment.js). Real models come in V2-V4.
// Render rules (T48 / T49): the THREE shared village materials (houses.js) plus the one sky material (environment.js), each made
// once with the light plugin (seeThrough) at creation and never cloned; every mesh is built here, before warmShaders (main.js), so
// nothing compiles during play. Each material is one merged mesh (flat shading and colours come from the vertices).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { shadowReceiver } from "../pieces.js";
import { createVillageMaterials, buildHouses } from "./houses.js";
import { buildHall } from "./hall.js"; // T85: the clock-tower town hall
import { buildProps } from "./props.js"; // T88: well, hearth, lamps, arches, small props, ground paths
import { bridgeGeometry } from "./bridgeGeo.js"; // T89: the arched plank bridge
import { palisadeGeometry } from "./palisadeGeo.js"; // T87
import { areaGlowPools } from "./glow.js"; // T91
import { buildEnvironment } from "./environment.js"; // T86: terrain, river, bluffs, mountains, sky
import { woodUVs } from "./woodTex.js"; // T93: painted wood UVs
import { buildSnowfall } from "./snowfall.js"; // T93: gentle looping snowfall
import { buildGateDoors } from "./gateDoors.js"; // T100: the north gate's swinging door leaves

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];

const newGeo = () => ({ positions: [], normals: [], colors: [], indices: [] });
function quad(g, p0, p1, p2, p3, n, col) { // counter-clockwise seen from outside (normal n)
  const b = g.positions.length / 3;
  for (const p of [p0, p1, p2, p3]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 2, b + 1, b, b + 3, b + 2); // T86: front faces (Babylon is left-handed; the old order drew the boxes inside out)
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
    g.indices.push(b, b + 2, b + 1);
  }
}
const COLORS = {
  hall: "#9fb4d8",
  step: "#cfd6e6", well: "#a9a4c8", hearth: "#6a5e78", deck: "#b0805a", rail: "#7d5638", wall: "#8a6a4a", palisade: "#9a7452",
  bank: "#e4edf8", gate: "#9a96b8", gateDoor: "#6c4b3a", snowTop: "#B8CBE6", 
};

function meshOf(scene, name, g, mat, receive = true) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (g.uvs) vd.uvs = g.uvs; // T93: the wood mesh
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.metadata = { track: true }; // Mikoy's blob shadow ray hits it (the fixed camera does not use rays)
  if (receive) shadowReceiver(mesh); // T82: the snow ground is not a receiver (the shadow map made grey blotches on it; Mikoy keeps her blob shadow)
  mesh.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();
  return mesh;
}

// T96: meshes that share a material AND the same flags (receives shadows, Mikoy's blob ray / camera "track") become one mesh: one draw
// call instead of several. Unique ones (sky, river, wood, snowfall, ...) and any mesh that is not frozen / static stay as they are.
// The village merges from 22 to about 11 meshes; the geometry is identical, only culling is coarser (they were all in view anyway).
function mergeByMaterial(scene, meshes) {
  const groups = new Map();
  for (const m of meshes) {
    const track = !!(m.metadata && m.metadata.track);
    const key = `${m.material ? m.material.name : ""}|${m.receiveShadows ? 1 : 0}|${track ? 1 : 0}`;
    if (m.infiniteDistance || m.alwaysSelectAsActiveMesh || !m.material) { groups.set(`solo|${m.name}`, [m]); continue; }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const out = [];
  for (const [key, arr] of groups) {
    if (arr.length === 1) { out.push(arr[0]); continue; }
    const [matName, recv, track] = key.split("|");
    const mat = arr[0].material;
    const mesh = Mesh.MergeMeshes(arr, true, true, undefined, false, false);
    mesh.name = `village-${matName.replace("matVillage", "").toLowerCase()}${recv === "1" ? "-recv" : ""}${track === "1" ? "-track" : ""}`;
    mesh.material = mat;
    mesh.isPickable = false;
    if (track === "1") mesh.metadata = { track: true };
    if (recv === "1") shadowReceiver(mesh);
    mesh.computeWorldMatrix(true);
    mesh.freezeWorldMatrix();
    out.push(mesh);
  }
  return out;
}

// area = assembleArea(...) output. Returns { meshes, materials, tris, dispose() }.
export function buildGreybox(scene, area) {
  const build = newGeo();
  const top = hex(COLORS.snowTop);
  const bAngle = area.areaBounds.angle, R = area.areaBounds.radius;

  // -- everything that has collision, from the pieces --
  for (const p of area.pieces) {
    if (p.type === "disc") continue; // the ground disc is terrain; the well and the small props are drawn by props.js (T88)
    const spec = { x: p.x, y: p.y, z: p.z, w: p.w, h: p.h, d: p.d, yaw: p.yaw };
    switch (p.tag) {
      case "hall": break; // T85: drawn as the clock-tower hall model below (collision stays these oboxes)
      case "house": break; // T83: drawn as the log cabins below (collision stays this obox)
      case "step": break; // T85: the hall's stair is part of the hall model
      case "hearth": case "arch-post": case "pass-floor": break; // T88: drawn by props.js (T100: pass-floor = the invisible ground under the gate)
      case "deck": case "clearing": case "bridge-rail": break; // T89: the arched bridge is drawn by bridgeGeo.js; the clearing is the terrain (collision only)
      case "gate-door": case "gate-pillar": case "gate-lintel": break; // T88: the gate arch is drawn by props.js (the boxes stay as collision)
      default: addBox(build, spec, hex(COLORS.gate), top);
    }
  }

  // -- T87: the palisade (pointed stake clusters, stone sections, snowdrifts), visual only; open at the bridge and at the north gate --
  const pal = palisadeGeometry({ R, bridgeAngle: bAngle, gateAngle: area.areaBounds.gateAngle });
  for (const key of ["positions", "normals", "colors"]) for (const v of pal.opaque[key]) build[key].push(v);
  { const k0 = build.positions.length / 3 - pal.opaque.positions.length / 3; for (const i of pal.opaque.indices) build.indices.push(i + k0); }

  // -- T89: the arched plank bridge (planks, stringers, posts, rails; snow on the rails and posts) merged into the same two meshes --
  const bg = area.bridge, pools = areaGlowPools(area); // T91: warm light pools (lamps, hall door, hearth, bridge arch)
  const bridge = bridgeGeometry({ angle: bAngle, tNear: R, ...bg, pools, splitWood: true }); // T93: planks, stringers, posts, rails -> the wood buffer
  for (const [src, dst] of [[bridge.opaque, build], [bridge.snow, pal.snow]]) {
    const k0 = dst.positions.length / 3;
    for (const key of ["positions", "normals", "colors"]) for (const v of src[key]) dst[key].push(v);
    for (const i of src.indices) dst.indices.push(i + k0);
  }

  // T83: the shared village materials; T86: the greybox pieces draw with the opaque one (no extra materials)
  const vm = createVillageMaterials(scene);
  const meshes = [meshOf(scene, "village-build", build, vm.opaque), meshOf(scene, "village-palisade-snow", pal.snow, vm.snow, false)];
  // T83: the five log cabins (variants a-e = the house ids), merged into one mesh per shared material; made once, before warmShaders
  const houses = buildHouses(scene, vm, area.buildings.filter((b) => b.kind === "house").map((b) => ({ variant: b.id, x: b.x, z: b.z, yaw: b.yaw, w: b.w, d: b.d })));
  const hallB = area.buildings.find((b) => b.kind === "hall");
  const hall = hallB && hallB.model ? buildHall(scene, vm, hallB.model) : { meshes: [] };
  const env = buildEnvironment(scene, vm, { bridgeAngle: bAngle, gateAngle: area.areaBounds.gateAngle, clearing: area.clearing, pools }); // T89: clearing = the walkable snow clearing (bridge frame); T86: snowfield + river + bluffs + mountains + sky dome (one sky material)
  const props = buildProps(scene, vm, area); // T88: arches, well, hearth, lamps, barrels, benches, firewood, signpost, snowmen + ground paths
  // T91 pass 2: no village shadows (the shadow-map smudges on the snow were dropped; Mikoy keeps her blob shadow and her own caster)
  // T92: the sun gets a cool specular (#88B8E0) for the river glint; only the water material has a specular colour in the village. Restored on dispose.
  const sun = scene.getLightByName("sun"), sunSpec = sun ? sun.specular.clone() : null;
  if (sun) sun.specular = Color3.FromHexString("#88B8E0");
  // T93: ONE painted-wood mesh (matVillageWood): palisade stakes + rails, bridge timber, both arches' timber, the clearing's rail fences
  const wood = newGeo();
  for (const src of [pal.wood, bridge.wood, props.wood, env.wood]) {
    const k0 = wood.positions.length / 3;
    for (const key of ["positions", "normals", "colors"]) for (const v of src[key]) wood[key].push(v);
    for (const i of src.indices) wood.indices.push(i + k0);
  }
  wood.uvs = woodUVs(wood);
  const woodMesh = meshOf(scene, "village-wood", wood, vm.wood);
  const gateDoors = buildGateDoors(scene, vm.wood, area); // T100: two separate leaves (the wood material above, no new material)
  const snowfall = buildSnowfall(scene); // T93: its material is made here, before warmShaders
  const woodTex = vm.wood.diffuseTexture;
  const mats = [vm.opaque, vm.snow, vm.emissive, vm.wood, ...env.materials, snowfall.material];
  meshes.push(woodMesh, ...houses.meshes, ...hall.meshes, ...props.meshes, ...env.meshes, ...snowfall.meshes);
  const merged = mergeByMaterial(scene, meshes); // T96: fewer draw calls (the villagers need them)
  const tris = merged.reduce((n, m) => n + m.getTotalIndices() / 3, 0) + gateDoors.tris;
  return {
    meshes: merged, materials: mats, tris, env, props,
    dispose() { if (sun && sunSpec) sun.specular = sunSpec; snowfall.dispose(); gateDoors.dispose(); merged.forEach((m) => m.dispose()); mats.forEach((m) => m.dispose()); if (woodTex) woodTex.dispose(); },
  };
}

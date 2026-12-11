// T108: Babylon side of the Snow Mountain biomes (plan and geometry: decorSnowPlan.js, pure). Built per ~120 m cell near Mikoy and
// dropped when she is far (the same idea as the forest decor), four meshes a cell: opaque (pines, reeds), snow (snow banks, caps, drifts),
// painted rock and painted wood (T114: a fifth, the cave's glowing crystals, only in the cave cells). No collision, not pickable, no shadows.
// Render rules (T48 / T49): the materials are made ONCE here (never cloned), each with the light plugin at creation, and one hidden
// sample mesh per material is registered with warmSample() so warmShaders compiles them before play. The village materials (opaque,
// snow, painted wood) are reused through createVillageMaterials; the painted rock material is new (rockTex.js).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { seeThrough, warmSample, iceMaterial, shadowReceiver } from "./pieces.js";
import { createVillageMaterials } from "./village/houses.js";
import { buildPaintedRock, buildIceSheet } from "./village/rockTex.js";
import { snowDecorPlan, buildCell, CELL, moonGeometry } from "./decorSnowPlan.js";
import { createSnowGround } from "./snowGround.js"; // T115: the solid ground, the valley and the horizon mountains

const BUILD_R = 150, KEEP_R = 230; // metres from Mikoy: build inside, drop outside
const LAKE_R = 380; // T110: the frozen lake alone (plate + far shore, a few triangles) is built this far, so the cliff top looks down on it

function meshOf(scene, name, g, mat, uvs = true) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (uvs && g.uvs) vd.uvs = g.uvs;
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.checkCollisions = false;
  m.freezeWorldMatrix();
  return m;
}

export function createSnowDecor(scene, { rail, pieces, checkpoints, crystals = [], seed = 5 }) {
  const plan = snowDecorPlan({ pieces, rail, checkpoints, seed });
  const vm = createVillageMaterials(scene);
  const img = buildPaintedRock(256);
  const tex = RawTexture.CreateRGBATexture(img.data, img.size, img.size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "snowRockTex"; tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
  const rockMat = new StandardMaterial("matSnowRock", scene);
  rockMat.diffuseColor = Color3.White(); rockMat.emissiveColor = new Color3(0.4, 0.4, 0.44); rockMat.specularColor = Color3.Black();
  rockMat.diffuseTexture = tex;
  seeThrough(rockMat);
  // T109: the frozen lake (the ice sheet tiles over the plate) and the ice lane material (pieces.js, made here so it exists before the shader warm-up)
  const sheet = buildIceSheet(), sheetTex = RawTexture.CreateRGBATexture(sheet.data, sheet.size, sheet.size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  sheetTex.name = "snowIceSheet"; sheetTex.wrapU = sheetTex.wrapV = Texture.WRAP_ADDRESSMODE; sheetTex.anisotropicFilteringLevel = 4;
  const lakeMat = new StandardMaterial("matSnowLake", scene);
  lakeMat.diffuseColor = Color3.White(); lakeMat.emissiveColor = new Color3(0.44, 0.46, 0.5); lakeMat.diffuseTexture = sheetTex;
  lakeMat.specularColor = new Color3(0.9, 0.95, 1); lakeMat.specularPower = 24;
  seeThrough(lakeMat);
  const laneMat = iceMaterial(scene);
  const sun = scene.getLightByName("sun"), sunSpec = sun ? sun.specular.clone() : null;
  if (sun) sun.specular = Color3.FromHexString("#B8D4F5"); // a cool sheen on the ice (only the ice materials and the gems have a specular colour); restored on dispose
  // T114: the cave's crystal clusters: white emissive, so their vertex colours show as they are (same recipe as matCrystal in world/crystals.js)
  const glowMat = new StandardMaterial("matCaveGlow", scene);
  glowMat.diffuseColor = new Color3(0.3, 0.3, 0.32); glowMat.emissiveColor = new Color3(1, 1, 1);
  glowMat.specularColor = new Color3(0.9, 0.95, 1); glowMat.specularPower = 48;
  seeThrough(glowMat);
  const mats = { opaque: vm.opaque, snow: vm.snow, rock: rockMat, wood: vm.wood, lake: lakeMat, glow: glowMat };
  // one hidden triangle per material so the shader warm-up compiles all four (cells far away are not built yet)
  const tinyBuf = () => ({ positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], indices: [0, 1, 2], uvs: [0, 0, 1, 0, 0, 1] });
  for (const k of Object.keys(mats)) { const m = meshOf(scene, `snow-decor-warm-${k}`, tinyBuf(), mats[k]); m.setEnabled(false); warmSample(m); }
  const laneWarm = meshOf(scene, "snow-decor-warm-lane", tinyBuf(), laneMat); // the trail-shaped ice ribbon parts (chunks) compile this variant
  laneWarm.setEnabled(false); shadowReceiver(laneWarm); warmSample(laneWarm);
  // T115: the solid mountain under the paths (2 meshes: snow + painted rock), the valley haze and the far mountain ring (1 mesh, own unlit material): all shared materials but matSnowFar
  const ground = createSnowGround(scene, { rail, pieces, checkpoints, crystals, snowMat: vm.snow, rockMat });
  // T127: the big moon over the summit lake (the Ice Wolf trial): ONE small mesh on the backdrop's unlit, fog-free material (matSnowFar: no new
  // shader), a cream disc with soft grey patches and a pale halo ring, facing the lake. Only when the stage has the summit lake.
  const moon = plan.summit ? meshOf(scene, "snow-summit-moon", moonGeometry(plan.summit), ground.material, false) : null;
  const built = new Map(); // cell key -> { meshes, tris }
  const stats = { tris: 0 };
  const lakeKeys = [...plan.cells].filter(([, c]) => c.lake.length).map(([k]) => k);
  const builtLake = new Map(); // T110: cell key -> meshes of the lake-only build
  function ensure(key) {
    if (built.has(key)) return;
    if (builtLake.has(key)) { builtLake.get(key).forEach((m) => m.dispose()); builtLake.delete(key); }
    const cell = plan.cells.get(key);
    if (!cell) { built.set(key, { meshes: [], tris: 0 }); return; }
    const g = buildCell(cell, { groundAt: ground.groundAt, surfaceAt: plan.surfaceAt }), meshes = []; // T121: surfaceAt: the decor items fit into the banks under them
    for (const k of ["opaque", "snow", "rock", "wood", "lake", "glow"]) if (g[k].indices.length) meshes.push(meshOf(scene, `snow-decor-${key}-${k}`, g[k], mats[k], k === "rock" || k === "wood" || k === "lake"));
    if (g.summitIce && g.summitIce.indices.length) { const m = meshOf(scene, `snow-decor-${key}-summit-ice`, g.summitIce, laneMat); shadowReceiver(m); meshes.push(m); } // T127: the summit lake's ice (the ice lane material + shadows: the variant laneWarm compiles)
    built.set(key, { meshes, tris: g.tris });
  }
  function update(x, z) {
    ground.update(x, z);
    const c0x = Math.floor((x - BUILD_R) / CELL), c1x = Math.floor((x + BUILD_R) / CELL), c0z = Math.floor((z - BUILD_R) / CELL), c1z = Math.floor((z + BUILD_R) / CELL);
    for (let i = c0x; i <= c1x; i++) for (let j = c0z; j <= c1z; j++) ensure(`${i},${j}`);
    for (const [key, b] of built) {
      const [i, j] = key.split(",").map(Number);
      const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
      if (Math.max(Math.abs(cx - x), Math.abs(cz - z)) > KEEP_R + CELL / 2) { b.meshes.forEach((m) => m.dispose()); built.delete(key); }
    }
    for (const key of lakeKeys) { // far lake cells (lake only)
      const [i, j] = key.split(",").map(Number), d = Math.max(Math.abs((i + 0.5) * CELL - x), Math.abs((j + 0.5) * CELL - z));
      if (built.has(key)) continue;
      if (d <= LAKE_R && !builtLake.has(key)) {
        const g = buildCell(plan.cells.get(key), { lakeOnly: true }), meshes = [];
        for (const k of ["snow", "lake"]) if (g[k].indices.length) meshes.push(meshOf(scene, `snow-decor-${key}-far-${k}`, g[k], mats[k], k === "lake"));
        builtLake.set(key, meshes);
      } else if (d > LAKE_R + CELL && builtLake.has(key)) { builtLake.get(key).forEach((m) => m.dispose()); builtLake.delete(key); }
    }
    stats.tris = [...built.values()].reduce((n, b) => n + b.tris, 0);
  }
  return {
    shade: null,
    plan,
    ground,
    groundAt: ground.groundAt,
    update,
    moon,
    counts: () => ({ cells: built.size, triangles: stats.tris + ground.tris(), ground: ground.tris(), billboards: 0, meshes: [...built.values()].reduce((n, b) => n + b.meshes.length, 0) }),
    dispose() {
      if (moon) moon.dispose();
      ground.dispose();
      for (const b of built.values()) b.meshes.forEach((m) => m.dispose());
      built.clear();
      for (const ms of builtLake.values()) ms.forEach((m) => m.dispose());
      builtLake.clear();
      for (const m of scene.meshes.filter((q) => q.name.startsWith("snow-decor-warm-"))) m.dispose();
      rockMat.dispose(); tex.dispose(); lakeMat.dispose(); sheetTex.dispose(); glowMat.dispose();
      if (sun && sunSpec) sun.specular = sunSpec;
      if (vm.wood.diffuseTexture) vm.wood.diffuseTexture.dispose();
      [vm.opaque, vm.snow, vm.wood, vm.emissive].forEach((m) => m.dispose());
    },
  };
}


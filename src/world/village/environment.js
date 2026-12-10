// T86: Babylon side of the village surroundings (geometry: terrainGeo.js, pure): the snowfield with the river carved in, the water,
// the rock bluffs, the mountain ring and the sky dome.
// Render rules (T48 / T49): the terrain, water, rock and snow caps use the shared village materials (houses.js
// createVillageMaterials: opaque + snow), so only ONE new material exists, the unlit sky (made here with the light plugin at
// creation, never cloned). Everything is built before warmShaders. Draw calls: terrain, rock, snow caps, river (T92: own material), sky = 5; T87: the pines add 2 (opaque, snow).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough } from "../pieces.js";
import { allPinesGeometry } from "./treeGeo.js"; // T87: the snow pines
import { groundGeometry } from "./groundGeo.js"; // T90: river boulders, clearing boulders / fences / tufts
import { riverGeometry, terrainGeometry, cliffGeometry, mountainGeometry, skyGeometry } from "./terrainGeo.js";

function merge(parts) {
  const out = { positions: [], normals: [], colors: [], indices: [] };
  for (const p of parts) {
    const k0 = out.positions.length / 3;
    for (const key of ["positions", "normals", "colors"]) for (let i = 0; i < p[key].length; i++) out[key].push(p[key][i]);
    for (let i = 0; i < p.indices.length; i++) out.indices.push(p.indices[i] + k0);
  }
  return out;
}

function meshOf(scene, name, g, mat, { track = false } = {}) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  if (track) mesh.metadata = { track: true }; // Mikoy's blob-shadow ray hits the ground (the fixed camera does not use rays)
  return mesh;
}

// mats = createVillageMaterials(scene) output. Returns { meshes, materials: [sky], tris, geo, dispose() }.
export function buildEnvironment(scene, mats, { bridgeAngle = Math.PI, gateAngle = 0, clearing = null, pools = [] } = {}) {
  const terrain = terrainGeometry({ pools }), river = riverGeometry(), cliffs = cliffGeometry(), peaks = mountainGeometry(), sky = skyGeometry();
  const ground2 = groundGeometry({ bridgeAngle, clearing });
  const pines = allPinesGeometry({ bridgeAngle, gateAngle, clearing }); // T87: every pine merged: needles + trunks (opaque) and snow caps (snow); T89: + the ring of pines and the snowdrifts round the bridge clearing
  const meshes = [];

  const skyMat = new StandardMaterial("matVillageSky", scene);
  skyMat.diffuseColor = Color3.Black();
  skyMat.emissiveColor = Color3.White(); // the vertex colours show as they are (emissive is multiplied by them)
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyMat.fogEnabled = false; // the sky is the colour the fog fades to
  skyMat.backFaceCulling = false;
  seeThrough(skyMat); // the light plugin at creation (never cloned)

  // T92: the river has its own material (the only one with a specular glint, #88B8E0 / 32), made once with the light plugin, before warmShaders
  const waterMat = new StandardMaterial("matVillageWater", scene);
  waterMat.diffuseColor = Color3.White();
  waterMat.emissiveColor = new Color3(0.3, 0.32, 0.38); // darker than the snow: the river is never the brightest thing in the dusk frame
  waterMat.specularColor = Color3.FromHexString("#88B8E0");
  waterMat.specularPower = 32;
  seeThrough(waterMat);

  const ground = meshOf(scene, "village-terrain", terrain.snow, mats.snow, { track: true });
  const rockMesh = meshOf(scene, "village-env-rock", merge([cliffs.opaque, peaks.opaque, ground2.rock]), mats.opaque);
  const snowMesh = meshOf(scene, "village-env-snow", merge([cliffs.snow, peaks.snow, ground2.snow]), mats.snow);
  const riverMesh = meshOf(scene, "village-river", river.opaque, waterMat);
  const skyMesh = meshOf(scene, "village-sky", sky.sky, skyMat);
  skyMesh.infiniteDistance = true; // the dome follows the camera, so it never clips and the horizon never moves
  skyMesh.alwaysSelectAsActiveMesh = true;
  skyMesh.applyFog = false;
  const pineMesh = meshOf(scene, "village-pines", pines.opaque, mats.opaque);
  const pineSnow = meshOf(scene, "village-pines-snow", pines.snow, mats.snow);
  for (const m of [ground, rockMesh, snowMesh, pineMesh, pineSnow, riverMesh]) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
  meshes.push(ground, rockMesh, snowMesh, riverMesh, pineMesh, pineSnow, skyMesh);

  const tris = terrain.tris + river.tris + cliffs.tris + peaks.tris + sky.tris + pines.tris + ground2.tris;
  return {
    meshes, materials: [skyMat, waterMat], tris, wood: ground2.wood, // T93: the rail fences' timber, merged into the village-wood mesh by greybox.js

    geo: { terrain: terrain.tris, river: river.tris, cliffs: cliffs.tris, mountains: peaks.tris, ground: ground2.tris, sky: sky.tris, pines: pines.tris, pineCount: pines.count },
    dispose() { meshes.forEach((m) => m.dispose()); skyMat.dispose(); waterMat.dispose(); },
  };
}

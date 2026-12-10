// T83: Babylon side of the alpine log cabins (geometry: houseGeo.js, pure).
// Render rules (T48 / T49): the THREE village materials are made once per stage build (createVillageMaterials), each with the
// light plugin (seeThrough) at creation, never cloned, and every mesh exists before warmShaders. The window glow is an emissive
// colour on a LIT material (never unlit).
//   matVillageOpaque   vertex-coloured logs, stone, chimney, rafters, door and frames
//   matVillageSnow     vertex-coloured roof snow cap and chimney snow
//   matVillageEmissive warm amber window panes
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { seeThrough, shadowReceiver } from "../pieces.js";
import { houseGeometry } from "./houseGeo.js";
import { buildPaintedWood } from "./woodTex.js"; // T93

// T92: the cabin / hall roof snow is modelled white (#F4F9FF); at dusk it is dusk blue-white (#B8CBE6 lit), so its vertex colours are scaled by
// #B8CBE6 / #F4F9FF when a mesh is built (the geometry and its tests stay as they were).
export const DUSK_SNOW = [0.75, 0.82, 0.9];
export const duskSnow = (colors) => { const o = new Array(colors.length); for (let i = 0; i < colors.length; i += 4) { o[i] = colors[i] * DUSK_SNOW[0]; o[i + 1] = colors[i + 1] * DUSK_SNOW[1]; o[i + 2] = colors[i + 2] * DUSK_SNOW[2]; o[i + 3] = colors[i + 3]; } return o; };

// T93: matVillageWood = the opaque look (white diffuse, same emissive) with the painted wood texture as a multiplier on the vertex colours.
// The texture is generated in code (woodTex.js), 256 x 256, tileable; the material is made once with the light plugin and never cloned.
function makeWood(scene, make) {
  const img = buildPaintedWood(256);
  const tex = RawTexture.CreateRGBATexture(img.data, img.size, img.size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "villageWoodTex";
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const m = make("matVillageWood", Color3.White(), new Color3(0.4, 0.4, 0.44));
  m.diffuseTexture = tex;
  return m;
}

export function createVillageMaterials(scene) {
  const make = (name, diffuse, emissive) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = diffuse;
    m.emissiveColor = emissive;
    m.specularColor = Color3.Black();
    seeThrough(m); // the light plugin at creation (never cloned)
    return m;
  };
  return {
    opaque: make("matVillageOpaque", Color3.White(), new Color3(0.4, 0.4, 0.44)),
    snow: make("matVillageSnow", Color3.White(), new Color3(0.44, 0.47, 0.55)),
    wood: makeWood(scene, make),
    emissive: make("matVillageEmissive", new Color3(0.25, 0.2, 0.1), new Color3(1.6, 1.05, 0.38)), // T91: #FFB340 glow, brighter than 1 so the dusk windows, lanterns and embers burn (vertex colours dim it)
  };
}

// placements: [{ variant, x, z, yaw, w?, d? }] (yaw = Babylon rotation.y, the door faces (sin yaw, cos yaw)). All houses are merged
// into one mesh per material (world positions baked in), so five houses are three draw calls. With `parent` (dev viewer) the
// meshes hang on that node and keep the model frame (placements: one entry, x = z = yaw = 0). Returns { meshes, tris, houses }.
export function buildHouses(scene, mats, placements, { parent = null, name = "village-houses", freeze = true } = {}) {
  const acc = { opaque: newAcc(), snow: newAcc(), emissive: newAcc() };
  let tris = 0;
  const houses = [];
  for (const pl of placements) {
    const g = houseGeometry({ variant: pl.variant, w: pl.w, d: pl.d, wallH: pl.wallH, roofH: pl.roofH, seed: pl.seed });
    const c = Math.cos(pl.yaw || 0), s = Math.sin(pl.yaw || 0), ox = pl.x || 0, oz = pl.z || 0;
    for (const key of ["opaque", "snow", "emissive"]) {
      const m = g[key], a = acc[key], k0 = a.positions.length / 3;
      for (let i = 0; i < m.positions.length; i += 3) {
        const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
        a.positions.push(ox + x * c + z * s, y, oz - x * s + z * c); // Babylon rotation.y
        const nx = m.normals[i], nz = m.normals[i + 2];
        a.normals.push(nx * c + nz * s, m.normals[i + 1], -nx * s + nz * c);
      }
      const cols = key === "snow" ? duskSnow(m.colors) : m.colors;
      for (let i = 0; i < cols.length; i++) a.colors.push(cols[i]);
      for (let i = 0; i < m.indices.length; i++) a.indices.push(m.indices[i] + k0);
    }
    tris += g.tris;
    houses.push({ variant: g.variant, bounds: g.bounds, tris: g.tris });
  }
  const meshes = [];
  for (const [key, matKey, receive, track] of [["opaque", "opaque", true, true], ["snow", "snow", false, true], ["emissive", "emissive", false, false]]) {
    const a = acc[key];
    if (!a.indices.length) continue;
    const mesh = new Mesh(`${name}-${key}`, scene);
    const vd = new VertexData();
    vd.positions = a.positions; vd.normals = a.normals; vd.colors = a.colors; vd.indices = a.indices;
    vd.applyToMesh(mesh);
    mesh.material = mats[matKey];
    if (track) mesh.metadata = { track: true }; // Mikoy's blob shadow ray / the camera hit it
    if (parent) mesh.parent = parent;
    if (receive) shadowReceiver(mesh);
    if (freeze) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
    meshes.push(mesh);
  }
  return { meshes, tris, houses };
}
const newAcc = () => ({ positions: [], normals: [], colors: [], indices: [] });

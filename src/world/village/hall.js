// T85: Babylon side of the clock-tower town hall (geometry: hallGeo.js, pure). Uses the THREE shared village materials of
// houses.js (createVillageMaterials: made once per stage build, light plugin at creation, never cloned), so it adds no material
// and no shader; every mesh exists before warmShaders. The hall is three meshes (opaque / snow / emissive), world position baked in.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { shadowReceiver } from "../pieces.js";
import { duskSnow } from "./houses.js"; // T92
import { hallGeometry } from "./hallGeo.js";

// placement: { x, z, yaw } (yaw = Babylon rotation.y: the entrance faces (sin yaw, cos yaw)). With `parent` (dev viewer) the meshes
// hang on that node and keep the model frame. Returns { meshes, tris, geo }.
export function buildHall(scene, mats, placement, { parent = null, name = "village-hall", freeze = true } = {}) {
  const g = hallGeometry();
  const yaw = placement.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), ox = placement.x || 0, oz = placement.z || 0;
  const meshes = [];
  for (const [key, receive, track] of [["opaque", true, true], ["snow", false, true], ["emissive", false, false]]) {
    const m = g[key];
    const pos = [], nor = [];
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
      pos.push(ox + x * c + z * s, y, oz - x * s + z * c); // Babylon rotation.y
      const nx = m.normals[i], nz = m.normals[i + 2];
      nor.push(nx * c + nz * s, m.normals[i + 1], -nx * s + nz * c);
    }
    const mesh = new Mesh(`${name}-${key}`, scene);
    const vd = new VertexData();
    vd.positions = pos; vd.normals = nor; vd.colors = key === "snow" ? duskSnow(m.colors) : m.colors; vd.indices = m.indices; // T92: dusk blue-white roof snow
    vd.applyToMesh(mesh);
    mesh.material = mats[key];
    if (track) mesh.metadata = { track: true }; // Mikoy's blob shadow ray / the camera hit it
    if (parent) mesh.parent = parent;
    if (receive) shadowReceiver(mesh);
    if (freeze) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
    meshes.push(mesh);
  }
  return { meshes, tris: g.tris, geo: g };
}

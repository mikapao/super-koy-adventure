// T88: Babylon side of the village props, arches and ground paths (geometry: propsGeo.js, pure). Uses the THREE shared village
// materials of houses.js (made once, light plugin at creation, never cloned), so it adds no material and no shader; every mesh
// exists before warmShaders. Three meshes: opaque (wood, stone, iron), snow (snow caps + the trodden paths), emissive (lanterns, embers).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { shadowReceiver } from "../pieces.js";
import { areaPropsWithCave as areaPropsGeometry } from "./caveGeo.js"; // T107: the props + the cave and its path
import { areaGlowPools } from "./glow.js";

function meshOf(scene, name, g, mat, { receive, track }) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  if (track) mesh.metadata = { track: true };
  if (receive) shadowReceiver(mesh);
  mesh.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();
  return mesh;
}
const join = (a, b) => { // append buffer b to a copy of a
  const k0 = a.positions.length / 3;
  return { positions: a.positions.concat(b.positions), normals: a.normals.concat(b.normals), colors: a.colors.concat(b.colors), indices: a.indices.concat(b.indices.map((i) => i + k0)) };
};

// area = assembleArea(...) output; mats = createVillageMaterials(scene). Returns { meshes, tris, geo, wood } (wood = a buffer, not a mesh).
export function buildProps(scene, mats, area) {
  const geo = areaPropsGeometry(area, { pools: areaGlowPools(area) }); // T91: the lamp pools tint the paths
  const meshes = [
    meshOf(scene, "village-props-opaque", geo.props.opaque, mats.opaque, { receive: false, track: false }),
    meshOf(scene, "village-props-snow", join(geo.props.snow, geo.paths.snow), mats.snow, { receive: false, track: false }),
    meshOf(scene, "village-props-emissive", geo.props.emissive, mats.emissive, { receive: false, track: false }),
  ];
  return { meshes, tris: geo.tris, geo, wood: geo.props.wood }; // T93: the arch timber (geo.props.wood) is merged into the one village-wood mesh by greybox.js
}

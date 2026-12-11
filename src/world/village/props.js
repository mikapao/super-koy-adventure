// T88: Babylon side of the village props, arches and ground paths (geometry: propsGeo.js, pure). Uses the THREE shared village
// materials of houses.js (made once, light plugin at creation, never cloned), so it adds no material and no shader; every mesh
// exists before warmShaders. Four meshes: opaque (wood, stone, iron), snow (snow caps), paths (the trodden paths, T126: hit by Mikoy's blob-shadow ray), emissive (lanterns, embers).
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

// area = assembleArea(...) output; mats = createVillageMaterials(scene). Returns { meshes, tris, geo, wood } (wood = a buffer, not a mesh).
export function buildProps(scene, mats, area) {
  const geo = areaPropsGeometry(area, { pools: areaGlowPools(area) }); // T91: the lamp pools tint the paths
  const meshes = [
    meshOf(scene, "village-props-opaque", geo.props.opaque, mats.opaque, { receive: false, track: false }),
    meshOf(scene, "village-props-snow", geo.props.snow, mats.snow, { receive: false, track: false }),
    // T126: the trodden paths sit 0.03-0.07 m above the snowfield; Mikoy's blob-shadow ray must hit them (track), else her disc
    // (0.03 above the snowfield) is drawn under the path. Same material + flags as the snowfield, so greybox.js merges them (no new draw call).
    meshOf(scene, "village-paths", geo.paths.snow, mats.snow, { receive: false, track: true }),
    meshOf(scene, "village-props-emissive", geo.props.emissive, mats.emissive, { receive: false, track: false }),
  ];
  return { meshes, tris: geo.tris, geo, wood: geo.props.wood }; // T93: the arch timber (geo.props.wood) is merged into the one village-wood mesh by greybox.js
}

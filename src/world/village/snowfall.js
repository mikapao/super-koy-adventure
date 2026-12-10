// T93: Babylon side of the village snowfall (geometry and wrap maths: snowGeo.js, pure). Two static flake meshes (one material,
// unlit, fogged, made once with the light plugin before warmShaders) that follow the camera and scroll down each frame; no
// per-flake CPU work. Graphics Low draws only the first mesh (half the flakes). Not pickable, no collision. Disposed with the stage.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough, LIGHT_FX } from "../pieces.js";
import { snowMeshData, snowOffset } from "./snowGeo.js";

export function buildSnowfall(scene) {
  const mat = new StandardMaterial("matVillageSnowfall", scene);
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.White(); // the vertex colours show as they are
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  seeThrough(mat); // the light plugin at creation (never cloned)
  const meshes = [0, 1].map((part) => {
    const g = snowMeshData(part), mesh = new Mesh(`village-snowfall-${part}`, scene), vd = new VertexData();
    vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    mesh.alwaysSelectAsActiveMesh = true; // the box follows the camera; never culled by its own bounds
    mesh.doNotSyncBoundingInfo = true;
    mesh.tris = g.tris;
    return mesh;
  });
  let t = 0;
  const place = () => {
    const cam = scene.activeCamera;
    if (!cam) return;
    t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    const f = cam.getForwardRay ? cam.getForwardRay(1).direction : { x: 0, z: 1 };
    const o = snowOffset(t, { x: cam.position.x, y: cam.position.y, z: cam.position.z, heading: Math.atan2(f.x, f.z) });
    for (const m of meshes) m.position.set(o.x, o.y, o.z);
    meshes[1].setEnabled(!!LIGHT_FX.on); // Graphics Low: half the flakes
  };
  place();
  for (const m of meshes) m.computeWorldMatrix(true);
  const obs = scene.onBeforeRenderObservable.add(place);
  return {
    meshes, material: mat,
    tris: meshes.reduce((n, m) => n + m.tris, 0),
    dispose() { scene.onBeforeRenderObservable.remove(obs); meshes.forEach((m) => m.dispose()); mat.dispose(); },
  };
}

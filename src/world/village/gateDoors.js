// T100: the north gate's two door leaves as separate meshes (so they can swing open). Geometry: propsGeo.js gateDoorLeaf (pure). They use the
// shared painted-wood material of the village (made once in houses.js, never cloned) and are built with the rest of the village, before
// warmShaders, so nothing compiles when the gate opens. Each leaf hangs on a pivot node at its hinge; setGateDoors(scene, t) swings both
// outward (t = 0 closed .. 1 open). Nodes are named gate-doors (the root, turned to the gate's angle), gate-door-L and gate-door-R.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { gateDoorLeaf, GATE_HINGE } from "./propsGeo.js";
import { woodUVs } from "./woodTex.js";

export const GATE_SWING = (105 * Math.PI) / 180; // how far each leaf turns outward when fully open

// mat = the village wood material; area = assembleArea output. Returns { meshes, nodes, tris, dispose() }.
export function buildGateDoors(scene, mat, area) {
  const R = area.areaBounds.radius;
  const root = new TransformNode("gate-doors", scene);
  root.rotation.y = area.areaBounds.gateAngle;
  const meshes = [], nodes = [root];
  let tris = 0;
  for (const [name, sx] of [["gate-door-L", -1], ["gate-door-R", 1]]) {
    const pivot = new TransformNode(name, scene);
    pivot.parent = root;
    pivot.position.set(sx * GATE_HINGE, 0, R + 0.3);
    nodes.push(pivot);
    const g = gateDoorLeaf(sx);
    const mesh = new Mesh(`${name}-leaf`, scene);
    const vd = new VertexData();
    vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices; vd.uvs = woodUVs(g);
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.parent = pivot;
    meshes.push(mesh);
    tris += g.indices.length / 3;
  }
  return {
    meshes, nodes, tris,
    dispose() { meshes.forEach((m) => m.dispose()); nodes.slice().reverse().forEach((n) => n.dispose()); },
  };
}

// t 0..1: the swing of both leaves (a no-op when the village has no gate doors, e.g. another stage).
export function setGateDoors(scene, t) {
  const a = Math.max(0, Math.min(1, t)), ease = a * a * (3 - 2 * a);
  for (const [name, sx] of [["gate-door-L", -1], ["gate-door-R", 1]]) {
    const n = scene.getTransformNodeByName(name);
    if (n) n.rotation.y = sx * GATE_SWING * ease;
  }
}

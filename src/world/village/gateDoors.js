// T100: the north gate's two door leaves (swing open; T101 pass 2: one mesh, vertices re-turned on each swing step). Geometry: propsGeo.js gateDoorLeaf (pure). They use the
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
  // T101 pass 2: both leaves are ONE mesh (one draw call fewer). The pivot nodes stay as the swing state (rotation.y); the mesh's vertices are
  // baked in world space and re-turned about each hinge whenever the swing changes (setGateDoors), normals too.
  const R = area.areaBounds.radius, ga = area.areaBounds.gateAngle;
  const root = new TransformNode("gate-doors", scene);
  root.rotation.y = ga;
  const nodes = [root];
  const leaves = [], pos = [], nor = [], col = [], idx = [], uv = [];
  let tris = 0;
  for (const [name, sx] of [["gate-door-L", -1], ["gate-door-R", 1]]) {
    const pivot = new TransformNode(name, scene);
    pivot.parent = root;
    pivot.position.set(sx * GATE_HINGE, 0, R + 0.3);
    nodes.push(pivot);
    const g = gateDoorLeaf(sx), k0 = pos.length / 3;
    const c = Math.cos(ga), s = Math.sin(ga);
    leaves.push({ sx, from: k0, to: k0 + g.positions.length / 3, local: g, hx: sx * GATE_HINGE * c + (R + 0.3) * s, hz: -sx * GATE_HINGE * s + (R + 0.3) * c });
    for (const v of g.positions) pos.push(v); for (const v of g.normals) nor.push(v); for (const v of g.colors) col.push(v);
    for (const v of woodUVs(g)) uv.push(v);
    for (const i of g.indices) idx.push(i + k0);
    tris += g.indices.length / 3;
  }
  const mesh = new Mesh("gate-door-leaves", scene), vd = new VertexData();
  vd.positions = pos.slice(); vd.normals = nor.slice(); vd.colors = col; vd.indices = idx; vd.uvs = uv;
  vd.applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const P = Float32Array.from(pos), N = Float32Array.from(nor);
  root.metadata = {
    // angle: signed swing (radians) of each leaf: [left, right]
    swing(angles) {
      leaves.forEach((lf, i) => {
        const a = ga + angles[i], c = Math.cos(a), s = Math.sin(a);
        for (let v = lf.from; v < lf.to; v++) {
          const lx = lf.local.positions[(v - lf.from) * 3], ly = lf.local.positions[(v - lf.from) * 3 + 1], lz = lf.local.positions[(v - lf.from) * 3 + 2];
          P[v * 3] = lf.hx + lx * c + lz * s; P[v * 3 + 1] = ly; P[v * 3 + 2] = lf.hz - lx * s + lz * c;
          const nx = lf.local.normals[(v - lf.from) * 3], nz = lf.local.normals[(v - lf.from) * 3 + 2];
          N[v * 3] = nx * c + nz * s; N[v * 3 + 1] = lf.local.normals[(v - lf.from) * 3 + 1]; N[v * 3 + 2] = -nx * s + nz * c;
        }
      });
      mesh.updateVerticesData("position", P);
      mesh.updateVerticesData("normal", N);
    },
  };
  root.metadata.swing([0, 0]);
  const meshes = [mesh];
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
  const root = scene.getTransformNodeByName("gate-doors");
  if (root && root.metadata && root.metadata.swing) root.metadata.swing([-GATE_SWING * ease, GATE_SWING * ease]);
}

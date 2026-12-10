// T101: the woodcutter quest's trees and wood bundles. One mesh (1 draw call; T101 pass 2), both on the shared village opaque material (made once in
// houses.js, vertex colours, never cloned), built with the village before warmShaders and hidden until the quest is active:
//   village-wood-trees: the 5 chopping trees (chunky trunk, two snowy tiers, a floating gold marker) as ONE mesh; each tree is moved by rewriting
//     its vertices (shake, fall = shrink and spin away, hidden = collapsed to a point), so there are no instances and no new shader variant;
//   village-wood-bundles: up to 5 log bundles in one mesh, bobbing (hidden until dropped).
// Geometry is pure (woodGeo.js: woodTreeLocal / woodBundleLocal), the mesh code here is the only Babylon part.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { WOOD } from "../../logic/woodQuest.js";
import { woodTreeLocal, woodBundleLocal } from "./woodGeo.js";

const cpy = (a) => Float32Array.from(a);
function newMesh(scene, name, base, mat) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = Array.from(base.positions); vd.normals = base.normals; vd.colors = base.colors; vd.indices = base.indices;
  vd.applyToMesh(mesh, true); // updatable positions
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true; // the vertices move, the culling box would not
  mesh.setEnabled(false);
  return mesh;
}

// spots = woodTreeSpots(...) (the trees' world positions), mat = the village opaque material. Returns { meshes, tris, setVisible(on), update(run, time), dispose() }.
export function buildWoodTrees(scene, mat, spots) {
  const tl = woodTreeLocal(), bl = woodBundleLocal(), nT = spots.length;
  // one buffer holding every tree (and every bundle): geometry repeated per spot, so each can be moved on its own
  const merge = (local, items) => {
    const out = { positions: [], normals: [], colors: [], indices: [] };
    items.forEach(() => {
      const k0 = out.positions.length / 3;
      for (const key of ["positions", "normals", "colors"]) for (const v of local[key]) out[key].push(v);
      for (const i of local.indices) out.indices.push(i + k0);
    });
    return out;
  };
  // T101 pass 2: trees and bundles share ONE mesh (same material): bundles follow the trees in the buffer (one draw call)
  const treesBase = merge(tl, spots), bundlesBase = merge(bl, spots), nTv = treesBase.positions.length / 3;
  const both = { positions: treesBase.positions.concat(bundlesBase.positions), normals: treesBase.normals.concat(bundlesBase.normals), colors: treesBase.colors.concat(bundlesBase.colors), indices: treesBase.indices.concat(bundlesBase.indices.map((i) => i + nTv)) };
  const mesh = newMesh(scene, "village-wood-trees", both, mat);
  const allPos = cpy(both.positions), tPos = allPos, bPos = allPos, bBase = nTv * 3;
  const tN = tl.positions.length / 3, bN = bl.positions.length / 3;
  let on = false;
  const hash = (id) => ((id * 2654435761) >>> 0) / 4294967296;
  return {
    meshes: [mesh],
    tris: both.indices.length / 3,
    // The meshes show only while the quest runs a wood run; before that they are disabled (still warmed with the village).
    setVisible(v) { on = !!v; mesh.setEnabled(on); },
    update(run, time) {
      if (!on || !run) return;
      for (let i = 0; i < nT; i++) {
        const s = spots[i], t = run.trees[i], o = i * tN * 3;
        let k = 1, spin = 0, shake = 0, lift = 0, markK = 1;
        if (t.state === "falling") { const f = Math.min(1, t.t / WOOD.fellTime); k = Math.max(0, 1 - f * f); spin = f * 5; lift = -0.6 * f; markK = 0; }
        else if (t.state === "gone") { k = 0; markK = 0; }
        else if (t.hitT > 0) shake = Math.sin(t.hitT * 55) * 0.16 * (t.hitT / WOOD.shakeTime);
        const bob = 0.14 * Math.sin(time * 2.6 + i);
        for (let v = 0; v < tN; v++) {
          const isMarker = v >= tl.markerFrom;
          const x = tl.positions[v * 3], y = tl.positions[v * 3 + 1], z = tl.positions[v * 3 + 2];
          const kk = isMarker ? markK : k;
          const yy = (isMarker ? y + bob : y) * kk;
          const sw = shake * (y / tl.height); // the crown sways, the foot stays
          // the marker spins on its own (time), the tree only while it falls
          const a = isMarker ? time * 1.8 : spin, ca = Math.cos(a), sa = Math.sin(a);
          const lx = x * kk, lz = z * kk;
          tPos[o + v * 3] = s.x + lx * ca + lz * sa + sw;
          tPos[o + v * 3 + 1] = yy + lift;
          tPos[o + v * 3 + 2] = s.z - lx * sa + lz * ca;
        }
      }
      for (let i = 0; i < nT; i++) {
        const s = run.bundles[i], o = bBase + i * bN * 3, show = s.state === "drop", yaw = hash(i + 9) * Math.PI * 2, c = Math.cos(yaw), sn = Math.sin(yaw), bob = 0.1 + 0.07 * Math.sin(time * 3 + i * 1.7);
        for (let v = 0; v < bN; v++) {
          const x = bl.positions[v * 3], y = bl.positions[v * 3 + 1], z = bl.positions[v * 3 + 2];
          bPos[o + v * 3] = show ? s.x + x * c + z * sn : s.x;
          bPos[o + v * 3 + 1] = show ? y + bob : -5;
          bPos[o + v * 3 + 2] = show ? s.z - x * sn + z * c : s.z;
        }
      }
      mesh.updateVerticesData("position", allPos);
    },
    dispose() { mesh.dispose(); },
  };
}

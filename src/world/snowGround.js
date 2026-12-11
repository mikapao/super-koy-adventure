// T115: Babylon side of the Snow Mountain ground (geometry and rules: snowGroundGeo.js, pure). Visual only: no colliders, not pickable.
//   * the ground: ONE snow mesh and ONE painted-rock mesh for a window of 60 x 60 cells (8 m) round Mikoy. When she has walked ~56 m from the window's
//     middle, the next window is built a few rows per frame (no hitch) and swapped in at once; a far jump (a respawn) rebuilds it in one go.
//     Materials: the shared matVillageSnow (snow) and the painted rock of the climb walls (passed in), nothing cloned.
//   * the backdrop: the jagged dusk mountain ring and its haze skirt, ONE mesh on ONE new unlit material without fog (matSnowFar: the colours are
//     pre-tinted toward the haze, so they stay visible in the exp2 fog). It follows Mikoy in x / z; the light plugin sits on it from creation and the
//     mesh exists before the shader warm-up.
// Draw calls: snow + rock + backdrop = 3.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough } from "./pieces.js";
import { groundModel, buildField, heightAt, windowAt, groundBuffers, newBuf, mountainRing, STEP } from "./snowGroundGeo.js";
import { rockUVs } from "./village/rockTex.js";

const HALF = 30;       // cells each side of the window's middle
const REBUILD_M = 56;  // m from the window's middle before the next window starts
const JUMP_M = 150;    // m: farther than this (a respawn) = rebuild in one go
const ROWS_PER_CALL = 6;

function meshOf(scene, name, g, mat, { uvs = false, freeze = true } = {}) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (uvs && g.uvs) vd.uvs = g.uvs;
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.checkCollisions = false;
  if (freeze) m.freezeWorldMatrix();
  return m;
}

export function createSnowGround(scene, { rail, pieces, checkpoints, crystals = [], snowMat, rockMat }) {
  const model = groundModel({ pieces, rail, checkpoints, crystals });
  const field = buildField(model);
  // the backdrop
  const farMat = new StandardMaterial("matSnowFar", scene);
  farMat.diffuseColor = Color3.Black(); farMat.emissiveColor = Color3.White(); farMat.specularColor = Color3.Black();
  farMat.disableLighting = true; farMat.fogEnabled = false; farMat.backFaceCulling = false;
  seeThrough(farMat); // the light plugin at creation (never cloned)
  const ring = mountainRing();
  const far = meshOf(scene, "snow-ground-far", ring, farMat, { freeze: false });
  far.alwaysSelectAsActiveMesh = true;
  let meshes = [], win = null, job = null, tris = 0, rebuilds = 0;
  const finish = () => {
    const { snow, rock } = job.out;
    rock.uvs = rockUVs(rock);
    const next = [];
    if (snow.indices.length) next.push(meshOf(scene, "snow-ground-snow", snow, snowMat));
    if (rock.indices.length) next.push(meshOf(scene, "snow-ground-rock", rock, rockMat, { uvs: true }));
    meshes.forEach((m) => m.dispose());
    meshes = next; win = job.win; tris = (snow.indices.length + rock.indices.length) / 3; rebuilds++; job = null;
  };
  const start = (x, z) => { job = { win: windowAt(field, x, z, HALF), row: 0, out: { snow: newBuf(), rock: newBuf() } }; };
  const step = (rows) => {
    const to = Math.min(job.win.nj, job.row + rows);
    groundBuffers(field, job.win, job.row, to, job.out);
    job.row = to;
    if (to >= job.win.nj) finish();
  };
  const away = (w, x, z) => Math.hypot(w.cx - x, w.cz - z);
  function update(x, z) {
    far.position.set(x, 0, z);
    if (!win || away(win, x, z) > JUMP_M) { start(x, z); step(job.win.nj); return; } // the very first window, or a far jump: all at once
    if (!job && away(win, x, z) > REBUILD_M) start(x, z);
    if (job) step(ROWS_PER_CALL);
  }
  return {
    field, model, update, groundAt: (x, z) => heightAt(field, x, z), // groundAt: the height of the drawn ground (for a fall rule that wants it; nothing uses it yet)
    tris: () => tris + ring.tris, ringTris: ring.tris, rebuilds: () => rebuilds,
    material: farMat, farMesh: far,
    dispose() { meshes.forEach((m) => m.dispose()); meshes = []; far.dispose(); farMat.dispose(); },
  };
}
export { STEP };

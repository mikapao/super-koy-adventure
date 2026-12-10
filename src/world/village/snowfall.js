// T93: Babylon side of the village snowfall (geometry and wrap maths: snowGeo.js, pure). Two static flake meshes (one material,
// unlit, fogged, made once with the light plugin before warmShaders) that follow the camera and scroll down each frame; no
// per-flake CPU work. Graphics Low draws only the first mesh (half the flakes). Not pickable, no collision. Disposed with the stage.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough, LIGHT_FX } from "../pieces.js";
import { snowMeshData, snowOffset } from "./snowGeo.js";

// T114: inside the ice cave there is no snowfall: main.js switches the flakes off with setSnowfallHidden (stage.js owns the instance)
const HIDDEN = { on: false };
export function setSnowfallHidden(on) { HIDDEN.on = !!on; }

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
    meshes[0].setEnabled(!HIDDEN.on);
    meshes[1].setEnabled(!HIDDEN.on && !!LIGHT_FX.on); // Graphics Low: half the flakes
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

// T112: wind streaks for the Snow Mountain gusts. One static mesh of thin white streaks (a vertical quad each, so they show side-on to
// the rail camera), tiled twice along the wind so it can scroll sideways and wrap; one unlit fogged material made once with the light
// plugin (same recipe as the flakes: made before warmShaders, never cloned). setLook(look 0..1, dirX, dirZ, t) places the mesh at the
// camera, turns it to the wind, scrolls it (fast, STREAK.speed m/s) and stretches the streaks with `look`; below ~0.02 the mesh is off.
// The streaks are drawn from the mesh's own scaling (no material change at play time: nothing compiles when a gust starts).
export const STREAK = { count: 110, box: [36, 6, 12], speed: 18, len: [1.5, 4], thick: 0.05, ahead: 9, seed: 4242 };
export function streakMeshData(opts = STREAK) {
  const o = { ...STREAK, ...opts }, [bx, by, bz] = o.box;
  let a = o.seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const positions = [], normals = [], colors = [], indices = [];
  const list = [];
  for (let i = 0; i < o.count; i++) list.push({ x: (rnd() - 0.5) * bx, y: rnd() * by, z: (rnd() - 0.5) * bz, len: o.len[0] + (o.len[1] - o.len[0]) * rnd(), c: 0.8 + 0.2 * rnd() });
  for (let copy = 0; copy < 2; copy++) {
    for (const f of list) {
      const k = positions.length / 3, x0 = f.x + copy * bx;
      positions.push(x0, f.y, f.z, x0 + f.len, f.y, f.z, x0 + f.len, f.y + o.thick, f.z, x0, f.y + o.thick, f.z);
      for (let j = 0; j < 4; j++) { normals.push(0, 0, -1); colors.push(0.8 * f.c, 0.88 * f.c, 1.0, 1); }
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  return { positions, normals, colors, indices, tris: indices.length / 3, box: o.box };
}

export function buildWindStreaks(scene) {
  const mat = new StandardMaterial("matWindStreaks", scene);
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  seeThrough(mat);
  const g = streakMeshData(), mesh = new Mesh("wind-streaks", scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.checkCollisions = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.setEnabled(false);
  const bx = g.box[0];
  return {
    mesh, material: mat, tris: g.tris,
    // Enabled once so warmShaders sees the same shader as the flakes; the first setLook call switches it back off.
    enableForWarm() { mesh.setEnabled(true); },
    setLook(look, dirX, dirZ, t) {
      const cam = scene.activeCamera;
      if (!cam || !(look > 0.02)) { mesh.setEnabled(false); return; }
      mesh.setEnabled(true);
      mesh.rotation.y = Math.atan2(-dirZ, dirX); // the mesh's +x axis points along the wind
      const shift = (t * STREAK.speed) % bx; // scrolling: the mesh is tiled twice along x
      const f = cam.getForwardRay ? cam.getForwardRay(1).direction : { x: 0, z: 1 }, fl = Math.hypot(f.x, f.z) || 1;
      mesh.position.set(cam.position.x + dirX * (shift - bx) + (f.x / fl) * STREAK.ahead, cam.position.y - 3.2, cam.position.z + dirZ * (shift - bx) + (f.z / fl) * STREAK.ahead); // a little ahead of the camera, where she looks
      mesh.scaling.x = 0.35 + 0.65 * look; // the streaks stretch as the gust builds
    },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}

// Parallax forest backdrop (T31b): three rings of tree-silhouette bands (sprites/atlas.js buildBand) around the
// camera, in mist colours, so the horizon is always forest and never open sky; the sky only shows above the
// treeline. Each ring is solid from far below the camera up to its treeline, so nothing under the horizon is ever
// see-through. The rings follow the camera; each lags it a little (nearer ring more), which gives a slight parallax
// when Mikoy starts, stops or turns. No fog (the colours are already misty), no lighting, not pickable.
//
//   createBackdrop(scene, { fog, stageId }) -> { meshes, dispose() }
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { buildForestAtlas, buildBand, BAND_SOLID } from "../sprites/atlas.js";
import { rgb, mix, DECOR_COLORS } from "./models.js";

// Rings sit beyond the stage's mist (fogEnd 110 m) and inside the camera's far plane (main.js maxZ 200 m).
// radius (m), treeline band from `base` to `top` metres above the camera, mist amount, lag (0 = locked to camera)
export const BACKDROP_LAYERS = [
  { r: 178, base: 4, top: 37, mist: 0.78, lag: 0.03, seed: 3 },
  { r: 150, base: 0, top: 30, mist: 0.64, lag: 0.06, seed: 2 },
  { r: 125, base: -3, top: 22, mist: 0.5, lag: 0.1, seed: 1 },
];
const SEGMENTS = 48, SKIRT = 70, LAG_TIME = 3, LAG_MAX = 8;

function ring(name, scene, L, material) {
  const tiles = Math.max(3, Math.round((Math.PI * 2 * L.r) / ((L.top - L.base) * 4)));
  const positions = [], uvs = [], indices = [];
  const vSolid = BAND_SOLID * 0.5; // inside the solid strip of the band
  // rows: skirt bottom, skirt top (= band bottom), band top; the skirt samples the solid strip only
  const rows = [[L.base - SKIRT, vSolid], [L.base, vSolid], [L.top, 0.996]];
  for (let s = 0; s <= SEGMENTS; s++) {
    const a = (Math.PI * 2 * s) / SEGMENTS, x = Math.sin(a) * L.r, z = Math.cos(a) * L.r;
    for (const [y, v] of rows) { positions.push(x, y, z); uvs.push((s / SEGMENTS) * tiles, v); }
  }
  const R = rows.length;
  for (let s = 0; s < SEGMENTS; s++) {
    for (let k = 0; k < R - 1; k++) {
      const a = s * R + k, b = (s + 1) * R + k;
      indices.push(a, a + 1, b + 1, a, b + 1, b); // faces the centre
    }
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions; vd.uvs = uvs; vd.indices = indices;
  vd.applyToMesh(m);
  m.material = material;
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true; // it is always around the camera
  return m;
}

export function createBackdrop(scene, { fog = "#c9ffdc", stageId = "" } = {}) {
  const atlas = buildForestAtlas();
  const tint = rgb(fog), deep = mix(rgb(DECOR_COLORS.leafDark[1]), tint, 0.3);
  const layers = BACKDROP_LAYERS.map((L, i) => {
    const band = buildBand(atlas, { seed: L.seed, tint: mix(deep, tint, 0.55), mist: L.mist });
    const tex = RawTexture.CreateRGBATexture(band.data, band.w, band.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    const mat = new StandardMaterial(`backdrop-${stageId}-${i}`, scene);
    mat.diffuseTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = Color3.White(); // unlit: the colour is the texture (diffuseTexture also gives the alpha test)
    mat.specularColor = Color3.Black();
    mat.disableLighting = true;
    mat.fogEnabled = false;
    mat.backFaceCulling = false;
    const mesh = ring(`backdrop-${stageId}-${i}`, scene, L, mat);
    return { L, mesh, mat, tex, off: new Vector3() };
  });

  const last = new Vector3();
  let have = false;
  const obs = scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const p = cam.position, dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000 || 0.016);
    const dx = have ? p.x - last.x : 0, dz = have ? p.z - last.z : 0, jump = Math.hypot(dx, dz) > 5;
    last.copyFrom(p); have = true;
    const decay = Math.exp(-dt / LAG_TIME);
    for (const l of layers) {
      if (jump) l.off.set(0, 0, 0); // teleport (respawn, stage load): no lag
      else {
        l.off.x = (l.off.x - dx * l.L.lag) * decay;
        l.off.z = (l.off.z - dz * l.L.lag) * decay;
        const m = Math.hypot(l.off.x, l.off.z);
        if (m > LAG_MAX) { l.off.x *= LAG_MAX / m; l.off.z *= LAG_MAX / m; }
      }
      l.mesh.position.set(p.x + l.off.x, p.y, p.z + l.off.z);
    }
  });

  return {
    meshes: layers.map((l) => l.mesh),
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      for (const l of layers) { l.mesh.dispose(); l.mat.dispose(); l.tex.dispose(); }
    },
  };
}

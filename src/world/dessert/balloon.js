// T154: the giant cotton-candy hot air balloon's meshes (geometry: balloonGeo.js; plan / colliders: hubPlan.js balloonPlan). Three meshes,
// three draw calls, ONE new material:
//   dessert-balloon-basket   the cheesecake basket, its leaves, floor, mooring ropes and pegs on matDessertOpaque (the hub's, shared): static
//                            (frozen), baked AO from the hub's field, receives the near shadow, casts (a decor caster), the blob-shadow ray lands on it;
//   dessert-balloon-glaze    the strawberry glaze cap, its drips and the berries on matDessertGlaze (the hub's, shared; FLAT_UV: they shine,
//                            nothing flows): static, frozen;
//   dessert-balloon-envelope the envelope and its rig on matDessertCotton (new: the cotton-candy texture cloudTex.js as a multiplier on the
//                            pastel vertex colours, its billows as a bump map, no specular; the light plugin at creation, never cloned): its
//                            pivot is the rim's centre, it sways and breathes slowly (balloonSway); casts (a decor caster).
// Everything is built with the hub look, before the shader warm-up (it compiles every scene mesh, enabled or not; and the decor casters'
// depth shaders), and starts hidden: setVisible(true) at story step 5 only switches meshes on (no shader compile when it appears).
// T156b follow-up: buildBalloon(..., { envelopeAlpha }) < 1 (the sky flight only; every buildBalloon makes its own matDessertCotton, so the
// hub's balloon, built without it, stays fully solid): the envelope's skin (and its throat / tufts) is drawn see-through with that vertex
// alpha, the rig (mouth ring, load ropes, burner) stays solid; set once at build time, before the shader warm-up (its blend shader is
// warmed with the zone: no compile in play).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { seeThrough, naturalMaterial, shadowReceiver, shadowDecorCaster } from "../pieces.js";
import { cloudImage } from "./cloudTex.js";
import { bumpFrom } from "./bump.js";
import { bakeAO } from "./ao.js";
import { basketGeometry, envelopeGeometry, balloonSway } from "./balloonGeo.js";

/** matDessertCotton: the envelope's material (one per scene, made once by buildBalloon). Returns { material, textures }. */
export function createCottonMaterial(scene) {
  const img = cloudImage();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "dessertCottonTex"; tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
  const nm = bumpFrom(img, "cloud");
  const bump = RawTexture.CreateRGBATexture(nm.data, nm.w, nm.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  bump.name = "dessertCottonBump"; bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE; bump.level = nm.level * 0.6; // (softer than the sky-bridge's cloud floor: up close the billows read as spun sugar, not as dents)
  const m = new StandardMaterial("matDessertCotton", scene);
  m.diffuseTexture = tex;
  m.bumpTexture = bump;
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.5, 0.5, 0.5); // soft, a little brighter than the cake (spun sugar glows a bit in the sun)
  m.specularColor = Color3.Black();
  seeThrough(m); // the light plugin at creation (never cloned)
  naturalMaterial(m); // its self-light follows the stage's naturalLight block like the hub's materials
  return { material: m, textures: [tex, bump] };
}

/** The balloon's meshes for hub.balloon `b`. o: { opaque, glaze (the hub's materials), field (the hub's AO field, or null), shadows (true:
 *  receive / cast), envelopeAlpha (1 = solid, the hub; T156b: < 1 = the sky flight's see-through envelope skin) }. Returns { meshes, material, setVisible(on), visible(), update(t) (the sway, only while visible), info(), dispose() }. */
export function buildBalloon(scene, b, { opaque, glaze, field = null, shadows = true, envelopeAlpha = 1 } = {}) {
  const bk = basketGeometry(b), env = envelopeGeometry(b.door);
  const seeThroughSkin = envelopeAlpha < 1;
  if (seeThroughSkin) { // the skin's vertices = every vertex before the rig's (the rig is built last: its triangles are the last counts.balloonRig)
    const I = env.geo.indices, rigTris = env.counts.balloonRig || 0;
    let rigStart = env.geo.positions.length / 3;
    for (let k = I.length - rigTris * 3; k < I.length; k++) rigStart = Math.min(rigStart, I[k]);
    for (let v = 0; v < rigStart; v++) env.geo.colors[v * 4 + 3] = envelopeAlpha;
  }
  if (field) { const cache = new Map(); bakeAO(bk.geo, field, cache); bakeAO(bk.glaze, field, cache); } // (fresh arrays: the geometry is built here)
  const cotton = createCottonMaterial(scene);
  const meshOf = (name, gb, material, frozen) => {
    const mesh = new Mesh(name, scene), vd = new VertexData();
    vd.positions = gb.positions; vd.normals = gb.normals; vd.indices = gb.indices; vd.colors = gb.colors;
    if (gb.uvs) vd.uvs = gb.uvs;
    vd.applyToMesh(mesh, false);
    mesh.material = material;
    mesh.isPickable = false;
    if (frozen) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
    return mesh;
  };
  const basket = meshOf("dessert-balloon-basket", bk.geo, opaque, true);
  basket.metadata = { track: true }; // Mikoy's blob shadow ray lands on it (the floor, the rim)
  const glazeMesh = meshOf("dessert-balloon-glaze", bk.glaze, glaze, true);
  glazeMesh.metadata = { track: true };
  const envelope = meshOf("dessert-balloon-envelope", env.geo, cotton.material, false);
  envelope.position.set(b.pivot.x, b.pivot.y, b.pivot.z);
  if (seeThroughSkin) envelope.hasVertexAlpha = true; // (blended; the material itself is untouched: alpha 1, never cloned)
  if (shadows) { shadowReceiver(basket); shadowDecorCaster(basket); shadowDecorCaster(envelope); }
  const meshes = [basket, glazeMesh, envelope];
  let on = false, swayT = 0, swayAmp = 1;
  const apply = (t) => { const s = balloonSway(t); envelope.rotation.x = s.rx * swayAmp; envelope.rotation.z = s.rz * swayAmp; envelope.scaling.y = s.sy; }; // (T156: the sky flight sways it amp x more)
  apply(0);
  const api = {
    meshes, material: cotton.material,
    tris: bk.tris + env.tris, basketTris: bk.tris, envelopeTris: env.tris,
    /** Shown (story step 5) or not (no mesh drawn); live, only setEnabled. */
    setVisible(v) { on = v === true; for (const m of meshes) m.setEnabled(on); if (on) apply(swayT); },
    visible() { return on && meshes.every((m) => m.isEnabled(false)); },
    /** The calm sway at time t (s); only while shown. T156: amp = the sway's size (1 = the hub's; the sky flight: a little more). */
    update(t, amp = 1) { swayT = t; swayAmp = amp; if (on) apply(t); },
    info() { return { on: api.visible(), tris: api.tris, basketTris: bk.tris, envelopeTris: env.tris, meshes: meshes.map((m) => m.name), materials: [...new Set(meshes.map((m) => m.material.name))], material: cotton.material.name, envelopeAlpha: seeThroughSkin ? envelopeAlpha : 1, sway: { rx: envelope.rotation.x, rz: envelope.rotation.z, sy: envelope.scaling.y } }; },
    dispose() { for (const m of meshes) if (!m.isDisposed()) m.dispose(); cotton.material.dispose(); for (const t of cotton.textures) t.dispose(); },
  };
  api.setVisible(false);
  return api;
}

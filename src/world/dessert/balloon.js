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
// T157: buildBalloon(..., { takeoff: true }) (the hub only) also builds the take-off's 3 meshes, hidden until setTakeoff(p):
//   dessert-balloon-lift   the basket WITHOUT its mooring ropes / pegs (matDessertOpaque, not frozen: it rises), baked AO, receives / casts;
//   dessert-balloon-moor   the 3 mooring ropes + their pegs (matDessertOpaque, updatable: the ropes come loose and drop; the pegs stay);
//   dessert-balloon-flame  the burner's growing flame (matDessertCotton, a child of the envelope: it sways and rises with it).
// While the take-off runs the tied basket mesh is off and those 3 are on (+2 draw calls for those 3 s); the glaze is unfrozen and rises with
// the lift and the envelope. setTakeoff(null) puts everything back on its pegs. No new material, nothing compiles (warmed with the hub).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { seeThrough, naturalMaterial, shadowReceiver, shadowDecorCaster } from "../pieces.js";
import { cloudImage } from "./cloudTex.js";
import { bumpFrom } from "./bump.js";
import { bakeAO } from "./ao.js";
import { basketGeometry, envelopeGeometry, balloonSway, moorGeometry, flameGeometry, TAKEOFF } from "./balloonGeo.js";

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
 *  receive / cast), envelopeAlpha (1 = solid, the hub; T156b: < 1 = the sky flight's see-through envelope skin), takeoff (T157: true = also
 *  the take-off meshes, the hub) }. Returns { meshes, takeoffMeshes, material, setVisible(on), visible(), update(t) (the sway, only while visible),
 *  setTakeoff(p | null), takeoffInfo(), info(), dispose() }. */
export function buildBalloon(scene, b, { opaque, glaze, field = null, shadows = true, envelopeAlpha = 1, takeoff = false } = {}) {
  const bk = basketGeometry(b), env = envelopeGeometry(b.door);
  const seeThroughSkin = envelopeAlpha < 1;
  if (seeThroughSkin) { // the skin's vertices = every vertex before the rig's (the rig is built last: its triangles are the last counts.balloonRig)
    const I = env.geo.indices, rigTris = env.counts.balloonRig || 0;
    let rigStart = env.geo.positions.length / 3;
    for (let k = I.length - rigTris * 3; k < I.length; k++) rigStart = Math.min(rigStart, I[k]);
    for (let v = 0; v < rigStart; v++) env.geo.colors[v * 4 + 3] = envelopeAlpha;
  }
  const aoCache = new Map();
  if (field) { bakeAO(bk.geo, field, aoCache); bakeAO(bk.glaze, field, aoCache); } // (fresh arrays: the geometry is built here)
  const cotton = createCottonMaterial(scene);
  const meshOf = (name, gb, material, frozen, updatable = false) => {
    const mesh = new Mesh(name, scene), vd = new VertexData();
    vd.positions = gb.positions; vd.normals = gb.normals; vd.indices = gb.indices; vd.colors = gb.colors;
    if (gb.uvs) vd.uvs = gb.uvs;
    vd.applyToMesh(mesh, updatable);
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
  // T157: the take-off meshes (hidden; built before the hub's shader warm-up like the rest)
  let tk = null;
  if (takeoff) {
    const lg = basketGeometry(b, { moors: false }).geo, mg = moorGeometry(b, 0), fg = flameGeometry();
    if (field) { bakeAO(lg, field, aoCache); bakeAO(mg.geo, field, aoCache); }
    const lift = meshOf("dessert-balloon-lift", lg, opaque, false);
    lift.metadata = { track: true }; // (her blob shadow lands on its floor while it rises)
    const moor = meshOf("dessert-balloon-moor", mg.geo, opaque, true, true);
    const flame = meshOf("dessert-balloon-flame", fg.geo, cotton.material, false);
    flame.parent = envelope; flame.position.set(0, fg.y, 0);
    if (shadows) { shadowReceiver(lift); shadowDecorCaster(lift); shadowReceiver(moor); shadowDecorCaster(moor); }
    for (const m of [lift, moor, flame]) m.setEnabled(false);
    tk = { lift, moor, flame, flameY: fg.y, on: false, drop: 0, rise: 0, flameK: 1, tris: lg.indices.length / 3 + mg.tris + fg.tris };
  }
  const takeoffMeshes = tk ? [tk.lift, tk.moor, tk.flame] : [];
  const shownMeshes = () => (tk && tk.on ? [tk.lift, glazeMesh, envelope, tk.moor, tk.flame] : meshes);
  const moorTo = (drop) => { // the ropes' new shape (same vertex count): positions + normals, the bounds follow
    if (Math.abs(drop - tk.drop) < 1e-4) return;
    tk.drop = drop;
    const g = moorGeometry(b, drop).geo;
    tk.moor.updateVerticesData(VertexBuffer.PositionKind, g.positions, false, true);
    tk.moor.updateVerticesData(VertexBuffer.NormalKind, g.normals, false, false);
  };
  let on = false, swayT = 0, swayAmp = 1;
  const apply = (t) => { const s = balloonSway(t); envelope.rotation.x = s.rx * swayAmp; envelope.rotation.z = s.rz * swayAmp; envelope.scaling.y = s.sy; }; // (T156: the sky flight sways it amp x more)
  apply(0);
  const api = {
    meshes, takeoffMeshes, material: cotton.material,
    tris: bk.tris + env.tris, basketTris: bk.tris, envelopeTris: env.tris, takeoffTris: tk ? tk.tris : 0,
    /** Shown (story step 5) or not (no mesh drawn); live, only setEnabled. */
    setVisible(v) {
      on = v === true;
      for (const m of meshes.concat(takeoffMeshes)) m.setEnabled(false);
      if (on) { for (const m of shownMeshes()) m.setEnabled(true); apply(swayT); }
    },
    visible() { return on && shownMeshes().every((m) => m.isEnabled(false)); },
    /** T157: the take-off pose p = { drop (the mooring ropes 0..1), flame (its scale), rise (m) } (balloonGeo.js takeoffAt), or null = back
     *  on its pegs (the tied basket again, the glaze frozen in place). Only for a balloon built with { takeoff: true }. */
    setTakeoff(p) {
      if (!tk) return;
      if (!p) {
        if (!tk.on) return;
        tk.on = false;
        moorTo(0); tk.rise = 0; tk.flameK = 1;
        tk.lift.position.y = 0; tk.flame.scaling.setAll(1); tk.flame.position.y = tk.flameY;
        envelope.position.y = b.pivot.y;
        glazeMesh.position.y = 0; glazeMesh.computeWorldMatrix(true); glazeMesh.freezeWorldMatrix();
        api.setVisible(on);
        return;
      }
      if (!tk.on) { tk.on = true; glazeMesh.unfreezeWorldMatrix(); api.setVisible(on); }
      moorTo(Math.max(0, Math.min(1, p.drop)));
      tk.rise = p.rise; tk.flameK = p.flame;
      tk.lift.position.y = p.rise; glazeMesh.position.y = p.rise; envelope.position.y = b.pivot.y + p.rise;
      tk.flame.scaling.setAll(p.flame); tk.flame.position.y = tk.flameY + (p.flame - 1) * TAKEOFF.flameLift; // (it fills the mouth and shows under the ring)
    },
    /** T157: the take-off state for tests / the debug hook. */
    takeoffInfo() { return tk ? { on: tk.on, drop: tk.drop, rise: tk.rise, flame: tk.flameK, tris: tk.tris, meshes: takeoffMeshes.map((m) => m.name), shown: takeoffMeshes.filter((m) => m.isEnabled(false)).map((m) => m.name), tied: basket.isEnabled(false), basketY: tk.on ? tk.lift.position.y : 0, envelopeY: envelope.position.y } : null; },
    /** The calm sway at time t (s); only while shown. T156: amp = the sway's size (1 = the hub's; the sky flight: a little more). */
    update(t, amp = 1) { swayT = t; swayAmp = amp; if (on) apply(t); },
    info() { return { on: api.visible(), tris: api.tris, basketTris: bk.tris, envelopeTris: env.tris, meshes: meshes.map((m) => m.name), materials: [...new Set(meshes.map((m) => m.material.name))], material: cotton.material.name, envelopeAlpha: seeThroughSkin ? envelopeAlpha : 1, sway: { rx: envelope.rotation.x, rz: envelope.rotation.z, sy: envelope.scaling.y } }; },
    dispose() { for (const m of takeoffMeshes.concat(meshes)) if (!m.isDisposed()) m.dispose(); cotton.material.dispose(); for (const t of cotton.textures) t.dispose(); },
  };
  api.setVisible(false);
  return api;
}

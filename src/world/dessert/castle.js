// T161: Magic Puppupping's castle stage, the look (Babylon). The plan is castlePlan.js, the geometry castleGeo.js (both pure). main.js builds
// it right after the stage (before the shader warm-up: every mesh exists from the load, enabled or not, so nothing compiles in play: not when
// the door opens, not when the keys fly, not when the cauldron changes) and drives it every frame through update().
// Materials (all new, made here, in this order, the light plugin at creation, never cloned; the lit ones follow the stage's naturalLight):
//   matCastleSky     the sky dome (world/sky/skyGeo.js skyDomeGeometry: the sky zone's sky): unlit vertex colours, no fog, no depth write;
//                    made first (the opaque queue is sorted by material id: painted before everything)
//   matCastleOpaque  the outside: the island, the castle's walls and towers, the railings, the outdoor floors; the door leaves
//   matCastleInner   the inside: brighter and even (it is lit by the castle's lamps, not by the sun), the hallway, the theatre, the cauldron's pot
//   matCastleGlaze   shiny candy: the keyhole plaques, the 5 keys
//   matCastleGlow    self-lit: every lamp, the chandelier, the candy-glass windows, the spotlight lenses, the plaque rings, the cauldron's
//                    liquid (both looks) and its bubbles, the candy fire
//   matCastleCloud   the cloud sea and the puffs (the cotton-candy texture cloudTex.js, drifting slowly)
//   matCastleMist    the purple-green smoke past the walls (mistTex.js sprites, alpha blended, unlit, no fog)
//   matCastleBeam    the spotlight cones (vertex alpha, both sides, no depth write)
//   (+ matDessertCotton: the balloon's envelope, balloon.js; + matCastleMark only with ?stats: the shot tools' test marks)
// Draw calls: about 30 (one per geo / material, the 2 leaves, 5 keys, 5 plaque rings, 2 liquids, the bubbles, the smoke, the balloon's 3).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { seeThrough, naturalMaterial, shadowReceiver } from "../pieces.js";
import { cloudImage } from "./cloudTex.js";
import { mistImage } from "./mistTex.js";
import { keyGeometry } from "./keyGeo.js";
import { buildBalloon } from "./balloon.js";
import { skyDomeGeometry } from "../sky/skyGeo.js";
import { castleGeometry, doorLeafGeometry, plaqueGlowGeometry, cauldronLiquid, bubbleGeometry, castleSmokePlan, castleSmokeBuffers, fillCastleSmoke, testMarkGeometry, cauldronRim, balloonRibbonGeometry, replayMarkGeometry, REPLAY_MARK } from "./castleGeo.js";
import { keyholeSpots, keyFlight, leafYaw, castleBalloon, castleReplaySpot } from "./castlePlan.js";

export const CASTLE_LOOK = { keyScale: 0.8, cloudDrift: 0.003, sway: 1 }; // (the keys a little smaller than the spokes' 1.25: each fits its plaque)

function meshOf(scene, name, g, material, { uvs = false, frozen = true, updatable = false, track = false } = {}) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices;
  if (g.colors && g.colors.length) vd.colors = g.colors;
  if (uvs && g.uvs) vd.uvs = g.uvs;
  vd.applyToMesh(m, updatable);
  m.material = material;
  m.isPickable = false;
  if (track) m.metadata = { track: true }; // Mikoy's blob-shadow ray lands on it (and the rail camera's wall ray keeps out of it)
  if (frozen) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
  return m;
}

/**
 * buildCastleLook(scene, json, { low, testMarks }) -> look
 *   json = the stage file (json.castle = the layout, json.sky / json.fog = the sky's colours); low = Graphics Low (half the smoke);
 *   testMarks = also build the shot tools' red zone and round shadow (hidden until setTestMarks).
 * look: { update(dt, { camera }), setDoor(open (bool) | { keys, glow, open } (doorSeqAt) , from (Koy's chest)), setClean(on), clean(),
 *   setLow(on), setTestMarks(spec | null), balloon (balloon.js api), balloonPlan, info(), tris, dispose(), setRibbon(on) / ribbon() (T163),
 *   mistMaterial (T162: matCastleMist, for the fight's cauldron steam), cauldronTop { x, y, z, r } (T162: the steam's anchor, the rim),
 *   setReplayMark(on) / replayMark() (T166: the glowing star on the empty stage after the Magic Show: the replay point) }
 */
export function buildCastleLook(scene, json, { low = false, testMarks = false } = {}) {
  const L = json.castle, materials = [], textures = [], meshes = [];
  const mat = (name, set) => { const m = new StandardMaterial(name, scene); m.specularColor = Color3.Black(); set(m); seeThrough(m); materials.push(m); return m; };
  const skyMat = mat("matCastleSky", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.fogEnabled = false; m.disableDepthWrite = true; });
  const opaque = mat("matCastleOpaque", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.44, 0.44, 0.44); });
  const innerMat = mat("matCastleInner", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.66, 0.64, 0.62); });
  const glaze = mat("matCastleGlaze", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.55, 0.55, 0.55); m.specularColor = new Color3(0.42, 0.4, 0.4); m.specularPower = 28; });
  const glowMat = mat("matCastleGlow", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.95, 0.95, 0.95); });
  const cImg = cloudImage();
  const cloudTex = RawTexture.CreateRGBATexture(cImg.data, cImg.w, cImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  cloudTex.name = "castleCloudTex"; cloudTex.wrapU = cloudTex.wrapV = Texture.WRAP_ADDRESSMODE; cloudTex.anisotropicFilteringLevel = 4;
  cloudTex.uOffset = 0.25; // never the identity matrix (the drift keeps it off 0: one shader)
  textures.push(cloudTex);
  const cloudMat = mat("matCastleCloud", (m) => { m.diffuseTexture = cloudTex; m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.56, 0.56, 0.56); });
  const mImg = mistImage();
  const mistTex = RawTexture.CreateRGBATexture(mImg.data, mImg.w, mImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  mistTex.name = "castleMistTex"; mistTex.wrapU = Texture.WRAP_ADDRESSMODE; mistTex.wrapV = Texture.CLAMP_ADDRESSMODE; mistTex.hasAlpha = true;
  textures.push(mistTex);
  const mistMat = mat("matCastleMist", (m) => { m.diffuseTexture = mistTex; m.useAlphaFromDiffuseTexture = true; m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = 2; m.fogEnabled = false; });
  const beamMat = mat("matCastleBeam", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = 2; m.fogEnabled = false; });
  for (const m of [opaque, innerMat, glaze, cloudMat]) naturalMaterial(m);

  // ---- the sky dome (the sky zone's), centred on the camera ----
  const sky = Array.isArray(json.sky) && json.sky.length === 2 ? json.sky : ["#F7B8D2", "#FFE6C6"];
  const dome = meshOf(scene, "castle-sky", skyDomeGeometry({ top: sky[0], bottom: sky[1], haze: (json.fog && json.fog.color) || sky[1] }), skyMat, { frozen: false });
  dome.infiniteDistance = true; dome.alwaysSelectAsActiveMesh = true; dome.applyFog = false;
  meshes.push(dome);

  // ---- the static stage ----
  const G = castleGeometry(L);
  const out = meshOf(scene, "castle-out", G.out, opaque);
  const floorOut = meshOf(scene, "castle-floor-out", G.floorOut, opaque, { track: true });
  const glazeOut = meshOf(scene, "castle-glaze-out", G.glazeOut, glaze, { uvs: true });
  const floorIn = meshOf(scene, "castle-floor-in", G.floorIn, innerMat, { track: true });
  const inner = meshOf(scene, "castle-inner", G.inner, innerMat);
  const glow = meshOf(scene, "castle-glow", G.glow, glowMat);
  const cloud = meshOf(scene, "castle-clouds", G.cloud, cloudMat, { uvs: true });
  const beams = meshOf(scene, "castle-beams", G.beams, beamMat);
  beams.hasVertexAlpha = true;
  for (const m of [floorOut, floorIn]) shadowReceiver(m); // the near shadow (Graphics High) falls on the floors; the stage floor shows Mikoy's
  meshes.push(out, floorOut, glazeOut, floorIn, inner, glow, cloud, beams);

  // ---- the door: 2 leaves on their hinges, 5 plaque rings, 5 keys ----
  const Dr = L.door, holes = keyholeSpots(L);
  const hinges = [-1, 1].map((sd) => {
    const node = new TransformNode(`castle-hinge-${sd < 0 ? "w" : "e"}`, scene);
    node.position.set(sd * Dr.hinge, 0, Dr.z);
    const leaf = meshOf(scene, `castle-door-${sd < 0 ? "w" : "e"}`, doorLeafGeometry(L, sd), opaque, { frozen: false });
    leaf.parent = node;
    meshes.push(leaf);
    return { sd, node, leaf };
  });
  const rings = holes.map((h) => { const m = meshOf(scene, `castle-plaque-glow-${h.i}`, plaqueGlowGeometry(h), glowMat); m.setEnabled(false); meshes.push(m); return m; });
  const keys = holes.map((h) => {
    const node = new TransformNode(`castle-key-${h.i}`, scene), turn = new TransformNode(`castle-key-turn-${h.i}`, scene);
    turn.parent = node;
    const m = meshOf(scene, `castle-key-${h.i}-mesh`, keyGeometry(h.colour), glaze, { frozen: false });
    m.parent = turn; m.scaling.setAll(CASTLE_LOOK.keyScale);
    m.setEnabled(false);
    meshes.push(m);
    return { h, node, turn, m };
  });

  // ---- the cauldron's liquid (polluted / clean) and the bubbles ----
  const polluted = meshOf(scene, "castle-cauldron-polluted", cauldronLiquid(L, false), glowMat);
  const cleanM = meshOf(scene, "castle-cauldron-clean", cauldronLiquid(L, true), glowMat);
  const bub0 = bubbleGeometry(L, 0);
  const bubbles = meshOf(scene, "castle-cauldron-bubbles", bub0, glowMat, { updatable: true, frozen: false });
  meshes.push(polluted, cleanM, bubbles);
  let clean = false;
  const applyClean = () => { polluted.setEnabled(!clean); bubbles.setEnabled(!clean); cleanM.setEnabled(clean); };
  applyClean();

  // ---- the smoke ----
  const sPlan = castleSmokePlan(L), sBuf = castleSmokeBuffers(sPlan);
  fillCastleSmoke(sPlan, 0, [1, 0, 0], [0, 1, 0], sBuf, low);
  const smoke = new Mesh("castle-smoke", scene);
  { const vd = new VertexData(); vd.positions = sBuf.positions; vd.normals = sBuf.normals; vd.indices = sPlan.indices; vd.colors = sBuf.colors; vd.uvs = sBuf.uvs; vd.applyToMesh(smoke, true); }
  smoke.material = mistMat; smoke.hasVertexAlpha = true; smoke.isPickable = false; smoke.alwaysSelectAsActiveMesh = true;
  meshes.push(smoke);
  let lowNow = !!low;

  // ---- the balloon, moored on the dock (still: no take-off here) ----
  const bPlan = castleBalloon(L);
  const balloon = buildBalloon(scene, bPlan, { opaque, glaze, field: null, shadows: true });
  balloon.setVisible(true);
  // T163: Magic Puppupping's ribbon tying it to the dock (after the arrival scene; untied once the Magic Show is won): self-lit, hidden by default
  const ribbonGeo = balloonRibbonGeometry(bPlan), ribbon = meshOf(scene, "castle-balloon-ribbon", ribbonGeo, glowMat);
  ribbon.setEnabled(false);
  meshes.push(ribbon);
  // T166: the replay mark on the empty stage after the Magic Show (a gold star in the floor + a small star floating over it): self-lit, hidden
  const rSpot = castleReplaySpot(L), rGeo = replayMarkGeometry(rSpot);
  const replayFloor = meshOf(scene, "castle-replay-mark", rGeo.floor, glowMat), replayStar = meshOf(scene, "castle-replay-star", rGeo.star, glowMat, { frozen: false });
  replayStar.position.set(rSpot.x, rSpot.y + REPLAY_MARK.star.y, rSpot.z);
  for (const m of [replayFloor, replayStar]) m.setEnabled(false);
  meshes.push(replayFloor, replayStar);

  // ---- (?stats) the shot tools' test marks: a red warning zone, a dark round shadow ----
  let marks = null;
  if (testMarks) {
    const markMat = mat("matCastleMark", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = 2; m.fogEnabled = false; });
    const tg = testMarkGeometry();
    marks = { zone: meshOf(scene, "castle-test-zone", tg.zone, markMat, { frozen: false }), dark: meshOf(scene, "castle-test-shadow", tg.dark, markMat, { frozen: false }) };
    for (const m of [marks.zone, marks.dark]) { m.hasVertexAlpha = true; m.setEnabled(false); meshes.push(m); }
  }

  // ---- the door's state ----
  const restKey = (k, ins, turnK) => { // a key in its hole (ins / turnK 0..1)
    const p = keyFlight({ x: k.h.x, y: k.h.y, z: k.h.z }, k.h, 1, ins);
    k.node.position.set(p.x, p.y, p.z); k.node.rotation.set(0, 0, 0); k.turn.rotation.z = (-turnK * Math.PI) / 2;
  };
  let doorState = { open: 0, keys: holes.map(() => 0), glow: 0 };
  function setDoor(spec, from = null) {
    if (spec === true || spec === false) { // at rest: shut (no keys) or open (every key in and turned, the rings lit, the leaves in)
      const on = spec;
      for (const k of keys) { k.m.setEnabled(on); if (on) restKey(k, 1, 1); }
      rings.forEach((m) => m.setEnabled(on));
      for (const h of hinges) h.node.rotation.y = leafYaw(L, h.sd, on ? 1 : 0);
      doorState = { open: on ? 1 : 0, keys: holes.map(() => (on ? 1 : 0)), glow: on ? 1 : 0 };
      return;
    }
    const S = spec;
    S.keys.forEach((q, i) => {
      const k = keys[i];
      k.m.setEnabled(q.phase !== "wait");
      if (q.phase === "wait") return;
      const p = keyFlight(from || { x: 0, y: 1, z: k.h.z - 3 }, k.h, q.fly, q.insert);
      k.node.position.set(p.x, p.y, p.z);
      k.node.rotation.set(0, q.phase === "fly" ? p.spin : 0, 0);
      k.turn.rotation.z = (-q.turn * Math.PI) / 2;
      rings[i].setEnabled(q.turn >= 1);
    });
    for (const h of hinges) h.node.rotation.y = leafYaw(L, h.sd, S.open);
    doorState = { open: S.open, keys: S.keys.map((q) => q.fly), glow: S.glow };
  }
  setDoor(false);

  // ---- every frame ----
  let clock = 0;
  const camRight = [1, 0, 0], camUp = [0, 1, 0];
  function update(dt, { camera = null } = {}) {
    clock += Math.min(0.1, Math.max(0, dt || 0));
    const u = (clock * CASTLE_LOOK.cloudDrift) % 1;
    cloudTex.uOffset = u < 1e-4 ? 1e-4 : u;
    balloon.update(clock, CASTLE_LOOK.sway);
    if (replayStar.isEnabled(false)) { replayStar.rotation.y = clock * 1.6; replayStar.position.y = rSpot.y + REPLAY_MARK.star.y + 0.12 * Math.sin(clock * 2.2); } // (T166: it spins and bobs)
    if (!clean) {
      const g = bubbleGeometry(L, clock);
      bubbles.updateVerticesData(VertexBuffer.PositionKind, g.positions, false, false);
      bubbles.updateVerticesData(VertexBuffer.NormalKind, g.normals, false, false);
    }
    if (camera) {
      const m = camera.getWorldMatrix(), r = m.getRow(0), up = m.getRow(1);
      if (r && up) { camRight[0] = r.x; camRight[1] = r.y; camRight[2] = r.z; camUp[0] = up.x; camUp[1] = up.y; camUp[2] = up.z; }
    }
    fillCastleSmoke(sPlan, clock, camRight, camUp, sBuf, lowNow);
    smoke.updateVerticesData(VertexBuffer.PositionKind, sBuf.positions, false, false);
    smoke.updateVerticesData(VertexBuffer.ColorKind, sBuf.colors, false, false);
  }
  const tris = G.tris + balloon.tris + bub0.indices.length / 3 + sPlan.tris + 2 * 34 * 4 + ribbonGeo.tris + rGeo.floor.tris + rGeo.star.tris; // (T163: + the ribbon; T166: + the replay mark)
  return {
    tris, plan: G, balloon, balloonPlan: bPlan, holes,
    mistMaterial: mistMat, // T162: the fight's cauldron steam uses the same smoke material (no new shader)
    cauldronTop: { x: L.cauldron.x, y: cauldronRim(L).y, z: L.cauldron.z, r: cauldronRim(L).r }, // T162: the steam rises from here
    update, setDoor,
    setClean(on) { clean = on === true; applyClean(); },
    /** T163: the magic ribbon round the moored balloon's basket (tied = shown). */
    setRibbon(on) { ribbon.setEnabled(on === true); },
    ribbon: () => ribbon.isEnabled(false),
    /** T166: the replay mark on the empty stage (shown once the Magic Show is won: he flew away). */
    setReplayMark(on) { replayFloor.setEnabled(on === true); replayStar.setEnabled(on === true); },
    replayMark: () => replayFloor.isEnabled(false),
    clean: () => clean,
    setLow(on) { lowNow = !!on; },
    /** (shots) spec = { zone: { x, z, r } | null, dark: { x, z, r } | null } on the stage floor, or null (both hidden). */
    setTestMarks(spec) {
      if (!marks) return false;
      const y = 2 * L.stage.step + 0.02;
      for (const [k, m] of [["zone", marks.zone], ["dark", marks.dark]]) {
        const q = spec && spec[k];
        m.setEnabled(!!q);
        if (q) { m.position.set(q.x, y + (k === "dark" ? 0.01 : 0), q.z); m.scaling.set(q.r, 1, q.r); }
      }
      return true;
    },
    info() {
      return {
        tris, materials: materials.map((m) => m.name).concat(balloon.material.name), meshes: meshes.length,
        door: { ...doorState, keysShown: keys.filter((k) => k.m.isEnabled(false)).length, ringsLit: rings.filter((m) => m.isEnabled(false)).length, leafY: hinges.map((h) => +h.node.rotation.y.toFixed(3)) },
        cauldron: { clean, polluted: polluted.isEnabled(false), cleanShown: cleanM.isEnabled(false), bubbles: bubbles.isEnabled(false) },
        smoke: { tris: sPlan.tris, low: lowNow }, balloon: balloon.info(), marks: !!marks, ribbon: ribbon.isEnabled(false), replayMark: replayFloor.isEnabled(false),
      };
    },
    dispose() {
      for (const m of meshes) if (!m.isDisposed()) m.dispose();
      for (const h of hinges) h.node.dispose();
      for (const k of keys) { k.turn.dispose(); k.node.dispose(); }
      balloon.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

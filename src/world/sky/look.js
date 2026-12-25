// T156: the balloon sky zone's look (stage candy-sky, kind "flight"; design team/plans/balloon-sky-zone.md 2.1 - 2.10). Babylon: the meshes and
// materials of the zone, built once at the stage load (before the shader warm-up: every mesh exists from the start, enabled or not, so
// nothing compiles in play: the first bump, checkpoint, gem and the dock included) and driven by main.js every frame through update().
// The geometry is pure code (skyGeo.js, obstacleGeo.js, castleGeo.js, hints.js); the flight itself is src/logic/balloonFlight.js.
// T156b: the depth-hint rings are gone; the flight-path guide + gem halos + hazard triangles (hints.js) are one mesh on matSkyGlow.
//
// Frame: one node `root` at the course line's start, turned by its yaw: its local x / y / z = the course's u / v / s (balloonCourse.js
// toWorld). Everything but the sky dome hangs under it.
// Materials (all new, made here in this order, the light plugin at creation, never cloned; the lit ones follow the stage's naturalLight):
//   matSkyDome   the sky dome: unlit vertex colours, no fog, no depth write; made FIRST (the opaque queue is sorted by material id: the dome
//                is painted before everything here, so the far castle is drawn over it)
//   matSkyCloud  the cloud floor, the decoration clouds, the arch / wall puffs: the cotton-candy texture (cloudTex.js) x vertex colours
//   matSkyCandy  matte candy: marshmallows, the walls, the chocolate bars, the lollipop sticks, the arch bands, the balloon's basket
//   matSkyGlaze  shiny candy: wrapped candies, gumballs, lollipop blades, canes, jelly beans, wall crystals, the basket's glaze cap
//   matSkyCastle the castle and its dock: no fog (it is drawn up to castle.far m away)
//   matSkyMist   the purple-green smoke round the castle and over section 4 (mistTex.js sprites, alpha blended, unlit, no fog)
//   matSkyGlow   the flight-path guide, the gem halos, the hazard triangles (T156b; T156: the depth-hint rings): unlit vertex colours with
//                vertex alpha, alpha blended, no depth write, no fog, drawn over everything (rendering group 1: after the smoke too)
//   matSkyGem    the sky gems and the sugar sparkles (gold, a bright specular)
//   + matDessertCotton (balloon.js: the envelope)
// Draw calls: instanced sources (one draw per kind in view), the walls / swarms / castle / smoke / guide / floor / dome one each.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Constants } from "@babylonjs/core/Engines/constants";
import "@babylonjs/core/Meshes/instancedMesh"; // side effect: mesh.createInstance()
import { seeThrough, naturalMaterial } from "../pieces.js";
import { cloudImage } from "../dessert/cloudTex.js";
import { mistImage } from "../dessert/mistTex.js";
import { buildBalloon } from "../dessert/balloon.js";
import { balloonPlan, BALLOON } from "../dessert/hubPlan.js";
import { obstacleMotion, BODY } from "../../logic/balloonCourse.js";
import { skyDomeGeometry, cloudFloorGeometry, puffGeometry, archGeometry } from "./skyGeo.js";
import { candyGeometry, gumballGeometry, blockGeometry, windmillHubGeometry, windmillBladeGeometry, caneGeometry, wallGeometry, gateBarGeometry, swarmGeometry, gemGeometry, sparkGeometry, colourIndex, OBSTACLE_COLOURS } from "./obstacleGeo.js";
import { castleGeometry, castlePlace, smokePlan, smokeBuffers, fillSmoke, CASTLE } from "./castleGeo.js";
import { guideBuffers, fillGuide } from "./hints.js";

export const SKY_LOOK = {
  behind: 50,         // m: obstacles / clouds / gems stay switched on this far behind the balloon (the camera is ~28 m back)
  extra: 70,          // m past the draw distance (switched on while the fog still hides most of them: no pop-in)
  swayAmp: 2.2,       // the envelope sways this much more than in the hub
  koyLift: 0.42,      // m: Koy stands this much over the basket floor (her shoulders show over the 1.1 m rim from behind)
  floorDrift: 0.0035, // texture repeats per second: the cloud sea drifts slowly
  sparks: 36,
  envelopeAlpha: 0.5,  // T156b follow-up: the envelope's skin is see-through in the sky (obstacles, gems and the way ahead show through it)
};

function meshFrom(scene, name, gb, material, { parent = null, updatable = false } = {}) {
  const mesh = new Mesh(name, scene), vd = new VertexData();
  vd.positions = gb.positions; vd.normals = gb.normals; vd.indices = gb.indices;
  if (gb.colors && gb.colors.length) vd.colors = gb.colors;
  if (gb.uvs && gb.uvs.length) vd.uvs = gb.uvs;
  vd.applyToMesh(mesh, updatable);
  mesh.material = material;
  mesh.isPickable = false;
  if (parent) mesh.parent = parent;
  return mesh;
}
const hasTris = (g) => g && g.indices && g.indices.length > 0;

/** The zone's look. course = prepareCourse(json). opts: { low } (Graphics Low: half the smoke). */
export function buildSkyLook(scene, course, { low = false } = {}) {
  const L = course.line, look = course.look || {}, draw = look.drawDistance || 170;
  const materials = [], textures = [], meshes = [];
  const mat = (name, set) => { const m = new StandardMaterial(name, scene); m.specularColor = Color3.Black(); set(m); seeThrough(m); materials.push(m); return m; };
  // ---- materials (matSkyDome first) ----
  const domeMat = mat("matSkyDome", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.fogEnabled = false; m.disableDepthWrite = true; });
  const cImg = cloudImage();
  const cloudTex = RawTexture.CreateRGBATexture(cImg.data, cImg.w, cImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  cloudTex.name = "skyCloudTex"; cloudTex.wrapU = cloudTex.wrapV = Texture.WRAP_ADDRESSMODE; cloudTex.anisotropicFilteringLevel = 4;
  cloudTex.uOffset = 0.25; // never the identity matrix (the drift keeps it off 0: no other shader)
  textures.push(cloudTex);
  const cloudMat = mat("matSkyCloud", (m) => { m.diffuseTexture = cloudTex; m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.56, 0.56, 0.56); });
  const candyMat = mat("matSkyCandy", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.42, 0.42, 0.42); });
  const glazeMat = mat("matSkyGlaze", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.56, 0.56, 0.56); m.specularColor = new Color3(0.42, 0.4, 0.4); m.specularPower = 28; });
  const castleMat = mat("matSkyCastle", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.5, 0.5, 0.5); m.fogEnabled = false; });
  const mImg = mistImage();
  const mistTex = RawTexture.CreateRGBATexture(mImg.data, mImg.w, mImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  mistTex.name = "skyMistTex"; mistTex.wrapU = Texture.WRAP_ADDRESSMODE; mistTex.wrapV = Texture.CLAMP_ADDRESSMODE; mistTex.hasAlpha = true;
  textures.push(mistTex);
  const mistMat = mat("matSkyMist", (m) => { m.diffuseTexture = mistTex; m.useAlphaFromDiffuseTexture = true; m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = 2; m.fogEnabled = false; });
  // (the guide and the hazard triangles are drawn over everything: never hidden by the envelope; a render state, no shader difference)
  const glowMat = mat("matSkyGlow", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.transparencyMode = 2; m.fogEnabled = false; m.depthFunction = Constants.ALWAYS; });
  const gemMat = mat("matSkyGem", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.4, 0.38, 0.32); m.specularColor = new Color3(1, 0.95, 0.8); m.specularPower = 64; });
  for (const m of [cloudMat, candyMat, glazeMat, castleMat, gemMat]) naturalMaterial(m);
  const matOf = { opaque: candyMat, glaze: glazeMat, cloud: cloudMat };

  // ---- the course frame ----
  const root = new TransformNode("sky-course", scene);
  root.position.set(L.x || 0, L.y || 0, L.z || 0);
  root.rotation.y = L.yaw || 0;
  root.computeWorldMatrix(true);

  // ---- sky dome, cloud floor ----
  const skyCols = Array.isArray(look.sky) && look.sky.length === 2 ? look.sky : ["#F7B8D2", "#FFE6C6"];
  const dome = meshFrom(scene, "sky-dome", skyDomeGeometry({ top: skyCols[0], bottom: skyCols[1], haze: (look.fog && look.fog.color) || skyCols[1] }), domeMat);
  dome.infiniteDistance = true; dome.alwaysSelectAsActiveMesh = true; dome.applyFog = false;
  meshes.push(dome);
  const floorGeo = cloudFloorGeometry(course);
  const floor = meshFrom(scene, "sky-cloud-floor", floorGeo, cloudMat, { parent: root });
  floor.computeWorldMatrix(true); floor.freezeWorldMatrix();
  meshes.push(floor);

  // ---- instanced sources ----
  const sources = new Map(); // key -> { parts: [{ role, mesh }] }
  const source = (key, build) => {
    if (sources.has(key)) return sources.get(key);
    const G = build(), parts = [];
    for (const k of ["opaque", "glaze", "cloud"]) if (hasTris(G[k])) { const m = meshFrom(scene, `sky-src-${key}-${k}`, G[k], matOf[k]); m.setEnabled(false); meshes.push(m); parts.push(m); }
    const s = { key, parts, tris: G.tris };
    sources.set(key, s);
    return s;
  };
  const inst = (src, name) => src.parts.map((m, i) => { const n = m.createInstance(`${name}-${i}`); n.parent = root; n.isPickable = false; n.setEnabled(false); return n; });
  const uniqueMesh = (name, G) => { const out = []; for (const k of ["opaque", "glaze", "cloud"]) if (hasTris(G[k])) { const m = meshFrom(scene, `${name}-${k}`, G[k], matOf[k], { parent: root }); m.setEnabled(false); meshes.push(m); out.push(m); } return out; };

  // ---- decoration clouds ----
  const puffSrc = [0, 1, 2].map((k) => { const g = puffGeometry(k), m = meshFrom(scene, `sky-src-puff-${k}`, g, cloudMat); m.setEnabled(false); meshes.push(m); return m; });
  const clouds = ((course.decor && course.decor.clouds) || []).map((d, i) => {
    const n = puffSrc[i % 3].createInstance(`sky-cloud-${i}`);
    n.parent = root; n.isPickable = false; n.position.set(d.u, d.v, d.s); n.scaling.setAll(d.r); n.rotation.y = (i * 2.399) % (Math.PI * 2);
    n.setEnabled(false); n.computeWorldMatrix(true); n.freezeWorldMatrix();
    return { d, n, on: false };
  });

  // ---- checkpoint arches ----
  const archR = course.checkpoints.length ? course.checkpoints[0].r || 18 : 18, AG = archGeometry(archR);
  const archBands = meshFrom(scene, "sky-src-arch-bands", AG.bands, candyMat), archPuffs = meshFrom(scene, "sky-src-arch-puffs", AG.puffs, cloudMat);
  for (const m of [archBands, archPuffs]) { m.setEnabled(false); meshes.push(m); }
  const arches = course.checkpoints.map((c, i) => {
    const ns = [archBands, archPuffs].map((m, j) => { const n = m.createInstance(`sky-arch-${i}-${j}`); n.parent = root; n.isPickable = false; n.position.set(c.u || 0, c.v || 0, c.s); n.setEnabled(false); n.computeWorldMatrix(true); n.freezeWorldMatrix(); return n; });
    return { c, ns, on: false, s0: c.s - 4, s1: c.s + 4 };
  });

  // ---- obstacles ----
  const obstacles = course.obstacles.map((o) => {
    const z = o.size, e = { o, parts: [], on: false, moving: (o.motion && o.motion.kind !== "static") || !!o.spin };
    if (o.type === "candy") { const ci = colourIndex(o.id, OBSTACLE_COLOURS.candy.length); for (const n of inst(source(`candy-${z.len}-${z.r}-${ci}`, () => candyGeometry(z, ci)), o.id)) { n.rotationQuaternion = new Quaternion(); e.parts.push({ n, role: "candy" }); } }
    else if (o.type === "gumball") { const ci = colourIndex(o.id, OBSTACLE_COLOURS.gumball.length); for (const n of inst(source(`gum-${z.r}-${ci}`, () => gumballGeometry(z, ci)), o.id)) e.parts.push({ n, role: "ball" }); }
    else if (o.type === "marshmallow") (z.blocks || []).forEach(([ds, du, dv, h], b) => { const ci = colourIndex(`${o.id}-${b}`, OBSTACLE_COLOURS.block.length); for (const n of inst(source(`block-${h}-${ci}`, () => blockGeometry(h, ci)), `${o.id}-${b}`)) e.parts.push({ n, role: "block", off: [du, dv, ds] }); });
    else if (o.type === "windmill") {
      for (const n of inst(source(`mill-hub-${z.hubR}-${z.post}-${z.postR}`, () => windmillHubGeometry(z)), `${o.id}-hub`)) e.parts.push({ n, role: "fix" });
      for (const n of inst(source(`mill-blades-${z.blades}-${z.len}-${z.bladeR}-${z.hubR}`, () => windmillBladeGeometry(z)), `${o.id}-blades`)) e.parts.push({ n, role: "turn" });
    } else if (o.type === "cane") { for (const n of inst(source(`cane-${z.len}-${z.r}`, () => caneGeometry(z)), o.id)) { n.rotation.z = z.axis === "u" ? -Math.PI / 2 : 0; e.parts.push({ n, role: "body" }); } }
    else if (o.type === "gate") { for (const side of [-1, 1]) for (const n of inst(source(`bar-${z.barW}-${z.h}-${z.depth}`, () => gateBarGeometry(z)), `${o.id}-${side}`)) { n.rotation.y = side < 0 ? Math.PI : 0; e.parts.push({ n, role: "bar", side }); } }
    else if (o.type === "wall") { for (const n of uniqueMesh(`sky-wall-${o.id}`, wallGeometry(z, colourIndex(o.id, 997)))) e.parts.push({ n, role: "body" }); }
    else if (o.type === "swarm") { for (const n of uniqueMesh(`sky-swarm-${o.id}`, swarmGeometry(z))) e.parts.push({ n, role: "turn" }); }
    place(e, o.s / course.speed);
    if (!e.moving) for (const p of e.parts) { p.n.computeWorldMatrix(true); p.n.freezeWorldMatrix(); }
    return e;
  });
  function place(e, T) {
    const o = e.o, mo = obstacleMotion(o, T), z = o.size;
    for (const p of e.parts) {
      const n = p.n;
      if (p.role === "block") { n.position.set(o.u + p.off[0] + mo.du, o.v + p.off[1] + mo.dv, o.s + p.off[2]); continue; }
      if (p.role === "bar") { n.position.set(o.u + p.side * (mo.gap / 2 + z.barW / 2), o.v, o.s); continue; }
      n.position.set(o.u + mo.du, o.v + mo.dv, o.s);
      if (p.role === "turn") n.rotation.z = mo.angle;
      else if (p.role === "candy") { Quaternion.RotationAxisToRef(AX_Z, z.angle || 0, qa); Quaternion.RotationAxisToRef(AX_X, (o.spin || 0) * T, qb); qa.multiplyToRef(qb, n.rotationQuaternion); }
      else if (p.role === "ball") n.rotation.x = (o.spin || 0) * T;
    }
  }

  // ---- gems + sugar sparkles ----
  const gemSrc = meshFrom(scene, "sky-src-gem", gemGeometry(), gemMat), sparkSrc = meshFrom(scene, "sky-src-spark", sparkGeometry(), gemMat);
  gemSrc.setEnabled(false); sparkSrc.setEnabled(false); meshes.push(gemSrc, sparkSrc);
  const gemDefs = course.json.gems || [];
  const gems = gemDefs.map((g, i) => { const n = gemSrc.createInstance(`sky-gem-${i}`); n.parent = root; n.isPickable = false; n.position.set(g.u, g.v, g.s); n.setEnabled(false); return { g, n, on: false }; });
  const sparks = Array.from({ length: SKY_LOOK.sparks }, (_, i) => { const n = sparkSrc.createInstance(`sky-spark-${i}`); n.parent = root; n.isPickable = false; n.setEnabled(false); return { n, life: 0, max: 1, v: [0, 0, 0] }; });
  let nextSpark = 0;

  // ---- the castle and its dock ----
  const CG = castleGeometry(course), castleK = CG.size / CASTLE.ref;
  const castle = meshFrom(scene, "sky-castle", CG.geo, castleMat, { parent: root });
  castle.alwaysSelectAsActiveMesh = true; // (far away and moved every frame: never culled)
  meshes.push(castle);
  let place0 = castlePlace(course, course.start.s);

  // ---- smoke + the flight-path guide (one CPU-filled mesh each) ----
  const sPlan = smokePlan(course), sBuf = smokeBuffers(sPlan);
  fillSmoke(sPlan, 0, { ...castlePlace(course, course.start.s), size: course.castle.size }, [1, 0, 0], [0, 1, 0], sBuf, course.start.s, !!low); // (the sprite uvs are set here once)
  const smoke = new Mesh("sky-smoke", scene);
  { const vd = new VertexData(); vd.positions = sBuf.positions; vd.normals = sBuf.normals; vd.indices = sPlan.indices; vd.colors = sBuf.colors; vd.uvs = sBuf.uvs; vd.applyToMesh(smoke, true); }
  smoke.material = mistMat; smoke.hasVertexAlpha = true; smoke.isPickable = false; smoke.parent = root; smoke.alwaysSelectAsActiveMesh = true;
  meshes.push(smoke);
  const gBuf = guideBuffers();
  const guideMesh = new Mesh("sky-guide", scene);
  { const vd = new VertexData(); vd.positions = gBuf.positions; vd.normals = gBuf.normals; vd.indices = gBuf.indices; vd.colors = gBuf.colors; vd.applyToMesh(guideMesh, true); }
  guideMesh.material = glowMat; guideMesh.hasVertexAlpha = true; guideMesh.isPickable = false; guideMesh.parent = root; guideMesh.alwaysSelectAsActiveMesh = true;
  guideMesh.renderingGroupId = 1; // (after everything else, the smoke included: the triangles are never painted over)
  meshes.push(guideMesh);
  const guideMemo = new Map();
  let guideInfo = { trail: { len: 0, shown: 0 }, halos: [], triangles: [] };

  // ---- the balloon (the T154 model without its mooring ropes / pegs) ----
  const plan = { ...balloonPlan({ balloon: { x: 0, z: 0, door: 90 }, tier3: { top: 0 } }), moors: [], pegs: [] }; // (door bearing 90 = +z: the basket's door looks forward, away from the camera)
  const balloon = buildBalloon(scene, plan, { opaque: candyMat, glaze: glazeMat, field: null, shadows: false, envelopeAlpha: SKY_LOOK.envelopeAlpha });
  const bRoot = new TransformNode("sky-balloon", scene); bRoot.parent = root; // at the hit body's centre (it leans / pitches about it)
  const bModel = new TransformNode("sky-balloon-model", scene); bModel.parent = bRoot; bModel.position.y = -BODY.footBelow; // the basket's floor
  for (const m of balloon.meshes) { m.unfreezeWorldMatrix(); m.parent = bModel; m.isPickable = false; }
  balloon.setVisible(true);
  const koyAnchor = new TransformNode("sky-koy", scene); koyAnchor.parent = bModel; koyAnchor.position.y = BALLOON.basket.floor + SKY_LOOK.koyLift;
  materials.push(balloon.material); // (matDessertCotton: disposed by balloon.dispose)

  // ---- per frame ----
  const camR = new Vector3(), camU = new Vector3(), tmpR = [1, 0, 0], tmpU = [0, 1, 0], camC = [0, 0, 0];
  let blinkOn = true, clock = 0, lowNow = !!low;
  const on = (x, want) => { if (x.on !== want) { x.on = want; return true; } return false; };
  const api = {
    root, koyAnchor, balloon, balloonRoot: bRoot, meshes, materials,
    tris: { floor: floorGeo.tris, castle: CG.tris, smoke: sPlan.tris, guide: gBuf.tris, balloon: balloon.tris },
    setLow(v) { lowNow = !!v; },
    /** The balloon at pose (balloonFlight.js flightPose) and every moving thing at course clock T. view: { f, pose, T, dt, t (wall clock), camera, collected (gem flags), guide (balloonFlight.js flightGuide, or null: nothing shown) }. */
    update({ f, pose, T, dt, camera, collected, guide }) {
      clock += dt;
      const s = f.s, near = (a, b) => b > s - SKY_LOOK.behind && a < s + draw + SKY_LOOK.extra;
      // the balloon: lean (top to +u) and pitch (nose up) about its centre, the wobble on the lean; the envelope sways a little more
      bRoot.position.set(pose.u, pose.v + pose.bob, pose.s);
      bRoot.rotation.z = -(pose.lean + pose.wobble);
      bRoot.rotation.x = -pose.pitch;
      balloon.update(clock, SKY_LOOK.swayAmp);
      // obstacles (only the next stretch: the rest is switched off)
      for (const e of obstacles) {
        const want = near(e.o.s0 - 30, e.o.s1 + 30);
        if (on(e, want)) for (const p of e.parts) p.n.setEnabled(want);
        if (want && e.moving) place(e, T);
      }
      for (const c of clouds) { const want = near(c.d.s - c.d.r, c.d.s + c.d.r); if (on(c, want)) c.n.setEnabled(want); }
      for (const a of arches) { const want = near(a.s0, a.s1); if (on(a, want)) for (const n of a.ns) n.setEnabled(want); }
      for (let i = 0; i < gems.length; i++) {
        const G = gems[i], want = !(collected && collected[i]) && near(G.g.s - 1, G.g.s + 1);
        if (on(G, want)) G.n.setEnabled(want);
        if (want) { G.n.position.y = G.g.v + 0.3 * Math.sin(clock * 1.8 + i * 1.7); G.n.rotation.y = clock * 1.3 + i; }
      }
      for (const p of sparks) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { p.n.setEnabled(false); continue; }
        p.v[1] -= 4 * dt;
        p.n.position.addInPlaceFromFloats(p.v[0] * dt, p.v[1] * dt, p.v[2] * dt);
        p.n.scaling.setAll(Math.max(0.05, p.life / p.max));
        p.n.rotation.y += dt * 4;
      }
      // the castle (castleView rule) and the smoke round it; the cloud sea drifts
      place0 = castlePlace(course, s);
      castle.position.set(place0.u, place0.v, place0.s);
      castle.scaling.setAll(place0.scale * castleK);
      if (camera) { // the camera's right / up in the course frame (the root only turns about y)
        camera.getDirectionToRef(Vector3.Right(), camR); camera.getDirectionToRef(Vector3.Up(), camU);
        const yaw = L.yaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
        tmpR[0] = camR.x * c - camR.z * sn; tmpR[1] = camR.y; tmpR[2] = camR.x * sn + camR.z * c;
        tmpU[0] = camU.x * c - camU.z * sn; tmpU[1] = camU.y; tmpU[2] = camU.x * sn + camU.z * c;
        const dx = camera.position.x - (L.x || 0), dz = camera.position.z - (L.z || 0); // the camera in the course frame [s, u, v]
        camC[0] = dx * sn + dz * c; camC[1] = dx * c - dz * sn; camC[2] = camera.position.y - (L.y || 0);
      } else { camC[0] = s - 38; camC[1] = pose.u; camC[2] = pose.v + 8.5; }
      fillSmoke(sPlan, clock, { ...place0, size: CG.size }, tmpR, tmpU, sBuf, s, lowNow);
      smoke.updateVerticesData("position", sBuf.positions, false, false);
      smoke.updateVerticesData("color", sBuf.colors, false, false);
      guideInfo = fillGuide(f, guide || null, guideMemo, { dt, clock, T, cam: camC, right: tmpR, up: tmpU, gemBob: (i) => 0.3 * Math.sin(clock * 1.8 + i * 1.7) }, gBuf);
      guideMesh.updateVerticesData("position", gBuf.positions, false, false);
      guideMesh.updateVerticesData("color", gBuf.colors, false, false);
      cloudTex.uOffset = 0.25 + ((clock * SKY_LOOK.floorDrift) % 1);
    },
    /** The balloon (+ Koy) shown or hidden (the soft blink after a bump). */
    setBalloonShown(v) { if (blinkOn === v) return; blinkOn = v; bModel.setEnabled(v); },
    /** A burst of sugar sparkles at course point (s, u, v): n of them flying out at `speed` m/s. */
    burst(s, u, v, n = 10, speed = 6) {
      for (let k = 0; k < n; k++) {
        const p = sparks[nextSpark]; nextSpark = (nextSpark + 1) % sparks.length;
        const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.3) * Math.PI * 0.8, sp = speed * (0.5 + Math.random() * 0.6);
        p.v = [Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 2, Math.sin(a) * Math.cos(b) * sp];
        p.life = p.max = 0.6 + Math.random() * 0.4;
        p.n.position.set(u, v, s); p.n.scaling.setAll(1); p.n.setEnabled(true);
      }
    },
    /** World point of a course point (for the blob shadow and the HUD). */
    floorTop: floorGeo.extent.top + (L.y || 0),
    info() {
      const count = (list) => list.filter((x) => x.on).length;
      return { obstacles: count(obstacles), obstacleTotal: obstacles.length, clouds: count(clouds), arches: count(arches), gems: count(gems), sources: sources.size, castle: { ...place0 }, smoke: { tris: sPlan.tris, castle: sPlan.castle, wisps: sPlan.wisps, low: lowNow }, guide: guideInfo, materials: materials.map((m) => m.name), meshes: meshes.length, tris: api.tris };
    },
    dispose() {
      for (const p of sparks) p.n.dispose();
      for (const G of gems) G.n.dispose();
      for (const e of obstacles) for (const p of e.parts) p.n.dispose();
      for (const c of clouds) c.n.dispose();
      for (const a of arches) for (const n of a.ns) n.dispose();
      for (const m of meshes) if (!m.isDisposed()) m.dispose();
      balloon.dispose();
      koyAnchor.dispose(); bModel.dispose(); bRoot.dispose(); root.dispose();
      for (const m of materials) if (m !== balloon.material) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
  return api;
}
const AX_X = new Vector3(1, 0, 0), AX_Z = new Vector3(0, 0, 1), qa = new Quaternion(), qb = new Quaternion();

// T136: Babylon side of a Dessert Town spoke's look (the plan and geometry are pure: riverbank.js for Spoke 1). Same streaming idea as the
// Snow Mountain decor (decorSnow.js): built per RB.cell m cell near Mikoy, dropped when far; two meshes a cell (opaque, glaze). Plus the hub's
// sky dome (hubSky.js; the page background is never seen) that follows the camera, and the glaze flow loop.
// T137: Spoke 2 Marshmallow Meadow (meadow.js) adds a fourth material for the jelly lanterns (matSpokeGlow, made only for a look with `glow`).
// T138: Spoke 3 Cupcake Cliffs (cliffs.js) uses the same materials (its glow = the cave's sprinkle lights); its plan's groundAt is passed on.
// T139: Spoke 4 Crumbly Biscuit Ruins (ruins.js) too (no glow; the glaze = the golden crumbs, dull; a few turning pinwheel meshes).
// T139b: a look may also have `biscuit` (a texture image function): its cells' `biscuit` geometry (uvs) is drawn with one more material,
// matSpokeBiscuit (the baked biscuit texture, biscuitTex.js; made here once, never cloned, the light plugin at creation, warmed; receivers +
// blob-shadow surfaces: the walkable graham tops are in it). The ruins' crumble tiles, spans and the moving slab (actors/hazards.js) share it.
// T140: Spoke 5 Candy Cane Sky-Bridge (skybridge.js): the glaze = the cotton-candy cloud floor far below (cloudTex.js, dull, drifting very
// slowly), the biscuit material for its baked deck planks, a turning pinwheel on the carousel's post (spinners); `ownDecks`: the look draws
// the stage's ribbons itself (the plank decks), so stage.js builds no chunk meshes for them (createSpokeDecor(...).ownsDecks).
// Render rules (T48 / T49): the three materials are made ONCE here (never cloned), each with the light plugin at creation (seeThrough), and
// one hidden sample mesh per material is registered with warmSample() so warmShaders compiles them before play (also right after a hub <->
// spoke swap: the stage is built, then warmed, then played). No collision, not pickable, no shadows.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { seeThrough, warmSample, shadowReceiver, shadowDecorCaster, naturalMaterial, HIDDEN_LAYER } from "../pieces.js";
import { TRACE } from "./kit.js"; // T143: the cells are built with their part names (caster kinds, the ground for the contact blobs)
import { aoSteps, runSteps, castGeo, nearMask } from "./ao.js"; // T143: baked AO, contact blobs, shadow-only prop casters
import { bumpFrom } from "./bump.js"; // T143: the bump maps of the glaze / biscuit textures
import { LOOK_LIGHT, NEAR_PATH } from "./lookLight.js";
import { hubSkyGeometry, SKY } from "./hubSky.js";
import { riverbankPlan, buildRiverbankCell, flowImage, RB } from "./riverbank.js";
import { meadowPlan, buildMeadowCell, MB } from "./meadow.js"; // T137: Spoke 2 Marshmallow Meadow
import { cliffsPlan, buildCliffsCell, CB } from "./cliffs.js"; // T138: Spoke 3 Cupcake Cliffs
import { creamImage } from "./creamTex.js"; // T138b: the cliffs' organic strawberry-vanilla cream (its glaze texture)
import { ruinsPlan, buildRuinsCell, RU, pinwheelGeo } from "./ruins.js"; // T139: Spoke 4 Crumbly Biscuit Ruins
import { crumbImage } from "./crumbTex.js"; // T139: the ruins' golden crumbs (its glaze texture)
import { biscuitImage } from "./biscuitTex.js"; // T139b: the ruins' baked biscuit surface (matSpokeBiscuit)
import { skyPlan, buildSkyCell, SB } from "./skybridge.js"; // T140: Spoke 5 Candy Cane Sky-Bridge
import { cloudImage } from "./cloudTex.js"; // T140: the sky-bridge's cotton-candy cloud floor (its glaze texture)

// T137: a look may also have `glow` (its cells return a `glow` geometry: drawn with matSpokeGlow, lit by itself: the jelly lanterns) and `track`
// (its receiving meshes are blob-shadow surfaces too: the meadow's marshmallow blocks, islands, gumdrops and pillars stand on invisible
// barrier colliders, so the blob ray needs a mesh to land on when the near shadows are off).
export const SPOKE_LOOKS = {
  riverbank: { plan: riverbankPlan, cell: buildRiverbankCell, size: RB.cell, flow: flowImage, rate: RB.flow.rate },
  meadow: { plan: meadowPlan, cell: buildMeadowCell, size: MB.cell, flow: flowImage, rate: MB.flow.rate, glow: true, track: true },
  // T138: the cliffs' plan also has groundAt (the cream in the pits / cracks: a fall floor, stage.groundAt). T138b: its glaze texture is the
  // marbled cream (creamTex.js) instead of the caramel's flow glints; the same one material, the same scroll (CB.flow.rate)
  cliffs: { plan: cliffsPlan, cell: buildCliffsCell, size: CB.cell, flow: creamImage, rate: CB.flow.rate, glow: true, track: true },
  // T139: the ruins' glaze texture is the golden crumbs (crumbTex.js; it does not scroll: rate 0, and a dull sheen: `dull`); `spinners` = the
  // plan's peppermint pinwheels that turn (one small mesh each, matSpokeSugar, made here with the look, so the warm-up sees them)
  ruins: { plan: ruinsPlan, cell: buildRuinsCell, size: RU.cell, flow: crumbImage, rate: RU.flow.rate, track: true, dull: true, spinners: true, biscuit: biscuitImage },
  // T140: the sky-bridge: its glaze is the cloud floor (cloudTex.js, dull: soft, no sheen), its decks the stage's own ribbons (ownDecks)
  sky: { plan: skyPlan, cell: buildSkyCell, size: SB.cell, flow: cloudImage, rate: SB.flow.rate, track: true, dull: true, spinners: true, biscuit: biscuitImage, ownDecks: true },
};
const BUILD_R = 130, KEEP_R = 190; // metres from Mikoy: build the cells inside, drop them outside (the pastel haze hides beyond ~150 m)
// T143: the natural light of a look (lookLight.js): every cell's colours get baked AO (ao.js; the look builders keep their palette colours: the
// pass runs here, on the cell's fresh geometry) and contact blobs under the props of LOOK_LIGHT[look].blobs near the path; its opaque and glaze
// meshes receive the near shadow (as recv / sugar / biscuit already did); the props of LOOK_LIGHT[look].cast near the path go into one
// shadow-only mesh a cell (HIDDEN_LAYER, pieces.js shadowDecorCaster: drawn only into the shadow map, by the stage's decor-caster cap). A
// cell built while she walks (130 m ahead, in the haze) is drawn at once and gets its AO a few milliseconds a frame (AO_MS) afterwards; the
// first cells of a load, and those built after a jump (a checkpoint, a teleport), get it before they are drawn.
const AO_MS = 3, JUMP = 25;
const BLOB_GAP = 1.2, BLOBS_PER_CELL = 70;

function meshOf(scene, name, g, mat, { uvs = false, frozen = true } = {}) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices;
  if (g.colors) vd.colors = g.colors; // (T143: a shadow-only caster has none)
  if (uvs && g.uvs) vd.uvs = g.uvs;
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.checkCollisions = false;
  if (frozen) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
  return m;
}
// T143: a bump (normal) map texture of bump.js (seamless, wraps, mipmapped); one per material, made with it, never cloned
function bumpTexture(scene, nm, name) {
  const t = RawTexture.CreateRGBATexture(nm.data, nm.w, nm.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = name; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; t.level = nm.level;
  return t;
}
// T143: a cell mesh's vertex data again (its baked colours; the opaque one with its contact blobs): the same attributes, so the same shader
function refill(m, g, uvs) {
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  if (uvs && g.uvs) vd.uvs = g.uvs;
  vd.applyToMesh(m);
}
// T143: the contact blobs join the opaque geometry (kit format, no uvs there)
function appendBlobs(dst, src) {
  const k0 = dst.positions.length / 3;
  for (const key of ["positions", "normals", "colors"]) for (const v of src[key]) dst[key].push(v);
  for (const i of src.indices) dst.indices.push(i + k0);
}
const tinyBuf = (uv) => ({ positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], indices: [0, 1, 2], ...(uv ? { uvs: [0.5, 0.15, 0.5, 0.15, 0.5, 0.15] } : {}) });

/**
 * createSpokeDecor(scene, { look, stage, sky, fog }) -> { update(x, z), counts(), dispose(), plan, shade: null }
 *   look  = the stage file's "spokeLook" ("riverbank"); stage = the assembled stage (+ key); sky = [top, bottom]; fog = the fog colour.
 */
export function createSpokeDecor(scene, { look, stage, sky, fog }) {
  const L = SPOKE_LOOKS[look];
  if (!L) throw new Error(`Unknown spoke look "${look}"`);
  const plan = L.plan(stage);
  // matSpokeSky first (the lowest material id of the spoke look: painted before the world). Unlit vertex colours, no fog, no depth write.
  const skyMat = new StandardMaterial("matSpokeSky", scene);
  skyMat.diffuseColor = Color3.Black(); skyMat.emissiveColor = Color3.White(); skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true; skyMat.fogEnabled = false; skyMat.disableDepthWrite = true;
  seeThrough(skyMat);
  const mat = new StandardMaterial("matSpokeOpaque", scene); // like matDessertOpaque: white diffuse, vertex colours, emissive 0.4
  mat.diffuseColor = Color3.White(); mat.emissiveColor = new Color3(0.4, 0.4, 0.4); mat.specularColor = Color3.Black();
  seeThrough(mat);
  const LL = LOOK_LIGHT[look] || {}; // T143
  // T136c: the sugar glaze of the island and the stones: the opaque look with a broad, soft sheen (low specular power, no hard white dot)
  const sugarMat = new StandardMaterial("matSpokeSugar", scene);
  sugarMat.diffuseColor = Color3.White(); sugarMat.emissiveColor = new Color3(0.5, 0.5, 0.5);
  sugarMat.specularColor = new Color3(0.26, 0.22, 0.24); sugarMat.specularPower = 9;
  seeThrough(sugarMat);
  const img = L.flow(); // the look's own flow texture (riverbank.js flowImage; the cliffs: creamTex.js creamImage)
  const glazeTex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  glazeTex.name = "spokeGlazeTex";
  glazeTex.wrapU = glazeTex.wrapV = Texture.WRAP_ADDRESSMODE;
  glazeTex.anisotropicFilteringLevel = 4;
  glazeTex.uOffset = 0.25; // never the identity matrix (another shader variant); the loop keeps it off 0
  const glazeMat = new StandardMaterial("matSpokeGlaze", scene); // like matDessertGlaze (the hub's recipe) with the look's flow texture: the flowing caramel
  glazeMat.diffuseTexture = glazeTex; glazeMat.diffuseColor = Color3.White(); glazeMat.emissiveColor = new Color3(0.62, 0.62, 0.62);
  glazeMat.specularColor = new Color3(0.42, 0.4, 0.4); glazeMat.specularPower = 28;
  if (L.dull) { glazeMat.specularColor = new Color3(0.06, 0.05, 0.04); glazeMat.specularPower = 6; } // T139: crumbs are not glossy (set at creation)
  const glazeBump = LL.glazeBump && img.height ? bumpTexture(scene, bumpFrom(img, LL.glazeBump), "spokeGlazeBump") : null; // T143: the cream folds / crumb lumps / cloud billows
  if (glazeBump) { glazeBump.uOffset = 0.25; glazeMat.bumpTexture = glazeBump; } // (scrolls with the glaze texture: the same offset, never the identity)
  seeThrough(glazeMat);

  // T137: the jelly lanterns' glow (only for a look with `glow`): white diffuse + vertex colours, nearly all emissive (they read as lit at dusk)
  const glowMat = L.glow ? new StandardMaterial("matSpokeGlow", scene) : null;
  if (glowMat) { glowMat.diffuseColor = Color3.White(); glowMat.emissiveColor = new Color3(0.92, 0.92, 0.92); glowMat.specularColor = Color3.Black(); seeThrough(glowMat); }
  // T139b: the baked biscuit (only for a look with `biscuit`): white diffuse x the palette vertex colours x the biscuit multiplier texture, a
  // low baked sheen (no hard dot); the texture never moves (no offset change: one shader variant)
  let biscuitMat = null, biscuitTex = null, biscuitBump = null;
  if (L.biscuit) {
    const bi = L.biscuit();
    biscuitTex = RawTexture.CreateRGBATexture(bi.data, bi.w, bi.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    biscuitTex.name = "spokeBiscuitTex";
    biscuitTex.wrapU = biscuitTex.wrapV = Texture.WRAP_ADDRESSMODE;
    biscuitTex.anisotropicFilteringLevel = 4;
    biscuitMat = new StandardMaterial("matSpokeBiscuit", scene);
    biscuitMat.diffuseTexture = biscuitTex; biscuitMat.diffuseColor = Color3.White(); biscuitMat.emissiveColor = new Color3(0.46, 0.46, 0.46);
    if (LL.biscuitBump && bi.height) { biscuitBump = bumpTexture(scene, bumpFrom(bi, LL.biscuitBump), "spokeBiscuitBump"); biscuitMat.bumpTexture = biscuitBump; } // T143: docker holes, crumbs
    biscuitMat.specularColor = new Color3(0.08, 0.07, 0.06); biscuitMat.specularPower = 8;
    seeThrough(biscuitMat);
  }

  const warm = [meshOf(scene, "spoke-warm-opaque", tinyBuf(false), mat, { frozen: false }), meshOf(scene, "spoke-warm-glaze", tinyBuf(true), glazeMat, { uvs: true, frozen: false }), meshOf(scene, "spoke-warm-sky", tinyBuf(false), skyMat, { frozen: false })];
  warm.push(meshOf(scene, "spoke-warm-recv", tinyBuf(false), mat, { frozen: false }), meshOf(scene, "spoke-warm-sugar", tinyBuf(false), sugarMat, { frozen: false })); // T136c: the shadow-receiving variants
  shadowReceiver(warm[3]); shadowReceiver(warm[4]);
  if (glowMat) warm.push(meshOf(scene, "spoke-warm-glow", tinyBuf(false), glowMat, { frozen: false })); // T137
  if (biscuitMat) { const m = meshOf(scene, "spoke-warm-biscuit", tinyBuf(true), biscuitMat, { uvs: true, frozen: false }); shadowReceiver(m); warm.push(m); } // T139b
  warm[2].applyFog = false;
  { // T143: the glaze as a receiver (the cream pits, the crumb pits, the cloud floor) and the shadow-only decor caster's depth shader
    const m = meshOf(scene, "spoke-warm-glaze-recv", tinyBuf(true), glazeMat, { uvs: true, frozen: false }); shadowReceiver(m); warm.push(m);
    const c = meshOf(scene, "spoke-warm-cast", tinyBuf(false), mat, { frozen: false }); c.layerMask = HIDDEN_LAYER; shadowDecorCaster(c); warm.push(c);
  }
  for (const m of [mat, sugarMat, biscuitMat]) if (m) naturalMaterial(m); // T143: their self-light follows the stage's naturalLight block
  naturalMaterial(glazeMat, glazeBump ? 0.65 : 1); // (a bumped glaze: less self-light, so its folds / lumps / billows show)
  for (const m of warm) { m.setEnabled(false); warmSample(m); } // warmShaders compiles them, then disposes them

  // the sky: the hub's dome and drifting clouds, centred on the camera
  const skyCols = Array.isArray(sky) && sky.length === 2 ? sky : ["#F3A6C6", "#FFDCC0"];
  const skyGeo = hubSkyGeometry({ top: skyCols[0], bottom: skyCols[1], haze: fog || skyCols[1] });
  const skyMeshes = [["spoke-sky", skyGeo.dome], ["spoke-clouds", skyGeo.drift]].map(([name, gb]) => {
    const m = meshOf(scene, name, gb, skyMat, { frozen: false });
    m.infiniteDistance = true; m.alwaysSelectAsActiveMesh = true; m.applyFog = false;
    return m;
  });

  const built = new Map(); // cell key -> { meshes, tris }
  const stats = { tris: 0, blobs: 0, cast: 0 };
  const castKinds = new Set(LL.cast || []), blobKinds = new Set(LL.blobs || []), roofKinds = new Set(LL.roofs || []); // T143
  const near = nearMask(stage.rail || [], NEAR_PATH);
  const jobs = []; // T143: AO still to bake for cells drawn without it: { key, it, entry, parts: [[geo, mesh, uvs]] }
  function ensure(key, sync = true) {
    if (built.has(key)) return;
    if (!plan.cells.has(key)) { built.set(key, { meshes: [], tris: 0 }); return; }
    const traced = TRACE.on;
    TRACE.on = true; // T143: the part name of every triangle (the caster kinds, the ground under the contact blobs)
    let g;
    try { g = L.cell(plan, key); } finally { TRACE.on = traced; }
    const meshes = [];
    // T143: the AO pass (field over every part, baked into all but the self-lit glow) and the contact blobs (into the opaque mesh)
    const cellItems = plan.cells.get(key).items || [];
    const spots = [];
    for (const it of cellItems) {
      if (!blobKinds.has(it.kind) || typeof it.x !== "number" || !near.has(it.x, it.z) || spots.length >= BLOBS_PER_CELL) continue;
      if (spots.some((q) => Math.hypot(q.x - it.x, q.z - it.z) < BLOB_GAP)) continue;
      spots.push({ x: it.x, z: it.z });
    }
    const blobGeo = { positions: [], normals: [], colors: [], indices: [], counts: {} };
    const parts = [g.opaque, g.glaze, g.recv, g.sugar, g.biscuit].filter((p) => p && p.indices.length);
    const job = aoSteps([...parts, ...(g.glow && g.glow.indices.length ? [g.glow] : [])], parts, { spots, blobDst: blobGeo });
    const withBlobs = () => { if (blobGeo.indices.length) appendBlobs(g.opaque, blobGeo); stats.blobs += blobGeo.indices.length / 3; };
    if (sync) { runSteps(job); withBlobs(); }
    { // T143: the props near the path as one shadow-only caster mesh (drawn only into the near shadow map)
      const cg = castGeo([g.opaque, g.sugar, g.recv, g.biscuit, g.glaze], castKinds, near, roofKinds);
      if (cg.tris) {
        const m = meshOf(scene, `spoke-decor-${key}-cast`, { ...cg, colors: null }, mat);
        m.layerMask = HIDDEN_LAYER;
        shadowDecorCaster(m);
        meshes.push(m);
        stats.cast += cg.tris;
      }
    }
    let opaqueMesh = null, glazeMesh = null;
    if (g.opaque.indices.length) { opaqueMesh = meshOf(scene, `spoke-decor-${key}-opaque`, g.opaque, mat); shadowReceiver(opaqueMesh); meshes.push(opaqueMesh); } // T143: receives (the walls and ground beside the path)
    if (g.glaze.indices.length) { glazeMesh = meshOf(scene, `spoke-decor-${key}-glaze`, g.glaze, glazeMat, { uvs: true }); shadowReceiver(glazeMesh); meshes.push(glazeMesh); }
    for (const [part, gg, mm] of [["recv", g.recv, mat], ["sugar", g.sugar, sugarMat]]) { // T136c: they receive Mikoy's shadow (the blob fades out there, main.js updateShadow)
      if (!gg || !gg.indices.length) continue;
      const m = meshOf(scene, `spoke-decor-${key}-${part}`, gg, mm);
      shadowReceiver(m);
      if (L.track) m.metadata = { track: true }; // T137: Mikoy's blob-shadow ray lands on it (and the camera keeps out of it)
      meshes.push(m);
    }
    if (glowMat && g.glow && g.glow.indices.length) meshes.push(meshOf(scene, `spoke-decor-${key}-glow`, g.glow, glowMat)); // T137
    if (biscuitMat && g.biscuit && g.biscuit.indices.length) { // T139b: the baked biscuit surfaces (receiving, a blob-shadow surface)
      const m = meshOf(scene, `spoke-decor-${key}-biscuit`, g.biscuit, biscuitMat, { uvs: true });
      shadowReceiver(m);
      if (L.track) m.metadata = { track: true };
      meshes.push(m);
    }
    const entry = { meshes, tris: g.tris };
    built.set(key, entry);
    if (!sync) { // T143: drawn now, its AO a few steps a frame (then the meshes get the baked colours: same attributes, no new shader)
      const byGeo = new Map(meshes.map((m) => [m.name.slice(m.name.lastIndexOf("-") + 1), m]));
      jobs.push({ key, it: job, entry, done: () => {
        withBlobs();
        for (const [name, geo, uvs] of [["opaque", g.opaque, false], ["glaze", g.glaze, true], ["recv", g.recv, false], ["sugar", g.sugar, false], ["biscuit", g.biscuit, true]]) {
          const m = byGeo.get(name);
          if (m && !m.isDisposed() && geo) refill(m, geo, uvs);
        }
      } });
    }
  }
  function flushJobs(ms) { // T143: run the queued AO jobs (ms = the time budget; Infinity = all of them now)
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < ms) {
      const j = jobs[0];
      if (built.get(j.key) !== j.entry) { jobs.shift(); continue; } // the cell was dropped meanwhile
      const r = j.it.next();
      if (r.done) { jobs.shift(); j.done(); }
    }
  }
  let lastX = null, lastZ = null;
  function update(x, z) {
    const C = L.size;
    const jump = lastX === null || Math.hypot(x - lastX, z - lastZ) > JUMP; // T143: the first update of a load, a checkpoint, a teleport
    lastX = x; lastZ = z;
    if (jump) flushJobs(Infinity);
    const c0x = Math.floor((x - BUILD_R) / C), c1x = Math.floor((x + BUILD_R) / C), c0z = Math.floor((z - BUILD_R) / C), c1z = Math.floor((z + BUILD_R) / C);
    for (let i = c0x; i <= c1x; i++) for (let j = c0z; j <= c1z; j++) {
      const cx = (i + 0.5) * C, cz = (j + 0.5) * C;
      if (Math.hypot(Math.max(0, Math.abs(cx - x) - C / 2), Math.max(0, Math.abs(cz - z) - C / 2)) <= BUILD_R) ensure(`${i},${j}`, jump);
    }
    for (const [key, b] of built) {
      const [i, j] = key.split(",").map(Number), cx = (i + 0.5) * C, cz = (j + 0.5) * C;
      if (Math.hypot(Math.max(0, Math.abs(cx - x) - C / 2), Math.max(0, Math.abs(cz - z) - C / 2)) > KEEP_R) { b.meshes.forEach((m) => m.dispose()); built.delete(key); }
    }
    stats.tris = [...built.values()].reduce((n, b) => n + b.tris, 0);
  }
  // T139: the turning peppermint pinwheels (a wheel standing on edge turns round its own axis, a flat one round the vertical)
  const spinners = (L.spinners && Array.isArray(plan.spinners) ? plan.spinners : []).map((sp, i) => {
    const m = meshOf(scene, `spoke-spinner-${i}`, pinwheelGeo(sp.r, { flat: !!sp.flat }), sugarMat, { frozen: false });
    m.position.set(sp.x, sp.y, sp.z);
    m.rotation.y = sp.flat ? 0 : (sp.yaw || 0) + Math.PI / 2; // (an edge-on wheel faces the path)
    return { m, sp, dir: i % 2 ? 1 : -1 };
  });
  // the loops: one u offset for every glaze surface (the look's rate), the high clouds drift
  let clock = 0;
  const loop = scene.onBeforeRenderObservable.add(() => {
    clock += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    const u = (clock * L.rate) % 1;
    glazeTex.uOffset = u < 1e-4 ? 1e-4 : u;
    if (glazeBump) glazeBump.uOffset = glazeTex.uOffset; // T143: the bump scrolls with its texture
    if (jobs.length) flushJobs(AO_MS); // T143: the AO of cells built ahead
    skyMeshes[1].rotation.y = clock * SKY.driftRate;
    for (const s of spinners) { if (s.sp.flat) s.m.rotation.y = clock * 0.9 * s.dir; else s.m.rotation.z = clock * 1.3 * s.dir; } // T139
  });
  return {
    shade: null,
    plan,
    groundAt: typeof plan.groundAt === "function" ? plan.groundAt : null, // T138: a look's fall floor (Cupcake Cliffs: the cream in the pits and cracks)
    ownsDecks: !!L.ownDecks, // T140: the look draws the stage's ribbons (stage.js leaves them out of the chunk meshes)
    update,
    counts: () => ({ cells: built.size, triangles: stats.tris, skyTriangles: skyGeo.tris, ground: 0, billboards: 0, meshes: [...built.values()].reduce((n, b) => n + b.meshes.length, 0), blobTris: stats.blobs, castTris: stats.cast, aoJobs: jobs.length }),
    dispose() {
      scene.onBeforeRenderObservable.remove(loop);
      jobs.length = 0; // T143
      for (const b of built.values()) b.meshes.forEach((m) => m.dispose());
      built.clear();
      skyMeshes.forEach((m) => m.dispose());
      spinners.forEach((s) => s.m.dispose()); // T139
      for (const m of warm) if (!m.isDisposed()) m.dispose();
      skyMat.dispose(); mat.dispose(); sugarMat.dispose(); glazeMat.dispose(); glazeTex.dispose();
      if (glowMat) glowMat.dispose();
      if (biscuitMat) { biscuitMat.dispose(); biscuitTex.dispose(); } // T139b
      if (biscuitBump) biscuitBump.dispose(); // T143
      if (glazeBump) glazeBump.dispose();
    },
  };
}

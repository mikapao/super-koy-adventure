import { Scene } from "@babylonjs/core/scene";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { buildPiece, buildGoal, buildCheckpoint, seeThrough } from "./pieces.js";
import { createWorld } from "./collision.js";
import { gatePieces } from "../logic/gate.js";
import { resolveTheme } from "./themes.js";
import { assembleStage } from "./assemble.js";
import { assembleArea, clampToArea } from "./area.js";
import { buildGreybox } from "./village/greybox.js";
import { createChunks } from "./chunks.js";
import { createDecor } from "./decor/index.js";
import { createWalkTest } from "./decor/edging.js";
import { createSnowDecor } from "./decorSnow.js"; // T108
import { buildSnowfall } from "./village/snowfall.js"; // T108
import { assembleHub, clampToHub } from "./dessert/hubPlan.js"; // T133: the Dessert Town hub
import { buildHubLook } from "./dessert/hubGeo.js"; // T133
import { keyGeometry } from "./dessert/keyGeo.js"; // T135: the spoke key
import { keySpot, keyPose } from "../logic/dessertKeys.js"; // T135
import { createSpokeDecor } from "./dessert/spokeDecor.js"; // T136: a Dessert Town spoke's look (Spoke 1 Caramel Riverbank)

// Fetches a stage JSON from public/stages/<id>.json.
export async function fetchStage(id) {
  const res = await fetch(`${import.meta.env.BASE_URL}stages/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error(`Stage "${id}" not found`);
  return res.json();
}

// Builds a stage from its JSON (raw `pieces`, or `sections` assembled by assemble.js). `playerSpec` is config.player (for the collision world).
// Static pieces (floors, ramps, walls) are merged into one mesh per material per chunk (chunks.js), so the
// active part of a stage is a handful of draw calls. Returns:
//   { world, rail, checkpoints, goal, enemyDefs, gemDefs, animalDefs, moverDefs, rollerDefs, update(x, z), chunkCounts(), decorCounts(), dispose(),
//     id, name, theme, spawn, killY, pieces }
// moverDefs / rollerDefs = moving platform and rolling lane defs (logic/movers.js); drawn by actors/hazards.js.
// rail = [[x, y, z], ...] for logic/rail.js; checkpoints = [{ x, y, z, radius, lit, setLit(on) }];
// goal = { x, y, z, radius, height }; enemyDefs = the stage's enemy spawn definitions (built in T08).
export function buildStage(scene, stageJson, playerSpec) {
  if (stageJson && stageJson.kind === "hub") return buildHubStage(scene, assembleHub(stageJson), stageJson, playerSpec); // T133
  const isArea = !!stageJson && stageJson.kind === "area"; // T81: an area stage (the snow village), not a rail path
  const stage = isArea ? assembleArea(stageJson) : assembleStage(stageJson); // `sections` stages -> pieces/rail/...; raw `pieces` stages unchanged
  let theme = resolveTheme(stage.theme); // name or old object form -> full theme
  if (!isArea) { // T108: a rail stage may take the village dusk: "fog" { color, density } (exp2), "light" {...} and "sky" [top, bottom] in its file
    const fog = stageJson.fog && stageJson.fog.color ? { fog: stageJson.fog.color, fogMode: "exp2", fogDensity: stageJson.fog.density ?? 0.0045 } : null;
    const light = stageJson.light ? { light: { ...theme.light, ...stageJson.light } } : null;
    const sky = Array.isArray(stageJson.sky) && stageJson.sky.length === 2 ? { sky: stageJson.sky } : null;
    theme = { ...theme, ...(fog || {}), ...(light || {}), ...(sky || {}) };
  }
  // T136: a Dessert Town spoke with its own look ("spokeLook", e.g. "riverbank"): the look draws the edges (no hedge / log edging), the file
  // may tint the trail texture ("trail": the biome's palette), and its decor (createSpokeDecor below) replaces the forest decor.
  const spokeLook = !isArea && typeof stageJson.spokeLook === "string" ? stageJson.spokeLook : null;
  if (spokeLook) theme = { ...theme, noEdging: true, ...(stageJson.trail ? { trail: { ...theme.trail, ...stageJson.trail } } : {}) };
  const nodes = [];
  if (isArea) {
    // T86: an area stage may ask for exponential fog ("fog": { "color", "density" }); rail stages and the forest keep their linear fog
    const fog = stageJson.fog && stageJson.fog.color ? { fog: stageJson.fog.color, fogMode: "exp2", fogDensity: stageJson.fog.density ?? 0.0045 } : null;
    // T91: an area stage may also override the theme's lights ("light": { sunDir, sunColor, sunIntensity, sky, ground, hemiIntensity, rimColor, rimIntensity }): the village dusk
    const light = stageJson.light ? { light: { ...theme.light, ...stageJson.light } } : null;
    return buildAreaStage(scene, stage, { ...theme, ...(fog || {}), ...(light || {}) }, playerSpec);
  }

  // Meshes are built per ~40 m chunk of rail (chunks.js); only chunks near Mikoy are enabled. Barriers and seams
  // (invisible collision-only pieces) are skipped by the chunk planner. v2 ribbons are cut into ribbon parts by the
  // planner and drawn by pieces.js (T35: earth & grass trail, natural edging along closed edges, stone stepping
  // stones and blocks); `walkable` tells the edging where the path carries on (joins, openings, bridge mouths).
  const v2 = (p) => p.type === "ribbon" || p.type === "ribbonPart" || p.type === "disc" || p.type === "obox";
  // Decor (decor/): trees, mushrooms, crystal flowers beside the path (3D near it, billboards further out), the
  // forest floor and the treeline backdrop (T31b). Stage `decor`: { density?, seed? } or false; forest-themed stages
  // get it by default (density 1).
  const decorSpec = stage.decor === false ? null : stage.decor && typeof stage.decor === "object" ? stage.decor : stage.theme === "forest" ? {} : null;
  const snowBiomes = !decorSpec && stageJson.biomes ? createSnowDecor(scene, { rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]), pieces: stage.pieces, checkpoints: stage.checkpoints, crystals: stage.crystals || [], seed: stageJson.biomes.seed ?? 5 }) : null; // T108: snow biomes
  const snowfall = stageJson.snowfall ? buildSnowfall(scene) : null; // T108: the village snowfall (material made here, before the shader warm-up)
  const spokeDecor = !decorSpec && !snowBiomes && spokeLook ? createSpokeDecor(scene, { look: spokeLook, stage: { ...stage, key: stageJson.key || null }, sky: theme.sky, fog: theme.fog }) : null; // T136
  const decor = snowBiomes || spokeDecor || (decorSpec ? createDecor(scene, {
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]), pieces: stage.pieces, stageId: stage.id, theme, killY: stage.killY,
    density: Number.isFinite(decorSpec.density) ? decorSpec.density : 1, seed: Number.isFinite(decorSpec.seed) ? decorSpec.seed : 1,
    brooks: stage.brooks || [], // T56: stream crossings at gapRun gaps
  }) : null);
  // T43: the trail and edging take the canopy shade from the decor (Commander wiring).
  const ctx = { walkable: stage.pieces.some(v2) ? createWalkTest(stage.pieces) : null, shade: decor ? decor.shade : null };
  const chunks = createChunks({
    pieces: spokeDecor && spokeDecor.ownsDecks ? stage.pieces.filter((p) => p.type !== "ribbon") : stage.pieces, // T140: a spoke look that draws its own decks (the sky-bridge): no chunk meshes for the ribbons
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    stageId: stage.id,
    buildPiece(p, i) {
      // A grey-box piece may name a theme colour role (e.g. "platform") instead of a colour; v2 pieces are textured
      // (an explicit `color` tints them).
      const piece = !p.color && p.role && theme[p.role] && !v2(p) ? { ...p, color: theme[p.role] } : p;
      if (v2(piece)) return buildPiece(scene, piece, theme, i, ctx);
      return piece.type === "ramp" && Math.abs(piece.to.z - piece.from.z) > 1e-9
        ? buildTurnedRamp(scene, piece, theme, i)
        : buildPiece(scene, piece, theme, i);
    },
  });
  chunks.update(stage.spawn.x, stage.spawn.z); // so the start is built before the first frame

  if (decor) decor.update(stage.spawn.x, stage.spawn.z);

  const checkpoints = stage.checkpoints.map((c) => buildCheckpoint(scene, c, theme));
  checkpoints.forEach((c) => nodes.push(...c.meshes));
  const goalVisual = buildGoal(scene, stage.goal);
  nodes.push(...goalVisual.meshes, goalVisual.root);
  const keyLook = stageJson.key && stage.goal ? buildKeyLook(scene, stageJson.key, stage.goal) : null; // T135: a Dessert Town spoke's key

  return {
    id: stage.id,
    name: stage.name,
    theme,
    spawn: stage.spawn,
    killY: stage.killY,
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    pieces: stage.pieces,
    world: createWorld({ player: playerSpec, pieces: stage.pieces.concat(gatePieces(stage.goal)), movers: stage.movers || [] }), // T76: the gate's slabs and pillars are solid
    checkpoints,
    goal: { radius: 1.5, height: 2, ...stage.goal },
    enemyDefs: stage.enemies || [],
    gemDefs: stage.gems || [], // gem spots ({ x, y, z }, y = floor top); drawn by actors/gems.js
    animalDefs: stage.animals || [], // decorative animals ({ kind, x, z, y?, area? }); drawn by actors/animals
    moverDefs: stage.movers || [],
    rollerDefs: stage.rollers || [],
    returnTo: stageJson.returnTo || null, // T135: a Dessert Town spoke: its end gate goes back to { stage, spawn } (no Stage Clear)
    key: keyLook, // T135: the spoke's key ({ n, spot, setGot(on), update(t) }) or null
    // Call with Mikoy's feet (x, z) each frame: enables the chunks within +-80 m of rail distance, disables/disposes the rest.
    update(x, z) { chunks.update(x, z); if (decor) decor.update(x, z); },
    groundAt: snowBiomes ? snowBiomes.groundAt : spokeDecor && spokeDecor.groundAt ? spokeDecor.groundAt : null, // T115: the drawn ground's height (snow stage only; visual, no collision). T138: a spoke look's fall floor (Cupcake Cliffs: the cream in its pits and cracks)
    chunkCounts: () => chunks.counts(),
    decorCounts: () => (decor ? decor.counts() : null), // { items, chunks, built, active, triangles, ground, billboards, meshes }
    dispose() {
      chunks.dispose();
      if (decor) decor.dispose();
      if (snowfall) snowfall.dispose();
      nodes.forEach((m) => m.dispose());
      goalVisual.materials.forEach((m) => m.dispose());
      if (keyLook) keyLook.dispose();
    },
  };
}

// T135: the key floating just before a spoke's end gate (stage file "key": { n, color?, before?, float? }). One mesh and its own vertex-colour
// material (made here, before the shader warm-up, with the light plugin at creation; never cloned). update(t) spins and bobs it; setGot(true)
// hides it (a picked-up key). spot = logic/dessertKeys.js keySpot (where it floats; touchesKey tests against it).
function buildKeyLook(scene, def, goal) {
  const spot = keySpot(goal, def);
  const g = keyGeometry(def.color || "caramel");
  const mat = new StandardMaterial("matDessertKey", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.55, 0.55, 0.55); // a little brighter than the floor: it reads as a treasure
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  const mesh = new Mesh("dessert-key", scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.scaling.set(1.25, 1.25, 1.25);
  mesh.position.set(spot.x, spot.y, spot.z);
  let got = false;
  return {
    n: def.n, spot, tris: g.indices.length / 3, mesh,
    get got() { return got; },
    setGot(on) { got = !!on; mesh.setEnabled(!got); },
    update(t) { if (got) return; const p = keyPose(t); mesh.position.y = spot.y + p.bob; mesh.rotation.y = p.yaw; },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}

// T81: an area stage ("kind": "area", world/area.js). Drawn as the greybox (3 shared materials, all built here, before the
// shader warm-up), no chunks and no decor. No goal (null): no gate, no gate collision. `clamp(pos, radius)` keeps her inside
// the village (main.js calls it after every physics move). Same fields as a rail stage, plus kind, camera, npcSpots, buildings.
function buildAreaStage(scene, stage, theme, playerSpec) {
  const look = buildGreybox(scene, stage);
  return {
    id: stage.id,
    name: stage.name,
    kind: "area",
    theme,
    spawn: stage.spawn,
    killY: stage.killY,
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    pieces: stage.pieces,
    world: createWorld({ player: playerSpec, pieces: stage.pieces, movers: [] }),
    checkpoints: [],
    goal: null,
    camera: stage.camera,
    npcSpots: stage.npcSpots,
    buildings: stage.buildings,
    areaBounds: stage.areaBounds,
    clamp: (pos, radius) => clampToArea(pos, stage.areaBounds, radius),
    enemyDefs: [],
    gemDefs: [],
    animalDefs: [],
    moverDefs: [],
    rollerDefs: [],
    update() {},
    chunkCounts: () => null,
    decorCounts: () => null,
    tris: look.tris,
    dispose() { look.dispose(); },
  };
}

// T133: the Dessert Town hub ("kind": "hub", world/dessert/hubPlan.js): 3 walkable tiers, the entry bridge, the tier rides, 5 spoke gates.
// Drawn by dessert/hubGeo.js (one material, made here before the shader warm-up), no chunks, no decor, no goal. The world holds the lift
// cabin as its one moving platform (main.js drives its time through logic/hubRides.js). Same fields as an area stage (the area camera, the
// clamp) plus `spawns` (named spawn spots), `hub` (ride defs and landmarks) and `look` (setJelly / setCabin / setCogs for the moving parts).
// The stage file may set "fog" { color, density } (exp2), "light" {...} and "sky" [top, bottom] like the other stages.
function buildHubStage(scene, stage, stageJson, playerSpec) {
  let theme = resolveTheme(stage.theme);
  const fog = stageJson.fog && stageJson.fog.color ? { fog: stageJson.fog.color, fogMode: "exp2", fogDensity: stageJson.fog.density ?? 0.0045 } : null;
  const light = stageJson.light ? { light: { ...theme.light, ...stageJson.light } } : null;
  const sky = Array.isArray(stageJson.sky) && stageJson.sky.length === 2 ? { sky: stageJson.sky } : null;
  theme = { ...theme, ...(fog || {}), ...(light || {}), ...(sky || {}) };
  const look = buildHubLook(scene, stage);
  return {
    id: stage.id,
    name: stage.name,
    kind: "hub",
    theme,
    spawn: stage.spawn,
    spawns: stage.spawns,
    killY: stage.killY,
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    pieces: stage.pieces,
    world: createWorld({ player: playerSpec, pieces: stage.pieces, movers: [stage.hub.lift.mover] }),
    checkpoints: [],
    goal: null,
    camera: stage.camera,
    hub: stage.hub,
    look,
    clamp: (pos, radius) => clampToHub(pos, stage.bounds, radius),
    enemyDefs: [],
    gemDefs: [],
    animalDefs: [],
    moverDefs: [], // the lift cabin is drawn by the hub look, not by actors/hazards.js
    rollerDefs: [],
    update() {},
    chunkCounts: () => null,
    decorCounts: () => null,
    tris: look.tris,
    dispose() { look.dispose(); },
  };
}

// A ramp that does not run along x: built along +x by buildPiece (which only handles x ramps), then turned
// about y to face from -> to. Babylon applies the slope (rotation.z) before the heading (rotation.y).
function buildTurnedRamp(scene, p, theme, index) {
  const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
  const run = Math.hypot(dx, dz);
  const local = { ...p, from: { x: 0, y: p.from.y, z: 0 }, to: { x: run, y: p.to.y, z: 0 } };
  const mesh = buildPiece(scene, local, theme, index);
  const along = mesh.position.x; // centre offset along the ramp from its `from` end
  mesh.position.x = p.from.x + (dx / run) * along;
  mesh.position.z = p.from.z + (dz / run) * along;
  mesh.rotation.y = Math.atan2(-dz, dx); // turns local +x onto (dx, dz)
  mesh.computeWorldMatrix(true);
  return mesh;
}

// Sets the CSS sky gradient behind the transparent canvas, and (when a scene is given) the theme's mist.
// Linear fog runs from theme.fogStart to theme.fogEnd metres (defaults 40 / 110); no `fog` colour = no mist.
export function applyTheme(theme, scene) {
  document.body.style.background = `linear-gradient(${theme.sky[0]}, ${theme.sky[1]})`;
  if (!scene) return;
  if (theme.fog && theme.fogMode === "exp2") { // T86: the snow village's horizon haze
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = Color3.FromHexString(theme.fog);
    scene.fogDensity = theme.fogDensity ?? 0.0045;
  } else if (theme.fog) {
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogColor = Color3.FromHexString(theme.fog);
    scene.fogStart = theme.fogStart ?? 40;
    scene.fogEnd = theme.fogEnd ?? 110;
  } else {
    scene.fogMode = Scene.FOGMODE_NONE;
  }
  // T42: per-theme sun (direction, warmth) and sky light. The lights are made by buildLight; absent lights are skipped.
  const lt = theme.light;
  if (!lt) return;
  const sun = scene.getLightByName("sun");
  if (sun && lt.sunDir) {
    sun.direction = new Vector3(...lt.sunDir).normalize();
    if (lt.sunColor) sun.diffuse = Color3.FromHexString(lt.sunColor);
    if (lt.sunIntensity != null) sun.intensity = lt.sunIntensity;
  }
  const rim = scene.getLightByName("rim"); // T91: the village dusk tints / lowers the rim light (Mikoy's back); the other themes keep theirs
  if (rim) {
    if (lt.rimColor) rim.diffuse = Color3.FromHexString(lt.rimColor);
    if (lt.rimIntensity != null) rim.intensity = lt.rimIntensity;
  }
  const sky = scene.getLightByName("sky");
  if (sky) {
    if (lt.sky) sky.diffuse = Color3.FromHexString(lt.sky);
    if (lt.ground) sky.groundColor = Color3.FromHexString(lt.ground);
    if (lt.hemiIntensity != null) sky.intensity = lt.hemiIntensity;
  }
}

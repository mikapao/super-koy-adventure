import { Scene } from "@babylonjs/core/scene";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { buildPiece, buildGoal, buildCheckpoint } from "./pieces.js";
import { createWorld } from "./collision.js";
import { resolveTheme } from "./themes.js";
import { assembleStage } from "./assemble.js";
import { createChunks } from "./chunks.js";
import { createDecor } from "./decor/index.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { flatMaterial } from "./pieces.js";
import { createRibbon, sampleCentreline } from "./ribbon.js";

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
  const stage = assembleStage(stageJson); // `sections` stages -> pieces/rail/...; raw `pieces` stages unchanged
  const theme = resolveTheme(stage.theme); // name or old object form -> full theme
  const nodes = [];

  // Meshes are built per ~40 m chunk of rail (chunks.js); only chunks near Mikoy are enabled. Barriers and seams
  // (invisible collision-only pieces) are skipped by the chunk planner.
  const chunks = createChunks({
    pieces: stage.pieces.flatMap(renderParts), // v2 ribbons are cut into short parts (temporary look, T34)
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    stageId: stage.id,
    buildPiece(p, i) {
      // A piece may name a theme colour role (e.g. "platform") instead of a colour.
      const piece = !p.color && p.role && theme[p.role] ? { ...p, color: theme[p.role] } : p;
      if (piece.type === "ribbonPart" || piece.type === "obox" || piece.type === "disc") return buildV2Piece(scene, piece, theme, i);
      return piece.type === "ramp" && Math.abs(piece.to.z - piece.from.z) > 1e-9
        ? buildTurnedRamp(scene, piece, theme, i)
        : buildPiece(scene, piece, theme, i);
    },
  });
  chunks.update(stage.spawn.x, stage.spawn.z); // so the start is built before the first frame

  // Decor (decor/): trees, mushrooms, crystal flowers beside the path (3D near it, billboards further out), the
  // forest floor and the treeline backdrop (T31b). Stage `decor`: { density?, seed? } or false; forest-themed stages
  // get it by default (density 1).
  const decorSpec = stage.decor === false ? null : stage.decor && typeof stage.decor === "object" ? stage.decor : stage.theme === "forest" ? {} : null;
  const decor = decorSpec ? createDecor(scene, {
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]), pieces: stage.pieces, stageId: stage.id, theme, killY: stage.killY,
    density: Number.isFinite(decorSpec.density) ? decorSpec.density : 1, seed: Number.isFinite(decorSpec.seed) ? decorSpec.seed : 1,
  }) : null;
  if (decor) decor.update(stage.spawn.x, stage.spawn.z);

  const checkpoints = stage.checkpoints.map((c) => buildCheckpoint(scene, c, theme));
  checkpoints.forEach((c) => nodes.push(...c.meshes));
  const goalVisual = buildGoal(scene, stage.goal, theme);
  nodes.push(...goalVisual.meshes, goalVisual.root);

  return {
    id: stage.id,
    name: stage.name,
    theme,
    spawn: stage.spawn,
    killY: stage.killY,
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    pieces: stage.pieces,
    world: createWorld({ player: playerSpec, pieces: stage.pieces, movers: stage.movers || [] }),
    checkpoints,
    goal: { radius: 1.5, height: 2, ...stage.goal },
    enemyDefs: stage.enemies || [],
    gemDefs: stage.gems || [], // gem spots ({ x, y, z }, y = floor top); drawn by actors/gems.js
    animalDefs: stage.animals || [], // decorative animals ({ kind, x, z, y?, area? }); drawn by actors/animals
    moverDefs: stage.movers || [],
    rollerDefs: stage.rollers || [],
    // Call with Mikoy's feet (x, z) each frame: enables the chunks within +-80 m of rail distance, disables/disposes the rest.
    update(x, z) { chunks.update(x, z); if (decor) decor.update(x, z); },
    chunkCounts: () => chunks.counts(),
    decorCounts: () => (decor ? decor.counts() : null), // { items, chunks, built, active, triangles, ground, billboards, meshes }
    dispose() {
      chunks.dispose();
      if (decor) decor.dispose();
      nodes.forEach((m) => m.dispose());
      goalVisual.materials.forEach((m) => m.dispose());
    },
  };
}

// ---- Natural path v2 pieces: TEMPORARY plain look (T34) until T35 draws ribbons with earth & grass ----
// A ribbon becomes parts of about RIBBON_PART m (each with a centre x/z so chunks.js can place it); a part is a
// flat-coloured strip following the centre line and its elevation, with a short skirt hanging down each side.
const RIBBON_PART = 20;
function renderParts(p) {
  if (p.type !== "ribbon") return [p];
  const rb = createRibbon(p);
  if (!rb) return [];
  const samples = sampleCentreline(rb, 0.5);
  const n = Math.max(1, Math.ceil(rb.length / RIBBON_PART)), per = Math.ceil((samples.length - 1) / n);
  const parts = [];
  for (let i = 0; i < samples.length - 1; i += per) {
    const part = samples.slice(i, Math.min(samples.length, i + per + 1));
    const mid = part[Math.floor(part.length / 2)];
    parts.push({ type: "ribbonPart", x: mid.x, y: mid.y, z: mid.z, samples: part, width: p.width, color: p.color, role: p.role || (p.bridge ? "platform" : undefined) });
  }
  return parts;
}

function buildV2Piece(scene, p, theme, index) {
  let mesh;
  if (p.type === "ribbonPart") {
    const hw = p.width / 2, skirt = 0.6;
    const positions = [], normals = [], uvs = [], indices = [];
    // 4 vertices per sample: skirt left, top left, top right, skirt right (left = -x when facing +z).
    p.samples.forEach((q, i) => {
      const lx = -q.tz, lz = q.tx; // unit left (x, z): facing +z gives (-1, 0)
      for (const [k, dy] of [[1, -skirt], [1, 0], [-1, 0], [-1, -skirt]]) {
        positions.push(q.x + lx * hw * k, q.y + dy, q.z + lz * hw * k);
        normals.push(0, 1, 0);
        uvs.push(k > 0 ? 0 : 1, q.s / 4);
      }
      if (i > 0) {
        const a = (i - 1) * 4, b = i * 4;
        for (const [u, v] of [[0, 1], [1, 2], [2, 3]]) {
          indices.push(a + u, b + u, a + v, a + v, b + u, b + v); // both windings: seen from either side
          indices.push(a + u, a + v, b + u, a + v, b + v, b + u);
        }
      }
    });
    mesh = new Mesh(`piece${index}`, scene);
    const vd = new VertexData();
    vd.positions = positions; vd.indices = indices; vd.uvs = uvs;
    VertexData.ComputeNormals(positions, indices, normals);
    vd.normals = normals;
    vd.applyToMesh(mesh);
    mesh.material = flatMaterial(scene, p.color || theme.ground);
  } else if (p.type === "obox") {
    mesh = CreateBox(`piece${index}`, { width: p.w, height: p.h, depth: p.d }, scene);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.yaw || 0;
    mesh.material = flatMaterial(scene, p.color || (p.wall ? theme.wall : theme.ground));
  } else {
    mesh = CreateCylinder(`piece${index}`, { diameter: p.r * 2, height: p.h, tessellation: 9 }, scene);
    mesh.position.set(p.x, p.y, p.z);
    mesh.material = flatMaterial(scene, p.color || theme.ground);
  }
  mesh.metadata = { track: true, wall: !!p.wall };
  mesh.computeWorldMatrix(true);
  return mesh;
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
  if (theme.fog) {
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogColor = Color3.FromHexString(theme.fog);
    scene.fogStart = theme.fogStart ?? 40;
    scene.fogEnd = theme.fogEnd ?? 110;
  } else {
    scene.fogMode = Scene.FOGMODE_NONE;
  }
}

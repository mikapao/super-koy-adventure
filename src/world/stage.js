import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { buildPiece, buildGoal, buildCheckpoint } from "./pieces.js";
import { createWorld } from "./collision.js";
import { resolveTheme } from "./themes.js";
import { assembleStage } from "./assemble.js";

// Fetches a stage JSON from public/stages/<id>.json.
export async function fetchStage(id) {
  const res = await fetch(`${import.meta.env.BASE_URL}stages/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error(`Stage "${id}" not found`);
  return res.json();
}

// Builds a stage from its JSON (raw `pieces`, or `sections` assembled by assemble.js). `playerSpec` is config.player (for the collision world).
// Static pieces (floors, ramps, walls) are merged into one mesh per material, so a whole stage is a
// handful of draw calls. Returns:
//   { world, rail, checkpoints, goal, enemyDefs, gemDefs, dispose(), id, name, theme, spawn, killY, pieces }
// rail = [[x, y, z], ...] for logic/rail.js; checkpoints = [{ x, y, z, radius, lit, setLit(on) }];
// goal = { x, y, z, radius, height }; enemyDefs = the stage's enemy spawn definitions (built in T08).
export function buildStage(scene, stageJson, playerSpec) {
  const stage = assembleStage(stageJson); // `sections` stages -> pieces/rail/...; raw `pieces` stages unchanged
  const theme = resolveTheme(stage.theme); // name or old object form -> full theme
  const nodes = [];

  // One mesh per piece first, then merge by material.
  const byMaterial = new Map();
  stage.pieces.forEach((p, i) => {
    // Invisible collision-only pieces: barriers (tall walls) and seams (assembler, safe ground). Not rendered.
    if (p.barrier || p.seam) return;
    // A piece may name a theme colour role (e.g. "platform") instead of a colour.
    const piece = !p.color && p.role && theme[p.role] ? { ...p, color: theme[p.role] } : p;
    const m = piece.type === "ramp" && Math.abs(piece.to.z - piece.from.z) > 1e-9
      ? buildTurnedRamp(scene, piece, theme, i)
      : buildPiece(scene, piece, theme, i);
    if (!byMaterial.has(m.material)) byMaterial.set(m.material, []);
    byMaterial.get(m.material).push(m);
  });
  let n = 0;
  for (const [material, meshes] of byMaterial) {
    const merged = Mesh.MergeMeshes(meshes, true, false, undefined, false, false);
    merged.name = `stage-${stage.id}-${n++}`;
    merged.material = material;
    merged.metadata = { track: true };
    merged.freezeWorldMatrix();
    merged.computeWorldMatrix(true); // so rays work before the first render
    nodes.push(merged);
  }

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
    world: createWorld({ player: playerSpec, pieces: stage.pieces }),
    checkpoints,
    goal: { radius: 1.5, height: 2, ...stage.goal },
    enemyDefs: stage.enemies || [],
    gemDefs: stage.gems || [], // gem spots from set pieces ({ x, y, z }, y = floor top); not drawn yet
    dispose() {
      nodes.forEach((m) => m.dispose());
      goalVisual.materials.forEach((m) => m.dispose());
    },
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

// Sets the CSS sky gradient behind the transparent canvas.
export function applyTheme(theme) {
  document.body.style.background = `linear-gradient(${theme.sky[0]}, ${theme.sky[1]})`;
}

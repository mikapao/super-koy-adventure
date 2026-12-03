import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { buildPiece, buildGoal, buildCheckpoint } from "./pieces.js";
import { createWorld } from "./collision.js";
import { resolveTheme } from "./themes.js";

// Fetches a stage JSON from public/stages/<id>.json.
export async function fetchStage(id) {
  const res = await fetch(`${import.meta.env.BASE_URL}stages/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error(`Stage "${id}" not found`);
  return res.json();
}

// Builds a stage from its JSON. `playerSpec` is config.player (for the collision world).
// Static pieces (floors, ramps, walls) are merged into one mesh per material, so a whole stage is a
// handful of draw calls. Returns:
//   { world, rail, checkpoints, goal, enemyDefs, dispose(), id, name, theme, spawn, killY, pieces }
// rail = [[x, y, z], ...] for logic/rail.js; checkpoints = [{ x, y, z, radius, lit, setLit(on) }];
// goal = { x, y, z, radius, height }; enemyDefs = the stage's enemy spawn definitions (built in T08).
export function buildStage(scene, stage, playerSpec) {
  const theme = resolveTheme(stage.theme); // name or old object form -> full theme
  const nodes = [];

  // One mesh per piece first, then merge by material.
  const byMaterial = new Map();
  stage.pieces.forEach((p, i) => {
    if (p.barrier) return; // invisible collision wall: collision.js uses the piece, nothing is rendered
    const m = buildPiece(scene, p, theme, i);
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
    dispose() {
      nodes.forEach((m) => m.dispose());
      goalVisual.materials.forEach((m) => m.dispose());
    },
  };
}

// Sets the CSS sky gradient behind the transparent canvas.
export function applyTheme(theme) {
  document.body.style.background = `linear-gradient(${theme.sky[0]}, ${theme.sky[1]})`;
}

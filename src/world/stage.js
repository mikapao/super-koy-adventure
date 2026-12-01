import { buildPiece, buildGoal } from "./pieces.js";

// Fetches a stage JSON from public/stages/<id>.json.
export async function fetchStage(id) {
  const res = await fetch(`${import.meta.env.BASE_URL}stages/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error(`Stage "${id}" not found`);
  return res.json();
}

// Builds the meshes of a stage and returns the data the game needs.
// rail points are converted to [x, y, z] arrays for logic/rail.js.
export function buildStage(scene, stage) {
  const theme = stage.theme;
  stage.pieces.forEach((p, i) => buildPiece(scene, p, theme, i));
  buildGoal(scene, stage.goal);
  return {
    id: stage.id,
    name: stage.name,
    theme,
    spawn: stage.spawn,
    killY: stage.killY,
    rail: stage.rail.map((p) => [p.x, p.y || 0, p.z]),
    pieces: stage.pieces,
    checkpoints: stage.checkpoints.map((c) => ({ radius: 3, ...c })),
    goal: { radius: 1.5, height: 2, ...stage.goal },
  };
}

// Sets the CSS sky gradient behind the transparent canvas.
export function applyTheme(theme) {
  document.body.style.background = `linear-gradient(${theme.sky[0]}, ${theme.sky[1]})`;
}

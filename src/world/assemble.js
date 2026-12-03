// Stage assembler (team/02_design.md section 5). Pure: no Babylon, no DOM.
// assembleStage(json) turns a stage file that uses `sections: [{ type, ...params }]` into the existing stage
// shape ({ pieces, rail, checkpoints, enemies, gems, goal, spawn, killY, ... }). A stage without `sections`
// is returned unchanged (raw `pieces` stages such as forest.json and proto.json).
//
// Extra stage-file fields used with sections (all optional):
//   start: { x, y, z, yaw }  first cursor (default origin, yaw 0 = facing +z; yaw snaps to quarter turns)
//   spawn, goal, killY      override the generated spawn (2 m in), goal (on the goal pad), killY (lowest floor - 8)
//   goalPad: { length }      the closing straight that holds the goal (default 8 m)
//   pieces, checkpoints, enemies, gems, movers, rollers  extra raw entries, appended after the assembled ones
//
// Moving set pieces (T28) add `movers` (moving platform defs) and `rollers` (rolling lane defs), see
// logic/movers.js. They are not in `pieces`: collision.js and actors/hazards.js handle them over time.
//
// Safe ground (T21): distanceToEdge treats the seam between two touching floor boxes as an edge. So the
// assembler adds hidden "seam" boxes ({ seam: true }, not rendered) straddling every seam between touching
// floors with the same top, reaching SEAM_REACH into each side, so a seam reads as solid ground.
import { ALL_SETPIECES as SETPIECES } from "./setpieces/index.js";
import { frame, quarter, QUARTER, WALL_T, num, round } from "./setpieces/util.js";

export const SEAM_REACH = 1.2; // >= 2 x safeGround MIN_EDGE (0.6), so the whole band around a seam is safe
const TOL = 1e-4;

export function assembleStage(json) {
  if (!json || !Array.isArray(json.sections)) return json;

  const s0 = json.start || {};
  let cursor = { x: num(s0.x, 0), y: num(s0.y, 0), z: num(s0.z, 0), yaw: quarter(s0.yaw) * QUARTER };
  const F0 = frame(cursor);
  const pieces = [], rail = [], checkpoints = [], enemies = [], gems = [], movers = [], rollers = [];

  // Back wall behind the start, as wide as the first section.
  const W0 = num(json.sections[0] && json.sections[0].width, 6);
  pieces.push(F0.wall(-WALL_T, 0, -W0 / 2 - WALL_T, W0 / 2 + WALL_T, cursor.y));

  const add = (out) => {
    pieces.push(...out.pieces);
    for (const p of out.rail || []) {
      const last = rail[rail.length - 1];
      if (!last || Math.abs(last.x - p.x) > 1e-6 || Math.abs(last.y - p.y) > 1e-6 || Math.abs(last.z - p.z) > 1e-6) rail.push(p);
    }
    if (out.checkpoints) checkpoints.push(...out.checkpoints);
    if (out.enemies) enemies.push(...out.enemies);
    if (out.gems) gems.push(...out.gems);
    if (out.movers) movers.push(...out.movers);
    if (out.rollers) rollers.push(...out.rollers);
  };

  json.sections.forEach((sec, i) => {
    const fn = sec && SETPIECES[sec.type];
    if (!fn) throw new Error(`Stage "${json.id}": section ${i} has unknown type "${sec && sec.type}"`);
    const out = fn(sec, cursor);
    add(out);
    cursor = out.exit;
  });

  // Goal pad: a closing straight with the goal near its end and a wall across the far end.
  const W = num(cursor.w, 6);
  const padLen = Math.max(6, num(json.goalPad && json.goalPad.length, 8));
  add(SETPIECES.straight({ length: padLen, width: W }, cursor));
  const F = frame(cursor);
  pieces.push(F.wall(padLen, padLen + WALL_T, -W / 2 - WALL_T, W / 2 + WALL_T, cursor.y));
  const g = F.point(padLen - 3);
  const goal = json.goal || { x: g.x, y: g.y, z: g.z, yaw: F.yaw };

  if (Array.isArray(json.pieces)) pieces.push(...json.pieces);
  if (Array.isArray(json.checkpoints)) checkpoints.push(...json.checkpoints);
  if (Array.isArray(json.enemies)) enemies.push(...json.enemies);
  if (Array.isArray(json.gems)) gems.push(...json.gems);
  if (Array.isArray(json.movers)) movers.push(...json.movers);
  if (Array.isArray(json.rollers)) rollers.push(...json.rollers);

  pieces.push(...seamPieces(pieces));

  let lowest = Infinity;
  for (const p of pieces) if (p.type === "box" && !p.wall && !p.barrier) lowest = Math.min(lowest, p.y + p.h / 2);
  const out = { ...json };
  delete out.sections;
  delete out.start;
  delete out.goalPad;
  return {
    ...out,
    spawn: json.spawn || F0.point(2),
    killY: num(json.killY, round((Number.isFinite(lowest) ? lowest : 0) - 8)),
    rail,
    pieces,
    checkpoints,
    enemies,
    gems,
    movers,
    rollers,
    goal,
  };
}

// Hidden walkable boxes over each seam between two touching floor boxes whose tops match (see header).
export function seamPieces(pieces) {
  const floors = [];
  for (const p of pieces) {
    if (p.type !== "box" || p.wall || p.barrier || p.seam) continue;
    floors.push({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, top: p.y + p.h / 2 });
  }
  floors.sort((a, b) => a.x0 - b.x0);
  const seams = [];
  const push = (x0, x1, z0, z1, top) => seams.push({
    type: "box", seam: true,
    x: round((x0 + x1) / 2), y: round(top - 0.05), z: round((z0 + z1) / 2),
    w: round(x1 - x0), h: 0.1, d: round(z1 - z0),
  });
  for (let i = 0; i < floors.length; i++) {
    const a = floors[i];
    for (let j = i + 1; j < floors.length && floors[j].x0 <= a.x1 + TOL; j++) {
      const b = floors[j];
      if (Math.abs(a.top - b.top) > TOL) continue;
      for (const [p, q] of [[a, b], [b, a]]) {
        // p's +x face against q's -x face
        if (Math.abs(p.x1 - q.x0) < TOL) {
          const lo = Math.max(p.z0, q.z0), hi = Math.min(p.z1, q.z1);
          if (hi - lo > TOL) push(p.x1 - Math.min(SEAM_REACH, p.x1 - p.x0), q.x0 + Math.min(SEAM_REACH, q.x1 - q.x0), lo, hi, p.top);
        }
        // p's +z face against q's -z face
        if (Math.abs(p.z1 - q.z0) < TOL) {
          const lo = Math.max(p.x0, q.x0), hi = Math.min(p.x1, q.x1);
          if (hi - lo > TOL) push(lo, hi, p.z1 - Math.min(SEAM_REACH, p.z1 - p.z0), q.z0 + Math.min(SEAM_REACH, q.z1 - q.z0), p.top);
        }
      }
    }
  }
  return seams;
}

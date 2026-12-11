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
import { ALL_SETPIECES as SETPIECES, SETPIECES_V2 } from "./setpieces/index.js";
import { roadsidePatrols } from "./setpieces/natural.js";
import { frame, quarter, QUARTER, WALL_T, num, round } from "./setpieces/util.js";
import { frame2, OVERLAP, ribbonLength } from "./setpieces/path.js";

export const SEAM_REACH = 1.2; // >= 2 x safeGround MIN_EDGE (0.6), so the whole band around a seam is safe
const TOL = 1e-4;

export function assembleStage(json) {
  if (!json || !Array.isArray(json.sections)) return json;
  if (json.version === 2) return assembleV2(json);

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

// ---- Natural path v2 (team/02_design.md "Addendum (2026-12-04)") ----
// Stages with `"version": 2` use SETPIECES_V2 (setpieces/natural.js): continuous yaw (start.yaw is not snapped),
// main-path ribbons instead of floor boxes and walls. Joins between consecutive main-path ribbons:
//   - same width and look, both ends closed: merged into one ribbon (no seam, one smooth centre line);
//   - different widths: the narrower ribbon is extended OVERLAP m straight into the wider one (both ends stay
//     closed; collision.js lets her cross a closed end onto another ribbon at the same height);
//   - a section with breakStart / breakEnd (stepping stones, stairs) opens the neighbouring ribbon end.
// The start and the far end of the goal pad are closed ribbon ends (no wall pieces). Main-path ribbons come
// first in `pieces` (so they are the "home" ribbon where side ribbons overlap them), then the other pieces.
// T56: gapRun `brooks` (stream crossings, decor only) are collected into the stage's `brooks` (absent when none); a
// ribbon end cut at an angle (endCut) travels with the ribbon it is merged into.
const PATROL_SECTIONS = new Set(["straight", "bend", "curve"]);
const LOOK_KEYS = ["color", "role", "bridge", "clearing", "side", "surface", "wallSide", "viewpoint"]; // T109: ice and snow ribbons never merge, nor do ribbons with different wall sides
const sameLook = (a, b) => LOOK_KEYS.every((k) => a[k] === b[k]);
const near = (a, b) => Math.abs(a - b) < 1e-4;

function assembleV2(json) {
  const s0 = json.start || {};
  let cursor = { x: num(s0.x, 0), y: num(s0.y, 0), z: num(s0.z, 0), yaw: num(s0.yaw, 0) };
  const F0 = frame2(cursor);
  const main = [], others = [], rail = [], checkpoints = [], enemies = [], gems = [], movers = [], rollers = [], brooks = [], wind = [], crystals = [], snowballs = [], signs = [];
  let sled = null; // T111: the sled run's ride data (setpieces/sled.js), at most one per stage
  let wolfLake = null; // T127: the summit lake of the Ice Wolf trial (setpieces/wolfLake.js), at most one per stage
  let openNext = false; // the previous section ended with a break: the next ribbon's start is open
  const density = json.enemyDensity === undefined ? 1 : num(json.enemyDensity, 1); // roadside patrols (0 = none)

  // Joins ribbon b (the next main-path ribbon) onto the last one.
  function join(b) {
    const a = main[main.length - 1];
    const ae = a && a.points[a.points.length - 1], be = b.points[0];
    const touching = a && !a.openEnd && !b.openStart && near(ae.x, be.x) && near(ae.z, be.z) &&
      near(a.elev[a.elev.length - 1], b.elev[0]);
    if (!touching) { main.push(b); return; }
    if (near(a.width, b.width) && sameLook(a, b)) {
      const La = ribbonLength(a);
      a.points.push(...b.points.slice(1));
      a.elev.push(...b.elev.slice(1));
      a.openEdges.push(...b.openEdges.map((e) => ({ ...e, from: round(e.from + La), to: round(e.to + La) })));
      a.openEnd = b.openEnd;
      if (b.endCut !== undefined) a.endCut = b.endCut; else delete a.endCut; // T56: the merged ribbon ends where b ends
      return;
    }
    // Different widths: extend the narrower one straight into the wider one.
    if (a.width < b.width) {
      const p = a.points[a.points.length - 2];
      const len = Math.hypot(ae.x - p.x, ae.z - p.z);
      a.points.push({ x: round(ae.x + ((ae.x - p.x) / len) * OVERLAP), z: round(ae.z + ((ae.z - p.z) / len) * OVERLAP) });
      a.elev.push(a.elev[a.elev.length - 1]);
    } else {
      const p = b.points[1];
      const len = Math.hypot(p.x - be.x, p.z - be.z);
      b.points.unshift({ x: round(be.x - ((p.x - be.x) / len) * OVERLAP), z: round(be.z - ((p.z - be.z) / len) * OVERLAP) });
      b.elev.unshift(b.elev[0]);
      b.openEdges = b.openEdges.map((e) => ({ ...e, from: round(e.from + OVERLAP), to: round(e.to + OVERLAP) }));
    }
    main.push(b);
  }

  const add = (out) => {
    if (out.breakStart && main.length) {
      const a = main[main.length - 1], e = a.points[a.points.length - 1];
      if (near(e.x, cursor.x) && near(e.z, cursor.z)) a.openEnd = true;
    }
    (out.path || []).forEach((rb, i) => {
      if (i === 0 && openNext) rb.openStart = true;
      join(rb);
    });
    if ((out.path || []).length || out.breakEnd) openNext = !!out.breakEnd;
    others.push(...(out.pieces || []));
    for (const p of out.rail || []) {
      const last = rail[rail.length - 1];
      if (!last || Math.abs(last.x - p.x) > 1e-6 || Math.abs(last.y - p.y) > 1e-6 || Math.abs(last.z - p.z) > 1e-6) rail.push(p);
    }
    if (out.checkpoints) checkpoints.push(...out.checkpoints);
    if (out.enemies) enemies.push(...out.enemies);
    if (out.gems) gems.push(...out.gems);
    if (out.movers) movers.push(...out.movers);
    if (out.rollers) rollers.push(...out.rollers);
    if (out.brooks) brooks.push(...out.brooks);
    if (out.sled && !sled) sled = out.sled;
    if (out.wolfLake && !wolfLake) wolfLake = out.wolfLake; // T127
    if (out.wind) wind.push(...out.wind); // T112: wind zones (logic/wind.js)
    if (out.crystals) crystals.push(...out.crystals); // T113: crystal puzzle defs (logic/crystals.js)
    if (out.snowballs) snowballs.push(...out.snowballs); // T116: rolling snowballs on the cliff climb (logic/snowballs.js)
    if (out.signs) signs.push(...out.signs); // T116: wooden sign posts with a dialog (world/signs.js)
  };

  json.sections.forEach((sec, i) => {
    const fn = sec && SETPIECES_V2[sec.type];
    if (!fn) throw new Error(`Stage "${json.id}": section ${i} has unknown type "${sec && sec.type}"`);
    const out = fn(sec, cursor);
    if (density > 0 && PATROL_SECTIONS.has(sec.type) && out.path.length === 1 && !sec.noPatrols) {
      out.enemies = [...(out.enemies || []), ...roadsidePatrols(out.path[0], density, i)];
    }
    add(out);
    cursor = out.exit;
  });

  // Goal pad: a closing straight (its far end is a closed ribbon end) with the goal near its end.
  const W = num(cursor.w, 6);
  const padLen = Math.max(6, num(json.goalPad && json.goalPad.length, 8));
  const padAt = cursor;
  add(SETPIECES_V2.straight({ length: padLen, width: W }, cursor));
  const F = frame2(padAt);
  const g = F.point(padLen - 3);
  const goal = json.goal || { x: g.x, y: g.y, z: g.z, yaw: F.yaw };

  const pieces = [...main, ...others];
  if (Array.isArray(json.pieces)) pieces.push(...json.pieces);
  if (Array.isArray(json.checkpoints)) checkpoints.push(...json.checkpoints);
  // T119: `enemyKinds` (e.g. ["puff", "puff", "frost"]) re-looks the enemies the sections made, in order, repeating the list (the Snow Mountain
  // uses its own looks); raw `enemies` below keep their own kind. Without it (the forest) nothing changes.
  if (Array.isArray(json.enemyKinds) && json.enemyKinds.length) enemies.forEach((e, i) => { e.kind = json.enemyKinds[i % json.enemyKinds.length]; });
  if (Array.isArray(json.enemies)) enemies.push(...json.enemies);
  if (Array.isArray(json.gems)) gems.push(...json.gems);
  if (Array.isArray(json.movers)) movers.push(...json.movers);
  if (Array.isArray(json.rollers)) rollers.push(...json.rollers);
  pieces.push(...seamPieces(pieces)); // only raw extra boxes can have seams

  let lowest = Infinity;
  for (const p of pieces) {
    if (p.wall || p.barrier) continue;
    if (p.type === "ribbon") lowest = Math.min(lowest, ...p.elev);
    else if (p.type === "box" || p.type === "obox" || p.type === "disc") lowest = Math.min(lowest, p.y + p.h / 2);
  }
  const out = { ...json };
  delete out.sections;
  delete out.start;
  delete out.goalPad;
  return {
    ...out,
    spawn: json.spawn || F0.point(2),
    killY: num(json.killY, round((Number.isFinite(lowest) ? lowest : 0) - 8)),
    rail, pieces, checkpoints, enemies, gems, movers, rollers, goal,
    ...(brooks.length ? { brooks } : {}), // T56: stream crossings at gapRun gaps (decor only)
    ...(sled ? { sled } : {}), // T111: the sled ride (logic/sled.js)
    ...(wolfLake ? { wolfLake } : {}), // T127: the Ice Wolf summit lake (setpieces/wolfLake.js; wolfArenaLayout turns it and the file's `wolfArena` into the fight def)
    ...(wind.length ? { wind } : {}), // T112: wind zones of the windy bridges
    ...(snowballs.length ? { snowballs } : {}), // T116
    ...(signs.length ? { signs } : {}), // T116: the pieces of the posts (invisible disc colliders) are in `pieces`
    ...(crystals.length ? { crystals } : {}), // T113: the crystal puzzles (bridge segments / door blockers are not in `pieces`)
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

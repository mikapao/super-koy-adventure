// Shared helpers for set pieces (pure, no Babylon/DOM).
// A cursor is { x, y, z, yaw } on the path centre line, y = floor top, yaw = heading (0 = +z, PI/2 = +x).
// Set pieces work in a local frame: s = metres forward from the cursor, lat = metres to the right, y up.
// Collision boxes are axis-aligned, so headings are snapped to quarter turns (bends turn 90 degrees).

export const QUARTER = Math.PI / 2;
export const WALL_H = 0.8;      // low side wall above the floor top (same as the forest)
export const WALL_T = 0.3;      // wall thickness
export const FLOOR_T = 1;       // floor slab thickness
// Kid-friendly limits (team/02_design.md, brief): gaps <= 2 m, steps <= 1 m.
export const MAX_GAP = 2;
export const MAX_STEP = 1;
export const MAX_SLOPE = 0.35;  // ramp rise per metre (~19 degrees); the forest ramp is 0.22

const FWD = [[0, 1], [1, 0], [0, -1], [-1, 0]];    // forward (x, z) per quarter turn
const RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]];  // right (x, z) = (cos yaw, -sin yaw)

export const round = (v) => Math.round(v * 1e6) / 1e6 + 0; // + 0 turns -0 into 0
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const num = (v, dflt) => (typeof v === "number" && Number.isFinite(v) ? v : dflt);

// Quarter-turn index 0..3 for a yaw.
export function quarter(yaw) {
  return ((Math.round((yaw || 0) / QUARTER) % 4) + 4) % 4;
}

// Local frame at a cursor. All outputs are rounded to 1e-6 m so touching pieces line up exactly.
export function frame(cursor) {
  const q = quarter(cursor.yaw);
  const [fx, fz] = FWD[q];
  const [rx, rz] = RIGHT[q];
  const cx = cursor.x || 0, cy = cursor.y || 0, cz = cursor.z || 0;
  const alongX = fx !== 0;

  function point(s, lat = 0, dy = 0) {
    return { x: round(cx + fx * s + rx * lat), y: round(cy + dy), z: round(cz + fz * s + rz * lat) };
  }

  // Axis-aligned box covering s0..s1 forward and l0..l1 to the right, from yBottom to yTop (absolute heights).
  function box(s0, s1, l0, l1, yTop, yBottom, extra = {}) {
    const c = point((s0 + s1) / 2, (l0 + l1) / 2);
    const along = Math.abs(s1 - s0), across = Math.abs(l1 - l0);
    return {
      type: "box",
      x: c.x, y: round((yTop + yBottom) / 2), z: c.z,
      w: round(alongX ? along : across), h: round(yTop - yBottom), d: round(alongX ? across : along),
      ...extra,
    };
  }

  // Floor slab with its top at `top` (absolute).
  function floor(s0, s1, l0, l1, top, extra = {}) {
    return box(s0, s1, l0, l1, top, top - FLOOR_T, extra);
  }

  // Low wall standing at floor height `top` (reaches down to the slab bottom so it reads as a curb).
  function wall(s0, s1, l0, l1, top) {
    return box(s0, s1, l0, l1, top + WALL_H, top - FLOOR_T, { wall: true });
  }

  // Cursor at (s, lat) with height change dy and a turn of `turn` quarter turns (+1 = right, -1 = left).
  function cursorAt(s, lat = 0, dy = 0, turn = 0, w) {
    const p = point(s, lat, dy);
    const c = { x: p.x, y: p.y, z: p.z, yaw: round(((q + turn + 4) % 4) * QUARTER) };
    if (w !== undefined) c.w = w;
    return c;
  }

  return { q, yaw: q * QUARTER, f: [fx, fz], r: [rx, rz], alongX, y: cy, point, box, floor, wall, cursor: cursorAt };
}

// Floor from s0 to s1, width W centred on the path, plus side walls just outside it when `walls`.
export function floorRun(F, s0, s1, W, top, walls, extra = {}) {
  const out = [F.floor(s0, s1, -W / 2, W / 2, top, extra)];
  if (walls) {
    out.push(F.wall(s0, s1, -W / 2 - WALL_T, -W / 2, top));
    out.push(F.wall(s0, s1, W / 2, W / 2 + WALL_T, top));
  }
  return out;
}

// Floor colour / role pass-through from section params.
export function look(params, role) {
  const extra = {};
  if (params.color) extra.color = params.color;
  else if (role) extra.role = role;
  if (params.ice) extra.surface = "ice"; // T109: a slippery ice floor (logic/ice.js; pieces.js draws it with the ice material)
  if (params.wall === "left" || params.wall === "right") extra.wallSide = params.wall; // T110: the cliff wall side (decorSnowPlan)
  if (params.viewpoint === true) extra.viewpoint = true; // T110: the lookout ledge (decorSnowPlan puts a bench and a flag on it)
  return extra;
}

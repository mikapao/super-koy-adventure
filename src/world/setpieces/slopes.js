// Height-changing set pieces: stepsUp, stepsDown, rampUp, rampDown. Pure (no Babylon/DOM).
// Steps rise at most MAX_STEP (1 m, under the 1.6 m jump); ramps are capped at MAX_SLOPE.
import { frame, look, clamp, num, round, MAX_STEP, MAX_SLOPE, FLOOR_T, WALL_H, WALL_T } from "./util.js";

const widthOf = (p) => clamp(num(p.width, 6), 2, 30);

// dir = +1 up, -1 down. params: steps (3), rise (0.5, max 1), run (3, depth of each step), width (6),
// walls (true), color. Each step is a solid block down to below the lower end.
function steps(params, cursor, dir) {
  const F = frame(cursor);
  const W = widthOf(params), h = W / 2;
  const n = clamp(Math.round(num(params.steps, 3)), 1, 20);
  const rise = clamp(Math.abs(num(params.rise, 0.5)), 0.1, MAX_STEP) * dir;
  const run = clamp(num(params.run, 3), 1.5, 30);
  const bottom = Math.min(F.y, F.y + n * rise) - FLOOR_T;
  const walls = params.walls !== false;
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const top = round(F.y + (i + 1) * rise);
    const s0 = i * run, s1 = (i + 1) * run;
    pieces.push(F.box(s0, s1, -h, h, top, bottom, look(params)));
    if (walls) {
      pieces.push(F.box(s0, s1, -h - WALL_T, -h, top + WALL_H, bottom, { wall: true }));
      pieces.push(F.box(s0, s1, h, h + WALL_T, top + WALL_H, bottom, { wall: true }));
    }
  }
  const L = n * run, dy = round(n * rise);
  return { pieces, rail: [F.point(0), F.point(L, 0, dy)], exit: F.cursor(L, 0, dy, 0, W) };
}

export const stepsUp = (params, cursor) => steps(params, cursor, 1);
export const stepsDown = (params, cursor) => steps(params, cursor, -1);

// dir = +1 up, -1 down. params: length (12), rise (2, capped at length * 0.35), width (6), walls (true), color.
// Walls are cut into <= 3 m segments that follow the slope (like the forest ramp).
function ramp(params, cursor, dir) {
  const F = frame(cursor);
  const W = widthOf(params), h = W / 2;
  const L = clamp(num(params.length, 12), 2, 100);
  const rise = clamp(Math.abs(num(params.rise, 2)), 0, L * MAX_SLOPE) * dir;
  const from = F.point(0), to = F.point(L, 0, rise);
  const pieces = [{ type: "ramp", from, to, w: W, h: 1, ...look(params) }];
  if (params.walls !== false) {
    const segs = Math.max(1, Math.ceil(L / 3 - 1e-9));
    for (let i = 0; i < segs; i++) {
      const s0 = (L * i) / segs, s1 = (L * (i + 1)) / segs;
      const ya = F.y + (rise * s0) / L, yb = F.y + (rise * s1) / L;
      const top = Math.max(ya, yb) + WALL_H, bot = Math.min(ya, yb) - FLOOR_T;
      pieces.push(F.box(s0, s1, -h - WALL_T, -h, top, bot, { wall: true }));
      pieces.push(F.box(s0, s1, h, h + WALL_T, top, bot, { wall: true }));
    }
  }
  return { pieces, rail: [from, to], exit: F.cursor(L, 0, round(rise), 0, W) };
}

export const rampUp = (params, cursor) => ramp(params, cursor, 1);
export const rampDown = (params, cursor) => ramp(params, cursor, -1);

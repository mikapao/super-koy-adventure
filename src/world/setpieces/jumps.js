// Jumping set pieces: gapRun, steppingStones, bridge. Pure (no Babylon/DOM).
// Gaps are capped at MAX_GAP (2 m) so a walking jump always clears them.
import { frame, floorRun, look, clamp, num, MAX_GAP, WALL_T } from "./util.js";

const widthOf = (p, d = 6) => clamp(num(p.width, d), 2, 30);

// Platforms in a line with gaps between them: platform, gap, platform, ... (gaps + 1 platforms).
// params: gaps (3), gap (1.5, max 2), platform (5, length of each platform), width (6), walls (true), color.
export function gapRun(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params);
  const gaps = clamp(Math.round(num(params.gaps, 3)), 1, 20);
  const gap = clamp(num(params.gap, 1.5), 0.5, MAX_GAP);
  const P = clamp(num(params.platform, 5), 2, 50);
  const walls = params.walls !== false;
  const pieces = [];
  let s = 0;
  for (let i = 0; i <= gaps; i++) {
    pieces.push(...floorRun(F, s, s + P, W, F.y, walls, look(params)));
    s += P + (i < gaps ? gap : 0);
  }
  return { pieces, rail: [F.point(0), F.point(s)], exit: F.cursor(s, 0, 0, 0, W) };
}

// Square stones zig-zagging a little across the path, with a gap before, between and after them, so the
// sections on both sides end at open edges. params: count (4), stone (2, min 1.5), gap (1.2, max 2),
// sway (0.6, side-to-side offset; capped so neighbouring stones still overlap sideways), color.
export function steppingStones(params, cursor) {
  const F = frame(cursor);
  const n = clamp(Math.round(num(params.count, 4)), 1, 30);
  const size = clamp(num(params.stone, 2), 1.5, 6);
  const gap = clamp(num(params.gap, 1.2), 0.3, MAX_GAP);
  const sway = clamp(num(params.sway, 0.6), 0, Math.max(0, (size - 0.6) / 2));
  const pieces = [];
  let s = gap;
  for (let i = 0; i < n; i++) {
    const mid = (i % 2 === 0 ? -1 : 1) * sway;
    pieces.push(F.floor(s, s + size, mid - size / 2, mid + size / 2, F.y, look(params, "platform")));
    s += size + gap;
  }
  return { pieces, rail: [F.point(0), F.point(s)], exit: F.cursor(s, 0, 0, 0) };
}

// A narrow plank over open air with low rails. It touches the floors before and after it.
// params: length (10), width (3), rails (true), barriers (false: invisible tall walls along both sides), color.
export function bridge(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params, 3), L = clamp(num(params.length, 10), 1, 100);
  const top = F.y, h = W / 2;
  const pieces = [F.box(0, L, -h, h, top, top - 0.4, look(params, "platform"))];
  if (params.rails !== false) {
    pieces.push(F.wall(0, L, -h - WALL_T, -h, top), F.wall(0, L, h, h + WALL_T, top));
  }
  if (params.barriers) {
    pieces.push(F.box(0, L, -h - WALL_T, -h, top + 3, top, { barrier: true }));
    pieces.push(F.box(0, L, h, h + WALL_T, top + 3, top, { barrier: true }));
  }
  return { pieces, rail: [F.point(0), F.point(L)], exit: F.cursor(L, 0, 0, 0, W) };
}

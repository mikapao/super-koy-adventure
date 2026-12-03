// gemSidePath: an optional detour beside the main path. Pure (no Babylon/DOM).
// The main path is a straight floor. Beside it (behind a hedge) runs a narrower side path that leaves the main
// path through an opening near the start and comes back through an opening near the end. The gems lie on
// the side path; the rail stays on the main path.
//
//   main path  |------------------------ L ------------------------|
//   side wall  ==]                                               [==
//   openings     [ opening ]=========== hedge ===========[ opening ]
//   side path    [ . . . . . . gem . . . gem . . . gem . . . . . .  ]
//   outer wall   ===================================================
import { frame, floorRun, look, clamp, num, round, WALL_T } from "./util.js";

export const DETOUR_MIN = 10, DETOUR_MAX = 25;
const IN = 1; // the side path starts / ends this far from the ends of the main straight

// Walking length (m) of the detour from where it leaves the main path's edge to where it rejoins it:
// across the hedge band to the side-path centre, along it, and back.
export function detourLength(L, sep, sw) {
  return round(L - 2 * IN + 2 * (sep + sw / 2));
}

// params: side ("left" | "right", default "left"), length (16, main straight; adjusted so the detour is
// 10-25 m), width (6), sideWidth (3, side path width), hedge (1.5, hedge thickness between the paths),
// opening (3, length of each opening), gems (3, 2-4), walls (true), color.
export function gemSidePath(params, cursor) {
  const F = frame(cursor);
  const W = clamp(num(params.width, 6), 2, 30);
  const sw = clamp(num(params.sideWidth, 3), 2, 6);
  const sep = clamp(num(params.hedge, 1.5), 0.6, 3);
  const op = clamp(num(params.opening, 3), 2, 5);
  const extra = 2 * (sep + sw / 2) - 2 * IN; // detour = L + extra
  const minL = Math.max(2 * IN + 2 * op + 2, DETOUR_MIN - extra); // at least 2 m of hedge between the openings
  const maxL = Math.max(minL, DETOUR_MAX - extra);
  const L = round(clamp(num(params.length, 16), minL, maxL));
  const side = params.side === "right" ? 1 : -1;
  const walls = params.walls !== false;
  const h = W / 2, top = F.y;
  const a = IN, b = L - IN;
  const outer = h + sep + sw;
  const ext = look(params);
  const lat = (l0, l1) => (side > 0 ? [l0, l1] : [-l1, -l0]); // right-side lateral range -> detour side

  const pieces = [
    F.floor(0, L, -h, h, top, ext),
    F.floor(a, b, ...lat(h, outer), top, ext), // side path and the ground under the hedge
    F.wall(a + op, b - op, ...lat(h, h + sep), top), // hedge between the two paths (always there)
  ];
  if (walls) {
    pieces.push(F.wall(0, L, ...lat(-h - WALL_T, -h), top)); // far side of the main path
    pieces.push(F.wall(0, a, ...lat(h, h + WALL_T), top)); // detour side, before and after the side path
    pieces.push(F.wall(b, L, ...lat(h, h + WALL_T), top));
    pieces.push(F.wall(a - WALL_T, b + WALL_T, ...lat(outer, outer + WALL_T), top)); // outer edge
    pieces.push(F.wall(a - WALL_T, a, ...lat(h + WALL_T, outer), top)); // the two ends of the side path
    pieces.push(F.wall(b, b + WALL_T, ...lat(h + WALL_T, outer), top));
  }
  const n = clamp(Math.round(num(params.gems, 3)), 2, 4);
  const mid = side * (h + sep + sw / 2);
  const s0 = a + op / 2, s1 = b - op / 2;
  const gems = [];
  for (let i = 0; i < n; i++) gems.push(F.point(s0 + ((s1 - s0) * (i + 0.5)) / n, mid));
  return {
    pieces,
    rail: [F.point(0), F.point(L)],
    gems,
    detour: detourLength(L, sep, sw),
    exit: F.cursor(L, 0, 0, 0, W),
  };
}

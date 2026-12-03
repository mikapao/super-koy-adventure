// Flat set pieces: straight, bend, checkpointPad, sideNook, enemyClearing. Pure (no Babylon/DOM).
// Each is (params, cursor) -> { pieces, rail, checkpoints?, enemies?, gems?, exit }. See util.js for the frame.
import { frame, floorRun, look, clamp, num, round, WALL_T } from "./util.js";

const widthOf = (p) => clamp(num(p.width, 6), 2, 30);

// Straight floor. params: length (20), width (6), walls (true), color.
export function straight(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params), L = clamp(num(params.length, 20), 1, 400);
  return {
    pieces: floorRun(F, 0, L, W, F.y, params.walls !== false, look(params)),
    rail: [F.point(0), F.point(L)],
    exit: F.cursor(L, 0, 0, 0, W),
  };
}

// 90-degree corner: a W x W square, then the path continues to the left or right.
// params: dir ("left" | "right", default "right"), width (6), walls (true), color.
export function bend(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params);
  const side = params.dir === "left" ? -1 : 1; // +1 = turn right
  const h = W / 2;
  const pieces = [F.floor(0, W, -h, h, F.y, look(params))];
  if (params.walls !== false) {
    // Outer walls: across the far end, and along the side away from the turn (they meet at the corner).
    const [o0, o1] = side > 0 ? [-h - WALL_T, h] : [-h, h + WALL_T];
    pieces.push(F.wall(W, W + WALL_T, o0, o1, F.y));
    const [s0, s1] = side > 0 ? [-h - WALL_T, -h] : [h, h + WALL_T];
    pieces.push(F.wall(0, W + WALL_T, s0, s1, F.y));
  }
  // Rail: quarter arc around the inner corner (s = 0, lat = side * h), radius h.
  const rail = [];
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    rail.push(F.point(round(h * Math.sin(a)), side * round(h - h * Math.cos(a))));
  }
  return { pieces, rail, exit: F.cursor(h, side * h, 0, side, W) };
}

// Straight floor with a checkpoint in the middle of the path. params: length (8), width (6), walls, color.
export function checkpointPad(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params), L = clamp(num(params.length, 8), 4, 100);
  const c = F.point(L / 2);
  return {
    pieces: floorRun(F, 0, L, W, F.y, params.walls !== false, look(params)),
    rail: [F.point(0), F.point(L)],
    checkpoints: [{ x: c.x, y: c.y, z: c.z }],
    exit: F.cursor(L, 0, 0, 0, W),
  };
}

// Straight floor with a small alcove off one side holding gems (off the rail, a little detour).
// params: side ("left" | "right", default "left"), length (10), width (6), nookWidth (4), nookDepth (4),
// gems (3), walls (true), color.
export function sideNook(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params), L = clamp(num(params.length, 10), 4, 100);
  const nw = clamp(num(params.nookWidth, 4), 2, L);
  const nd = clamp(num(params.nookDepth, 4), 1.5, 20);
  const side = params.side === "right" ? 1 : -1;
  const walls = params.walls !== false;
  const h = W / 2, top = F.y;
  const n0 = (L - nw) / 2, n1 = (L + nw) / 2;
  const ext = look(params);
  const lat = (a, b) => (side > 0 ? [a, b] : [-b, -a]); // mirror a right-side lateral range to the nook side

  const pieces = [F.floor(0, L, -h, h, top, ext), F.floor(n0, n1, ...lat(h, h + nd), top, ext)];
  if (walls) {
    // Plain wall on the far side; on the nook side, wall pieces before and after the opening.
    pieces.push(F.wall(0, L, ...lat(-h - WALL_T, -h), top));
    if (n0 > 0) pieces.push(F.wall(0, n0, ...lat(h, h + WALL_T), top));
    if (n1 < L) pieces.push(F.wall(n1, L, ...lat(h, h + WALL_T), top));
    // Nook: walls on its two ends and its outer side.
    pieces.push(F.wall(n0 - WALL_T, n0, ...lat(h, h + nd + WALL_T), top));
    pieces.push(F.wall(n1, n1 + WALL_T, ...lat(h, h + nd + WALL_T), top));
    pieces.push(F.wall(n0, n1, ...lat(h + nd, h + nd + WALL_T), top));
  }
  const count = clamp(Math.round(num(params.gems, 3)), 0, 10);
  const gems = [];
  for (let i = 0; i < count; i++) {
    const s = n0 + (nw * (i + 1)) / (count + 1);
    gems.push(F.point(s, side * (h + nd / 2)));
  }
  return { pieces, rail: [F.point(0), F.point(L)], gems, exit: F.cursor(L, 0, 0, 0, W) };
}

// A wide floor with blob enemies patrolling across the path. params: length (16), width (12),
// pathWidth (6, width of the path joining at either end), enemies (2), patrol (4 m of side-to-side walking),
// walls (true), color.
export function enemyClearing(params, cursor) {
  const F = frame(cursor);
  const W = clamp(num(params.width, 12), 4, 40), L = clamp(num(params.length, 16), 4, 200);
  const pw = clamp(num(params.pathWidth, 6), 2, W);
  const h = W / 2, top = F.y;
  const pieces = [F.floor(0, L, -h, h, top, look(params))];
  if (params.walls !== false) {
    pieces.push(F.wall(0, L, -h - WALL_T, -h, top), F.wall(0, L, h, h + WALL_T, top));
    if (pw < W) {
      // End walls beside the openings, standing on the clearing's own floor.
      for (const [s0, s1] of [[0, WALL_T], [L - WALL_T, L]]) {
        pieces.push(F.wall(s0, s1, -h - WALL_T, -pw / 2, top), F.wall(s0, s1, pw / 2, h + WALL_T, top));
      }
    }
  }
  const n = clamp(Math.round(num(params.enemies, 2)), 0, 8);
  const reach = clamp(num(params.patrol, 4), 0, W - 2) / 2;
  const enemies = [];
  for (let i = 0; i < n; i++) {
    const s = (L * (i + 1)) / (n + 1);
    const mid = (i % 2 === 0 ? -1 : 1) * Math.min(W / 4, h - 1 - reach);
    const p = F.point(s, mid), a = F.point(s, mid - reach), b = F.point(s, mid + reach);
    enemies.push({ type: "blob", x: p.x, y: p.y, z: p.z, patrol: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }] });
  }
  return { pieces, rail: [F.point(0), F.point(L)], enemies, exit: F.cursor(L, 0, 0, 0, pw) };
}

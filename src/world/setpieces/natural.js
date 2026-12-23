// Natural path v2 set pieces (team/02_design.md "Addendum (2026-12-04)"). Pure: no Babylon, no DOM.
// Used by the assembler for stages with `"version": 2`. Same names and params as the v1 pieces (plus `curve`
// and the v2 params noted below), but:
//   - the cursor yaw is continuous; `bend` is an arc (radius >= 6 m, any angle) and `curve` wanders (S-bends);
//   - the main path is `ribbon` pieces (smooth centre line, one elevation per point); slopes are eased
//     (steepest ~0.3), steps become smooth slopes unless `stairs: true`;
//   - no wall pieces: ribbon edges and ends are invisible walls unless marked open (gaps, side openings,
//     moving-platform docks); stepping stones are `disc` pieces; stairs are `obox` pieces.
// Each piece is (params, cursor) -> { path, pieces, rail, checkpoints?, enemies?, gems?, movers?, rollers?,
// brooks? (T56, gapRun), exit, breakStart?, breakEnd?, detour? }:
//   path        main-path ribbons in walking order (the assembler joins them to their neighbours)
//   pieces      everything else (side ribbons, discs, oboxes)
//   breakStart  the section does not start with a ribbon at the cursor: the previous ribbon's end is opened
//   breakEnd    the section does not end with a ribbon at the exit: the next ribbon's start is opened
import { clamp, num, round, look, MAX_GAP, MAX_STEP } from "./util.js";
import { frame2, createTracer, openSides, slopeLength, MIN_RADIUS } from "./path.js";
import { MOVER, ROLL } from "../../logic/movers.js";
import { createRibbon, ribbonPointAt } from "../ribbon.js";

const widthOf = (p, d = 6) => clamp(num(p.width, d), 2, 30);
const DEG = Math.PI / 180;
const FLOOR_T = 1;   // thickness of stones and stair blocks below their top
const WALL_H = 0.8;  // stair side walls stand this far above each step

// Straight path. params: length (20), width (6), walls (true; false = both edges open), color.
// T137 (optional): air (true) = no ribbon, only the rail (open air or syrup between raw pieces / movers placed by the stage file, e.g. the
// Spoke 2 islands and gumdrop steps), with breaks at both ends (the neighbouring ribbon ends are open); rise (m, default 0) climbs the rail
// (eased). Without `air` the straight is as before (rise is ignored).
export function straight(params, cursor) {
  const W = widthOf(params), L = clamp(num(params.length, 20), 1, 400);
  if (params.air === true) return airRun(cursor, W, (T) => T.line(L, clamp(num(params.rise, 0), -20, 20)));
  const T = createTracer(cursor).line(L);
  return { path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(), exit: T.exit(W) };
}

// Arc bend. params: dir ("left" | "right", default "right"), angle (degrees, default 90, 5-180),
// radius (centre-line radius, default max(8, width), never below 6 m or width / 2 + 1), width (6), walls, color.
// T136: rise (m, default 0; optional): the bend climbs (or drops) this much, eased like a ramp; the radius grows when the climb would be
// steeper than ~0.3 (a Dessert Town grotto shelf). Without it the bend is flat, as before.
// T138 (optional): hairpin (true) = a switchback hairpin: the radius may go below MIN_RADIUS, down to width / 2 + 0.6 (the inner edge stays
// 0.6 m from the turn's centre), e.g. a 180-degree turn in 10 m on a 4.5 m ledge (the Cupcake Cliffs switchbacks). Without it the radius
// rules are as before.
export const HAIRPIN_INNER = 0.6;
export function bend(params, cursor) {
  const W = widthOf(params);
  const rise = clamp(num(params.rise, 0), -10, 10);
  const angle = clamp(num(params.angle, 90), 5, 180) * DEG * (params.dir === "left" ? -1 : 1);
  if (params.air === true) { // T137: rail only (see straight); the climb may be steep (raw steps carry her up), the radius is kept
    const Ra = Math.max(MIN_RADIUS, num(params.radius, Math.max(8, W)));
    return airRun(cursor, W, (T) => T.arc(angle, Ra, rise));
  }
  const rMin = params.hairpin === true ? W / 2 + HAIRPIN_INNER : Math.max(MIN_RADIUS, W / 2 + 1); // T138
  const R = Math.max(rMin, num(params.radius, Math.max(8, W)), rise ? slopeLength(rise) / Math.abs(angle) : 0);
  const T = createTracer(cursor).arc(angle, R, rise);
  const L = Math.abs(angle) * R;
  return { path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(), exit: T.exit(W) };
}

// T137: a rail-only run (straight / bend with `air`): no pieces, breaks at both ends.
function airRun(cursor, W, trace) {
  const T = trace(createTracer(cursor));
  return { path: [], pieces: [], rail: T.rail(), exit: T.exit(W), breakStart: true, breakEnd: true };
}

// Gentle S-bends that end on the starting heading and line. params: length (30, 10-200), amplitude (degrees
// of heading swing, default 20, 0-45; lowered so no part turns tighter than 6 m), waves (1, 1-8), dir ("left" |
// "right": which way it swings first, default "right"), width (6), walls, color.
export function curve(params, cursor) {
  const W = widthOf(params), L = clamp(num(params.length, 30), 10, 200);
  const waves = clamp(Math.round(num(params.waves, 1)), 1, 8);
  const rMin = Math.max(MIN_RADIUS, W / 2 + 1);
  const amp = Math.min(clamp(num(params.amplitude, 20), 0, 45) * DEG, L / (2 * Math.PI * waves * rMin));
  const T = createTracer(cursor).wander(L, amp, waves, params.dir === "left" ? -1 : 1);
  return { path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(), exit: T.exit(W) };
}

// Straight path with a checkpoint in the middle. params: length (8), width (6), walls, color.
export function checkpointPad(params, cursor) {
  const W = widthOf(params), L = clamp(num(params.length, 8), 4, 100);
  const T = createTracer(cursor).line(L);
  const c = frame2(cursor).point(L / 2);
  return {
    path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(),
    checkpoints: [{ x: c.x, y: c.y, z: c.z }], exit: T.exit(W),
  };
}

// Straight path with a small nook off one side holding gems: a short side ribbon from an opening in the path's
// edge (the opening and the nook's start are open). params: side ("left" | "right", default "left"),
// length (10), width (6), nookWidth (4), nookDepth (4), gems (3), walls, color.
export function sideNook(params, cursor) {
  const F = frame2(cursor);
  const W = widthOf(params), L = clamp(num(params.length, 10), 4, 100);
  const nw = clamp(num(params.nookWidth, 4), 2, L);
  const nd = clamp(num(params.nookDepth, 4), 1.5, 20);
  const sideName = params.side === "right" ? "right" : "left";
  const side = sideName === "right" ? 1 : -1;
  const h = W / 2, ext = look(params);
  const n0 = (L - nw) / 2, n1 = (L + nw) / 2;
  const T = createTracer(cursor).line(L);
  const main = T.ribbon(W, { openEdges: [...openSides(params, L), { from: n0, to: n1, side: sideName }] }, ext);
  const a = F.point(L / 2, side * h), b = F.point(L / 2, side * (h + nd));
  const nook = {
    type: "ribbon", points: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }], elev: [a.y, b.y], width: round(nw),
    openStart: true, openEnd: false, openEdges: [], side: true, ...ext,
  };
  const count = clamp(Math.round(num(params.gems, 3)), 0, 10);
  const gems = [];
  for (let i = 0; i < count; i++) gems.push(F.point(n0 + (nw * (i + 1)) / (count + 1), side * (h + nd / 2)));
  return { path: [main], pieces: [nook], rail: T.rail(), gems, exit: T.exit(W) };
}

const KINDS = ["mushroom", "sprout", "stump"];
const PATROL_GAP = 30, PATROL_MARGIN = 4, PATROL_MIN_W = 5;

// Roadside patrols along a plain wide ribbon (stage option `enemyDensity`, 1 = default, 0 = none): one enemy about
// every PATROL_GAP / density m (never closer than 8 m), alternating sides, patrolling along the path. Nothing within
// PATROL_MARGIN m of either end (gaps, jumps, neighbours), and nothing on ribbons narrower than PATROL_MIN_W, side
// ribbons, bridges or platforms. `seed` rotates the kind order.
export function roadsidePatrols(rb, density, seed = 0) {
  const out = [];
  if (!(density > 0) || rb.width < PATROL_MIN_W || rb.openStart || rb.openEnd || rb.bridge || rb.side || rb.role === "platform") return out;
  const geo = createRibbon(rb);
  const step = Math.max(8, PATROL_GAP / density), reach = 2;
  const lat = Math.min(rb.width / 2 - 1.5, rb.width / 4 + 0.5);
  const usable = geo.length - 2 * PATROL_MARGIN - 2 * reach;
  if (usable < 0) return out;
  const n = Math.min(Math.floor(geo.length / step), Math.floor(usable / 8) + 1);
  for (let i = 0; i < n; i++) {
    const s = PATROL_MARGIN + reach + (n === 1 ? usable / 2 : (usable * i) / (n - 1) );
    const side = (i % 2 === 0 ? -1 : 1) * lat;
    const at = (u) => {
      const p = ribbonPointAt(geo, u);
      return { x: round(p.x + p.tz * side), y: p.y, z: round(p.z - p.tx * side) };
    };
    const c = at(s), a = at(s - reach), b = at(s + reach);
    out.push({ type: "blob", kind: KINDS[(i + seed) % KINDS.length], x: c.x, y: round(c.y), z: c.z, patrol: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }] });
  }
  return out;
}

// A wide stretch with enemies patrolling across the path. params: length (16), width (12), pathWidth (6, the
// exit width used by the goal pad), enemies (2), patrol (4), walls, color. The narrower paths before and after
// reach into it (see the assembler's joins), so no end walls are needed.
export function enemyClearing(params, cursor) {
  const F = frame2(cursor);
  const W = clamp(num(params.width, 12), 4, 40), L = clamp(num(params.length, 16), 4, 200);
  const pw = clamp(num(params.pathWidth, 6), 2, W);
  const h = W / 2;
  const T = createTracer(cursor).line(L);
  const n = clamp(Math.round(num(params.enemies, 2)), 0, 8);
  const reach = clamp(num(params.patrol, 4), 0, W - 2) / 2;
  const enemies = [];
  for (let i = 0; i < n; i++) {
    const s = (L * (i + 1)) / (n + 1);
    const mid = (i % 2 === 0 ? -1 : 1) * Math.min(W / 4, h - 1 - reach);
    const p = F.point(s, mid), a = F.point(s, mid - reach), b = F.point(s, mid + reach);
    const kind = KINDS[(i + Math.round(Math.abs(cursor.x + cursor.z))) % KINDS.length];
    enemies.push({ type: "blob", kind, x: p.x, y: p.y, z: p.z, patrol: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }] });
  }
  return {
    path: [T.ribbon(W, { openEdges: openSides(params, L) }, { ...look(params), clearing: true })], pieces: [],
    rail: T.rail(), enemies, exit: T.exit(pw),
  };
}

// Platforms in a line with gaps (<= 2 m) between them; the ends at each gap are open.
// params: gaps (3), gap (1.5, 0.5-2), platform (5), width (6), walls, color.
// T56 (all optional; without them the output is as before):
//   angle  degrees (-25..25, default 0): every gap's two ends are cut at this angle from square (ribbon startCut /
//          endCut), parallel, so the jump measured ALONG the path is still `gap` at every lateral offset (across its
//          own direction the slot is gap * cos(angle)).
//   arc    gems per gap (0-4, default 0): an arc of gems over the middle of each gap following the jump, marked
//          `arc: true` (they float, so their y is the arc height, not a floor top).
//   brook  true: each gap is a stream crossing; the gap is listed in `brooks` ({ x, y, z, yaw, gap, angle, width }:
//          the gap's centre on the rail, the path heading, the jump length, the cut angle in radians, the path
//          width) for the decor (decor/ground.js stream, decor/brook.js lips and broken-bridge posts).
export const ARC = { lift: 1.0, end: 0.45 }; // arc peak height over the gap centre (m), and how far past each lip the end gems sit
export function gapRun(params, cursor) {
  const W = widthOf(params);
  const gaps = clamp(Math.round(num(params.gaps, 3)), 1, 20);
  const gap = clamp(num(params.gap, 1.5), 0.5, MAX_GAP);
  const P = clamp(num(params.platform, 5), 2, 50);
  const cutDeg = clamp(num(params.angle, 0), -25, 25);
  const cut = params.angle !== undefined || params.brook ? { cut: round(cutDeg * DEG) } : null;
  const nArc = clamp(Math.round(num(params.arc, 0)), 0, 4);
  const T = createTracer(cursor);
  const path = [], gems = [], brooks = [];
  for (let i = 0; i <= gaps; i++) {
    T.line(P);
    const ext = look(params);
    if (cut && i > 0) ext.startCut = cut.cut;
    if (cut && i < gaps) ext.endCut = cut.cut;
    path.push(T.ribbon(W, { openStart: i > 0, openEnd: i < gaps, openEdges: openSides(params, P) }, ext));
    if (i < gaps) {
      const F = frame2(T.exit());
      const c = F.point(gap / 2);
      if (params.brook) brooks.push({ x: c.x, y: c.y, z: c.z, yaw: round(F.yaw), gap: round(gap), angle: cut.cut, width: round(W) });
      // gem arc: evenly from `end` m before the near lip to `end` m past the far lip, heights on a parabola
      const half = gap / 2 + ARC.end;
      for (let k = 0; k < nArc; k++) {
        const u = nArc === 1 ? 0 : -half + (2 * half * k) / (nArc - 1);
        const h = ARC.lift * (1 - 0.55 * (u / half) ** 2);
        const g = F.point(gap / 2 + u, 0, h);
        gems.push({ x: g.x, y: g.y, z: g.z, arc: true });
      }
      T.skip(gap);
    }
  }
  const out = { path, pieces: [], rail: T.rail(), exit: T.exit(W) };
  if (gems.length) out.gems = gems;
  if (brooks.length) out.brooks = brooks;
  return out;
}

// Irregular round stones (disc pieces) zig-zagging a little across the path, with a gap (<= 2 m edge to edge)
// before, between and after them. params: count (4), stone (2, typical diameter, min 1.5), gap (1.2, max 2),
// sway (0.6, side-to-side offset, capped so the centre line crosses every stone), color. T136b (optional): after (m, 0-60) = the open water
// after the last stone instead of `gap` (raw movers from the stage file cross it: the Caramel Riverbank's raft relay).
const STONE_VAR = [0.05, 0.16, -0.1, 0.2, -0.04, 0.12, -0.14, 0.08, -0.08, 0.18];
export function steppingStones(params, cursor) {
  const F = frame2(cursor);
  const n = clamp(Math.round(num(params.count, 4)), 1, 30);
  const size = clamp(num(params.stone, 2), 1.5, 6);
  const gap = clamp(num(params.gap, 1.2), 0.3, MAX_GAP);
  const radii = [];
  for (let i = 0; i < n; i++) radii.push(Math.max(0.75, (size / 2) * (1 + STONE_VAR[i % STONE_VAR.length])));
  const sway = clamp(num(params.sway, 0.6), 0, Math.max(0, Math.min(...radii) - 0.45));
  const pieces = [];
  let s = gap + radii[0];
  for (let i = 0; i < n; i++) {
    const mid = (i % 2 === 0 ? -1 : 1) * sway;
    pieces.push(F.disc(s, mid, radii[i], F.y, FLOOR_T, { ...look(params, "platform"), stone: true, seed: i }));
    if (i < n - 1) {
      const reach = gap + radii[i] + radii[i + 1], dl = 2 * sway; // edge-to-edge gap stays `gap`
      s += Math.sqrt(reach * reach - dl * dl);
    }
  }
  s += radii[n - 1] + (params.after !== undefined ? clamp(num(params.after, gap), 0, 60) : gap); // T136b: `after` = open water after the last stone
  const T = createTracer(cursor).line(s);
  return { path: [], pieces, rail: T.rail(), exit: T.exit(), breakStart: true, breakEnd: true };
}

// A narrow plank path (closed edges: invisible rails). params: length (10), width (3), rails (true; false =
// open edges), color. Marked `bridge: true` for rendering.
export function bridge(params, cursor) {
  const W = widthOf(params, 3), L = clamp(num(params.length, 10), 1, 100);
  const T = createTracer(cursor).line(L);
  const open = params.rails === false ? [{ from: 0, to: L, side: "both" }] : [];
  return { path: [T.ribbon(W, { openEdges: open }, { ...look(params, "platform"), bridge: true })], pieces: [], rail: T.rail(), exit: T.exit(W) };
}

// Steps: a smooth eased slope rising steps * rise (rise per step <= 1 m) over steps * run metres, lengthened
// when needed so it is never steeper than ~0.3. With `stairs: true`, real steps instead: oriented blocks
// (rise <= 1 m each, so every step is a jump) with low side walls. params: steps (3), rise (0.5), run (3),
// width (6), walls, stairs (false), color.
function steps(params, cursor, dir) {
  const W = widthOf(params), h = W / 2;
  const n = clamp(Math.round(num(params.steps, 3)), 1, 20);
  const rise = clamp(Math.abs(num(params.rise, 0.5)), 0.1, MAX_STEP) * dir;
  const run = clamp(num(params.run, 3), 1.5, 30);
  const total = round(n * rise);
  if (!params.stairs) {
    const L = Math.max(n * run, slopeLength(total));
    const T = createTracer(cursor).line(L, total);
    return { path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(), exit: T.exit(W) };
  }
  if (num(params.pillars, 0) > 0 && rise > 0) return pillarHops(params, cursor, { W, n, rise, total }); // T136d
  if (num(params.sway, 0) > 0) return swayStairs(params, cursor, { W, n, rise, run, total });
  const F = frame2(cursor);
  const bottom = Math.min(F.y, F.y + total) - FLOOR_T;
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const top = F.y + (i + 1) * rise;
    const s0 = i * run, s1 = (i + 1) * run;
    pieces.push(F.obox(s0, s1, -h, h, top, bottom, { ...look(params), stair: true }));
    if (params.walls !== false) {
      pieces.push(F.obox(s0, s1, -h - 0.3, -h, top + WALL_H, bottom, { wall: true }));
      pieces.push(F.obox(s0, s1, h, h + 0.3, top + WALL_H, bottom, { wall: true }));
    }
  }
  const L = n * run;
  const rail = [F.point(0), F.point(L, 0, total)];
  return { path: [], pieces, rail, exit: F.cursor(L, 0, total, 0, W), breakStart: true, breakEnd: true };
}

// T136: stairs that sway (a Dessert Town rock-candy ledge flight). params.sway = degrees of heading swing (5-40), waves (1, 1-4), dir
// ("left" | "right": which way it swings first, default "right"). The centre line wanders like `curve` (heading = start + dir * sway *
// sin(2 PI waves s / L), L = steps * run) and ends on the start heading; each step is one block along the chord between its two centre-line
// points, turned to that chord. Every block reaches back under the one before by the wedge the turn opens at their joint (plus 0.15 m), and
// the last one on past the end by the wedge to the start heading, so no gap opens on the outer side of a turn (a higher block over a lower
// one is a step; over the next ribbon it is at the same height). Side walls as straight stairs (walls: false = none).
function swayStairs(params, cursor, { W, n, rise, run, total }) {
  const h = W / 2, L = n * run, y0 = cursor.y || 0;
  const amp = clamp(num(params.sway, 20), 5, 40) * DEG, waves = clamp(Math.round(num(params.waves, 1)), 1, 4);
  const sign = params.dir === "left" ? -1 : 1, yaw0 = cursor.yaw || 0;
  const heading = (s) => yaw0 + sign * amp * Math.sin((2 * Math.PI * waves * s) / L);
  const pts = [{ x: cursor.x || 0, z: cursor.z || 0 }];
  let x = pts[0].x, z = pts[0].z;
  const sub = 40;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < sub; j++) { const s = (i + (j + 0.5) / sub) * run, a = heading(s); x += Math.sin(a) * (run / sub); z += Math.cos(a) * (run / sub); }
    pts.push({ x, z });
  }
  const chordYaw = (i) => Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  const bottom = Math.min(y0, y0 + total) - FLOOR_T;
  const wedge = (a, b) => h * Math.abs(Math.tan(Math.min(1.2, Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)))) + 0.15;
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const yaw = chordYaw(i), back = wedge(yaw, i === 0 ? yaw0 : chordYaw(i - 1)), fwd = i === n - 1 ? wedge(yaw, yaw0) : 0;
    const F = frame2({ x: pts[i].x, y: y0, z: pts[i].z, yaw });
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    const top = y0 + (i + 1) * rise;
    pieces.push(F.obox(-back, len + fwd, -h, h, top, bottom, { ...look(params), stair: true }));
    if (params.walls !== false) {
      pieces.push(F.obox(-back, len + fwd, -h - 0.3, -h, top + WALL_H, bottom, { wall: true }));
      pieces.push(F.obox(-back, len + fwd, h, h + 0.3, top + WALL_H, bottom, { wall: true }));
    }
  }
  const rail = pts.map((p, i) => ({ x: round(p.x), y: round(y0 + i * rise), z: round(p.z) }));
  const e = pts[n];
  const exit = { x: round(e.x), y: round(y0 + total), z: round(e.z), yaw: round(yaw0), w: W };
  return { path: [], pieces, rail, exit, breakStart: true, breakEnd: true };
}

// T136d: pillar hops (a Dessert Town rock-candy pillar flight; stairs with `pillars: gap`, up only). Instead of solid steps, steps - 1 round
// pillars (disc pieces, `pillar: true`, radius `pillarRadius` (1.4, 1.1 .. width / 2), tops rising `rise` each) with `gap` m (0.5 .. MAX_GAP)
// of open air before, between and after them (the next section starts after the last gap: its top is the last hop). The centre line wanders
// like `curve` (sway degrees, waves, dir). Under the flight a catch floor (a closed ribbon `catch: true`, `catchDrop` m (0.6, 0.2-1) under
// the start height, the width of the path, its closed edges and ends are the walls): a missed hop lands there, not out of the level, and
// pillar 1 (rise + catchDrop above it) is the way back up. Every pillar reaches down to the catch floor. A face block under the start edge
// and a landing block under the next section's start (`stair: true`, top = the end height) close the pit's two ends.
// Length = steps * gap + (steps - 1) * 2 * pillarRadius (the `run` is not used).
function pillarHops(params, cursor, { W, n, rise, total }) {
  const gap = clamp(num(params.pillars, 1.5), 0.5, MAX_GAP);
  const r = clamp(num(params.pillarRadius, 1.4), 1.1, W / 2);
  const drop = clamp(num(params.catchDrop, 0.6), 0.2, MAX_STEP);
  const y0 = cursor.y || 0, pitY = y0 - drop, L = n * gap + (n - 1) * 2 * r;
  const waves = clamp(Math.round(num(params.waves, 1)), 1, 4), rMin = Math.max(MIN_RADIUS, W / 2 + 1);
  const amp = Math.min(clamp(num(params.sway, 0), 0, 40) * DEG, L / (2 * Math.PI * waves * rMin));
  const T = createTracer({ ...cursor, y: pitY });
  if (amp > 0) T.wander(L, amp, waves, params.dir === "left" ? -1 : 1); else T.line(L);
  T.line(1.0); // the pit runs on under the landing block
  const pit = T.ribbon(W, {}, { ...look(params), catch: true });
  const geo = createRibbon(pit);
  const at = (s, y) => { const p = ribbonPointAt(geo, s); return { x: round(p.x), y: round(y), z: round(p.z), yaw: Math.atan2(p.tx, p.tz) }; };
  const pieces = [pit];
  const rail = [at(0, y0)];
  for (let k = 0; k < n - 1; k++) {
    const c = gap + r + k * (2 * r + gap), top = y0 + (k + 1) * rise, p = at(c, top);
    pieces.push({ type: "disc", x: p.x, y: round(top - (top - pitY + FLOOR_T) / 2), z: p.z, r: round(r), h: round(top - pitY + FLOOR_T), ...look(params), pillar: true, seed: k });
    for (const f of [-0.8, -0.4, 0, 0.4, 0.8]) rail.push(at(c + f * r, top));
  }
  rail.push(at(L, y0 + total));
  const s0 = at(0, y0), e = at(L, y0 + total);
  pieces.push(frame2({ x: s0.x, y: y0, z: s0.z, yaw: s0.yaw }).obox(-0.3, 0, -W / 2, W / 2, y0, pitY - FLOOR_T, { ...look(params), pitFace: true }));
  pieces.push(frame2({ x: e.x, y: y0 + total, z: e.z, yaw: e.yaw }).obox(0, 1.0, -W / 2, W / 2, y0 + total, pitY - FLOOR_T, { ...look(params), stair: true, landing: true }));
  const exit = { x: e.x, y: round(y0 + total), z: e.z, yaw: round(cursor.yaw || 0), w: W };
  return { path: [], pieces, rail: rail.map(({ x, y, z }) => ({ x, y, z })), exit, breakStart: true, breakEnd: true };
}

export const stepsUp = (params, cursor) => steps(params, cursor, 1);
export const stepsDown = (params, cursor) => steps(params, cursor, -1);

// Eased slope. params: length (12), rise (2), width (6), walls, color. Lengthened when needed so the steepest
// point is <= ~0.3 (the rise is kept).
function ramp(params, cursor, dir) {
  const W = widthOf(params);
  const rise = Math.abs(num(params.rise, 2)) * dir;
  const L = Math.max(clamp(num(params.length, 12), 2, 200), slopeLength(rise));
  const T = createTracer(cursor).line(L, rise);
  return { path: [T.ribbon(W, { openEdges: openSides(params, L) }, look(params))], pieces: [], rail: T.rail(), exit: T.exit(W) };
}

export const rampUp = (params, cursor) => ramp(params, cursor, 1);
export const rampDown = (params, cursor) => ramp(params, cursor, -1);

// A gap with a leaf platform sliding back and forth across it (any yaw; a turned platform carries `yaw`). The lead path's end and the tail
// path's start are open (docks). params: lead (3), tail (3), platform (3, length along the path), platformWidth
// (3), travel (3, slide distance), period (6, 4-6 s), phase (0), width (6), walls, color, raftColor (T136, optional: the raft's tint only),
// noTail (T136b, optional: true = no tail path; the section ends at the raft's far end over open water, with a break).
// Slide speed is kept <= 1.5 m/s by shortening `travel`; the ends pause 0.8 s.
export function movingPlatform(params, cursor) {
  if (params.lift !== undefined) return liftPlatform(params, cursor); // T136d
  const F = frame2(cursor);
  const W = widthOf(params);
  const lead = clamp(num(params.lead, 3), 1, 50);
  const tail = clamp(num(params.tail, 3), 1, 50);
  const P = clamp(num(params.platform, 3), 2, 6);
  const PW = clamp(num(params.platformWidth, 3), 2, W);
  const period = clamp(num(params.period, 6), MOVER.minPeriod, MOVER.maxPeriod);
  const maxTravel = MOVER.maxSpeed * (period / 2 - MOVER.pause);
  const travel = round(clamp(num(params.travel, 3), 1, maxTravel));
  const yaw = F.yaw;
  const q = Math.round(yaw / (Math.PI / 2));
  const aligned = Math.abs(yaw - q * (Math.PI / 2)) < 1e-6;
  const alongX = aligned && Math.abs(q) % 2 === 1;
  // Platform size: on a quarter-turn yaw the v1 axis-aligned shape (P along the path, PW across). At any other yaw
  // the platform is PW across x P along, turned by the path yaw (collision.js turns it as an oriented box, like
  // obox: w along its local x, d along its local z) so it never reaches back over the path end.
  const w = aligned ? (alongX ? P : PW) : PW, d = aligned ? (alongX ? PW : P) : P;
  const D = P / 2;
  const gap = round(2 * D + travel);
  const T = createTracer(cursor);
  T.line(lead);
  const near = T.ribbon(W, { openEnd: true, openEdges: openSides(params, lead) }, look(params));
  // T136b: noTail = open water after the raft's far end (no tail path; the next section starts there with a break, e.g. a macaron island)
  const noTail = params.noTail === true;
  T.skip(gap);
  let far = null;
  if (!noTail) { T.line(tail); far = T.ribbon(W, { openStart: true, openEdges: openSides(params, tail) }, look(params)); }
  const a = F.point(lead + D), b = F.point(lead + D + travel);
  const mover = { from: a, to: b, w: round(w), h: 0.4, d: round(d), period, pause: MOVER.pause, phase: num(params.phase, 0) };
  if (!aligned) mover.yaw = round(yaw);
  if (params.color) mover.color = params.color;
  if (typeof params.raftColor === "string") mover.color = params.raftColor; // T136: tints the raft only (a Dessert Town biscuit raft), not the docks
  if (noTail) return { path: [near], pieces: [], rail: T.rail(), movers: [mover], exit: T.exit(W), breakEnd: true };
  return { path: [near, far], pieces: [], rail: T.rail(), movers: [mover], exit: T.exit(W) };
}

// T136d: a lift (movingPlatform with `lift`: a Dessert Town crystal lift). A lower floor (lead + platform + liftGap m; its far end is closed:
// the wall under the upper ledge), the platform (platform m along x platformWidth m across, 0.4 m thick) resting on the floor at its bottom
// stop (top 0.4 m over the floor: a small step up) and gliding straight up to the upper ledge (lift m above the lower floor; travel =
// lift - 0.4), then an upper floor (tail m) starting liftGap m (0.6, 0.3-1.2) past the platform's far edge. Slow: period (9 s, 6-12 s) with
// a pause (1.5 s, 0.8-3) at both stops, the slide never faster than MOVER.maxSpeed. A missed step off at the top lands on the lower floor.
// The mover carries `elevator: true` (and `look`, e.g. "crystalLift", drawn by actors/hazards.js). params: lead (3), tail (3), platform (3),
// platformWidth (3), lift (3.4, 1.4-6), liftGap, period, pause, phase (0), width (6), walls, color, look.
export const LIFT = { h: 0.4, gap: 0.6, period: 9, pause: 1.5 };
function liftPlatform(params, cursor) {
  const F = frame2(cursor);
  const W = widthOf(params);
  const lead = clamp(num(params.lead, 3), 1, 50), tail = clamp(num(params.tail, 3), 1, 50);
  const P = clamp(num(params.platform, 3), 2, 6), PW = clamp(num(params.platformWidth, 3), 2, W);
  const rise = clamp(num(params.lift, 3.4), LIFT.h + 1, 6), gap = clamp(num(params.liftGap, LIFT.gap), 0.3, 1.2);
  const pause = clamp(num(params.pause, LIFT.pause), MOVER.pause, 3);
  const period = Math.max(clamp(num(params.period, LIFT.period), 6, 12), 2 * (pause + (rise - LIFT.h) / MOVER.maxSpeed));
  const T = createTracer(cursor);
  T.line(lead + P + gap);
  const low = T.ribbon(W, { openEdges: openSides(params, lead + P + gap) }, { ...look(params), liftLow: true });
  const lowRail = T.rail();
  const U = createTracer(F.cursor(lead + P + gap, 0, rise));
  U.line(tail);
  const high = U.ribbon(W, { openStart: true, openEdges: openSides(params, tail) }, look(params));
  const c = F.point(lead + P / 2);
  const mover = {
    from: { x: c.x, y: round(F.y + LIFT.h), z: c.z }, to: { x: c.x, y: round(F.y + rise), z: c.z },
    w: round(PW), h: LIFT.h, d: round(P), period: round(period), pause: round(pause), phase: num(params.phase, 0), yaw: round(F.yaw), elevator: true,
  };
  if (typeof params.look === "string") mover.look = params.look;
  if (params.color) mover.color = params.color;
  return { path: [low, high], pieces: [], rail: [...lowRail, ...U.rail()], movers: [mover], exit: U.exit(W) };
}

// A lane where one log at a time appears at the far end, shakes for 1.5 s, then rolls toward the start.
// params: length (16, 10-40), width (6), speed (2, 1-3 m/s), radius (0.4, 0.3-0.5), rest (2), walls, color.
// T136d (all optional; without them the lane is as before): count (1-4 logs taking turns on the lane, default 1) and spacing (s between
// their releases, default 5, 3-10): each log waits `delay` = k * spacing before its first release and `rest` is set so one log's cycle is
// count * spacing s (the turns stay evenly spaced); niches (0-4): side niches off the lane where no log reaches (alternating right / left,
// evenly along it), each nicheWidth (2.4, 1.6-4) wide and nicheDepth (1.6, 1.2-3) deep (side ribbons `niche: true`); look (passed on to the
// logs, e.g. "biscuit": actors/hazards.js draws a biscuit log with caramel end caps).
export function rollingLane(params, cursor) {
  const F = frame2(cursor);
  const W = widthOf(params);
  const L = clamp(num(params.length, 16), 10, 40);
  const T = createTracer(cursor).line(L);
  const roller = {
    from: F.point(L - 1.2), to: F.point(0.6),
    length: round(Math.max(1, W - 1)),
    radius: clamp(num(params.radius, 0.4), 0.3, 0.5),
    speed: clamp(num(params.speed, 2), ROLL.minSpeed, ROLL.maxSpeed),
    rest: clamp(num(params.rest, ROLL.rest), 1, 10),
  };
  if (typeof params.look === "string") roller.look = params.look;
  const count = clamp(Math.round(num(params.count, 1)), 1, 4);
  const rollers = [roller];
  if (count > 1) {
    const spacing = clamp(num(params.spacing, 5), 3, 10), len = Math.hypot(roller.to.x - roller.from.x, roller.to.z - roller.from.z);
    roller.rest = round(Math.max(1, count * spacing - ROLL.warn - ROLL.pop - len / roller.speed));
    roller.delay = 0;
    for (let k = 1; k < count; k++) rollers.push({ ...roller, delay: round(k * spacing) });
  }
  const nn = clamp(Math.round(num(params.niches, 0)), 0, 4);
  const nw = clamp(num(params.nicheWidth, 2.4), 1.6, 4), nd = clamp(num(params.nicheDepth, 1.6), 1.2, 3), h = W / 2;
  const openEdges = openSides(params, L), pieces = [];
  for (let i = 0; i < nn; i++) {
    const s = (L * (i + 1)) / (nn + 1), side = i % 2 ? -1 : 1, sideName = side > 0 ? "right" : "left";
    openEdges.push({ from: round(s - nw / 2), to: round(s + nw / 2), side: sideName });
    const a = F.point(s, side * h), b = F.point(s, side * (h + nd));
    pieces.push({ type: "ribbon", points: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }], elev: [a.y, b.y], width: round(nw), openStart: true, openEnd: false, openEdges: [], side: true, niche: true, ...look(params) });
  }
  return {
    path: [T.ribbon(W, { openEdges }, look(params))], pieces, rail: T.rail(),
    rollers, exit: T.exit(W),
  };
}

// An optional detour beside the main path: a side ribbon leaves the main path's edge through an opening near the
// start (heading straight out), bends round (corner radius up to sideWidth / 2 + hedge), runs alongside and comes
// back in through a second opening near the end. Both openings and both ends of the side ribbon are open; the strip
// between the paths (the hedge) is not walkable, so closed edges keep Mikoy on either path. The rail stays on the
// main path. params: side ("left" | "right", default "left"), length (16, main straight; adjusted so the detour is
// 10-25 m), width (6), sideWidth (3, 2-6; also the width of each opening), hedge (1.5, 0.6-3, gap between the
// paths), gems (3, 2-4), walls, color.
export const DETOUR_MIN = 10, DETOUR_MAX = 25;
const IN = 1; // the openings start this far from the ends of the main straight
export function gemSidePath(params, cursor) {
  const F = frame2(cursor);
  const W = widthOf(params);
  const sw = clamp(num(params.sideWidth, 3), 2, 6);
  const sep = clamp(num(params.hedge, 1.5), 0.6, 3);
  const sideName = params.side === "right" ? "right" : "left";
  const side = sideName === "right" ? 1 : -1;
  const h = W / 2, D = sep + sw / 2, rhoMin = sw / 2 + 0.5;
  const minL = 2 * IN + sw + 2 * rhoMin;
  const shape = (L) => {
    const run = L - 2 * IN - sw; // between the two legs' centre lines
    const rho = clamp(run / 2, rhoMin, D);
    return { rho, run, detour: 2 * (D - rho) + Math.PI * rho + Math.max(0, run - 2 * rho) };
  };
  const solve = (target) => { // smallest L with detour >= target (detour grows with L)
    let lo = minL, hi = 400;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (shape(m).detour < target) lo = m; else hi = m; }
    return hi;
  };
  let L = Math.max(minL, clamp(num(params.length, 16), 4, 400));
  if (shape(L).detour < DETOUR_MIN) L = solve(DETOUR_MIN);
  if (shape(L).detour > DETOUR_MAX) L = Math.max(minL, solve(DETOUR_MAX) - 1e-6);
  L = round(L);
  const { rho, run } = shape(L);
  const s1 = IN + sw / 2, s2 = s1 + run;
  const ext = look(params);

  const T = createTracer(cursor).line(L);
  const main = T.ribbon(W, {
    openEdges: [
      ...openSides(params, L),
      { from: s1 - sw / 2, to: s1 + sw / 2, side: sideName },
      { from: s2 - sw / 2, to: s2 + sw / 2, side: sideName },
    ],
  }, ext);
  const start = F.point(s1, side * h);
  const quarter = Math.PI / 2;
  const S = createTracer({ x: start.x, y: start.y, z: start.z, yaw: F.yaw + side * quarter });
  S.line(D - rho).arc(-side * quarter, rho).line(Math.max(0, run - 2 * rho)).arc(-side * quarter, rho).line(D - rho);
  const sideRb = S.ribbon(sw, { openStart: true, openEnd: true }, { ...ext, side: true });
  const geo = createRibbon(sideRb);
  const n = clamp(Math.round(num(params.gems, 3)), 2, 4);
  const gems = [];
  for (let i = 0; i < n; i++) {
    const p = ribbonPointAt(geo, geo.length * (0.2 + (0.6 * (i + 0.5)) / n));
    gems.push({ x: round(p.x), y: round(p.y), z: round(p.z) });
  }
  return { path: [main], pieces: [sideRb], rail: T.rail(), gems, detour: round(geo.length), exit: T.exit(W) };
}

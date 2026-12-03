// T34 natural path v2 checks (src/world/setpieces/natural.js, src/world/assemble.js assembleV2). Pure: the assembler,
// ribbon geometry and collision only (collision is used for the mover ride check). Each check builds a small v2 stage
// (`"version": 2`) and reads the assembled rail, ribbons, discs and oboxes.
// Covers: arc bends (radius >= 6 m, angle range), S-bend curves, eased slopes (steepest <= 0.3), stairs option,
// stepping-stone discs (gap <= 2 m), joins (merged ribbons, width-change overlap, same height and tangent), open ends
// at gaps, docks and side openings, the rail following the centre lines, continuous yaw, no walls, and a moving
// platform at a turned yaw that Mikoy can ride.
// The walk and sprint bots on the three demo stages are in tests/v2-demo-bots.test.mjs.
// Run: node --test tests/natural-v2.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, sampleCentreline, ribbonElevation, ribbonLocal } from "../src/world/ribbon.js";
import { createWorld } from "../src/world/collision.js";
import { platformAt } from "../src/logic/movers.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const DEG = Math.PI / 180;
const TOL = 1e-6;
const v2 = (sections, extra = {}) => assembleStage({ id: "v2-check", name: "v2 check", theme: "forest", version: 2, sections, ...extra });
const ribbonsOf = (s) => s.pieces.filter((p) => p.type === "ribbon");
const discsOf = (s) => s.pieces.filter((p) => p.type === "disc");
const angleDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const headingOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // yaw convention of the game: facing +z is 0

// Rail points (x, z) with the heading of each segment.
function railHeadings(s) {
  const out = [];
  for (let i = 1; i < s.rail.length; i++) {
    const a = s.rail[i - 1], b = s.rail[i];
    if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) continue;
    out.push({ a, b, h: headingOf(a, b), len: Math.hypot(b.x - a.x, b.z - a.z) });
  }
  return out;
}

// Total turn of a section: the heading of the last rail segment minus the start yaw. The assembler closes every
// section with the 8 m goal pad (straight), so that last heading is exact. Chord headings inside an arc are not used
// (the first chord of a 1 m sampled arc is biased by half a sample's turn).
function turnOf(s, startYaw = 0) {
  return angleDiff(startYaw, railHeadings(s).at(-1).h);
}
const railLength = (s) => railHeadings(s).reduce((t, seg) => t + seg.len, 0);

// Smallest circumradius of the rail, over triples of consecutive points that are at least 0.3 m apart.
function minRailRadius(s) {
  const P = s.rail;
  let min = Infinity;
  for (let i = 1; i < P.length - 1; i++) {
    const p = P[i - 1], q = P[i], r = P[i + 1];
    const a = Math.hypot(q.x - p.x, q.z - p.z), b = Math.hypot(r.x - q.x, r.z - q.z), c = Math.hypot(r.x - p.x, r.z - p.z);
    if (a < 0.3 || b < 0.3) continue;
    const area2 = Math.abs((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
    if (area2 < 1e-9) continue;
    min = Math.min(min, (a * b * c) / (2 * area2));
  }
  return min;
}

// Largest slope (rise per metre) of a ribbon's walking surface, measured every 2 cm.
function maxSlopeOf(p) {
  const rb = createRibbon(p);
  let max = 0;
  const step = 0.02;
  for (let s = 0; s + step <= rb.length; s += step) {
    const dy = ribbonElevation(rb, s + step) - ribbonElevation(rb, s);
    max = Math.max(max, Math.abs(dy) / step);
  }
  return max;
}

// ---- arc bends ----

test("bend: the default bend turns 90 degrees on a radius of at least 6 m", () => {
  const s = v2([{ type: "bend" }]);
  const turn = turnOf(s);
  assert.ok(Math.abs(Math.abs(turn) - 90 * DEG) < 0.5 * DEG, `turn ${(turn / DEG).toFixed(2)} deg`);
  const R = minRailRadius(s);
  assert.ok(R >= 6 - 0.05, `smallest radius ${R.toFixed(2)} m (need >= 6)`);
  assert.ok(R <= 9, `smallest radius ${R.toFixed(2)} m: the default bend is radius max(8, width)`);
});

for (const angle of [37, 150]) {
  test(`bend: angle ${angle} degrees turns that much (radius >= 6 m)`, () => {
    const s = v2([{ type: "bend", angle, dir: "left" }]);
    const turn = turnOf(s);
    assert.ok(Math.abs(Math.abs(turn) - angle * DEG) < 0.5 * DEG, `turn ${(turn / DEG).toFixed(2)} deg, want ${angle}`);
    assert.ok(turn < 0, "dir left turns the other way (negative heading change)");
    assert.ok(minRailRadius(s) >= 6 - 0.05, `radius ${minRailRadius(s).toFixed(2)} m`);
  });
}

test("bend: a radius below 6 m is raised to 6 m (kid-safe minimum)", () => {
  const s = v2([{ type: "bend", radius: 2, angle: 90 }]);
  const R = minRailRadius(s);
  assert.ok(R >= 6 - 0.05, `radius ${R.toFixed(2)} m with radius 2 requested`);
});

test("bend: the angle is clamped to 5..180 degrees", () => {
  const tBig = turnOf(v2([{ type: "bend", angle: 400 }]));
  assert.ok(Math.abs(Math.abs(tBig) - 180 * DEG) < 0.5 * DEG, `400 gives ${(tBig / DEG).toFixed(2)} deg, want 180`);
  const tSmall = turnOf(v2([{ type: "bend", angle: 1 }]));
  assert.ok(Math.abs(Math.abs(tSmall) - 5 * DEG) < 0.5 * DEG, `1 gives ${(tSmall / DEG).toFixed(2)} deg, want 5`);
});

// ---- S-bend curves ----

test("curve: wanders in an S (heading swings both ways), ends on the start heading and on the start line", () => {
  const s = v2([{ type: "curve" }]);
  const hs = railHeadings(s);
  const h0 = hs[0].h;
  const swings = hs.map((seg) => angleDiff(h0, seg.h) / DEG);
  assert.ok(Math.max(...swings) > 1, `max swing ${Math.max(...swings).toFixed(1)} deg: the curve bends one way`);
  assert.ok(Math.min(...swings) < -1, `min swing ${Math.min(...swings).toFixed(1)} deg: the curve bends the other way`);
  const endTurn = turnOf(s) / DEG; // exit heading (the goal pad) against the start heading 0
  assert.ok(Math.abs(endTurn) < 0.05, `exit heading ${endTurn.toFixed(3)} deg off the start heading`);
  const end = s.rail[s.rail.length - 1];
  assert.ok(Math.abs(end.x) < 0.05, `exit ${end.x.toFixed(3)} m off the start line (start heading +z)`);
  assert.ok(minRailRadius(s) >= 6 - 0.05, `radius ${minRailRadius(s).toFixed(2)} m`);
});

test("curve: the wander is 30 m long by default (the rail also holds the 8 m goal pad)", () => {
  const s = v2([{ type: "curve" }]);
  const curveLen = railLength(s) - 8; // the goal pad after it is 8 m
  assert.ok(Math.abs(curveLen - 30) < 0.5, `curve length ${curveLen.toFixed(2)} m`);
});

// ---- eased slopes ----

for (const [label, sec, rise] of [
  ["rampUp (rise 2, asked for 4 m long)", { type: "rampUp", rise: 2, length: 4 }, 2],
  ["rampDown (rise 1.8)", { type: "rampDown", rise: 1.8, length: 6 }, -1.8],
  ["stepsUp (3 steps of 0.6, no stairs)", { type: "stepsUp", steps: 3, rise: 0.6, run: 3 }, 1.8],
]) {
  test(`eased slope: ${label} has a steepest point of 0.3 or less and keeps its rise`, () => {
    const s = v2([sec]);
    const ribs = ribbonsOf(s);
    assert.equal(ribs.length, 1, "one walking ribbon for the slope");
    const slope = maxSlopeOf(ribs[0]);
    assert.ok(slope <= 0.3 + 0.01, `steepest point ${slope.toFixed(3)} (max 0.3)`);
    const rb = createRibbon(ribs[0]);
    const total = ribbonElevation(rb, rb.length) - ribbonElevation(rb, 0);
    assert.ok(Math.abs(total - rise) < 0.01, `rise ${total.toFixed(3)} m, want ${rise}`);
  });
}

// ---- stairs option ----

test("stairs: stepsUp with stairs true gives one stair block per step, each at most 1 m high, with side walls", () => {
  const s = v2([{ type: "stepsUp", steps: 3, rise: 0.5, run: 2.5, stairs: true }]);
  const stairs = s.pieces.filter((p) => p.type === "obox" && p.stair);
  assert.equal(stairs.length, 3, `stair blocks ${stairs.length}`);
  const tops = stairs.map((p) => p.y + p.h / 2).sort((a, b) => a - b);
  for (let i = 1; i < tops.length; i++) {
    const rise = tops[i] - tops[i - 1];
    assert.ok(Math.abs(rise - 0.5) < 1e-3, `step ${i} rise ${rise.toFixed(3)} m`);
    assert.ok(rise <= 1, "every step is a jump (rise <= 1 m)");
  }
  const walls = s.pieces.filter((p) => p.type === "obox" && p.wall);
  assert.equal(walls.length, 6, `side walls ${walls.length} (two per step)`);
});

test("stairs: a rise above 1 m per step is clamped to 1 m (every step stays a jump)", () => {
  const s = v2([{ type: "stepsUp", steps: 2, rise: 5, run: 3, stairs: true }]);
  const stairs = s.pieces.filter((p) => p.type === "obox" && p.stair).map((p) => p.y + p.h / 2).sort((a, b) => a - b);
  assert.ok(Math.abs(stairs[1] - stairs[0] - 1) < 1e-3, `step rise ${(stairs[1] - stairs[0]).toFixed(3)} m, want 1 (clamped)`);
});

// ---- stepping stones ----

test("steppingStones: discs of irregular sizes, each edge-to-edge gap 2 m or less", () => {
  const s = v2([{ type: "steppingStones", count: 6 }]);
  const discs = discsOf(s);
  assert.equal(discs.length, 6, `discs ${discs.length}`);
  assert.ok(discs.every((d) => d.stone === true), "every disc is a stone");
  const radii = new Set(discs.map((d) => d.r.toFixed(3)));
  assert.ok(radii.size >= 4, `${radii.size} different stone sizes`);
  assert.ok(discs.every((d) => d.r >= 0.75 - 1e-9), "no stone smaller than 0.75 m radius");
  for (let i = 1; i < discs.length; i++) {
    const a = discs[i - 1], b = discs[i];
    const gap = Math.hypot(b.x - a.x, b.z - a.z) - a.r - b.r;
    assert.ok(gap > 0 && gap <= 2 + 1e-6, `gap between stones ${i - 1} and ${i}: ${gap.toFixed(3)} m (kid limit 2 m)`);
  }
});

test("steppingStones: a gap param above 2 m is capped at 2 m", () => {
  const s = v2([{ type: "steppingStones", count: 4, gap: 3.5 }]);
  const discs = discsOf(s);
  for (let i = 1; i < discs.length; i++) {
    const a = discs[i - 1], b = discs[i];
    const gap = Math.hypot(b.x - a.x, b.z - a.z) - a.r - b.r;
    assert.ok(gap <= 2 + 1e-6, `gap ${gap.toFixed(3)} m with gap 3.5 asked`);
  }
});

test("steppingStones: the rail is open at both ends of the stones (breakStart and breakEnd open the path ends)", () => {
  const s = v2([{ type: "straight", length: 6 }, { type: "steppingStones", count: 3 }, { type: "straight", length: 6 }]);
  const ribs = ribbonsOf(s);
  assert.ok(ribs.length >= 2, `${ribs.length} ribbons around the stones`);
  const before = ribs[0], after = ribs[ribs.length - 1];
  assert.equal(before.openEnd, true, "the ribbon before the stones is open at its end");
  assert.equal(after.openStart, true, "the ribbon after the stones is open at its start");
});

// ---- joins ----

test("joins: two straights of the same width and look merge into one ribbon (no seam)", () => {
  const s = v2([{ type: "straight", length: 10 }, { type: "straight", length: 10 }]);
  assert.equal(s.pieces.filter((p) => p.seam).length, 0, "no seam boxes in v2");
  assert.equal(ribbonsOf(s).length, 1, `ribbons ${ribbonsOf(s).length}`);
});

test("joins: a width change overlaps the narrower ribbon 1 m into the wider one, with equal height and tangent", () => {
  const s = v2([{ type: "straight", length: 10, width: 6 }, { type: "straight", length: 10, width: 3 }]);
  const ribs = ribbonsOf(s);
  assert.equal(ribs.length, 2, `ribbons ${ribs.length}`);
  const [wide, narrow] = ribs[0].width === 6 ? ribs : [ribs[1], ribs[0]];
  const wEnd = wide.points[wide.points.length - 1], nStart = narrow.points[0];
  const overlap = Math.hypot(wEnd.x - nStart.x, wEnd.z - nStart.z);
  assert.ok(Math.abs(overlap - 1) < 0.01, `overlap ${overlap.toFixed(3)} m, want 1`);
  assert.ok(Math.abs(narrow.elev[0] - wide.elev[wide.elev.length - 1]) < 1e-6, "same height at the join");
  const wd = [wEnd.x - wide.points[wide.points.length - 2].x, wEnd.z - wide.points[wide.points.length - 2].z];
  const nd = [narrow.points[1].x - nStart.x, narrow.points[1].z - nStart.z];
  const cos = (wd[0] * nd[0] + wd[1] * nd[1]) / (Math.hypot(...wd) * Math.hypot(...nd));
  assert.ok(cos > 1 - 1e-9, `same tangent at the join (cos ${cos.toFixed(6)})`);
  assert.equal(wide.openEnd, false, "the wide ribbon's end at the join is closed");
  assert.equal(narrow.openStart, false, "the narrow ribbon's start at the join is closed");
});

test("joins: a bend followed by a straight of the same width is one ribbon; a slope into flat ground has no step", () => {
  const bent = v2([{ type: "bend", angle: 60 }, { type: "straight", length: 8 }]);
  assert.equal(ribbonsOf(bent).length, 1, `bend + straight ribbons ${ribbonsOf(bent).length}`);
  const up = v2([{ type: "rampUp", rise: 2, length: 4 }, { type: "straight", length: 8 }]);
  assert.equal(ribbonsOf(up).length, 1, `slope + straight ribbons ${ribbonsOf(up).length}`);
  const rb = createRibbon(ribbonsOf(up)[0]);
  let worst = 0;
  for (let x = 0; x + 0.05 <= rb.length; x += 0.05) worst = Math.max(worst, Math.abs(ribbonElevation(rb, x + 0.05) - ribbonElevation(rb, x)));
  assert.ok(worst <= 0.3 * 0.05 + 0.002, `largest step in 5 cm is ${worst.toFixed(4)} m (a step would be a seam)`);
});

// ---- open ends, docks, openings ----

test("open ends: a gap run opens both ends of every ribbon at each gap, and each gap is 2 m or less", () => {
  const s = v2([{ type: "gapRun", gaps: 2, gap: 5, platform: 5 }]);
  const ribs = ribbonsOf(s);
  assert.equal(ribs.length, 3, `platforms ${ribs.length}`);
  assert.equal(ribs[0].openStart, false, "the first platform's start is closed");
  assert.equal(ribs[0].openEnd, true, "the first platform's end at the gap is open");
  assert.equal(ribs[1].openStart, true, "the middle platform's start at a gap is open");
  assert.equal(ribs[1].openEnd, true, "the middle platform's end at a gap is open");
  assert.equal(ribs[2].openStart, true, "the last platform's start at a gap is open");
  assert.equal(ribs[2].openEnd, false, "the last platform's end (the goal pad) is closed");
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1].points[ribs[i - 1].points.length - 1], b = ribs[i].points[0];
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(gap <= 2 + 1e-6, `gap ${gap.toFixed(3)} m (asked 5, kid limit 2)`);
  }
});

for (const yaw of [0, 0.6]) {
  test(`open ends: a moving platform docks - lead end and tail start are open (start yaw ${yaw})`, () => {
    const s = v2([{ type: "straight", length: 6 }, { type: "movingPlatform" }, { type: "straight", length: 6 }], { start: { x: 0, y: 0, z: 0, yaw } });
    const ribs = ribbonsOf(s);
    assert.equal(ribs.length, 2, `ribbons ${ribs.length}`);
    const lead = ribs[0], tail = ribs[1];
    assert.equal(lead.openEnd, true, "the lead end is open (dock)");
    assert.equal(tail.openStart, true, "the tail start is open (dock)");
    assert.equal(s.movers.length, 1, "one platform");
  });
}

test("open ends: a side nook opens the main edge and its nook starts open", () => {
  const s = v2([{ type: "sideNook", side: "left", gems: 3 }]);
  const main = ribbonsOf(s).find((p) => !p.side && p.width === 6);
  const nook = ribbonsOf(s).find((p) => p.side === true);
  assert.ok(main && nook, "a main ribbon and a nook ribbon");
  assert.ok(main.openEdges.some((e) => e.side === "left"), "the main ribbon has a left opening");
  assert.equal(nook.openStart, true, "the nook is open where it leaves the path");
  assert.equal(s.gems.length, 3, "three gems in the nook");
});

test("open ends: a gem side path leaves and rejoins through openings, and both its ends are open", () => {
  const s = v2([{ type: "gemSidePath", side: "left", gems: 3 }]);
  const main = ribbonsOf(s).find((p) => !p.side);
  const side = ribbonsOf(s).find((p) => p.side === true);
  assert.ok(main && side, "a main ribbon and a side ribbon");
  const leftOpenings = main.openEdges.filter((e) => e.side === "left");
  assert.equal(leftOpenings.length, 2, `left openings ${leftOpenings.length}`);
  assert.equal(side.openStart, true, "the side path's start is open");
  assert.equal(side.openEnd, true, "the side path's end is open");
  const len = createRibbon(side).length; // the detour is the side path's own length
  assert.ok(len >= 10 - 0.05 && len <= 25 + 0.05, `detour ${len.toFixed(2)} m (10-25 m)`);
  assert.equal(s.gems.length, 3, "three gems on the side path");
});

// ---- rail, yaw, walls ----

test("rail: every rail point lies on a ribbon centre line (the rail follows the walking path)", () => {
  const s = v2([{ type: "bend", angle: 70 }, { type: "curve" }, { type: "rampUp", rise: 1.5, length: 8 }, { type: "straight", length: 5 }]);
  // Distance from each rail point to the nearest centre line (the polyline itself, not its samples).
  const geo = ribbonsOf(s).map((p) => createRibbon(p));
  let worst = 0;
  for (const r of s.rail) {
    let best = Infinity;
    for (const rb of geo) best = Math.min(best, ribbonLocal(rb, r.x, r.z).d);
    worst = Math.max(worst, best);
  }
  assert.ok(worst < 0.05, `rail point ${worst.toFixed(3)} m from the nearest centre line`);
});

test("yaw: the cursor is continuous - a start yaw of 0.6 is not snapped, and a straight of 10 m starts 2 m along it", () => {
  const s = v2([{ type: "straight", length: 10 }], { start: { x: 0, y: 0, z: 0, yaw: 0.6 } });
  assert.ok(Math.abs(s.spawn.x - 2 * Math.sin(0.6)) < 0.01 && Math.abs(s.spawn.z - 2 * Math.cos(0.6)) < 0.01, `spawn ${JSON.stringify(s.spawn)}`);
});

test("yaw: a bend turns the heading by its angle from a non-quarter start (continuous, not snapped)", () => {
  const s = v2([{ type: "bend", angle: 90, dir: "right" }], { start: { x: 0, y: 0, z: 0, yaw: 0.6 } });
  const turn = turnOf(s, 0.6);
  assert.ok(Math.abs(Math.abs(turn) - 90 * DEG) < 0.5 * DEG, `turn ${(turn / DEG).toFixed(2)} deg from yaw 0.6`);
});

test("walls: v2 stages have no wall pieces (only stair blocks have side walls)", () => {
  const s = v2([{ type: "straight", length: 5 }, { type: "bend" }, { type: "curve" }, { type: "rampUp", rise: 1, length: 6 },
    { type: "steppingStones", count: 3 }, { type: "gapRun", gaps: 1 }, { type: "stepsDown", steps: 2, rise: 0.5, stairs: false }]);
  assert.equal(s.pieces.filter((p) => p.wall).length, 0, "no wall pieces");
  assert.equal(s.pieces.filter((p) => p.seam || p.barrier).length, 0, "no seam or barrier pieces");
});

// ---- a moving platform at a turned yaw can be ridden ----

test("moving platform at yaw 0.6: Mikoy standing on the platform's start position is carried by it", () => {
  const s = v2([{ type: "straight", length: 8 }, { type: "movingPlatform" }, { type: "straight", length: 8 }], { start: { x: 0, y: 0, z: 0, yaw: 0.6 } });
  const def = s.movers[0];
  const world = createWorld({ player: cfg.player, pieces: s.pieces, movers: s.movers });
  // feet exactly on the platform top (groundedAt allows 0.03 m; main.js respawns 0.05 m above and lets gravity settle)
  const pos = { x: def.from.x, y: def.from.y, z: def.from.z };
  world.update(0, pos);
  assert.ok(world.onMover(pos), "feet on the platform at its start");
  assert.ok(world.groundedAt(pos), "grounded on the platform");
  // carried: find a time when the platform has moved, then check the rider moves with it
  const p0 = platformAt(def, 0);
  let bestT = 0, bestD = 0;
  for (let t = 0.25; t <= 6; t += 0.25) {
    const p = platformAt(def, t), d = Math.hypot(p.x - p0.x, p.z - p0.z);
    if (d > bestD) { bestD = d; bestT = t; }
  }
  assert.ok(bestD > 0.5, `the platform moves ${bestD.toFixed(2)} m within 6 s`);
  const before = { ...pos };
  world.update(0, pos);
  world.update(bestT, pos);
  const want = platformAt(def, bestT);
  assert.ok(Math.abs(pos.x - before.x - (want.x - p0.x)) < 0.05 && Math.abs(pos.z - before.z - (want.z - p0.z)) < 0.05,
    `rider moved (${(pos.x - before.x).toFixed(2)}, ${(pos.z - before.z).toFixed(2)}), platform moved (${(want.x - p0.x).toFixed(2)}, ${(want.z - p0.z).toFixed(2)})`);
});

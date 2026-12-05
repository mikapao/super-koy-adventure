// T56 checks: angled gap ends (ribbon startCut / endCut), the gapRun options (angle, arc gems, brook) and the stream
// field. Pure (no Babylon, no DOM). Run: node --test tests/t56-angled-gaps.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createRibbon, ribbonInside, ribbonDistanceToEdge, ribbonStartS, ribbonEndS,
} from "../src/world/ribbon.js";
import { createWorld } from "../src/world/collision.js";
import { assembleStage } from "../src/world/assemble.js";
import { gapRun, ARC } from "../src/world/setpieces/natural.js";
import { createWalkTest, edgingLayout, CUT_ROOM } from "../src/world/decor/edging.js";
import { trailGeometry, cutShift } from "../src/world/decor/trail.js";
import { createGroundField, bakeWater, brookFrame, GROUND, BROOK } from "../src/world/decor/ground.js";
import { collectGems, createGemState } from "../src/logic/gems.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const DEG = Math.PI / 180;
const r = cfg.player.radius;

// A straight 6 m ribbon along +z from the origin (left = -x), width 6, the end open and cut at `deg` degrees.
const endCutRibbon = (deg, open = true) => ({
  type: "ribbon", points: [{ x: 0, z: 0 }, { x: 0, z: 6 }], elev: [0, 0], width: 6, openStart: false, openEnd: open, endCut: deg * DEG, openEdges: [],
});
// World point at local (s, t) of that ribbon (t + = left = -x).
const P = (s, t) => ({ x: -t, z: s });

test("ribbon: an open end cut at 20 degrees runs from s = 6 + k t (k = tan 20) on every lateral offset", () => {
  const rb = createRibbon(endCutRibbon(20));
  const k = Math.tan(20 * DEG);
  assert.ok(Math.abs(rb.endK - k) < 1e-12, "endK = tan(cut)");
  for (const t of [-2.9, -2, -1, 0, 1, 2, 2.9]) {
    const e = 6 + k * t;
    assert.ok(Math.abs(ribbonEndS(rb, t) - e) < 1e-12, `end line at t ${t}`);
    assert.ok(ribbonInside(rb, e - 0.01, t), `inside just before the cut at t ${t}`);
    assert.ok(!ribbonInside(rb, e + 0.01, t), `outside just past the cut at t ${t}`);
  }
  assert.equal(ribbonStartS(rb, 2), 0, "the (closed) start stays square");
});

test("ribbon: a cut on a CLOSED end is ignored (square end, walls as before)", () => {
  const rb = createRibbon(endCutRibbon(20, false));
  assert.equal(rb.endK, 0);
  assert.ok(!ribbonInside(rb, 6.05, 2.5), "no extension on the long side");
  assert.ok(ribbonInside(rb, 5.95, -2.5), "no shortening on the short side");
});

test("ribbon: distance to an angled open end is measured square to the cut line", () => {
  const rb = createRibbon(endCutRibbon(20));
  const k = Math.tan(20 * DEG), c = Math.cos(20 * DEG);
  for (const t of [-2, 0, 2]) {
    const s = 6 + k * t - 1; // 1 m along the path before the cut
    assert.ok(Math.abs(ribbonDistanceToEdge(rb, s, t) - c) < 1e-9, `t ${t}: ${ribbonDistanceToEdge(rb, s, t)} vs ${c}`);
  }
});

test("collision: ground ends exactly at the cut line (long side reaches further, short side ends sooner)", () => {
  const world = createWorld({ player: cfg.player, pieces: [endCutRibbon(20)] });
  const k = Math.tan(20 * DEG);
  for (const t of [-2.5, -1, 0, 1, 2.5]) {
    const e = 6 + k * t;
    const a = P(e - 0.03, t), b = P(e + 0.03, t);
    assert.equal(world.groundHeight(a.x, a.z, 0.1), 0, `ground just before the cut at t ${t}`);
    assert.equal(world.groundHeight(b.x, b.z, 0.1), -Infinity, `no ground just past the cut at t ${t}`);
  }
});

test("collision: walking straight on at an angled open end walks off it (no invisible wall), on both sides", () => {
  const k = Math.tan(20 * DEG);
  for (const t of [-2.3, 0, 2.3]) {
    const world = createWorld({ player: cfg.player, pieces: [endCutRibbon(20)] });
    const p = P(4, t), pos = { x: p.x, y: 0, z: p.z };
    let leftAt = null;
    for (let i = 0; i < 200 && leftAt === null; i++) {
      world.move(pos, 0, 0, 4, 1 / 60);
      if (!world.groundedAt(pos)) leftAt = pos.z;
    }
    assert.ok(leftAt !== null, `she walked off at t ${t}`);
    const e = 6 + k * t;
    assert.ok(Math.abs(leftAt - e) < 0.1, `t ${t}: left the ground at s ${leftAt.toFixed(3)}, cut line at ${e.toFixed(3)}`);
    assert.ok(Math.abs(-pos.x - t) < 1e-6, "no sideways push");
  }
});

test("collision: the closed side edge still holds in the part of the ribbon past s = length (long side of the cut)", () => {
  const world = createWorld({ player: cfg.player, pieces: [endCutRibbon(20)] });
  const p = P(6.3, 1.5), pos = { x: p.x, y: 0, z: p.z }; // inside: 6.3 < 6 + 1.5 tan 20 (6.55)
  assert.ok(world.groundedAt(pos), "standing on the extension");
  for (let i = 0; i < 60; i++) world.move(pos, -4, 0, 0, 1 / 60); // push left (-x)
  assert.ok(-pos.x <= 3 - r + 1e-3, `held by the left wall: t ${(-pos.x).toFixed(3)} (max ${3 - r})`);
});

// ---- gapRun ----

const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0.4 };

test("gapRun without the T56 options is unchanged: no cuts, no gems, no brooks", () => {
  const out = gapRun({ gaps: 2, gap: 1.4, platform: 6 }, ORIGIN);
  for (const p of out.path) { assert.equal(p.startCut, undefined); assert.equal(p.endCut, undefined); }
  assert.equal(out.gems, undefined);
  assert.equal(out.brooks, undefined);
});

for (const angle of [15, -20, 25]) {
  test(`gapRun angle ${angle}: the jump measured along the path is the same gap at every lateral offset`, () => {
    const gap = 1.4;
    const s = assembleStage({ id: "t", version: 2, start: ORIGIN, sections: [{ type: "straight", length: 6 }, { type: "gapRun", gaps: 2, gap, platform: 6, angle }] });
    const world = createWorld({ player: cfg.player, pieces: s.pieces });
    const fx = Math.sin(ORIGIN.yaw), fz = Math.cos(ORIGIN.yaw), lx = -fz, lz = fx;
    for (const t of [-2.6, -1.3, 0, 1.3, 2.6]) {
      // scan along the path at lateral offset t through both gaps: lengths of the no-ground runs
      const holes = [];
      let run = 0;
      for (let a = 2; a < 6 + 3 * 6 + 2 * gap; a += 0.005) {
        const x = ORIGIN.x + fx * a + lx * t, z = ORIGIN.z + fz * a + lz * t;
        if (world.groundHeight(x, z, 0.1) === -Infinity) run += 0.005;
        else if (run > 0) { holes.push(run); run = 0; }
      }
      assert.equal(holes.length, 2, `t ${t}: ${holes.length} gaps`);
      for (const h of holes) assert.ok(Math.abs(h - gap) < 0.02, `t ${t}: gap along the path ${h.toFixed(3)} m, want ${gap}`);
    }
  });
}

test("gapRun angle: the cut is parallel on both sides of a gap and the slot is gap * cos(angle) across", () => {
  const out = gapRun({ gaps: 1, gap: 1.5, platform: 6, angle: 20 }, ORIGIN);
  assert.equal(out.path[0].endCut, out.path[1].startCut);
  assert.ok(Math.abs(out.path[0].endCut - 20 * DEG) < 1e-6);
  assert.equal(out.path[0].openEnd, true);
  assert.equal(out.path[1].openStart, true);
  // perpendicular distance between the two (parallel) cut lines
  const near = createRibbon(out.path[0]), far = createRibbon(out.path[1]);
  const k = Math.tan(20 * DEG);
  const e = near.pts[near.pts.length - 1], f0 = far.pts[0];
  const along = Math.hypot(f0.x - e.x, f0.z - e.z);
  assert.ok(Math.abs(along - 1.5) < 1e-5, "centre-line gap 1.5 (points rounded to 1e-6)");
  assert.ok(Math.abs(along / Math.hypot(1, k) - 1.5 * Math.cos(20 * DEG)) < 1e-5, "slot width across the cut");
});

test("gapRun arc: 3 gems per gap over the rail, peak over the gap centre, marked arc, ends just past each lip", () => {
  const gap = 1.4, out = gapRun({ gaps: 2, gap, platform: 6, angle: 20, arc: 3 }, { x: 0, y: 1, z: 0, yaw: 0 });
  assert.equal(out.gems.length, 6);
  for (const g of out.gems) assert.equal(g.arc, true);
  const centres = [6 + gap / 2, 12 + gap + gap / 2];
  for (let i = 0; i < 2; i++) {
    const [a, b, c] = out.gems.slice(i * 3, i * 3 + 3);
    for (const g of [a, b, c]) assert.ok(Math.abs(g.x) < 1e-6, "on the rail");
    assert.ok(Math.abs(b.z - centres[i]) < 1e-6, "middle gem over the gap centre");
    assert.ok(Math.abs(b.y - (1 + ARC.lift)) < 1e-6, "middle gem at the arc peak");
    assert.ok(a.y < b.y && c.y < b.y && a.y > 1 && c.y > 1, "ends lower than the peak, above the path");
    assert.ok(Math.abs(centres[i] - a.z - (gap / 2 + ARC.end)) < 1e-6 && Math.abs(c.z - centres[i] - (gap / 2 + ARC.end)) < 1e-6, "ends past the lips");
  }
});

test("gapRun arc: the middle gem needs a jump (walking under it does not collect it, a jump does)", () => {
  const out = gapRun({ gaps: 1, gap: 1.4, platform: 6, arc: 3 }, { x: 0, y: 0, z: 0, yaw: 0 });
  const mid = out.gems[1];
  const walking = createGemState([mid]);
  assert.deepEqual(collectGems(walking, { x: mid.x, y: 0, z: mid.z }), [], "feet on the path level");
  const jumping = createGemState([mid]);
  assert.deepEqual(collectGems(jumping, { x: mid.x, y: 1.0, z: mid.z }), [0], "feet 1 m up, mid-jump (peak is 1.6 m)");
});

test("gapRun brook: one brook per gap at the gap centre, with heading, gap, angle and width", () => {
  const out = gapRun({ gaps: 3, gap: 1.3, platform: 6, angle: -18, brook: true }, { x: 2, y: 0.5, z: -1, yaw: 0 });
  assert.equal(out.brooks.length, 3);
  out.brooks.forEach((b, i) => {
    assert.ok(Math.abs(b.z - (-1 + 6 * (i + 1) + 1.3 * i + 0.65)) < 1e-6 && Math.abs(b.x - 2) < 1e-6, "at the gap centre");
    assert.equal(b.y, 0.5); assert.equal(b.gap, 1.3); assert.equal(b.width, 6);
    assert.ok(Math.abs(b.angle + 18 * DEG) < 1e-6);
  });
});

test("assembler: a gapRun's first platform merged into the straight before it keeps its end cut", () => {
  const s = assembleStage({ id: "t", version: 2, sections: [{ type: "straight", length: 10 }, { type: "gapRun", gaps: 1, gap: 1.2, platform: 6, angle: 20, brook: true }] });
  const ribs = s.pieces.filter((p) => p.type === "ribbon");
  assert.ok(Math.abs(ribs[0].endCut - 20 * DEG) < 1e-6 && ribs[0].openEnd, "merged ribbon ends with the cut");
  assert.ok(Math.abs(ribs[1].startCut - 20 * DEG) < 1e-6 && ribs[1].openStart && ribs[1].endCut === undefined, "far platform: cut start, square closed end");
  assert.equal(s.brooks.length, 1);
});

// ---- render helpers ----

test("walk test (edging): follows the cut line", () => {
  const walk = createWalkTest([endCutRibbon(20)]);
  const k = Math.tan(20 * DEG);
  for (const t of [-2.5, 2.5]) {
    const a = P(6 + k * t - 0.05, t), b = P(6 + k * t + 0.05, t);
    assert.ok(walk(a.x, a.z, 0), `walkable before the cut at t ${t}`);
    assert.ok(!walk(b.x, b.z, 0), `not walkable past the cut at t ${t}`);
  }
});

test("trail: the end row lies on the cut line; rows near it never fold over each other", () => {
  const def = endCutRibbon(22);
  const rb = createRibbon(def);
  const k = Math.tan(22 * DEG);
  const S = []; for (let s = 0; s <= 6; s += 1) S.push({ s, x: 0, y: 0, z: s, tx: 0, tz: 1 });
  const g = trailGeometry({ rb, samples: S, width: 6 }, {});
  const COLS = 8, last = (S.length - 1) * COLS;
  for (let j = 0; j < COLS; j++) {
    const x = g.positions[(last + j) * 3], z = g.positions[(last + j) * 3 + 2], t = -x;
    assert.ok(Math.abs(z - (6 + k * t)) < 1e-9, `column ${j}: z ${z.toFixed(3)} vs cut ${(6 + k * t).toFixed(3)}`);
  }
  for (let j = 0; j < COLS; j++) {
    for (let i = 1; i < S.length; i++) {
      const z0 = g.positions[((i - 1) * COLS + j) * 3 + 2], z1 = g.positions[(i * COLS + j) * 3 + 2];
      assert.ok(z1 > z0 + 0.1, `column ${j} rows ${i - 1}->${i} keep their order (${z0.toFixed(2)} -> ${z1.toFixed(2)})`);
    }
  }
  assert.equal(cutShift(createRibbon({ ...def, endCut: 0 }), 6, 2), 0, "square end: no shift");
});

test("edging: stops CUT_ROOM before the cut line on each side of a gap end", () => {
  const rb = createRibbon({ ...endCutRibbon(20), points: [{ x: 0, z: 0 }, { x: 0, z: 30 }] });
  const k = Math.tan(20 * DEG);
  for (const side of [1, -1]) {
    const els = edgingLayout(rb, side, null);
    assert.ok(els.length > 0, "some edging");
    const end = Math.max(...els.map((e) => e.s1));
    assert.ok(end <= 30 + k * side * 3 - CUT_ROOM + 1e-6, `side ${side}: edging to ${end.toFixed(2)}, cut at ${(30 + k * side * 3).toFixed(2)}`);
  }
});

// ---- stream field ----

const brookStage = () => assembleStage({
  id: "t", version: 2, start: { x: 0, y: 0, z: 0, yaw: 0 },
  sections: [{ type: "straight", length: 40 }, { type: "gapRun", gaps: 1, gap: 1.4, platform: 6, angle: 20, brook: true }, { type: "straight", length: 40 }],
});

test("stream: no ravine at a brook gap; the water sits NARROW_DROP below the path in the slot and the bed is below it", () => {
  const s = brookStage();
  const rail = s.rail.map((p) => [p.x, p.y || 0, p.z]);
  const field = createGroundField({ rail, pieces: s.pieces, killY: s.killY, brooks: s.brooks });
  const b = s.brooks[0];
  assert.equal(field.streams.length, 1);
  const h = field.height(b.x, b.z);
  assert.ok(h.kind !== "ravine", "not a ravine");
  assert.ok(h.h < b.y - GROUND.NARROW_DROP, `bed ${h.h.toFixed(2)} below the water ${b.y - GROUND.NARROW_DROP}`);
  assert.ok(h.h > b.y - 2, "a shallow bed, not a deep pit");
  // the stream runs on into the forest on both sides
  const S = field.streams[0];
  assert.ok(S.uMax > 15 && S.uMin < -15, `stream runs ${S.uMin.toFixed(1)} .. ${S.uMax.toFixed(1)} m`);
  const f = brookFrame(b);
  const far = [b.x + f.D[0] * 12, b.z + f.D[1] * 12];
  assert.ok(field.inStream(far[0], far[1]), "12 m out along the stream is water");
  assert.ok(!field.inStream(b.x + f.Q[0] * 8, b.z + f.Q[1] * 8), "8 m up the path is not");
  // with no brooks the same gap is a ravine (T51 behaviour unchanged)
  const plain = createGroundField({ rail, pieces: s.pieces, killY: s.killY });
  assert.equal(plain.height(b.x, b.z).kind, "ravine");
});

test("stream: bakeWater puts the stream into the gap's chunk only, finite, at the stream levels", () => {
  const s = brookStage();
  const rail = s.rail.map((p) => [p.x, p.y || 0, p.z]);
  const field = createGroundField({ rail, pieces: s.pieces, killY: s.killY, brooks: s.brooks });
  const idx = Math.floor(field.streams[0].t / 40);
  const w = bakeWater(field, idx, 40, 10);
  assert.ok(w.quads > 20, `quads ${w.quads}`);
  assert.ok(w.p.every(Number.isFinite), "finite");
  const ys = w.p.filter((_, i) => i % 3 === 1);
  const b = s.brooks[0];
  assert.ok(Math.max(...ys) <= b.y - GROUND.NARROW_DROP + 1e-9, "never above the slot level");
  assert.ok(Math.min(...ys) >= b.y - GROUND.FLOOR_DROP - BROOK.LOW - 1e-9, "never below the stream's forest-floor level");
  const other = bakeWater(field, idx === 0 ? 1 : 0, 40, 10);
  const otherNarrow = other.p.filter((_, i) => i % 3 === 1).filter((y) => Math.abs(y - (b.y - GROUND.NARROW_DROP)) < 1e-9);
  assert.equal(otherNarrow.length, 0, "no slot water in another chunk");
});

test("forest.json: every gapRun is an angled (15-25 degree) brook crossing with a 3-gem arc; gaps along the rail 1.2-1.6 m", () => {
  const raw = read("../public/stages/forest.json");
  const runs = raw.sections.filter((x) => x.type === "gapRun");
  assert.ok(runs.length >= 1);
  for (const g of runs) {
    assert.ok(Math.abs(g.angle) >= 15 && Math.abs(g.angle) <= 25, `angle ${g.angle}`);
    assert.equal(g.brook, true); assert.equal(g.arc, 3);
    assert.ok(g.gap >= 1.2 && g.gap <= 1.6, `gap ${g.gap}`);
  }
  const s = assembleStage(raw);
  const total = runs.reduce((n, g) => n + g.gaps, 0);
  assert.equal(s.brooks.length, total);
  assert.equal(s.gems.filter((g) => g.arc).length, 3 * total, "arc gems count toward the stage's gems");
});

test("forest.json: along-rail jump distance of every gapRun gap is 1.2-1.6 m at lateral offsets -1, 0, +1", () => {
  const raw = read("../public/stages/forest.json");
  const s = assembleStage(raw);
  const world = createWorld({ player: cfg.player, pieces: s.pieces, movers: s.movers || [] });
  assert.ok(s.brooks.length > 0);
  for (const b of s.brooks) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), lx = -fz, lz = fx;
    for (const t of [-1, 0, 1]) {
      let run = 0, runs = [];
      for (let a = -b.gap / 2 - 1.5; a <= b.gap / 2 + 1.5; a += 0.005) {
        const x = b.x + fx * a + lx * t, z = b.z + fz * a + lz * t;
        if (world.groundHeight(x, z, b.y + 0.1) === -Infinity) run += 0.005;
        else if (run > 0) { runs.push(run); run = 0; }
      }
      assert.equal(runs.length, 1, `gap at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) t ${t}: ${runs.length} holes`);
      assert.ok(runs[0] >= 1.2 - 0.02 && runs[0] <= 1.6 + 0.02, `gap at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) t ${t}: ${runs[0].toFixed(3)} m`);
    }
  }
});

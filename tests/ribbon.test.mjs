// T33 unit tests for the pure ribbon geometry in src/world/ribbon.js (no Babylon, no DOM).
// Layout used throughout: a straight ribbon along +z, points x=0, z=0..20 every 0.5 m (length 20), width 4.
// Run: node --test tests/ribbon.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRibbon, ribbonLocal, ribbonElevation, ribbonPointAt, sampleCentreline, ribbonInside, ribbonEdgeOpen,
  ribbonDistanceToEdge, segmentBounds,
} from "../src/world/ribbon.js";

const near = (a, b, msg, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b}`);
const line = (x, z0, z1, step = 0.5) => {
  const out = [];
  const n = Math.round((z1 - z0) / step);
  for (let i = 0; i <= n; i++) out.push({ x, z: z0 + i * step });
  return out;
};
const straight = (extra = {}) => createRibbon({ points: line(0, 0, 20), width: 4, ...extra });

test("createRibbon: straight 20 m ribbon has length 20, 40 segments, half width 2", () => {
  const rb = straight();
  near(rb.length, 20, "length");
  assert.equal(rb.segs.length, 40, "segments");
  near(rb.hw, 2, "half width");
});

test("createRibbon: repeated points are dropped (length unchanged)", () => {
  const rb = createRibbon({ points: [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 5 }], width: 2 });
  assert.equal(rb.pts.length, 2);
  near(rb.length, 5, "length");
});

test("createRibbon: fewer than 2 distinct points gives null", () => {
  assert.equal(createRibbon({ points: [{ x: 1, z: 1 }], width: 2 }), null);
  assert.equal(createRibbon({ points: [{ x: 1, z: 1 }, { x: 1, z: 1 }], width: 2 }), null);
  assert.equal(createRibbon({ points: [], width: 2 }), null);
});

test("createRibbon: open flags default to closed; openEdges side defaults to both", () => {
  const rb = straight({ openEdges: [{ from: 12, to: 8, side: undefined }] });
  assert.equal(rb.openStart, false);
  assert.equal(rb.openEnd, false);
  assert.deepEqual(rb.openEdges, [{ from: 8, to: 12, side: "both" }]);
});

test("elevation: default flat y is 0; def.y is used when no elev or profile", () => {
  near(ribbonElevation(straight(), 7), 0, "default");
  near(ribbonElevation(straight({ y: 3 }), 7), 3, "flat y 3");
});

test("elevation: elev list with the wrong length is ignored (falls back to flat y)", () => {
  const rb = createRibbon({ points: line(0, 0, 20), width: 4, elev: [1, 2, 3], y: 0.5 });
  near(ribbonElevation(rb, 5), 0.5, "flat fallback");
});

test("elevation: elev per point is linear by arc length (z * 0.1 gives 0.25 at s = 2.5)", () => {
  const pts = line(0, 0, 20);
  const rb = createRibbon({ points: pts, width: 4, elev: pts.map((p) => p.z * 0.1) });
  near(ribbonElevation(rb, 2.5), 0.25, "s = 2.5");
  near(ribbonElevation(rb, 19.75), 1.975, "s = 19.75");
});

test("elevation: elev is clamped beyond the ends", () => {
  const pts = line(0, 0, 20);
  const rb = createRibbon({ points: pts, width: 4, elev: pts.map((p) => p.z * 0.1) });
  near(ribbonElevation(rb, -5), 0, "before the start");
  near(ribbonElevation(rb, 99), 2, "past the end");
});

test("elevation: profile knots give 0 / 1 / 2 at s = 0 / 10 / 20 and smoothstep 0.3125 at s = 5", () => {
  const rb = straight({ profile: [{ s: 20, y: 2 }, { s: 0, y: 0 }] }); // unsorted on purpose
  near(ribbonElevation(rb, 0), 0, "s=0");
  near(ribbonElevation(rb, 10), 1, "s=10");
  near(ribbonElevation(rb, 20), 2, "s=20");
  near(ribbonElevation(rb, 5), 0.3125, "s=5 eased");
  near(ribbonElevation(rb, 15), 1.6875, "s=15 eased (mirror of s=5)");
});

test("elevation: a profile wins over flat y but elev wins over profile", () => {
  const withProfile = straight({ y: 9, profile: [{ s: 0, y: 4 }, { s: 20, y: 4 }] });
  near(ribbonElevation(withProfile, 10), 4, "profile beats y");
  const pts = line(0, 0, 20);
  const withElev = createRibbon({ points: pts, width: 4, elev: pts.map(() => 6), profile: [{ s: 0, y: 4 }, { s: 20, y: 4 }] });
  near(ribbonElevation(withElev, 10), 6, "elev beats profile");
});

test("ribbonPointAt: at s=5 is (0,5) with travel direction (0,1); past the end is flat at (0,20)", () => {
  const rb = straight();
  const p = ribbonPointAt(rb, 5);
  near(p.x, 0, "x"); near(p.z, 5, "z"); near(p.tx, 0, "tx"); near(p.tz, 1, "tz");
  const e = ribbonPointAt(rb, 25);
  near(e.z, 20, "clamped to the end");
});

test("sampleCentreline: step 0.5 gives 41 samples from s=0 to s=20; step 3 gives 8 samples ending at s=20", () => {
  const rb = straight();
  const a = sampleCentreline(rb, 0.5);
  assert.equal(a.length, 41);
  near(a[0].s, 0, "first s"); near(a[40].s, 20, "last s");
  const b = sampleCentreline(rb, 3);
  assert.equal(b.length, 8);
  near(b[7].s, 20, "last s with step 3");
  near(b[7].z, 20, "last z with step 3");
});

test("ribbonLocal: point 1 m to +x is on the right (t = -1), at s = 5, d = 1", () => {
  const rb = straight();
  const L = ribbonLocal(rb, 1, 5);
  near(L.s, 5, "s"); near(L.t, -1, "t (right of travel = +x)"); near(L.d, 1, "d");
  near(L.cx, 0, "closest x"); near(L.cz, 5, "closest z");
  near(L.ux, 1, "unit x"); near(L.uz, 0, "unit z");
});

test("ribbonLocal: point 1 m to -x is on the left (t = +1)", () => {
  const L = ribbonLocal(straight(), -1, 5);
  near(L.t, 1, "t (left = -x when travelling +z)");
});

test("ribbonLocal: points before the start and past the end use the flat extension (s < 0, s > length, d = 0)", () => {
  const rb = straight();
  const before = ribbonLocal(rb, 0, -3);
  near(before.s, -3, "s before the start"); near(before.d, 0, "d before the start"); near(before.t, 0, "t");
  const after = ribbonLocal(rb, 0, 23);
  near(after.s, 23, "s past the end"); near(after.d, 0, "d past the end");
});

test("ribbonLocal: the candidate list restricts the search; an empty list gives null", () => {
  const rb = straight();
  assert.equal(ribbonLocal(rb, 0.5, 5, []), null, "no candidates");
  const full = ribbonLocal(rb, 0.5, 5);
  const seg = Math.floor(5 / 0.5); // segment index holding z = 5
  const some = ribbonLocal(rb, 0.5, 5, [seg, seg + 1]);
  near(some.s, full.s, "same s with the right candidates");
  near(some.t, full.t, "same t");
});

test("ribbonInside: |t| <= half width and 0 <= s <= length (boundary inclusive)", () => {
  const rb = straight();
  assert.equal(ribbonInside(rb, 10, 2), true, "edge at +2");
  assert.equal(ribbonInside(rb, 10, -2), true, "edge at -2");
  assert.equal(ribbonInside(rb, 10, 2.01), false, "just outside");
  assert.equal(ribbonInside(rb, -0.01, 0), false, "before the start");
  assert.equal(ribbonInside(rb, 20, 0), true, "exactly at the end");
  assert.equal(ribbonInside(rb, 20.01, 0), false, "past the end");
});

test("ribbonEdgeOpen: right opening 8..12 is open on the right only, inclusive of its ends", () => {
  const rb = straight({ openEdges: [{ from: 8, to: 12, side: "right" }] });
  assert.equal(ribbonEdgeOpen(rb, 10, -1), true, "right side, middle");
  assert.equal(ribbonEdgeOpen(rb, 10, 1), false, "left side stays closed");
  assert.equal(ribbonEdgeOpen(rb, 7.9, -1), false, "before the opening");
  assert.equal(ribbonEdgeOpen(rb, 8, -1), true, "opening starts at 8");
  assert.equal(ribbonEdgeOpen(rb, 12, -1), true, "opening ends at 12");
  assert.equal(ribbonEdgeOpen(rb, 12.1, -1), false, "after the opening");
});

test("ribbonEdgeOpen: side both opens both sides; no openEdges means closed", () => {
  const both = straight({ openEdges: [{ from: 1, to: 2, side: "both" }] });
  assert.equal(ribbonEdgeOpen(both, 1.5, 1), true);
  assert.equal(ribbonEdgeOpen(both, 1.5, -1), true);
  assert.equal(ribbonEdgeOpen(straight(), 10, 1), false, "no openings");
});

test("ribbonDistanceToEdge: fully closed ribbon gives Infinity", () => {
  assert.equal(ribbonDistanceToEdge(straight(), 10, 0), Infinity);
});

test("ribbonDistanceToEdge: open end at s=19 is 1 m away; open start at s=0.5 is 0.5 m away", () => {
  near(ribbonDistanceToEdge(straight({ openEnd: true }), 19, 0), 1, "open end");
  near(ribbonDistanceToEdge(straight({ openStart: true }), 0.5, 0), 0.5, "open start");
});

test("ribbonDistanceToEdge: opening right 8..12 gives 2 at (10, 0) and hypot(3, 2) at (5, 0)", () => {
  const rb = straight({ openEdges: [{ from: 8, to: 12, side: "right" }] });
  near(ribbonDistanceToEdge(rb, 10, 0), 2, "at the opening");
  near(ribbonDistanceToEdge(rb, 5, 0), Math.hypot(3, 2), "3 m short");
});

test("ribbonDistanceToEdge: standing on the open edge itself gives 0; left-only opening measured from t=0 is 2", () => {
  const rb = straight({ openEdges: [{ from: 8, to: 12, side: "right" }] });
  near(ribbonDistanceToEdge(rb, 10, -2), 0, "on the right edge");
  const left = straight({ openEdges: [{ from: 8, to: 12, side: "left" }] });
  near(ribbonDistanceToEdge(left, 10, 0), 2, "left opening, centre");
  // Only the LEFT edge is open, so from the right edge (t = -2) the nearest open edge is across the ribbon: 4 m.
  near(ribbonDistanceToEdge(left, 10, -2), 4, "right edge is closed; the open left edge is 4 m across");
});

test("segmentBounds: segment 0 (z 0..0.5) grown by 1 m is x -1..1, z -1..1.5", () => {
  const b = segmentBounds(straight(), 0, 1);
  near(b.x0, -1, "x0"); near(b.x1, 1, "x1"); near(b.z0, -1, "z0"); near(b.z1, 1.5, "z1");
});

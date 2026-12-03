// T33 logic tests for ribbons, oriented boxes (obox) and discs in createWorld (src/world/collision.js).
// No Babylon, no DOM. Layouts and expected numbers come from team/tasks/T33.md "For the Tester".
// Every walk uses fixed 1/60 s steps with vy = -1 (she stays snapped to the surface).
// Run: node --test tests/ribbon-collision.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const DT = 1 / 60;
const near = (a, b, msg, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b}`);
const mk = (pieces, movers) => createWorld({ player: cfg.player, pieces, movers });

// Points every `step` metres along x = const, from z0 to z1 (inclusive).
function line(x, z0, z1, step = 0.5) {
  const out = [];
  const n = Math.round((z1 - z0) / step);
  for (let i = 0; i <= n; i++) out.push({ x, z: z0 + i * step });
  return out;
}

// Points every 0.5 m along z = const, from x0 to x1 (inclusive).
function alongX(x0, x1, z, step = 0.5) {
  const out = [];
  const n = Math.round((x1 - x0) / step);
  for (let i = 0; i <= n; i++) out.push({ x: x0 + i * step, z });
  return out;
}

// Walk n steps at horizontal velocity (vx, vz), keeping her snapped to the ground (vy = -1).
function walk(w, pos, vx, vz, n) {
  for (let i = 0; i < n; i++) w.move(pos, vx, -1, vz, DT);
  return pos;
}

// A jump: rises at vy 8 and falls under gravity 25 (vy drops by 25 per second), then vy -1 once she has landed.
function jump(w, pos, vx, vz, n) {
  let maxY = pos.y;
  for (let i = 0; i < n; i++) {
    const vy = i < 60 ? 8 - 25 * i * DT : -1;
    w.move(pos, vx, vy, vz, DT);
    if (pos.y > maxY) maxY = pos.y;
  }
  return maxY;
}

// Straight ribbon: points x=0, z=0..20 every 0.5 m, width 4, y 0.
const straight = (extra = {}) => ({ type: "ribbon", points: line(0, 0, 20), width: 4, y: 0, ...extra });

// A 60 m floor under the stage (top y = 0).
const floor = { type: "box", x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 60 };

// ---- 1. Straight ribbon: closed sides and ends ----

test("1 straight: walking +x stops at x = 1.65 (side wall keeps the centre radius inside)", () => {
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, 3, 0, 120);
  near(pos.x, 1.65, "x after walking +x");
  assert.equal(w.groundedAt(pos), true, "still grounded");
});

test("1 straight: walking -x stops at x = -1.65", () => {
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, -3, 0, 120);
  near(pos.x, -1.65, "x after walking -x");
});

test("1 straight: walking +z stops at z = 19.65 (closed far end)", () => {
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, 0, 3, 300); // 300 steps at 3 m/s = 15 m, enough to reach the end from z=10
  near(pos.z, 19.65, "z after walking +z");
  assert.equal(w.groundedAt(pos), true, "still grounded");
});

test("1 straight: walking -z stops at z = 0.35 (closed near end)", () => {
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, 0, -3, 300);
  near(pos.z, 0.35, "z after walking -z");
});

test("1 straight: a sideways jump (vy 8, gravity 25) still ends at x = 1.65", () => {
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 10 };
  const peak = jump(w, pos, 3, 0, 120);
  assert.ok(peak > 1.0, `she really jumped (peak y ${peak.toFixed(3)})`);
  near(pos.x, 1.65, "x after sideways jump");
  assert.equal(w.groundedAt(pos), true, "landed and grounded");
});

test("1 straight: starting inside the wall zone (z = 0.2), she cannot walk further toward the closed end", () => {
  // Design rule: walls never push her further in than where the step started, so she stays at 0.2.
  const w = mk([straight()]);
  const pos = { x: 0, y: 0, z: 0.2 };
  walk(w, pos, 0, -3, 30);
  near(pos.z, 0.2, "did not move further toward z = 0");
});

// ---- 2. Open ends and open edges ----

test("2 openEnd: walking +z leaves the ribbon and falls (y < 0)", () => {
  const w = mk([straight({ openEnd: true })]);
  const pos = { x: 0, y: 0, z: 18 };
  walk(w, pos, 0, 3, 120);
  assert.ok(pos.z > 20, `went past the end (z=${pos.z.toFixed(3)})`);
  assert.ok(pos.y < 0, `fell off (y=${pos.y.toFixed(3)})`);
});

test("2 openStart: walking -z leaves the ribbon and falls (y < 0)", () => {
  const w = mk([straight({ openStart: true })]);
  const pos = { x: 0, y: 0, z: 2 };
  walk(w, pos, 0, -3, 120);
  assert.ok(pos.z < 0, `went past the start (z=${pos.z.toFixed(3)})`);
  assert.ok(pos.y < 0, `fell off (y=${pos.y.toFixed(3)})`);
});

test("2 openEdges right 8..12: at z=10 walking +x (right = +x when travelling +z) walks off and falls", () => {
  const w = mk([straight({ openEdges: [{ from: 8, to: 12, side: "right" }] })]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, 3, 0, 90);
  assert.ok(pos.x > 2, `walked past the right edge (x=${pos.x.toFixed(3)})`);
  assert.ok(pos.y < 0, `fell off (y=${pos.y.toFixed(3)})`);
});

test("2 openEdges right 8..12: at z=10 walking -x (the closed left side) stops at -1.65", () => {
  const w = mk([straight({ openEdges: [{ from: 8, to: 12, side: "right" }] })]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, -3, 0, 120);
  near(pos.x, -1.65, "x on the closed left side");
  assert.equal(w.groundedAt(pos), true, "still on the ribbon");
});

test("2 openEdges boundaries: 7.9 closed (stops 1.65), 8.0 open (falls), 12.0 open (falls), 12.1 closed (stops)", () => {
  const cases = [
    { z: 7.9, open: false },
    { z: 8.0, open: true },
    { z: 12.0, open: true },
    { z: 12.1, open: false },
  ];
  for (const c of cases) {
    const w = mk([straight({ openEdges: [{ from: 8, to: 12, side: "right" }] })]);
    const pos = { x: 0, y: 0, z: c.z };
    walk(w, pos, 3, 0, 90);
    if (c.open) assert.ok(pos.y < 0, `z=${c.z}: open edge, fell (y=${pos.y.toFixed(3)})`);
    else near(pos.x, 1.65, `z=${c.z}: closed edge, x`);
  }
});

// ---- 3. distanceToEdge on ribbons ----

test("3 distanceToEdge: fully closed ribbon gives Infinity", () => {
  const w = mk([straight()]);
  assert.equal(w.distanceToEdge({ x: 0, y: 0, z: 10 }), Infinity);
});

test("3 distanceToEdge: opening right 8..12 gives 2 at (0,0,10) and hypot(3,2) at (0,0,5)", () => {
  const w = mk([straight({ openEdges: [{ from: 8, to: 12, side: "right" }] })]);
  near(w.distanceToEdge({ x: 0, y: 0, z: 10 }), 2, "at the opening");
  near(w.distanceToEdge({ x: 0, y: 0, z: 5 }), Math.hypot(3, 2), "3 m short of the opening");
});

test("3 distanceToEdge: openEnd, standing at z=19 gives 1", () => {
  const w = mk([straight({ openEnd: true })]);
  near(w.distanceToEdge({ x: 0, y: 0, z: 19 }), 1, "1 m from the open end");
});

test("3 distanceToEdge: 0.5 m above the surface gives 0 (nothing counted under the feet)", () => {
  const w = mk([straight({ openEnd: true })]);
  near(w.distanceToEdge({ x: 0, y: 0.5, z: 19 }), 0, "0.5 m above the ribbon");
  near(w.distanceToEdge({ x: 0, y: 0.2, z: 19 }), 1, "0.2 m above is still within the 0.3 m window");
});

// ---- 4. Elevation ----

test("4 elev per point (z * 0.1): groundHeight(1, 5.25, 10) = 0.525", () => {
  const pts = line(0, 0, 20);
  const w = mk([{ type: "ribbon", points: pts, width: 4, elev: pts.map((p) => p.z * 0.1) }]);
  near(w.groundHeight(1, 5.25, 10), 0.525, "groundHeight at (1, 5.25)");
});

test("4 elev per point: walking +z grounded keeps y = 0.1 * z", () => {
  const pts = line(0, 0, 20);
  const w = mk([{ type: "ribbon", points: pts, width: 4, elev: pts.map((p) => p.z * 0.1) }]);
  const pos = { x: 0, y: 0.1, z: 1 };
  let worst = 0, allGrounded = true;
  for (let i = 0; i < 120; i++) {
    w.move(pos, 0, -1, 3, DT);
    worst = Math.max(worst, Math.abs(pos.y - 0.1 * pos.z));
    if (!w.groundedAt(pos)) allGrounded = false;
  }
  assert.ok(pos.z > 6, `walked up the slope (z=${pos.z.toFixed(3)})`);
  assert.ok(worst < 1e-6, `y follows 0.1*z (worst error ${worst})`);
  assert.equal(allGrounded, true, "grounded every step");
});

test("4 profile [{s:0,y:0},{s:L,y:2}] (L=20): y = 1 at s = 10, 0 at the start, 2 at the end", () => {
  const w = mk([{ type: "ribbon", points: line(0, 0, 20), width: 4, profile: [{ s: 0, y: 0 }, { s: 20, y: 2 }] }]);
  near(w.groundHeight(0, 10, 10), 1, "middle (smoothstep midpoint)");
  near(w.groundHeight(0, 0, 10), 0, "start");
  near(w.groundHeight(0, 20, 10), 2, "end");
});

test("4 profile eases in and out (s = 5 gives 2 * smoothstep(0.25) = 0.3125, not the straight 0.5)", () => {
  const w = mk([{ type: "ribbon", points: line(0, 0, 20), width: 4, profile: [{ s: 0, y: 0 }, { s: 20, y: 2 }] }]);
  near(w.groundHeight(0, 5, 10), 0.3125, "eased value at s=5");
});

test("4 profile: walking +z grounded follows the eased curve", () => {
  const prof = (s) => 2 * ((s / 20) ** 2) * (3 - 2 * (s / 20));
  const w = mk([{ type: "ribbon", points: line(0, 0, 20), width: 4, profile: [{ s: 0, y: 0 }, { s: 20, y: 2 }] }]);
  const pos = { x: 0, y: prof(2), z: 2 };
  let worst = 0;
  for (let i = 0; i < 120; i++) {
    w.move(pos, 0, -1, 3, DT);
    worst = Math.max(worst, Math.abs(pos.y - prof(pos.z)));
  }
  assert.ok(worst < 1e-6, `y follows the eased profile (worst error ${worst})`);
});

test("4 flat y (no elev, no profile): groundHeight is that y everywhere on the ribbon", () => {
  const w = mk([{ type: "ribbon", points: line(0, 0, 20), width: 4, y: 0.75 }]);
  near(w.groundHeight(0, 7, 2), 0.75, "flat at 0.75");
});

test("4 width rule: centre at |t| = 1.9 (inside half width 2) is ground; |t| = 2.1 is not", () => {
  const w = mk([straight()]);
  near(w.groundHeight(1.9, 5, 0), 0, "1.9 m out, still on the ribbon");
  assert.equal(w.groundHeight(2.1, 5, 0), -Infinity, "2.1 m out, off the ribbon");
});

// ---- 5. Arc ribbon ----

// Quarter circle of radius 8 turning from +z to +x, centred on (8, 0); 64 samples; width 3.
const R = 8, CX = 8;
const arcPts = Array.from({ length: 64 }, (_, i) => {
  const th = ((Math.PI / 2) * i) / 63;
  return { x: CX - R * Math.cos(th), z: R * Math.sin(th) };
});

test("5 arc: walking along while drifting outward stays within 1.15 m of the centreline and grounded", () => {
  const w = mk([{ type: "ribbon", points: arcPts, width: 3, y: 0 }]);
  const th0 = 0.2;
  const pos = { x: CX - R * Math.cos(th0), y: 0, z: R * Math.sin(th0) };
  let maxOff = 0, allGrounded = true;
  for (let i = 0; i < 150; i++) {
    // Unit outward (away from the arc centre) and unit tangent (direction of travel) at her position.
    const rx = pos.x - CX, rz = pos.z;
    const rl = Math.hypot(rx, rz);
    const ox = rx / rl, oz = rz / rl;
    const tx = rz / rl, tz = -rx / rl;
    w.move(pos, 3 * tx + 1.0 * ox, -1, 3 * tz + 1.0 * oz, DT);
    // Distance from the true circle (the polyline sits up to ~0.001 m inside it between samples).
    maxOff = Math.max(maxOff, Math.abs(Math.hypot(pos.x - CX, pos.z) - R));
    if (!w.groundedAt(pos)) allGrounded = false;
  }
  assert.ok(maxOff <= 1.15 + 0.01, `never more than 1.15 m off the centreline (max ${maxOff.toFixed(4)})`);
  assert.equal(allGrounded, true, "grounded on every step");
  const angle = Math.atan2(pos.z, CX - pos.x);
  assert.ok(angle > th0 + 0.3, `she moved along the arc (angle ${angle.toFixed(3)} rad)`);
});

test("5 arc: groundHeight is -Infinity at |t| > 1.5 and ground at |t| = 1.4", () => {
  const w = mk([{ type: "ribbon", points: arcPts, width: 3, y: 0 }]);
  // Points on the 45 degree radial, at radius R + d from the arc centre (outward is +radius). |t| = d there.
  const u = Math.SQRT1_2;
  const at = (d) => ({ x: CX - u * (R + d), z: u * (R + d) });
  const out16 = at(1.6), in14 = at(1.4);
  assert.equal(w.groundHeight(out16.x, out16.z, 0), -Infinity, "|t| = 1.6 is off the arc");
  near(w.groundHeight(in14.x, in14.z, 0), 0, "|t| = 1.4 is still on the arc", 1e-9);
});

// ---- 6. Ribbon-to-ribbon joins ----

test("6 join: from (1.5, 0, 18) walking +z she gets onto B, and B's side wall stops x at 2.65", () => {
  const A = straight({ openEnd: true }); // z 0..20, width 4
  const B = { type: "ribbon", points: line(0, 20, 30), width: 6, y: 0, openStart: true }; // z 20..30, width 6
  const w = mk([A, B]);
  const pos = { x: 1.5, y: 0, z: 18 };
  walk(w, pos, 0, 3, 120);
  assert.ok(pos.z > 20, `crossed onto B (z=${pos.z.toFixed(3)})`);
  assert.equal(w.groundedAt(pos), true, "grounded on B");
  walk(w, pos, 3, 0, 120);
  near(pos.x, 2.65, "B's wall (half width 3 less radius)");
});

test("6 side join: A right opening 8..12 + B (1.5,10)->(12,10) width 3 openStart; +x from (0,0,10) ends at 11.65", () => {
  const A = straight({ openEdges: [{ from: 8, to: 12, side: "right" }] });
  const B = { type: "ribbon", points: alongX(1.5, 12, 10), width: 3, y: 0, openStart: true };
  const w = mk([A, B]);
  const pos = { x: 0, y: 0, z: 10 };
  walk(w, pos, 3, 0, 300);
  near(pos.x, 11.65, "B's closed end");
  assert.equal(w.groundedAt(pos), true, "still grounded at the end of B");
});

test("6 side join: walking -x back from B returns onto A and stops at -1.65 (A's closed left side)", () => {
  const A = straight({ openEdges: [{ from: 8, to: 12, side: "right" }] });
  const B = { type: "ribbon", points: alongX(1.5, 12, 10), width: 3, y: 0, openStart: true };
  const w = mk([A, B]);
  const pos = { x: 11.65, y: 0, z: 10 };
  walk(w, pos, -3, 0, 300);
  near(pos.x, -1.65, "back on A, stopped by its closed left side");
  assert.equal(w.groundedAt(pos), true, "grounded on A");
});

// ---- 7. Oriented boxes ----

const wallBox = { type: "box", x: 5, y: 0.5, z: 0, w: 2, h: 1, d: 2 };
const wallObox0 = { type: "obox", x: 5, y: 0.5, z: 0, w: 2, h: 1, d: 2, yaw: 0 };

test("7 obox yaw 0 behaves like the same box: walking +x into w=2 at x=5 stops at 3.6499", () => {
  const wb = mk([floor, wallBox]);
  const pb = { x: 0, y: 0, z: 0 };
  walk(wb, pb, 3, 0, 120);
  const wo = mk([floor, wallObox0]);
  const po = { x: 0, y: 0, z: 0 };
  walk(wo, po, 3, 0, 120);
  near(po.x, 3.6499, "obox yaw 0 stop (4 - 0.35 - 0.0001)", 1e-4);
  near(po.x, pb.x, "obox yaw 0 identical to box", 1e-9);
});

test("7 obox yaw pi/4: blocks (centre never inside the padded footprint) and slides along the face", () => {
  const yaw = Math.PI / 4;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const w = mk([floor, { type: "obox", x: 5, y: 0.5, z: 0, w: 2, h: 1, d: 2, yaw }]);
  const pos = { x: 0, y: 0, z: 0.3 };
  const z0 = pos.z;
  let inside = false;
  for (let i = 0; i < 180; i++) {
    w.move(pos, 3, -1, 0, DT);
    const dx = pos.x - 5, dz = pos.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < 1.35 - 1e-3 && Math.abs(lz) < 1.35 - 1e-3) inside = true;
  }
  assert.equal(inside, false, "never inside the rotated box's footprint");
  // Trace (checked by hand): she meets the face at x ~ 3.7, slides along it, rounds the upper corner
  // (z ~ 1.4) and carries on past the box. So she is blocked, slides, and ends beyond the box.
  assert.ok(Math.abs(pos.z - z0) > 1.0, `slid along the face round the corner (z ${z0} -> ${pos.z.toFixed(3)})`);
  assert.ok(pos.x > 6.4, `got past the box after sliding (x=${pos.x.toFixed(3)})`);
});

test("7 obox: its top is ground (groundHeight = y + h/2 = 1.0)", () => {
  const w = mk([{ type: "obox", x: 5, y: 0.5, z: 0, w: 2, h: 1, d: 2, yaw: Math.PI / 4 }]);
  near(w.groundHeight(5, 0, 1), 1, "top of the box");
});

test("7 obox: distanceToEdge at its centre is min(w, d) / 2 (w=2, d=4 gives 1)", () => {
  const w = mk([floor, { type: "obox", x: 5, y: 0.5, z: 0, w: 2, h: 1, d: 4, yaw: 0 }]);
  near(w.distanceToEdge({ x: 5, y: 1, z: 0 }), 1, "centre of 2 x 4 oriented box");
});

// ---- 8. Discs ----

const disc = { type: "disc", x: -5, y: 0.25, z: 0, r: 1, h: 0.5 };

test("8 disc: a 0.5 m step is too high, walking -x stops at x = -3.65", () => {
  const w = mk([floor, disc]);
  const pos = { x: -2, y: 0, z: 0 };
  walk(w, pos, -3, 0, 120);
  near(pos.x, -3.65, "stopped at radius 1 + 0.35 (+ 1e-4)", 1e-3);
  assert.equal(w.groundedAt(pos), true, "still on the floor");
});

test("8 disc: groundHeight(-5, 0, 1) = 0.5 (top of the disc)", () => {
  const w = mk([floor, disc]);
  near(w.groundHeight(-5, 0, 1), 0.5, "disc top");
});

test("8 disc: distanceToEdge 0.5 m from the centre (on its top) is 0.5", () => {
  const w = mk([floor, disc]);
  near(w.distanceToEdge({ x: -5.5, y: 0.5, z: 0 }), 0.5, "0.5 m from the centre of the disc");
});

test("8 disc as ground: standing on its top at y 0.5 is grounded", () => {
  const w = mk([floor, disc]);
  assert.equal(w.groundedAt({ x: -5, y: 0.5, z: 0 }), true);
});

// ---- 9. Ribbon <-> moving platform transitions ----

test("9 movers: ribbon -> docked platform -> ride -> step off onto the far ribbon (onMover false after)", () => {
  // Ribbon A: z 0..10 (open far end). Platform: centre slides z 11.5 -> 15.5 (3 x 3, top y 0, period 6, pause 0.8).
  // So at rest it spans z 10..13 (docked to A), at its far end z 14..17 (docked to B). Ribbon B: z 17..30, open near end.
  const A = { type: "ribbon", points: line(0, 0, 10), width: 4, y: 0, openEnd: true };
  const B = { type: "ribbon", points: line(0, 17, 30), width: 4, y: 0, openStart: true };
  const mover = { from: { x: 0, y: 0, z: 11.5 }, to: { x: 0, y: 0, z: 15.5 }, w: 3, d: 3, h: 0.4, period: 6, pause: 0.8, phase: 0 };
  const w = mk([A, B], [mover]);
  const pos = { x: 0, y: 0, z: 8 };
  let t = 0, falls = 0;

  // Phase 1 (t 0..0.8): walk from A onto the docked platform.
  for (; t < 0.8 - 1e-9; t += DT) {
    w.update(t, pos);
    w.move(pos, 0, -1, 4, DT);
    if (!w.groundedAt(pos)) falls++;
  }
  assert.ok(pos.z > 10, `stepped onto the platform (z=${pos.z.toFixed(3)})`);
  assert.equal(falls, 0, "no fall while stepping on");

  // Phase 2 (t 0.8..3.0): stand still; the platform carries her to its far end.
  let ridingSteps = 0, steps2 = 0;
  for (; t < 3.0 - 1e-9; t += DT) {
    w.update(t, pos);
    w.move(pos, 0, -1, 0, DT);
    steps2++;
    if (w.onMover(pos)) ridingSteps++;
  }
  assert.equal(ridingSteps, steps2, "onMover true on every step of the ride");
  near(pos.z, 15.2, "carried to the far end (she started 0.3 m behind the centre)", 0.1);

  // Phase 3 (t 3.0..4.0): walk off the far end onto ribbon B.
  for (let i = 0; i < 60; i++, t += DT) {
    w.update(t, pos);
    w.move(pos, 0, -1, 4, DT);
    if (!w.groundedAt(pos)) falls++;
  }
  assert.ok(pos.z > 17.5, `stepped off onto ribbon B (z=${pos.z.toFixed(3)})`);
  assert.equal(w.onMover(pos), false, "onMover false after stepping off");
  assert.equal(falls, 0, "never fell during the transition");
  near(pos.y, 0, "still at y 0");
});

// ---- 10. Performance (generous bounds) ----

test("10 perf: a 5 km ribbon (10001 points) plus 2000 boxes builds in under 0.2 s", () => {
  const big = { type: "ribbon", points: line(0, 0, 5000, 0.5), width: 4, y: 0 };
  assert.equal(big.points.length, 10001);
  const boxes = Array.from({ length: 2000 }, (_, i) => ({
    type: "box", x: 20 + (i % 20) * 4, y: 0.5, z: 10 + Math.floor(i / 20) * 12.5, w: 2, h: 1, d: 2,
  }));
  const t0 = performance.now();
  const w = mk([big, ...boxes]);
  const ms = performance.now() - t0;
  assert.ok(w && typeof w.move === "function");
  assert.ok(ms < 200, `build took ${ms.toFixed(1)} ms`);
});

test("10 perf: 20 000 move + groundedAt + distanceToEdge steps on the 5 km ribbon finish in under 5 s", () => {
  const big = { type: "ribbon", points: line(0, 0, 5000, 0.5), width: 4, y: 0 };
  const boxes = Array.from({ length: 2000 }, (_, i) => ({
    type: "box", x: 20 + (i % 20) * 4, y: 0.5, z: 10 + Math.floor(i / 20) * 12.5, w: 2, h: 1, d: 2,
  }));
  const w = mk([big, ...boxes]);
  const pos = { x: 0, y: 0, z: 0 };
  const t0 = performance.now();
  let grounded = 0, infinite = 0;
  for (let i = 0; i < 20000; i++) {
    w.move(pos, 0, -1, 3, DT);
    if (w.groundedAt(pos)) grounded++;
    if (w.distanceToEdge(pos) === Infinity) infinite++;
  }
  const ms = performance.now() - t0;
  assert.ok(pos.z > 900, `walked a long way (z=${pos.z.toFixed(1)})`);
  assert.equal(grounded, 20000, "grounded on every step");
  assert.equal(infinite, 20000, "closed ribbon: distanceToEdge Infinity on every step");
  assert.ok(ms < 5000, `20 000 steps took ${ms.toFixed(0)} ms`);
});

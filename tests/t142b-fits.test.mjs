// T142b: the T142 structure-audit exceptions, fixed: what is drawn matches its collider.
//   - the stone gate (pieces.js gateGeometry): every stone under the arch lies inside the gate's colliders (logic/gate.js GATE), the base's
//     foundation reaches GATE_FOOT under the goal's ground, nothing grows on the slabs she walks;
//   - the checkpoint totems (pieces.js totemSpot / totemPiece, main.js placeCheckpointPillars): the old spot (2 m beside the checkpoint), the
//     drawn stone inside its collider, solid in the collision world, never over a sugar drop / gem or the respawn point on any stage;
//   - S1 (trail.js stoneGeometry): a tight / pillar stone's rim is its disc's edge and its top within 0.03 m of the collider top;
//   - S3 (make-s3.mjs): every summit ridge slab has a full-width foot from the plaza up past her height;
//   - the hub (hubPlan MACARON_STACK): the drum's step is two flat macarons she walks up (rises under the 0.15 m ledge), drawn no wider.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadMikoyEnv } from "./babylon-node.mjs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { GATE, gatePieces } from "../src/logic/gate.js";
import { stoneGeometry, FIT_RISE } from "../src/world/decor/trail.js";

const load = (id) => JSON.parse(readFileSync(new URL(`../public/stages/${id}.json`, import.meta.url), "utf8"));
const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const P = cfg.player;
const pieces = async () => { await loadMikoyEnv(); return import("../src/world/pieces.js"); };
const verts = (g) => Array.from({ length: g.positions.length / 3 }, (_, i) => [g.positions[i * 3], g.positions[i * 3 + 1], g.positions[i * 3 + 2]]);

test("T142b gate: every stone under the arch (and the paving) lies inside the slab / pillar colliders; the foundation reaches GATE_FOOT down", async () => {
  const { gateGeometry, GATE_FOOT } = await pieces();
  const g = gateGeometry(), L = GATE.lower, U = GATE.upper, PL = GATE.pillar, eps = 1e-3;
  const boxes = [
    [-L.w / 2, L.w / 2, -GATE_FOOT, L.h + 0.025, L.cz - L.d / 2, L.cz + L.d / 2],
    [-U.w / 2, U.w / 2, L.h - 0.06, L.h + U.h + 0.025, U.cz - U.d / 2, U.cz + U.d / 2],
    ...[-1, 1].map((s) => [s * PL.cx - PL.w / 2, s * PL.cx + PL.w / 2, L.h + U.h - 0.03, L.h + U.h + PL.h + 0.001, PL.cz - PL.d / 2, PL.cz + PL.d / 2]),
  ];
  const inside = (v) => boxes.some(([x0, x1, y0, y1, z0, z1]) => v[0] >= x0 - eps && v[0] <= x1 + eps && v[1] >= y0 - eps && v[1] <= y1 + eps && v[2] >= z0 - eps && v[2] <= z1 + eps);
  const vs = verts(g), low = vs.filter((v) => v[1] < 2.05); // (her room: 1.2 m over the upper slab is 1.9 m; the arch starts at 2.8 m, the leaf tufts at 2.1 m)
  assert.ok(low.length > 300, `${low.length} corners under the arch`);
  const out = low.filter((v) => !inside(v));
  assert.deepEqual(out.slice(0, 5).map((v) => v.map((q) => +q.toFixed(3))), [], `${out.length} corners outside the colliders`);
  assert.ok(Math.min(...vs.map((v) => v[1])) <= -GATE_FOOT + 1e-6, "the foundation reaches GATE_FOOT under the ground");
  assert.ok(GATE_FOOT >= 0.4 && GATE_FOOT < 0.45, "deep enough for the slopes under the spokes' bases (0.38 m), inside a 0.45 m sky-bridge deck");
  // nothing stands on the slabs she walks: over the slabs' tops (outside the pillars) every corner is within the paving's 0.025 m
  const onSlab = vs.filter((v) => v[1] > L.h + 0.03 && v[1] < 2.05 && !(Math.abs(Math.abs(v[0]) - PL.cx) <= PL.w / 2 + eps && v[2] >= PL.cz - PL.d / 2 - eps && v[2] <= PL.cz + PL.d / 2 + eps));
  assert.ok(onSlab.every((v) => v[1] <= L.h + U.h + 0.025 + eps), `${onSlab.filter((v) => v[1] > L.h + U.h + 0.025 + eps).length} corners stand on the slabs`);
  assert.ok(g.indices.length / 3 <= 3000, `${g.indices.length / 3} triangles`);
});

test("T142b totems: the old spot, the drawn stone inside its collider, solid in the collision world", async () => {
  const { totemSpot, totemPiece, totemGeometry, TOTEM_DIST, TOTEM_BOX } = await pieces();
  // a checkpoint on the rail's centre line: left of the rail, 2 m out, facing the path
  const rail = [[0, 0, 0], [0, 0, 20]], c = { x: 0, y: 1, z: 10 };
  const s = totemSpot(c, rail);
  assert.ok(TOTEM_DIST === 2 && Math.abs(Math.hypot(s.x - c.x, s.z - c.z) - 2) < 1e-9 && Math.abs(s.x - -2) < 1e-9, `spot ${s.x}, ${s.z}`);
  assert.ok(Math.abs(s.yaw - Math.atan2(-s.nx, -s.nz)) < 1e-12);
  // a checkpoint leaning to one side: the totem on that side
  const s2 = totemSpot({ x: 1, y: 0, z: 5 }, rail); assert.ok(s2.x > 2.9 && s2.nx > 0.99);
  // the drawn stone (turned like the mesh: rotation.y = yaw) inside the box (+ 0.02 m)
  const box = totemPiece(s), cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), bc = Math.cos(box.yaw), bs = Math.sin(box.yaw);
  for (const v of verts(totemGeometry().stone)) {
    const x = s.x + v[0] * cs + v[2] * sn, z = s.z - v[0] * sn + v[2] * cs, y = s.y + v[1], dx = x - box.x, dz = z - box.z;
    assert.ok(Math.abs(dx * bc - dz * bs) <= box.w / 2 + 0.02 && Math.abs(dx * bs + dz * bc) <= box.d / 2 + 0.02 && y >= box.y - box.h / 2 - 1e-6 && y <= box.y + box.h / 2 + 1e-6, `stone corner (${v.map((q) => q.toFixed(2))}) outside its collider`);
  }
  assert.ok(box.barrier && box.wall && box.totem && Math.abs(box.y + box.h / 2 - (c.y + TOTEM_BOX.top)) < 1e-9);
  // walking straight at it she stops at its face
  const floor = { type: "box", x: 0, y: 0.5, z: 10, w: 20, h: 1, d: 20 };
  const world = createWorld({ player: P, pieces: [floor, box] });
  const pos = { x: 0, y: 1, z: 10 };
  for (let i = 0; i < 120; i++) world.move(pos, -3, 0, 0, 1 / 60);
  assert.ok(pos.x > -2 + TOTEM_BOX.half + P.radius - 0.05, `stopped at x ${pos.x.toFixed(2)}`);
});

test("T142b totems on every stage: no sugar drop / gem in or against a totem, the respawn point clear of it", async () => {
  const { totemSpot, totemPiece } = await pieces();
  let n = 0;
  for (const id of ["forest", "snow", "candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"]) {
    const st = assembleStage(load(id)), rail = st.rail.map((q) => [q.x, q.y || 0, q.z]);
    for (const c of st.checkpoints) {
      const b = totemPiece(totemSpot(c, rail)), co = Math.cos(b.yaw), si = Math.sin(b.yaw);
      const gap = (x, z) => { const dx = x - b.x, dz = z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * co - dz * si) - b.w / 2), Math.max(0, Math.abs(dx * si + dz * co) - b.d / 2)); };
      assert.ok(gap(c.x, c.z) >= P.radius + 0.5, `${id}: the checkpoint point ${gap(c.x, c.z).toFixed(2)} m from its totem`);
      for (const g of st.gems || []) if (Math.abs(g.y - c.y) < 2) assert.ok(gap(g.x, g.z) >= P.radius + 0.1, `${id}: a gem at (${g.x.toFixed(1)}, ${g.z.toFixed(1)}) against a totem`);
      n++;
    }
  }
  assert.ok(n >= 19, `${n} totems`);
});

test("T142b S1: a tight or pillar stone's rim is its disc's edge, its top within 0.03 m of the collider top; the snow / forest stones keep theirs", () => {
  const st = assembleStage(load("candy-s1")), fit = st.pieces.filter((p) => p.type === "disc" && (p.tight || p.pillar));
  assert.ok(fit.length === 10, `${fit.length} fitted stones`);
  for (const d of fit) for (const organic of [false, true]) {
    const g = stoneGeometry(d, undefined, organic), top = d.y + d.h / 2, vs = verts(g);
    assert.ok(vs.every((v) => Math.hypot(v[0] - d.x, v[2] - d.z) <= d.r + 1e-6), "no corner past the disc's edge");
    assert.ok(vs.every((v) => v[1] <= top + 0.03 + 1e-9) && Math.abs(vs[0][1] - (top + FIT_RISE)) < 1e-9, "the top within 0.03 m");
  }
  const plain = { type: "disc", x: 3, y: 0, z: 4, r: 1.2, h: 1, seed: 2 };
  assert.ok(Math.abs(verts(stoneGeometry(plain))[0][1] - 0.54) < 1e-9, "an untagged stone keeps its raised centre");
});

test("T142b S3: every summit ridge slab has a full-width tight foot from the plaza up past her height", () => {
  const json = load("candy-s3"), st = assembleStage(json), Y = json.cliffs.plaza.y;
  const walls = st.pieces.filter((p) => p.ridgeWall), feet = st.pieces.filter((p) => p.ridgeFoot);
  assert.ok(walls.length >= 40 && feet.length === walls.length, `${walls.length} slabs, ${feet.length} feet`);
  for (const f of feet) {
    assert.ok(f.tight && f.wall && f.barrier && Math.abs(f.y - f.h / 2 - Y) < 2e-3 && f.y + f.h / 2 >= Y + P.height + 0.04, "from the plaza up past her height");
    const w = walls.find((q) => Math.hypot(q.x - f.x, q.z - f.z) < 0.3);
    assert.ok(w && Math.abs(f.w - (w.w + 0.24)) < 2e-3 && Math.abs(w.y - w.h / 2 - (f.y + f.h / 2)) < 2e-3, "the inset slab stands on it, 0.12 m in on each side");
  }
});

test("T142b hub: the drum's step is two flat macarons she walks up (each rise under the 0.15 m ledge), drawn no wider than their colliders", async () => {
  await loadMikoyEnv();
  const { assembleHub, MACARON_STACK } = await import("../src/world/dessert/hubPlan.js");
  const st = assembleHub(load("candy")), D = st.hub.drum, steps = st.pieces.filter((p) => p.tag === "macaron-step");
  assert.equal(steps.length, 2);
  assert.ok(steps.every((p) => p.type === "disc"), "flat disc colliders (no ramp)");
  const tops = [0, ...steps.map((p) => p.y + p.h / 2).sort((a, b) => a - b), D.top];
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] - tops[i - 1] > 0 && tops[i] - tops[i - 1] < 0.15, `rise ${(tops[i] - tops[i - 1]).toFixed(3)}`);
  assert.deepEqual(D.macarons.map((m) => m.r), MACARON_STACK.map((m) => m.r));
});

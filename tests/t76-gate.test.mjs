// T76: the stone gate helpers (src/logic/gate.js): the point in front of the arch, the "near" check, the collision pieces,
// and the gate geometry's size.
import test from "node:test";
import assert from "node:assert/strict";
import { GATE, gateFront, nearGate, gateOpening, gatePieces, gateWorld } from "../src/logic/gate.js";
import { createWorld } from "../src/world/collision.js";
import { loadMikoyEnv, makeMikoy } from "./babylon-node.mjs";

const goal = { x: 10, y: 2, z: 20, yaw: 0 };
const spec = { height: 1.0, radius: 0.35, speed: 6, jumpVelocity: 10, gravity: 28, maxFall: 40 };

test("gateFront: 1.2 m before the arch opening on the path side, at the upper slab's height", () => {
  const f = gateFront(goal);
  assert.ok(Math.abs(f.x - 10) < 1e-9);
  assert.ok(Math.abs(f.z - (20 + GATE.openingZ - GATE.frontDist)) < 1e-9);
  assert.ok(Math.abs(f.y - (2 + 0.7)) < 1e-9);
});

test("gateFront follows goal.yaw (path along +x)", () => {
  const g = { x: 0, y: 0, z: 0, yaw: Math.PI / 2 };
  const f = gateFront(g);
  assert.ok(Math.abs(f.x - (GATE.openingZ - GATE.frontDist)) < 1e-9 && Math.abs(f.z) < 1e-9, `${f.x}, ${f.z}`);
});

test("nearGate: on the front point, on the ground before the base, but not far away, behind, or high up", () => {
  const f = gateFront(goal);
  assert.equal(nearGate({ x: f.x, y: f.y, z: f.z }, goal), true, "on the upper slab");
  assert.equal(nearGate({ x: f.x, y: goal.y, z: f.z - 1.2 }, goal), true, "on the ground in front of the base");
  assert.equal(nearGate({ x: f.x + 1.5, y: goal.y, z: f.z - 0.5 }, goal), true, "beside the front point");
  assert.equal(nearGate({ x: f.x, y: goal.y, z: f.z - 2.5 }, goal), false, "2.5 m before the front point");
  assert.equal(nearGate({ x: f.x + 2.5, y: goal.y, z: f.z }, goal), false, "to the side");
  assert.equal(nearGate({ x: f.x, y: goal.y + 3, z: f.z }, goal), false, "3 m above");
  assert.equal(nearGate({ x: f.x, y: goal.y - 2, z: f.z }, goal), false, "2 m below");
  assert.equal(nearGate(null, goal), false);
});

test("gateOpening is over the arch opening", () => {
  const o = gateOpening(goal, 1.7);
  assert.ok(Math.abs(o.y - 3.7) < 1e-9 && Math.abs(o.x - 10) < 1e-9 && Math.abs(o.z - (20 + GATE.openingZ)) < 1e-9);
});

test("gatePieces: two slabs (steps <= 0.35 m) and two pillars; pillars leave a 2 m opening", () => {
  const p = gatePieces(goal);
  assert.equal(p.length, 4);
  for (const q of p) assert.equal(q.type, "obox");
  assert.ok(Math.abs(p[0].h - 0.35) < 1e-9 && Math.abs(p[1].h - 0.35) < 1e-9, "slab steps");
  assert.ok(Math.abs((p[0].y - p[0].h / 2) - goal.y) < 1e-9, "lower slab on the ground");
  assert.ok(Math.abs((p[1].y - p[1].h / 2) - (goal.y + 0.35)) < 1e-9, "upper slab on the lower one");
  const gap = Math.abs(p[3].x - p[2].x) - p[2].w;
  assert.ok(Math.abs(gap - 2.0) < 1e-6, `opening ${gap}`);
  // the lower slab's front edge is ~2 m before the goal point
  assert.ok(Math.abs((GATE.lower.cz - GATE.lower.d / 2) - (-2.0)) < 1e-9);
});

test("collision: Mikoy walks up onto the slabs by jumping, pillars are solid, the opening is open", () => {
  const floor = { type: "box", x: 10, y: 1.5, z: 20, w: 30, h: 1, d: 30 }; // top at y 2
  const world = createWorld({ player: spec, pieces: [floor, ...gatePieces(goal)] });
  const f = gateFront(goal);
  // on the upper slab: grounded at its top
  assert.equal(world.groundedAt({ x: f.x, y: 2.7, z: f.z }), true, "upper slab top");
  assert.equal(world.groundedAt({ x: 10, y: 2.35, z: 20 - 1.7 }), true, "lower slab top (front part)");
  // a pillar blocks: walking along x into the left pillar at the arch's depth
  const pos = { x: 10 - 0.9, y: 2.7, z: 20 + GATE.pillar.cz };
  for (let i = 0; i < 30; i++) world.move(pos, -3, 0, 0, 1 / 60);
  assert.ok(pos.x > 10 - 1.0 - 0.55 - spec.radius - 0.05, `pillar stopped her at x ${pos.x}`);
  // the opening: walking along z through the gap is not blocked at x = 10
  const q = { x: 10, y: 2.7, z: 20 - 0.5 };
  for (let i = 0; i < 90; i++) world.move(q, 0, 0, 3, 1 / 60);
  assert.ok(q.z > 20 + GATE.pillar.cz + 0.5, `walked through the opening, z ${q.z}`);
});

test("gateGeometry: under 3,000 triangles, valid indices, unit normals, vertex colours (RGBA)", async () => {
  await loadMikoyEnv();
  const { gateGeometry } = await import("../src/world/pieces.js");
  const g = gateGeometry();
  const tris = g.indices.length / 3, nv = g.positions.length / 3;
  assert.ok(tris > 500 && tris <= 3000, `triangles ${tris}`);
  assert.equal(g.normals.length, g.positions.length);
  assert.equal(g.colors.length, nv * 4);
  assert.ok(g.indices.every((i) => i >= 0 && i < nv));
  let top = -Infinity, wmax = 0;
  for (let i = 0; i < nv; i++) { top = Math.max(top, g.positions[i * 3 + 1]); wmax = Math.max(wmax, Math.abs(g.positions[i * 3])); }
  assert.ok(top > 4.2 && top < 4.7, `total height ${top}`);
  assert.ok(wmax > 2.4 && wmax < 3.4, `half width ${wmax}`);
});

test("buildGoal: one mesh, one material, on a root node at the goal point turned by goal.yaw; no purple ring or disc", async () => {
  const { scene } = await makeMikoy();
  const { buildGoal } = await import("../src/world/pieces.js");
  const v = buildGoal(scene, { x: 3, y: 1, z: 4, yaw: 0.5 });
  assert.equal(v.meshes.length, 1);
  assert.equal(v.materials.length, 1);
  assert.equal(v.root.name, "goal");
  assert.ok(Math.abs(v.root.position.x - 3) < 1e-9 && Math.abs(v.root.position.y - 1) < 1e-9 && Math.abs(v.root.position.z - 4) < 1e-9);
  assert.ok(Math.abs(v.root.rotation.y - 0.5) < 1e-9);
  assert.equal(scene.getMeshByName("goal-ring"), null);
  assert.equal(scene.getMeshByName("goal-disc"), null);
  assert.ok(v.tris <= 3000, `triangles ${v.tris}`);
});

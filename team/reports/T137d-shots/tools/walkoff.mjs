// T137b: the walk-off harness (the same code is in tests/dessert-s1.test.mjs and tests/dessert-s2.test.mjs). From the near edge of a hop she walks or
// sprints straight at the far piece without jumping (she must end below), or walks and jumps at the right moment (she must land).
// Pieces: disc { x, z, r, y, h }, obox { x, z, w, d, yaw, y, h } (also a path end as a 2 m box), mover def (from / to / w / d / yaw ...).
import { createController, step } from "../../../../src/logic/controller.js";
import { platformAt } from "../../../../src/logic/movers.js";
export function walkKit(world, cfg) {
  const topOf = (o, t) => (o.from ? platformAt(o, t).y : o.y + o.h / 2);
  const cen = (o, t) => (o.from ? platformAt(o, t) : { x: o.x, z: o.z });
  const inside = (o, x, z, t) => {
    if (o.type === "disc") return Math.hypot(x - o.x, z - o.z) <= o.r + 1e-6;
    const c = o.from ? platformAt(o, t) : o, yaw = o.yaw || 0, dx = x - c.x, dz = z - c.z;
    return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) <= o.w / 2 + 1e-6 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) <= o.d / 2 + 1e-6;
  };
  // mode "walk" | "sprint" (never jumps) | "jump" (walks, jumps when she is `jumpAt` m before A's edge). { landed } = standing on B afterwards.
  function run(A, B, t0, mode, jumpAt = 0.3) {
    world.update(t0, null); // every mover to t0 before she is placed
    const ca = cen(A, t0), cb = cen(B, t0);
    let dx = cb.x - ca.x, dz = cb.z - ca.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    let edge = 0; while (inside(A, ca.x + dx * (edge + 0.02), ca.z + dz * (edge + 0.02), t0)) edge += 0.02;
    const s0 = Math.max(0, edge - 0.5);
    const pos = { x: ca.x + dx * s0, y: topOf(A, t0) + 0.001, z: ca.z + dz * s0 };
    const ctrl = createController(cfg), low = Math.min(topOf(A, t0), topOf(B, t0)) - 2.5;
    let t = t0, jumped = false;
    for (let i = 0; i < 60 * 3 && pos.y > low; i++) {
      world.update(t, pos);
      const gr = world.groundedAt(pos);
      let jp = false;
      if (mode === "jump" && !jumped && gr) { const c = cen(A, t); if ((pos.x - c.x) * dx + (pos.z - c.z) * dz >= edge - jumpAt) { jp = true; jumped = true; } }
      const out = step(ctrl, { moveX: dx, moveY: dz, jumpPressed: jp, jumpHeld: true, sprint: mode === "sprint" }, 1 / 60, gr);
      world.move(pos, out.vx, out.vy, out.vz, 1 / 60);
      t += 1 / 60;
      if (world.groundedAt(pos) && inside(B, pos.x, pos.z, t) && Math.abs(pos.y - topOf(B, t)) < 0.1) return { landed: true, jumped };
    }
    return { landed: false, jumped };
  }
  return { run, topOf };
}

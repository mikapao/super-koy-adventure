// T76: the ancient stone gate at the end of a stage. Pure (no Babylon, no DOM), testable in Node.
// The gate stands on the goal point, turned by goal.yaw (local +z = along the path, away from Mikoy). Its local frame:
// x to the right, y up from the goal's ground, z forward. The base is two stacked slabs; the arch stands on the upper one.
export const GATE = {
  lower: { w: 5.0, d: 3.4, h: 0.35, cz: -0.3 },  // front edge at z = -2.0 (2 m before the goal point)
  upper: { w: 3.8, d: 2.4, h: 0.35, cz: 0.1 },
  pillar: { w: 0.55, d: 0.85, cx: 1.275, cz: 0.65, h: 2.1 }, // inner edge at x = +-1.0 (opening 2.0 m wide)
  openingZ: 0.65,        // the arch opening's depth position
  frontDist: 1.2,        // the "in front" point lies this far before the opening
  nearRadius: 1.6,       // Mikoy's feet within this of that point (on the ground)
  nearUp: 1.6,           // ... and not more than this above the goal's ground (nor below by more than nearDown)
  nearDown: 0.8,
};

const fwdOf = (goal) => { const yaw = goal.yaw || 0; return { x: Math.sin(yaw), z: Math.cos(yaw) }; };
// Local (lx, lz) -> world (x, z).
export function gateWorld(goal, lx, lz) {
  const f = fwdOf(goal), r = { x: f.z, z: -f.x };
  return { x: goal.x + r.x * lx + f.x * lz, z: goal.z + r.z * lx + f.z * lz };
}

/** The point in front of the arch opening (feet height = the upper slab's top). */
export function gateFront(goal) {
  const p = gateWorld(goal, 0, GATE.openingZ - GATE.frontDist);
  return { x: p.x, y: goal.y + GATE.lower.h + GATE.upper.h, z: p.z };
}

/** Is Mikoy standing in front of the gate? feet = { x, y, z }. */
export function nearGate(feet, goal) {
  if (!feet || !goal) return false;
  const p = gateFront(goal);
  if (Math.hypot(feet.x - p.x, feet.z - p.z) > GATE.nearRadius) return false;
  const dy = feet.y - goal.y;
  return dy <= GATE.nearUp && dy >= -GATE.nearDown;
}

/** World point over the middle of the arch opening (sparkles, the hint badge). */
export function gateOpening(goal, y = 1.8) {
  const p = gateWorld(goal, 0, GATE.openingZ);
  return { x: p.x, y: goal.y + y, z: p.z };
}

/** Collision pieces ("obox", y = centre) for the two slabs and the two pillars; the loose tiles and plants are not solid. */
export function gatePieces(goal) {
  const yaw = goal.yaw || 0, g = GATE;
  const box = (lx, lz, w, d, y0, h) => {
    const p = gateWorld(goal, lx, lz);
    return { type: "obox", x: p.x, y: goal.y + y0 + h / 2, z: p.z, w, h, d, yaw };
  };
  const base = g.lower.h + g.upper.h;
  return [
    box(0, g.lower.cz, g.lower.w, g.lower.d, 0, g.lower.h),
    box(0, g.upper.cz, g.upper.w, g.upper.d, g.lower.h, g.upper.h),
    box(-g.pillar.cx, g.pillar.cz, g.pillar.w, g.pillar.d, base, g.pillar.h),
    box(g.pillar.cx, g.pillar.cz, g.pillar.w, g.pillar.d, base, g.pillar.h),
  ];
}

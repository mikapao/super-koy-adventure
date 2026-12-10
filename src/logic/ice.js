// T109: slippery ice (Snow Mountain). Pure: no Babylon, no DOM.
//   ICE                                     the tuning numbers
//   horizontalRate(p, surface, hasInput, vx, vz, mx, mz) -> m/s^2: how fast the horizontal velocity may change this step
//     (src/logic/controller.js calls it; any surface other than "ice" gives the normal accel / decel, so every other floor is unchanged)
//   createSurfaceMap(pieces) -> { at(pos) -> "ice" | null, count }   a ribbon piece with `surface: "ice"` (set by "ice": true in a
//     stage-file section, see setpieces/util.js look()) makes the floor under the feet ice while she stands inside it.
// On ice: acceleration is ICE.accelMul (65 %) of normal, releasing the stick only slows her at ICE.decel (about 1.7 s from walking speed,
// a glide of about 3.5 m), and turning against the current movement is slower (down to ICE.turnMul of the ice acceleration).
import { createRibbon, ribbonLocal, ribbonInside, ribbonElevation } from "../world/ribbon.js";

export const ICE = { accelMul: 0.65, decel: 2.3, turnMul: 0.5 };

export function horizontalRate(p, surface, hasInput, vx, vz, mx, mz) {
  if (surface !== "ice") return hasInput ? p.accel : p.decel;
  if (!hasInput) return ICE.decel;
  const sp = Math.hypot(vx, vz), im = Math.hypot(mx, mz);
  let align = 1; // 1 = pushing the way she already moves (or nearly standing still), 0 = across, negative = against
  if (sp > 0.5 && im > 0) align = Math.max(0, (vx * mx + vz * mz) / (sp * im));
  return p.accel * ICE.accelMul * (ICE.turnMul + (1 - ICE.turnMul) * align);
}

export function createSurfaceMap(pieces) {
  const ice = [];
  for (const p of pieces || []) {
    if (p.type !== "ribbon" || p.surface !== "ice") continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of rb.pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const pad = rb.hw + 2;
    ice.push({ rb, x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad });
  }
  return {
    count: ice.length,
    at(pos) {
      for (const r of ice) {
        if (pos.x < r.x0 || pos.x > r.x1 || pos.z < r.z0 || pos.z > r.z1) continue;
        const loc = ribbonLocal(r.rb, pos.x, pos.z);
        if (ribbonInside(r.rb, loc.s, loc.t) && Math.abs(ribbonElevation(r.rb, loc.s) - pos.y) < 0.6) return "ice";
      }
      return null;
    },
  };
}

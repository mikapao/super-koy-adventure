// (T138: a copy of team/reports/T137e-shots/tools/signSpots.mjs)
// T137e: places the dessert sign posts of a spoke. Each sign stands on solid ground 3-10 m (along the rail) before the start of the challenge it
// talks about, beside the path (lateral 1.7-2.4 m), facing back along the path. A sign is `signs[i] = { id, script, x, y, z, yaw, challenge, at: {x, z} }`
// (at = where the challenge starts; the game only reads id, script, x, y, z, yaw) plus a solid square piece (obox 0.76 m, { sign: true, barrier: true }; the snow signs use a disc, but the S1 relay tests and riverbank.js count discs)
// (setpieces/wind.js signPost). Run by make-s1.mjs / make-s2.mjs after the rest of the stage is built.
import { SIGN } from "../../../../src/world/setpieces/wind.js";

const r3 = (v) => Math.round(v * 1000) / 1000;
export function railDist(rail) {
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
  const at = (d) => {
    d = Math.max(0, Math.min(cum[cum.length - 1], d));
    let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
    const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
  };
  const dist = (p) => { // rail distance of the point on the rail nearest to p
    let best = Infinity, bd = 0;
    for (let i = 1; i < rail.length; i++) {
      const a = rail[i - 1], b = rail[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
      const d = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
      if (d < best) { best = d; bd = cum[i - 1] + Math.sqrt(dx * dx + dz * dz) * t; }
    }
    return bd;
  };
  return { cum, total: cum[cum.length - 1], at, dist };
}

/**
 * specs: [{ id, script, challenge, at: {x, z} (the start of the challenge), back (preferred m before it, along the rail), side (+1 = right of the walk, -1 = left),
 *           lat (preferred m off the rail), explicit: { x, z } (a fixed spot, used as is: e.g. on an island), avoid: [{x, z, r}] }]
 * ctx: { rail (st.rail), groundAt(x, z, y), edgeDist({x,y,z}), keepOff: [{x, z, r}] (gems, key, checkpoints...) }
 * Returns the signs array and the solid pieces.
 */
export function placeSigns(specs, ctx) {
  const R = railDist(ctx.rail), signs = [], pieces = [];
  for (const sp of specs) {
    const dA = R.dist(sp.at);
    let best = null;
    const tryAt = (x, z, yRef, yaw, edgeMin = 0.55) => {
      const g = ctx.groundAt(x, z, yRef);
      if (!(g > -Infinity) || Math.abs(g - yRef) > 0.7) return null;
      if (ctx.edgeDist && ctx.edgeDist({ x, y: g, z }) < edgeMin) return null;
      for (const k of [...(ctx.keepOff || []), ...signs.map((s) => ({ x: s.x, z: s.z, r: 3 })), ...(sp.avoid || [])]) if (Math.hypot(x - k.x, z - k.z) < (k.r ?? 1.5)) return null;
      return { x: r3(x), y: r3(g), z: r3(z), yaw: r3(yaw) };
    };
    if (sp.explicit) {
      const q = R.at(R.dist(sp.explicit));
      best = tryAt(sp.explicit.x, sp.explicit.z, sp.explicit.y ?? q.y, Math.atan2(-q.tx, -q.tz), 0.4);
    }
    for (let k = 0; !best && k <= 14; k++) {
      for (const dd of k ? [k * 0.5, -k * 0.5] : [0]) {
        const back = sp.back + dd;
        if (back < 3.2 || back > 9.6) continue;
        const q = R.at(dA - back);
        for (const lat of [sp.lat, sp.lat - 0.3, sp.lat + 0.3, sp.lat - 0.6]) {
          const x = q.x + q.tz * lat * sp.side, z = q.z - q.tx * lat * sp.side; // the right of (tx, tz) is (tz, -tx)
          best = tryAt(x, z, q.y, Math.atan2(-q.tx, -q.tz));
          if (best) break;
        }
        if (best) break;
      }
    }
    if (!best && process.env.SIGN_DEBUG) console.log("anchor", sp.at, dA);
    if (!best) throw new Error(`sign ${sp.id}: no ground ${sp.back} m before ${sp.challenge}`);
    signs.push({ id: sp.id, script: sp.script, ...best, challenge: sp.challenge, at: { x: r3(sp.at.x), z: r3(sp.at.z) } });
    // an obox, not a disc: riverbank.js treats every disc as an island / stone footprint and the S1 tests count the discs (a 0.76 m square post)
    pieces.push({ type: "obox", x: best.x, y: r3(best.y + SIGN.h / 2), z: best.z, w: r3(2 * SIGN.r), h: SIGN.h, d: r3(2 * SIGN.r), yaw: 0, barrier: true, sign: true });
  }
  return { signs, pieces };
}

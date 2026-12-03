// Simple hand-written collision for a stage (no Babylon imports). createWorld({ player, pieces, movers? }) takes
// the player tuning, the stage JSON pieces and the moving platform defs (logic/movers.js, optional). The player is an upright box
// (half width = radius, height = spec.player.height) with `pos = { x, y, z }` where y is the FEET.
// Boxes are solid; ramps are walk-on surfaces only (they have no sides) and may run in any x/z direction.
//
// Moving platforms (T28) are boxes whose position follows game time: call update(t, pos) once per physics
// step before groundedAt()/move(). It slides the platforms to time t and carries the player along when she
// stands on (or is in the air just above) one. While over a platform she cannot step or jump off it except onto
// static ground at the same height right beside its edge (kid-friendly: no falling off mid-ride).
import { platformAt } from "../logic/movers.js";

const EPS = 1e-4;
const LEDGE = 0.15;      // a surface this far above the feet is walked onto instead of blocking
const SLOPE_SNAP = 0.4;  // while grounded, follow ramp surfaces up/down by this much
const RIDE_ABOVE = 3;    // in the air up to this far above a platform still counts as riding it
const RIDE_BELOW = 0.05; // feet this far below the platform top still count as on it
const EDGE_PROBE = 0.3;  // static ground within this distance beyond a platform edge makes that edge open
const RIDE_INSET = 0.1;  // a rider's centre is kept this far inside a closed platform edge

// Ramp-local coordinates of (x, z): a = metres along the ramp from its `from` end, t = metres to the side.
function rampLocal(q, x, z) {
  const ox = x - q.fx, oz = z - q.fz;
  return { a: ox * q.ux + oz * q.uz, t: oz * q.ux - ox * q.uz };
}

export function createWorld(spec) {
  const r = spec.player.radius;
  const h = spec.player.height;
  const boxes = [];
  const ramps = [];
  const movers = [];
  for (const def of spec.movers || []) {
    const m = { def, w2: def.w / 2, d2: def.d / 2, h: def.h || 0.4, x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0, mover: true };
    placeMover(m, platformAt(def, 0));
    movers.push(m);
  }
  for (const p of spec.pieces) {
    if (p.type === "ramp") {
      // Any horizontal direction: u = unit vector from -> to in x/z, len = horizontal run, hw = half width.
      const { from, to } = p;
      const dx = to.x - from.x, dz = to.z - from.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      ramps.push({ fx: from.x, fz: from.z, fy: from.y, ty: to.y, ux: dx / len, uz: dz / len, len, hw: p.w / 2 });
    } else {
      boxes.push({
        x0: p.x - p.w / 2, x1: p.x + p.w / 2,
        y0: p.y - p.h / 2, y1: p.y + p.h / 2,
        z0: p.z - p.d / 2, z1: p.z + p.d / 2,
      });
    }
  }

  boxes.push(...movers); // after the static boxes; they share the box shape and are moved in place

  function placeMover(m, p) {
    m.x0 = p.x - m.w2; m.x1 = p.x + m.w2;
    m.z0 = p.z - m.d2; m.z1 = p.z + m.d2;
    m.y1 = p.y; m.y0 = p.y - m.h;
  }

  // The platform the player's centre is over (feet on it or up to RIDE_ABOVE above it), or null.
  function riding(pos) {
    for (const m of movers) {
      if (pos.x >= m.x0 && pos.x <= m.x1 && pos.z >= m.z0 && pos.z <= m.z1 && pos.y >= m.y1 - RIDE_BELOW && pos.y <= m.y1 + RIDE_ABOVE) return m;
    }
    return null;
  }

  // Static (non-moving) floor with its top at `top` under the point (x, z)?
  function staticFloorAt(x, z, top) {
    for (const b of boxes) {
      if (b.mover || Math.abs(b.y1 - top) > 0.05) continue;
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
  }

  // Keeps a rider's centre on the platform, except across an edge that has static ground right beyond it.
  function keepOn(m, pos) {
    const cx = Math.min(m.x1, Math.max(m.x0, pos.x)), cz = Math.min(m.z1, Math.max(m.z0, pos.z));
    if (pos.x > m.x1 - RIDE_INSET && !staticFloorAt(m.x1 + EDGE_PROBE, cz, m.y1)) pos.x = m.x1 - RIDE_INSET;
    if (pos.x < m.x0 + RIDE_INSET && !staticFloorAt(m.x0 - EDGE_PROBE, cz, m.y1)) pos.x = m.x0 + RIDE_INSET;
    if (pos.z > m.z1 - RIDE_INSET && !staticFloorAt(cx, m.z1 + EDGE_PROBE, m.y1)) pos.z = m.z1 - RIDE_INSET;
    if (pos.z < m.z0 + RIDE_INSET && !staticFloorAt(cx, m.z0 - EDGE_PROBE, m.y1)) pos.z = m.z0 + RIDE_INSET;
  }

  // Slides every platform to game time t and carries a rider with hers. Returns { onMoving }.
  function update(t, pos) {
    let carried = false;
    for (const m of movers) {
      const p = platformAt(m.def, t);
      const ride = pos && pos.x >= m.x0 && pos.x <= m.x1 && pos.z >= m.z0 && pos.z <= m.z1 &&
        pos.y >= m.y1 - RIDE_BELOW && pos.y <= m.y1 + RIDE_ABOVE;
      const dx = p.x - (m.x0 + m.w2), dy = p.y - m.y1, dz = p.z - (m.z0 + m.d2);
      placeMover(m, p);
      if (ride && !carried) {
        pos.x += dx; pos.y += dy; pos.z += dz;
        carried = true;
      }
    }
    return { onMoving: !!pos && onMover(pos) };
  }

  // True while the feet stand on a moving platform.
  function onMover(pos) {
    for (const m of movers) {
      if (pos.x >= m.x0 && pos.x <= m.x1 && pos.z >= m.z0 && pos.z <= m.z1 && Math.abs(pos.y - m.y1) <= RIDE_BELOW) return true;
    }
    return false;
  }

  // Highest walkable surface under the footprint that is at most `tol` above the feet.
  function groundHeight(x, z, feet, tol, rampTol) {
    let best = -Infinity;
    for (const b of boxes) {
      if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= feet + tol && b.y1 > best) best = b.y1;
    }
    for (const q of ramps) {
      const { a, t } = rampLocal(q, x, z);
      if (a > 0 && a < q.len && Math.abs(t) < q.hw + r) {
        const y = q.fy + (q.ty - q.fy) * (a / q.len);
        if (y <= feet + rampTol && y > best) best = y;
      }
    }
    return best;
  }

  function groundedAt(pos) {
    const g = groundHeight(pos.x, pos.z, pos.y, LEDGE, SLOPE_SNAP);
    return pos.y - g <= 0.03 && pos.y - g > -SLOPE_SNAP;
  }

  function pushOut(pos, axis, d) {
    if (d === 0) return;
    pos[axis] += d;
    for (const b of boxes) {
      if (b.y1 <= pos.y + LEDGE || b.y0 >= pos.y + h) continue; // walkable or out of reach
      if (pos.x + r > b.x0 && pos.x - r < b.x1 && pos.z + r > b.z0 && pos.z - r < b.z1) {
        const lo = axis === "x" ? b.x0 : b.z0, hi = axis === "x" ? b.x1 : b.z1;
        pos[axis] = d > 0 ? lo - r - EPS : hi + r + EPS;
      }
    }
  }

  // Moves pos by velocity * dt, resolving collisions. Returns { grounded }.
  function move(pos, vx, vy, vz, dt) {
    const wasGrounded = groundedAt(pos);
    const rider = movers.length ? riding(pos) : null;
    pushOut(pos, "x", vx * dt);
    pushOut(pos, "z", vz * dt);
    if (rider) keepOn(rider, pos);

    const tolRamp = wasGrounded && vy <= 0 ? SLOPE_SNAP : LEDGE;
    const g = groundHeight(pos.x, pos.z, pos.y, LEDGE, tolRamp);
    let newY = pos.y + vy * dt;
    let grounded = false;
    if (vy <= 0 && g > -Infinity) {
      if (newY <= g) {
        newY = g;
        grounded = true;
      } else if (wasGrounded && pos.y - g <= SLOPE_SNAP) {
        newY = g; // walking down a ramp: stay glued to the surface
        grounded = true;
      }
    }
    pos.y = newY;
    return { grounded };
  }

  // Distance (m, in x/z) from pos to the nearest edge of the walkable piece(s) under the feet. Overlapping
  // pieces at the same height count as one surface (the best of them). Ramps count only their long sides.
  // Returns 0 when nothing is under the feet.
  function distanceToEdge(pos) {
    let best = 0;
    for (const b of boxes) {
      if (Math.abs(b.y1 - pos.y) > 0.3) continue;
      const d = Math.min(pos.x - b.x0, b.x1 - pos.x, pos.z - b.z0, b.z1 - pos.z);
      if (d > best) best = d;
    }
    for (const q of ramps) {
      const { a, t } = rampLocal(q, pos.x, pos.z);
      if (a <= 0 || a >= q.len) continue;
      if (Math.abs(q.fy + (q.ty - q.fy) * (a / q.len) - pos.y) > 0.3) continue;
      const d = q.hw - Math.abs(t);
      if (d > best) best = d;
    }
    return best;
  }

  return {
    move, groundedAt, distanceToEdge, update, onMover,
    groundHeight: (x, z, feet) => groundHeight(x, z, feet, LEDGE, SLOPE_SNAP),
  };
}

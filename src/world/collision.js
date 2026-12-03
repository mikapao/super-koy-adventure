// Simple hand-written collision for a stage (no Babylon imports). createWorld({ player, pieces }) takes the
// player tuning and the stage JSON pieces. The player is an upright box
// (half width = radius, height = spec.player.height) with `pos = { x, y, z }` where y is the FEET.
// Boxes are solid; ramps are walk-on surfaces only (they have no sides) and may run in any x/z direction.

const EPS = 1e-4;
const LEDGE = 0.15;      // a surface this far above the feet is walked onto instead of blocking
const SLOPE_SNAP = 0.4;  // while grounded, follow ramp surfaces up/down by this much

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
    pushOut(pos, "x", vx * dt);
    pushOut(pos, "z", vz * dt);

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

  return { move, groundedAt, distanceToEdge, groundHeight: (x, z, feet) => groundHeight(x, z, feet, LEDGE, SLOPE_SNAP) };
}

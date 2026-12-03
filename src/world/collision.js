// Simple hand-written collision for a stage (no Babylon imports). createWorld({ player, pieces }) takes the
// player tuning and the stage JSON pieces. The player is an upright box
// (half width = radius, height = spec.player.height) with `pos = { x, y, z }` where y is the FEET.
// Boxes are solid; ramps are walk-on surfaces only (they have no sides).

const EPS = 1e-4;
const LEDGE = 0.15;      // a surface this far above the feet is walked onto instead of blocking
const SLOPE_SNAP = 0.4;  // while grounded, follow ramp surfaces up/down by this much

export function createWorld(spec) {
  const r = spec.player.radius;
  const h = spec.player.height;
  const boxes = [];
  const ramps = [];
  for (const p of spec.pieces) {
    if (p.type === "ramp") {
      const { from, to } = p;
      ramps.push({
        x0: Math.min(from.x, to.x), x1: Math.max(from.x, to.x),
        z0: from.z - p.w / 2, z1: from.z + p.w / 2,
        fx: from.x, fy: from.y, tx: to.x, ty: to.y,
      });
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
      if (x > q.x0 && x < q.x1 && z + r > q.z0 && z - r < q.z1) {
        const u = (x - q.fx) / (q.tx - q.fx);
        const y = q.fy + (q.ty - q.fy) * u;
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
      if (pos.x <= q.x0 || pos.x >= q.x1) continue;
      const u = (pos.x - q.fx) / (q.tx - q.fx);
      if (Math.abs(q.fy + (q.ty - q.fy) * u - pos.y) > 0.3) continue;
      const d = Math.min(pos.z - q.z0, q.z1 - pos.z);
      if (d > best) best = d;
    }
    return best;
  }

  return { move, groundedAt, distanceToEdge, groundHeight: (x, z, feet) => groundHeight(x, z, feet, LEDGE, SLOPE_SNAP) };
}

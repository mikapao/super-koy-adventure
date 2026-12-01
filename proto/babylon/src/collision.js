// Simple hand-written collision for the track (no Babylon imports). The player is an upright box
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
  for (const piece of spec.track) {
    for (const p of piece.parts) {
      if (p.type === "ramp") {
        const [fx, fy, fz] = p.from, [tx, ty, tz] = p.to;
        ramps.push({
          x0: Math.min(fx, tx), x1: Math.max(fx, tx),
          z0: fz - p.width / 2, z1: fz + p.width / 2,
          fx, fy, tx, ty,
        });
      } else {
        boxes.push({
          x0: p.center[0] - p.size[0] / 2, x1: p.center[0] + p.size[0] / 2,
          y0: p.center[1] - p.size[1] / 2, y1: p.center[1] + p.size[1] / 2,
          z0: p.center[2] - p.size[2] / 2, z1: p.center[2] + p.size[2] / 2,
        });
      }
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

  return { move, groundedAt, groundHeight: (x, z, feet) => groundHeight(x, z, feet, LEDGE, SLOPE_SNAP) };
}

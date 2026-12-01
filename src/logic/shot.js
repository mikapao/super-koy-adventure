// Pure magic-shot rules: cooldown and aim assist. No Babylon, no DOM. `now` is game time in seconds.

export function createShooter({ cooldown = 0.3 } = {}) {
  return { cooldown, readyAt: -Infinity };
}

// True (and the cooldown starts) when a shot may be fired at `now`; false while cooling down.
export function tryShoot(s, now) {
  if (now < s.readyAt) return false;
  s.readyAt = now + s.cooldown;
  return true;
}

// Nearest alive enemy within `range` metres (flat x/z distance) and within `coneDeg` degrees of the facing
// direction, or null. facingYaw is radians around y; yaw 0 faces +z, forward = (sin yaw, cos yaw).
// enemies: [{ id, x, y, z, alive }]
export function pickTarget(origin, facingYaw, enemies, { range = 14, coneDeg = 35 } = {}) {
  const fx = Math.sin(facingYaw), fz = Math.cos(facingYaw);
  const minCos = Math.cos((coneDeg * Math.PI) / 180);
  let best = null;
  let bestDist = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - origin.x, dz = e.z - origin.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) continue;
    // An enemy right on top of the origin has no direction; count it as in front.
    if (dist > 1e-6 && (dx * fx + dz * fz) / dist < minCos - 1e-9) continue;
    if (dist < bestDist) { best = e; bestDist = dist; }
  }
  return best;
}

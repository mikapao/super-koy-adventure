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

// One combat tick: a fresh press is remembered (`queued`) until the cooldown allows it, so a tap is never
// lost; holding the button repeats at the cooldown rate. Returns true when a shot fires now.
export function shootTick(s, now, held, pressed) {
  if (pressed) s.queued = true;
  if (!s.queued && !held) return false;
  if (!tryShoot(s, now)) return false;
  s.queued = false;
  return true;
}

// Aim assist used by the game (design section 2): 16 m, +-45 deg. Pass as the 4th argument of pickTarget.
export const AIM = { range: 16, coneDeg: 45 };

// Homing: points the bolt's unit direction (bolt.dx/dy/dz) straight at targetPos from its position (bolt.x/y/z).
// Turn rate is unlimited, so a bolt that flies at a living target always reaches it. If the bolt is already
// on top of the target the direction is left as it was. Returns the bolt.
export function steerBolt(bolt, targetPos, dt) { // eslint-disable-line no-unused-vars
  const dx = targetPos.x - bolt.x, dy = targetPos.y - bolt.y, dz = targetPos.z - bolt.z;
  const len = Math.hypot(dx, dy, dz);
  if (len > 1e-6) { bolt.dx = dx / len; bolt.dy = dy / len; bolt.dz = dz / len; }
  return bolt;
}

// Nearest alive enemy within `range` metres (flat x/z distance) and within `coneDeg` degrees of the facing
// direction, or null. facingYaw is radians around y; yaw 0 faces +z, forward = (sin yaw, cos yaw).
// enemies: [{ id, x, y, z, alive }]
export function pickTarget(origin, facingYaw, enemies, { range = AIM.range, coneDeg = AIM.coneDeg } = {}) {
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

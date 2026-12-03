// Remembers the last "safe" spot the player stood on, so a fall can respawn there. No Babylon, no DOM.
// Safe = grounded, at least MIN_EDGE metres from any edge, and not on a moving platform. Sampled every
// SAMPLE_EVERY seconds of game time. The caller only calls noteGrounded() while grounded.

export const MIN_EDGE = 0.6;
export const SAMPLE_EVERY = 0.25;

export function createSafeGround() {
  return { point: null, lastSample: -Infinity };
}

export function noteGrounded(sg, pos, distToEdge, onMoving, now) {
  if (onMoving || !(distToEdge >= MIN_EDGE)) return false;
  if (now - sg.lastSample < SAMPLE_EVERY) return false;
  sg.lastSample = now;
  sg.point = { x: pos.x, y: pos.y, z: pos.z };
  return true;
}

// Last stored safe point ({ x, y, z } feet position) or null when none was stored yet.
export function safePoint(sg) {
  return sg.point ? { x: sg.point.x, y: sg.point.y, z: sg.point.z } : null;
}

export function resetSafeGround(sg) {
  sg.point = null;
  sg.lastSample = -Infinity;
  return sg;
}

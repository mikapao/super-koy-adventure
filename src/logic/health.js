// Pure hearts / invulnerability rules. No Babylon, no DOM. `now` is game time in seconds.
// At 0 hearts hit() / fall() return "depleted" and leave hearts at 0; the caller respawns the player
// at the last checkpoint and calls refill(). There is no game over.

export function createHealth({ max = 3, invulnTime = 1.5 } = {}) {
  return { max, hearts: max, invulnTime, invulnUntil: -Infinity };
}

export function isInvulnerable(h, now) {
  return now < h.invulnUntil;
}

// Enemy touch: -1 heart and invulnerable for invulnTime. Ignored while invulnerable.
export function hit(h, now) {
  if (isInvulnerable(h, now)) return "ignored";
  h.hearts = Math.max(0, h.hearts - 1);
  h.invulnUntil = now + h.invulnTime;
  return h.hearts === 0 ? "depleted" : "hurt";
}

// T131: a hazard (enemy, rolling log or snowball, falling icicle, the bear's rock, the wolf's charge / breath) actually reached her:
// the same rule for all of them. invincible = the dev "Can't get hurt" switch. "ignored" | "hurt" | "depleted".
export function hazardHit(h, now, invincible = false) {
  if (invincible) return "ignored";
  return hit(h, now);
}

// Fell below the kill plane: -1 heart (even while invulnerable), caller respawns at the checkpoint.
export function fall(h, now) {
  h.hearts = Math.max(0, h.hearts - 1);
  return h.hearts === 0 ? "depleted" : "respawn";
}

// Starts the invulnerability window without taking a heart (used right after a respawn).
export function grantInvuln(h, now) {
  h.invulnUntil = now + h.invulnTime;
  return h;
}

export function refill(h) {
  h.hearts = h.max;
  h.invulnUntil = -Infinity;
  return h;
}

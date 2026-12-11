// T116: rolling snowballs across the Snow Mountain cliff climb. Pure: no Babylon, no DOM.
// A crossing = a spot on a ledge (setpieces/climb.js ledgeRun `snowball`). A big snowball waits on the wall side, wobbles for WARN s (a rumble and
// snow puffs), rolls across the ledge in ROLL s, drops off the drop side (FALL s) and is gone. It repeats for ever: from the moment the ball has
// crossed the ledge to the moment the next one starts to ROLL onto it there are exactly SAFE s (the warning wobble is the last WARN s of them).
//   cycle (s):  0 .. ROLL roll (the only time it can hit)   ROLL .. ROLL+FALL falls off (off the ledge)   .. PERIOD - WARN quiet   PERIOD - WARN .. PERIOD wobble on the wall side
// def = { id, x, y, z, yaw, hw, wall, phase }
//   x, y, z  centre of the crossing on the ledge floor; yaw = the ledge heading (0 = +z, PI/2 = +x); hw = half the ledge width
//   wall     +1 / -1: the lateral side (right / left of the heading) where the ball comes from (the cliff wall side); it leaves on the other side
//   phase    s offset of the cycle (so the four balls are not in step)
// A magic shot bursts the ball; the next one comes on the normal cycle (ball.popKey = the cycle it was burst in).
export const SNOW = {
  radius: 1.27,    // m, the ball (owner 2026-12-11: 6x the volume of the T116 0.7 m ball, 0.7 * cbrt(6))
  warn: 1,         // s of wobble before the roll
  roll: 2,         // s the ball is on the ledge (it touches one edge at the start and the other at the end)
  fall: 0.6,       // s it drops off the far side (visible, harmless: it is off the ledge)
  safe: 2,         // s from the end of one roll to the start of the next one (T120, owner 2026-12-11: 4 -> 2, so a ball starts rolling every 4 s)
  hitPad: 0.7,     // fraction of Mikha's radius that counts for a touch (a little forgiving)
  hitTop: 1.15,    // a jump that lifts her feet this many ball radii above the floor clears the ball
};
export const SNOW_PERIOD = SNOW.roll + SNOW.safe;

// T120: the red warning lane on the ledge floor under a ball's path. level 0..1: LANE.base (faint, always visible) in the quiet time; a quick rise
// to a soft pulse (LANE.lo .. 1, LANE.hz) in the warning wobble and while the ball rolls; then a smooth fade back to the faint level after the roll.
// popped = the ball of this cycle was burst: the lane stays faint.
export const LANE = { base: 0.2, lo: 0.55, hz: 2.5, rise: 0.25, fade: 0.8 };
export function snowballWarnLevel(def, t, popped = false, S = SNOW) {
  const period = S.roll + S.safe, c = ((((t + (def.phase || 0)) % period) + period) % period);
  const pulse = (LANE.lo + (1 - LANE.lo) * (0.5 + 0.5 * Math.sin(2 * Math.PI * LANE.hz * t)));
  const mix = (a, b, k) => a + (b - a) * k;
  const sm = (k) => { const u = Math.min(1, Math.max(0, k)); return u * u * (3 - 2 * u); };
  if (popped) return LANE.base;
  if (c >= period - S.warn) return mix(LANE.base, pulse, sm((c - (period - S.warn)) / LANE.rise));
  if (c < S.roll) return pulse;
  return mix(pulse, LANE.base, sm((c - S.roll) / LANE.fade));
}

// Where a def's ball is at time t (s). Returns { key (the roll this belongs to), phase: "warn" | "roll" | "fall" | "quiet", u (s into the roll, -WARN..), lat (m across the
// ledge, + = right of the heading), x, y (ball CENTRE), z, spin (radians rolled so far), wobble (0..1) }.
export function snowballAt(def, t, S = SNOW) {
  const period = S.roll + S.safe;
  const k = Math.floor((t + (def.phase || 0)) / period);
  const c = (((t + (def.phase || 0)) % period) + period) % period; // 0 = the roll starts
  let key = k, phase = "quiet", u = c;
  if (c >= period - S.warn) { phase = "warn"; key = k + 1; u = c - period; } // the last WARN s before the next roll
  else if (c < S.roll) phase = "roll";
  else if (c < S.roll + S.fall) phase = "fall";
  const half = def.hw + S.radius, speed = (2 * half) / S.roll;
  let lat = def.wall * half, y = def.y + S.radius, spin = 0, wobble = 0;
  if (phase === "warn") { wobble = (u + S.warn) / S.warn; }
  else if (phase === "roll") { lat = def.wall * half * (1 - (2 * c) / S.roll); spin = (speed * c) / S.radius; }
  else if (phase === "fall") { const tau = c - S.roll; lat = -def.wall * (half + speed * 0.35 * tau); y -= 0.5 * 14 * tau * tau; spin = (speed * c) / S.radius; }
  const fx = Math.sin(def.yaw), fz = Math.cos(def.yaw), rx = fz, rz = -fx; // heading and right
  return { key, phase, u, lat, x: def.x + rx * lat, y, z: def.z + rz * lat, spin, wobble };
}

// A run = the stage's balls. Each ball is also a shot target (alive while it wobbles or rolls and is not burst).
export function createSnowballRun(defs) {
  const balls = (defs || []).map((def, i) => ({
    snowball: true, index: i, def, id: def.id, popKey: -1, phase: "quiet", key: 0, lat: 0, spin: 0, wobble: 0,
    x: def.x, y: def.y, z: def.z, radius: SNOW.radius, alive: false, shown: false,
  }));
  return { balls, targets: balls, time: 0 };
}

// Moves the run to time t (s). Returns events: { type: "warn" | "roll" | "burst", ball }.
export function stepSnowballs(run, t) {
  const ev = [];
  run.time = t;
  for (const b of run.balls) {
    const s = snowballAt(b.def, t), was = b.phase, wasKey = b.key, popped = b.popKey === s.key;
    b.phase = s.phase; b.key = s.key; b.lat = s.lat; b.spin = s.spin; b.wobble = s.wobble;
    b.x = s.x; b.z = s.z; b.y = b.def.y; // y of a target = the floor (bolt.js tests y .. y + 1.5)
    b.cy = s.y;                            // the centre of the ball (the view)
    b.alive = !popped && (s.phase === "warn" || s.phase === "roll");
    b.shown = !popped && s.phase !== "quiet";
    if (!popped && (s.phase !== was || s.key !== wasKey)) {
      if (s.phase === "warn") ev.push({ type: "warn", ball: b });
      else if (s.phase === "roll") ev.push({ type: "roll", ball: b });
    }
  }
  return ev;
}

// A magic shot hit the ball: "defeated" (burst) or "ignored".
export function hitSnowball(b) {
  if (!b || !b.alive) return "ignored";
  b.popKey = b.key; b.alive = false; b.shown = false;
  return "defeated";
}

// Does a rolling ball touch the player? feet = { x, y, z }, player = { radius, height }. Only while it rolls on the ledge.
export function snowballTouches(b, feet, player) {
  if (b.popKey === b.key || b.phase !== "roll") return false;
  if (Math.hypot(feet.x - b.x, feet.z - b.z) > SNOW.radius + player.radius * SNOW.hitPad) return false;
  return feet.y < b.def.y + SNOW.radius * SNOW.hitTop && feet.y + player.height > b.def.y;
}

// Any ball of the run touching her?
export function anySnowballTouches(run, feet, player) {
  for (const b of run.balls) if (snowballTouches(b, feet, player)) return true;
  return false;
}

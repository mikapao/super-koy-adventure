// T114: the Snow Mountain crystal ice cave and its falling icicles (pure: no Babylon, no DOM, testable in Node).
// Section 5 of the stage runs inside a cave: it starts a few metres after checkpoint 4 (the mouth) and ends at the pad of checkpoint 5
// (the exit back to the dusk light). Inside, hazard icicles hang over the path in four rows with safe lanes between them:
//   hanging -> Mikha comes within ICICLE.trigger m -> warning (the icicle shakes for ICICLE.shake s, an icy ring on the floor pulses for
//   ICICLE.warn s) -> it drops (ICICLE.fall s) and shatters. Standing inside the ring at the impact = -1 heart (the bear's rocks, logic/boss.js).
// A magic shot at a hanging or warning icicle knocks it down at once (T131, owner: it hurts like a normal one when it lands on her). Each icicle drops once per run (a fall / respawn does not
// re-arm it; a fresh stage start makes a fresh run). Layout, cave span and cave light factor are here too so the decor, the view and the tests
// share one set of numbers.
import { closestOnRail } from "./rail.js";

export const ICICLE = {
  trigger: 5,      // m (flat distance): she comes this close and the icicle starts its warning
  shake: 0.3,      // s the icicle shakes first (the ring is already pulsing)
  warn: 1.2,       // s from the trigger to the drop (the ring shows the whole time)
  fall: 0.3,       // s the drop takes (accelerating), then it shatters
  radius: 1.1,     // m: the ring on the floor (a hit = her feet within radius + player radius of the spot)
  hitY: 1.0,       // m: her feet must be within this of the floor for the shatter to hit
  len: 3.8,        // m: length of a hazard icicle (the top 0.8 m is buried in the roof): the tip hangs ~3 m over the floor, so the camera sees it
  baseR: 0.5,      // m: radius at the ceiling
  targetR: 0.65,   // m: the shot hit radius
  nearY: 6,        // m: she must be within this of the floor height to start it (a ledge above does not)
};

export const CAVE = {
  mouth: 14,       // m after checkpoint 4 where the cave mouth stands
  past: 0,         // m after the pad of checkpoint 5 where the exit stands (the pad is ~8 m long: the exit is at its far end)
  height: 7.4,     // m: ceiling height at the middle
  offset: 1.6,     // m: wall distance beyond the path edge
  fadeIn: [16, 6], // light: starts this far before the mouth, full this far inside it
  fadeOut: [12, 8],// light: starts this far before the exit, back to daylight this far outside it
  rowsFromCp4: [33.5, 163.5, 301.5, 435.5], // metres after checkpoint 4: the middle of each icicle row (the four 60 m curves)
  gemsFromCp4: [{ s: 100, lat: 2.6 }, { s: 238, lat: -2.6 }, { s: 358, lat: 2.6 }], // gems tucked behind a crystal cluster (decor puts a cluster beside each; snow.json holds the gems)
};

// Rows of hazard icicles: [s along the path from the row middle (m), lat across the path (m, + = right)], and the safe lane's middle.
// Every row leaves a lane of at least 1.8 m where no footprint (radius + 0.35 player) reaches: the lane is where she walks.
export const ROWS = [
  { lane: -2.0, spots: [[-4, 1.0], [0, 2.7], [4, 0.7]] },
  { lane: 0.0, spots: [[-6, -2.7], [-2, 2.7], [2, -2.6], [6, 2.6]] },
  { lane: 2.0, spots: [[-8, -1.2], [-4, -2.8], [0, -0.8], [4, -2.7], [8, -1.0]] },
  { lane: 0.0, spots: [[-6, 2.6], [-2, -2.6], [2, 2.7], [6, -2.7]] },
];

const sm = (u) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };
const round = (v) => Math.round(v * 1000) / 1000;

// Point on a rail ([x, y, z] points) at arc length t, with the unit tangent.
export function railAt(rail, t) {
  let run = 0;
  for (let i = 1; i < rail.length; i++) {
    const a = rail[i - 1], b = rail[i], len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-9) continue;
    if (t <= run + len || i === rail.length - 1) {
      const f = Math.max(0, Math.min(1, (t - run) / len)), tx = (b[0] - a[0]) / len, tz = (b[2] - a[2]) / len;
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx, tz };
    }
    run += len;
  }
  const p = rail[0] || [0, 0, 0];
  return { x: p[0], y: p[1], z: p[2], tx: 0, tz: 1 };
}

// The ground box { x0, x1, z0, z1 } round the rail between distances t0 and t1 (plus `margin` m): the per-frame cave lookup runs only inside it.
export function railBox(rail, t0, t1, margin = 0) {
  const b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  let run = 0;
  for (let i = 0; i < rail.length; i++) {
    if (i > 0) run += Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]);
    if (run < t0 || run > t1) continue;
    b.x0 = Math.min(b.x0, rail[i][0]); b.x1 = Math.max(b.x1, rail[i][0]); b.z0 = Math.min(b.z0, rail[i][2]); b.z1 = Math.max(b.z1, rail[i][2]);
  }
  return { x0: b.x0 - margin, x1: b.x1 + margin, z0: b.z0 - margin, z1: b.z1 + margin };
}

// The cave's span along the rail, or null when the stage has fewer than five checkpoints. tCp4 / tCp5 = the pads' rail distances.
export function caveSpan(rail, checkpoints) {
  if (!rail || !checkpoints || checkpoints.length < 5) return null;
  const tCp4 = closestOnRail(rail, checkpoints[3]).t, tCp5 = closestOnRail(rail, checkpoints[4]).t;
  return { tCp4, tCp5, t0: tCp4 + CAVE.mouth, t1: tCp5 + CAVE.past + 4 };
}

// 0 in daylight .. 1 deep in the cave, by rail distance (the light tint, the snowfall switch). Smooth ramps over the mouth and the exit.
export function caveLight(t, span) {
  if (!span) return 0;
  const a = sm((t - (span.t0 - CAVE.fadeIn[0])) / (CAVE.fadeIn[0] + CAVE.fadeIn[1]));
  const b = 1 - sm((t - (span.t1 - CAVE.fadeOut[0])) / (CAVE.fadeOut[0] + CAVE.fadeOut[1]));
  return Math.min(a, b);
}

// The cross-section of the cave at one place: [[lat, dy], ...] from the left floor edge over the vault to the right floor edge (lat + = right,
// dy above the floor). `half` = half the path width, offL / offR = wall distance beyond the path edge on each side.
export function caveProfile(half, offL = CAVE.offset, offR = CAVE.offset, H = CAVE.height) {
  const wl = half + offL, wr = half + offR;
  return [
    [-(wl - 0.8), -0.6], [-wl, 1.0], [-(wl + 0.3), 3.8], [-wl * 0.62, H - 1.4], [(wr - wl) * 0.2, H],
    [wr * 0.62, H - 1.4], [wr + 0.3, 3.8], [wr, 1.0], [wr - 0.8, -0.6],
  ];
}
// Ceiling height above the floor at lateral lat of a profile.
export function vaultY(lat, profile) {
  for (let i = 1; i < profile.length; i++) {
    if (lat <= profile[i][0] || i === profile.length - 1) {
      const [l0, y0] = profile[i - 1], [l1, y1] = profile[i];
      return l1 === l0 ? y1 : y0 + ((y1 - y0) * (lat - l0)) / (l1 - l0);
    }
  }
  return CAVE.height;
}

// The hazard icicles: defs { id, row, x, y (floor), z, ceilY, len, lat }. Rows sit at CAVE.rowsFromCp4 metres after checkpoint 4.
export function layoutIcicles(rail, span, half = 3.5) {
  if (!span) return [];
  const prof = caveProfile(half), defs = [];
  ROWS.forEach((row, ri) => {
    const tc = span.tCp4 + CAVE.rowsFromCp4[ri];
    row.spots.forEach(([ds, lat], k) => {
      const p = railAt(rail, tc + ds), nx = p.tz, nz = -p.tx; // the path's right
      defs.push({
        id: `ic${ri}-${k}`, row: ri, lat, x: round(p.x + nx * lat), y: round(p.y), z: round(p.z + nz * lat),
        ceilY: round(p.y + vaultY(lat, prof) + 0.8), len: ICICLE.len,
      });
    });
  });
  return defs;
}

// ---- the run ----
export function createIcicle(def) {
  const tipY = def.ceilY - def.len;
  const ic = {
    def, id: def.id, x: def.x, y: def.y, z: def.z, ceilY: def.ceilY, len: def.len,
    state: "hang", t: 0, early: false,
    // the magic-shot target (logic/shot.js, actors/bolt.js): alive while it still hangs (hanging or warning)
    target: { icicle: true, id: def.id, x: def.x, y: tipY, z: def.z, radius: ICICLE.targetR, height: 0.8, alive: true, ic: null },
  };
  ic.target.ic = ic; // the hit handler gets the target and needs the icicle
  return ic;
}
export function createIcicleRun(defs) {
  const icicles = (defs || []).map(createIcicle);
  return { icicles, targets: icicles.map((q) => q.target) };
}

const syncTarget = (ic) => { ic.target.alive = ic.state === "hang" || ic.state === "warn"; };

// Advance every icicle. feet = Mikha's feet; opts.invincible (the dev "can't get hurt" switch) = a shatter never hurts.
// Events: { type: "warn", icicle }, { type: "land", icicle, hitPlayer, early }.
export function stepIcicles(run, dt, feet, playerRadius = 0.35, opts = {}) {
  const events = [];
  for (const ic of run.icicles) {
    if (ic.state === "gone") continue;
    if (ic.state === "hang") {
      if (Math.hypot(feet.x - ic.x, feet.z - ic.z) < ICICLE.trigger && Math.abs(feet.y - ic.y) < ICICLE.nearY) {
        ic.state = "warn"; ic.t = 0; events.push({ type: "warn", icicle: ic });
      }
      continue;
    }
    ic.t += dt;
    if (ic.state === "warn" && ic.t >= ICICLE.warn) { ic.state = "fall"; ic.t -= ICICLE.warn; ic.early = false; }
    if (ic.state === "fall" && ic.t >= ICICLE.fall) {
      const d = Math.hypot(feet.x - ic.x, feet.z - ic.z);
      const hitPlayer = !opts.invincible && d < ICICLE.radius + playerRadius && Math.abs(feet.y - ic.y) <= ICICLE.hitY;
      ic.state = "gone"; ic.t = 0;
      events.push({ type: "land", icicle: ic, hitPlayer, early: ic.early });
    }
    syncTarget(ic);
  }
  for (const ic of run.icicles) syncTarget(ic);
  return events;
}

// A magic shot hit an icicle that still hangs: it drops at once (the landing event has early = true). T131 (owner 2026-12-13: every falling
// obstacle counts): it hurts like a normal falling icicle when it lands on her; the ring shows for the whole drop.
export function knockIcicle(ic) {
  if (!ic || (ic.state !== "hang" && ic.state !== "warn")) return "ignored";
  ic.state = "fall"; ic.t = 0; ic.early = true;
  syncTarget(ic);
  return "knocked";
}

// ---- looks (read by the Babylon view) ----
export const hasRing = (ic) => ic.state === "warn" || ic.state === "fall"; // T131: also a knocked (early) icicle: it can hurt too
// 0 at the trigger .. 1 at the impact (the ring's pulse and fade)
export function ringPulse(ic) {
  if (ic.state === "warn") return Math.min(1, ic.t / (ICICLE.warn + ICICLE.fall));
  if (ic.state === "fall") return ic.early ? 1 : Math.min(1, (ICICLE.warn + ic.t) / (ICICLE.warn + ICICLE.fall));
  return 0;
}
// the sideways shake of a warning icicle (metres, damped over ICICLE.shake)
export function shakeOffset(ic) {
  if (ic.state !== "warn" || ic.t >= ICICLE.shake) return 0;
  const k = 1 - ic.t / ICICLE.shake;
  return Math.sin(ic.t * 90) * 0.09 * k;
}
// how far the icicle has dropped (metres below its hanging place; it falls the whole way to the floor tip first)
export function dropOffset(ic) {
  if (ic.state !== "fall") return 0;
  const u = Math.min(1, ic.t / ICICLE.fall);
  return u * u * (ic.ceilY - ic.len - ic.y);
}

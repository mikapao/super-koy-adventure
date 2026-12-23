// T136b: the soggy biscuit raft of Spoke 1 (Caramel Riverbank, leg 3 of the river crossing). Pure: no Babylon, no DOM.
// A soggy raft is a normal moving-platform def (logic/movers.js) with `soggy: true` (or an object overriding SOGGY's timings). At load the
// game attaches a live state to it (def.sog = createSoggy(def)); platformAt() then lowers its top by sog.dy, so collision.js carries her
// down with it like any platform and the drawing (actors/hazards.js) follows the same numbers.
//
//   idle    afloat. While she stands on it `held` counts up; at `calm` s it starts to wobble (leaving resets the count).
//   wobble  the warning (`wobble` s): it shakes, squelches and darkens (soak 0 -> 1). It goes on even if she hops off.
//   sink    eases down `depth` m over `sink` s (deep enough that a rider's centre (main.js tests the feet + half her height) ends under the
//           river's killY: back to the last safe spot; Spoke 1: top -0.6, killY -2.4, so at least 2.4 m).
//   under   stays down `under` s.
//   rise    eases back up over `rise` s (the colour dries back), then idle again. It always comes back.
//
// stepSoggy(s, def, dt, feet) advances it and returns the event of this step ("wobble" | "sink" | "rise" | "up") or null.
//
// T139 (optional): a def with `crumble: true` (or an object overriding CRUMBLE's timings) is a Spoke 4 crumble tile / collapse-run slab: the
// same states with CRUMBLE's timings (it starts to shake almost as soon as she lands, shakes about a second, then drops away under the crumbs
// like a falling stone (`fall`: the sink speeds up, t * t), stays down a few seconds and rises back). A def with `soggy` keeps SOGGY exactly
// (Spoke 1 unchanged).

export const SOGGY = { calm: 1.8, wobble: 1.0, sink: 1.0, under: 1.5, rise: 1.0, depth: 3.0, shake: 0.05 };
// T139: the crumble tiles (Spoke 4 Crumbly Biscuit Ruins). depth: a rider's centre must end 1.5 m under the crumbs (main.js's fall floor, the
// crumbs 2.6 m under a tile's top): 2.6 + 1.5 + half her height (0.6) = 4.7 m at least.
export const CRUMBLE = { calm: 0.2, wobble: 1.1, sink: 0.9, under: 3.0, rise: 1.2, depth: 5.5, shake: 0.06, fall: true };
const ON_Y = 0.12; // feet within this of the top (and over the footprint) = standing on it

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// The timings for one def: SOGGY with the def's own `soggy` object on top.
export function soggyTimes(def) {
  if (def && def.crumble) return { ...SOGGY, ...CRUMBLE, ...(typeof def.crumble === "object" ? def.crumble : {}) }; // T139
  return { ...SOGGY, ...(def && typeof def.soggy === "object" ? def.soggy : {}) };
}

export function createSoggy(def) {
  return { phase: "idle", t: 0, held: 0, dy: 0, soak: 0, shake: 0, times: soggyTimes(def) };
}

// Attaches a fresh state to every soggy def in the list (def.sog) and returns the defs that have one.
export function attachSoggies(defs) {
  const out = [];
  for (const d of defs || []) {
    if (!d || !(d.soggy || d.crumble)) continue; // (T139: a crumble tile too)
    d.sog = createSoggy(d);
    out.push(d);
  }
  return out;
}

// True when the feet { x, y, z } stand on the soggy raft (centre over its footprint, at its current top).
export function onSoggy(def, feet, top) {
  if (!feet) return false;
  const yaw = def.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = feet.x - top.x, dz = feet.z - top.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= def.w / 2 && Math.abs(lz) <= def.d / 2 && Math.abs(feet.y - top.y) <= ON_Y;
}

// Advances the state by dt. `top` = the raft's current top-centre (platformAt(def, t), which already includes sog.dy); `feet` may be null.
export function stepSoggy(s, def, dt, feet, top) {
  const T = s.times;
  const on = !!top && onSoggy(def, feet, top);
  let ev = null;
  s.t += dt;
  if (s.phase === "idle") {
    s.held = on ? s.held + dt : 0;
    if (s.held >= T.calm) { s.phase = "wobble"; s.t = s.held - T.calm; s.held = 0; ev = "wobble"; }
  } else if (s.phase === "wobble") {
    if (s.t >= T.wobble) { s.phase = "sink"; s.t -= T.wobble; ev = "sink"; } // (the overshoot carries on: the timings stay exact)
  } else if (s.phase === "sink") {
    if (s.t >= T.sink) { s.phase = "under"; s.t -= T.sink; }
  } else if (s.phase === "under") {
    if (s.t >= T.under) { s.phase = "rise"; s.t -= T.under; ev = "rise"; }
  } else if (s.phase === "rise") {
    if (s.t >= T.rise) { s.phase = "idle"; s.t = 0; s.held = 0; ev = "up"; }
  }
  // the numbers the platform and the drawing read
  if (s.phase === "idle") { s.dy = 0; s.soak = 0; s.shake = 0; }
  else if (s.phase === "wobble") { const k = clamp01(s.t / T.wobble); s.dy = 0.06 * k; s.soak = k; s.shake = T.shake * (0.4 + 0.6 * k); }
  else if (s.phase === "sink") { const k = clamp01(s.t / T.sink); s.dy = 0.06 + (T.depth - 0.06) * (T.fall ? k * k : ease(k)); s.soak = 1; s.shake = T.shake * 0.5 * (1 - k); } // (T139 `fall`: drops away like a stone)
  else if (s.phase === "under") { s.dy = T.depth; s.soak = 1; s.shake = 0; }
  else { s.dy = T.depth * (1 - ease(s.t / T.rise)); s.soak = 1 - clamp01(s.t / T.rise); s.shake = 0; }
  return ev;
}

// Back to afloat and idle (a stage restart).
export function resetSoggy(s) {
  s.phase = "idle"; s.t = 0; s.held = 0; s.dy = 0; s.soak = 0; s.shake = 0;
  return s;
}

// T102: the fishing minigame (pure: no Babylon, no DOM). Arrows (up / down / left / right) scroll from the right of a lane to a target ring
// on the left; a tap of the matching direction while an arrow is inside the ring is a good catch step. ~8 good taps fill the meter = one fish.
// Calm rules: nothing is ever lost. A wrong direction or a tap with no arrow near does nothing; an arrow that passes unhit just goes away.
// Time based: an arrow spawns at its spawn time and reaches the ring centre TRAVEL seconds later; pos = seconds-to-ring / TRAVEL (1 = lane
// start on the right, 0 = ring centre, < 0 = slid past the ring).
export const DIRS = ["up", "down", "left", "right"];
export const FISH_GOAL = 8; // good taps per fish
export const SPAWN_EVERY = 1.2; // s between arrows
export const TRAVEL = 4.2; // s from the lane start to the ring centre
export const HIT_WINDOW = 0.55; // s each side of the ring centre (generous)
export const FIRST_DELAY = 0.8; // s before the first arrow appears
export const SLIDE_OUT = 0.9; // s an arrow keeps sliding past the ring (miss) before it is removed
export const FADE_HIT = 0.35; // s a hit arrow stays (for the sparkle) before it is removed

// Deterministic direction list: a small LCG per seed, never the same direction 3 times in a row.
export function arrowDir(seed, i) {
  let s = (seed >>> 0) || 1, d = 0, prev = -1, prev2 = -1;
  for (let k = 0; k <= i; k++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    d = (s >>> 16) % 4;
    if (d === prev && prev === prev2) d = (d + 1 + ((s >>> 8) % 3)) % 4;
    prev2 = prev; prev = d;
  }
  return DIRS[d];
}

// meter: good taps already in the current fish (kept when the overlay is closed); seed: the arrow order.
export function createFishing({ meter = 0, seed = 7 } = {}) {
  return { t: 0, seed, meter: Math.max(0, Math.min(FISH_GOAL - 1, Math.floor(meter) || 0)), arrows: [], spawned: 0, caught: false, fish: 0, hits: 0, misses: 0 };
}

export const arrowPos = (f, a) => (a.tHit - f.t) / TRAVEL; // 1 right edge .. 0 ring centre .. negative = past the ring
export const inRing = (f, a) => Math.abs(a.tHit - f.t) <= HIT_WINDOW;

// Advance dt seconds. Returns events: { type: "spawn" | "pass" } (an arrow slid unhit past the ring).
export function stepFishing(f, dt) {
  const ev = [];
  if (!(dt > 0)) return ev;
  f.t += dt;
  if (!f.caught) {
    while (FIRST_DELAY + f.spawned * SPAWN_EVERY <= f.t) {
      const tSpawn = FIRST_DELAY + f.spawned * SPAWN_EVERY;
      f.arrows.push({ id: f.spawned, dir: arrowDir(f.seed, f.spawned), tHit: tSpawn + TRAVEL, state: "fly", tDone: 0 });
      f.spawned++;
      ev.push({ type: "spawn" });
    }
  }
  for (const a of f.arrows) {
    if (a.state === "fly" && f.t > a.tHit + HIT_WINDOW) { a.state = "missed"; a.tDone = f.t; f.misses++; ev.push({ type: "pass", id: a.id }); }
  }
  f.arrows = f.arrows.filter((a) => (a.state === "hit" ? f.t - a.tDone < FADE_HIT : a.tHit + SLIDE_OUT > f.t));
  return ev;
}

// A tap of direction `dir`. Returns { result: "hit" | "wrong" | "none", caught }:
//  hit   = the earliest flying arrow inside the ring has this direction: meter +1 (caught = the meter just filled: one fish)
//  wrong = an arrow is in the ring but it points another way: nothing changes (soft sound), the arrow can still be hit
//  none  = no arrow in the ring: nothing happens
export function tapFishing(f, dir) {
  if (f.caught || !DIRS.includes(dir)) return { result: "none", caught: false };
  let target = null;
  for (const a of f.arrows) if (a.state === "fly" && inRing(f, a) && (!target || a.tHit < target.tHit)) target = a;
  if (!target) return { result: "none", caught: false };
  if (target.dir !== dir) return { result: "wrong", caught: false };
  target.state = "hit"; target.tDone = f.t;
  f.hits++;
  f.meter++;
  if (f.meter >= FISH_GOAL) { f.meter = FISH_GOAL; f.caught = true; f.fish++; return { result: "hit", caught: true, id: target.id }; }
  return { result: "hit", caught: false, id: target.id };
}

// After the "Dapat ikan!" moment: the meter is empty and the arrows start again (seed moves on so the order is new).
export function nextFish(f) {
  f.caught = false; f.meter = 0; f.arrows = []; f.spawned = 0; f.t = 0; f.seed = (f.seed * 31 + 11) >>> 0;
}

export const meterFrac = (f) => f.meter / FISH_GOAL;

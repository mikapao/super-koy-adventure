// Pure gem logic (no Babylon, no DOM). A run's gem state is made from the stage's gem spots ({ x, y, z }, y = floor
// top). Gems are identified by their index in the list. Collected gems stay collected for the whole run
// (respawns do not bring them back); a new run (startStage) makes a new state.

import { closestOnRail } from "./rail.js";

export const GEM = {
  lift: 0.8,    // metres above the floor top
  radius: 0.7,  // horizontal pickup distance (m), about Mikoy's body plus the crystal
  height: 1.8,  // vertical reach: gem centre within [feet - 0.4, feet + height]
};

// preCollected (T79): indices that start already collected (a Stages-panel checkpoint jump).
export function createGemState(defs, preCollected = []) {
  const list = Array.isArray(defs) ? defs : [];
  const state = { defs: list, collected: new Array(list.length).fill(false), found: 0 };
  for (const i of preCollected) {
    if (i >= 0 && i < list.length && !state.collected[i]) { state.collected[i] = true; state.found++; }
  }
  return state;
}

// T79: indices of the gems that lie before rail distance `t` (rail distance of the gem's closest rail point < t).
export function gemsBeforeDistance(defs, rail, t) {
  const out = [];
  if (!Array.isArray(defs) || !Array.isArray(rail) || rail.length < 2) return out;
  for (let i = 0; i < defs.length; i++) {
    if (closestOnRail(rail, { x: defs[i].x, y: 0, z: defs[i].z }).t < t) out.push(i);
  }
  return out;
}

// T79: gems before the checkpoint `cp` ({ x, z }) along the rail.
export function gemsBeforeCheckpoint(defs, rail, cp) {
  if (!cp || !Array.isArray(rail) || rail.length < 2) return [];
  return gemsBeforeDistance(defs, rail, closestOnRail(rail, { x: cp.x, y: 0, z: cp.z }).t);
}

export function gemTotal(state) { return state.defs.length; }
export function gemsFound(state) { return state.found; }

// Collects every uncollected gem touched by feet (x, y, z). Returns the collected indices (usually 0 or 1).
export function collectGems(state, feet, radius = GEM.radius) {
  const got = [];
  for (let i = 0; i < state.defs.length; i++) {
    if (state.collected[i]) continue;
    const g = state.defs[i];
    const cy = (g.y || 0) + GEM.lift;
    if (Math.hypot(g.x - feet.x, g.z - feet.z) <= radius + 0.3 && cy > feet.y - 0.4 && cy < feet.y + GEM.height) {
      state.collected[i] = true;
      state.found++;
      got.push(i);
    }
  }
  return got;
}

// Indices of uncollected gems within `range` metres (x/z) of (x, z): the ones that should be drawn.
export function gemsNear(state, x, z, range) {
  const out = [];
  for (let i = 0; i < state.defs.length; i++) {
    if (state.collected[i]) continue;
    if (Math.hypot(state.defs[i].x - x, state.defs[i].z - z) <= range) out.push(i);
  }
  return out;
}

// Bob height offset (m) and spin angle (rad) at time t seconds, with a per-gem phase so they do not move in unison.
export function gemMotion(t, index) {
  return { bob: Math.sin(t * 1.8 + index * 1.7) * 0.12, spin: t * 1.2 + index };
}

export function gemMessage(found, total) {
  return `You found ${found} of ${total} gems!`;
}

// T66: settings of the ?dev test panel, kept apart from the player's save. Pure: no Babylon, no DOM.
// Broken or missing storage never throws: the defaults are used.
import { closestOnRail } from "./rail.js";

export const DEV_KEY = "superKoyAdventure.dev";
// Keys the Reset save button clears (progress, checkpoint, graphics / sound settings and these dev options).
export const SAVE_PREFIXES = ["superKoyAdventure.", "ska."];

export function defaultDevOpts() {
  return { skipStory: false, invincible: false, fps: false };
}

// True when the page address has ?dev (any value).
export function isDevUrl(search) {
  try { return new URLSearchParams(search || "").has("dev"); } catch (e) { return false; }
}

// Parses the stored text; anything unreadable, or a wrong type per field, falls back to the default.
export function parseDevOpts(raw) {
  const o = defaultDevOpts();
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (d && typeof d === "object" && !Array.isArray(d)) {
      for (const k of Object.keys(o)) if (typeof d[k] === "boolean") o[k] = d[k];
    }
  } catch (e) { /* bad text: defaults */ }
  return o;
}

export function loadDevOpts(storage) {
  try { return parseDevOpts(storage ? storage.getItem(DEV_KEY) : null); } catch (e) { return defaultDevOpts(); }
}

export function saveDevOpts(storage, opts) {
  try { if (storage) storage.setItem(DEV_KEY, JSON.stringify({ skipStory: !!opts.skipStory, invincible: !!opts.invincible, fps: !!opts.fps })); } catch (e) { /* ignore */ }
}

// Removes every game key from a localStorage-shaped object ({ length, key(i), removeItem(k) }). Returns the count removed.
export function clearSaves(storage) {
  let n = 0;
  try {
    const keys = [];
    for (let i = 0; i < storage.length; i++) keys.push(storage.key(i));
    for (const k of keys) {
      if (typeof k === "string" && SAVE_PREFIXES.some((p) => k.startsWith(p))) { storage.removeItem(k); n++; }
    }
  } catch (e) { /* blocked storage: nothing to clear */ }
  return n;
}

// ?cp= value: a 1-based checkpoint number -> 0-based index, "end" -> "end", anything else -> null.
export function parseCpParam(v) {
  if (v === "end") return "end";
  if (typeof v !== "string" || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= 1 ? n - 1 : null;
}

// The point `back` metres before the goal along the rail ([[x, y, z], ...]), with the rail direction there.
// Clamped to the rail start. Returns { x, y, z, tx, tz }.
export function endZonePoint(rail, goal, back = 12) {
  const first = (rail && rail[0]) || [0, 0, 0];
  if (!rail || rail.length < 2) return { x: first[0], y: first[1], z: first[2], tx: 0, tz: 1 };
  const t = Math.max(0, closestOnRail(rail, goal).t - back);
  let acc = 0;
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    if (t <= acc + len || i === rail.length - 2) {
      const u = Math.max(0, Math.min(len, t - acc));
      const f = u / len;
      return { x: a[0] + dx * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + dz * f, tx: dx / len, tz: dz / len };
    }
    acc += len;
  }
  return { x: first[0], y: first[1], z: first[2], tx: 0, tz: 1 };
}

// T112: wind gusts on the Snow Mountain bridges. Pure: no Babylon, no DOM.
// A wind zone is an oriented rectangle along a bridge DECK (T116: not the landings, they are calm) with a sideways direction and a calm cycle:
//   warning (WIND.warn s: snow streaks start, a soft whoosh rises, no push yet) -> gust (WIND.gust s: a smooth push of
//   zone.strength m/s, in and out over WIND.ease of the gust) -> calm (WIND.calm s).
// Every zone has its own phase offset (seconds). The push is added to the movement velocity by main.js (logic/controller.js `step`).
// T116: the bridges have no rails and no wind-break walls any more. `zone.shelters` is still understood (none of the stage's zones has any).
//
// zone = { id, x, y, z, yaw, hl, hw, dirX, dirZ, strength, phase, shelters: [{ x, z, hl, ht, tx, tz }] }
//   x, z, yaw  centre of the rectangle and the path heading (yaw 0 = +z, PI/2 = +x); hl / hw = half length (along the path) / half width
//   y          floor height at the zone (the push only acts within YBAND of it); dirX, dirZ = unit vector the wind blows towards
//   shelters   x, z = wall centre, hl = half length along the wall (t = (tx, tz) unit), ht = half thickness (along the wind)
export const WIND = {
  warn: 1,        // s of warning
  gust: 2,        // s of push
  calm: 3.5,      // s of calm
  ease: 0.2,      // fraction of the gust spent easing in, and again easing out (0.4 s each)
  strength: 2.2,  // m/s of push at full strength (T116: open decks; standing still through one gust moves her ~3.5 m sideways, the deck is 3.6 m wide)
  warnLook: 0.6,  // the streaks' look value at the end of the warning (1 = full gust)
  fade: 0.5,      // s the streaks take to fade out after the gust
  lee: 7,         // m of calm air behind a wall (downwind of it)
  leeSide: 0.4,   // m a lee reaches past the wall's ends
  yBelow: 1.5, yAbove: 4, // the push acts from this far below to this far above the zone's floor height
  seeMargin: 12,  // streaks and whoosh start this far (m) outside a zone
};
export const WIND_PERIOD = WIND.warn + WIND.gust + WIND.calm;

const smooth = (u) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };

// Where the zone is in its cycle at time t (s). Returns { phase: "warn" | "gust" | "calm", strength 0..1 (the push), look 0..1 (the streaks / whoosh), u (s into the cycle) }.
export function windCycle(zone, t, w = WIND) {
  const period = w.warn + w.gust + w.calm;
  const u = (((t + (zone.phase || 0)) % period) + period) % period;
  if (u < w.warn) return { phase: "warn", strength: 0, look: w.warnLook * smooth(u / w.warn), u };
  if (u < w.warn + w.gust) {
    const g = (u - w.warn) / w.gust;
    const strength = Math.min(smooth(g / w.ease), smooth((1 - g) / w.ease));
    return { phase: "gust", strength, look: w.warnLook + (1 - w.warnLook) * strength, u };
  }
  const c = u - w.warn - w.gust;
  return { phase: "calm", strength: 0, look: c < w.fade ? w.warnLook * (1 - smooth(c / w.fade)) : 0, u };
}

// The point (x, z) in the zone's own frame: s along the path from the centre, l to the right.
function local(zone, x, z) {
  const dx = x - zone.x, dz = z - zone.z, fx = Math.sin(zone.yaw), fz = Math.cos(zone.yaw);
  return { s: dx * fx + dz * fz, l: dx * fz - dz * fx };
}

// Is (x, y, z) inside the zone (grown by `margin` m along and across)?
export function inZone(zone, x, y, z, margin = 0) {
  const p = local(zone, x, z);
  if (Math.abs(p.s) > zone.hl + margin || Math.abs(p.l) > zone.hw + margin) return false;
  return y >= zone.y - WIND.yBelow - margin && y <= zone.y + WIND.yAbove + margin;
}

// T116: is (x, y, z) on a bridge deck of a wind zone (the zone's rectangle)? main.js takes no safe spot there, so a blown-off Mikha comes back
// to the last landing, never to a point at the deck edge in the middle of a gust.
export function onWindDeck(zones, pos) {
  for (const z of zones || []) if (inZone(z, pos.x, pos.y, pos.z)) return true;
  return false;
}

// Is (x, z) in the lee of one of the zone's wind-break walls (no push there)?
export function sheltered(zone, x, z) {
  for (const w of zone.shelters || []) {
    const dx = x - w.x, dz = z - w.z;
    const along = dx * w.tx + dz * w.tz;          // along the wall
    const down = dx * zone.dirX + dz * zone.dirZ; // downwind of the wall's centre
    if (Math.abs(along) <= w.hl + WIND.leeSide && down >= w.ht - 0.2 && down <= w.ht + WIND.lee) return true;
  }
  return false;
}

// The wind a stage's zones put on a point at time t. Returns { x, z (m/s push), strength (0..1 before shelter), sheltered, zone (index or -1) }.
export function windPush(zones, pos, t) {
  const none = { x: 0, z: 0, strength: 0, sheltered: false, zone: -1 };
  for (let i = 0; i < (zones || []).length; i++) {
    const zone = zones[i];
    if (!inZone(zone, pos.x, pos.y, pos.z)) continue;
    const c = windCycle(zone, t);
    if (sheltered(zone, pos.x, pos.z)) return { ...none, strength: c.strength, sheltered: true, zone: i };
    const m = c.strength * zone.strength;
    return { x: zone.dirX * m, z: zone.dirZ * m, strength: c.strength, sheltered: false, zone: i };
  }
  return none;
}

// What the effects show at the camera / player position: the strongest `look` of the zones within WIND.seeMargin, and its wind direction.
// Returns { look 0..1, dirX, dirZ, phase, zone }. Standing in a lee changes nothing here (the streaks still blow past her).
export function windLook(zones, pos, t) {
  let best = { look: 0, dirX: 1, dirZ: 0, phase: "calm", zone: -1 };
  for (let i = 0; i < (zones || []).length; i++) {
    const zone = zones[i];
    if (!inZone(zone, pos.x, pos.y, pos.z, WIND.seeMargin)) continue;
    const c = windCycle(zone, t);
    if (c.look > best.look || best.zone < 0) best = { look: c.look, dirX: zone.dirX, dirZ: zone.dirZ, phase: c.phase, zone: i };
  }
  return best;
}

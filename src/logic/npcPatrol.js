// T96: the village NPCs' walking logic (pure: no Babylon, no DOM, testable in Node).
//  - createPatrol / stepPatrol: a villager follows a CLOSED loop of waypoints at a steady speed, turns at `turnRate`, pauses at the
//    waypoints that ask for it, YIELDS (decelerates to a stop, idle stance) while Mikoy is close ahead of it, and stands still, facing
//    her, while a dialog is open. It never pushes Mikoy; it never goes round her either, it simply waits.
//  - pushOut: Mikoy collides with the villagers (a 0.32 m circle each); she is the one who is moved out, the villagers never move her.
//  - routeProblems: the clearance check of a route against the village (buildings, steps, props, mounds, the edge), used by the tests.
// Heading convention (as everywhere in the game): yaw 0 faces +z, an NPC looks along (sin yaw, cos yaw).
import { pointPolyDist, rectPoly } from "../world/area.js";

export const NPC = {
  radius: 0.32,        // dynamic collision circle of a villager
  yieldDist: 1.15,     // Mikoy this close in front of a villager (centre to centre) makes it stop
  yieldCone: 0.5,      // ... "in front" = the cosine of the angle to her is above this (about 60 degrees each side)
  touchDist: 0.2,      // any closer than radius + her radius + this (from any side) also stops it, so it never walks into her
  talkDist: 2.2,       // the Talk button appears this close
  turnRate: 5,         // rad/s
  accel: 3,            // m/s^2
  decel: 6,            // m/s^2 (a 1.7 m/s villager stops in 0.25 m)
  arrive: 0.4,         // a waypoint counts as reached this close (>= v / turnRate of the fastest villager, so a turn never circles it)
  stride: 5.2,         // walk phase (rad) per metre walked
};

const TAU = Math.PI * 2;
export const wrapAngle = (a) => { const t = ((a % TAU) + TAU) % TAU; return t > Math.PI ? t - TAU : t; };
// Shortest signed turn from yaw `from` to yaw `to`, in (-pi, pi].
export const angleDiff = (from, to) => { const d = wrapAngle(to - from); return d <= -Math.PI ? d + TAU : d; };
// `yaw` turned toward `target` by at most `maxStep` radians (shortest way).
export function turnToward(yaw, target, maxStep) {
  const d = angleDiff(yaw, target);
  return Math.abs(d) <= maxStep ? wrapAngle(target) : wrapAngle(yaw + Math.sign(d) * maxStep);
}
// The yaw that looks from `from` toward `to` ({ x, z } each); 0 when they coincide.
export const faceYaw = (from, to) => (Math.hypot(to.x - from.x, to.z - from.z) < 1e-9 ? 0 : Math.atan2(to.x - from.x, to.z - from.z));

// route: { id, speed, points: [{ x, z, pause? }], closed: true }. Starts on point 0 facing point 1.
// T151 options (the Dessert Town residents; the village routes set none of them): turnRate (rad/s, default NPC.turnRate); a route of ONE point
// is a standing spot: the resident stays there facing `yaw` (radians, default 0), turns to look at Mikoy while she is within `watch` m (0 = never)
// and back to `yaw` when she leaves.
export function createPatrol(route) {
  const p = route.points, a = p[0], b = p[1 % p.length];
  const yaw = p.length === 1 ? wrapAngle(route.yaw || 0) : faceYaw(a, b);
  return { x: a.x, z: a.z, yaw, speed: 0, next: 1 % p.length, pause: 0, phase: 0, laps: 0, state: "idle", yielding: false };
}

// Is Mikoy (`player` { x, z }, radius `pr`) close enough in front of (or right beside) the villager that it must stop?
export function mustYield(s, player, pr = 0.35) {
  if (!player) return false;
  const dx = player.x - s.x, dz = player.z - s.z, d = Math.hypot(dx, dz);
  if (d < NPC.radius + pr + NPC.touchDist) return true;
  if (d > NPC.yieldDist) return false;
  return (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d > NPC.yieldCone;
}

// One step of dt seconds. ctx: { player: { x, z } | null, talk: bool, pr: player radius }. Mutates and returns the state.
// state.state: "walk" | "idle" (paused at a waypoint, or yielding) | "talk".
export function stepPatrol(s, route, dt, ctx = {}) {
  const pts = route.points, n = pts.length;
  const player = ctx.player || null, turn = route.turnRate > 0 ? route.turnRate : NPC.turnRate;
  if (ctx.talk && player) { // a dialog is open: stop at once, look at her
    s.speed = Math.max(0, s.speed - NPC.decel * 2 * dt);
    s.yaw = turnToward(s.yaw, faceYaw(s, player), turn * dt);
    s.yielding = false;
    s.state = "talk";
  } else if (n === 1) { // T151: a standing spot: look at her while she is close, else the spot's own way
    const near = player && route.watch > 0 && Math.hypot(player.x - s.x, player.z - s.z) <= route.watch;
    s.yaw = turnToward(s.yaw, near ? faceYaw(s, player) : route.yaw || 0, turn * dt);
    s.speed = 0; s.yielding = false; s.state = "idle";
  } else {
    const t = pts[s.next], dx = t.x - s.x, dz = t.z - s.z, dist = Math.hypot(dx, dz);
    s.yielding = mustYield(s, player, ctx.pr);
    let want = route.speed;
    if (s.pause > 0) { s.pause = Math.max(0, s.pause - dt); want = 0; }
    else if (dist < NPC.arrive) { // reached: pause here if the waypoint asks, then on to the next
      if (t.pause > 0) { s.pause = t.pause; want = 0; }
      s.next = (s.next + 1) % n;
      if (s.next === 1 % n) s.laps++;
    }
    const nt = pts[s.next];
    const wantYaw = faceYaw(s, nt);
    s.yaw = turnToward(s.yaw, wantYaw, turn * dt);
    const err = Math.abs(angleDiff(s.yaw, wantYaw));
    if (err > 0.6) want = Math.min(want, route.speed * 0.25); // a sharp turn: nearly stop, then go on
    if (s.yielding) want = 0;
    if (s.speed < want) s.speed = Math.min(want, s.speed + NPC.accel * dt);
    else s.speed = Math.max(want, s.speed - NPC.decel * dt);
    s.state = s.speed > 0.05 ? "walk" : "idle";
  }
  if (s.speed > 0) {
    const step = s.speed * dt;
    s.x += Math.sin(s.yaw) * step;
    s.z += Math.cos(s.yaw) * step;
    s.phase += step * NPC.stride;
  }
  return s;
}

// Mikoy (`pos` { x, z }, radius `pr`) against the villagers' circles: moves `pos` out of any of them. Returns true when it moved her.
// T151: a circle with its own `r` (> 0) uses it instead of `r` (the Dessert Town residents and the baker's table; village items have none).
export function pushOut(pos, pr, circles, r = NPC.radius) {
  let moved = false;
  for (const c of circles) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), min = (c.r > 0 ? c.r : r) + pr;
    if (d >= min) continue;
    if (d < 1e-6) { pos.x = c.x + min; moved = true; continue; }
    pos.x = c.x + (dx / d) * min;
    pos.z = c.z + (dz / d) * min;
    moved = true;
  }
  return moved;
}

// The villager nearest to `pos` within `range` (centre to centre): { index, dist } or null. `list` items have x, z.
export function nearestWithin(pos, list, range = NPC.talkDist) {
  let best = null;
  list.forEach((n, i) => { const d = Math.hypot(n.x - pos.x, n.z - pos.z); if (d <= range && (!best || d < best.dist)) best = { index: i, dist: d }; });
  return best;
}

// Mix of two poses (npcPose output) by w in 0..1: Euler triples and rootY blended linearly.
export function blendPose(a, b, w) {
  const out = { rootY: a.rootY + (b.rootY - a.rootY) * w };
  for (const k of Object.keys(a)) if (k !== "rootY") out[k] = a[k].map((v, i) => v + (b[k][i] - v) * w);
  return out;
}

// ---- route checks (used by tests/npc-patrol.test.mjs) ----
const VISUAL_R = { barrel: 0.5, bench: 1.0, firewood: 1.0 }; // props without a collider, a rough radius (as area.js)
const segPoints = (a, b, step = 0.25) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step)), out = [];
  for (let i = 0; i <= n; i++) out.push([a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n]);
  return out;
};
// Every obstacle of the village as { id, dist(pt) } where dist is the distance from the obstacle's edge to the point [x, z].
export function areaObstacles(area) {
  const out = [];
  for (const b of area.buildings) out.push({ id: `building ${b.id}`, dist: (p) => pointPolyDist(p, b.poly) });
  for (const s of area.pieces.filter((q) => q.type === "obox" && /^(step|arch-post|gate-)/.test(q.tag || ""))) { const poly = rectPoly(s); out.push({ id: s.tag, dist: (p) => pointPolyDist(p, poly) }); }
  for (const q of area.props) {
    if (q.circle) out.push({ id: q.id, dist: (p) => Math.hypot(p[0] - q.circle.x, p[1] - q.circle.z) - q.circle.r });
    else if (q.poly) out.push({ id: q.id, dist: (p) => pointPolyDist(p, q.poly) });
  }
  for (const q of (area.furnishing ? area.furnishing.list : [])) if (VISUAL_R[q.type]) out.push({ id: `${q.type}@${q.x},${q.z}`, dist: (p) => Math.hypot(p[0] - q.x, p[1] - q.z) - VISUAL_R[q.type] });
  return out;
}
// Problems of one route (an empty list = fine): every point of every segment (closed loop) keeps `clear` metres to every obstacle and to the edge.
export function routeProblems(route, area, clear = 1.5) {
  const out = [], obs = areaObstacles(area), R = area.areaBounds.radius, p = route.points;
  if (!route.closed) out.push(`${route.id}: not a closed loop`);
  if (!(route.speed > 0)) out.push(`${route.id}: no speed`);
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    let worst = Infinity, what = "";
    for (const pt of segPoints(a, b)) {
      if (R - Math.hypot(pt[0], pt[1]) < worst) { worst = R - Math.hypot(pt[0], pt[1]); what = "the edge"; }
      for (const o of obs) { const d = o.dist(pt); if (d < worst) { worst = d; what = o.id; } }
    }
    if (worst < clear) out.push(`${route.id}: segment ${i} -> ${(i + 1) % p.length} is ${worst.toFixed(2)} m from ${what} (< ${clear})`);
  }
  return out;
}
// Smallest distance between two routes' loops (for keeping routes apart).
export function routeGap(r1, r2) {
  let best = Infinity;
  const pts = (r) => r.points.flatMap((a, i) => segPoints(a, r.points[(i + 1) % r.points.length], 0.2));
  const A = pts(r1), B = pts(r2);
  for (const a of A) for (const b of B) best = Math.min(best, Math.hypot(a[0] - b[0], a[1] - b[1]));
  return best;
}

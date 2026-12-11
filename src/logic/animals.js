// Pure logic for the decorative forest animals (T30). No Babylon, no DOM, so it runs in Node tests.
// Animals never collide with Mikoy and never stand on the walkable path:
//   placeAnimals(defs, { rail, pieces }) -> placed animals (invalid ones dropped, fireflies capped)
//   isOnPath(x, z, rail, pieces)         -> true on/near the path or on any floor/ramp footprint
//   railDistanceOf(rail, x, z)           -> arc length (m) of the rail point closest to (x, z)
//   activeRange(t, animalT, active)      -> animals stream with the rail distance like chunks do
//   createWanderer(animal, seed) / stepWander(w, dt)  -> idle behaviour state (bunny hops, fawn grazes, owl turns head)
//   flutterAt(animal, time)              -> butterfly position/flap at a time (pure function of time)
//   fireflyAt(animal, k, time)           -> k-th firefly dot of a swarm: position and glow 0..1
// Stage defs: { kind: "bunny" | "fawn" | "owl" | "butterfly" | "firefly", x, z, y?, area?, count?, yaw? }.
// T119 snow kinds: "penguin" (group?: shared id, a group waddles together; ice?: may belly-slide; gx, gz?: the ground's slope, m of height per m, so it
// stays on a sloping bank while it waddles) and "seal" (hole?: an ice hole beside it); y is
// always given in the stage file (the shore or the ice is far from the rail height).
// rail = [[x, y, z], ...] (as logic/rail.js), pieces = stage pieces (boxes { x, y, z, w, h, d } and ramps { from, to, w }).

export const KINDS = ["bunny", "fawn", "owl", "butterfly", "firefly"];
export const SNOW_KINDS = ["penguin", "seal"]; // T119 (kept apart from KINDS: the forest stage uses exactly KINDS)
export const ALL_KINDS = [...KINDS, ...SNOW_KINDS];
export const DEFAULT_AREA = { bunny: 2.5, fawn: 0, owl: 0, butterfly: 3, firefly: 3, penguin: 2.5, seal: 0 }; // wander radius (m)
export const PATH_CLEARANCE = 3.4;   // m from the rail line (path half width is 3 m on a standard 6 m path)
export const FOOTPRINT_MARGIN = 0.5; // m around any floor/ramp footprint
export const FIREFLY_CAP = 36;       // dots over the whole stage ("at most a few dozen")
export const FIREFLY_PER_SWARM = 6;
export const FIREFLY_MAX_PER_SWARM = 12;
export const ACTIVE_RANGE = 80;      // same as chunks.js: animals within this rail distance are alive
export const KEEP_RANGE = 120;       // beyond this their meshes are disposed

// Small deterministic random generator (0..1).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const num = (v, d) => (Number.isFinite(v) ? v : d);

function segments(rail) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ ax: a[0], ay: a[1] || 0, az: a[2], by: b[1] || 0, dx: dx / len, dz: dz / len, len, start: acc });
    acc += len;
  }
  return segs;
}

// Closest point on the rail in x/z: { t (arc length), dist (m), y (rail height there) }.
export function closestRail(rail, x, z) {
  const segs = segments(rail);
  if (!segs.length) { const a = rail[0] || [0, 0, 0]; return { t: 0, dist: Math.hypot(x - a[0], z - a[2]), y: a[1] || 0 }; }
  let best = null;
  for (const s of segs) {
    const u = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz));
    const d = Math.hypot(x - s.ax - s.dx * u, z - s.az - s.dz * u);
    if (!best || d < best.dist) best = { t: s.start + u, dist: d, y: s.ay + (s.by - s.ay) * (u / s.len) };
  }
  return best;
}
export const railDistanceOf = (rail, x, z) => closestRail(rail, x, z).t;

// T119: distance (m) from (x, z) to the edge of a ribbon piece (negative inside it); Infinity for a ribbon with no usable points.
function ribbonEdgeDistance(x, z, rb) {
  const P = rb.points || [];
  let best = Infinity;
  for (let i = 1; i < P.length; i++) {
    const ax = P[i - 1].x, az = P[i - 1].z, dx = P[i].x - ax, dz = P[i].z - az, l2 = dx * dx + dz * dz;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return best - rb.width / 2;
}

// Free distance (m) beyond the path edge at (x, z): how far a wandering animal may move before it would stand on the path
// (rail clearance, floor boxes, ramps and ribbons, with the same margins as isOnPath).
export function pathFreeDistance(x, z, rail, pieces) {
  let free = closestRail(rail, x, z).dist - PATH_CLEARANCE;
  for (const p of pieces || []) {
    if (p.type === "ribbon") free = Math.min(free, ribbonEdgeDistance(x, z, p) - FOOTPRINT_MARGIN);
    else if (p.type === "ramp") {
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      const ux = dx / len, uz = dz / len, ox = x - p.from.x, oz = z - p.from.z;
      const a = ox * ux + oz * uz, t = oz * ux - ox * uz;
      free = Math.min(free, Math.hypot(Math.max(0, -a, a - len), Math.max(0, Math.abs(t) - p.w / 2)) - FOOTPRINT_MARGIN);
    } else if (p.type === "box" || (p.type === undefined && p.w !== undefined)) {
      free = Math.min(free, Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w / 2), Math.max(0, Math.abs(z - p.z) - p.d / 2)) - FOOTPRINT_MARGIN);
    }
  }
  return free;
}

// T119: true when (x, z) is on (or within `margin` of) any ribbon piece. isOnPath below does not look at ribbons (the forest's decor and its tests
// share it); the snow animals also need this, since the Snow Mountain's paths are up to 18 m wide.
export function isOnRibbon(x, z, pieces, margin = FOOTPRINT_MARGIN) {
  for (const p of pieces || []) if (p.type === "ribbon" && ribbonEdgeDistance(x, z, p) < margin) return true;
  return false;
}

// True when (x, z) is within `clearance` of the rail line or inside (or within `margin` of) any floor box or ramp.
export function isOnPath(x, z, rail, pieces, clearance = PATH_CLEARANCE, margin = FOOTPRINT_MARGIN) {
  if (closestRail(rail, x, z).dist < clearance) return true;
  for (const p of pieces || []) {
    if (p.type === "ramp") {
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      const ux = dx / len, uz = dz / len, ox = x - p.from.x, oz = z - p.from.z;
      const a = ox * ux + oz * uz, t = oz * ux - ox * uz;
      if (a > -margin && a < len + margin && Math.abs(t) < p.w / 2 + margin) return true;
    } else if (p.type === "box" || p.w !== undefined) {
      if (Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin) return true;
    }
  }
  return false;
}

// Validates and normalises the stage's animal defs. Each result:
//   { id, kind, x, y, z, area, yaw, t (rail distance), count (fireflies), seed }
// Dropped: unknown kinds, non-finite positions, positions on the path. Fireflies share FIREFLY_CAP dots.
export function placeAnimals(defs, { rail = [], pieces = [] } = {}) {
  const out = [];
  let dots = 0;
  (defs || []).forEach((d, i) => {
    if (!d || !ALL_KINDS.includes(d.kind) || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return;
    if (isOnPath(d.x, d.z, rail, pieces) || (SNOW_KINDS.includes(d.kind) && isOnRibbon(d.x, d.z, pieces))) return;
    const near = closestRail(rail, d.x, d.z);
    let count = 1;
    if (d.kind === "firefly") {
      count = Math.max(1, Math.min(FIREFLY_MAX_PER_SWARM, Math.floor(num(d.count, FIREFLY_PER_SWARM))));
      count = Math.min(count, FIREFLY_CAP - dots);
      if (count <= 0) return;
      dots += count;
    }
    // The wander area must not reach the path: shrink it to the free distance (butterflies and fireflies fly, so they may).
    let area = Math.max(0, num(d.area, DEFAULT_AREA[d.kind]));
    if (d.kind === "bunny") area = Math.min(area, Math.max(0, near.dist - PATH_CLEARANCE - 0.2));
    if (d.kind === "penguin") area = Math.min(area, Math.max(0, pathFreeDistance(d.x, d.z, rail, pieces) - 0.2));
    const snow = d.kind === "penguin" ? { ice: !!d.ice, group: Number.isFinite(d.group) ? d.group : null, gx: num(d.gx, 0), gz: num(d.gz, 0) } : d.kind === "seal" ? { hole: !!d.hole } : {};
    out.push({
      id: i, kind: d.kind, x: d.x, z: d.z, y: num(d.y, near.y), area,
      yaw: num(d.yaw, ((i * 2.399) % (Math.PI * 2))), t: near.t, count,
      seed: snow.group !== null && snow.group !== undefined ? 5000 + snow.group * 977 : 1000 + i * 7919, // a penguin group shares one seed (it waddles together)
      ...snow,
    });
  });
  return out;
}

// Which animals should be alive: rail distance within `active` of Mikoy's. Returns the ids to keep enabled.
export function activeRange(mikoyT, animalT, active = ACTIVE_RANGE) {
  return Math.abs(animalT - mikoyT) <= active;
}
export function shouldDispose(mikoyT, animalT, keep = KEEP_RANGE) {
  return Math.abs(animalT - mikoyT) > keep;
}

// ---- Idle behaviour ----------------------------------------------------------------------------------------------
// State per animal; stepWander(w, dt) advances it and fills the pose fields the actor reads:
//   x, z, yaw, hop (m above ground), squash (0..1), head (head yaw, rad), headPitch (rad, + = down), blink (0..1)
export function createWanderer(animal, seed = animal.seed || 1) {
  const rng = mulberry32(seed);
  return {
    kind: animal.kind, hx: animal.x, hz: animal.z, area: animal.area, rng,
    x: animal.x, z: animal.z, yaw: animal.yaw || 0, hop: 0, squash: 0, head: 0, headPitch: 0, blink: 0,
    phase: "idle", timer: 0.4 + rng() * 1.5, hops: 0, tx: animal.x, tz: animal.z, hopT: 0, fx: animal.x, fz: animal.z,
    headFrom: 0, headTo: 0, headT: 1, clock: 0, grazing: rng() < 0.5,
    // T119: penguin (waddle phase, rock = body tilt, flap 0..1, slide 0..1 belly down, ice = may slide) and seal (lift, tail, roll)
    ice: !!animal.ice, away: false, walk: 0, rock: 0, flap: 0, flapT: 0, slide: 0, slideT: 0, offX: 0, offZ: 0, lift: 0, liftTo: 0, tail: 0, tailT: 0, roll: 0, rollTo: 0,
  };
}

const HOP_TIME = 0.42, HOP_LEN = 0.32, HOP_HEIGHT = 0.22;
const ease = (u) => u * u * (3 - 2 * u);

export function stepWander(w, dt) {
  w.clock += dt;
  const r = w.rng;
  if (w.kind === "bunny") {
    w.timer -= dt;
    if (w.phase === "idle") {
      w.squash = 0.08 * Math.sin(w.clock * 3); // breathing
      if (w.timer <= 0) {
        // choose a spot inside the wander area (never farther than `area` from home)
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w.area;
        w.tx = w.hx + Math.cos(a) * d; w.tz = w.hz + Math.sin(a) * d;
        w.hops = w.area > 0.3 ? 2 + Math.floor(r() * 3) : 0;
        if (w.hops > 0) { w.phase = "hop"; w.hopT = 0; w.fx = w.x; w.fz = w.z; w.yaw = Math.atan2(w.tx - w.x, w.tz - w.z); }
        else w.timer = 1 + r() * 2;
      }
    } else {
      w.hopT += dt;
      const u = Math.min(1, w.hopT / HOP_TIME);
      w.hop = Math.sin(u * Math.PI) * HOP_HEIGHT;
      w.squash = u < 0.15 || u > 0.85 ? 0.35 : -0.15 * Math.sin(u * Math.PI); // squat on take-off / landing
      if (w.hopT === dt) { w.fx = w.x; w.fz = w.z; }
      const dx = w.tx - w.fx, dz = w.tz - w.fz, dist = Math.hypot(dx, dz);
      const step = Math.min(HOP_LEN, dist);
      if (dist > 1e-6) { w.x = w.fx + (dx / dist) * step * ease(u); w.z = w.fz + (dz / dist) * step * ease(u); }
      if (w.hopT >= HOP_TIME) {
        w.hop = 0; w.hopT = 0; w.hops--;
        if (dist > 1e-6) { w.x = w.fx + (dx / dist) * step; w.z = w.fz + (dz / dist) * step; }
        w.fx = w.x; w.fz = w.z;
        if (w.hops <= 0 || Math.hypot(w.tx - w.x, w.tz - w.z) < 0.05) { w.phase = "idle"; w.timer = 1.2 + r() * 2.5; w.squash = 0; }
      }
    }
    // hard guarantee: stay inside the wander disc around home
    const hx = w.x - w.hx, hz = w.z - w.hz, hd = Math.hypot(hx, hz);
    if (hd > w.area) { w.x = w.hx + (hx / hd) * w.area; w.z = w.hz + (hz / hd) * w.area; }
  } else if (w.kind === "fawn") {
    w.timer -= dt;
    if (w.timer <= 0) { w.grazing = !w.grazing; w.timer = w.grazing ? 3 + r() * 3 : 2 + r() * 2; w.headFrom = w.head; w.headTo = (r() - 0.5) * 1.4; w.headT = 0; }
    w.headT = Math.min(1, w.headT + dt / 0.9);
    w.head = w.headFrom + (w.headTo - w.headFrom) * ease(w.headT);
    const want = w.grazing ? 0.95 : 0.05 + 0.05 * Math.sin(w.clock * 1.3);
    w.headPitch += (want - w.headPitch) * Math.min(1, dt * 3);
    w.squash = 0.03 * Math.sin(w.clock * 2);
  } else if (w.kind === "owl") {
    w.timer -= dt;
    if (w.timer <= 0) { w.headFrom = w.head; w.headTo = (r() < 0.25 ? 0 : (r() - 0.5) * 2 * 1.9); w.headT = 0; w.timer = 1.5 + r() * 3; }
    w.headT = Math.min(1, w.headT + dt / 0.7);
    w.head = w.headFrom + (w.headTo - w.headFrom) * ease(w.headT);
    const b = (w.clock * 0.35) % 1; // a slow blink every ~3 s
    w.blink = b > 0.93 ? 1 - Math.abs((b - 0.965) / 0.035) : 0;
    w.squash = 0.03 * Math.sin(w.clock * 1.6);
  }
  else if (w.kind === "penguin") stepPenguin(w, dt);
  else if (w.kind === "seal") stepSeal(w, dt);
  return w;
}

// ---- T119: snow animals ----
const WADDLE_SPEED = 0.32; // m/s
const SLIDE_TIME = 1.3;

// Penguin: idle (looks around, now and then flaps its flippers) -> waddles a few metres (the group shares the seed, so it goes together)
// -> idle -> waddles back. On ice it sometimes belly-slides instead of walking out (then walks back). The random draws per decision are
// fixed (not branch dependent), so the members of a group stay in step.
function stepPenguin(w, dt) {
  const r = w.rng;
  w.timer -= dt;
  w.flapT = Math.max(0, w.flapT - dt);
  w.flap = w.flapT > 0 ? Math.min(1, w.flapT * 3) : 0;
  if (w.phase === "idle") {
    w.walk *= 0.9; w.rock *= 0.9; w.slide = Math.max(0, w.slide - dt * 3);
    w.headT = Math.min(1, w.headT + dt / 0.7);
    w.head = w.headFrom + (w.headTo - w.headFrom) * ease(w.headT);
    if (w.timer <= 0) {
      const look = (r() - 0.5) * 1.8, flap = r(), act = r(), ang = r() * Math.PI * 2, dist = 0.5 + 0.5 * r(), idle = 1.2 + r() * 2.2;
      w.headFrom = w.head; w.headTo = look; w.headT = 0;
      if (flap < 0.3) w.flapT = 1.1;
      w.timer = idle;
      if (act < 0.55 && w.area > 0.3) {
        if (!w.away) { // out: the same displacement for the whole group
          w.offX = Math.sin(ang) * w.area * dist; w.offZ = Math.cos(ang) * w.area * dist;
          w.tx = w.hx + w.offX; w.tz = w.hz + w.offZ;
          if (w.ice && act < 0.3) { w.phase = "slide"; w.slideT = 0; w.fx = w.x; w.fz = w.z; w.yaw = Math.atan2(w.offX, w.offZ); }
          else { w.phase = "walk"; w.yaw = Math.atan2(w.offX, w.offZ); }
        } else { w.tx = w.hx; w.tz = w.hz; w.phase = "walk"; w.yaw = Math.atan2(w.tx - w.x, w.tz - w.z); }
      }
    }
  } else if (w.phase === "walk") {
    const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz), step = Math.min(d, WADDLE_SPEED * dt);
    w.walk += dt * 9; w.rock = Math.sin(w.walk) * 0.14;
    if (d > 1e-6) { w.x += (dx / d) * step; w.z += (dz / d) * step; w.yaw = Math.atan2(dx, dz); }
    if (d - step < 0.02) { w.phase = "idle"; w.away = !w.away; w.timer = 1.4 + r() * 2.2; }
  } else if (w.phase === "slide") { // belly down, glides out along the heading, slowing down, then stands up
    w.slideT += dt;
    const u = Math.min(1, w.slideT / SLIDE_TIME);
    w.slide = Math.min(1, w.slideT / 0.25) * (u > 0.85 ? Math.max(0, (1 - u) / 0.15) : 1);
    const k = 1 - (1 - u) * (1 - u); // ease-out: quick start, slowing glide
    w.x = w.fx + (w.tx - w.fx) * k; w.z = w.fz + (w.tz - w.fz) * k;
    w.rock = 0;
    if (u >= 1) { w.phase = "idle"; w.away = true; w.timer = 1.2 + r() * 1.5; w.slide = 0; }
  }
  const hx = w.x - w.hx, hz = w.z - w.hz, hd2 = Math.hypot(hx, hz); // stay inside the wander disc round home
  if (hd2 > w.area) { w.x = w.hx + (hx / hd2) * w.area; w.z = w.hz + (hz / hd2) * w.area; }
}

// Seal: lies on the ice; now and then lifts its head and looks round, flaps its tail, or rolls onto its side and back.
function stepSeal(w, dt) {
  const r = w.rng;
  w.timer -= dt;
  w.tailT = Math.max(0, w.tailT - dt);
  w.tail = w.tailT > 0 ? Math.min(1, w.tailT * 2) * Math.sin(w.clock * 14) : 0;
  if (w.timer <= 0) {
    const act = r(), look = (r() - 0.5) * 1.2, wait = 2 + r() * 3;
    w.timer = wait;
    if (act < 0.4) { w.liftTo = 1; w.headFrom = w.head; w.headTo = look; w.headT = 0; w.timer = 2.4 + r() * 1.5; }
    else if (act < 0.65) { w.tailT = 1.4; w.liftTo = 0; }
    else if (act < 0.82) { w.rollTo = w.rollTo > 0.5 ? 0 : 1; w.timer = 2.2 + r(); }
    else { w.liftTo = 0; w.headTo = 0; w.headFrom = w.head; w.headT = 0; }
  }
  if (w.timer < 0.9) w.liftTo = 0;
  w.lift += (w.liftTo - w.lift) * Math.min(1, dt * 3);
  w.roll += (w.rollTo - w.roll) * Math.min(1, dt * 2.5);
  w.headT = Math.min(1, w.headT + dt / 0.8);
  w.head = w.headFrom + (w.headTo - w.headFrom) * ease(w.headT);
  w.squash = 0.03 * Math.sin(w.clock * 1.5); // breathing
}

// Butterfly: a lazy looping flight inside its area, always the same for the same time (no state).
export function flutterAt(animal, time) {
  const R = Math.max(0.5, animal.area), ph = animal.seed * 0.37;
  const w = 0.45 + (animal.seed % 5) * 0.03;
  const x = animal.x + Math.sin(time * w + ph) * R * 0.9 + Math.sin(time * w * 2.3) * R * 0.1;
  const z = animal.z + Math.sin(time * w * 1.31 + ph * 1.7) * R * 0.9;
  const y = animal.y + 0.9 + 0.35 * Math.sin(time * w * 1.9 + ph) + 0.15 * Math.sin(time * 5);
  const nx = animal.x + Math.sin((time + 0.05) * w + ph) * R * 0.9 + Math.sin((time + 0.05) * w * 2.3) * R * 0.1;
  const nz = animal.z + Math.sin((time + 0.05) * w * 1.31 + ph * 1.7) * R * 0.9;
  return { x, y, z, yaw: Math.atan2(nx - x, nz - z), flap: Math.sin(time * 18 + ph) };
}

// Firefly dot k (0..count-1): slow drift around the swarm centre, glow pulsing 0.15..1.
export function fireflyAt(animal, k, time) {
  const R = Math.max(0.5, animal.area), ph = animal.seed * 0.13 + k * 2.17;
  const x = animal.x + Math.sin(time * 0.21 + ph) * R * (0.55 + 0.4 * Math.sin(k * 1.9));
  const z = animal.z + Math.cos(time * 0.17 + ph * 1.3) * R * (0.55 + 0.4 * Math.cos(k * 2.3));
  const y = animal.y + 0.7 + (k % 4) * 0.35 + 0.25 * Math.sin(time * 0.6 + ph);
  const glow = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(time * 1.3 + ph * 2));
  return { x, y, z, glow };
}

// T155: the balloon flight of the sky zone candy-sky (kind "flight"). Pure: no Babylon, no DOM, tested in Node
// (tests/balloon-flight.test.mjs, tests/stages/balloon-sky.test.mjs). Design: team/plans/balloon-sky-zone.md 2.2 - 2.10.
// The course (frame, obstacles, hit tests, validator) is src/logic/balloonCourse.js; read its header for the (s, u, v) frame.
//
//   createFlight(course, { cp, collected })  -> flight state, phase "ready" at the start (cp -1) or just after checkpoint cp's arch
//   startFlight(f)                           "ready" -> "flying" (after the instructions / the 3-2-1)
//   stepFlight(f, input { x, y }, dt, { invincible }) -> events [{ type: "bump" | "edge" | "gem" | "checkpoint" | "lost" | "glide" | "done" }]
//   restartFlight(f)                         after "lost" (0 hearts; the caller fades): back to the last checkpoint (or the start), full
//                                            hearts, phase "ready", the collected gems kept
//   flightPose(f)                            what the renderer draws: { x, y, z (the hit centre), foot { x, y, z }, yaw, lean, pitch, bob,
//                                            wobble, blink, ... }
//   depthHints(f, secs)                      the glow-ring data for the obstacles within `secs` (design 2.4; T156, the renderer uses
//                                            flightGuide since T156b)
//   flightGuide(f)                           T156b: what the balloon meets if she holds her place: the flight-path guide's length, the
//                                            obstacle parts she would hit (time to contact, where on the part) and the gems she would get
//   partPoint(o, part, local, t)             T156b: a point fixed on an obstacle part (local = flightGuide's hazard.local) at course time t
//   blinkRate(eta)                           T156b: the hazard triangle's blinks per second (1 at ~3 s, 3 at under 0.8 s; never faster)
//   autopilot(f, memo)                       the test bot's stick: follows the gem line with a child-like stick (rate-limited, <= 1)
//   flightInput({ keys, stick, pad })        touch stick / WASD / arrows / pad left stick + d-pad -> the one { x, y } (y > 0 = up)
//   gemsBefore(course, cp)                   gem indices before checkpoint cp's arch (a Stages-panel / dev jump, T79 style)
//
// Steering: the stick sets a target speed on the u-v plane (full stick = steerMax m/s); each axis speeds up at accel (0 -> full in
// ~0.3 s) and slows down at decel (full -> 0 in ~0.4 s). The window's last `soft` metres fade the outward speed to 0 (soft cloud walls,
// an "edge" event for the puff), the edge itself is a hard clamp. Forward speed is constant (course.speed): no speed control.
// A bump: the balloon is pushed away from the obstacle (pushV m/s, easing out over pushTau), it wobbles, minus 1 heart (logic/health.js;
// the dev "cannot get hurt" keeps the push and the wobble), then noDamage s without damage (the balloon blinks). At 0 hearts: phase
// "lost" (it stops; the caller fades and calls restartFlight).
// Gems are picked up when one is within gemReach m of the hit body. A checkpoint is crossing its arch's plane (anywhere in the window).
// The end: at end.glideS the controls let go; the balloon glides to the dock (dock.u / dock.v) and stops at end.stopS (speed easing to 0:
// the glide lasts 2 (stopS - glideS) / speed s), then "done".
import { createHealth, hazardHit, refill } from "./health.js";
import { createGemState } from "./gems.js";
import { BODY, OBSTACLE, balloonCaps, contact, obstaclesNear, toWorld, shapesAt, localShapes, obstacleMotion, capShapeClear, segSeg } from "./balloonCourse.js";

export const FLIGHT = {
  steerMax: 8,          // m/s on the u-v plane at full stick
  accel: 8 / 0.3,       // m/s^2: 0 -> full in 0.3 s
  decel: 8 / 0.4,       // m/s^2: full -> 0 in 0.4 s (also used to turn round)
  edgeMark: 0.5,        // m from the window edge: the "edge" event (puff)
  edgeRearm: 1.5,       // m back inside before the next edge event on that side
  leanMax: 12 * Math.PI / 180,  // rad: lean into a full sideways move
  pitchMax: 5 * Math.PI / 180,  // rad: nose up / down on a full climb / dive
  poseTau: 0.25,        // s: lean / pitch follow their targets with this lag
  bobAmp: 0.35,         // m: the gentle bob when the stick is let go (visual only)
  bobPeriod: 3.2,       // s
  bobIdle: 0.15,        // stick length under which she counts as let go
  bobRate: 1.2,         // 1/s: the bob fades in / out this fast
  pushV: 6,             // m/s: a bump's push
  pushTau: 0.35,        // s: the push eases out (~2 m in all)
  wobbleSecs: 1.2,      // s: the wobble after a bump fades over this
  wobbleDeg: 9,         // degrees: the wobble's swing at its start
  noDamage: 1.5,        // s without damage after a bump (the blink)
  hearts: 3,
  gemReach: 1.4,        // m from the hit body: a gem is collected (the body is 70% of the drawing: this is about the drawing)
  restartAfter: 6,      // m after a checkpoint's arch where a restart puts the balloon (centred in the window)
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

function axisStep(v, target, dt, F) {
  const speeding = Math.abs(target) > Math.abs(v) && (v === 0 || Math.sign(target) === Math.sign(v));
  const rate = (speeding ? F.accel : F.decel) * dt;
  return v < target ? Math.min(v + rate, target) : Math.max(v - rate, target);
}

/** Where a start / restart puts the balloon: { s, u, v }. cp -1 = the course start. */
export function spawnPoint(course, cp) {
  if (cp >= 0 && course.checkpoints[cp]) { const r = course.checkpoints[cp].restart; return { s: r.s, u: r.u || 0, v: r.v || 0 }; }
  return { s: course.start.s, u: course.start.u || 0, v: course.start.v || 0 };
}

/** A new flight. cp: the checkpoint to start after (-1 = the start); collected: gem indices (json order) that start collected (T80). */
export function createFlight(course, { cp = -1, collected = [], spec = {} } = {}) {
  const F = { ...FLIGHT, ...spec };
  const f = {
    F, course, phase: "ready", cp, time: 0,
    s: 0, u: 0, v: 0, vu: 0, vv: 0, pu: 0, pv: 0, lean: 0, pitch: 0, bobW: 0, wobble: 0, safeUntil: -Infinity,
    edge: { l: false, r: false, d: false, t: false },
    health: createHealth({ max: course.hearts || F.hearts, invulnTime: F.noDamage }),
    gems: createGemState(course.json.gems || [], collected),
    bumps: 0, lost: 0, glide: null,
  };
  placeAt(f, spawnPoint(course, cp));
  return f;
}

function placeAt(f, p) {
  f.s = p.s; f.u = p.u; f.v = p.v; f.vu = 0; f.vv = 0; f.pu = 0; f.pv = 0; f.lean = 0; f.pitch = 0; f.wobble = 0; f.bobW = 0;
  f.safeUntil = -Infinity; f.glide = null; f.edge = { l: false, r: false, d: false, t: false };
}

export function startFlight(f) {
  if (f.phase !== "ready") return false;
  f.phase = "flying";
  return true;
}

/** After "lost": back after the last checkpoint crossed (or the start), centred, full hearts, phase "ready". Collected gems stay. */
export function restartFlight(f) {
  placeAt(f, spawnPoint(f.course, f.cp));
  refill(f.health);
  f.phase = "ready";
  return f;
}

/** The (s, u, v) course clock (s) of the flight: obstacles are where shapesAt(o, courseClock(f)) has them. */
export const courseClock = (f) => f.s / f.course.speed;

export function stepFlight(f, input, dt, opts = {}) {
  const events = [];
  if (!(dt > 0) || (f.phase !== "flying" && f.phase !== "glide")) return events;
  const F = f.F, C = f.course, W = C.window;
  f.time += dt;
  const prevS = f.s;
  if (f.phase === "glide") stepGlide(f, dt, events);
  else {
    let x = (input && input.x) || 0, y = (input && input.y) || 0;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    f.vu = axisStep(f.vu, x * F.steerMax, dt, F);
    f.vv = axisStep(f.vv, y * F.steerMax, dt, F);
    const k = Math.exp(-dt / F.pushTau);
    f.pu *= k; f.pv *= k;
    // soft edges: over the last `soft` m the outward speed is capped at steerMax x (distance left / soft): a gentle stop at the edge
    const soft = (pos, half) => clamp((half - Math.abs(pos)) / W.soft, 0, 1);
    const out = (pos, half, v) => (v * pos <= 0 ? v : Math.sign(v) * Math.min(Math.abs(v), F.steerMax * soft(pos, half))); // only the outward part
    f.vu = out(f.u, W.halfW, f.vu); f.pu = out(f.u, W.halfW, f.pu);
    f.vv = out(f.v, W.halfH, f.vv); f.pv = out(f.v, W.halfH, f.pv);
    f.u = clamp(f.u + (f.vu + f.pu) * dt, -W.halfW, W.halfW);
    f.v = clamp(f.v + (f.vv + f.pv) * dt, -W.halfH, W.halfH);
    f.s += C.speed * dt;
    edgeEvents(f, events);
    // the look: lean into a sideways move, nose up / down, bob when let go
    const a = 1 - Math.exp(-dt / F.poseTau);
    f.lean += (F.leanMax * clamp(f.vu / F.steerMax, -1, 1) - f.lean) * a;
    f.pitch += (F.pitchMax * clamp(f.vv / F.steerMax, -1, 1) - f.pitch) * a;
    f.bobW = clamp(f.bobW + (m < F.bobIdle ? 1 : -1) * F.bobRate * dt, 0, 1);
    // bumps
    if (f.time >= f.safeUntil) bumpCheck(f, events, !!opts.invincible);
  }
  f.wobble = Math.max(0, f.wobble - dt / F.wobbleSecs);
  if (f.phase !== "lost") {
    gemCheck(f, events);
    C.checkpoints.forEach((cp, i) => {
      if (prevS < cp.s && f.s >= cp.s) { if (i > f.cp) f.cp = i; events.push({ type: "checkpoint", index: i }); }
    });
    if (f.phase === "flying" && C.end && f.s >= C.end.glideS) {
      f.phase = "glide";
      f.glide = { t: 0, s0: f.s, u0: f.u, v0: f.v, T: (2 * (C.end.stopS - f.s)) / C.speed };
      events.push({ type: "glide" });
    }
  }
  return events;
}

function edgeEvents(f, events) {
  const F = f.F, W = f.course.window, E = f.edge;
  const side = (key, dist, axis, dir) => {
    if (!E[key] && dist <= F.edgeMark) { E[key] = true; events.push({ type: "edge", axis, side: dir }); }
    else if (E[key] && dist > F.edgeRearm) E[key] = false;
  };
  side("r", W.halfW - f.u, "u", 1); side("l", W.halfW + f.u, "u", -1);
  side("t", W.halfH - f.v, "v", 1); side("d", W.halfH + f.v, "v", -1);
}

function bumpCheck(f, events, invincible) {
  const C = f.course, near = obstaclesNear(C, f.s);
  if (!near.length) return;
  const c = contact(balloonCaps(f.s, f.u, f.v, f.lean), near, courseClock(f));
  if (c.clear >= 0) return;
  const F = f.F;
  let du = f.u - c.pu, dv = f.v - c.pv;
  if (Math.hypot(du, dv) < 0.2) { du = f.u - c.cu; dv = f.v - c.cv; } // deep inside: away from the shape's middle
  let d = Math.hypot(du, dv);
  if (d < 1e-6) { du = 0; dv = 1; d = 1; }
  du /= d; dv /= d;
  const into = f.vu * du + f.vv * dv;
  if (into < 0) { f.vu -= into * du; f.vv -= into * dv; } // the steering speed towards the obstacle is gone
  f.pu = du * F.pushV; f.pv = dv * F.pushV;
  f.wobble = 1;
  f.safeUntil = f.time + F.noDamage;
  f.bumps++;
  const result = hazardHit(f.health, f.time, invincible);
  events.push({ type: "bump", obstacle: c.obstacle.id, dir: { u: du, v: dv }, at: { s: f.s, u: f.u, v: f.v }, result, hearts: f.health.hearts, damage: invincible ? 0 : 1 });
  if (result === "depleted") { f.phase = "lost"; f.lost++; events.push({ type: "lost", cp: f.cp }); }
}

function gemCheck(f, events) {
  const G = f.gems, defs = G.defs, reach = f.F.gemReach;
  const caps = balloonCaps(f.s, f.u, f.v, f.lean);
  for (let i = 0; i < defs.length; i++) {
    if (G.collected[i]) continue;
    const g = defs[i];
    if (Math.abs(g.s - f.s) > 6) continue;
    for (const bc of caps) {
      const q = capShapeClear(bc, { k: "cap", a: [g.s, g.u, g.v], b: [g.s, g.u, g.v], r: 0 });
      if (q.clear <= reach) { G.collected[i] = true; G.found++; events.push({ type: "gem", index: i }); break; }
    }
  }
}

function stepGlide(f, dt, events) {
  const g = f.glide, C = f.course, D = C.end.stopS - g.s0, dock = C.dock || { u: 0, v: 0 };
  const prev = { u: f.u, v: f.v };
  g.t += dt;
  const x = clamp(g.T > 0 ? g.t / g.T : 1, 0, 1), e = smooth(x);
  f.s = g.s0 + D * (2 * x - x * x); // speed eases from course.speed to 0 at stopS
  f.u = g.u0 + ((dock.u || 0) - g.u0) * e;
  f.v = g.v0 + ((dock.v || 0) - g.v0) * e;
  f.vu = (f.u - prev.u) / dt; f.vv = (f.v - prev.v) / dt; f.pu = 0; f.pv = 0;
  const a = 1 - Math.exp(-dt / f.F.poseTau);
  f.lean += (f.F.leanMax * clamp(f.vu / f.F.steerMax, -1, 1) - f.lean) * a;
  f.pitch += (f.F.pitchMax * clamp(f.vv / f.F.steerMax, -1, 1) - f.pitch) * a;
  f.bobW = clamp(f.bobW + f.F.bobRate * dt, 0, 1);
  if (x >= 1) { f.phase = "done"; events.push({ type: "done" }); }
}

/** What the renderer draws. x / y / z = the hit body's centre; foot = the basket's floor (the model's origin, BODY.footBelow under the
 *  centre, before the lean). lean > 0 tilts the top to +u (right), pitch > 0 noses up; bob (m, visual only) and wobble (rad, visual only)
 *  go on top. blink: true while bumps do no damage. */
export function flightPose(f) {
  const C = f.course, F = f.F, L = C.line;
  const bob = f.bobW * F.bobAmp * Math.sin((2 * Math.PI * f.time) / F.bobPeriod);
  const centre = toWorld(C, f.s, f.u, f.v + bob), foot = toWorld(C, f.s, f.u, f.v + bob - BODY.footBelow);
  const wobble = f.wobble * f.wobble * (F.wobbleDeg * Math.PI / 180) * Math.sin(2 * Math.PI * 1.6 * f.time);
  return {
    ...centre, foot, s: f.s, u: f.u, v: f.v, yaw: L.yaw || 0, lean: f.lean, pitch: f.pitch, bob, wobble,
    blink: f.time < f.safeUntil, hearts: f.health.hearts, phase: f.phase, speed: f.phase === "glide" ? null : C.speed,
  };
}

/** Design 2.4: for every obstacle whose middle is within `secs` s ahead (and not yet passed): { id, type, eta (s), ds (m), u, v (its
 *  anchor where it crosses the balloon's plane, at the time the balloon gets there), near { u, v } (its part nearest the balloon there),
 *  overlap (true = staying where she is, the balloon would bump into it) }. */
export function depthHints(f, secs = 3) {
  const C = f.course, out = [], ahead = secs * C.speed;
  for (const o of C.obstacles) {
    if (o.s0 - f.s > ahead + C.reach) break;
    const mid = (o.s0 + o.s1) / 2, ds = mid - f.s;
    if (ds > ahead || o.s1 + C.reach < f.s) continue;
    const T = Math.max(mid, f.s) / C.speed, mo = obstacleMotion(o, T);
    let near = null, best = Infinity;
    for (const sh of shapesAt(o, T)) {
      const q = capShapeClear({ a: [mid, f.u, f.v], b: [mid, f.u, f.v], r: 0 }, sh.k === "cap" ? { ...sh, a: [mid, sh.a[1], sh.a[2]], b: [mid, sh.b[1], sh.b[2]] } : { ...sh, lo: [mid, sh.lo[1], sh.lo[2]], hi: [mid, sh.hi[1], sh.hi[2]] });
      if (q.clear < best) { best = q.clear; near = { u: q.pu, v: q.pv }; }
    }
    let overlap = false;
    for (let s = Math.max(f.s, o.s0 - C.reach); s <= o.s1 + C.reach && !overlap; s += 1) {
      if (contact(balloonCaps(s, f.u, f.v), [o], s / C.speed).clear < 0) overlap = true;
    }
    out.push({ id: o.id, type: o.type, eta: Math.max(0, ds) / C.speed, ds, u: o.u + mo.du, v: o.v + mo.dv, near, overlap });
  }
  return out;
}

// ---- T156b: the flight-path guide and the hazard triangles (design 2.4; owner 2026-12-25: "hard to tell if I am above / under") ----
// The prediction holds the balloon where it is (its hit centre at f.u / f.v, no lean: a held stick-free line) and flies it straight on along
// the course line, sampling exactly where stepFlight would test it (every speed / 60 m from f.s) against each obstacle's T155 hit shapes at
// the course clock of that sample (s / speed: a turning blade or a bobbing gumball is where it will be when the balloon gets there). Every
// obstacle PART (one hit shape) the balloon would touch within GUIDE.secs is a hazard: { id, type, part (its shape index), eta (s to the first
// touch), ds (m), at [s, u, v] (the course point on the part nearest the balloon at that touch: on a capsule's axis, on a box's front face),
// local (the same point in the part's own frame: partPoint() keeps a triangle on the moving part) }. The nearest GUIDE.max are returned. The
// guide's trail runs from the balloon to the first hazard's point (or GUIDE.secs ahead); gems: the not-collected gems she would pick up on the
// way (gemCheck's rule at the gem's s), before the first touch.
export const GUIDE = {
  secs: 3,          // s ahead: the trail's length (secs x speed) and the hazard look-ahead
  max: 3,           // hazard triangles at once (the nearest)
  merge: 5,         // m: hazard points of one obstacle closer than this (u-v) are one triangle (the first touch): a windmill's hub + blade
  slowEta: 3, fastEta: 0.8, // s: the blink is slowRate at slowEta and further, fastRate at fastEta and nearer, linear between
  slowRate: 1, fastRate: 3, // blinks per second (3 = the photosensitivity cap: never faster)
};

/** Blinks per second of a hazard triangle eta s before the crash: rises as it comes closer, never above GUIDE.fastRate (3/s). */
export function blinkRate(eta, G = GUIDE) {
  const k = clamp((G.slowEta - (Number.isFinite(eta) ? eta : G.slowEta)) / (G.slowEta - G.fastEta), 0, 1);
  return Math.min(G.fastRate, G.slowRate + (G.fastRate - G.slowRate) * k);
}

// the transform shapesAt() gives part k of obstacle o at course time t: local [ds, du, dv] -> course [S + ds, U + ru, V + rv]
function partXform(o, k, t) {
  const base = o._local || (o._local = localShapes(o)), sh = base[k], mo = obstacleMotion(o, t);
  const turn = sh.k === "cap" && sh.tag === "turn";
  let U = o.u + mo.du;
  if (sh.k === "box" && (sh.tag === -1 || sh.tag === 1)) U += sh.tag * (mo.gap / 2 + sh.h[1] + OBSTACLE.give);
  return { S: o.s, U, V: o.v + mo.dv, ca: turn ? Math.cos(mo.angle) : 1, sa: turn ? Math.sin(mo.angle) : 0 };
}
/** A point fixed on part `part` of obstacle o (local: in the part's frame, flightGuide's hazard.local) at course time t: [s, u, v]. */
export function partPoint(o, part, local, t) {
  const X = partXform(o, part, t);
  return [X.S + local[0], X.U + local[1] * X.ca - local[2] * X.sa, X.V + local[1] * X.sa + local[2] * X.ca];
}
function toPartLocal(o, part, p, t) {
  const X = partXform(o, part, t), du = p[1] - X.U, dv = p[2] - X.V;
  return [p[0] - X.S, du * X.ca + dv * X.sa, -du * X.sa + dv * X.ca];
}

/** T156b: what the balloon meets if she holds her place (see GUIDE above): { len (m: the trail from the balloon's centre), hazards (nearest
 *  first, at most G.max), gems (json indices), hit (true: the trail ends at a hazard) }. */
export function flightGuide(f, G = GUIDE) {
  const C = f.course, V = C.speed, step = V / 60, s0 = f.s, u = f.u, v = f.v, ahead = G.secs * V;
  const all = [];
  let firstS = Infinity; // the balloon's s at its first touch
  for (const o of C.obstacles) {
    if (o.s0 - C.reach > s0 + ahead) break;
    if (o.s1 + C.reach < s0) continue;
    const sa = Math.max(s0, o.s0 - C.reach), sb = Math.min(o.s1 + C.reach, s0 + ahead);
    const done = new Set(), still = !o.motion || o.motion.kind === "static";
    let shapes = still ? shapesAt(o, 0) : null;
    for (let i = Math.max(0, Math.ceil((sa - s0) / step - 1e-9)); ; i++) {
      const s = s0 + i * step;
      if (s > sb + 1e-9) break;
      const t = s / V, caps = balloonCaps(s, u, v);
      if (!still) shapes = shapesAt(o, t);
      for (let k = 0; k < shapes.length; k++) {
        if (done.has(k)) continue;
        const sh = shapes[k];
        for (const bc of caps) {
          const q = capShapeClear(bc, sh);
          if (q.clear >= 0) continue;
          let at;
          if (sh.k === "cap") at = segSeg(bc.a, bc.b, sh.a, sh.b).c2;
          else at = [sh.lo[0], q.pu, q.pv];
          done.add(k);
          if (all.some((h) => h.o === o && Math.hypot(h.at[1] - at[1], h.at[2] - at[2]) < G.merge)) break; // (one triangle for one spot)
          all.push({ id: o.id, type: o.type, part: k, eta: (s - s0) / V, ds: s - s0, s, at, local: toPartLocal(o, k, at, t), o });
          if (s < firstS) firstS = s;
          break;
        }
      }
      if (done.size === shapes.length) break;
    }
  }
  all.sort((a, b) => a.eta - b.eta || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.part - b.part));
  const hazards = all.slice(0, G.max);
  const first = all[0] || null;
  const len = first ? clamp(first.at[0] - s0, 0, ahead) : ahead;
  const gems = [], G2 = f.gems, reach = f.F.gemReach, gemEnd = Math.min(s0 + ahead, firstS);
  for (let i = 0; i < G2.defs.length; i++) {
    const g = G2.defs[i];
    if (G2.collected[i] || g.s < s0 || g.s > gemEnd) continue;
    for (const bc of balloonCaps(g.s, u, v)) {
      if (capShapeClear(bc, { k: "cap", a: [g.s, g.u, g.v], b: [g.s, g.u, g.v], r: 0 }).clear <= reach) { gems.push(i); break; }
    }
  }
  return { len, hazards, gems, hit: !!first };
}

export const BOT = {
  look: 0.35,      // s ahead on the gem line the bot aims at
  gain: 1 / 0.3,   // 1/s: speed asked per metre off the aim point
  stickRate: 6,    // stick units per second (a thumb: full deflection in about 0.17 s)
};

/** The test bot: the stick that follows the gem line (all gems, collected or not; the dock at the end). memo keeps the last stick. */
export function autopilot(f, memo = {}, bot = BOT) {
  const C = f.course, V = C.speed;
  const aimS = f.s + bot.look * V, p = lineAt(C, aimS);
  const pNow = lineAt(C, f.s), pNext = lineAt(C, f.s + 1);
  const ffU = (pNext.u - pNow.u) * V, ffV = (pNext.v - pNow.v) * V; // the gem line's own slope (m/s)
  let x = (ffU + (p.u - f.u) * bot.gain) / f.F.steerMax, y = (ffV + (p.v - f.v) * bot.gain) / f.F.steerMax;
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  const last = memo.stick || { x: 0, y: 0 }, r = bot.stickRate * (memo.dt || 1 / 60);
  x = clamp(x, last.x - r, last.x + r); y = clamp(y, last.y - r, last.y + r);
  memo.stick = { x, y };
  return { x, y };
}

function lineAt(C, s) {
  const G = C.gems, dock = C.dock;
  if (dock && G.length && s > G[G.length - 1].s) {
    const g = G[G.length - 1], f = clamp((s - g.s) / Math.max(1, dock.s - g.s), 0, 1);
    return { u: g.u + ((dock.u || 0) - g.u) * f, v: g.v + ((dock.v || 0) - g.v) * f };
  }
  if (!G.length) return { u: 0, v: 0 };
  if (s <= G[0].s) {
    const sp = C.start, f = clamp((s - sp.s) / Math.max(1, G[0].s - sp.s), 0, 1);
    return { u: (sp.u || 0) + (G[0].u - (sp.u || 0)) * f, v: (sp.v || 0) + (G[0].v - (sp.v || 0)) * f };
  }
  let lo = 0, hi = G.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (G[mid].s <= s) lo = mid; else hi = mid; }
  const a = G[lo], b = G[hi], t = (s - a.s) / (b.s - a.s || 1);
  return { u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t };
}

const PAD_DEAD = 0.15;
const has = (keys, code) => !!keys && (keys instanceof Set ? keys.has(code) : Array.isArray(keys) ? keys.includes(code) : !!keys[code]);
const pressed = (b) => !!b && (typeof b === "object" ? !!b.pressed : !!b);

/** The flight's one 2D input from every source: keys (a Set / array / object of KeyboardEvent codes: WASD + arrows), stick (the touch
 *  joystick { x, y }, y > 0 = up on screen), pad ({ axes, buttons } of a Gamepad: left stick axes 0 / 1 with a 0.15 dead zone, d-pad
 *  buttons 12-15). Stick up = balloon up (never inverted). Returns { x, y } with length <= 1. */
export function flightInput({ keys = null, stick = null, pad = null } = {}) {
  let x = (has(keys, "KeyD") || has(keys, "ArrowRight") ? 1 : 0) - (has(keys, "KeyA") || has(keys, "ArrowLeft") ? 1 : 0);
  let y = (has(keys, "KeyW") || has(keys, "ArrowUp") ? 1 : 0) - (has(keys, "KeyS") || has(keys, "ArrowDown") ? 1 : 0);
  if (stick) { x += stick.x || 0; y += stick.y || 0; }
  if (pad) {
    let px = (pad.axes && pad.axes[0]) || 0, py = -((pad.axes && pad.axes[1]) || 0);
    const m = Math.hypot(px, py);
    if (m < PAD_DEAD) { px = 0; py = 0; } else { const k = (Math.min(m, 1) - PAD_DEAD) / (1 - PAD_DEAD) / m; px *= k; py *= k; }
    const b = (i) => pressed(pad.buttons && pad.buttons[i]);
    x += px + (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    y += py + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
  }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y };
}

/** Gem indices (json order) before checkpoint cp's arch (cp -1: none): for a jump straight to a checkpoint (T79 / T80 style). */
export function gemsBefore(course, cp) {
  if (!(cp >= 0) || !course.checkpoints[cp]) return [];
  const s = course.checkpoints[cp].s;
  return course.gems.filter((g) => g.s < s).map((g) => g.i).sort((a, b) => a - b);
}

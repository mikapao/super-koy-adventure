// T155: the balloon sky zone's COURSE (public/stages/candy-sky.json, kind "flight"): obstacle shapes and motions, hit tests, the course
// validator and small helpers for the renderer. Pure: no Babylon, no DOM, tested in Node (tests/balloon-flight.test.mjs).
// The flight itself (steering, hearts, gems, the end) is src/logic/balloonFlight.js. Design: team/plans/balloon-sky-zone.md.
//
// COURSE FRAME. The course line is straight (the castle stays dead ahead): it starts at line { x, y, z } and heads along `yaw`
// (0 = +z). A point is (s, u, v): s metres along the line, u metres to the right, v metres up. toWorld() maps it to x / y / z.
// Every shape below is an array [s, u, v].
//
// TIME. Obstacles move with the COURSE CLOCK t = s / speed (the balloon's own s, it flies at a constant speed). So the phase an
// obstacle is in when the balloon reaches it is always the same (also after a checkpoint restart): the gem line through a
// windmill's gap or an open chocolate gate is always right. They stand still while the balloon waits (the 3-2-1 countdown).
//
// OBSTACLES (json.obstacles[]): { id, type, group, section, s, u, v, size: {...}, motion: { kind, ... }, spin? }
//   s / u / v is the anchor; `size` is the DRAWN size (metres). The hit shapes are the drawn shapes made OBSTACLE.give m smaller.
//   type        size                                                     hit shapes (local frame, before the motion)
//   candy       { len, r, angle }   a wrapped candy, body len m end to end, angle in the u-v plane (0 = along u); the wrapper twists are
//                                   drawn past len and never hit                                   1 capsule
//   marshmallow { blocks: [[ds, du, dv, h], ...] } rounded cubes, half size h                    1 box per block
//   windmill    { blades, len, bladeR, hubR, post, postR }  a lollipop windmill: a hub, `blades` candy paddles of radius bladeR from the
//                                   hub out to len, a stick (post) straight down from the hub   hub sphere + blade capsules (turn) + post
//   gumball     { r }                                                                            1 sphere
//   cane        { len, r, axis: "u" | "v" }  a candy-cane bar along u (horizontal) or v (upright) 1 capsule
//   wall        { w, h, depth, hole: { u, v, w, h } }  a rock-candy cloud wall (w x h) with one rectangular hole (rounded drawing inside
//                                   the hole is fine: the hit hole is the full rectangle + give) 4 boxes round the hole
//   gate        { barW, h, depth, open, closed }  two chocolate bars that slide apart (gap = open m) and together (gap = closed m)
//                                                                                                2 boxes (side -1 / +1)
//   swarm       { R, n, beanLen, beanR }  n jelly beans on a ring of radius R round the anchor, lying along the ring  n capsules (turn)
//   motion      { kind: "static" }
//               { kind: "bob", amp, period, phase }            up / down: v + amp * sin(2 pi (t / period + phase))
//               { kind: "slide", axis: "u" | "v", amp, period, phase }  the same along u or v
//               { kind: "spin", rate, phase }                  the turning parts turn by phase + rate * t (rad) round the anchor (windmill)
//               { kind: "swarm", rate, phase }                 the same for a jelly-bean ring
//               { kind: "gate", period, open, move, phase }    a chocolate gate: open for `open` of the cycle, closing for `move`, closed,
//                                                              opening for `move` (smoothstep), phase = fraction of the cycle
//   `spin` (rad/s) on a candy / gumball is a visual roll about its own axis only (the hit shape does not change).
//
// HIT SHAPES. { k: "cap", a, b, r } (a sphere is a = b) and { k: "box", lo, hi } (axis-aligned in s / u / v; boxes never turn).

export const OBSTACLE = {
  give: 0.3,        // m: every obstacle hit shape is this much smaller than the drawing (a near miss never hurts)
  moveMax: 3.0,     // m/s: the fastest a bobbing / sliding / gate obstacle may move (calm)
  tipMax: 4.0,      // m/s: the fastest a windmill blade tip or a jelly bean may move
};

// The balloon's hit body (design 2.2: ~70% of what is drawn), in the BALLOON CENTRE frame (v offsets from the hit body's centre).
// Drawn (the T154 model, hubPlan.js BALLOON): basket r 1.5 x 1.1 m from the floor (the foot, 0) up, the envelope's mouth 3.4 m over the
// foot, its widest (r 4.0) at 9.4 m, the crown 13.4 m. Hit: 1. the basket + rig: a capsule r 1.05 (70% of the basket) from 1.2 m to
// 4.0 m over the foot (its bottom 0.15 m inside the basket's foot, its top in the envelope's mouth: an obstacle can never slip between
// the basket and the envelope through the ropes); 2. the envelope: the drawn envelope scaled 0.7 about its middle (8.4 m): a capsule
// r 2.8 from 7.7 m to 9.1 m (4.9 .. 11.9 m). The body spans 0.15 .. 11.9 m over the foot: its centre (the balloon's u / v) is 6.0 m over
// the foot.
export const BODY = {
  footBelow: 6.0, // m from the hit body's centre down to the basket's floor (the model's origin)
  caps: [
    { part: "basket", a: -4.8, b: -2.0, r: 1.05 },
    { part: "envelope", a: 1.7, b: 3.1, r: 2.8 },
  ],
  halfW: 2.8,     // hit half width (the envelope capsule)
  halfUp: 5.9,    // hit reach over the centre
  halfDown: 5.85, // hit reach under the centre
  drawn: { halfW: 4.0, up: 7.4, down: 6.0 }, // the drawing round the same centre (8 m wide, crown 7.4 m up, the basket's floor 6 m down)
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const frac = (x) => x - Math.floor(x);

// ---------------------------------------------------------------- the course line ----------------------------------------------------------------

/** World position of the course point (s, u, v): { x, y, z }. course = prepareCourse(json) or the json (line { x, y, z, yaw }). */
export function toWorld(course, s, u, v) {
  const L = (course.flight && course.flight.line) || course.line || { x: 0, y: 0, z: 0, yaw: 0 };
  const fx = Math.sin(L.yaw || 0), fz = Math.cos(L.yaw || 0); // forward; right = (fz, -fx)
  return { x: L.x + s * fx + u * fz, y: L.y + v, z: L.z + s * fz - u * fx };
}

// ---------------------------------------------------------------- the balloon's shapes ----------------------------------------------------------------

/** The balloon's hit capsules at (s, u, v) (the centre), leaning `lean` rad (> 0: the top tilts to +u), scaled `scale` about the centre
 *  (1 = the real hit body, 1.6 = the validator's "gap >= 1.6x" body). Every capsule lies at the one s. */
export function balloonCaps(s, u, v, lean = 0, scale = 1) {
  const sn = Math.sin(lean), cs = Math.cos(lean);
  return BODY.caps.map((c) => ({
    part: c.part, r: c.r * scale,
    a: [s, u + c.a * scale * sn, v + c.a * scale * cs],
    b: [s, u + c.b * scale * sn, v + c.b * scale * cs],
  }));
}

// ---------------------------------------------------------------- obstacle shapes ----------------------------------------------------------------

const cap = (a, b, r, tag) => ({ k: "cap", a, b, r: Math.max(0.1, r), tag });
const box = (c, h, tag) => ({ k: "box", c, h: h.map((x) => Math.max(0.05, x)), tag });

/** The local hit shapes of an obstacle (anchor at 0, before its motion). tag: "fix" | "turn" | -1 | 1 (a gate's bar side). */
export function localShapes(o) {
  const z = o.size || {}, g = OBSTACLE.give;
  switch (o.type) {
    case "candy": {
      const hl = Math.max(0, z.len / 2 - z.r), a = z.angle || 0, du = Math.cos(a) * hl, dv = Math.sin(a) * hl;
      return [cap([0, -du, -dv], [0, du, dv], z.r - g, "fix")];
    }
    case "marshmallow":
      return (z.blocks || []).map(([ds, du, dv, h]) => box([ds, du, dv], [h - g, h - g, h - g], "fix"));
    case "windmill": {
      const out = [cap([0, 0, 0], [0, 0, 0], z.hubR - g, "fix")];
      if (z.post > 0) out.push(cap([0, 0, 0], [0, 0, -z.post], z.postR - g, "fix"));
      for (let i = 0; i < z.blades; i++) {
        const a = (TAU * i) / z.blades, r0 = z.hubR * 0.5, r1 = z.len - z.bladeR;
        out.push(cap([0, Math.cos(a) * r0, Math.sin(a) * r0], [0, Math.cos(a) * r1, Math.sin(a) * r1], z.bladeR - g, "turn"));
      }
      return out;
    }
    case "gumball":
      return [cap([0, 0, 0], [0, 0, 0], z.r - g, "fix")];
    case "cane": {
      const hl = Math.max(0, z.len / 2 - z.r);
      return [z.axis === "v" ? cap([0, 0, -hl], [0, 0, hl], z.r - g, "fix") : cap([0, -hl, 0], [0, hl, 0], z.r - g, "fix")];
    }
    case "wall": {
      const H = z.hole, hd = z.depth / 2 - g, W2 = z.w / 2, H2 = z.h / 2;
      const hu0 = H.u - H.w / 2 - g, hu1 = H.u + H.w / 2 + g, hv0 = H.v - H.h / 2 - g, hv1 = H.v + H.h / 2 + g; // the hit hole (bigger)
      const b = (u0, u1, v0, v1) => box([0, (u0 + u1) / 2, (v0 + v1) / 2], [hd, (u1 - u0) / 2, (v1 - v0) / 2], "fix");
      return [b(-W2, hu0, -H2, H2), b(hu1, W2, -H2, H2), b(hu0, hu1, hv1, H2), b(hu0, hu1, -H2, hv0)];
    }
    case "gate": {
      const hd = z.depth / 2 - g, hh = z.h / 2 - g, hw = z.barW / 2 - g;
      return [-1, 1].map((side) => box([0, 0, 0], [hd, hw, hh], side)); // placed by the motion (gateGap)
    }
    case "swarm": {
      const out = [], hl = Math.max(0, z.beanLen / 2 - z.beanR);
      for (let i = 0; i < z.n; i++) {
        const a = (TAU * i) / z.n, cu = Math.cos(a) * z.R, cv = Math.sin(a) * z.R, tu = -Math.sin(a) * hl, tv = Math.cos(a) * hl;
        out.push(cap([0, cu - tu, cv - tv], [0, cu + tu, cv + tv], z.beanR - g, "turn"));
      }
      return out;
    }
    default:
      throw new Error(`balloonCourse: unknown obstacle type "${o.type}"`);
  }
}

// ---------------------------------------------------------------- motions ----------------------------------------------------------------

/** The gate's open amount 0 (closed) .. 1 (open) at course time t. */
export function gateOpen(m, t) {
  const u = frac(t / m.period + (m.phase || 0)), o = m.open, mv = m.move;
  if (u < o) return 1;
  if (u < o + mv) return 1 - smooth((u - o) / mv);
  if (u < 1 - mv) return 0;
  return smooth((u - (1 - mv)) / mv);
}

/** Where an obstacle's motion has it at course time t: { du, dv, angle (rad, the turning parts), open (gate 0..1), gap (gate m) }. */
export function obstacleMotion(o, t) {
  const m = o.motion || { kind: "static" }, out = { du: 0, dv: 0, angle: 0, open: 1, gap: 0 };
  switch (m.kind) {
    case "bob": out.dv = m.amp * Math.sin(TAU * (t / m.period + (m.phase || 0))); break;
    case "slide": { const d = m.amp * Math.sin(TAU * (t / m.period + (m.phase || 0))); if (m.axis === "v") out.dv = d; else out.du = d; break; }
    case "spin": case "swarm": out.angle = (m.phase || 0) + m.rate * t; break;
    case "gate": out.open = gateOpen(m, t); break;
    default: break;
  }
  if (o.type === "gate") out.gap = o.size.closed + (o.size.open - o.size.closed) * out.open;
  return out;
}

/** The fastest any part of the obstacle moves (m/s): for the validator's "moving obstacles move slowly". */
export function motionSpeed(o) {
  const m = o.motion || { kind: "static" }, z = o.size || {};
  switch (m.kind) {
    case "bob": case "slide": return (TAU * m.amp) / m.period;
    case "spin": return Math.abs(m.rate) * (o.type === "swarm" ? z.R + z.beanLen / 2 : z.len);
    case "swarm": return Math.abs(m.rate) * (z.R + z.beanLen / 2);
    case "gate": return (((z.open - z.closed) / 2) / (m.move * m.period)) * 1.5; // a smoothstep's top speed is 1.5x its average
    default: return 0;
  }
}

/** The obstacle's hit shapes at course time t, in the course frame. */
export function shapesAt(o, t) {
  const base = o._local || (o._local = localShapes(o));
  const mo = obstacleMotion(o, t), ca = Math.cos(mo.angle), sa = Math.sin(mo.angle);
  const S = o.s, U = o.u + mo.du, V = o.v + mo.dv;
  const turn = (p) => [S + p[0], U + p[1] * ca - p[2] * sa, V + p[1] * sa + p[2] * ca];
  const move = (p) => [S + p[0], U + p[1], V + p[2]];
  return base.map((sh) => {
    if (sh.k === "cap") { const f = sh.tag === "turn" ? turn : move; return { k: "cap", a: f(sh.a), b: f(sh.b), r: sh.r }; }
    let c = move(sh.c);
    if (sh.tag === -1 || sh.tag === 1) c = [c[0], c[1] + sh.tag * (mo.gap / 2 + sh.h[1] + OBSTACLE.give), c[2]]; // a gate bar: its inner edge (hit) at gap / 2 + give
    return { k: "box", lo: [c[0] - sh.h[0], c[1] - sh.h[1], c[2] - sh.h[2]], hi: [c[0] + sh.h[0], c[1] + sh.h[1], c[2] + sh.h[2]] };
  });
}

/** The obstacle's reach along s (hit shapes, any time): { s0, s1 }. */
export function obstacleSpan(o) {
  const base = o._local || (o._local = localShapes(o));
  let s0 = Infinity, s1 = -Infinity;
  for (const sh of base) {
    if (sh.k === "cap") { s0 = Math.min(s0, sh.a[0] - sh.r, sh.b[0] - sh.r); s1 = Math.max(s1, sh.a[0] + sh.r, sh.b[0] + sh.r); }
    else { s0 = Math.min(s0, sh.c[0] - sh.h[0]); s1 = Math.max(s1, sh.c[0] + sh.h[0]); }
  }
  return { s0: o.s + s0, s1: o.s + s1 };
}

// ---------------------------------------------------------------- distances ----------------------------------------------------------------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Closest points of the segments p1-q1 and p2-q2 (Ericson): { d, c1, c2 }. */
export function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), EPS = 1e-12;
  let s, t;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = dot(d1, r);
    if (e <= EPS) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > EPS ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const c1 = lerp3(p1, q1, s), c2 = lerp3(p2, q2, t);
  return { d: Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]), c1, c2 };
}

const ptRect = (u, v, lo, hi) => Math.hypot(Math.max(lo[1] - u, 0, u - hi[1]), Math.max(lo[2] - v, 0, v - hi[2]));
const ptSeg2 = (pu, pv, a, b) => { // (u, v) of a point to the 2D segment a-b (arrays [_, u, v])
  const du = b[1] - a[1], dv = b[2] - a[2], L = du * du + dv * dv, t = L > 0 ? clamp(((pu - a[1]) * du + (pv - a[2]) * dv) / L, 0, 1) : 0;
  return Math.hypot(pu - a[1] - du * t, pv - a[2] - dv * t);
};
// The 2D distance (u, v) between the segment a-b and the rectangle lo..hi (0 if they touch).
function segRect2(a, b, lo, hi) {
  let t0 = 0, t1 = 1; // Liang-Barsky: does the segment cross the rectangle?
  const p0 = [a[1], a[2]], d = [b[1] - a[1], b[2] - a[2]], L = [lo[1], lo[2]], H = [hi[1], hi[2]];
  let inside = true;
  for (let i = 0; i < 2 && inside; i++) {
    if (Math.abs(d[i]) < 1e-12) { if (p0[i] < L[i] || p0[i] > H[i]) inside = false; }
    else {
      let ta = (L[i] - p0[i]) / d[i], tb = (H[i] - p0[i]) / d[i];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) inside = false;
    }
  }
  if (inside) return 0;
  let best = Math.min(ptRect(a[1], a[2], lo, hi), ptRect(b[1], b[2], lo, hi));
  for (const cu of [lo[1], hi[1]]) for (const cv of [lo[2], hi[2]]) best = Math.min(best, ptSeg2(cu, cv, a, b));
  return best;
}

/** Clearance (m, < 0 = touching) between one balloon capsule (it lies at one s) and one course-frame hit shape, and the obstacle point
 *  nearest to it in the u-v plane: { clear, pu, pv }. */
export function capShapeClear(bc, sh) {
  if (sh.k === "cap") {
    const q = segSeg(bc.a, bc.b, sh.a, sh.b);
    return { clear: q.d - bc.r - sh.r, pu: q.c2[1], pv: q.c2[2] };
  }
  const s = bc.a[0], ds = Math.max(sh.lo[0] - s, 0, s - sh.hi[0]), d2 = segRect2(bc.a, bc.b, sh.lo, sh.hi);
  const mu = (bc.a[1] + bc.b[1]) / 2, mv = (bc.a[2] + bc.b[2]) / 2;
  return { clear: Math.hypot(ds, d2) - bc.r, pu: clamp(mu, sh.lo[1], sh.hi[1]), pv: clamp(mv, sh.lo[2], sh.hi[2]), box: sh };
}

/** The smallest clearance between the balloon capsules `caps` and the obstacles of `list` at course time t:
 *  { clear (m, Infinity if none near), obstacle (the nearest), pu, pv (the nearest obstacle point, u-v), cu, cv (that shape's centre) }. */
export function contact(caps, list, t) {
  let best = { clear: Infinity, obstacle: null, pu: 0, pv: 0, cu: 0, cv: 0 };
  for (const o of list) {
    for (const sh of shapesAt(o, t)) {
      for (const bc of caps) {
        const q = capShapeClear(bc, sh);
        if (q.clear < best.clear) {
          const cu = sh.k === "cap" ? (sh.a[1] + sh.b[1]) / 2 : (sh.lo[1] + sh.hi[1]) / 2, cv = sh.k === "cap" ? (sh.a[2] + sh.b[2]) / 2 : (sh.lo[2] + sh.hi[2]) / 2;
          best = { clear: q.clear, obstacle: o, pu: q.pu, pv: q.pv, cu, cv };
        }
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- the course ----------------------------------------------------------------

export const COURSE_DEFAULTS = {
  speed: 10,                              // m/s forward
  window: { halfW: 14, halfH: 12.5, soft: 3 }, // the balloon centre's box round the line (28 x 25 m) and its soft cloud-wall band
};

/** A ready course from the stage json: { json, speed, window, line, look, sections, checkpoints, obstacles (sorted by s0, with s0 / s1),
 *  gems (sorted by s, with their json index `i`), start, end, dock, castle, decor, reach (m: how far in s a balloon capsule reaches) }. */
export function prepareCourse(json) {
  const F = json.flight || {};
  const speed = F.speed || COURSE_DEFAULTS.speed;
  const window = { ...COURSE_DEFAULTS.window, ...(F.window || {}) };
  const obstacles = (json.obstacles || []).map((o) => {
    const c = { ...o, size: { ...o.size }, motion: { ...(o.motion || { kind: "static" }) } };
    const sp = obstacleSpan(c);
    c.s0 = sp.s0; c.s1 = sp.s1;
    return c;
  }).sort((a, b) => a.s0 - b.s0);
  const gems = (json.gems || []).map((g, i) => ({ ...g, i })).sort((a, b) => a.s - b.s);
  return {
    json, speed, window,
    flight: F, line: F.line || { x: 0, y: 0, z: 0, yaw: 0 }, hearts: F.hearts || 3,
    look: json.look || {}, sections: json.sections || [], checkpoints: json.checkpoints || [],
    obstacles, gems, start: json.start || { s: 0, u: 0, v: 0 }, end: json.end, dock: json.dock, castle: json.castle, decor: json.decor || {},
    reach: BODY.caps.reduce((m, c) => Math.max(m, c.r), 0) * 1.6 + 0.5,
  };
}

/** The obstacles whose s span comes within `margin` m of s (the ones a balloon at s can touch). */
export function obstaclesNear(course, s, margin = course.reach) {
  const out = [];
  for (const o of course.obstacles) {
    if (o.s0 - margin > s) break;
    if (o.s1 + margin >= s) out.push(o);
  }
  return out;
}

/** The course clock (s) at course distance s. */
export const courseTime = (course, s) => s / course.speed;

/** The section the course point s is in (or null). */
export function sectionAt(course, s) {
  for (const sec of course.sections) if (s >= sec.s0 && s < sec.s1) return sec;
  const last = course.sections[course.sections.length - 1];
  return last && s >= last.s1 ? last : null;
}

/** The gem line: the (u, v) the gems show at course distance s (linear between gems; before the first / after the last: that gem). */
export function gemLineAt(course, s) {
  const G = course.gems;
  if (!G.length) return { u: 0, v: 0 };
  if (s <= G[0].s) return { u: G[0].u, v: G[0].v };
  const n = G.length - 1;
  if (s >= G[n].s) return { u: G[n].u, v: G[n].v };
  let lo = 0, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (G[m].s <= s) lo = m; else hi = m; }
  const a = G[lo], b = G[hi], f = (s - a.s) / (b.s - a.s || 1);
  return { u: a.u + (b.u - a.u) * f, v: a.v + (b.v - a.v) * f };
}

/** The castle as the renderer should draw it from the balloon at s: real place when nearer than castle.far, else at castle.far along the
 *  same line of sight, scaled by sqrt(far / real) (so it is readable from the start and grows all the way): { x, y, z, scale, dist }. */
export function castleView(course, s) {
  const C = course.castle;
  if (!C) return null;
  const real = Math.max(1, C.s - s), far = C.far || 500;
  if (real <= far) return { ...toWorld(course, C.s, C.u, C.v), scale: 1, dist: real };
  const k = far / real;
  return { ...toWorld(course, s + far, C.u * k, C.v * k), scale: Math.sqrt(k), dist: real };
}

// ---------------------------------------------------------------- the validator ----------------------------------------------------------------

export const RULES = {
  gapScale: 1.6,     // the gem line clears every obstacle with the balloon's hit body scaled 1.6x (gaps >= 1.6x the hit size, both ways)
  sampleStep: 0.5,   // m between the gem-line samples
  visibleSecs: 4,    // every obstacle visible at least this long before the balloon reaches it
  oppositeSecs: 1.5, // never two big moves in opposite directions within this many seconds
  bigMove: 6,        // m: a "big" move of the gem line
  holdStep: 0.5,     // m: a gem-to-gem step shorter than this is a hold
  reachShare: 0.6,   // the gem line never asks for more than this share of the full stick speed
  gateOpenMin: 0.6,  // a chocolate gate is open at least this share of its cycle
  decorClear: 4,     // m: a decoration cloud / smoke wisp stays this far outside the balloon's reach box
  endCalm: 10,       // m: no obstacle within this of the glide start or after it
};

/** Checks a course (prepareCourse(json)) against the design's fairness rules. Returns { ok, errors: [{ rule, msg }] }.
 *  steerMax = the balloon's full-stick speed (balloonFlight.js FLIGHT.steerMax). */
export function validateCourse(course, { steerMax = 8, rules = RULES } = {}) {
  const errors = [], err = (rule, msg) => errors.push({ rule, msg });
  const W = course.window, G = course.gems, V = course.speed;
  const limU = W.halfW - W.soft, limV = W.halfH - W.soft;

  // the draw distance and every spawn point (start, checkpoint restarts): each obstacle visible >= visibleSecs before it is reached
  const draw = course.look.drawDistance || 0;
  if (draw < rules.visibleSecs * V) err("visible", `draw distance ${draw} m < ${rules.visibleSecs} s x ${V} m/s`);
  const spawns = [course.start.s, ...course.checkpoints.map((c) => c.restart.s)].sort((a, b) => a - b);
  for (const o of course.obstacles) {
    let sp = -Infinity;
    for (const x of spawns) if (x <= o.s0) sp = x;
    if (o.s0 - sp < rules.visibleSecs * V) err("visible", `${o.id} starts ${(o.s0 - sp).toFixed(1)} m after a spawn point (needs ${rules.visibleSecs * V} m)`);
  }

  // slow motions; boxes never turn; gates open long and wide enough
  for (const o of course.obstacles) {
    const m = o.motion || { kind: "static" }, sp = motionSpeed(o);
    const lim = m.kind === "spin" || m.kind === "swarm" ? OBSTACLE.tipMax : OBSTACLE.moveMax;
    if (sp > lim + 1e-9) err("slow", `${o.id} moves ${sp.toFixed(2)} m/s (max ${lim})`);
    if ((m.kind === "spin" || m.kind === "swarm") && localShapes(o).some((sh) => sh.k === "box")) err("shape", `${o.id}: a box cannot turn`);
    if (o.type === "gate") {
      if (m.kind !== "gate") err("gate", `${o.id}: a gate needs a gate motion`);
      else {
        if (m.open < rules.gateOpenMin) err("gate", `${o.id} open ${m.open} of the cycle (min ${rules.gateOpenMin})`);
        const needW = 2 * BODY.halfW * rules.gapScale;
        if (o.size.open + 2 * OBSTACLE.give < needW) err("gate", `${o.id} open gap ${o.size.open} m < ${needW.toFixed(1)} m`);
      }
    }
  }

  // the gem line: inside the window's calm part, reachable, no zig-zag, and clear of everything with the 1.6x body
  if (G.length < 2) err("gems", "fewer than 2 gems");
  for (const g of G) if (Math.abs(g.u) > limU + 1e-9 || Math.abs(g.v) > limV + 1e-9) err("window", `gem ${g.i} at (${g.u}, ${g.v}) is outside the window's calm part`);
  const steps = [];
  for (let k = 1; k < G.length; k++) {
    const a = G[k - 1], b = G[k], dt = (b.s - a.s) / V, du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv);
    if (!(b.s > a.s)) { err("gems", `gems ${a.i} and ${b.i} share s ${a.s}`); continue; }
    if (d / dt > rules.reachShare * steerMax + 1e-9) err("reach", `gems ${a.i} -> ${b.i}: ${(d / dt).toFixed(2)} m/s sideways (max ${(rules.reachShare * steerMax).toFixed(1)})`);
    steps.push({ t0: a.s / V, t1: b.s / V, du, dv, d });
  }
  const moves = []; // runs of non-hold steps going the same way
  for (const st of steps) {
    if (st.d < rules.holdStep) continue;
    const last = moves[moves.length - 1];
    if (last && Math.abs(last.t1 - st.t0) < 1e-9 && last.du * st.du + last.dv * st.dv > 0) { last.du += st.du; last.dv += st.dv; last.t1 = st.t1; }
    else moves.push({ t0: st.t0, t1: st.t1, du: st.du, dv: st.dv });
  }
  for (let k = 1; k < moves.length; k++) {
    const A = moves[k - 1], B = moves[k];
    const big = Math.hypot(A.du, A.dv) >= rules.bigMove && Math.hypot(B.du, B.dv) >= rules.bigMove;
    if (big && A.du * B.du + A.dv * B.dv < 0 && B.t0 - A.t1 < rules.oppositeSecs - 1e-9)
      err("opposite", `opposite big moves ${(B.t0 - A.t1).toFixed(2)} s apart at t ${A.t1.toFixed(1)} s (s ${(A.t1 * V).toFixed(0)})`);
  }
  if (G.length >= 2) {
    const first = G[0].s, last = G[G.length - 1].s;
    for (const o of course.obstacles) if (o.s0 - course.reach < first || o.s1 + course.reach > last) err("gems", `${o.id} is not covered by the gem line`);
    for (let s = first; s <= last + 1e-9; s += rules.sampleStep) {
      const near = obstaclesNear(course, s);
      if (!near.length) continue;
      const p = gemLineAt(course, s), c = contact(balloonCaps(s, p.u, p.v, 0, rules.gapScale), near, s / V);
      if (c.clear < 0) { err("gap", `the gem line at s ${s.toFixed(1)} (${p.u.toFixed(1)}, ${p.v.toFixed(1)}) is ${(-c.clear).toFixed(2)} m into ${c.obstacle.id} with the ${rules.gapScale}x body`); s += 5; }
    }
  }

  // decorations never in front of an obstacle: outside the balloon's reach box (+ decorClear)
  const boxU = W.halfW + BODY.drawn.halfW + rules.decorClear, boxV0 = -W.halfH - BODY.drawn.down - rules.decorClear, boxV1 = W.halfH + BODY.drawn.up + rules.decorClear;
  for (const [kind, list] of Object.entries(course.decor || {})) {
    if (!Array.isArray(list)) continue;
    list.forEach((d, i) => {
      if (!Number.isFinite(d.u) || !Number.isFinite(d.v)) return;
      const r = d.r || 0, inU = Math.abs(d.u) - r < boxU, inV = d.v + r > boxV0 && d.v - r < boxV1;
      if (inU && inV) err("decor", `${kind}[${i}] at (${d.u}, ${d.v}) r ${r} is inside the flight box`);
    });
  }

  // the end: a calm stretch, the dock after the glide start
  if (!course.end || !(course.end.stopS > course.end.glideS)) err("end", "end { glideS, stopS } missing or stopS <= glideS");
  else {
    for (const o of course.obstacles) if (o.s1 > course.end.glideS - rules.endCalm) err("end", `${o.id} reaches into the calm last stretch`);
    const last = course.checkpoints[course.checkpoints.length - 1];
    if (last && last.s >= course.end.glideS) err("end", "a checkpoint after the glide start");
  }
  return { ok: errors.length === 0, errors };
}

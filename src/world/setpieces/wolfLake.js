// T127: the Snow Mountain summit, a round frozen lake for the Ice Wolf Guardian trial (rules: logic/wolfBoss.js, T125). Pure: no Babylon, no DOM.
//
// wolfLake(params, cursor) is a v2 set piece (setpieces/index.js SETPIECES_V2.wolfLake):
//   * the walkable summit: ONE wide straight ribbon (a square plateau, `plateau` m each side of the centre line, 2 x plateau long) starting at the
//     cursor. The lake disc lies in its middle; the ribbon is drawn as snow (the snow theme trail) and decorSnowPlan.js lays the round ice, the
//     snow bank ring, rocks and pines on it (it reads the ribbon's `summit` field). The ribbon's closed edges keep her on the plateau anyway.
//   * the bank: a ring of invisible collider oboxes (barrier + wall: not drawn, not ground) round the lake from r to r + bankW, `bankH` m tall
//     (higher than a jump), with two openings: the arrival (the cursor side) and the far exit (the goal pad side).
//   * the rail runs straight through the middle; the exit cursor is the far edge of the plateau (the goal pad and the gate follow).
//   The frame is turned to the nearest 45 degrees (heading), so the mirror steps of the fight (absolute: step s = heading s x 45 degrees) stay
//   whole steps in the lake's own frame. Put a bend before it that ends on a multiple of 45 degrees (snow.json does), else the ribbon starts with a
//   small kink.
//   Output: the usual piece fields plus `wolfLake` = { x, y, z (lake centre, ice top), yaw (the frame's heading), r, plateau, bank: { r0, r1, h },
//   gaps: [{ heading, half }] (world headings of the two openings), seal: [obox] (one collider across each opening, NOT in `pieces`: the fight
//   wiring adds them while the fight runs), entry / exit: { x, z } (the middle of each opening at the lake edge) }. assemble.js collects it.
//   params: radius (18), plateau (22), bankW (1.6), bankH (3.2), segs (40), gap (half width of each opening, 4.2), width (exit width, 7).
//
// wolfArenaLayout(lake, spec) turns the stage file's `wolfArena` entry (lake-local metres: x = right of the arrival direction, z = forward, toward
// the far side; headings and mirror steps in the same frame) into the T125 fight `def` in world coordinates, plus what the visuals need.
import { clamp, num, round } from "./util.js";
import { createTracer, frame2 } from "./path.js";

export const LAKE = { r: 18, plateau: 22, bankW: 1.6, bankH: 3.2, segs: 40, gap: 4.2, exitW: 7 };
const Q = Math.PI / 4;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Nearest multiple of 45 degrees (radians). */
export const snap45 = (yaw) => Math.round((yaw || 0) / Q) * Q;

export function wolfLake(params, cursor) {
  const R = clamp(num(params.radius, LAKE.r), 8, 30);
  const P = Math.max(R + 3, num(params.plateau, LAKE.plateau));
  const bankW = clamp(num(params.bankW, LAKE.bankW), 0.5, 4), bankH = clamp(num(params.bankH, LAKE.bankH), 1.8, 6);
  const segs = clamp(Math.round(num(params.segs, LAKE.segs)), 12, 96);
  const gap = clamp(num(params.gap, LAKE.gap), 2, R * 0.6);
  const exitW = clamp(num(params.width, LAKE.exitW), 2, 2 * P);
  const yaw = round(snap45(cursor.yaw));
  const start = { x: cursor.x, y: cursor.y, z: cursor.z, yaw };
  const F = frame2(start);
  const T = createTracer(start).line(2 * P);
  const c = F.point(P), y = F.y;
  const gaps = [{ heading: round(wrap(yaw + Math.PI)), half: gap }, { heading: round(wrap(yaw)), half: gap }];
  const summit = { x: c.x, y, z: c.z, yaw, r: R, plateau: P, bankW, gaps };
  const ribbon = T.ribbon(2 * P, {}, { summit });
  // the bank colliders: a ring of short oboxes, each tangent to the circle, the openings left out
  const Fc = frame2({ x: c.x, y, z: c.z, yaw });
  const rm = R + bankW / 2, len = (2 * Math.PI * rm) / segs * 1.08, pieces = [];
  const inGap = (h) => gaps.some((g) => Math.abs(wrap(h - g.heading)) * rm < g.half + len / 2);
  for (let i = 0; i < segs; i++) {
    const a = (i + 0.5) * (2 * Math.PI / segs), h = wrap(yaw + a); // world heading from the centre
    if (inGap(h)) continue;
    const p = Fc.point(Math.cos(a) * rm, Math.sin(a) * rm);
    pieces.push({ type: "obox", barrier: true, wall: true, summitBank: true, x: p.x, y: round(y + bankH / 2 - 0.5), z: p.z, w: round(bankW), h: round(bankH + 0.5), d: round(len), yaw: round(h + Math.PI / 2) });
  }
  // one blocker across each opening (for the fight wiring; not in `pieces`)
  const seal = gaps.map((g) => {
    const p = { x: round(c.x + Math.sin(g.heading) * rm), z: round(c.z + Math.cos(g.heading) * rm) };
    return { type: "obox", barrier: true, wall: true, summitSeal: true, x: p.x, y: round(y + bankH / 2 - 0.5), z: p.z, w: round(bankW), h: round(bankH + 0.5), d: round(2 * g.half + len), yaw: round(g.heading + Math.PI / 2) };
  });
  const edge = (g) => ({ x: round(c.x + Math.sin(g.heading) * R), z: round(c.z + Math.cos(g.heading) * R) });
  const wolfLakeDef = { x: c.x, y, z: c.z, yaw, r: R, plateau: P, bank: { r0: R, r1: round(R + bankW), h: bankH }, gaps, seal, entry: edge(gaps[0]), exit: edge(gaps[1]) };
  return { path: [ribbon], pieces, rail: T.rail(), wolfLake: wolfLakeDef, exit: T.exit(exitW) };
}

// ---- the fight layout ----
const pt = (v, d = [0, 0]) => (Array.isArray(v) ? { x: num(v[0], d[0]), z: num(v[1], d[1]) } : v && typeof v === "object" ? { x: num(v.x, d[0]), z: num(v.z, d[1]) } : { x: d[0], z: d[1] });

/** The default fight layout (lake-local; T125's test layout with the mirror puzzles turned 45 degrees (heading + 45, every step + 1), so the moonstone stands on the
 * south-west edge, beside the arrival opening instead of in it). */
export const WOLF_ARENA_DEFAULT = {
  wolfHome: { x: 0, z: 12 },
  pillars: { ring: 7, count: 6, r: 1.2, start: 0 },
  moon: { x: -12.02, z: -12.02, dir: 45 },
  mirrors1: [{ x: -5.66, z: -5.66, step: 1 }, { x: 1.41, z: -12.73, step: 7 }, { x: -5.66, z: 5.66, step: 4 }],
  mirrors2: [{ x: -5.66, z: -5.66, step: 1 }, { x: -12.73, z: 1.41, step: 3 }, { x: -4.24, z: 9.9, step: 5 }, { x: 0, z: -5.66, step: 6 }],
  wolfSpot1: { x: 11.31, z: -2.83 },
  wolfSpot2: { x: 4.24, z: 9.9 },
  sky: { ahead: 240, up: 105, r: 26 },
};

/**
 * @param {{x:number,y:number,z:number,yaw:number,r:number}} lake the assembled stage's `wolfLake`
 * @param {object} [spec] the stage file's `wolfArena` entry (lake-local; missing fields fall back to WOLF_ARENA_DEFAULT)
 * @returns {{lake:object, groundY:number, fwd:{x:number,z:number}, right:{x:number,z:number}, stepOffset:number, toWorld:Function, headingToWorld:Function,
 *   def:object, pillars:Array<object>, moonSky:{x:number,y:number,z:number,r:number}, trigger:{x:number,z:number,dx:number,dz:number}}}
 */
export function wolfArenaLayout(lake, spec = {}) {
  const S = { ...WOLF_ARENA_DEFAULT, ...(spec || {}) };
  const yaw = snap45(lake.yaw), stepOffset = Math.round(yaw / Q);
  const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) }, right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const toWorld = (p) => { const q = pt(p); return { x: round(lake.x + right.x * q.x + fwd.x * q.z), z: round(lake.z + right.z * q.x + fwd.z * q.z) }; };
  const headingToWorld = (h) => wrap(h + yaw);
  const R = num(lake.r, LAKE.r);
  const pr = S.pillars || {};
  let pillarsLocal;
  if (Array.isArray(pr)) pillarsLocal = pr.map((p) => ({ ...pt(p), r: num(p.r, 1.2) }));
  else {
    const n = clamp(Math.round(num(pr.count, 6)), 0, 12), ring = num(pr.ring, 7), start = (num(pr.start, 0) * Math.PI) / 180;
    pillarsLocal = Array.from({ length: n }, (_, i) => { const a = start + (i * 2 * Math.PI) / n; return { x: round(Math.cos(a) * ring), z: round(Math.sin(a) * ring), r: num(pr.r, 1.2) }; });
  }
  const mirrors = (list) => (list || []).map((m) => ({ ...toWorld(m), step: (((num(m.step, 0) + stepOffset) % 8) + 8) % 8 }));
  const moonL = pt(S.moon, [0, -(R - 1)]);
  const moonDir = (num(S.moon && S.moon.dir, 0) * Math.PI) / 180;
  const def = {
    arena: { x: lake.x, z: lake.z, r: R },
    groundY: lake.y,
    wolfHome: toWorld(S.wolfHome),
    pillars: pillarsLocal.map((p) => ({ ...toWorld(p), r: p.r })),
    moon: { ...toWorld(moonL), dir: round(headingToWorld(moonDir)) },
    mirrors1: mirrors(S.mirrors1),
    mirrors2: mirrors(S.mirrors2),
    wolfSpot1: toWorld(S.wolfSpot1),
    wolfSpot2: toWorld(S.wolfSpot2),
  };
  const sky = { ...WOLF_ARENA_DEFAULT.sky, ...(S.sky || {}) };
  const ent = lake.entry || toWorld({ x: 0, z: -R });
  return {
    lake, groundY: lake.y, fwd, right, stepOffset, toWorld, headingToWorld, def,
    pillars: def.pillars,
    moonSky: { x: round(lake.x + fwd.x * sky.ahead), y: round(lake.y + sky.up), z: round(lake.z + fwd.z * sky.ahead), r: sky.r },
    trigger: { x: ent.x, z: ent.z, dx: fwd.x, dz: fwd.z }, // the arrival opening at the lake edge, facing in (crossing it = on the ice)
  };
}

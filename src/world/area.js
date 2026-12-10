// T81: area stages (the snow village, `"kind": "area"`). Pure: no Babylon, no DOM, testable in Node.
// assembleArea(json) turns the declarative `area` block of a stage file into the stage shape the game already uses
// ({ pieces, rail, spawn, killY, checkpoints, goal: null, ... }) plus `npcSpots`, `buildings` and `areaBounds`.
//
// Angles in the file are degrees; 0 = north (+z), 90 = east (+x), 180 = south: a point at (angle, dist) is
// (dist * sin a, dist * cos a). A building's `yaw` (radians, like Babylon rotation.y) faces along (sin yaw, cos yaw).
// Collision stays simple: one walkable ground disc, one obox per building / rail / prop, and NO ring of wall boxes.
// The edge of the village is a pure clamp (clampToArea): the centre of her feet stays inside the circle, the bridge
// corridor and the landing, each shrunk by her radius, so she cannot leak out anywhere.
//
// The spine rail (bridge start -> gate gap -> plaza centre -> hall door) is not a route: it only lets the rail-based
// systems (respawn facing, animals, dev jumps) work unchanged.
import { hallColliders } from "./village/hallGeo.js"; // T85: the hall's collision boxes come from its model (pure)
import { deckY } from "./village/bridgeGeo.js"; // T89: the arch of the bridge deck (pure)
import { areaPaths } from "./village/propsGeo.js"; // T94: the mounds keep off the painted paths (pure)
import { CAVE_T } from "./village/terrainGeo.js"; // T107: where the cave mouth stands (north of the gate)
const DEG = Math.PI / 180;
const BUILDING_CLEARANCE = 3.0;
const PROP_CLEARANCE = 1.5;
const WALKWAY = 3.0; // T88: small props with a collider (lamps, signpost, snowmen) keep this much walkway to buildings, plaza props and NPC spots
const SMALL_PROP = { lamp: { r: 0.3, h: 2.6 }, signpost: { r: 0.3, h: 2.4 }, snowman: { r: 0.5, h: 1.9 }, handcart: { r: 0.85, h: 1.1 } }; // T90: handcart // collider cylinders
const MOUND_WALKWAY = 2.5; // T94: snow mounds keep this much walkway to buildings, props and other mounds
const MOUND_PATH = 1.0;    // ... and this much clear of every path ribbon (measured from the edge of the ribbon)
const MOUND_SIZE = { w: [1.2, 3.0], h: [0.5, 1.1] }; // across (either axis) and high, in metres
const VISUAL_PROP = { barrel: 0.5, bench: 1.0, firewood: 1.0 }; // T94: props without a collider: a rough radius for the mound walkway check
const MIN_SECTOR = 15; // houses stay this many degrees away from the bridge and the north gate

const num = (v, d) => (Number.isFinite(v) ? v : d);
const ang = (deg) => deg * DEG;

// ---- small geometry helpers (convex polygons are arrays of [x, z]) ----
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + dx * u), p[1] - (a[1] + dz * u));
};
function pointInPoly(p, poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(c) < 1e-12) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
}
export const pointPolyDist = (p, poly) => (pointInPoly(p, poly) ? 0 : Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length]))));
const segCross = (a, b, c, d) => {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
// Distance between two convex polygons (0 when they touch or overlap).
export function polyDist(A, B) {
  if (pointInPoly(A[0], B) || pointInPoly(B[0], A)) return 0;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
    if (segCross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return 0;
  }
  let best = Infinity;
  for (const p of A) best = Math.min(best, pointPolyDist(p, B));
  for (const p of B) best = Math.min(best, pointPolyDist(p, A));
  return best;
}

// An oriented rectangle { x, z, w, d, yaw } (w along its local x, d along its local z) as a polygon.
export function rectPoly(o) {
  const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const lx = (a * o.w) / 2, lz = (b * o.d) / 2;
    return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; // local (lx, lz) -> world, as collision.js oboxLocal inverted
  });
}

// A frame at (x, z) turned by yaw: local x to the right of the facing direction, local z along it.
function frame(x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { yaw, at: (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }) };
}

// ---- layout ----
export function assembleArea(json) {
  const a = (json && json.area) || {};
  const R = num(a.radius, 32);
  const pieces = [], npcSpots = [], buildings = [];
  const box = (extra) => pieces.push({ type: "obox", yaw: 0, ...extra }); // y is the centre, as in collision.js

  // Walkable ground: one disc a metre wider than the village; its top is y = 0.
  pieces.push({ type: "disc", x: 0, z: 0, r: R + 1, y: -0.5, h: 1 });

  // -- the bridge in the south (angle 180): deck, side rails, landing --
  const bg = a.bridge || {};
  const bAngle = num(bg.angle, 180) * DEG;
  const bLen = num(bg.length, 14), bWidth = num(bg.width, 4), railH = num(bg.railHeight, 1.0);
  const land = bg.landing || {};
  const landW = num(land.width, 14), landD = num(land.depth, 12); // T89: the snow clearing before the bridge
  const u = { x: Math.sin(bAngle), z: Math.cos(bAngle) }, v = { x: Math.cos(bAngle), z: -Math.sin(bAngle) };
  const atT = (lat, t) => ({ x: u.x * t + v.x * lat, z: u.z * t + v.z * lat }); // bridge frame: t outward, lat sideways
  const tNear = R, tFar = R + bLen, tEnd = tFar + landD;
  const deckLo = { y: -0.15, h: 0.3 };
  const put = (lat, t, w, d, y, h, tag) => box({ ...atT(lat, t), w, d, y, h, yaw: bAngle, tag });
  // T89: the deck is an arch: 14 short ramps (1 m runs, each reaching 5 cm into the next so there is no seam) following deckY(t), so
  // there is never a step; the crest is `bg.crest` (1.0 m). The side rails are 2 m obox pieces, 1 m above the deck at their highest end.
  const crest = num(bg.crest, 1.0), nRamp = Math.max(1, Math.round(bLen));
  for (let i = 0; i < nRamp; i++) {
    const t0 = Math.max(0, (i * bLen) / nRamp - 0.05), t1 = Math.min(bLen, ((i + 1) * bLen) / nRamp + 0.05);
    const p0 = atT(0, tNear + t0), p1 = atT(0, tNear + t1);
    pieces.push({ type: "ramp", from: { x: p0.x, y: deckY(t0, bLen, crest), z: p0.z }, to: { x: p1.x, y: deckY(t1, bLen, crest), z: p1.z }, w: bWidth, tag: "deck" });
  }
  // the clearing in front of the bridge: invisible flat ground (the snow terrain is drawn there), its edge is the clamp "landing" region
  put(0, (tFar - 0.5 + tEnd) / 2, landW, landD + 0.5, deckLo.y, deckLo.h, "clearing");
  const railT = 0.3, railX = bWidth / 2 + railT / 2, nRail = Math.max(1, Math.round(bLen / 2));
  for (const side of [-1, 1]) for (let i = 0; i < nRail; i++) {
    const t0 = (i * bLen) / nRail, t1 = ((i + 1) * bLen) / nRail, top = Math.max(deckY(t0, bLen, crest), deckY(t1, bLen, crest), deckY((t0 + t1) / 2, bLen, crest)) + railH;
    put(side * railX, tNear + (t0 + t1) / 2, railT, t1 - t0 + 0.05, (top - 0.6) / 2, top + 0.6, "bridge-rail");
  }
  const sp = atT(0, tFar);
  const spawn = { x: sp.x, y: 0, z: sp.z, yaw: bAngle + Math.PI };

  // -- the north gate / mountain pass (angle 0): a stone archway, closed by solid collision in V1 --
  const gAngle = num(a.gate && a.gate.angle, 0) * DEG;
  const gf = frame(0, 0, gAngle);
  const gt = R + 0.4; // the arch's inner face sits just outside the village wall
  const gate = [];
  const gbox = (lat, t, w, d, y, h, tag) => { const p = gf.at(lat, t); gate.push({ type: "obox", x: p.x, z: p.z, w, d, y, h, yaw: gAngle, tag }); };
  for (const side of [-1, 1]) gbox(side * 2.8, gt + 0.7, 1.4, 1.4, 2.55, 5.1, "gate-pillar");
  gbox(0, gt + 0.7, 7.0, 1.4, 4.6, 1.0, "gate-lintel");
  gbox(0, gt + 0.3, 4.2, 0.6, 1.5, 3.0, "gate-door");
  pieces.push(...gate);
  // T100: the way through the arch once the doors are open: invisible ground under it (the village disc ends 1 m beyond the wall) and the
  // clamp region areaBounds.gateRect (used only while areaBounds.gateOpen is true, see clampToArea). The door slab (tag gate-door) is the
  // only collision that closes the way; main.js rebuilds the world without it when the gate opens.
  const gateHalf = 2.1; // the opening between the pillars' inner faces
  { const p = gf.at(0, gt + 1.35); pieces.push({ type: "obox", x: p.x, z: p.z, w: gateHalf * 2, d: 2.5, y: -0.15, h: 0.3, yaw: gAngle, tag: "pass-floor" }); }
  // T107: beyond the gate the trodden way runs straight north to the cave (the terrain is level there, terrainGeo.js corridorLevel): invisible
  // ground along it, the clamp region (gateRect, see below) ends 2 m past the mouth, and walking in past the mouth (t >= mouth + 0.5) is the
  // trigger (inCave). The cave itself (rock, dark mouth, frame, lanterns) is drawn by village/caveGeo.js and has no collision: the corridor walls are the clamp.
  const caveT = num(a.cave && a.cave.t, CAVE_T), caveEnd = caveT + 2.0;
  { const t0 = gt + 2.4, p = gf.at(0, (t0 + caveEnd) / 2); pieces.push({ type: "obox", x: p.x, z: p.z, w: gateHalf * 2 + 0.4, d: caveEnd - t0, y: -0.15, h: 0.3, yaw: gAngle, tag: "pass-floor" }); }

  // T88: the entrance arch over the bridge mouth (village end of the deck, t = R - 1): its two posts stand outside the 4 m deck
  const archT = R - 1, archHalf = 2.65;
  for (const side of [-1, 1]) put(side * archHalf, archT, 0.5, 0.5, 1.85, 3.7, "arch-post");

  // -- the town hall (T85: the clock-tower hall, colliders from hallGeo.js; entrance at the tower porch) --
  const hl = a.hall || {};
  const hallYaw = ang(num(hl.yaw, 180));
  const hf = frame(num(hl.x, 0), num(hl.z, 7), hallYaw);
  const hallBox = hallColliders();
  const hallFoot = { x: 0, z: -0.25, w: 11.5, d: 9.5 }; // plan footprint (main + wing + tower) for the clearance checks, in the model frame
  const hc = hf.at(hallFoot.x, hallFoot.z);
  const hall = { id: "hall", kind: "hall", x: hc.x, z: hc.z, w: hallFoot.w, d: hallFoot.d, h: 8.5, yaw: hallYaw };
  for (const o of hallBox) {
    const p = hf.at(o.x, o.z);
    box({ x: p.x, z: p.z, w: o.w, d: o.d, y: o.y, h: o.h, yaw: hallYaw, tag: o.tag });
  }
  const door = hf.at(1.1, 6.1); // the foot of the stair, in line with the doors
  hall.door = { x: door.x, z: door.z };
  hall.model = { x: num(hl.x, 0), z: num(hl.z, 7), yaw: hallYaw };
  hall.poly = rectPoly(hall);
  buildings.push(hall);

  // -- the houses, round the plaza, facing in --
  const hs = a.house || {};
  const houseDefs = Array.isArray(a.houses) ? a.houses : [];
  houseDefs.forEach((d, i) => {
    const an = ang(num(d.angle, 0)), dist = num(d.dist, 20);
    const x = dist * Math.sin(an), z = dist * Math.cos(an);
    const yaw = Math.atan2(-x, -z); // front toward the plaza centre
    const h = { id: d.id || String.fromCharCode(97 + i), kind: "house", angle: num(d.angle, 0), dist, x, z, w: num(d.w, num(hs.w, 5.5)), d: num(d.d, num(hs.d, 4.5)), h: num(d.h, num(hs.h, 3.6)), yaw };
    box({ x, z, w: h.w, d: h.d, y: h.h / 2, h: h.h, yaw, tag: "house" });
    const sp2 = frame(x, z, yaw).at(0, h.d / 2 + num(hs.doorSpot, 1.5));
    h.door = { x: sp2.x, z: sp2.z };
    h.poly = rectPoly(h);
    buildings.push(h);
  });

  // -- plaza landmarks --
  const props = [];
  if (a.well !== null) {
    const w = { x: -3.5, z: -3, r: 1.265, ...(a.well || {}) };
    pieces.push({ type: "disc", x: w.x, z: w.z, r: w.r, y: 0.55, h: 1.1, tag: "well" });
    props.push({ id: "well", circle: { x: w.x, z: w.z, r: w.r } });
  }
  if (a.hearth !== null) {
    const hr = { x: 5.5, z: -2, w: 2.53, d: 2.53, ...(a.hearth || {}) };
    box({ x: hr.x, z: hr.z, w: hr.w, d: hr.d, y: 0.45, h: 0.9, yaw: 0, tag: "hearth" });
    props.push({ id: "hearth", poly: rectPoly({ x: hr.x, z: hr.z, w: hr.w, d: hr.d, yaw: 0 }) });
  }

  // T88: furnishing = what the village models draw (props.js): the well and hearth above, plus a list from the stage file. Lamps, the
  // signpost and snowmen get a small round collider and the walkway check; barrels, benches and firewood are visual only.
  const list = (Array.isArray(a.props) ? a.props : []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
  list.forEach((p, i) => {
    if (p.type === "mound") { // T94: a solid snow mound: a round disc, or for an oval a row of discs along its long axis (a stadium shape)
      const w = num(p.w, 2), d = num(p.d, 2), h = num(p.h, 0.7), yaw = num(p.yaw, 0);
      const along = w >= d ? w : d, across = w >= d ? d : w, r = across / 2, f = frame(p.x, p.z, yaw);
      const n = Math.max(1, Math.ceil((along - across) / (r * 0.9)) + 1), top = h * 0.6; // the walk-on top sits below the crown (the dome slopes away)
      for (let k = 0; k < n; k++) {
        const t = n === 1 ? 0 : -(along - across) / 2 + ((along - across) * k) / (n - 1), c = w >= d ? f.at(t, 0) : f.at(0, t);
        pieces.push({ type: "disc", x: c.x, z: c.z, r, y: top / 2, h: top, tag: "mound" });
      }
      props.push({ id: `mound${i}`, poly: rectPoly({ x: p.x, z: p.z, w, d, yaw }), mound: true, size: { w, d, h } });
      return;
    }
    const sp = SMALL_PROP[p.type];
    if (!sp) return;
    pieces.push({ type: "disc", x: p.x, z: p.z, r: sp.r, y: sp.h / 2, h: sp.h, tag: p.type });
    props.push({ id: `${p.type}${i}`, circle: { x: p.x, z: p.z, r: sp.r }, small: true });
  });
  const furnishing = { well: a.well === null ? null : { x: -3.5, z: -3, r: 1.265, ...(a.well || {}) }, hearth: a.hearth === null ? null : { x: 5.5, z: -2, w: 2.53, d: 2.53, ...(a.hearth || {}) }, list };

  // -- NPC spots (V1 reserves them): the elder on the plaza, one at each house door facing out of it --
  for (const n of Array.isArray(a.npcs) ? a.npcs : [{ id: "elder", x: 0, z: -1 }]) {
    npcSpots.push({ id: n.id, x: n.x, z: n.z, yaw: Math.PI });
  }
  for (const b of buildings) if (b.kind === "house") npcSpots.push({ id: `house-${b.id}`, x: b.door.x, z: b.door.z, yaw: b.yaw + Math.PI });

  // -- where she may stand (centre of her feet), as wall faces; clampToArea shrinks them by her radius --
  const areaBounds = {
    radius: R,
    angle: bAngle, gateAngle: gAngle,
    gateOpen: false, // T100: true = the clamp also lets her through the arch (gateRect)
    gateRect: { name: "gate", angle: gAngle, lat0: -gateHalf, lat1: gateHalf, t0: R - 3, t1: caveEnd, open0: true }, // T107: the open gate continues as the corridor to the cave
    cave: { t: caveT, trigger: caveT + 0.5 }, // T107: the mouth plane and the line she crosses to go in
    rects: [
      // the bridge corridor reaches into the circle and into the landing (open ends: no shrink, the neighbours cover them)
      { name: "bridge", lat0: -bWidth / 2, lat1: bWidth / 2, t0: tNear - 3, t1: tFar + 1, open0: true, open1: true },
      { name: "landing", lat0: -landW / 2, lat1: landW / 2, t0: tFar, t1: tEnd },
    ],
  };

  // -- spine rail --
  const rail = [spawn, atT(0, tNear), { x: 0, z: 0 }, hf.at(1.1, 6.1)].map((p) => ({ x: p.x, y: 0, z: p.z }));

  const out = {
    ...json,
    kind: "area",
    decor: json.decor === undefined ? false : json.decor,
    pieces, rail, spawn, killY: num(json.killY, -5), checkpoints: [], goal: null,
    enemies: [], gems: [], movers: [], rollers: [],
    npcSpots, buildings, areaBounds, props, gate, furnishing,
    bridge: { length: bLen, width: bWidth, crest, railHeight: railH }, // T89: the arched bridge (drawn by village/bridgeGeo.js)
    clearing: { lat0: -landW / 2, lat1: landW / 2, t0: tFar, t1: tEnd }, // T89: the snow clearing before the bridge (bridge frame)
    camera: a.camera || null,
  };
  const problems = areaProblems(out, houseDefs, [bAngle / DEG, gAngle / DEG]);
  if (problems.length) throw new Error(`Area "${json.id}": ${problems.join("; ")}`);
  return out;
}

// Pure checks of a laid-out area (assembleArea throws on any): returns a list of problem texts (empty = fine).
//  - every building (hall, houses) keeps >= 3.0 m of walkable clearance to the other buildings and to the village edge;
//  - the plaza props (well, hearth) keep >= 1.5 m to the buildings (with the hall's porch), to each other and to the edge;
//  - houses stay out of the bridge and north gate sectors.
export function areaProblems(area, houseDefs = [], sectors = []) {
  const out = [];
  const R = area.areaBounds.radius;
  const bs = area.buildings;
  const edge = (poly) => R - Math.max(...poly.map((p) => Math.hypot(p[0], p[1])));
  for (let i = 0; i < bs.length; i++) {
    if (edge(bs[i].poly) < BUILDING_CLEARANCE) out.push(`building ${bs[i].id} is ${edge(bs[i].poly).toFixed(2)} m from the edge (< ${BUILDING_CLEARANCE})`);
    for (let j = i + 1; j < bs.length; j++) {
      const d = polyDist(bs[i].poly, bs[j].poly);
      if (d < BUILDING_CLEARANCE) out.push(`buildings ${bs[i].id} and ${bs[j].id} are ${d.toFixed(2)} m apart (< ${BUILDING_CLEARANCE})`);
    }
  }
  const steps = area.pieces.filter((p) => p.tag === "step").map(rectPoly);
  const solid = [...bs.map((b) => ({ id: b.id, poly: b.poly })), ...steps.map((poly, i) => ({ id: `step${i}`, poly }))];
  const props = area.props;
  const toProp = (p, poly) => (p.circle ? pointPolyDist([p.circle.x, p.circle.z], poly) - p.circle.r : polyDist(p.poly, poly));
  const between = (p, q) => {
    if (p.circle && q.circle) return Math.hypot(p.circle.x - q.circle.x, p.circle.z - q.circle.z) - p.circle.r - q.circle.r;
    return p.circle ? toProp(p, q.poly) : toProp(q, p.poly);
  };
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.mound) continue; // T94: the mounds have their own (2.5 m) checks below
    for (const s of solid) {
      const lim = p.small ? WALKWAY : PROP_CLEARANCE;
      const d = toProp(p, s.poly);
      if (d < lim) out.push(`${p.id} is ${d.toFixed(2)} m from ${s.id} (< ${lim})`);
    }
    for (let j = i + 1; j < props.length; j++) {
      if (props[j].mound) continue;
      const lim = p.small || props[j].small ? WALKWAY : PROP_CLEARANCE;
      const d = between(p, props[j]);
      if (d < lim) out.push(`${p.id} is ${d.toFixed(2)} m from ${props[j].id} (< ${lim})`);
    }
    if (p.small) for (const n of area.npcSpots) { // T88: the elder and the door spots stay free
      const d = Math.hypot(p.circle.x - n.x, p.circle.z - n.z) - p.circle.r;
      if (d < PROP_CLEARANCE) out.push(`${p.id} is ${d.toFixed(2)} m from NPC spot ${n.id} (< ${PROP_CLEARANCE})`);
    }
    const far = p.circle ? Math.hypot(p.circle.x, p.circle.z) + p.circle.r : Math.max(...p.poly.map((q) => Math.hypot(q[0], q[1])));
    if (R - far < PROP_CLEARANCE) out.push(`${p.id} is too close to the edge`);
  }
  // T94: snow mounds: sizes in range, >= 2.5 m walkway to buildings, steps, every prop (collider or not) and other mounds, >= 1.0 m clear of
  // every path ribbon, the elder and the door spots stay >= 1.5 m free, and inside the village (r < 30 incl. the foot).
  const paths = props.some((p) => p.mound) ? areaPaths(area) : [];
  const dense = paths.map((path) => { // each path as points every <= 0.25 m with its half width (the stoop paths wobble up to 10 % wider)
    const pts = [];
    for (let i = 1; i < path.pts.length; i++) {
      const a = path.pts[i - 1], b = path.pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
      for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    pts.push(path.pts[path.pts.length - 1]);
    return { name: path.name, pts, half: ((path.width || 2.7) / 2) * 1.1 };
  });
  const visual = (area.furnishing ? area.furnishing.list : []).filter((q) => VISUAL_PROP[q.type]);
  const arch = [-1, 1].map((sd) => area.pieces.find((q) => q.tag === "arch-post" && Math.sign(q.x) === sd)).filter(Boolean);
  for (const m of props) {
    if (!m.mound) continue;
    const { w, d, h } = m.size;
    if (Math.min(w, d) < MOUND_SIZE.w[0] || Math.max(w, d) > MOUND_SIZE.w[1] || h < MOUND_SIZE.h[0] || h > MOUND_SIZE.h[1]) out.push(`${m.id} has a size outside ${MOUND_SIZE.w} x ${MOUND_SIZE.h}`);
    for (const b of bs) { const dd = polyDist(m.poly, b.poly); if (dd < MOUND_WALKWAY) out.push(`${m.id} is ${dd.toFixed(2)} m from ${b.id} (< ${MOUND_WALKWAY})`); }
    for (const s of steps) { const dd = polyDist(m.poly, s); if (dd < MOUND_WALKWAY) out.push(`${m.id} is ${dd.toFixed(2)} m from the hall steps (< ${MOUND_WALKWAY})`); }
    for (const q of props) if (q !== m) { const dd = between(m, q); if (dd < MOUND_WALKWAY) out.push(`${m.id} is ${dd.toFixed(2)} m from ${q.id} (< ${MOUND_WALKWAY})`); }
    for (const q of visual) { const dd = pointPolyDist([q.x, q.z], m.poly) - VISUAL_PROP[q.type]; if (dd < MOUND_WALKWAY) out.push(`${m.id} is ${dd.toFixed(2)} m from a ${q.type} (< ${MOUND_WALKWAY})`); }
    for (const q of arch) { const dd = polyDist(m.poly, rectPoly(q)); if (dd < MOUND_WALKWAY) out.push(`${m.id} is ${dd.toFixed(2)} m from the bridge arch (< ${MOUND_WALKWAY})`); }
    for (const n of area.npcSpots) { const dd = pointPolyDist([n.x, n.z], m.poly); if (dd < PROP_CLEARANCE) out.push(`${m.id} is ${dd.toFixed(2)} m from NPC spot ${n.id} (< ${PROP_CLEARANCE})`); }
    for (const pa of dense) {
      let best = Infinity;
      for (const pt of pa.pts) best = Math.min(best, pointPolyDist(pt, m.poly));
      if (best - pa.half < MOUND_PATH) out.push(`${m.id} is ${(best - pa.half).toFixed(2)} m from the ${pa.name} path (< ${MOUND_PATH})`);
    }
    const far = Math.max(...m.poly.map((q) => Math.hypot(q[0], q[1])));
    if (far > 30) out.push(`${m.id} reaches r ${far.toFixed(2)} (> 30)`);
  }
  for (const d of houseDefs) for (const s of sectors) {
    let diff = Math.abs((((num(d.angle, 0) - s) % 360) + 540) % 360 - 180);
    if (diff < MIN_SECTOR) out.push(`house ${d.id || "?"} sits in the ${s} degree sector`);
  }
  return out;
}

// ---- the boundary clamp ----
// Keeps `pos` (feet centre, { x, z }) inside the village: the circle of radius `radius - r`, plus each rect of
// areaBounds.rects (wall faces in the bridge frame, shrunk by r). A point inside any region is untouched, any other
// point moves to the nearest point of the nearest region, so nothing leaks. Returns true when it moved her.
export function clampToArea(pos, bounds, r = 0) {
  const x = pos.x, z = pos.z;
  const u = { x: Math.sin(bounds.angle), z: Math.cos(bounds.angle) }, v = { x: Math.cos(bounds.angle), z: -Math.sin(bounds.angle) };
  const Rr = bounds.radius - r;
  const d0 = Math.hypot(x, z);
  const EPS = 1e-9;
  if (d0 <= Rr + EPS) return false;
  let best = { d: d0 - Rr, x: (x / d0) * Rr, z: (z / d0) * Rr };
  const regions = bounds.gateOpen && bounds.gateRect ? [...bounds.rects, bounds.gateRect] : bounds.rects; // T100: the open gate is one more region (own frame)
  for (const q of regions) {
    const qu = q.angle === undefined ? u : { x: Math.sin(q.angle), z: Math.cos(q.angle) }, qv = q.angle === undefined ? v : { x: Math.cos(q.angle), z: -Math.sin(q.angle) };
    const t = x * qu.x + z * qu.z, lat = x * qv.x + z * qv.z;
    const la0 = q.lat0 + r, la1 = q.lat1 - r;
    const t0 = q.open0 ? q.t0 : q.t0 + r, t1 = q.open1 ? q.t1 : q.t1 - r;
    const cl = Math.max(la0, Math.min(la1, lat)), ct = Math.max(t0, Math.min(t1, t));
    const d = Math.hypot(lat - cl, t - ct);
    if (d < best.d) best = { d, x: qu.x * ct + qv.x * cl, z: qu.z * ct + qv.z * cl };
    if (d <= EPS) return false; // inside this region
  }
  pos.x = best.x; pos.z = best.z;
  return true;
}

// T101: the collision of one standing wood-quest tree (a solid upright cylinder; main.js adds it to the world's pieces while the tree stands
// and takes it out when the tree falls). `t` = { x, z } (logic/woodQuest.js).
export const woodTreePiece = (t) => ({ type: "disc", x: t.x, z: t.z, r: 0.35, y: 1.5, h: 3, tag: "wood-tree" });

// T100: true while she stands inside the open gate's arch (feet centre past the pillars' front, between them): the walk-through that
// unlocks the Snow Mountain map. Always false while the gate is closed.
export function inGateway(pos, bounds) {
  if (!bounds.gateOpen || !bounds.gateRect) return false;
  const a = bounds.gateAngle, t = pos.x * Math.sin(a) + pos.z * Math.cos(a), lat = pos.x * Math.cos(a) - pos.z * Math.sin(a);
  return t >= bounds.radius + 1.5 && Math.abs(lat) < bounds.gateRect.lat1 - 0.1;
}

// T107: true while she stands inside the cave mouth of the open gate's way (feet centre past the mouth plane by 0.5 m, between the corridor walls).
// This, not the gate, is what switches to Snow Mountain. Always false while the gate is closed.
export function inCave(pos, bounds) {
  if (!bounds.gateOpen || !bounds.gateRect || !bounds.cave) return false;
  const a = bounds.gateAngle, t = pos.x * Math.sin(a) + pos.z * Math.cos(a), lat = pos.x * Math.cos(a) - pos.z * Math.sin(a);
  return t >= bounds.cave.trigger && Math.abs(lat) < bounds.gateRect.lat1;
}

// T107: what entering the cave does: "snow" = fade out and load the real Snow Mountain (its stage file exists and the map flag is set), else
// "soon" = the clear menu with the coming-soon line. `snowMapUnlocked` is the flag AFTER entering (entering sets it).
export const caveDestination = (snowMapUnlocked, snowFileExists) => (snowMapUnlocked === true && snowFileExists === true ? "snow" : "soon");

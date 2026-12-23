// Simple hand-written collision for a stage (no Babylon imports). createWorld({ player, pieces, movers? }) takes
// the player tuning, the stage JSON pieces and the moving platform defs (logic/movers.js, optional). The player is an upright box
// (half width = radius, height = spec.player.height) with `pos = { x, y, z }` where y is the FEET.
// Boxes are solid; ramps are walk-on surfaces only (they have no sides) and may run in any x/z direction.
//
// Collision v2 (T33) adds three piece types:
//   obox   { x, y, z, w, h, d, yaw }  solid box turned by yaw (radians around y, like Babylon rotation.y;
//                                     w along its local x, d along its local z, y = centre like "box")
//   disc   { x, y, z, r, h }          solid upright cylinder (stepping stone), y = centre, top = y + h / 2
//   ribbon (see world/ribbon.js)      curved walk-on path strip with smooth elevation. Like ramps it has no
//                                     solid sides, but its closed edges and ends are invisible walls: while
//                                     she is on the ribbon (or in a jump above it, see homeRibbon) her centre is
//                                     kept at least `radius` inside them. Open edges / ends let her walk off.
//                                     Crossing a closed edge is also allowed straight onto another ribbon at
//                                     about the same height (joins and overlaps).
// Static pieces are kept in a uniform x/z grid (CELL metres) so lookups only test nearby pieces.
//
// Moving platforms (T28) are boxes whose position follows game time: call update(t, pos) once per physics
// step before groundedAt()/move(). It slides the platforms to time t and carries the player along when she
// stands on (or is in the air just above) one. Platforms are solid boxes turned by def.yaw (like obox; w along the
// local x, d along the local z). There is no guard: she may step or jump off over the gap (a fall respawns her on
// safe ground, see main.js). Opt-in `tight: true` on a platform def or a box / obox / disc piece (T137c): its top holds her only while her
// CENTRE is within TIGHT_PAD of the drawn edge (half her body may hang over, no invisible rim), and a tight platform also carries her then.
// Landing is forgiving: in move()/groundedAt() a platform top counts LAND_PAD m beyond its edge.
import { platformAt } from "../logic/movers.js";
import {
  createRibbon, ribbonLocal, ribbonElevation, ribbonPointAt, ribbonInside, ribbonEdgeOpen, ribbonDistanceToEdge, segmentBounds,
  ribbonStartS, ribbonEndS,
} from "./ribbon.js";

const EPS = 1e-4;
const LEDGE = 0.15;      // a surface this far above the feet is walked onto instead of blocking
const SLOPE_SNAP = 0.4;  // while grounded, follow ramp surfaces up/down by this much
const RIDE_ABOVE = 3;    // in the air up to this far above a platform still counts as riding it
const RIDE_BELOW = 0.05; // feet this far below the platform top still count as on it
const LAND_PAD = 0.25;   // a platform's top catches the feet this much further out than its edge (early jumps still land)
const TIGHT_PAD = 0.12;  // T137c: a `tight` piece / platform holds her only while her centre is within this far of its drawn edge
const WALL_ABOVE = 3;    // ribbon walls hold while the feet are up to this far above the ribbon (jumps)
const HANDOFF = 0.5;     // a closed ribbon edge may be crossed onto another ribbon whose surface is this close in y
const CELL = 8;          // spatial grid cell size (m)
const RIBBON_PAD = 2;    // ribbon segments are indexed this far beyond their half width (finds points past an end;
                         // also covers T56 angled ends, which reach at most hw * tan(25 deg) = 1.4 m past the centre end)
const MAX_CELLS = 200000; // a piece covering more cells than this is tested on every lookup instead

// Ramp-local coordinates of (x, z): a = metres along the ramp from its `from` end, t = metres to the side.
function rampLocal(q, x, z) {
  const ox = x - q.fx, oz = z - q.fz;
  return { a: ox * q.ux + oz * q.uz, t: oz * q.ux - ox * q.uz };
}

// Oriented-box-local coordinates of (x, z): lx along the box's local x, lz along its local z.
function oboxLocal(o, x, z) {
  const dx = x - o.x, dz = z - o.z;
  return { lx: dx * o.c - dz * o.s, lz: dx * o.s + dz * o.c };
}

// Uniform x/z grid of ids. query() returns the ids whose bounds touch the rectangle, sorted ascending.
function createGrid() {
  const cells = new Map();
  const always = [];
  const marks = [];
  let stamp = 0;
  const key = (i, k) => (i + 500000) * 1000003 + (k + 500000);
  function add(id, x0, z0, x1, z1) {
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL);
    const k0 = Math.floor(z0 / CELL), k1 = Math.floor(z1 / CELL);
    if (![i0, i1, k0, k1].every(Number.isFinite) || (i1 - i0 + 1) * (k1 - k0 + 1) > MAX_CELLS) {
      always.push(id);
      return;
    }
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const c = key(i, k);
        const list = cells.get(c);
        if (list) list.push(id); else cells.set(c, [id]);
      }
    }
  }
  function query(x0, z0, x1, z1) {
    stamp++;
    const out = [];
    for (const id of always) { marks[id] = stamp; out.push(id); }
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL);
    const k0 = Math.floor(z0 / CELL), k1 = Math.floor(z1 / CELL);
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const list = cells.get(key(i, k));
        if (!list) continue;
        for (const id of list) {
          if (marks[id] !== stamp) { marks[id] = stamp; out.push(id); }
        }
      }
    }
    return out.sort((a, b) => a - b);
  }
  return { add, query };
}

export function createWorld(spec) {
  const r = spec.player.radius;
  const h = spec.player.height;
  const boxes = [];
  const ramps = [];
  const movers = [];
  const oboxes = [];
  const discs = [];
  const ribbons = [];
  for (const def of spec.movers || []) {
    const yaw = def.yaw || 0;
    const m = { tight: !!def.tight, def, hw: def.w / 2, hd: def.d / 2, h: def.h || 0.4, c: Math.cos(yaw), s: Math.sin(yaw), x: 0, z: 0, y0: 0, y1: 0 };
    placeMover(m, platformAt(def, 0));
    movers.push(m);
  }
  for (const p of spec.pieces) {
    if (p.type === "ramp") {
      // Any horizontal direction: u = unit vector from -> to in x/z, len = horizontal run, hw = half width.
      const { from, to } = p;
      const dx = to.x - from.x, dz = to.z - from.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 0)) continue;
      ramps.push({ fx: from.x, fz: from.z, fy: from.y, ty: to.y, ux: dx / len, uz: dz / len, len, hw: p.w / 2, tx: to.x, tz: to.z });
    } else if (p.type === "ribbon") {
      const rb = createRibbon(p);
      if (rb && rb.hw > 0) ribbons.push(rb);
    } else if (p.type === "obox") {
      const yaw = p.yaw || 0;
      oboxes.push({
        tight: !!p.tight, x: p.x, z: p.z, c: Math.cos(yaw), s: Math.sin(yaw), hw: p.w / 2, hd: p.d / 2,
        y0: p.y - p.h / 2, y1: p.y + p.h / 2,
      });
    } else if (p.type === "disc") {
      discs.push({ tight: !!p.tight, x: p.x, z: p.z, r: p.r, y0: p.y - p.h / 2, y1: p.y + p.h / 2 });
    } else {
      boxes.push({
        tight: !!p.tight,
        x0: p.x - p.w / 2, x1: p.x + p.w / 2,
        y0: p.y - p.h / 2, y1: p.y + p.h / 2,
        z0: p.z - p.d / 2, z1: p.z + p.d / 2,
      });
    }
  }
  const nStatic = boxes.length;


  // ---- spatial grids (static pieces only; movers are always tested) ----
  const boxGrid = createGrid();
  boxes.forEach((b, i) => { if (i < nStatic) boxGrid.add(i, b.x0, b.z0, b.x1, b.z1); });
  const rampGrid = createGrid();
  ramps.forEach((q, i) => {
    const pad = q.hw + r;
    rampGrid.add(i, Math.min(q.fx, q.tx) - pad, Math.min(q.fz, q.tz) - pad, Math.max(q.fx, q.tx) + pad, Math.max(q.fz, q.tz) + pad);
  });
  const oboxGrid = createGrid();
  oboxes.forEach((o, i) => {
    const ex = Math.abs(o.c) * o.hw + Math.abs(o.s) * o.hd, ez = Math.abs(o.s) * o.hw + Math.abs(o.c) * o.hd;
    oboxGrid.add(i, o.x - ex - r, o.z - ez - r, o.x + ex + r, o.z + ez + r);
  });
  const discGrid = createGrid();
  discs.forEach((c, i) => discGrid.add(i, c.x - c.r - r, c.z - c.r - r, c.x + c.r + r, c.z + c.r + r));
  const segGrid = createGrid();
  const segRef = []; // global segment id -> [ribbon index, segment index]
  ribbons.forEach((rb, ri) => {
    for (let si = 0; si < rb.segs.length; si++) {
      const b = segmentBounds(rb, si, rb.hw + RIBBON_PAD);
      segGrid.add(segRef.length, b.x0, b.z0, b.x1, b.z1);
      segRef.push([ri, si]);
    }
  });

  // Box indices near the rectangle.
  function boxesNear(x0, z0, x1, z1) {
    return nStatic ? boxGrid.query(x0, z0, x1, z1) : [];
  }

  // Ribbons near (x, z) with their local coordinates: [{ rb, loc }].
  function ribbonsAt(x, z) {
    if (!ribbons.length) return [];
    const ids = segGrid.query(x, z, x, z);
    const out = [];
    let cur = -1, cands = null;
    const flush = () => {
      if (cur < 0) return;
      const rb = ribbons[cur];
      const loc = ribbonLocal(rb, x, z, cands);
      if (loc) out.push({ rb, loc });
    };
    for (const id of ids) {
      const [ri, si] = segRef[id];
      if (ri !== cur) { flush(); cur = ri; cands = []; }
      cands.push(si);
    }
    flush();
    return out;
  }

  // Local coordinates of (x, z) on one ribbon (null when (x, z) is far from it).
  function localOn(rb, x, z) {
    for (const e of ribbonsAt(x, z)) if (e.rb === rb) return e.loc;
    return null;
  }

  function placeMover(m, p) {
    m.x = p.x; m.z = p.z;
    m.y1 = p.y; m.y0 = p.y - m.h;
  }

  // Is (x, z) over the platform's footprint, `pad` m beyond its edge?
  function overMover(m, x, z, pad) {
    const { lx, lz } = oboxLocal(m, x, z);
    return Math.abs(lx) <= m.hw + pad && Math.abs(lz) <= m.hd + pad;
  }

  // The platform the player's centre is over (feet on it or up to RIDE_ABOVE above it), or null.
  function riding(pos) {
    for (const m of movers) {
      if (pos.y >= m.y1 - RIDE_BELOW && pos.y <= m.y1 + RIDE_ABOVE && overMover(m, pos.x, pos.z, m.tight ? TIGHT_PAD : 0)) return m;
    }
    return null;
  }

  // Slides every platform to game time t and carries a rider with hers. Returns { onMoving }.
  function update(t, pos) {
    let carried = false;
    for (const m of movers) {
      const p = platformAt(m.def, t);
      const ride = !!pos && !carried && pos.y >= m.y1 - RIDE_BELOW && pos.y <= m.y1 + RIDE_ABOVE && overMover(m, pos.x, pos.z, m.tight ? TIGHT_PAD : 0);
      const dx = p.x - m.x, dy = p.y - m.y1, dz = p.z - m.z;
      placeMover(m, p);
      if (ride) {
        pos.x += dx; pos.y += dy; pos.z += dz;
        carried = true;
      }
    }
    return { onMoving: !!pos && onMover(pos) };
  }

  // True while the feet stand on a moving platform.
  function onMover(pos) {
    for (const m of movers) {
      if (Math.abs(pos.y - m.y1) <= RIDE_BELOW && overMover(m, pos.x, pos.z, m.tight ? TIGHT_PAD : 0)) return true;
    }
    return false;
  }

  // Highest walkable surface under the footprint that is at most `tol` above the feet (ramps and ribbons:
  // `rampTol`; ribbons count under the centre only). `pad` widens moving platforms' tops (landing tolerance;
  // only the physics uses it, the public groundHeight() below shows the true surface).
  function groundHeight(x, z, feet, tol, rampTol, pad = 0) {
    let best = -Infinity;
    for (const i of boxesNear(x - r, z - r, x + r, z + r)) {
      const b = boxes[i];
      if ((b.tight ? x > b.x0 - TIGHT_PAD && x < b.x1 + TIGHT_PAD && z > b.z0 - TIGHT_PAD && z < b.z1 + TIGHT_PAD
        : x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) && b.y1 <= feet + tol && b.y1 > best) best = b.y1;
    }
    for (const m of movers) {
      if (m.y1 <= feet + tol && m.y1 > best && overMover(m, x, z, m.tight ? TIGHT_PAD : r + pad)) best = m.y1;
    }
    if (ramps.length) {
      for (const i of rampGrid.query(x, z, x, z)) {
        const q = ramps[i];
        const { a, t } = rampLocal(q, x, z);
        if (a > 0 && a < q.len && Math.abs(t) < q.hw + r) {
          const y = q.fy + (q.ty - q.fy) * (a / q.len);
          if (y <= feet + rampTol && y > best) best = y;
        }
      }
    }
    if (oboxes.length) {
      for (const i of oboxGrid.query(x, z, x, z)) {
        const o = oboxes[i];
        const { lx, lz } = oboxLocal(o, x, z);
        const e = o.tight ? TIGHT_PAD : r;
        if (Math.abs(lx) < o.hw + e && Math.abs(lz) < o.hd + e && o.y1 <= feet + tol && o.y1 > best) best = o.y1;
      }
    }
    if (discs.length) {
      for (const i of discGrid.query(x, z, x, z)) {
        const c = discs[i];
        if (Math.hypot(x - c.x, z - c.z) < c.r + (c.tight ? TIGHT_PAD : r) && c.y1 <= feet + tol && c.y1 > best) best = c.y1;
      }
    }
    for (const { rb, loc } of ribbonsAt(x, z)) {
      if (!ribbonInside(rb, loc.s, loc.t)) continue;
      const y = ribbonElevation(rb, loc.s);
      if (y <= feet + rampTol && y > best) best = y;
    }
    return best;
  }

  function groundedAt(pos) {
    const g = groundHeight(pos.x, pos.z, pos.y, LEDGE, SLOPE_SNAP, LAND_PAD);
    return pos.y - g <= 0.03 && pos.y - g > -SLOPE_SNAP;
  }

  // Box sides block per axis. Static boxes come from the grid; if a push throws the player outside the
  // looked-up area, the remaining boxes are tested in full (same order and result as testing every box).
  function pushOut(pos, axis, d) {
    if (d === 0) return;
    const ox = pos.x, oz = pos.z;
    pos[axis] += d;
    const m = r + 0.01;
    const qx0 = Math.min(ox, pos.x) - m, qx1 = Math.max(ox, pos.x) + m;
    const qz0 = Math.min(oz, pos.z) - m, qz1 = Math.max(oz, pos.z) + m;
    const test = (b) => {
      if (b.y1 <= pos.y + LEDGE || b.y0 >= pos.y + h) return false; // walkable or out of reach
      if (pos.x + r > b.x0 && pos.x - r < b.x1 && pos.z + r > b.z0 && pos.z - r < b.z1) {
        const lo = axis === "x" ? b.x0 : b.z0, hi = axis === "x" ? b.x1 : b.z1;
        pos[axis] = d > 0 ? lo - r - EPS : hi + r + EPS;
        return true;
      }
      return false;
    };
    for (const i of boxesNear(qx0, qz0, qx1, qz1)) {
      if (test(boxes[i]) && (pos.x - r < qx0 || pos.x + r > qx1 || pos.z - r < qz0 || pos.z + r > qz1)) {
        for (let k = i + 1; k < boxes.length; k++) test(boxes[k]);
        return;
      }
    }
  }

  // Oriented boxes and discs push the player out sideways (shortest way out).
  function pushOutRound(pos) {
    if (oboxes.length) {
      for (const i of oboxGrid.query(pos.x, pos.z, pos.x, pos.z)) {
        const o = oboxes[i];
        if (o.y1 <= pos.y + LEDGE || o.y0 >= pos.y + h) continue;
        let { lx, lz } = oboxLocal(o, pos.x, pos.z);
        const px = o.hw + r - Math.abs(lx), pz = o.hd + r - Math.abs(lz);
        if (px <= 0 || pz <= 0) continue;
        if (px <= pz) lx = (lx < 0 ? -1 : 1) * (o.hw + r + EPS);
        else lz = (lz < 0 ? -1 : 1) * (o.hd + r + EPS);
        pos.x = o.x + lx * o.c + lz * o.s;
        pos.z = o.z - lx * o.s + lz * o.c;
      }
    }
    for (const o of movers) { // platforms are turned boxes too
      if (o.y1 <= pos.y + LEDGE || o.y0 >= pos.y + h) continue;
      let { lx, lz } = oboxLocal(o, pos.x, pos.z);
      const px = o.hw + r - Math.abs(lx), pz = o.hd + r - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue;
      if (px <= pz) lx = (lx < 0 ? -1 : 1) * (o.hw + r + EPS);
      else lz = (lz < 0 ? -1 : 1) * (o.hd + r + EPS);
      pos.x = o.x + lx * o.c + lz * o.s;
      pos.z = o.z - lx * o.s + lz * o.c;
    }
    if (discs.length) {
      for (const i of discGrid.query(pos.x, pos.z, pos.x, pos.z)) {
        const c = discs[i];
        if (c.y1 <= pos.y + LEDGE || c.y0 >= pos.y + h) continue;
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const dist = Math.hypot(dx, dz);
        const need = c.r + r;
        if (dist >= need) continue;
        const ux = dist > 1e-9 ? dx / dist : 1, uz = dist > 1e-9 ? dz / dist : 0;
        pos.x = c.x + ux * (need + EPS);
        pos.z = c.z + uz * (need + EPS);
      }
    }
  }

  // Is (x, z) inside another ribbon (not `rb`) whose surface is within HANDOFF of y?
  function onOtherRibbon(rb, x, z, y) {
    for (const e of ribbonsAt(x, z)) {
      if (e.rb === rb || !ribbonInside(e.rb, e.loc.s, e.loc.t)) continue;
      if (Math.abs(ribbonElevation(e.rb, e.loc.s) - y) <= HANDOFF) return true;
    }
    return false;
  }

  // Ribbon walls: keeps the centre `radius` inside closed ends and closed side edges of the home ribbon
  // (never pushing further in than where she started the step). `before` = local coordinates at the start.
  function keepInRibbon(rb, before, pos) {
    const len = rb.length;
    const startLim = Math.min(r, Math.max(0, before.s), len / 2);
    const endLim = Math.max(len - r, Math.min(len, before.s), len / 2);
    for (let pass = 0; pass < 3; pass++) {
      const L = localOn(rb, pos.x, pos.z);
      if (!L) return;
      // left through an open end (T56: an open end may be cut at an angle, its line is s = startS(t) / endS(t))
      if ((rb.openStart && L.s < ribbonStartS(rb, L.t)) || (rb.openEnd && L.s > ribbonEndS(rb, L.t))) return;
      const atStart = L.s < startLim && !rb.openStart, atEnd = L.s > endLim && !rb.openEnd;
      if (atStart || atEnd) {
        if (onOtherRibbon(rb, pos.x, pos.z, ribbonElevation(rb, L.s))) return;
        const P = ribbonPointAt(rb, atStart ? startLim : endLim); // same lateral offset, back inside the end
        pos.x = P.x - P.tz * L.t;
        pos.z = P.z + P.tx * L.t;
        continue; // then check the side edges at the corrected spot
      }
      const sameSide = (before.t >= 0) === (L.t >= 0);
      const lim = Math.max(0, rb.hw - r, sameSide ? Math.min(rb.hw, before.d) : 0);
      if (L.d <= lim) return;
      if (ribbonEdgeOpen(rb, L.s, L.t >= 0 ? 1 : -1)) return;
      if (onOtherRibbon(rb, pos.x, pos.z, ribbonElevation(rb, L.s))) return;
      pos.x = L.cx + L.ux * lim;
      pos.z = L.cz + L.uz * lim;
      return;
    }
  }

  // The ribbon whose walls hold this step: the highest ribbon under her centre that her feet are on or up to
  // WALL_ABOVE above (other pieces on top of it, like a crate, do not switch its walls off). { rb, loc } or null.
  function homeRibbon(pos) {
    let best = null, bestY = -Infinity;
    for (const e of ribbonsAt(pos.x, pos.z)) {
      if (!ribbonInside(e.rb, e.loc.s, e.loc.t)) continue;
      const y = ribbonElevation(e.rb, e.loc.s);
      if (y <= pos.y + LEDGE && pos.y - y <= WALL_ABOVE && y > bestY) { bestY = y; best = e; }
    }
    return best;
  }

  // Moves pos by velocity * dt, resolving collisions. Returns { grounded }.
  function move(pos, vx, vy, vz, dt) {
    const wasGrounded = groundedAt(pos);
    const rider = movers.length ? riding(pos) : null;
    const home = !rider && ribbons.length ? homeRibbon(pos) : null;
    pushOut(pos, "x", vx * dt);
    pushOut(pos, "z", vz * dt);
    if (oboxes.length || discs.length || movers.length) pushOutRound(pos);
    if (home) keepInRibbon(home.rb, home.loc, pos);

    const tolRamp = wasGrounded && vy <= 0 ? SLOPE_SNAP : LEDGE;
    const g = groundHeight(pos.x, pos.z, pos.y, LEDGE, tolRamp, LAND_PAD);
    let newY = pos.y + vy * dt;
    let grounded = false;
    if (vy <= 0 && g > -Infinity) {
      if (newY <= g) {
        newY = g;
        grounded = true;
      } else if (wasGrounded && pos.y - g <= SLOPE_SNAP) {
        newY = g; // walking down a ramp: stay glued to the surface
        grounded = true;
      }
    }
    pos.y = newY;
    return { grounded };
  }

  // Distance (m, in x/z) from pos to the nearest edge of the walkable piece(s) under the feet. Overlapping
  // pieces at the same height count as one surface (the best of them). Ramps count only their long sides.
  // Ribbons count only open edges and open ends (closed ones are walls): Infinity on a ribbon with none open.
  // Returns 0 when nothing is under the feet.
  function distanceToEdge(pos) {
    let best = 0;
    for (const i of boxesNear(pos.x, pos.z, pos.x, pos.z)) {
      const b = boxes[i];
      if (Math.abs(b.y1 - pos.y) > 0.3) continue;
      const d = Math.min(pos.x - b.x0, b.x1 - pos.x, pos.z - b.z0, b.z1 - pos.z);
      if (d > best) best = d;
    }
    for (const m of movers) {
      if (Math.abs(m.y1 - pos.y) > 0.3) continue;
      const { lx, lz } = oboxLocal(m, pos.x, pos.z);
      const d = Math.min(m.hw - Math.abs(lx), m.hd - Math.abs(lz));
      if (d > best) best = d;
    }
    if (ramps.length) {
      for (const i of rampGrid.query(pos.x, pos.z, pos.x, pos.z)) {
        const q = ramps[i];
        const { a, t } = rampLocal(q, pos.x, pos.z);
        if (a <= 0 || a >= q.len) continue;
        if (Math.abs(q.fy + (q.ty - q.fy) * (a / q.len) - pos.y) > 0.3) continue;
        const d = q.hw - Math.abs(t);
        if (d > best) best = d;
      }
    }
    if (oboxes.length) {
      for (const i of oboxGrid.query(pos.x, pos.z, pos.x, pos.z)) {
        const o = oboxes[i];
        if (Math.abs(o.y1 - pos.y) > 0.3) continue;
        const { lx, lz } = oboxLocal(o, pos.x, pos.z);
        const d = Math.min(o.hw - Math.abs(lx), o.hd - Math.abs(lz));
        if (d > best) best = d;
      }
    }
    if (discs.length) {
      for (const i of discGrid.query(pos.x, pos.z, pos.x, pos.z)) {
        const c = discs[i];
        if (Math.abs(c.y1 - pos.y) > 0.3) continue;
        const d = c.r - Math.hypot(pos.x - c.x, pos.z - c.z);
        if (d > best) best = d;
      }
    }
    for (const { rb, loc } of ribbonsAt(pos.x, pos.z)) {
      if (!ribbonInside(rb, loc.s, loc.t)) continue;
      if (Math.abs(ribbonElevation(rb, loc.s) - pos.y) > 0.3) continue;
      const d = ribbonDistanceToEdge(rb, loc.s, loc.t);
      if (d > best) best = d;
    }
    return best;
  }

  return {
    move, groundedAt, distanceToEdge, update, onMover,
    groundHeight: (x, z, feet) => groundHeight(x, z, feet, LEDGE, SLOPE_SNAP),
  };
}

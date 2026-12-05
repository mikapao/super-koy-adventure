// Forest floor (T31b): one continuous low-poly ground under and beside the whole path, so the trail reads as a
// raised path through a deep forest instead of a strip floating in the sky. Pure (no Babylon, no DOM).
//
//   createGroundField({ rail, pieces, killY }) -> { height(x, z), cellChunk(i, j, size), total }
//     height(x, z) -> { h, kind } or null beyond the band (GROUND.BAND m from the rail)
//       kind "bank" (rising to meet a floor edge), "floor" (forest floor), "ravine" (under a gap of the path)
//   bakeGround(field, chunkIndex, chunkSize, fogHex, { shade? }) -> { p, n, c } (flat-shaded triangles, world space)
//     T43: vertex colours carry baked AO (groundAO: under the path banks, under bridges) times the optional canopy
//     shade (decor/shade.js); height() also reports `edge` / `bridge` (m to the nearest banked floor / bridge).
//
// Shape, measured from the nearest rail point (rail height y, distance d):
//   - forest floor GROUND.FLOOR_DROP below the rail, soft value-noise bumps, rising a little far out (hides the horizon)
//   - banks: every walkable floor/ramp footprint pulls the ground up to EDGE_DROP below its top at its edge,
//     sloping down BANK_SLOPE per metre, so the path's box sides (its underside) are hidden
//   - the ground always stays at least EDGE_DROP below every nearby floor top (it never pokes through a walkable floor)
//   - where the nearest rail point has no floor under it (a gap / pit / moving-platform crossing) the ground drops
//     into a deep misty ravine, below killY, so a fall still looks like a fall and nothing visible "catches" Mikoy.
// v2 pieces (T35): ribbons bank like floors (their footprint is the walking strip; under the strip the ground dips a
// little further so it never shows through a convex slope), bridge ribbons bank BRIDGE_DROP lower (a dip under the
// planks), oriented boxes (stairs) bank like boxes, and stepping-stone discs do not bank and do not count as floor
// under the rail: a stepping-stone run is a ravine with the stones rising out of it (the ground still stays below
// every disc top).
// The ground is visual only: no collision, not pickable.
// Each grid cell belongs to exactly one chunk (the chunk of the rail point nearest its centre), and heights are a
// pure function of the vertex position, so neighbouring chunks meet without seams or overlaps.
import { tri, rgb, mix, geo } from "./models.js";
import { createRibbon, ribbonLocal, ribbonElevation, ribbonStartS, ribbonEndS } from "../ribbon.js";

export const GROUND = {
  CELL: 3,          // grid cell (m)
  BAND: 52,         // ground reaches this far from the rail (m)
  EDGE_DROP: 0.3,   // ground at a floor edge sits this far below the floor top (m)
  BANK_SLOPE: 0.55, // bank fall per metre away from the floor edge
  CLAMP_SLOPE: 1.5, // near a floor the ground stays below top - EDGE_DROP + CLAMP_SLOPE * distance
  FLOOR_DROP: 2.4,  // forest floor below the rail (m)
  REACH: 8,         // floors further than this do not shape the ground (m)
  RAVINE: 12,       // ravine bottom below the rail (m), and at least 4 m below killY
  RAVINE_NEAR: 6, RAVINE_FAR: 16, // the ravine is full depth within RAVINE_NEAR of the rail, gone at RAVINE_FAR
  BRIDGE_DROP: 1.4, // ground at a bridge edge sits this far below the planks (m)
  DIP: 0.6, DIP_MAX: 1.2, // under a ribbon the ground sinks DIP per metre in from the edge, at most DIP_MAX (m)
  NARROW_MAX: 2.4,  // a gap this wide or less is a narrow slot: its river is raised to NARROW_DROP and its end faces are short
  NARROW_DROP: 0.5, // river surface below the rail in a narrow slot (m): clearly visible from the game camera
  NARROW_HALF: 3.6, // half width of that river strip (m; the path is 6 m wide)
  GAP_STRIP: 7,     // half width of the river strip under a narrow gap (m)
  WATER_DROP: 5,    // river surface below the rail (m): clearly below the walkable height, above the ravine bottom (T51)
};

// T56: a stream crossing the path at each `brook` gap of a gapRun (stage `brooks`, setpieces/natural.js). Seen along the
// stream: u = metres along it from the gap centre (it runs along the gap's cut line), p = metres across it. The water
// sits NARROW_DROP below the rail in the slot and out to just past the path edges (|u| <= uIn = hw / cos(angle) +
// IN_PAD), then falls over FALL m to FLOOR_DROP + LOW below the rail (a little cascade off each side of the path) and
// runs on into the forest until it nears other path (RAIL_CLEAR m from the rail beyond OTHER m of rail) or MAX m, its
// last TAPER m sinking under the forest floor. The ground is carved into a bed (BED_DEPTH under the water within BED_IN
// of the stream's wandering centre line, rising to SHORE_UP above it at BED_OUT); the water quads are HALF wide, so
// the shore is where the ground comes up through them (depth buffer), as T51.
export const BROOK = {
  IN_PAD: 0.6, FALL: 4.5, LOW: 0.9, MAX: 34, TAPER: 5, RAIL_CLEAR: 9, OTHER: 10, STEP: 0.75,
  BED_DEPTH: 0.6, BED_IN: 1.2, BED_OUT: 3.0, SHORE_UP: 0.6, HALF: 3.2, WANDER: 0.7,
};

// Frame of a brook def { x, y, z, yaw, gap, angle, width }: unit vectors T (path heading), N (left), D (along the
// stream, the cut line's direction), Q (across it), uIn, and local(x, z) -> { u, p }.
export function brookFrame(b) {
  const tx = Math.sin(b.yaw || 0), tz = Math.cos(b.yaw || 0), nx = -tz, nz = tx, k = Math.tan(b.angle || 0), n = Math.hypot(1, k);
  const D = [(tx * k + nx) / n, (tz * k + nz) / n], Q = [(tx - nx * k) / n, (tz - nz * k) / n];
  const uIn = (b.width || 6) / 2 * n + BROOK.IN_PAD;
  const local = (x, z) => { const dx = x - b.x, dz = z - b.z; return { u: dx * D[0] + dz * D[1], p: dx * Q[0] + dz * Q[1] }; };
  return { T: [tx, tz], N: [nx, nz], D, Q, k, uIn, local };
}
const brookSmooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// Water level (absolute y) at u, and the stream's centre-line wander (m across) at u.
export const brookLevel = (b, f, u) => b.y - GROUND.NARROW_DROP - (GROUND.FLOOR_DROP + BROOK.LOW - GROUND.NARROW_DROP) * brookSmooth(f.uIn, f.uIn + BROOK.FALL, Math.abs(u));
export const brookWander = (b, f, u) => BROOK.WANDER * Math.sin(0.31 * u + b.x * 0.7 + b.z * 0.3) * brookSmooth(f.uIn, f.uIn + 4, Math.abs(u));

export const GROUND_COLORS = {
  bank: "#5cd08c", bankDark: "#46bf80", floor: ["#3fb27a", "#4cc47e", "#37a676"], floorFar: "#3a9f7e",
  ravineWall: "#3f8f8c", ravineDeep: "#2b6e74",
};

const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z, step) {
  const fx = x / step, fz = z / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Grid of buckets: put(bbox, value) registers a value in every cell its bbox (grown by `reach`) touches.
function buckets(cell, reach) {
  const grid = new Map();
  return {
    put(x0, z0, x1, z1, v) {
      for (let i = Math.floor((x0 - reach) / cell); i <= Math.floor((x1 + reach) / cell); i++)
        for (let j = Math.floor((z0 - reach) / cell); j <= Math.floor((z1 + reach) / cell); j++) {
          const k = i + "," + j;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(v);
        }
    },
    get: (x, z) => grid.get(Math.floor(x / cell) + "," + Math.floor(z / cell)) || [],
  };
}

// Walkable footprints of a piece -> [{ bbox, dist(x, z) (0 inside), top(x, z), dip?(x, z), drop?, bank?, support? }]
//   drop: ground at the edge sits this far below the top (default EDGE_DROP); bank false: does not pull the ground
//   up (only keeps it below its top); support false: does not count as floor under the rail (ravine test).
function footprints(p) {
  if (p.type === "ribbon") {
    // one footprint per ribbon; its segments sit in a small grid (padded by the half width and REACH), so a lookup
    // tests only the segments that can be the closest one (as collision.js does)
    const rb = createRibbon(p);
    if (!rb) return [];
    const drop = p.bridge ? GROUND.BRIDGE_DROP : GROUND.EDGE_DROP;
    const segGrid = buckets(8, rb.hw + GROUND.REACH + 0.5);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    rb.segs.forEach((g, i) => {
      const bx = g.ax + g.dx * g.len, bz = g.az + g.dz * g.len;
      segGrid.put(Math.min(g.ax, bx), Math.min(g.az, bz), Math.max(g.ax, bx), Math.max(g.az, bz), i);
      x0 = Math.min(x0, g.ax, bx); z0 = Math.min(z0, g.az, bz); x1 = Math.max(x1, g.ax, bx); z1 = Math.max(z1, g.az, bz);
    });
    let lastX = NaN, lastZ = NaN, loc = null;
    const L = (x, z) => {
      if (x !== lastX || z !== lastZ) { lastX = x; lastZ = z; const c = segGrid.get(x, z); loc = c.length ? ribbonLocal(rb, x, z, c) : null; }
      return loc;
    };
    return [{
      bbox: [x0 - rb.hw, z0 - rb.hw, x1 + rb.hw, z1 + rb.hw], drop, bridge: !!p.bridge,
      dist(x, z) { const q = L(x, z); return q ? Math.hypot(Math.max(0, ribbonStartS(rb, q.t) - q.s, q.s - ribbonEndS(rb, q.t)), Math.max(0, q.d - rb.hw)) : Infinity; },
      top(x, z) { const q = L(x, z); return ribbonElevation(rb, q ? q.s : 0); },
      dip(x, z) { const q = L(x, z); return q ? Math.min(GROUND.DIP_MAX, Math.max(0, rb.hw - q.d) * GROUND.DIP) : 0; },
    }];
  }
  if (p.type === "disc") {
    if (!(p.r > 0)) return [];
    const top = p.y + (p.h || 0) / 2;
    return [{ bbox: [p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r], bank: false, support: false, dist: (x, z) => Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r), top: () => top }];
  }
  if (p.type === "obox") {
    if (!(p.w > 0 && p.d > 0)) return [];
    const c = Math.cos(p.yaw || 0), sn = Math.sin(p.yaw || 0), hw = p.w / 2, hd = p.d / 2, R = Math.hypot(hw, hd), top = p.y + p.h / 2;
    return [{
      bbox: [p.x - R, p.z - R, p.x + R, p.z + R], top: () => top,
      dist(x, z) { const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hd)); },
    }];
  }
  const f = footprint(p);
  return f ? [f] : [];
}

// Walkable footprint of a grey-box piece (box or ramp) -> { bbox, dist(x, z) (0 inside), top(x, z) } or null.
function footprint(p) {
  if (p.type === "ramp") {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
    if (!(len > 0)) return null;
    const ux = dx / len, uz = dz / len, hw = p.w / 2;
    const local = (x, z) => { const ox = x - p.from.x, oz = z - p.from.z; return [ox * ux + oz * uz, oz * ux - ox * uz]; };
    return {
      bbox: [Math.min(p.from.x, p.to.x) - hw, Math.min(p.from.z, p.to.z) - hw, Math.max(p.from.x, p.to.x) + hw, Math.max(p.from.z, p.to.z) + hw],
      dist(x, z) { const [a, t] = local(x, z); const ea = Math.max(0, -a, a - len), et = Math.max(0, Math.abs(t) - hw); return Math.hypot(ea, et); },
      top(x, z) { const a = Math.max(0, Math.min(len, local(x, z)[0])); return p.from.y + ((p.to.y - p.from.y) * a) / len; },
    };
  }
  if (!(p.w > 0 && p.d > 0)) return null;
  const hw = p.w / 2, hd = p.d / 2, top = p.y + (p.h || 0) / 2;
  return {
    bbox: [p.x - hw, p.z - hd, p.x + hw, p.z + hd],
    dist(x, z) { return Math.hypot(Math.max(0, Math.abs(x - p.x) - hw), Math.max(0, Math.abs(z - p.z) - hd)); },
    top: () => top,
  };
}

export function createGroundField({ rail = [], pieces = [], killY = -8, brooks = [] } = {}) {
  const G = GROUND;
  // rail segments in x/z with heights, bucketed so the nearest rail point within the band is found quickly
  const segs = [];
  let total = 0;
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i], b = rail[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ ax: a[0], ay: a[1] || 0, az: a[2], by: b[1] || 0, dx: dx / len, dz: dz / len, len, start: total, first: segs.length === 0 });
    total += len;
  }
  if (segs.length) segs[segs.length - 1].last = true;
  const railGrid = buckets(16, G.BAND + G.CELL * 2);
  for (const s of segs) railGrid.put(Math.min(s.ax, s.ax + s.dx * s.len), Math.min(s.az, s.az + s.dz * s.len), Math.max(s.ax, s.ax + s.dx * s.len), Math.max(s.az, s.az + s.dz * s.len), s);

  const feet = buckets(16, G.REACH);
  for (const p of pieces || []) {
    if (p.wall || p.barrier || p.seam) continue; // walls, invisible barriers and seams are not ground
    for (const f of footprints(p)) feet.put(f.bbox[0], f.bbox[1], f.bbox[2], f.bbox[3], f);
  }

  // nearest rail point (x/z) -> { d, t, y, x, z }
  function nearest(x, z) {
    let best = null;
    for (const s of railGrid.get(x, z)) {
      const u = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz));
      const cx = s.ax + s.dx * u, cz = s.az + s.dz * u, d = Math.hypot(x - cx, z - cz);
      if (!best || d < best.d) best = { d, t: s.start + u, y: s.ay + (s.by - s.ay) * (u / s.len), x: cx, z: cz };
    }
    return best;
  }
  const supported = (x, z) => feet.get(x, z).some((f) => f.support !== false && f.dist(x, z) < 0.05);

  // T56 streams: each brook with its frame, rail distance t and how far it runs each way (uMin < 0 < uMax).
  const streams = [];
  for (const b of brooks || []) {
    const f = brookFrame(b), c = nearest(b.x, b.z);
    if (!c) continue;
    const reach = (dir) => {
      let u = f.uIn + BROOK.FALL;
      for (; u < BROOK.MAX; u += 1) {
        const x = b.x + f.D[0] * u * dir, z = b.z + f.D[1] * u * dir, r = nearest(x, z);
        if (!r || r.d > G.BAND - 6) break;
        if (Math.abs(r.t - c.t) > BROOK.OTHER && r.d < BROOK.RAIL_CLEAR + BROOK.HALF) break; // other path ahead
      }
      return u;
    };
    const uMax = reach(1), uMin = -reach(-1), R = Math.max(uMax, -uMin) + BROOK.HALF;
    streams.push({ b, f, t: c.t, uMin, uMax, box: [b.x - R, b.z - R, b.x + R, b.z + R] });
  }
  const streamsAt = (x, z) => streams.filter((S) => x >= S.box[0] && x <= S.box[2] && z >= S.box[1] && z <= S.box[3]);
  // Is the rail point (x, z) inside a brook gap (no ravine there: the stream runs through)?
  const inBrookGap = (x, z) => streams.some(({ b, f }) => {
    const dx = x - b.x, dz = z - b.z;
    return Math.abs(dx * f.T[0] + dz * f.T[1]) <= b.gap / 2 + 0.35 && Math.abs(dx * f.N[0] + dz * f.N[1]) < 0.5;
  });
  // 1 inside the stream's run, 0 at its ends (the last TAPER m sink under the floor).
  const streamFade = (S, u) => brookSmooth(0, BROOK.TAPER, Math.min(S.uMax - u, u - S.uMin));
  // Carved ground at (x, z) for the streams near it (Infinity: no carving).
  function streamBed(x, z) {
    let best = Infinity;
    for (const S of streamsAt(x, z)) {
      const { u, p } = S.f.local(x, z);
      if (u < S.uMin || u > S.uMax) continue;
      const a = Math.abs(p - brookWander(S.b, S.f, u));
      if (a > BROOK.BED_OUT + 0.5) continue;
      const shore = brookSmooth(BROOK.BED_IN, BROOK.BED_OUT, a);
      const y = brookLevel(S.b, S.f, u) - BROOK.BED_DEPTH * (1 - shore) + BROOK.SHORE_UP * shore + (1 - streamFade(S, u)) * 4;
      best = Math.min(best, y);
    }
    return best;
  }
  // Is (x, z) in a stream's bed (within margin m of its wet part)? Used to keep decor out of the water.
  function inStream(x, z, margin = 0) {
    for (const S of streamsAt(x, z)) {
      const { u, p } = S.f.local(x, z);
      if (u < S.uMin + BROOK.TAPER * 0.5 - margin || u > S.uMax - BROOK.TAPER * 0.5 + margin) continue;
      if (Math.abs(p - brookWander(S.b, S.f, u)) < (BROOK.BED_IN + BROOK.BED_OUT) / 2 + margin) return true;
    }
    return false;
  }

  function height(x, z) {
    const r = nearest(x, z);
    if (!r || r.d > G.BAND + G.CELL * 2) return null;
    // forest floor: soft bumps, rising gently far from the path
    const bump = (vnoise(x, z, 9) - 0.5) * 0.7 + (vnoise(x + 101, z - 57, 23) - 0.5) * 0.9;
    let h = r.y - G.FLOOR_DROP + bump + Math.max(0, r.d - 22) * 0.06;
    let kind = "floor";
    const near = feet.get(x, z);
    let bank = -Infinity, edge = Infinity, bridge = Infinity; // T43: distance to the nearest banked floor / bridge
    for (const f of near) {
      if (f.bank === false) continue;
      const e = f.dist(x, z);
      if (e > G.REACH) continue;
      if (e < edge) edge = e;
      if (f.bridge && e < bridge) bridge = e;
      bank = Math.max(bank, f.top(x, z) - (f.drop ?? G.EDGE_DROP) - G.BANK_SLOPE * e - (f.dip && e === 0 ? f.dip(x, z) : 0));
    }
    if (bank > h) { h = bank; kind = "bank"; }
    // a gap of the path: the nearest rail point has no floor under it -> deep ravine
    if (!supported(r.x, r.z) && !(streams.length && inBrookGap(r.x, r.z))) { // T56: a brook gap is a stream, not a ravine
      const g = 1 - smooth(G.RAVINE_NEAR, G.RAVINE_FAR, r.d);
      if (g > 0) {
        const bottom = Math.min(r.y - G.RAVINE, killY - 4);
        h = h + (bottom - h) * g;
        if (g > 0.15) kind = "ravine";
      }
    }
    for (const f of near) { // never above a nearby floor (and a little lower under a ribbon)
      const e = f.dist(x, z);
      if (e <= G.REACH) h = Math.min(h, f.top(x, z) - G.EDGE_DROP + G.CLAMP_SLOPE * e - (f.dip && e === 0 ? f.dip(x, z) : 0));
    }
    if (streams.length) h = Math.min(h, streamBed(x, z)); // T56: the stream's bed
    return { h, kind, y: r.y, d: r.d, t: r.t, edge, bridge, water: r.y - G.WATER_DROP };
  }

  // The chunk a grid cell belongs to (rail distance of its centre), or -1 beyond the band.
  function cellChunk(i, j, size) {
    const r = nearest((i + 0.5) * G.CELL, (j + 0.5) * G.CELL);
    if (!r || r.d > G.BAND) return -1;
    return Math.max(0, Math.floor(r.t / size));
  }

  // Bounding box (x0, z0, x1, z1) of the rail between t0 and t1.
  function railBox(t0, t1) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const s of segs) {
      if (s.start > t1 || s.start + s.len < t0) continue;
      const u0 = Math.max(0, t0 - s.start), u1 = Math.min(s.len, t1 - s.start);
      for (const u of [u0, u1]) {
        const px = s.ax + s.dx * u, pz = s.az + s.dz * u;
        x0 = Math.min(x0, px); z0 = Math.min(z0, pz); x1 = Math.max(x1, px); z1 = Math.max(z1, pz);
      }
    }
    return x0 <= x1 ? [x0, z0, x1, z1] : null;
  }

  // T51: is the unsupported rail point (x, z) in a narrow gap (floor again within NARROW_MAX m along the rail, both ways)?
  function narrowGap(x, z, dx, dz) {
    let a = 0, b = 0;
    while (a <= GROUND.NARROW_MAX && !supported(x - dx * a, z - dz * a)) a += 0.2;
    while (b <= GROUND.NARROW_MAX && !supported(x + dx * b, z + dz * b)) b += 0.2;
    return a <= GROUND.NARROW_MAX && b <= GROUND.NARROW_MAX && a + b <= GROUND.NARROW_MAX + 0.4;
  }

  // T51: rail points (every `step` m, rail distance in [t0, t1)) with no floor under them -> [{ x, z, y, dx, dz }] (dx/dz =
  // rail direction). The grid above is 3 m, too coarse to see a 1 m gap: the river also gets a strip under each of these.
  function gapPoints(t0, t1, step = 0.4) {
    const out = [];
    for (const s of segs) {
      if (s.start + s.len < t0 || s.start >= t1) continue;
      for (let u = Math.max(0, Math.ceil((t0 - s.start) / step) * step); u < s.len && s.start + u < t1; u += step) {
        const x = s.ax + s.dx * u, z = s.az + s.dz * u;
        // T56: brook gaps get the stream instead
        if (!supported(x, z) && !(streams.length && inBrookGap(x, z))) out.push({ x, z, y: s.ay + (s.by - s.ay) * (u / s.len), dx: s.dx, dz: s.dz, narrow: narrowGap(x, z, s.dx, s.dz) });
      }
    }
    return out;
  }

  return { height, cellChunk, railBox, gapPoints, inStream, streams, total, ok: segs.length > 0 };
}

const C = GROUND_COLORS;
// Colour of a ground triangle from its three corner samples.
function groundColor(v, fog) {
  const kinds = v.map((s) => s.kind);
  const hMin = Math.min(v[0].h, v[1].h, v[2].h), y = (v[0].y + v[1].y + v[2].y) / 3;
  if (kinds.includes("ravine")) {
    const depth = Math.max(0, Math.min(1, (y - GROUND.FLOOR_DROP - hMin) / (GROUND.RAVINE - GROUND.FLOOR_DROP)));
    return mix(mix(rgb(C.ravineWall), rgb(C.ravineDeep), depth), rgb(fog), 0.25 + 0.4 * depth); // dark, misty
  }
  const cx = (v[0].x + v[1].x + v[2].x) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3, n = h2(Math.floor(cx * 1.3), Math.floor(cz * 1.3));
  if (kinds.every((k) => k === "bank")) return rgb(n < 0.5 ? C.bank : C.bankDark);
  const d = (v[0].d + v[1].d + v[2].d) / 3;
  const base = rgb(C.floor[Math.floor(n * 3) % 3]);
  return mix(base, rgb(C.floorFar), smooth(18, 50, d) * 0.7);
}

// World-space UVs for painted flat-shaded triangles ({ p, n, c }, textures/ground.js), T37. Flat-ish faces map x/z, steep
// faces (banks, ravine and cliff sides, knoll rims) map along the face and y, so the painting never stretches on a slope.
// Steep faces are also pulled toward earth (they read as painted earth and rock). Colours are divided by the texture's
// mean colour `ref` (r, g, b in 0..1) in place: the texture then adds detail without changing the overall colour.
// Returns the flat uv array (2 per vertex).
const EARTH = [0.54, 0.4, 0.38];
export function groundUVs(g, ref, tile) {
  const uv = new Array((g.p.length / 3) * 2);
  for (let t = 0; t < g.p.length / 9; t++) {
    const o = t * 9, ny = g.n[o + 1], steep = ny < 0.75, alongX = Math.abs(g.n[o]) > Math.abs(g.n[o + 2]);
    const earthy = steep ? Math.min(0.4, (0.75 - ny) * 0.8) : 0;
    for (let v = 0; v < 3; v++) {
      const i = o + v * 3, k = (t * 3 + v) * 2, x = g.p[i], y = g.p[i + 1], z = g.p[i + 2];
      uv[k] = (steep ? (alongX ? z : x) : x) / tile;
      uv[k + 1] = (steep ? y : z) / tile;
      const ci = (t * 3 + v) * 4;
      for (let a = 0; a < 3; a++) g.c[ci + a] = (g.c[ci + a] + (EARTH[a] - g.c[ci + a]) * earthy) / ref[a];
    }
  }
  return uv;
}

// Baked ambient occlusion of a ground vertex (T43): the floor darkens softly where it runs in under the path's banks
// and more under and beside a bridge. A pure function of the vertex sample, so chunks meet without seams.
export const GROUND_AO = { EDGE: 0.18, EDGE_FROM: 0.5, EDGE_TO: 4, BRIDGE: 0.3, BRIDGE_TO: 3.5 };
export function groundAO(s) {
  const A = GROUND_AO;
  const e = s.edge ?? Infinity, b = s.bridge ?? Infinity;
  const edge = 1 - A.EDGE * (1 - smooth(A.EDGE_FROM, A.EDGE_TO, e));
  const under = 1 - A.BRIDGE * (1 - smooth(0, A.BRIDGE_TO, b));
  return Math.min(edge, under);
}

// Pure (T51). River surface of one chunk: flat quads (world space, up-facing) over the grid cells of this chunk whose
// ground dips below the water level (GROUND.WATER_DROP below the rail), i.e. the ravines under gaps, stepping-stone runs
// and crossings. Quads reaching under higher ground are hidden by the depth buffer, so the shore follows the ground.
// -> { p, n, uv (x / tile, z / tile), quads }; empty when the chunk has no ravine.
export function bakeWater(field, index, size, tile = 10) {
  const out = { p: [], n: [], uv: [], quads: 0 };
  if (!field.ok) return out;
  const box = field.railBox(index * size, (index + 1) * size);
  if (!box) return out;
  const S = GROUND.CELL, R = GROUND.BAND + S;
  const i0 = Math.floor((box[0] - R) / S), i1 = Math.floor((box[2] + R) / S);
  const j0 = Math.floor((box[1] - R) / S), j1 = Math.floor((box[3] + R) / S);
  const cache = new Map();
  const vert = (i, j) => {
    const k = i + "," + j;
    if (!cache.has(k)) { const s = field.height(i * S, j * S); cache.set(k, s ? { x: i * S, z: j * S, h: s.h, w: s.water } : null); }
    return cache.get(k);
  };
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      if (!a || !b || !c || !d) continue;
      if (!(Math.min(a.h - a.w, b.h - b.w, c.h - c.w, d.h - d.w) < -0.1)) continue; // some corner's ground under the water
      if (field.cellChunk(i, j, size) !== index) continue;
      for (const q of [a, d, c, a, c, b]) { // counter-clockwise seen from above (+y)
        out.p.push(q.x, q.w, q.z); out.n.push(0, 1, 0); out.uv.push(q.x / tile, q.z / tile);
      }
      out.quads++;
    }
  }
  for (const S of field.streams || []) { // T56: the stream of each brook in this chunk (by the gap's rail distance)
    if (Math.max(0, Math.floor(S.t / size)) !== index) continue;
    const { b, f } = S, n = Math.max(2, Math.ceil((S.uMax - S.uMin) / BROOK.STEP));
    const row = (i) => {
      const u = S.uMin + ((S.uMax - S.uMin) * i) / n, m = brookWander(b, f, u), y = brookLevel(b, f, u);
      const P = (p) => [b.x + f.D[0] * u + f.Q[0] * p, y, b.z + f.D[1] * u + f.Q[1] * p];
      return [P(m - BROOK.HALF), P(m + BROOK.HALF)];
    };
    let prev = row(0);
    for (let i = 1; i <= n; i++) {
      const cur = row(i);
      const [A, B] = prev, [D, Cc] = cur;
      const n0 = (A[2] - B[2]) * (D[0] - A[0]) - (A[0] - B[0]) * (D[2] - A[2]) > 0; // keep the quad facing up
      const quad = n0 ? [A, B, Cc, A, Cc, D] : [A, D, Cc, A, Cc, B];
      for (const q of quad) { out.p.push(q[0], q[1], q[2]); out.n.push(0, 1, 0); out.uv.push(q[0] / tile, q[2] / tile); }
      out.quads++;
      prev = cur;
    }
  }
  if (field.gapPoints) { // strips under gaps narrower than the grid (T51)
    const hl = 0.3;
    for (const g of field.gapPoints(index * size, (index + 1) * size, 0.4)) {
      const hw = g.narrow ? GROUND.NARROW_HALF : GROUND.GAP_STRIP;
      const y = g.y - (g.narrow ? GROUND.NARROW_DROP : GROUND.WATER_DROP), nx = -g.dz, nz = g.dx;
      const c = (a, b) => [g.x + g.dx * a + nx * b, g.z + g.dz * a + nz * b];
      const A = c(-hl, -hw), B = c(hl, -hw), Cc = c(hl, hw), D = c(-hl, hw);
      for (const q of [A, D, Cc, A, Cc, B]) { out.p.push(q[0], y, q[1]); out.n.push(0, 1, 0); out.uv.push(q[0] / tile, q[1] / tile); }
      out.quads++;
    }
  }
  return out;
}

// Pure. Ground triangles of one chunk (cells whose centre's nearest rail point lies in [index*size, (index+1)*size)).
// opts.shade = decor/shade.js createCanopyShade (T43): soft canopy shade of the 3D trees, times the baked AO.
export function bakeGround(field, index, size, fog = "#c9ffdc", { shade = null } = {}) {
  const g = geo();
  if (!field.ok) return g;
  const box = field.railBox(index * size, (index + 1) * size);
  if (!box) return g;
  const S = GROUND.CELL, R = GROUND.BAND + S;
  const i0 = Math.floor((box[0] - R) / S), i1 = Math.floor((box[2] + R) / S);
  const j0 = Math.floor((box[1] - R) / S), j1 = Math.floor((box[3] + R) / S);
  const cache = new Map();
  const vert = (i, j) => {
    const k = i + "," + j;
    if (!cache.has(k)) {
      const x = i * S, z = j * S, s = field.height(x, z);
      cache.set(k, s ? { ...s, x, z, light: groundAO(s) * (shade ? shade.at(x, z) : 1) } : null);
    }
    return cache.get(k);
  };
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      if (field.cellChunk(i, j, size) !== index) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      if (!a || !b || !c || !d) continue;
      const P = (s) => [s.x, s.h, s.z];
      const quads = h2(i, j) < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const q of quads) {
        const col = groundColor(q, fog);
        tri(g, P(q[0]), P(q[1]), P(q[2]), q.map((s) => [col[0] * s.light, col[1] * s.light, col[2] * s.light]), [0, 1, 0]);
      }
    }
  }
  return g;
}

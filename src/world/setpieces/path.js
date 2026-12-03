// Natural path v2 helpers (team/02_design.md "Addendum (2026-12-04)"). Pure: no Babylon, no DOM.
// A cursor is { x, y, z, yaw } on the path centre line, y = surface height, yaw = heading in radians
// (0 = +z, PI/2 = +x), continuous (no quarter-turn snapping). Local frame: s = metres forward, lat = metres to
// the right. Main-path set pieces trace their centre line with createTracer() and emit `ribbon` pieces
// (see world/ribbon.js and world/collision.js): dense centre-line points with one elevation per point.
import { round } from "./util.js";

export const MIN_RADIUS = 6;   // bends and curves never turn tighter than this (m)
export const MAX_SLOPE2 = 0.3; // steepest point of an eased slope (rise per metre)
export const EASE_PEAK = 1.5;  // smoothstep's steepest slope is 1.5 x the average slope
export const SAMPLE = 0.5;     // centre-line sample spacing on curves and slopes (m)
export const RAIL_EVERY = 2;   // every n-th sample becomes a rail point (1 m on curves and slopes)
export const OVERLAP = 1;      // where widths change, the narrower ribbon reaches this far into the wider one

const smooth = (u) => u * u * (3 - 2 * u);
const fwdOf = (yaw) => [Math.sin(yaw), Math.cos(yaw)];
const rightOf = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];

// Shortest length (m) of an eased slope that rises |rise| without getting steeper than MAX_SLOPE2.
export const slopeLength = (rise) => (Math.abs(rise) * EASE_PEAK) / MAX_SLOPE2;

// Local frame at a cursor (any yaw). Outputs are rounded to 1e-6 m.
export function frame2(cursor) {
  const yaw = cursor.yaw || 0;
  const [fx, fz] = fwdOf(yaw);
  const [rx, rz] = rightOf(yaw);
  const cx = cursor.x || 0, cy = cursor.y || 0, cz = cursor.z || 0;

  function point(s, lat = 0, dy = 0) {
    return { x: round(cx + fx * s + rx * lat), y: round(cy + dy), z: round(cz + fz * s + rz * lat) };
  }

  // Oriented box covering s0..s1 forward and l0..l1 to the right, from yBottom to yTop (absolute heights).
  function obox(s0, s1, l0, l1, yTop, yBottom, extra = {}) {
    const c = point((s0 + s1) / 2, (l0 + l1) / 2);
    return {
      type: "obox", x: c.x, y: round((yTop + yBottom) / 2), z: c.z,
      w: round(Math.abs(l1 - l0)), h: round(yTop - yBottom), d: round(Math.abs(s1 - s0)), yaw: round(yaw),
      ...extra,
    };
  }

  // Upright disc (stepping stone) centred at (s, lat), top at `top`, `h` thick.
  function disc(s, lat, r, top, h, extra = {}) {
    const c = point(s, lat);
    return { type: "disc", x: c.x, y: round(top - h / 2), z: c.z, r: round(r), h: round(h), ...extra };
  }

  // Cursor at (s, lat) with height change dy and heading change dyaw (radians, + = right).
  function cursorAt(s, lat = 0, dy = 0, dyaw = 0, w) {
    const p = point(s, lat, dy);
    const c = { x: p.x, y: p.y, z: p.z, yaw: round(yaw + dyaw) };
    if (w !== undefined) c.w = w;
    return c;
  }

  return { yaw, f: [fx, fz], r: [rx, rz], y: cy, point, obox, disc, cursor: cursorAt };
}

// Walks a centre line from a cursor. line / arc / wander append to it; ribbon() turns the samples since the
// last ribbon() call into a ribbon piece, rail() gives the rail points, exit() the cursor at the end.
export function createTracer(cursor) {
  let x = cursor.x || 0, z = cursor.z || 0, y = cursor.y || 0, yaw = cursor.yaw || 0;
  let s = 0; // metres traced
  const samples = [{ x, z, y, s }];
  let from = 0; // first sample of the current ribbon
  const railPts = [];

  const push = () => samples.push({ x, z, y, s });

  // Moves the state along an arc / line of length L with heading rate k (1/m, + = right), rising `rise`
  // eased over the length. `n` samples (at least 1).
  function advance(L, k, rise, n) {
    const x0 = x, z0 = z, y0 = y, yaw0 = yaw, s0 = s;
    for (let i = 1; i <= n; i++) {
      const u = (L * i) / n;
      if (Math.abs(k) < 1e-12) {
        const [fx, fz] = fwdOf(yaw0);
        x = x0 + fx * u; z = z0 + fz * u;
      } else {
        const a = yaw0 + k * u;
        x = x0 + (Math.cos(yaw0) - Math.cos(a)) / k;
        z = z0 + (Math.sin(a) - Math.sin(yaw0)) / k;
        yaw = a;
      }
      y = y0 + rise * smooth(i / n);
      s = s0 + u;
      push();
    }
    yaw = yaw0 + k * L;
  }

  const T = {
    // Straight run of length L rising `rise` (eased in and out). Flat runs need only their end point.
    line(L, rise = 0) {
      if (!(L > 0)) return T;
      advance(L, 0, rise, rise ? Math.max(1, Math.ceil(L / SAMPLE)) : 1);
      return T;
    },
    // Arc turning `angle` radians (+ = right) on radius R, rising `rise` (eased).
    arc(angle, R, rise = 0) {
      const L = Math.abs(angle) * R;
      if (!(L > 0)) return T;
      advance(L, Math.sign(angle) / R, rise, Math.max(2, Math.ceil(L / SAMPLE)));
      return T;
    },
    // Gentle S-bends: heading = start + dir * amp * sin(2 PI waves s / L). Ends with the start heading.
    wander(L, amp, waves, dir) {
      const yaw0 = yaw, n = Math.max(2, Math.ceil(L / SAMPLE)), sub = 20;
      const s0 = s;
      for (let i = 1; i <= n; i++) {
        for (let j = 0; j < sub; j++) {
          const a = s - s0, h = L / n / sub;
          const mid = yaw0 + dir * amp * Math.sin((2 * Math.PI * waves * (a + h / 2)) / L);
          x += Math.sin(mid) * h; z += Math.cos(mid) * h; s += h;
        }
        s = s0 + (L * i) / n;
        yaw = yaw0 + dir * amp * Math.sin((2 * Math.PI * waves * (s - s0)) / L);
        push();
      }
      yaw = yaw0;
      return T;
    },
    // Ribbon piece from the samples since the last call. opts: width, openStart, openEnd, openEdges
    // ([{ from, to, side }], arc length from this ribbon's start), plus extra fields (look, flags).
    ribbon(width, opts = {}, extra = {}) {
      const pts = samples.slice(from);
      from = samples.length - 1;
      return {
        type: "ribbon",
        points: pts.map((p) => ({ x: round(p.x), z: round(p.z) })),
        elev: pts.map((p) => round(p.y)),
        width: round(width),
        openStart: !!opts.openStart,
        openEnd: !!opts.openEnd,
        openEdges: (opts.openEdges || []).map((e) => ({ from: round(e.from), to: round(e.to), side: e.side })),
        ...extra,
      };
    },
    // Jumps forward L m without a ribbon (a gap): the next ribbon starts after it.
    skip(L) {
      const [fx, fz] = fwdOf(yaw);
      x += fx * L; z += fz * L; s += L;
      push();
      from = samples.length - 1;
      return T;
    },
    // Rail points: every RAIL_EVERY-th sample plus the last one.
    rail() {
      railPts.length = 0;
      samples.forEach((p, i) => {
        if (i % RAIL_EVERY === 0 || i === samples.length - 1 || samples.length <= 3) railPts.push({ x: round(p.x), y: round(p.y), z: round(p.z) });
      });
      return railPts.slice();
    },
    exit(w) {
      const c = { x: round(x), y: round(y), z: round(z), yaw: round(yaw) };
      if (w !== undefined) c.w = w;
      return c;
    },
    get s() { return s; },
    get yaw() { return yaw; },
    get y() { return y; },
  };
  return T;
}

// Open-edge list for a section with `walls: false` (both sides open the whole length), else [].
export function openSides(params, L) {
  return params.walls === false ? [{ from: 0, to: L, side: "both" }] : [];
}

// Arc length of a ribbon's centre line.
export function ribbonLength(rb) {
  let L = 0;
  for (let i = 1; i < rb.points.length; i++) L += Math.hypot(rb.points[i].x - rb.points[i - 1].x, rb.points[i].z - rb.points[i - 1].z);
  return L;
}

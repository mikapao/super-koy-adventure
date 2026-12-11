// T110: the Snow Mountain cliff-climb pieces (v2 natural path, pure: no Babylon, no DOM). Both climb in gentle eased slopes
// (never steeper than ~0.3, the T108 limit) and carry `wallSide` ("left" | "right"): the side where the cliff wall stands
// (the decor puts tall painted rock there and a drop with edge stones / short posts on the other side).
//   ledgeRun   a ledge that sways along a wall while it climbs (S-curve: right, left, right) and ends on its start heading.
//   switchback a 180-degree climbing hairpin with a flat landing before and after; the wall is on the inside of the turn.
import { clamp, num, round, look } from "./util.js";
import { createTracer, frame2, slopeLength, MIN_RADIUS, ribbonLength } from "./path.js";
import { openSides } from "./path.js";

const DEG = Math.PI / 180;
const widthOf = (p, d) => clamp(num(p.width, d), 3.5, 12); // a ledge is never a narrow beam (>= 3.5 m)
const sideOf = (v, dflt) => (v === "left" || v === "right" ? v : dflt);

// Point (and floor height) at arc length s along a ribbon piece's centre line.
export function ribbonPoint(rb, s) {
  let run = 0;
  for (let i = 1; i < rb.points.length; i++) {
    const a = rb.points[i - 1], b = rb.points[i], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 1e-9 && s <= run + len + 1e-9) {
      const f = Math.max(0, Math.min(1, (s - run) / len));
      return { x: round(a.x + (b.x - a.x) * f), y: round(rb.elev[i - 1] + (rb.elev[i] - rb.elev[i - 1]) * f), z: round(a.z + (b.z - a.z) * f) };
    }
    run += len;
  }
  const e = rb.points.length - 1;
  return { x: rb.points[e].x, y: rb.elev[e], z: rb.points[e].z };
}

// A climbing ledge. params: length (48, 20-200), rise (3.5, 0-10; the length grows when the slope would be steeper than ~0.3),
// width (5, >= 3.5), dir ("right" | "left": which way it sways first, default "right"), swing (degrees of heading, default 24),
// wall ("left" | "right": the wall side, default = the first sway's side), walls, color.
// T116: snowball (0..1, optional): a rolling snowball crosses the ledge there (the fraction of its length; logic/snowballs.js), snowballPhase (s, the
// offset of its cycle, default 0). The def is returned in `snowballs` (assemble.js collects it into stage.snowballs).
export function ledgeRun(params, cursor) {
  const W = widthOf(params, 5), rise = clamp(num(params.rise, 3.5), 0, 10);
  const L = Math.max(clamp(num(params.length, 48), 20, 200), slopeLength(rise));
  const sign = params.dir === "left" ? -1 : 1;
  const rMin = Math.max(MIN_RADIUS, W / 2 + 1);
  const a = Math.min(clamp(num(params.swing, 24), 5, 40) * DEG, L / (4 * rMin)); // arcs of a, -2a, a: radius L / (4a) >= rMin
  const R = L / (4 * a);
  const T = createTracer(cursor);
  T.arc(sign * a, R, rise * 0.25).arc(-sign * 2 * a, R, rise * 0.5).arc(sign * a, R, rise * 0.25);
  const wall = sideOf(params.wall, sign === 1 ? "right" : "left");
  const rb = T.ribbon(W, { openEdges: openSides(params, L) }, { ...look(params), wallSide: wall });
  const out = { path: [rb], pieces: [], rail: T.rail(), exit: T.exit(W) };
  const fr = num(params.snowball, -1);
  if (fr > 0 && fr < 1) { // T116: the crossing's centre, heading and floor height from the ribbon's own centre line
    const s = fr * ribbonLength(rb), a = ribbonPoint(rb, s - 0.5), c = ribbonPoint(rb, s), b = ribbonPoint(rb, s + 0.5);
    out.snowballs = [{
      id: String(params.snowballId || `ball${Math.round(s)}`), x: c.x, y: c.y, z: c.z, yaw: round(Math.atan2(b.x - a.x, b.z - a.z)),
      hw: round(W / 2), wall: wall === "right" ? 1 : -1, phase: num(params.snowballPhase, 0), s: round(s),
      slope: round((b.y - a.y) / Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z), 1e-6)), // T120: the floor's rise per metre along the heading (the red lane follows it)
    }];
  }
  return out;
}

// A 180-degree climbing turn. params: dir ("right" | "left", default "right"), rise (4, 0-8, over the turn), radius (centre line, 13;
// grown so the climb stays gentle and never below the width), landing (6, flat run before and after), width (6, >= 3.5), gems (3 on
// the turn, 0-5), color. The cliff wall is on the inside of the turn.
export function switchback(params, cursor) {
  const W = widthOf(params, 6), rise = clamp(num(params.rise, 4), 0, 8);
  const sign = params.dir === "left" ? -1 : 1;
  const land = clamp(num(params.landing, 6), 2, 30);
  const R = Math.max(MIN_RADIUS, W / 2 + 3, num(params.radius, 13), slopeLength(rise) / Math.PI);
  const T = createTracer(cursor).line(land).arc(sign * Math.PI, R, rise).line(land);
  const rb = T.ribbon(W, { openEdges: openSides(params, 2 * land + Math.PI * R) }, { ...look(params), wallSide: sign === 1 ? "right" : "left" });
  const n = clamp(Math.round(num(params.gems, 3)), 0, 5), gems = [];
  for (let i = 0; i < n; i++) gems.push(ribbonPoint(rb, land + Math.PI * R * (0.5 + (i - (n - 1) / 2) * 0.16)));
  const out = { path: [rb], pieces: [], rail: T.rail(), exit: T.exit(W) };
  if (gems.length) out.gems = gems;
  return out;
}

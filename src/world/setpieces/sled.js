// T111: the Snow Mountain sled run (v2 natural path, pure: no Babylon, no DOM).
// sledRun: ONE long winding downhill lane (a single ribbon, 9 m wide by default), curves only (the heading swings in two overlapping
// waves, never a straight stretch and never tighter than a 13 m radius), a calm slope (about 0.14 on average, never above ~0.2) with
// small bumps across the lane, and a flat run-out at the bottom where the sled stops. It carries everything the ride needs in `sled`
// (see logic/sled.js): the centre line, the pad, the stopping point and the obstacles (snowmen and small rocks, each > 30 m apart so
// there is always room to steer round them). Gems: lines and S-curves along the lane.
// params: length (620), drop (86 m down), width (9), swing (32 degrees of heading), runOut (18 flat metres at the end), gems (4 groups
// of 5), obstacles (true), seed (1), color, pits (4; 0 = none).
// T117: a wooden barrier across the lane just past the waiting sled (an invisible tall obox collider piece: she cannot walk down; the
// ride ignores colliders) and PITS: the lane is cut into ribbons with a gap (5 -> 7.5 m, growing) at 4 places, the landing a little
// lower than the take-off. In front of each pit a snow ramp covers part of the lane (4.5 of 9 m, its place varies); the ride logic
// (logic/sled.js) launches the sled from it. Gems: an arc of 3 over every pit along a centred ramp flight, a bonus gem at the ramp's
// edge over two pits. The ribbon before a pit carries `pitAfter` ({ x, y, z, yaw, w, half }, the gap's middle) for the ground (snowGroundGeo.js).
// T120: `sign` (a story script name, e.g. "snow-sign-sled") puts a wooden sign post beside the waiting sled, on the lane's left edge a little before the
// barrier (output `signs`, like windBridge; its disc collider is in `pieces`). The sled button keeps clear of it.
// Snowmen and rocks keep clear of the ramp run-ups and the landings.
import { clamp, num, round, look } from "./util.js";
import { MIN_RADIUS } from "./path.js";
import { SIGN } from "./wind.js";
import { createRide, startRide, stepRide, ridePose, SLED } from "../../logic/sled.js";

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const sm = (u) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
const LAM_A = 88, LAM_B = 43, MIX_B = 0.45; // the two heading waves: wavelengths (m) and the second wave's share
const CURV_K = TAU / LAM_A + MIX_B * (TAU / LAM_B); // peak curvature = swing * CURV_K (the window only softens it)
export const SLED_PAD_S = 5;     // the waiting sled sits this far along the lane
export const SLED_END_GAP = 3;   // the sled stops this far before the lane's end
export const BARRIER_S = SLED_PAD_S + 4.5; // the wooden barrier across the lane (just past the waiting sled)
export const SIGN_S = BARRIER_S - 2, SIGN_LAT = 3.7; // T120: the sign post beside the waiting sled (along the lane, m to the left)
export const PIT_WIDTHS = [5, 6, 7, 7.5];  // m: the gaps, growing along the run
export const RAMP = { len: 5, h: 0.8, zones: [[-4.4, -0.2], [0.1, 4.4], [-4.5, -0.4], [0.5, 4.5]] }; // the ramp in front of each pit: length, height at the lip, lateral range (lat to the right) of the 9 m lane: 4-4.3 m wide, alternating sides, none covers the middle (the sled starts at lat 0, so every ramp needs a little steering)
export const PIT_STEP = 0.35;    // m: the landing side is this much lower than the take-off

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function sledRun(params, cursor) {
  const W = clamp(num(params.width, 9), 7, 14);
  const L = clamp(num(params.length, 620), 200, 1200);
  const drop = clamp(num(params.drop, 86), 10, 200);
  const runOut = clamp(num(params.runOut, 18), 12, 40);
  const rMin = Math.max(MIN_RADIUS, W / 2 + 1);
  const swing = Math.min(clamp(num(params.swing, 32), 5, 45) * DEG, 1 / (rMin * CURV_K * 1.15));
  const yaw0 = cursor.yaw || 0, seed = Math.round(num(params.seed, 1));
  const rnd = rng(seed * 6007 + 11);
  const phA = 0.6 + rnd() * 0.5, phB = 2.1 + rnd();
  const win = (s) => sm(s / 16) * sm((L - s) / 12); // the heading wave fades in over 16 m and out over the last 12 m
  const heading = (s) => yaw0 + win(s) * swing * (Math.sin((TAU * s) / LAM_A + phA) + MIX_B * Math.sin((TAU * s) / LAM_B + phB));

  // plan (x, z) at 0.5 m
  const DS = 0.5, N = Math.round(L / DS);
  const xs = [cursor.x || 0], zs = [cursor.z || 0], yaws = [heading(0)];
  for (let i = 1; i <= N; i++) {
    const m = heading((i - 0.5) * DS);
    xs.push(xs[i - 1] + Math.sin(m) * DS); zs.push(zs[i - 1] + Math.cos(m) * DS); yaws.push(heading(i * DS));
  }
  // height: a gently varying slope that eases out to flat for the run-out, plus small bumps across the lane
  const slopeAt = (s) => (1 + 0.3 * Math.sin((TAU * s) / 140 + 1)) * (1 - sm((s - (L - runOut - 40)) / 40));
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + slopeAt((i - 0.5) * DS) * DS);
  const bumps = [];
  for (let s = 45 + rnd() * 20; s < L - runOut - 35; s += 42 + rnd() * 28) bumps.push(s);
  const y0 = cursor.y || 0;

  // pits: 4 gaps spread along the run, each on the calmest stretch near its target (low curvature over the run-up, the gap and the landing)
  const nPits = clamp(Math.round(num(params.pits, 4)), 0, 4);
  const curv = (s) => Math.abs(heading(s + 0.5) - heading(s - 0.5)); // rad per m
  const cands = []; // per pit: candidate positions (2.5 m grid) near its target, each with the worst curvature over its run-up, gap and landing
  for (let k = 0; k < nPits; k++) {
    const w = PIT_WIDTHS[k], target = 105 + (k * (L - runOut - 100 - 105)) / Math.max(1, nPits - 1), list = [];
    for (let c = target - 35; c <= target + 35; c += 2.5) {
      const s0 = Math.round(c / DS) * DS;
      let worst = 0;
      for (let t = s0 - RAMP.len - 12; t <= s0 + w + 12; t += 1) worst = Math.max(worst, curv(t));
      list.push({ s0, worst });
    }
    cands.push(list);
  }
  let pick = null; // the set of positions (>= 90 m between a landing and the next take-off) with the calmest worst curve, then the calmest total
  const walk = (k, chosen, worst, sum) => {
    if (k === nPits) { if (!pick || worst < pick.worst - 1e-9 || (worst < pick.worst + 1e-9 && sum < pick.sum)) pick = { chosen: chosen.slice(), worst, sum }; return; }
    for (const c of cands[k]) {
      if (k && c.s0 - (chosen[k - 1].s0 + PIT_WIDTHS[k - 1]) < 90) continue;
      chosen.push(c); walk(k + 1, chosen, Math.max(worst, c.worst), sum + c.worst); chosen.pop();
    }
  };
  walk(0, [], 0, 0);
  const pitDefs = pick ? pick.chosen.map((c, k) => ({ k, w: PIT_WIDTHS[k], s0: c.s0, s1: c.s0 + PIT_WIDTHS[k] })) : [];
  const stepsBefore = (i) => pitDefs.filter((p) => i * DS >= p.s1 - 1e-9).length; // landings passed
  const dropMain = drop - pitDefs.length * PIT_STEP; // the steps are part of the total drop
  const ys = cum.map((c, i) => {
    let y = y0 - (dropMain * c) / cum[N] - stepsBefore(i) * PIT_STEP;
    for (const b of bumps) { const d = (i * DS - b) / 1.6; if (Math.abs(d) < 3.5) y += 0.14 * Math.exp(-d * d); }
    return y;
  });
  for (const p of pitDefs) { // inside a gap the line (not drawn) runs straight from the near lip to the far lip
    const ia = Math.round(p.s0 / DS), ib = Math.round(p.s1 / DS);
    for (let i = ia + 1; i < ib; i++) ys[i] = ys[ia] + ((ys[ib] - ys[ia]) * (i - ia)) / (ib - ia);
  }

  const points = xs.map((x, i) => ({ x: round(x), z: round(zs[i]) }));
  const elev = ys.map(round);
  const path = []; // the lane in pieces: one ribbon between pits (open ends at the gaps)
  {
    let from = 0;
    pitDefs.forEach((p, k) => {
      const ia = Math.round(p.s0 / DS), ib = Math.round(p.s1 / DS), ya = ys[ia], yb = ys[ib], yaw = (yaws[ia] + yaws[ib]) / 2;
      path.push({
        type: "ribbon", points: points.slice(from, ia + 1), elev: elev.slice(from, ia + 1), width: round(W), openStart: k > 0, openEnd: true, openEdges: [], ...look(params),
        pitAfter: { x: round((xs[ia] + xs[ib]) / 2), y: round(ya), z: round((zs[ia] + zs[ib]) / 2), yaw: round(yaw), w: round(p.w), half: round(W / 2), yFar: round(yb) },
      });
      from = ib;
    });
    path.push({
      type: "ribbon", points: points.slice(from), elev: elev.slice(from), width: round(W), openStart: pitDefs.length > 0, openEnd: false, openEdges: [], ...look(params),
    });
  }
  const rail = [];
  for (let i = 0; i <= N; i++) if (i % 2 === 0 || i === N) rail.push({ x: points[i].x, y: elev[i], z: points[i].z });

  // a point at arc length s, lateral lat (to the right)
  const at = (s, lat = 0) => {
    const i = clamp(Math.round(s / DS), 0, N), yw = yaws[i];
    return { x: round(xs[i] + Math.cos(yw) * lat), y: round(ys[i]), z: round(zs[i] - Math.sin(yw) * lat) };
  };

  // gems: lines and S-curves
  const groups = clamp(Math.round(num(params.gems, 4)), 0, 8), gems = [], gemS = [];
  for (let g = 0; g < groups; g++) {
    let s0 = 70 + ((L - runOut - 150) * (g + 0.5)) / groups + (rnd() - 0.5) * 20;
    for (let n = 0; n < 40 && pitDefs.some((p) => s0 + 6 > p.s0 - RAMP.len - 24 && s0 - 6 < p.s1 + 12); n++) s0 += 4; // keep the lane gems out of the pits' run-ups and landings
    gemS.push(s0);
    for (let i = 0; i < 5; i++) {
      const lat = g % 2 === 0 ? (g % 4 === 0 ? -1.8 : 1.8) : 2.3 * Math.sin(i * (Math.PI / 2));
      gems.push(at(s0 + (i - 2) * 2.2, lat));
    }
  }

  // obstacles: one about every 30-42 m, never inside a gem group, never on the start or the run-out, lane position random
  const obstacles = [];
  if (params.obstacles !== false) {
    const edge = W / 2 - 1.9;
    for (let s = 62 + rnd() * 10; s < L - runOut - 30; s += 31 + rnd() * 11) {
      const zone = pitDefs.find((p) => s > p.s0 - RAMP.len - 21 && s < p.s1 + 8); // 20 m clear before every ramp, nothing on a landing
      if (zone) { s = zone.s1 + 8 - (31 + 5); continue; } // the next one stands just past the landing
      if (gemS.some((g) => Math.abs(g - s) < 11)) continue;
      const kind = rnd() < 0.62 ? "snowman" : "rock", lat = (rnd() * 2 - 1) * edge;
      const p = at(s, lat);
      obstacles.push({ kind, s: round(s), lat: round(lat), x: p.x, y: p.y, z: p.z, r: kind === "snowman" ? 0.5 : 0.45, h: kind === "snowman" ? 1.9 : 0.45, yaw: round(rnd() * TAU) });
    }
  }

  const endY = ys[N], exit = { x: round(xs[N]), y: round(endY), z: round(zs[N]), yaw: round(yaws[N]), w: W };
  const pad = at(SLED_PAD_S);
  // the ramps: part of the lane, its middle varies from pit to pit (kept inside the lane's soft edges)
  const pits = pitDefs.map((p) => {
    const [z0, z1] = RAMP.zones[p.k % RAMP.zones.length].map((v) => clamp(v, -W / 2, W / 2));
    const ia = Math.round(p.s0 / DS), ib = Math.round(p.s1 / DS);
    return {
      s0: round(p.s0), s1: round(p.s1), w: round(p.w), yaw: round(yaws[ia]), y0: round(ys[ia]), y1: round(ys[ib]),
      ramp: { s0: round(p.s0 - RAMP.len), s1: round(p.s0), lat0: round(z0), lat1: round(z1), h: RAMP.h },
    };
  });
  // the barrier across the lane (an invisible tall collider; the wooden fence is drawn by actors/sled.js)
  const bp = at(BARRIER_S), byaw = yaws[Math.round(BARRIER_S / DS)];
  const barrier = { x: bp.x, y: bp.y, z: bp.z, yaw: round(byaw), s: BARRIER_S, w: round(W + 4), d: 0.8, h: 5.5 };
  const barrierPiece = { type: "obox", barrier: true, x: bp.x, y: round(bp.y + 1.75), z: bp.z, w: barrier.w, d: barrier.d, h: barrier.h, yaw: barrier.yaw };

  const sled = {
    line: rail.map((p) => [p.x, p.y, p.z]), width: W, length: round(L), padS: SLED_PAD_S, endS: round(L - SLED_END_GAP),
    pad: { x: pad.x, y: pad.y, z: pad.z, yaw: round(yaws[Math.round(SLED_PAD_S / DS)]) }, obstacles, pits, barrier,
  };

  // air gems: ride the lane at normal speed, steer onto each ramp's middle, and put 3 gems on the flight (30%, 50% and 70% of
  // the way through the air); over two of the pits one more at the ramp's edge. y = the sled's feet there.
  if (pits.length) {
    const r = createRide(sled);
    startRide(r);
    const flights = [];
    for (let n = 0; n < 60 * 120 && r.phase === "riding"; n++) {
      const pit = pits.find((q) => r.s > q.ramp.s0 - 22 && r.s < q.s1 + 4);
      const mid = pit ? (pit.ramp.lat0 + pit.ramp.lat1) / 2 : 0;
      const steer = pit && r.s < pit.s0 ? clamp((mid - r.lat) * 1.5, -1, 1) : 0;
      stepRide(r, { steer, jumpPressed: false }, 1 / 60);
      if (r.air) { const pose = ridePose(r); (flights[r.air.pit === pits[0] ? 0 : pits.indexOf(r.air.pit)] ||= []).push({ t: r.air.t, T: r.air.T, x: pose.x, y: pose.y, z: pose.z, lat: r.lat }); }
    }
    const flightPoint = (k, f, dlat) => {
      const fl = flights[k] || [], T = fl.length ? fl[0].T : 1;
      const q = fl.reduce((b, c) => (Math.abs(c.t - f * T) < Math.abs(b.t - f * T) ? c : b), fl[0]);
      if (!q) return null;
      if (!dlat) return { x: round(q.x), y: round(q.y), z: round(q.z) };
      const i = clamp(Math.round(pits[k].s0 / DS), 0, N), yw = yaws[i]; // sideways in the lane frame
      return { x: round(q.x + Math.cos(yw) * dlat), y: round(q.y), z: round(q.z - Math.sin(yw) * dlat) };
    };
    pits.forEach((pit, k) => {
      for (const f of [0.3, 0.5, 0.7]) { const g = flightPoint(k, f, 0); if (g) gems.push({ ...g, arc: true }); }
      if (k % 2 === 1) { // a bonus at the ramp's edge, on the side with more room
        const mid = (pit.ramp.lat0 + pit.ramp.lat1) / 2, g = flightPoint(k, 0.55, mid > 0 ? -1.8 : 1.8);
        if (g) gems.push({ ...g, arc: true, bonus: true });
      }
    });
  }
  const pieces = [barrierPiece], signs = [];
  if (params.sign) { // T120: a post on the left edge of the lane, 2 m before the barrier, its board facing back up the lane (towards the walker coming in)
    const sp = at(SIGN_S, -SIGN_LAT), sy = yaws[Math.round(SIGN_S / DS)];
    signs.push({ id: String(params.sign), script: String(params.sign), x: sp.x, y: sp.y, z: sp.z, yaw: round(sy + Math.PI), r: SIGN.r });
    pieces.push({ type: "disc", x: sp.x, y: round(sp.y + SIGN.h / 2), z: sp.z, r: SIGN.r, h: SIGN.h, barrier: true, sign: true });
  }
  return { path, pieces, rail, gems, sled, exit, ...(signs.length ? { signs } : {}) };
}

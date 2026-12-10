// T111: the Snow Mountain sled run (v2 natural path, pure: no Babylon, no DOM).
// sledRun: ONE long winding downhill lane (a single ribbon, 9 m wide by default), curves only (the heading swings in two overlapping
// waves, never a straight stretch and never tighter than a 13 m radius), a calm slope (about 0.14 on average, never above ~0.2) with
// small bumps across the lane, and a flat run-out at the bottom where the sled stops. It carries everything the ride needs in `sled`
// (see logic/sled.js): the centre line, the pad, the stopping point and the obstacles (snowmen and small rocks, each > 30 m apart so
// there is always room to steer round them). Gems: lines and S-curves along the lane.
// params: length (620), drop (86 m down), width (9), swing (32 degrees of heading), runOut (18 flat metres at the end), gems (4 groups
// of 5), obstacles (true), seed (1), color.
import { clamp, num, round, look } from "./util.js";
import { MIN_RADIUS } from "./path.js";

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const sm = (u) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
const LAM_A = 88, LAM_B = 43, MIX_B = 0.45; // the two heading waves: wavelengths (m) and the second wave's share
const CURV_K = TAU / LAM_A + MIX_B * (TAU / LAM_B); // peak curvature = swing * CURV_K (the window only softens it)
export const SLED_PAD_S = 5;     // the waiting sled sits this far along the lane
export const SLED_END_GAP = 3;   // the sled stops this far before the lane's end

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
  const ys = cum.map((c, i) => {
    let y = y0 - (drop * c) / cum[N];
    for (const b of bumps) { const d = (i * DS - b) / 1.6; if (Math.abs(d) < 3.5) y += 0.14 * Math.exp(-d * d); }
    return y;
  });

  const points = xs.map((x, i) => ({ x: round(x), z: round(zs[i]) }));
  const elev = ys.map(round);
  const rb = {
    type: "ribbon", points, elev, width: round(W), openStart: false, openEnd: false, openEdges: [], ...look(params),
  };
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
    const s0 = 70 + ((L - runOut - 150) * (g + 0.5)) / groups + (rnd() - 0.5) * 20;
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
      if (gemS.some((g) => Math.abs(g - s) < 11)) continue;
      const kind = rnd() < 0.62 ? "snowman" : "rock", lat = (rnd() * 2 - 1) * edge;
      const p = at(s, lat);
      obstacles.push({ kind, s: round(s), lat: round(lat), x: p.x, y: p.y, z: p.z, r: kind === "snowman" ? 0.5 : 0.45, h: kind === "snowman" ? 1.9 : 0.45, yaw: round(rnd() * TAU) });
    }
  }

  const endY = ys[N], exit = { x: round(xs[N]), y: round(endY), z: round(zs[N]), yaw: round(yaws[N]), w: W };
  const pad = at(SLED_PAD_S);
  const sled = {
    line: rail.map((p) => [p.x, p.y, p.z]), width: W, length: round(L), padS: SLED_PAD_S, endS: round(L - SLED_END_GAP),
    pad: { x: pad.x, y: pad.y, z: pad.z, yaw: round(yaws[Math.round(SLED_PAD_S / DS)]) }, obstacles,
  };
  return { path: [rb], pieces: [], rail, gems, sled, exit };
}

// Set pieces with moving parts: movingPlatform, rollingLane. Pure (no Babylon/DOM).
// Besides { pieces, rail, exit } they return `movers` (moving platform defs) or `rollers` (rolling lane defs);
// see logic/movers.js for both shapes. The assembler collects them into stage.movers / stage.rollers.
import { frame, floorRun, look, clamp, num, round } from "./util.js";
import { MOVER, ROLL } from "../../logic/movers.js";

const widthOf = (p, d = 6) => clamp(num(p.width, d), 2, 30);

// A gap with a leaf platform sliding back and forth across it, with a short floor before and after.
// The platform touches the near floor at one end of its slide and the far floor at the other, so Mikoy can
// walk on and walk off. params: lead (3, floor before), tail (3, floor after), platform (3, length along the
// path), platformWidth (3), travel (3, slide distance), period (6, one full back-and-forth, 4-6 s),
// phase (0, seconds added to game time), width (6, floor width), walls (true), color.
// Slide speed is kept <= 1.5 m/s by shortening `travel` when needed; the ends pause 0.8 s.
export function movingPlatform(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params);
  const walls = params.walls !== false;
  const lead = clamp(num(params.lead, 3), 1, 50);
  const tail = clamp(num(params.tail, 3), 1, 50);
  const P = clamp(num(params.platform, 3), 2, 6);
  const PW = clamp(num(params.platformWidth, 3), 2, W);
  const period = clamp(num(params.period, 6), MOVER.minPeriod, MOVER.maxPeriod);
  const maxTravel = MOVER.maxSpeed * (period / 2 - MOVER.pause);
  const travel = round(clamp(num(params.travel, 3), 1, maxTravel));
  const gap = P + travel;
  const top = F.y;
  const pieces = [
    ...floorRun(F, 0, lead, W, top, walls, look(params)),
    ...floorRun(F, lead + gap, lead + gap + tail, W, top, walls, look(params)),
  ];
  const a = F.point(lead + P / 2), b = F.point(lead + P / 2 + travel);
  const mover = {
    from: a, to: b,
    w: round(F.alongX ? P : PW), h: 0.4, d: round(F.alongX ? PW : P),
    period, pause: MOVER.pause, phase: num(params.phase, 0),
  };
  if (params.color) mover.color = params.color;
  const end = lead + gap + tail;
  return { pieces, rail: [F.point(0), F.point(end)], movers: [mover], exit: F.cursor(end, 0, 0, 0, W) };
}

// A walled lane where one log at a time appears at the far end, shakes for 1.5 s, then rolls slowly toward
// the start (where Mikoy comes from). Jump over it or shoot it (1 hit). params: length (16, 10-40),
// width (6), speed (2, 1-3 m/s), radius (0.4, log radius, 0.3-0.5), rest (2, seconds between logs),
// walls (true), color.
export function rollingLane(params, cursor) {
  const F = frame(cursor);
  const W = widthOf(params);
  const L = clamp(num(params.length, 16), 10, 40);
  const top = F.y;
  const radius = clamp(num(params.radius, 0.4), 0.3, 0.5);
  const roller = {
    from: F.point(L - 1.2), to: F.point(0.6),
    length: round(Math.max(1, W - 1)),
    radius,
    speed: clamp(num(params.speed, 2), ROLL.minSpeed, ROLL.maxSpeed),
    rest: clamp(num(params.rest, ROLL.rest), 1, 10),
  };
  return {
    pieces: floorRun(F, 0, L, W, top, params.walls !== false, look(params)),
    rail: [F.point(0), F.point(L)],
    rollers: [roller],
    exit: F.cursor(L, 0, 0, 0, W),
  };
}

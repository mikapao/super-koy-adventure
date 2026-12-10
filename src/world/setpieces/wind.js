// T112: the Snow Mountain wind bridge (v2 natural path, pure: no Babylon, no DOM).
// windBridge = a flat landing with a rock wind-break wall, a short plank bridge, and a second landing with another wall, all in one
// straight line; the whole thing is one wind zone (logic/wind.js) that pushes sideways in gusts. The curving approach comes from the
// sections before it in the stage file.
//   landing A (9 m) : wall on the windward side (lee = calm air), gems in its lee
//   bridge (length, <= 12 m, 3.6 m wide): rope rails. rails "full" = closed both sides (a gust only presses her against the rail);
//                   rails "gaps" = the rail on the LEE side (where the wind blows towards) has gaps, so she can be blown off
//                   (the normal fall rule: back to the last safe spot, hearts unchanged)
//   landing B (7 m) : wall, gems on the far side
// params: length (10, 6-12), width (3.6, 3-5), rails ("full" | "gaps", default "full"), blow ("right" | "left": the way the wind
// blows, default "right"), strength (m/s, default WIND.strength), phase (s, the zone's offset in the cycle, default 0), gems (true),
// landing (6 m wide), color. Output: the usual piece fields plus `wind` = [zone] (see logic/wind.js; assemble.js collects it).
import { clamp, num, round, look } from "./util.js";
import { createTracer, frame2 } from "./path.js";
import { WIND } from "../../logic/wind.js";

export const WIND_BRIDGE = { landA: 9, landB: 7, landW: 6, wallHeight: 2.3, wallThick: 1.2, wallGap: 0.15 };

export function windBridge(params, cursor) {
  const B = WIND_BRIDGE;
  const L = clamp(num(params.length, 10), 6, 12);
  const W = clamp(num(params.width, 3.6), 3, 5);
  const bs = params.blow === "left" ? -1 : 1;           // +1 = the wind blows to the right of the path
  const leeSide = bs === 1 ? "right" : "left";           // the side she is blown towards
  const total = B.landA + L + B.landB;
  const F = frame2(cursor);
  const T = createTracer(cursor);
  const path = [];
  const ext = look(params);
  T.line(B.landA); path.push(T.ribbon(B.landW, {}, ext));
  const open = [];
  if (params.rails === "gaps") { // the lee rail: a short rail piece at each end and one in the middle, gaps between
    const a = 2.2, b = L / 2 - 0.9, c = L / 2 + 0.9, d = L - 2.2;
    open.push({ from: a, to: b, side: leeSide }, { from: c, to: d, side: leeSide });
  }
  T.line(L); path.push(T.ribbon(W, { openEdges: open }, { ...look(params, "platform"), bridge: true }));
  T.line(B.landB); path.push(T.ribbon(B.landW, {}, ext));

  // shelters: a long wall and a taller boulder-block behind it, on the windward side, just outside the landing's closed edge
  const lw = B.landW / 2 + B.wallGap, wl = -bs; // windward lateral sign (lat > 0 = right)
  const pieces = [], shelters = [];
  const wall = (s0, s1) => {
    const top = F.y + B.wallHeight, bot = F.y - 1;
    const a0 = wl * lw, a1 = wl * (lw + B.wallThick), b0 = wl * lw, b1 = wl * (lw + B.wallThick + 0.5);
    const lo = (x, y) => [Math.min(x, y), Math.max(x, y)];
    const [al0, al1] = lo(a0, a1), [bl0, bl1] = lo(b0, b1);
    const cut = s0 + (s1 - s0) * 0.62;
    pieces.push(F.obox(s0, cut, al0, al1, top, bot, { wall: true, shelter: true }));
    pieces.push(F.obox(cut - 0.6, s1, bl0, bl1, top + 0.9, bot, { wall: true, shelter: true }));
    const c = F.point((s0 + s1) / 2, wl * (lw + B.wallThick / 2));
    shelters.push({ x: c.x, z: c.z, hl: round((s1 - s0) / 2), ht: round(B.wallThick / 2), tx: round(F.f[0]), tz: round(F.f[1]) });
  };
  wall(1, 7.2);
  wall(B.landA + L + 0.6, B.landA + L + B.landB - 1.2);

  const gems = [];
  if (params.gems !== false) {
    for (const s of [2.8, 4.1, 5.4]) { const p = F.point(s, wl * 1.6); gems.push({ x: p.x, y: p.y, z: p.z }); } // in the lee of wall A
    for (const s of [B.landA + L + 1.2 + 0.0, B.landA + L + 2.6, B.landA + L + 4.0]) { const p = F.point(s, 0); gems.push({ x: p.x, y: p.y, z: p.z }); } // the far side
  }

  const c = F.point(total / 2);
  const dir = [F.r[0] * bs, F.r[1] * bs];
  const wind = [{
    x: c.x, y: c.y, z: c.z, yaw: round(F.yaw), hl: round(total / 2), hw: round(B.landW / 2 + B.wallGap + B.wallThick + 0.8),
    dirX: round(dir[0]), dirZ: round(dir[1]), strength: clamp(num(params.strength, WIND.strength), 0.5, 4), phase: num(params.phase, 0),
    shelters, rails: params.rails === "gaps" ? "gaps" : "full", bridgeFrom: B.landA, bridgeTo: B.landA + L,
  }];
  return { path, pieces, rail: T.rail(), gems, wind, exit: T.exit(B.landW) };
}

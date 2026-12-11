// T112: the Snow Mountain wind bridge (v2 natural path, pure: no Babylon, no DOM).
// T116 (owner): NO rails and NO wind-break walls. windBridge = a flat landing, a short plank bridge with both edges open, and a second
// landing, all in one straight line. The wind zone (logic/wind.js) covers the bridge DECK only (a little wider than the deck, so she is still
// pushed when she is already falling); the landings are calm: the safe place to wait for the calm. The curving approach comes from the
// sections before it in the stage file.
//   landing A (9 m) : calm, gems on the windward side; a wooden sign post stands on the lee side when `sign` is set
//   bridge (length, <= 12 m, 3.6 m wide): open on both sides, a gust can blow her off (the normal fall rule: back to the last safe spot,
//                   hearts unchanged; main.js never takes a safe spot on the deck, so that spot is on a landing)
//   landing B (7 m) : calm, gems on the far side
// params: length (10, 6-12), width (3.6, 3-5), blow ("right" | "left": the way the wind blows, default "right"), strength (m/s, default
// WIND.strength), phase (s, the zone's offset in the cycle, default 0), gems (true), sign (a story script name, e.g. "snow-sign-wind": a
// sign post on landing A that opens that script), landing (6 m wide), color. `rails` is accepted and ignored.
// Output: the usual piece fields plus `wind` = [zone] (see logic/wind.js; assemble.js collects it) and `signs` = [sign] (see signPost).
import { clamp, num, round, look } from "./util.js";
import { createTracer, frame2 } from "./path.js";
import { WIND } from "../../logic/wind.js";

export const WIND_BRIDGE = { landA: 9, landB: 7, landW: 6, zoneMargin: 2.2 };

// A wooden sign post on the ground at `s` m along frame F and `lat` m to the right (lat > 0 = right), its board facing back along the path
// (towards a walker coming in). Returns { id, script, x, y, z, yaw (the board faces (sin yaw, cos yaw)), r (the solid post), piece (the
// invisible disc collider: type "disc" + barrier, so the stage chunks do not draw it) }.
export const SIGN = { r: 0.38, h: 3, near: 2.4 };
export function signPost(F, script, s, lat, id) {
  const p = F.point(s, lat);
  return {
    id: String(id || script), script: String(script), x: p.x, y: p.y, z: p.z, yaw: round(F.yaw + Math.PI), r: SIGN.r,
    piece: F.disc(s, lat, SIGN.r, F.y + SIGN.h, SIGN.h, { barrier: true, sign: true }),
  };
}

export function windBridge(params, cursor) {
  const B = WIND_BRIDGE;
  const L = clamp(num(params.length, 10), 6, 12);
  const W = clamp(num(params.width, 3.6), 3, 5);
  const bs = params.blow === "left" ? -1 : 1;           // +1 = the wind blows to the right of the path
  const wl = -bs;                                       // windward lateral sign (lat > 0 = right)
  const F = frame2(cursor);
  const T = createTracer(cursor);
  const path = [];
  const ext = look(params);
  T.line(B.landA); path.push(T.ribbon(B.landW, {}, ext));
  // the deck: both edges open along its whole length (no rails, no barrier: the wind can push her off)
  const open = [{ from: 0, to: L, side: "both" }];
  T.line(L); path.push(T.ribbon(W, { openEdges: open }, { ...look(params, "platform"), bridge: true }));
  T.line(B.landB); path.push(T.ribbon(B.landW, {}, ext));

  const gems = [];
  if (params.gems !== false) {
    for (const s of [2.8, 4.1, 5.4]) { const p = F.point(s, wl * 1.6); gems.push({ x: p.x, y: p.y, z: p.z }); } // landing A, on the windward side
    for (const s of [B.landA + L + 1.2, B.landA + L + 2.6, B.landA + L + 4.0]) { const p = F.point(s, 0); gems.push({ x: p.x, y: p.y, z: p.z }); } // the far side
  }

  const signs = [], pieces = [];
  if (params.sign) { // on the lee side of landing A, beside the path, just before the deck
    const sg = signPost(F, params.sign, B.landA - 2.6, -wl * 2.3, params.sign);
    pieces.push(sg.piece); delete sg.piece; signs.push(sg);
  }

  const c = F.point(B.landA + L / 2);
  const dir = [F.r[0] * bs, F.r[1] * bs];
  const wind = [{
    x: c.x, y: c.y, z: c.z, yaw: round(F.yaw), hl: round(L / 2), hw: round(W / 2 + B.zoneMargin),
    dirX: round(dir[0]), dirZ: round(dir[1]), strength: clamp(num(params.strength, WIND.strength), 0.5, 4), phase: num(params.phase, 0),
    bridgeFrom: 0, bridgeTo: round(L), deckHalf: round(W / 2), landA: B.landA, landB: B.landB,
  }];
  return { path, pieces, rail: T.rail(), gems, wind, ...(signs.length ? { signs } : {}), exit: T.exit(B.landW) };
}

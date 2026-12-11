// T113: the Snow Mountain crystal light puzzles (v2 natural path, pure: no Babylon, no DOM).
// crystalBridge = a wide landing with a row of ice crystals on stone pedestals near the chasm edge, a 24 m chasm (no floor: a fall = the
//   normal respawn at the last safe spot) and a far landing. The crystal ice bridge (side rails, 8 segments) is NOT part of `pieces`: it is in
//   the puzzle def (`crystals[0].bridge.segs[i].pieces`) and the game adds each grown segment to the collision world (logic/crystals.js).
// crystalDoor = a wide landing in the ice cave with a row of crystals and a sealed ice door across the whole width (the blocker pieces are
//   in the def `door.pieces`, not in `pieces`; removed when the puzzle is solved). T114 (cave look and icicles): the door spot is the
//   straight `doorAt` m into this section; leave the 12 m wide, 22 m long landing clear (the crystals stand left and right of the walk line).
// Output: the usual piece fields plus `crystals` = [puzzle def] (assemble.js collects them into stage.crystals).
//   def = { id, kind, x, y, z, yaw (the row's centre and the path heading), ref (the gap centre / the door: where the rail progress of the
//   puzzle is measured), order (crystal ids in the order to shoot), crystals [{ x, y (pedestal top), z, color, lat }], bridge | door }
// params: length (bridge: 24), crystals (3 or 4), order (optional array), id, sign (T116: a story script name, e.g. "snow-sign-crystal": a sign post on the near
//   landing, beside the path before the crystals, that opens that script; output `signs`, see wind.js signPost).
import { clamp, num, round } from "./util.js";
import { createTracer, frame2 } from "./path.js";
import { signPost } from "./wind.js";

export const CRYSTAL_SET = {
  landW: 12, landNear: 12, landFar: 7, rowAt: 8.8, pedestal: 0.95, pedW: 0.9,
  deck: 0.6, bridgeW: 3.6, segs: 8, railH: 0.95, railT: 0.28,
  doorLand: 22, doorAt: 17, doorRow: 12.2, doorT: 1.0, doorH: 3.8,
  nearR: 16,
};
// Where the crystals stand across the landing (lat > 0 = right): the middle stays free for the walk line. Colour ids 0 blue, 1 pink, 2 yellow, 3 green.
const LAT = { 3: [-4.6, 3.1, 4.9], 4: [-5.2, -3.0, 3.0, 5.2] };
// The row bends towards her (outer crystals nearer), so a shot at an outer one never passes through an inner one.
const ALONG = { 3: [-0.8, 0.4, -1.0], 4: [-1.2, 0, 0, -1.2] };
const ORDER = { 3: [1, 2, 0], 4: [2, 0, 3, 1] };
const DOOR_ORDER = [3, 1, 0, 2];

// the crystal row + pedestals at `s` m along frame F (pieces: pedestal oboxes, defs: the crystals)
function crystalRow(F, n, s, ids) {
  const C = CRYSTAL_SET, lats = LAT[n], h = C.pedW / 2, pieces = [], crystals = [];
  for (let i = 0; i < n; i++) {
    const ss = s + ALONG[n][i], lat = lats[i];
    pieces.push(F.obox(ss - h, ss + h, lat - h, lat + h, F.y + C.pedestal, F.y - 1, { wall: true, pedestal: true }));
    const p = F.point(ss, lat);
    crystals.push({ x: p.x, y: round(F.y + C.pedestal), z: p.z, color: ids ? ids[i] : i, lat: round(lat) });
  }
  return { pieces, crystals };
}

function orderOf(params, n, dflt) {
  if (Array.isArray(params.order) && params.order.length === n && params.order.every((v) => Number.isInteger(v) && v >= 0 && v < n) && new Set(params.order).size === n) return params.order.slice();
  return dflt.slice();
}

export function crystalBridge(params, cursor) {
  const C = CRYSTAL_SET;
  const L = clamp(num(params.length, 24), 8, 40);
  const n = params.crystals === 4 ? 4 : 3;
  const T = createTracer(cursor);
  const path = [];
  T.line(C.landNear); path.push(T.ribbon(C.landW, { openEnd: true }, {}));
  const edge = T.exit(); // cursor at the chasm's near lip
  const F = frame2(cursor), E = frame2(edge);
  const row = crystalRow(F, n, C.rowAt);
  const signs = [];
  if (params.sign) { const sg = signPost(F, params.sign, 3.4, -2.4, params.sign); row.pieces.push(sg.piece); delete sg.piece; signs.push(sg); } // T116: beside the walk line, the crystals ahead
  T.skip(L);
  T.line(C.landFar); path.push(T.ribbon(C.landW, { openStart: true }, {}));

  // the ice bridge: `segs` segments from the near lip over the chasm, deck 3.6 m wide with a rail along both sides
  const W = C.bridgeW, hw = W / 2, per = L / C.segs, y = E.y, segs = [];
  for (let i = 0; i < C.segs; i++) {
    const s0 = i * per - (i === 0 ? 0.4 : 0), s1 = (i + 1) * per + (i === C.segs - 1 ? 0.4 : 0.02), pieces = [];
    pieces.push(E.obox(s0, s1, -hw, hw, y, y - C.deck, { ice: true, crystalBridge: true }));
    pieces.push(E.obox(s0, s1, -hw, -hw + C.railT, y + C.railH, y - C.deck, { wall: true, crystalBridge: true }));
    pieces.push(E.obox(s0, s1, hw - C.railT, hw, y + C.railH, y - C.deck, { wall: true, crystalBridge: true }));
    segs.push({ s0: round(i * per), s1: round((i + 1) * per), pieces });
  }
  const o = E.point(0), mid = E.point(L / 2), rc = F.point(C.rowAt);
  const def = {
    id: String(params.id || "bridge"), kind: "bridge", x: rc.x, y: rc.y, z: rc.z, yaw: round(F.yaw), nearR: C.nearR,
    ref: { x: mid.x, y: mid.y, z: mid.z }, order: orderOf(params, n, ORDER[n]), crystals: row.crystals,
    bridge: { x: o.x, y: o.y, z: o.z, yaw: round(E.yaw), length: round(L), width: W, deck: C.deck, railH: C.railH, railT: C.railT, segs },
  };
  const gems = [];
  if (params.gems !== false) for (const s of [L * 0.33, L * 0.66]) { const p = E.point(s); gems.push({ x: p.x, y: p.y, z: p.z }); } // on the deck: a reason to cross
  return { path, pieces: row.pieces, rail: T.rail(), gems, crystals: [def], ...(signs.length ? { signs } : {}), exit: T.exit(C.landW) };
}

export function crystalDoor(params, cursor) {
  const C = CRYSTAL_SET;
  const T = createTracer(cursor);
  T.line(C.doorLand);
  const path = [T.ribbon(C.landW, {}, {})];
  const F = frame2(cursor);
  const row = crystalRow(F, 4, C.doorRow, [0, 1, 2, 3]);
  const hw = C.landW / 2 + 0.6, s0 = C.doorAt, s1 = C.doorAt + C.doorT;
  const blockers = [F.obox(s0, s1, -hw, hw, F.y + C.doorH, F.y - 1, { wall: true, crystalDoor: true })];
  const c = F.point((s0 + s1) / 2), rc = F.point(C.doorRow);
  const def = {
    id: String(params.id || "door"), kind: "door", x: rc.x, y: rc.y, z: rc.z, yaw: round(F.yaw), nearR: C.nearR,
    ref: { x: c.x, y: c.y, z: c.z }, order: orderOf(params, 4, DOOR_ORDER), crystals: row.crystals,
    door: { x: c.x, y: c.y, z: c.z, yaw: round(F.yaw), w: round(2 * hw), h: C.doorH, t: C.doorT, pieces: blockers },
  };
  return { path, pieces: row.pieces, rail: T.rail(), crystals: [def], exit: T.exit(C.landW) };
}

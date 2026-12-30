// T161: Magic Puppupping's castle stage (public/stages/candy-castle.json; design team/plans/castle-boss.md sections 1 and 2.1). Pure: no Babylon,
// no DOM, tested in Node (tests/castle-stage.test.mjs). The layout numbers live in the stage file's "castle" block (written by the generator
// team/reports/T161-shots/tools/make-castle.mjs); every function here reads them, so the generator, the game (main.js, castle.js) and the
// tests build the same colliders, rail, arena def, door and keys.
//
// World axes as everywhere: x = east, z = north (+z = toward the castle and, inside, toward the curtain), y = up; heading 0 = +z. The walking
// floor is y = 0 everywhere (the theatre stage floor is 2 x 0.14 m higher). Koy walks north:
//   dock (round, the balloon on its pegs, checkpoint 1)  ->  pier (a candy ribbon over the clouds, closed edges)  ->  forecourt (a walled
//   terrace on the island in front of the castle)  ->  the keyhole door in the front wall  ->  the hallway  ->  the theatre hall (checkpoint 2
//   at its entrance; the round stage at the origin, the curtain at +z, the seat rows at -z).
// The stage file is a raw-pieces rail stage (no sections): every collider is a `barrier` piece (the chunks draw nothing; castle.js draws it all),
// the pier is one barrier ribbon. stage.js needs a goal: the castle has none (T163 ends it at the balloon), so the file's goal is parked far
// under the theatre (HIDDEN_GOAL_Y), out of reach and out of view.
import { balloonPlan, atBalloon } from "./hubPlan.js";
import { SPOKES } from "../../logic/dessertKeys.js";

export const CASTLE_STAGE = "candy-castle";
export const HIDDEN_GOAL_Y = -400;
const DEG = Math.PI / 180;
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

/** The default layout (the generator writes it, possibly tuned, into json.castle). Metres. */
export const CASTLE_LAYOUT = {
  slab: 0.3,                                                     // floor slabs: colliders from -slab to 0
  stage: { x: 0, z: 0, r: 8, ring: 0.9, step: 0.14 },            // the round stage (top 2 x step), its step ring (r + ring, top step)
  hall: { x0: -16, x1: 16, z0: -22, z1: 12, h: 13, wall: 1.0, guard: 0.3 }, // the theatre hall's inside
  curtain: { z: 9.6, t: 0.6, half: 11, h: 10.5, guard: 0.25 },                // the proscenium wall (its front face) and the curtain opening in it
  seats: { blocks: [[-14.6, -5.1], [-2.7, 2.7], [5.1, 14.6]], front: -11.8, rowD: 1.9, rows: 4, seatW: 0.9, rake: 0.14, wallH: 1.8, giant: 3 },
  entry: { half: 2.5, h: 6.2 },                                  // the hall's doorway in its back wall (z = hall.z0)
  hallway: { z0: -37, z1: -22, half: 2.5, recess: 0.15, h: 6.8, wall: 0.8, rib: 3.75 },
  front: { z0: -38.2, z1: -37.0, half: 18, h: 12, guard: 0.3 }, // the castle's front wall (its collider reaches guard m in front of its face)
  door: { half: 2.2, hinge: 2.05, leafH: 4.6, archR: 2.2, surround: 1.1, z: -37.6, t: 0.25, open: 90, plaqueR: 2.75, plaque: 0.34, near: 2.4, stand: 1.4 },
  forecourt: { half: 9, z0: -47, z1: -38.2, opening: 2.3, wallT: 0.3, wallH: 3 },
  island: { x: 0, z: -12, r: 40, top: -0.3, tip: -52 },
  pier: { width: 4, step: 1.5, swing: 8, overlap: 0.6 },
  dock: { x: 0, z: -172.5, r: 7, opening: 2.3, wallT: 0.3, wallH: 3 },
  balloon: { x: -3.2, z: -174.2, door: 45 },                    // (hubPlan.js bearings: door 45 = its opening faces north-east, toward the pier)
  cauldron: { x: 8.0, z: 6.9, r: 1.3, h: 2.7 },
  propBox: { x: -8.2, z: 6.9, w: 2.0, d: 1.6, h: 2.2 },          // the magic-show trunk on the other side (a collider)
  spawn: { x: 1.0, z: -171.4 },
  cp1: { x: 2.0, z: -170.6 },                                    // (1 m right of the rail: its totem stands on the right, away from the balloon)
  cp2: { x: 0, z: -20.6 },
  aisle: 3.9,                                                    // the right aisle's middle (x): the rail walks down it to the stage
  arenaSpot: { x: 0, z: -4.5 },                                  // dev &cp=arena: on the stage floor, facing the curtain
  cloudY: -46,
  killY: -14,
  smokeN: 26,
};

// ---------------------------------------------------------------------------------------------------------------------------------------
// the pier (a closed ribbon from the dock to the forecourt: an S over the clouds, level, straight out of the dock and into the forecourt)
export function pierPoints(L) {
  const P = L.pier, z0 = L.dock.z + L.dock.r - P.overlap, z1 = L.forecourt.z0 + P.overlap, n = Math.ceil((z1 - z0) / P.step), out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push({ x: r3(P.swing * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u)), z: r3(z0 + (z1 - z0) * u) });
  }
  return out;
}
export const pierPiece = (L) => ({ type: "ribbon", points: pierPoints(L), width: L.pier.width, y: 0, openStart: true, openEnd: true, barrier: true, castle: "pier" });

const obox = (x, z, w, d, y0, y1, extra = {}) => ({ type: "obox", x: r3(x), y: r3((y0 + y1) / 2), z: r3(z), w: r3(w), h: r3(y1 - y0), d: r3(d), yaw: 0, barrier: true, ...extra });
const rectBox = (x0, x1, z0, z1, y0, y1, extra) => obox((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y0, y1, extra);
// a ring of wall boxes round (cx, cz) at radius r (centre line), thickness t, from bearing a0 to a1 (degrees, game bearings: 0 = +z, 90 = +x)
function ringWall(cx, cz, r, t, a0, a1, y0, y1, tag) {
  const out = [], n = Math.max(1, Math.ceil((a1 - a0) / 12));
  for (let k = 0; k < n; k++) {
    const b0 = (a0 + ((a1 - a0) * k) / n) * DEG, b1 = (a0 + ((a1 - a0) * (k + 1)) / n) * DEG, bm = (b0 + b1) / 2;
    const L = 2 * (r + t / 2) * Math.sin((b1 - b0) / 2) + 0.06;
    out.push({ type: "obox", x: r3(cx + Math.sin(bm) * r), y: r3((y0 + y1) / 2), z: r3(cz + Math.cos(bm) * r), w: r3(L), h: r3(y1 - y0), d: r3(t), yaw: r3(bm), barrier: true, wall: true, castle: tag });
  }
  return out;
}

/** The static colliders (everything but the door, which castleDoorPieces adds shut or open, and the checkpoint totems, which main.js adds). */
export function castlePieces(L) {
  const s = L.slab, out = [];
  const floor = (x0, x1, z0, z1, tag) => out.push(rectBox(x0, x1, z0, z1, -s, 0, { castle: tag }));
  const wall = (x0, x1, z0, z1, y1, tag, y0 = -s) => out.push(rectBox(x0, x1, z0, z1, y0, y1, { wall: true, castle: tag }));
  // ---- the dock (a round deck, a ring of railing walls with the pier's opening to the north) ----
  const D = L.dock, open = Math.asin(D.opening / D.r) / DEG;
  out.push({ type: "disc", x: D.x, y: r3(-s / 2), z: D.z, r: D.r + 0.3, h: s, barrier: true, castle: "dock" });
  out.push(...ringWall(D.x, D.z, D.r, D.wallT, open, 360 - open, -s, D.wallH, "dockWall"));
  // ---- the pier ----
  out.push(pierPiece(L));
  // ---- the forecourt (walled on three sides; the pier's opening in its south wall) ----
  const F = L.forecourt, h = F.wallT / 2;
  floor(-F.half, F.half, F.z0, F.z1, "forecourt");
  wall(-F.half - h, -F.half + h, F.z0, F.z1, F.wallH, "forecourtWall");
  wall(F.half - h, F.half + h, F.z0, F.z1, F.wallH, "forecourtWall");
  wall(-F.half - h, -F.opening, F.z0 - h, F.z0 + h, F.wallH, "forecourtWall");
  wall(F.opening, F.half + h, F.z0 - h, F.z0 + h, F.wallH, "forecourtWall");
  // ---- the front wall with the door opening; the threshold under the door ----
  const W = L.front, Dr = L.door;
  wall(-W.half, -Dr.half, W.z0 - W.guard, W.z1, W.h, "frontWall");
  wall(Dr.half, W.half, W.z0 - W.guard, W.z1, W.h, "frontWall");
  floor(-Dr.half, Dr.half, W.z0, W.z1, "threshold");
  // ---- the hallway: its floor runs under the recessed wall faces; the walls' colliders stand at the rib line ----
  const H = L.hallway, hx = H.half + H.recess;
  floor(-hx, hx, H.z0, H.z1, "hallway");
  wall(-H.half - H.wall, -H.half, H.z0, H.z1 - L.hall.wall, H.h, "hallwayWall");
  wall(H.half, H.half + H.wall, H.z0, H.z1 - L.hall.wall, H.h, "hallwayWall");
  // ---- the theatre hall: floor, walls (the doorway in the back wall), the proscenium wall, the seat blocks, the stage, the props ----
  const A = L.hall, t = A.wall;
  floor(A.x0, A.x1, A.z0, A.z1, "hallFloor");
  wall(A.x0 - t, A.x0 + A.guard, A.z0 - t, A.z1 + t, A.h, "hallWall"); // (the side walls' colliders reach guard m in: the pilasters, the dado)
  wall(A.x1 - A.guard, A.x1 + t, A.z0 - t, A.z1 + t, A.h, "hallWall");
  wall(A.x0, -L.entry.half, A.z0 - t, A.z0, A.h, "hallWall");
  wall(L.entry.half, A.x1, A.z0 - t, A.z0, A.h, "hallWall");
  wall(A.x0, A.x1, A.z1, A.z1 + t, A.h, "hallWall");
  wall(A.x0, A.x1, L.curtain.z - L.curtain.guard, L.curtain.z + L.curtain.t, A.h, "curtainWall"); // (the gold frame stands proud of it)
  const S = L.seats, back = S.front - S.rows * S.rowD;
  for (const [x0, x1] of S.blocks) wall(x0, x1, back, S.front, S.wallH, "seats");
  const St = L.stage;
  out.push({ type: "disc", x: St.x, y: r3((St.step - s) / 2), z: St.z, r: St.r + St.ring, h: r3(St.step + s), barrier: true, castle: "stageRing" });
  out.push({ type: "disc", x: St.x, y: r3((2 * St.step - s) / 2), z: St.z, r: St.r, h: r3(2 * St.step + s), barrier: true, castle: "stage" });
  const C = L.cauldron;
  out.push({ type: "disc", x: C.x, y: r3((C.h - s) / 2), z: C.z, r: C.r, h: r3(C.h + s), barrier: true, wall: true, castle: "cauldron" });
  const B = L.propBox;
  wall(B.x - B.w / 2, B.x + B.w / 2, B.z - B.d / 2, B.z + B.d / 2, B.h, "propBox");
  // ---- the balloon on the dock (its basket wall, pegs and mooring ropes: hubPlan.js balloonPlan on the dock floor) ----
  for (const p of castleBalloon(L).pieces) out.push({ ...p, barrier: true, wall: true, castle: "balloon" }); // (wall: not a floor to stand on: the structure audit)
  return out;
}

/** The balloon's plan on the dock (hubPlan.js balloonPlan with the dock floor as its "Tier 3 top"). */
export function castleBalloon(L) {
  return balloonPlan({ balloon: { x: L.balloon.x, z: L.balloon.z, door: L.balloon.door }, tier3: { top: 0 } });
}
/** Is she at the moored balloon (inside its basket or next to it)? */
export const atCastleBalloon = (plan, feet) => atBalloon(plan, feet);

// ---------------------------------------------------------------------------------------------------------------------------------------
// the door: shut = one solid slab in the opening; open = the two leaves turned in against the hallway walls (each with its collider)
export function castleDoorPieces(L, open) {
  const Dr = L.door, s = L.slab;
  if (!open) return [rectBox(-Dr.half - 0.05, Dr.half + 0.05, Dr.z - 0.15, Dr.z + 0.15, -s, Dr.leafH + Dr.archR + 0.4, { wall: true, castle: "doorShut" })];
  const z0 = Dr.z - Dr.t / 2 - 0.02, z1 = Dr.z + Dr.hinge + Dr.t / 2 + 0.05;
  return [-1, 1].map((sd) => rectBox(sd < 0 ? -L.hallway.half : Dr.hinge - Dr.t / 2 - 0.1, sd < 0 ? -(Dr.hinge - Dr.t / 2 - 0.1) : L.hallway.half, z0, z1, -s, Dr.leafH + 0.2, { wall: true, castle: "doorLeaf" }));
}
/** Where she stands to use the door (the front of the door, on the forecourt) and the spot the sequence turns her to. */
export function doorFront(L) {
  return { x: 0, y: 0, z: r3(L.front.z0 - L.front.guard - L.door.stand), yaw: 0 };
}
/** Is she in front of the shut door (on the floor, within door.near of its front spot)? */
export function nearCastleDoor(L, feet) {
  const f = doorFront(L);
  return !!feet && Math.hypot(feet.x - f.x, feet.z - f.z) <= L.door.near && Math.abs(feet.y - f.y) < 0.6;
}

// the 5 keyholes on the arch round the door (one per spoke key, its colour; on the surround's face, an arc over the opening)
export function keyholeSpots(L) {
  const Dr = L.door, zf = L.front.z0 - L.front.guard + 0.05; // the surround's face
  return SPOKES.map((sp, i) => {
    const a = (18 + 36 * i) * DEG;
    return { i, n: sp.n, colour: sp.color, x: r3(-Math.cos(a) * Dr.plaqueR), y: r3(Dr.leafH + Math.sin(a) * Dr.plaqueR), z: r3(zf), r: Dr.plaque };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// the door sequence (pure timeline; main.js runs it on the game clock, castle.js draws it):
//   lock -> the 5 keys fly out of Koy one by one (keyGap apart, each keyFly s on an arc), each slides into its hole and turns (a chime) ->
//   the plaques glow (unlock) -> the leaves swing in (open s) -> done (saved as progress dessert.castleDoor)
export const DOOR_SEQ = { keyStart: 0.35, keyGap: 0.55, keyFly: 0.85, insert: 0.22, turn: 0.3, glow: 0.4, open: 1.9, arc: 1.4, out: 0.5, face: 0.17, drop: 0.07 };
export function doorSeqLength(T = DOOR_SEQ) {
  return keyEnd(SPOKES.length - 1, T) + T.glow + T.open;
}
const keyStartAt = (i, T) => T.keyStart + i * T.keyGap;
const keyEnd = (i, T) => keyStartAt(i, T) + T.keyFly + T.insert + T.turn;
/** The sequence at t (s): { keys: [{ phase: "wait" | "fly" | "in", fly (0..1), insert (0..1), turn (0..1) }], glow (0..1), open (0..1 eased),
 *  done }. */
export function doorSeqAt(t, T = DOOR_SEQ) {
  const keys = SPOKES.map((_, i) => {
    const t0 = keyStartAt(i, T), u = t - t0;
    if (u < 0) return { phase: "wait", fly: 0, insert: 0, turn: 0 };
    if (u < T.keyFly) return { phase: "fly", fly: u / T.keyFly, insert: 0, turn: 0 };
    return { phase: "in", fly: 1, insert: smooth((u - T.keyFly) / T.insert), turn: smooth((u - T.keyFly - T.insert) / T.turn) };
  });
  const tg = keyEnd(SPOKES.length - 1, T);
  return { keys, glow: smooth((t - tg) / T.glow), open: smooth((t - tg - T.glow) / T.open), done: t >= tg + T.glow + T.open };
}
/** The events between t0 (exclusive) and t1 (inclusive): [{ type: "keyOut" | "keyIn" | "unlock" | "swing" | "done", i? }] (the sounds). */
export function doorSeqEvents(t0, t1, T = DOOR_SEQ) {
  const out = [], hit = (t) => t > t0 && t <= t1;
  SPOKES.forEach((_, i) => {
    if (hit(keyStartAt(i, T))) out.push({ type: "keyOut", i });
    if (hit(keyStartAt(i, T) + T.keyFly + T.insert)) out.push({ type: "keyIn", i });
  });
  const tg = keyEnd(SPOKES.length - 1, T);
  if (hit(tg)) out.push({ type: "unlock" });
  if (hit(tg + T.glow)) out.push({ type: "swing" });
  if (hit(tg + T.glow + T.open)) out.push({ type: "done" });
  return out;
}
/** A key on its way: from = Koy's chest { x, y, z }, hole = keyholeSpots()[i]; k = 0..1 of the flight, ins = 0..1 of the push in.
 *  Returns { x, y, z, spin (rad about y while it flies, 0 at the end) }. The arc rises T.arc m over the straight line and ends T.out m in front
 *  of the plaque; the push brings it flat onto the plaque's face (upright: the whole key shape stays readable from the front; then it turns a
 *  quarter round, clockwise, like a key in a lock). */
export function keyFlight(from, hole, k, ins = 0, T = DOOR_SEQ) {
  const e = smooth(k), end = { x: hole.x, y: hole.y - T.drop, z: hole.z - T.face - T.out * (1 - ins) }; // (it docks flat on the plaque, centred on it)
  const x = from.x + (end.x - from.x) * e, z = from.z + (end.z - from.z) * e, y = from.y + (end.y - from.y) * e + Math.sin(Math.PI * e) * T.arc;
  return { x, y, z, spin: (1 - e) * 4 * Math.PI };
}
/** The leaves' swing angle (rad) for the eased open amount k. */
export const leafAngle = (L, k) => clamp01(k) * L.door.open * DEG;
/** A leaf's turn about its hinge (Babylon rotation.y) for the open amount k: side -1 (west) / +1 (east); both swing in (north, into the
 *  hallway): local (x, z) -> (x cos + z sin, -x sin + z cos), so the west leaf (it reaches +x from its hinge) turns by -angle. */
export const leafYaw = (L, side, k) => side * leafAngle(L, k);

// ---------------------------------------------------------------------------------------------------------------------------------------
// the theatre: the T159 fight's arena def (src/logic/puppuppingBoss.js) for this stage, and the audience seat places
export function seatRows(L) {
  const S = L.seats, rows = [];
  for (let r = 0; r < S.rows; r++) {
    const z = S.front - (r + 0.5) * S.rowD, y = r * S.rake;
    rows.push({ r, z: r3(z), y: r3(y), z0: r3(S.front - (r + 1) * S.rowD), z1: r3(S.front - r * S.rowD) });
  }
  return rows;
}
/** The 3 big free places in the front row (the freed puppets sit there, T159 def.seats) and every audience seat (T162 seats the candy
 *  puppets in them): { giant: [{ x, z }], places: [{ x, y (its seat top), z, row, block }] }. */
export function seatPlaces(L) {
  const S = L.seats, rows = seatRows(L), giant = S.blocks.map(([x0, x1]) => ({ x: r3((x0 + x1) / 2), z: rows[0].z }));
  const places = [];
  S.blocks.forEach(([x0, x1], b) => {
    const n = Math.floor((x1 - x0) / S.seatW + 1e-6), m = (x1 - x0 - n * S.seatW) / 2;
    for (const row of rows) for (let k = 0; k < n; k++) {
      const x = x0 + m + (k + 0.5) * S.seatW;
      if (row.r === 0 && Math.abs(x - giant[b].x) < (S.giant * S.seatW) / 2) continue; // (the giant's place)
      places.push({ x: r3(x), y: r3(row.y + 0.45), z: row.z, row: row.r, block: b });
    }
  });
  return { giant, places, rows };
}
export function castleArena(L) {
  const St = L.stage, P = (x, z) => ({ x: r3(St.x + x), z: r3(St.z + z) });
  const giant = seatPlaces(L).giant;
  return {
    stage: { x: St.x, z: St.z, r: St.r },
    groundY: r3(2 * St.step),
    home: P(0, 5.5),
    slots3: [P(-4, 2), P(0, 3), P(4, 2)],
    slots4: [P(-5, 1.2), P(-1.8, 3), P(1.8, 3), P(5, 1.2)],
    float: { ...P(0, 4), y: 2.4 },
    puppets: [P(-5, 0), P(2.5, 4.33), P(2.5, -4.33)],
    seats: giant.map((g) => ({ x: g.x, z: g.z })),
    entrance: { x: L.cp2.x, z: L.cp2.z, heading: 0 },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// T166 (owner 2026-12-30: Magic Puppupping stays a villain and escapes): the big swirl spire over the theatre (castleGeo.js draws it with these
// numbers) and its tip, where he pops out and flies away in the escape scene (logic/puppuppingEscape.js); the replay point on the empty stage
export const SPIRE = { drum: 7, h: 19, r: 9.6, stick: 3.2 }; // the roof drum's height over the ceiling, the swirl cone's height / radius, the pennant stick
export function castleSpireTop(L) {
  return { x: 0, y: r3(L.hall.h + SPIRE.drum + SPIRE.h + SPIRE.stick), z: r3((L.hall.z0 - L.hall.wall + L.hall.z1 + L.hall.wall) / 2) };
}
/** The replay point after the Magic Show (the stage's middle, its glowing star mark): { x, y (the stage floor), z, r (the interact range) }. */
export function castleReplaySpot(L) {
  return { x: L.stage.x, y: r3(2 * L.stage.step), z: L.stage.z, r: 1.8 };
}
/** Is she at the replay point (on the stage floor, within its range)? */
export function nearCastleReplay(L, feet) {
  const s = castleReplaySpot(L);
  return !!feet && Math.hypot(feet.x - s.x, feet.z - s.z) <= s.r && Math.abs(feet.y - s.y) < 0.6;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// the rail (the camera, the checkpoint totems, the gem order): dock -> pier -> forecourt -> door -> hallway -> entrance -> the right aisle ->
// the stage's front -> its middle
export function castleRail(L) {
  const pts = [{ x: L.spawn.x, z: L.spawn.z - 1 }, { x: L.spawn.x, z: L.dock.z + L.dock.r - 1.2 }];
  for (const p of pierPoints(L)) pts.push(p);
  pts.push({ x: 0, z: L.front.z0 - L.front.guard - 0.5 }, { x: 0, z: L.hallway.z0 + 0.5 }, { x: 0, z: L.seats.front - L.seats.rows * L.seats.rowD - 0.6 });
  const S = L.seats, back = S.front - S.rows * S.rowD;
  pts.push({ x: L.aisle, z: back - 0.6 }, { x: L.aisle, z: S.front + 0.4 }, { x: 0, z: L.stage.z - L.stage.r + 1.5 }, { x: L.stage.x, z: L.stage.z });
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 0.3) out.push({ x: r3(p.x), y: 0, z: r3(p.z) }); }
  return out;
}

/** The camera zones (main.js T139b zone camera): the forecourt frames the whole door (and the 5 keyholes over it); the hall is the calm
 *  theatre camera (from the entrance its camera stands in the hallway, behind her, and looks in through the doorway). */
export function castleCameraZones(L) {
  const F = L.forecourt, A = L.hall;
  return [
    { id: "door", rect: { x: 0, z: r3((F.z0 + F.z1) / 2), w: 2 * F.half, d: r3(F.z1 - F.z0 + 0.4), yaw: 0 }, y0: -1, y1: 3, view: 0, camera: { distance: 9.5, height: 2.4, lookHeight: 3.4, deadzone: 1.5 } },
    { id: "hall", rect: { x: 0, z: r3((A.z0 + A.z1) / 2), w: r3(A.x1 - A.x0), d: r3(A.z1 - A.z0), yaw: 0 }, y0: -1, y1: 3, view: 0, camera: { distance: 7.5, height: 4.4, lookHeight: 1.4, deadzone: 1.0 } },
  ];
}

/** The pier's centreline point s m along it: { x, z, tx, tz } (tx / tz = the unit direction). */
export function pierAt(L, s) {
  const P = pierPoints(L);
  let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], d = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + d >= s || i === P.length - 1) { const f = clamp01((s - acc) / d); return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d }; }
    acc += d;
  }
  return { x: P[0].x, z: P[0].z, tx: 0, tz: 1 };
}
export function pierLength(L) {
  const P = pierPoints(L);
  let acc = 0;
  for (let i = 1; i < P.length; i++) acc += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
  return acc;
}

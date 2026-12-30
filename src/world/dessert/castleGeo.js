// T161: Magic Puppupping's castle stage, the geometry (layout: castlePlan.js; meshes: castle.js). Pure: no Babylon, no DOM, tested in Node
// (tests/castle-stage.test.mjs) and walked by the structure audit (team/reports/T161-shots/tools/castle-audit.mjs). Flat-shaded dessert-kit
// geos (kit.js: palette colours, every triangle its own 3 vertices); every part is named (g.part) so the audit can split the merged meshes.
//   castleGeometry(L) -> { out, floorOut, glazeOut, floorIn, inner, glow, cloud, beams, tris }   the static stage, one geo per material:
//       out       the outside, matte (matCastleOpaque): the floating rock-candy island, the front wall with its candy arch round the door, the
//                 gatehouse and the keep (lavender walls, mint crenels), the towers with swirled roofs and flags (the sky zone castle's
//                 style, castleGeo.js of world/sky), the forecourt balustrade and lamps, the pier's candy-cane railing, the dock's railing
//                 and its little rock underneath, the tympanum over the door
//       floorOut  the outside floors (they receive the near shadow, the blob shadow lands on them): the dock deck, the pier deck, the
//                 forecourt tiles, the threshold
//       glazeOut  shiny candy (matCastleGlaze): the 5 keyhole plaques (one per spoke key colour, a licorice key hole in each)
//       floorIn   the inside floors: the hallway (wafer floor, a cherry carpet with gold borders), the hall's tiles, the round stage (a pale
//                 cream floor, nothing busy on it: warning zones and a round shadow must read on it) and its step ring
//       inner     the inside (matCastleInner, warm and even): the hallway's walls, ribs and vault, the hall's walls (pilasters, the dado),
//                 the dark plum ceiling and its beams, the spotlight truss and fixtures, the proscenium, the big curtain and its valance,
//                 the raked seat rows and their candy chairs (empty; the 3 giant places in the front row free), the cauldron's pot and the
//                 magic-show trunk
//       glow      self-lit (matCastleGlow): every lamp, the chandelier, the hall's candy-glass windows, the spotlight lenses, the cauldron's fire
//       cloud     the cloud sea far below and the drifting cloud puffs (matCastleCloud: the cotton-candy texture, uvs)
//       beams     the 4 spotlight cones (matCastleBeam: vertex alpha, see-through, they end well over her head)
//   doorLeafGeometry(L, side)      one door leaf in its hinge's frame (side -1 = west, +1 = east; local +x / -x points from the hinge to the
//                                  middle): a chocolate-bar door with gold studs
//   plaqueGlowGeometry(hole)       the glowing ring round a keyhole plaque (its key is in and turned)
//   cauldronLiquid(L, clean)       the liquid in the cauldron: polluted (sour green with purple swirls) or clean (strawberry pink)
//   bubbleGeometry(L, t)           the polluted liquid's bubbles at time t (one buffer, refilled every frame by castle.js)
//   castleSmokePlan(L), fillCastleSmoke(plan, t, right, up, out, low)   the purple-green smoke rising past the castle walls (camera-facing
//                                  quads, mistTex.js sprites; decoration)
//   THEATRE_GLOOM                  T165 (owner 2026-12-30): the theatre's house lights dimmed: the vertex colour factors on the hall's room
//                                  (walls, ceiling, seats, the curtain, the hall's lamps); the round stage and the spotlights keep their colours
//   testMarkGeometry()             (shots only) a red warning ring and a dark round shadow, unit size, flat on y = 0
//   balloonRibbonGeometry(plan)    T163: Magic Puppupping's magic ribbon tying the moored balloon (castlePlan.js castleBalloon): two bands
//                                  round the basket, four wraps over its rim, a big bow at the back (drawn self-lit, matCastleGlow)
import { BALLOON } from "./hubPlan.js";
import { newGeo, tri, quad, box, frustum, lathe, ball, stick, caneStick, extrude, torus, col, UP, DOWN, PALETTE } from "./kit.js";
import { MIST_TEX } from "./mistTex.js";
import { GATE_SMOKE } from "./riverMist.js";
import { keyholeSpots, pierAt, pierLength, seatPlaces, seatRows, SPIRE } from "./castlePlan.js";
import { puffGeometry, floorHeight, rng, noise2 } from "../sky/skyGeo.js";

const TAU = Math.PI * 2, DEG = Math.PI / 180;
/**
 * T165 (owner 2026-12-30: "make the puppet theater slightly more gloomy"): the theatre with its house lights dimmed. Factors (r, g, b) on the
 * vertex colours of the hall only (the dock, the pier, the door and the hallway keep theirs): the walls / ceiling / proscenium / seats about
 * 35% less light and a little purple, the hall floor the same, the curtain behind the show a little less (it frames the figures), the hall's
 * sconces / windows / chandelier dimmer; the round stage (and its step ring, nearly), the spotlight lenses and cones, the candy fire unchanged,
 * so the stage is the bright island. Vertex colours only: the same materials and shaders (nothing compiles), no runtime cost.
 */
export const THEATRE_GLOOM = {
  room: [0.66, 0.62, 0.8],     // walls, pilasters, the ceiling and its beams, the truss, the proscenium, the seat rows and chairs
  floor: [0.68, 0.64, 0.8],    // the hall's floor tiles round the stage
  ring: [0.9, 0.88, 0.95],     // the stage's step ring (nearly the stage's own light)
  curtain: [0.76, 0.72, 0.84], // the curtain and its valance (behind the figures)
  props: [0.74, 0.7, 0.84],    // the cauldron's pot and the magic-show trunk beside the stage
  lamps: [0.8, 0.76, 0.88],    // the hall's sconces, candy-glass windows and the chandelier (self-lit)
};
// multiply the vertex colours of g from float index `from` up to `to` (rgb; alpha kept)
function tintColours(g, from, to, k) {
  for (let i = from; i < to; i += 4) { g.colors[i] *= k[0]; g.colors[i + 1] *= k[1]; g.colors[i + 2] *= k[2]; }
}
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** A box from its extents (no bottom face unless o.bottom). */
function bx(g, x0, x1, y0, y1, z0, z1, colour, o = {}) {
  box(g, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, 0, colour, { top: o.top, noBottom: !o.bottom });
}
/** A cylinder along z (a disc standing upright facing -z): centre (cx, cy), from z0 (front) to z1 (back), radius r, n sides, both caps. */
function discZ(g, cx, cy, z0, z1, r, n, colour, front = colour) {
  const P = (k, z) => [cx + Math.cos((k / n) * TAU) * r, cy + Math.sin((k / n) * TAU) * r, z];
  for (let k = 0; k < n; k++) {
    const m = ((k + 0.5) / n) * TAU;
    quad(g, P(k, z0), P(k + 1, z0), P(k + 1, z1), P(k, z1), colour, [Math.cos(m), Math.sin(m), 0]);
    tri(g, [cx, cy, z0], P(k, z0), P(k + 1, z0), front, [0, 0, -1]);
    tri(g, [cx, cy, z1], P(k, z1), P(k + 1, z1), colour, [0, 0, 1]);
  }
}
/** A swirled candy cone roof (the sky castle's): colour rings twisting round, a lemon ball, a stick and a pennant on top. */
function swirlRoof(g, x, z, r, y0, h, cols, flag = "magB") {
  const n = 10, rings = 6, pr = [];
  for (let i = 0; i <= rings; i++) pr.push([r * (1 - i / rings), y0 + (h * i) / rings]);
  lathe(g, x, z, pr, n, null, { colour: (i, k) => cols[(i + k) % 2] });
  ball(g, x, y0 + h + 0.3, z, Math.max(0.35, r * 0.08), 6, "lemon");
  stick(g, [x, y0 + h + 0.3, z], [x, y0 + h + SPIRE.stick, z], 0.16, "stick");
  tri(g, [x, y0 + h + 3.1, z], [x, y0 + h + 1.9, z], [x + 1.9, y0 + h + 2.5, z], flag, [0, 0, -1]);
  tri(g, [x, y0 + h + 3.1, z], [x, y0 + h + 1.9, z], [x + 1.9, y0 + h + 2.5, z], flag, [0, 0, 1]);
}
/** A round tower (the sky castle's): body, a mint band, three licorice windows, the swirl roof. */
function tower(g, x, z, r, y0, y1, body, cols, rh, face = 0) {
  frustum(g, x, z, r * 1.05, r, y0, y1, 10, body, { alt: [body, "lavB"] });
  frustum(g, x, z, r * 1.18, r * 1.18, y1 - 0.4, y1 + 1.0, 10, "mint", { top: "mint", bottom: "pista" });
  for (let k = 0; k < 3; k++) {
    const a = face + (k - 1) * 0.9, y = y0 + (y1 - y0) * (0.5 + 0.13 * k), px = x + Math.sin(a) * (r + 0.06), pz = z + Math.cos(a) * (r + 0.06), cx = Math.cos(a) * 0.55, cz = -Math.sin(a) * 0.55;
    quad(g, [px - cx, y, pz - cz], [px + cx, y, pz + cz], [px + cx, y + 1.7, pz + cz], [px - cx, y + 1.7, pz - cz], "licorice", [Math.sin(a), 0, Math.cos(a)]);
  }
  swirlRoof(g, x, z, r * 1.3, y1 + 1.0, rh, cols);
}
/** Crenels along a wall top from (x0, z0) to (x1, z1) at height y (blocks w wide, t deep, h tall, every `step` m). */
function crenels(g, x0, z0, x1, z1, y, t, h = 1.3, step = 2.6, w = 1.4) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(L / step)), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
  for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; box(g, x0 + (x1 - x0) * f, y + h / 2, z0 + (z1 - z0) * f, Math.min(w, L / n - 0.3), h, t, yaw, k % 2 ? "mint" : "pista", { noBottom: true }); }
}
/** A flat checker of tiles (the top face only) over [x0, x1] x [z0, z1] at y. */
function tiles(g, x0, x1, z0, z1, y, size, a, b) {
  const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const xa = x0 + ((x1 - x0) * i) / nx, xb = x0 + ((x1 - x0) * (i + 1)) / nx, za = z0 + ((z1 - z0) * j) / nz, zb = z0 + ((z1 - z0) * (j + 1)) / nz;
    quad(g, [xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb], (i + j) % 2 ? b : a, UP);
  }
}
/** A slab's sides (no top, no bottom) over [x0, x1] x [z0, z1] from y0 to y1. */
function slabSides(g, x0, x1, z0, z1, y0, y1, colour) {
  quad(g, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], colour, [0, 0, -1]);
  quad(g, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], colour, [0, 0, 1]);
  quad(g, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], colour, [-1, 0, 0]);
  quad(g, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], colour, [1, 0, 0]);
}
/** A lamp: a post from (x, y0, z) up h m (a stick) with a glowing ball on top (into glow). */
function lampPost(g, glow, x, z, y0, h, globe = 0.3, tint = "lampY") {
  stick(g, [x, y0, z], [x, y0 + h, z], 0.12, "stick");
  glow.part = "lampGlobe";
  ball(glow, x, y0 + h + globe * 0.85, z, globe, 8, tint);
}

// ---------------------------------------------------------------------------------------------------------------------------------------
export function castleGeometry(L) {
  const counts = {};
  const out = newGeo(counts), floorOut = newGeo(counts), glazeOut = newGeo(counts, { uv: true }), floorIn = newGeo(counts), inner = newGeo(counts);
  const glow = newGeo(counts), cloud = newGeo(counts, { uv: true }), beams = newGeo(counts);
  glazeOut.uvAt = () => [0.5, 0.15];
  const s = L.slab;
  buildOutside(L, { out, floorOut, glazeOut, glow, cloud });
  buildHallway(L, { floorIn, inner, glow });
  buildHall(L, { floorIn, inner, glow, beams });
  const all = { out, floorOut, glazeOut, floorIn, inner, glow, cloud, beams };
  let tris = 0;
  for (const g of Object.values(all)) { g.tris = g.indices.length / 3; tris += g.tris; }
  return { ...all, counts, tris, slab: s };
}

function buildOutside(L, { out, floorOut, glazeOut, glow, cloud }) {
  const s = L.slab, I = L.island, W = L.front, Dr = L.door, F = L.forecourt;
  // ---- the floating island under the castle (rock candy, a mint frosting top, drips over the rim) ----
  out.part = "island";
  const prof = [[0, I.tip], [8, I.tip + 6], [17, I.tip + 16], [27, I.tip + 28], [35, I.tip + 40], [39, I.top - 3.7], [I.r, I.top]];
  const rock = ["lavB", "lav", "lavB", "lav", "lavB", "lav"]; // (bands of rock candy, a magenta facet here and there: no checker up close)
  lathe(out, I.x, I.z, prof, 16, null, { colour: (i, k) => (i >= prof.length - 1 ? "mint" : (k * 5 + i * 3) % 7 === 0 ? "magB" : rock[i % rock.length]) });
  const rr = rng(16101);
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * TAU, a0 = a - 0.07, a1 = a + 0.07, Ld = 2 + rr() * 4, R = I.r * Math.cos(Math.PI / 16) + 0.1;
    tri(out, [I.x + Math.cos(a0) * R, I.top, I.z + Math.sin(a0) * R], [I.x + Math.cos(a1) * R, I.top, I.z + Math.sin(a1) * R], [I.x + Math.cos(a) * (R - 0.4), I.top - Ld, I.z + Math.sin(a) * (R - 0.4)], "mint", [Math.cos(a), 0, Math.sin(a)]);
  }
  // ---- the front wall with the door's candy arch ----
  out.part = "castleShell";
  const zf = W.z0, zb = W.z1, sur = Dr.half + Dr.surround, yA = Dr.leafH, zs = W.z0 - W.guard + 0.05; // zs: the surround's face
  bx(out, -W.half, -sur, -s, W.h, zf, zb, "lav", { top: "lavB" });
  bx(out, sur, W.half, -s, W.h, zf, zb, "lav", { top: "lavB" });
  bx(out, -sur, sur, yA + sur, W.h, zf, zb, "lav", { top: "lavB" });
  for (const sd of [-1, 1]) { // the spandrels between the arch's outer ring and the square corner
    const pts = [[sd * sur, yA, zf], [sd * sur, yA + sur, zf], [0, yA + sur, zf]];
    for (let k = 1; k < 6; k++) { const a = (90 - k * 15) * DEG; pts.push([sd * Math.cos(a) * sur, yA + Math.sin(a) * sur, zf]); } // (the arch ring's 15-degree corners: no slit)
    extrude(out, sd > 0 ? pts : pts.slice().reverse(), [0, 0, zb - zf], "lav");
  }
  out.part = "doorArch"; // the jambs and the arch ring (candy stones: lemon / waffle), proud of the wall
  for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
    const y0 = k === 0 ? -s : (yA * k) / 4, y1 = (yA * (k + 1)) / 4;
    bx(out, sd < 0 ? -sur : Dr.half, sd < 0 ? -Dr.half : sur, y0, y1, zs, zb, k % 2 ? "waffle" : "lemon");
  }
  for (let k = 0; k < 12; k++) {
    const a0 = (k * 180) / 12 * DEG, a1 = ((k + 1) * 180) / 12 * DEG, P = (r, a) => [Math.cos(a) * r, yA + Math.sin(a) * r, zs];
    extrude(out, [P(Dr.archR, a0), P(sur, a0), P(sur, a1), P(Dr.archR, a1)], [0, 0, zb - zs], k % 2 ? "waffle" : "lemon");
  }
  out.part = "tympanum"; // the half disc over the leaves (in the door's plane), a lemon sun on it
  {
    const pts = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI; pts.push([Math.cos(a) * Dr.archR, yA + Math.sin(a) * Dr.archR, Dr.z - 0.15]); }
    extrude(out, pts, [0, 0, 0.3], "mint");
    const sun = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; sun.push([Math.cos(a) * 0.8, yA + 0.02 + Math.sin(a) * 0.8, Dr.z - 0.19]); }
    extrude(out, sun, [0, 0, 0.04], "lemon");
  }
  out.part = "hingePost"; // the strip beside each hinge, between the leaf and the jamb
  for (const sd of [-1, 1]) bx(out, sd < 0 ? -Dr.half : Dr.hinge, sd < 0 ? -Dr.hinge : Dr.half, 0, yA, Dr.z - 0.15, Dr.z + 0.15, "toasted");
  // ---- the 5 keyhole plaques on the arch (glaze): the spoke colour, a frost rim, a licorice key hole ----
  glazeOut.part = "keyhole";
  for (const h of keyholeSpots(L)) {
    discZ(glazeOut, h.x, h.y, h.z - 0.05, h.z, h.r + 0.07, 14, "frost");
    discZ(glazeOut, h.x, h.y, h.z - 0.1, h.z - 0.05, h.r, 14, col(h.colour));
    discZ(glazeOut, h.x, h.y + 0.05, h.z - 0.115, h.z - 0.1, 0.085, 8, "licorice");
    bx(glazeOut, h.x - 0.035, h.x + 0.035, h.y - 0.17, h.y + 0.02, h.z - 0.115, h.z - 0.1, "licorice");
  }
  // ---- the front wall's lanterns (beside the door, on the wall face) ----
  out.part = "lantern";
  for (const sd of [-1, 1]) {
    const x = sd * (sur + 1.1), y = 3.2;
    bx(out, x - 0.12, x + 0.12, y - 0.6, y + 0.1, zf - 0.35, zf, "licorice"); // the bracket on the wall
    glow.part = "lanternGlow";
    ball(glow, x, y + 0.35, zf - 0.22, 0.26, 8, "lampY");
  }
  // ---- the gatehouse (from the front wall back to the keep) and its crenels ----
  out.part = "castleShell";
  const kz0 = L.hall.z0 - L.hall.wall, kz1 = L.hall.z1 + L.hall.wall, kx = L.hall.x1 + L.hall.wall;
  for (const sd of [-1, 1]) bx(out, sd < 0 ? -W.half : W.half - 1, sd < 0 ? -W.half + 1 : W.half, -s, W.h, zb, kz0, "lav", { top: "lavB" });
  bx(out, -W.half + 1, W.half - 1, W.h - 0.4, W.h, zb, kz0, "lavB", { top: "lavB" });
  crenels(out, -W.half, zf + 0.6, W.half, zf + 0.6, W.h, 1.2);
  for (const sd of [-1, 1]) crenels(out, sd * (W.half - 0.5), zb, sd * (W.half - 0.5), kz0, W.h, 1.0);
  // ---- the keep (the theatre's outside: the hall's walls carry on up to 16 m; their outer skins are drawn here) and its towers ----
  const KH = 16, sk = 0.5; // the outer skin (the inner half of each hall wall is matCastleInner)
  bx(out, -kx, -kx + sk, -s, KH, kz0, kz1, "lav", { top: "lavB" });
  bx(out, kx - sk, kx, -s, KH, kz0, kz1, "lav", { top: "lavB" });
  bx(out, -kx + sk, kx - sk, -s, KH, kz1 - sk, kz1, "lav", { top: "lavB" });
  // (the keep's front face over the gatehouse roof is the hall back wall's outside: buildHall draws it)
  crenels(out, -kx, kz0 + 0.25, kx, kz0 + 0.25, KH, 0.5);
  crenels(out, -kx, kz1 - 0.25, kx, kz1 - 0.25, KH, 0.5);
  crenels(out, -kx + 0.25, kz0, -kx + 0.25, kz1, KH, 0.5);
  crenels(out, kx - 0.25, kz0, kx - 0.25, kz1, KH, 0.5);
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) { // licorice windows on the keep's sides
    const z = kz0 + 4 + i * ((kz1 - kz0 - 8) / 5), y = 8;
    bx(out, sd < 0 ? -kx - 0.06 : kx, sd < 0 ? -kx : kx + 0.06, y, y + 2.4, z - 0.6, z + 0.6, "licorice");
  }
  // the keep's roof drum and the big swirl spire over the theatre (it stands on the ceiling slab's top: castle.js draws that in matCastleInner)
  frustum(out, 0, (kz0 + kz1) / 2, 8.2, 7.8, L.hall.h + 0.5, L.hall.h + SPIRE.drum, 14, "mag", { alt: ["mag", "lavB"] });
  swirlRoof(out, 0, (kz0 + kz1) / 2, SPIRE.r, L.hall.h + SPIRE.drum, SPIRE.h, ["lav", "mint"]); // (T166: castlePlan.js castleSpireTop = its tip)
  for (const [x, z, h] of [[-kx, kz0, 25], [kx, kz0, 26], [-kx, kz1, 24], [kx, kz1, 27]]) tower(out, x, z, 3.4, -s, h, "mag", ["mint", "magB"], 11, Math.atan2(x, z - (kz0 + kz1) / 2));
  for (const sd of [-1, 1]) tower(out, sd * 12.6, zf, 3.0, -s, 19, "lavB", ["magB", "mint"], 10, Math.PI); // the gate towers, either side of the front wall
  // ---- the forecourt: tiles, the balustrade on three sides (its posts inside the wall colliders), corner lamps ----
  floorOut.part = "forecourt";
  tiles(floorOut, -F.half, F.half, F.z0, F.z1, 0, 1.47, "frost", "wafer");
  slabSides(floorOut, -F.half, F.half, F.z0, F.z1, -s, 0, "waferL");
  floorOut.part = "threshold";
  bx(floorOut, -Dr.half, Dr.half, -s, 0, zf, zb, "waffle", { top: "waffle" });
  out.part = "balustrade";
  const rail = (a, b) => { stick(out, [a[0], 0.5, a[1]], [b[0], 0.5, b[1]], 0.07, "mint"); stick(out, [a[0], 0.95, a[1]], [b[0], 0.95, b[1]], 0.08, "pepR"); };
  const postsAlong = (a, b, step) => {
    const Ln = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(Ln / step)), pts = [];
    for (let k = 0; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    for (const p of pts) caneStick(out, [p[0], 0, p[1]], [p[0], 1.05, p[1]], 0.12, [col("caneR"), col("pepW")], 0.35);
    for (let k = 0; k < n; k++) rail(pts[k], pts[k + 1]);
  };
  const ex = F.half - 0.05, ez = F.z0 + 0.05;
  postsAlong([-ex, ez], [-ex, F.z1 - 0.12], 1.5);
  postsAlong([ex, ez], [ex, F.z1 - 0.12], 1.5);
  postsAlong([-ex, ez], [-F.opening - 0.08, ez], 1.5);
  postsAlong([F.opening + 0.08, ez], [ex, ez], 1.5);
  out.part = "lamp"; // (on the front corners' posts: out of the door camera's way)
  for (const sd of [-1, 1]) lampPost(out, glow, sd * ex, ez, 1.05, 1.5, 0.28, sd < 0 ? "lampP" : "lampC");
  // ---- two banners on the front wall either side of the door: magenta with a gold border, Puppupping's crescent moon on each ----
  out.part = "banner";
  for (const sd of [-1, 1]) {
    const x = sd * 6.8, y0 = 5.2, y1 = 10.6, w = 1.7, z1 = zf, z0 = zf - 0.06;
    stick(out, [x - w / 2 - 0.25, y1 + 0.12, zf - 0.12], [x + w / 2 + 0.25, y1 + 0.12, zf - 0.12], 0.12, "lampY");
    for (const ox of [-w / 2 - 0.2, w / 2 + 0.2]) bx(out, x + ox - 0.05, x + ox + 0.05, y1, y1 + 0.24, zf - 0.18, zf, "lampY"); // (the rod's brackets on the wall)
    bx(out, x - w / 2, x + w / 2, y0, y1, z0, z1, "magB");
    for (const [a, b] of [[x - w / 2, x - w / 2 + 0.12], [x + w / 2 - 0.12, x + w / 2]]) bx(out, a, b, y0, y1, z0 - 0.015, z0, "lampY");
    extrude(out, [[x - w / 2, y0, z0], [x + w / 2, y0, z0], [x, y0 - 0.8, z0]], [0, 0, z1 - z0], "magB"); // (the pointed foot)
    const cm = [x - 0.08, 8.6], R1 = 0.62, R2 = 0.5, off = 0.3, moon = []; // (the outer circle minus the inner one, opening to the right)
    const ix = (R1 * R1 - R2 * R2 + off * off) / (2 * off), iy = Math.sqrt(R1 * R1 - ix * ix), a1 = Math.atan2(iy, ix), b1 = Math.atan2(iy, ix - off);
    for (let k = 0; k <= 12; k++) { const a = a1 + ((2 * Math.PI - 2 * a1) * k) / 12; moon.push([cm[0] + Math.cos(a) * R1, cm[1] + Math.sin(a) * R1, z0 - 0.02]); }
    for (let k = 11; k >= 1; k--) { const a = b1 + ((2 * Math.PI - 2 * b1) * k) / 12; moon.push([cm[0] + off + Math.cos(a) * R2, cm[1] + Math.sin(a) * R2, z0 - 0.02]); }
    extrude(out, moon, [0, 0, 0.02], "lemon");
  }
  // ---- the pier: the deck (planks), its candy-cane railing just outside her walking width, lamps, frosting drips under its edges ----
  buildPier(L, { out, floorOut, glow });
  // ---- the dock: a round wafer deck on a little floating rock, its railing ring, lamps at the pier's opening ----
  buildDock(L, { out, floorOut, glow });
  // ---- the cloud sea far below and drifting puffs ----
  buildClouds(L, cloud);
}

function buildPier(L, { out, floorOut, glow }) {
  const P = L.pier, total = pierLength(L), hw = P.width / 2 + 0.3, T = 0.35, D = L.dock;
  const endS = (() => { let lo = 0, hi = total; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (pierAt(L, m).z < L.forecourt.z0) lo = m; else hi = m; } return (lo + hi) / 2; })();
  const n = Math.ceil(endS / 1.0), pts = [];
  for (let i = 0; i <= n; i++) {
    const sv = (endS * i) / n, q = pierAt(L, sv), nx = q.tz, nz = -q.tx; // (right of the travel direction)
    pts.push({ s: sv, x: q.x, z: q.z, l: [q.x - nx * hw, q.z - nz * hw], r: [q.x + nx * hw, q.z + nz * hw], tx: q.tx, tz: q.tz });
  }
  pts[n].l[1] = pts[n].r[1] = L.forecourt.z0; // (the end edge along the forecourt's front: no strip of deck over its tiles)
  floorOut.part = "pierDeck";
  const onDock = (p) => Math.hypot(p[0] - D.x, p[1] - D.z) < D.r + 0.4;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1], c = onDock(a.l) || onDock(a.r) || onDock(b.l) || onDock(b.r) ? "wafer" : i % 2 ? "waffle" : "wafer"; // (over the dock's own wafer: the same colour)
    quad(floorOut, [a.l[0], 0, a.l[1]], [a.r[0], 0, a.r[1]], [b.r[0], 0, b.r[1]], [b.l[0], 0, b.l[1]], c, UP);
    quad(floorOut, [a.l[0], -T, a.l[1]], [a.r[0], -T, a.r[1]], [b.r[0], -T, b.r[1]], [b.l[0], -T, b.l[1]], "toasted", DOWN);
    for (const [e0, e1, sd] of [[a.l, b.l, -1], [a.r, b.r, 1]]) {
      const nn = [sd * a.tz, 0, -sd * a.tx];
      quad(floorOut, [e0[0], -T, e0[1]], [e1[0], -T, e1[1]], [e1[0], 0, e1[1]], [e0[0], 0, e0[1]], "waferL", nn);
    }
  }
  { const e = pts[n], nn = [e.tx, 0, e.tz]; quad(floorOut, [e.l[0], -T, e.l[1]], [e.r[0], -T, e.r[1]], [e.r[0], 0, e.r[1]], [e.l[0], 0, e.l[1]], "waferL", nn); }
  // the railing: candy-cane posts every 3 m at 2.15 m out (her walking width is 2 m each side), rails between them; lamps every 18 m
  out.part = "pierRail";
  const railAt = (sv, sd) => { const q = pierAt(L, sv), nx = q.tz, nz = -q.tx; return [q.x + sd * nx * 2.15, q.z + sd * nz * 2.15]; };
  const firstS = 1.2, step = 3;
  const posts = [];
  for (let sv = firstS; sv < endS - 0.4; sv += step) posts.push(sv);
  for (const sd of [-1, 1]) {
    let prev = null;
    for (const sv of posts) {
      const p = railAt(sv, sd);
      if (Math.hypot(p[0] - D.x, p[1] - D.z) < D.r + 0.2) { prev = null; continue; } // (not on the dock)
      caneStick(out, [p[0], 0, p[1]], [p[0], 1.0, p[1]], 0.12, [col("caneR"), col("pepW")], 0.33);
      if (prev) { stick(out, [prev[0], 0.95, prev[1]], [p[0], 0.95, p[1]], 0.08, "pepR"); stick(out, [prev[0], 0.5, prev[1]], [p[0], 0.5, p[1]], 0.06, "mint"); }
      prev = p;
    }
  }
  out.part = "lamp";
  for (let k = 0, sv = 9.2; sv < endS - 6; sv += 18, k++) { const p = railAt(sv, k % 2 ? 1 : -1); lampPost(out, glow, p[0], p[1], 0, 2.7, 0.3, ["lampY", "lampP", "lampC"][k % 3]); }
  out.part = "pierDrips"; // pink frosting drips under both deck edges (hanging from the side faces)
  for (let i = 2; i < n - 1; i += 2) {
    const a = pts[i], b = pts[i + 1];
    for (const [e0, e1, sd] of [[a.l, b.l, -1], [a.r, b.r, 1]]) {
      const o = [sd * a.tz * 0.01, 0, -sd * a.tx * 0.01];
      tri(out, [e0[0] + o[0], -T + 0.06, e0[1] + o[2]], [e1[0] + o[0], -T + 0.06, e1[1] + o[2]], [(e0[0] + e1[0]) / 2 + o[0], -T - 0.35 - (i % 3) * 0.12, (e0[1] + e1[1]) / 2 + o[2]], "meadow", [sd * a.tz, 0, -sd * a.tx]);
    }
  }
}

function buildDock(L, { out, floorOut, glow }) {
  const D = L.dock, R = D.r + 0.3, T = 0.35, n = 40, open = 22;
  floorOut.part = "dockDeck";
  const P = (r, k, y) => { const a = (k / n) * TAU; return [D.x + Math.sin(a) * r, y, D.z + Math.cos(a) * r]; }; // (game bearings: k = 0 = north)
  for (let k = 0; k < n; k++) {
    const bm = ((k + 0.5) / n) * 360, inOpen = bm < open || bm > 360 - open;
    tri(floorOut, [D.x, 0, D.z], P(R - 0.75, k, 0), P(R - 0.75, k + 1, 0), "wafer", UP);
    quad(floorOut, P(R - 0.75, k, 0), P(R, k, 0), P(R, k + 1, 0), P(R - 0.75, k + 1, 0), inOpen ? "wafer" : "meadow", UP);
    const m = ((k + 0.5) / n) * TAU;
    quad(floorOut, P(R, k, -T), P(R, k + 1, -T), P(R, k + 1, 0), P(R, k, 0), "waferL", [Math.sin(m), 0, Math.cos(m)]);
  }
  out.part = "dockRock"; // the little floating rock under the dock (it floats like the castle's island)
  lathe(out, D.x, D.z, [[0.3, -10], [3.5, -6.5], [6.2, -2.2], [R, -T]], 12, null, { colour: (i, k) => ["lav", "lavB", "magB"][(i + k) % 3] });
  out.part = "dockRail";
  const Rr = D.r, at = (b) => [D.x + Math.sin(b * DEG) * Rr, D.z + Math.cos(b * DEG) * Rr];
  const b0 = Math.asin((D.opening + 0.08) / Rr) / DEG, nn = 26;
  let prev = null;
  for (let k = 0; k <= nn; k++) {
    const b = b0 + ((360 - 2 * b0) * k) / nn, p = at(b);
    caneStick(out, [p[0], 0, p[1]], [p[0], 1.05, p[1]], 0.12, [col("caneR"), col("pepW")], 0.35);
    if (prev) { stick(out, [prev[0], 0.95, prev[1]], [p[0], 0.95, p[1]], 0.08, "pepR"); stick(out, [prev[0], 0.5, prev[1]], [p[0], 0.5, p[1]], 0.06, "mint"); }
    prev = p;
  }
  out.part = "lamp";
  for (const sd of [-1, 1]) { const p = at(sd * b0); lampPost(out, glow, p[0], p[1], 1.05, 1.6, 0.3, sd < 0 ? "lampC" : "lampP"); }
}

function buildClouds(L, cloud) {
  const C = 40, half = 640, cx = 0, cz = -60, y0 = L.cloudY;
  cloud.part = "cloudSea";
  cloud.uvAt = (p) => [p[0] / 72, p[2] / 72];
  const nC = Math.ceil((2 * half) / C), at = (i, j) => { const x = cx - half + i * C, z = cz - half + j * C; return [x, y0 + floorHeight(x, z), z]; };
  const tint = [PALETTE.marsh, PALETTE.meadow, PALETTE.lavB, PALETTE.marsh];
  for (let i = 0; i < nC; i++) for (let j = 0; j < nC; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    const k = Math.min(0.999, noise2((a[0] + c[0]) / 2 / 170, (a[2] + c[2]) / 2 / 170, 5)) * 3, t0 = Math.floor(k); // (soft pastel blotches, never cell by cell)
    const cc = mix(mix(tint[t0], tint[t0 + 1], k - t0), PALETTE.marsh, 0.45);
    tri(cloud, a, b, c, cc, UP); tri(cloud, a, c, d, cc, UP);
  }
  // drifting puffs off the pier's sides and under it (never over her way: at least 9 m out to the side or 6 m under the deck)
  cloud.part = "cloudPuff";
  const rr = rng(16107);
  const spots = [[-26, -6, -150, 7], [24, -9, -132, 8], [-30, -14, -104, 9], [28, 4, -88, 6], [-22, -20, -70, 8], [33, -12, -60, 10], [-40, 2, -126, 7], [42, -3, -160, 9], [-12, -16, -118, 6], [14, -18, -96, 7], [-50, -8, -30, 11], [52, -6, -20, 11], [-36, 12, 10, 9], [40, 10, 0, 9], [0, -22, -150, 8]];
  for (const [x, y, z, r] of spots) {
    const g = puffGeometry(Math.floor(rr() * 3)), k0 = cloud.positions.length / 3, rot = rr() * TAU, c = Math.cos(rot), s2 = Math.sin(rot);
    for (let v = 0; v < g.positions.length / 3; v++) {
      const px = g.positions[v * 3] * r, py = g.positions[v * 3 + 1] * r, pz = g.positions[v * 3 + 2] * r, nx = g.normals[v * 3], nz = g.normals[v * 3 + 2];
      cloud.positions.push(x + px * c + pz * s2, y + py, z - px * s2 + pz * c);
      cloud.normals.push(nx * c + nz * s2, g.normals[v * 3 + 1], -nx * s2 + nz * c);
      cloud.colors.push(g.colors[v * 4], g.colors[v * 4 + 1], g.colors[v * 4 + 2], 1);
      cloud.uvs.push(g.uvs[v * 2], g.uvs[v * 2 + 1]);
    }
    for (const idx of g.indices) cloud.indices.push(idx + k0);
    cloud.counts.cloudPuff = (cloud.counts.cloudPuff || 0) + g.indices.length / 3;
    if (cloud.trace) for (let t = 0; t < g.indices.length / 3; t++) cloud.trace.push("cloudPuff");
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------
function buildHallway(L, { floorIn, inner, glow }) {
  const H = L.hallway, s = L.slab, hx = H.half + H.recess, zE = L.hall.z0 - L.hall.wall, top = 4.4, R = hx;
  floorIn.part = "hallwayFloor"; // (the strips under the recessed walls stop at the hall's wall; the rest runs through its doorway)
  for (const sd of [-1, 1]) {
    bx(floorIn, sd < 0 ? -hx : H.half, sd < 0 ? -H.half : hx, -s, 0, H.z0, zE, "waffle2", { top: "waffle2" });
    bx(floorIn, sd < 0 ? -H.half : 1.36, sd < 0 ? -1.36 : H.half, -s, 0, H.z0, H.z1, "waffle2", { top: "waffle2" });
  }
  floorIn.part = "carpet"; // the carpet runner (2 cm proud), its gold borders
  bx(floorIn, -1.36, -1.2, -s, 0.02, H.z0, H.z1, "lampY", { top: "lampY" });
  bx(floorIn, 1.2, 1.36, -s, 0.02, H.z0, H.z1, "lampY", { top: "lampY" });
  bx(floorIn, -1.2, 1.2, -s, 0.02, H.z0, H.z1, "cherry", { top: "cherry" });
  inner.part = "hallwayWall";
  for (const sd of [-1, 1]) bx(inner, sd < 0 ? -hx - H.wall : hx, sd < 0 ? -hx : hx + H.wall, -s, top, H.z0, zE, "meadow", { top: "meadow" });
  // the barrel vault (its inside faces): from the wall tops over the middle, 7.05 m at the crown
  inner.part = "vault";
  const nV = 10;
  for (let k = 0; k < nV; k++) {
    const a0 = (k / nV) * Math.PI, a1 = ((k + 1) / nV) * Math.PI, P = (a, z) => [Math.cos(a) * R, top + Math.sin(a) * R, z], am = (a0 + a1) / 2;
    quad(inner, P(a0, H.z0), P(a1, H.z0), P(a1, zE), P(a0, zE), k % 2 ? "lavB" : "lav", [-Math.cos(am), -Math.sin(am), 0]);
  }
  // the ribs (frost) every H.rib m: up the walls (inside the wall colliders) and round the vault
  inner.part = "rib";
  for (let z = H.z0 + H.rib / 2; z < zE; z += H.rib) {
    for (const sd of [-1, 1]) bx(inner, sd < 0 ? -hx : H.half, sd < 0 ? -H.half : hx, 0, top, z - 0.18, z + 0.18, "frost", { top: "frost" });
    for (let k = 0; k < nV; k++) {
      const a0 = (k / nV) * Math.PI, a1 = ((k + 1) / nV) * Math.PI, rI = R - 0.15, P = (a, r, zz) => [Math.cos(a) * r, top + Math.sin(a) * r, zz];
      extrude(inner, [P(a0, R, z - 0.18), P(a1, R, z - 0.18), P(a1, rI, z - 0.18), P(a0, rI, z - 0.18)], [0, 0, 0.36], "frost");
    }
  }
  // lamps: a sconce on each wall between the ribs (over her head), a lantern hanging from the crown every other bay
  inner.part = "sconce"; glow.part = "sconceGlow";
  let bay = 0;
  for (let z = H.z0 + H.rib; z < zE - 0.5; z += H.rib, bay++) {
    for (const sd of [-1, 1]) {
      const x = sd * hx;
      bx(inner, sd < 0 ? x : x - 0.22, sd < 0 ? x + 0.22 : x, 2.3, 2.62, z - 0.1, z + 0.1, "lampY");
      ball(glow, x - sd * 0.24, 2.85, z, 0.2, 8, "lampY");
    }
    if (bay % 2 === 0) { stick(inner, [0, top + R - 0.01, z], [0, 5.6, z], 0.05, "licorice"); ball(glow, 0, 5.38, z, 0.26, 8, "lampP"); }
  }
}

function buildHall(L, { floorIn, inner, glow, beams }) {
  const A = L.hall, s = L.slab, t = A.wall, sk = 0.5, St = L.stage, Ct = L.curtain;
  const G = THEATRE_GLOOM, f0 = floorIn.colors.length, i0 = inner.colors.length, l0 = glow.colors.length; // (T165: where the hall starts)
  // ---- the floor tiles and the stage ----
  floorIn.part = "hallFloor";
  tiles(floorIn, A.x0, A.x1, A.z0, A.z1, 0, 2, "frost", "wafer");
  tintColours(floorIn, f0, floorIn.colors.length, G.floor);
  floorIn.part = "stageRing";
  const f1 = floorIn.colors.length, nS = 64, rR = St.r + St.ring;
  frustum(floorIn, St.x, St.z, rR, rR, 0, St.step, nS, "waferL", { alt: ["waferL", "toasted"] });
  for (let k = 0; k < nS; k++) {
    const a0 = (k / nS) * TAU, a1 = ((k + 1) / nS) * TAU, P = (r, a, y) => [St.x + Math.cos(a) * r, y, St.z + Math.sin(a) * r];
    quad(floorIn, P(St.r, a0, St.step), P(rR, a0, St.step), P(rR, a1, St.step), P(St.r, a1, St.step), "waffle", UP);
  }
  tintColours(floorIn, f1, floorIn.colors.length, G.ring);
  floorIn.part = "stage";
  frustum(floorIn, St.x, St.z, St.r, St.r, St.step, 2 * St.step, nS, "lemon");
  for (let k = 0; k < nS; k++) {
    const a0 = (k / nS) * TAU, a1 = ((k + 1) / nS) * TAU, y = 2 * St.step, P = (r, a) => [St.x + Math.cos(a) * r, y, St.z + Math.sin(a) * r];
    tri(floorIn, [St.x, y, St.z], P(St.r - 0.35, a0), P(St.r - 0.35, a1), "van", UP);
    quad(floorIn, P(St.r - 0.35, a0), P(St.r, a0), P(St.r, a1), P(St.r - 0.35, a1), "waffle", UP);
  }
  // ---- the walls (the inner half of each: the outer skin is matCastleOpaque, castleGeometry's keep) ----
  inner.part = "hallWall";
  const KH = 16, kx = A.x1 + t;
  bx(inner, -kx + sk, A.x0, -s, KH, A.z0 - t, A.z1 + t - sk, "lav", { top: "lavB" });
  bx(inner, A.x1, kx - sk, -s, KH, A.z0 - t, A.z1 + t - sk, "lav", { top: "lavB" });
  bx(inner, A.x0, A.x1, -s, KH, A.z1, A.z1 + t - sk, "lavB", { top: "lavB" });
  const eh = L.entry.half, eH = L.entry.h, zb0 = A.z0 - t, zb1 = A.z0;
  bx(inner, A.x0, -eh - 0.6, -s, KH, zb0, zb1, "lav", { top: "lavB" });
  bx(inner, eh + 0.6, A.x1, -s, KH, zb0, zb1, "lav", { top: "lavB" });
  for (const sd of [-1, 1]) bx(inner, sd < 0 ? -eh - 0.6 : eh, sd < 0 ? -eh : eh + 0.6, -s, eH, zb0, zb1, "mint", { top: "mint" }); // the doorway's frame (flush with the wall)
  bx(inner, -eh - 0.6, eh + 0.6, eH, eH + 0.6, zb0, zb1, "mint", { top: "mint" });
  bx(inner, -eh - 0.6, eh + 0.6, eH + 0.6, KH, zb0, zb1, "lav", { top: "lavB" });
  // the dado (a mint band, 4 cm proud) and the pilasters (0.3 m proud: inside the walls' colliders) with sconces; candy-glass windows
  inner.part = "pilaster"; glow.part = "sconceGlow";
  const zs = [-18, -12, -6, 0, 6];
  for (const sd of [-1, 1]) {
    const xw = sd < 0 ? A.x0 : A.x1, xi = xw - sd * 0.3;
    for (const z of zs) {
      bx(inner, Math.min(xw, xi), Math.max(xw, xi), 0, A.h - 0.6, z - 0.4, z + 0.4, "lavB", { top: "lavB" });
      bx(inner, Math.min(xi, xi - sd * 0.25), Math.max(xi, xi - sd * 0.25), 4.0, 4.3, z - 0.14, z + 0.14, "lampY");
      ball(glow, xi - sd * 0.3, 4.55, z, 0.24, 8, "lampY");
    }
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i] + 0.4, z1 = zs[i + 1] - 0.4, xd = xw - sd * 0.04;
      bx(inner, Math.min(xw, xd), Math.max(xw, xd), 0, 1.0, z0, z1, "mint", { top: "mint" });
      const xg = xw - sd * 0.05, zm = (z0 + z1) / 2;
      glow.part = "window";
      bx(glow, Math.min(xw, xg), Math.max(xw, xg), 6.5, 10.5, zm - 1.3, zm + 1.3, i % 2 ? "lampC" : "lampP");
      bx(inner, Math.min(xg, xg - sd * 0.03), Math.max(xg, xg - sd * 0.03), 8.42, 8.58, zm - 1.28, zm + 1.28, "frost"); // (the mullion, on the window's face)
      glow.part = "sconceGlow";
    }
  }
  // the ceiling (dark plum underside) and its beams; the chandelier over the seats
  inner.part = "ceiling";
  bx(inner, A.x0, A.x1, A.h, A.h + 0.5, A.z0, A.z1, "licorice", { top: "lavB", bottom: true });
  for (let z = A.z0 + 3.4; z < A.z1; z += 6.8) bx(inner, A.x0, A.x1, A.h - 0.45, A.h, z - 0.3, z + 0.3, "choc", { bottom: true });
  for (const x of [-8, 0, 8]) bx(inner, x - 0.3, x + 0.3, A.h - 0.45, A.h, A.z0, Ct.z, "choc", { bottom: true }); // (up to the proscenium)
  inner.part = "chandelier"; glow.part = "chandelierGlow";
  { const cz = -10.2, cy = 9.6; stick(inner, [0, A.h - 0.45, cz], [0, cy + 0.5, cz], 0.08, "lampY"); torus(inner, 0, cy, cz, 1.6, 0.12, 16, 6, "lampY");
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; ball(glow, Math.cos(a) * 1.6, cy + 0.28, cz + Math.sin(a) * 1.6, 0.22, 6, k % 2 ? "lampP" : "lampY"); }
    ball(glow, 0, cy - 0.35, cz, 0.42, 8, "lampY"); stick(inner, [0, cy + 0.5, cz], [0, cy - 0.05, cz], 0.08, "lampY"); }
  tintColours(glow, l0, glow.colors.length, G.lamps); // (T165: the sconces, the windows, the chandelier; the spotlight lenses below stay bright)
  // the spotlight truss across the hall (on the side walls' pilaster line) and 4 fixtures pointing at the stage, their cones
  inner.part = "truss";
  const tz = -5.0, ty = 11.0; // (under the ceiling beam at z -5: its hangers reach up to it)
  bx(inner, A.x0 + 0.3, A.x1 - 0.3, ty - 0.2, ty + 0.2, tz - 0.2, tz + 0.2, "licorice", { bottom: true });
  for (const x of [-12, 12]) stick(inner, [x, ty + 0.2, tz], [x, A.h - 0.45, tz], 0.12, "licorice"); // hangers up to the beams
  const spots = [[-9, -2.5, 1.5], [-3.2, 0, 2.5], [3.2, 0, 2.5], [9, 2.5, 1.5]];
  for (const [x, txs, tzs] of spots) {
    const p = [x, ty - 0.2, tz], aim = [St.x + txs, 2 * St.step, St.z + tzs], d = [aim[0] - p[0], aim[1] - p[1], aim[2] - p[2]], dl = Math.hypot(...d), u = d.map((v) => v / dl);
    const back = [p[0] - u[0] * 0.35, p[1] - u[1] * 0.35 - 0.25, p[2] - u[2] * 0.35], front = [p[0] + u[0] * 0.45, p[1] + u[1] * 0.45 - 0.25, p[2] + u[2] * 0.45];
    stick(inner, p, [p[0], p[1] - 0.27, p[2]], 0.06, "licorice");
    stick(inner, back, front, 0.42, "lav", 8);
    glow.part = "spotLens";
    ball(glow, front[0], front[1], front[2], 0.19, 8, "lemon");
    // the cone: from the lens, 55% of the way to the stage (it fades out well over her head), radius 0.2 -> 1.5
    beams.part = "spotBeam";
    const end = [front[0] + u[0] * dl * 0.55, front[1] + u[1] * dl * 0.55, front[2] + u[2] * dl * 0.55], ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]]; const l1 = Math.hypot(...e1); e1 = e1.map((v) => v / l1);
    const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    const ring = (c, r, k) => { const a = (k / 14) * TAU; return [c[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, c[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, c[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r]; };
    for (let k = 0; k < 14; k++) {
      const a0 = ring(front, 0.2, k), a1 = ring(front, 0.2, k + 1), b0 = ring(end, 1.5, k), b1 = ring(end, 1.5, k + 1);
      beamQuad(beams, a0, a1, b1, b0, [1, 0.96, 0.82], 0.3, 0);
    }
  }
  // ---- the proscenium and the curtain ----
  inner.part = "proscenium";
  const zc = Ct.z, zc1 = Ct.z + Ct.t, ch = Ct.h;
  for (const sd of [-1, 1]) bx(inner, sd < 0 ? A.x0 : Ct.half, sd < 0 ? -Ct.half : A.x1, -s, A.h, zc, zc1, "lav", { top: "lavB" });
  bx(inner, -Ct.half, Ct.half, ch, A.h, zc, zc1, "lav", { top: "lavB" });
  for (const sd of [-1, 1]) bx(inner, sd < 0 ? -Ct.half - 0.5 : Ct.half, sd < 0 ? -Ct.half : Ct.half + 0.5, 0, ch + 0.5, zc - 0.22, zc, "lampY", { top: "lampY" }); // the gold frame (proud of the wall: inside the wall's collider guard)
  bx(inner, -Ct.half - 0.5, Ct.half + 0.5, ch, ch + 0.5, zc - 0.22, zc, "lampY", { top: "lampY", bottom: true });
  for (let k = 0; k < 9; k++) { const x = -Ct.half + 1.1 + k * ((2 * Ct.half - 2.2) / 8); ball(inner, x, ch + 0.25, zc - 0.3, 0.16, 6, k % 2 ? "lampP" : "lampC"); }
  const i1 = inner.colors.length;
  inner.part = "curtain"; // pleats (folds 0.5 m wide, 0.22 m deep) in cherry / syrup, a gold fringe at the foot, a scalloped valance on top
  const nP = Math.round((2 * Ct.half) / 0.5), zF = zc + 0.04, zB = zc + 0.26;
  for (let k = 0; k < nP; k++) {
    const x0 = -Ct.half + (k * 2 * Ct.half) / nP, x1 = -Ct.half + ((k + 1) * 2 * Ct.half) / nP, xm = (x0 + x1) / 2;
    for (const [xa, xb, za, zb, c] of [[x0, xm, zB, zF, "cherry"], [xm, x1, zF, zB, "syrup"]]) {
      let n = [-(zb - za), 0, xb - xa]; if (n[2] > 0) n = [-n[0], 0, -n[2]]; // (the pleat face's normal toward the hall: -z)
      quad(inner, [xa, 0.16, za], [xb, 0.16, zb], [xb, ch, zb], [xa, ch, za], c, n);
      quad(inner, [xa, 0, za], [xb, 0, zb], [xb, 0.16, zb], [xa, 0.16, za], "lampY", n);
    }
  }
  for (let k = 0; k < 11; k++) { // the valance's swags: a pink drape band with a scalloped lower edge
    const x0 = -Ct.half + (k * 2 * Ct.half) / 11, x1 = -Ct.half + ((k + 1) * 2 * Ct.half) / 11, xm = (x0 + x1) / 2, z = zc - 0.08;
    quad(inner, [x0, ch - 0.9, z], [x1, ch - 0.9, z], [x1, ch, z], [x0, ch, z], "straw", [0, 0, -1]);
    tri(inner, [x0, ch - 0.9, z], [x1, ch - 0.9, z], [xm, ch - 1.55, z], "straw", [0, 0, -1]);
    tri(inner, [x0, ch - 0.9, z + 0.02], [x1, ch - 0.9, z + 0.02], [xm, ch - 1.55, z + 0.02], "straw", [0, 0, 1]);
    quad(inner, [x0, ch - 0.9, z + 0.02], [x1, ch - 0.9, z + 0.02], [x1, ch, z + 0.02], [x0, ch, z + 0.02], "straw", [0, 0, 1]);
  }
  const i2 = inner.colors.length;
  // ---- the seats: raked rows (each a step higher), candy chairs facing the stage; the 3 giant places in the front row stay free ----
  inner.part = "seatRow";
  const S = L.seats, rows = seatRows(L);
  for (const row of rows) if (row.y > 0) for (const [x0, x1] of S.blocks) bx(inner, x0, x1, 0, row.y, row.z0, row.z1, "waferL", { top: "waferL" });
  for (const [x0, x1] of S.blocks) for (const row of rows) for (const sd of [-1, 1]) { // the row ends (aisle side panels)
    const x = sd < 0 ? x0 : x1 - 0.12;
    bx(inner, x, x + 0.12, row.y, row.y + 0.95, row.z0 + 0.2, row.z1 - 0.2, "choc", { top: "cocoa" });
  }
  inner.part = "chair";
  for (const p of seatPlaces(L).places) {
    const y = p.y - 0.45, z = p.z, x = p.x;
    bx(inner, x - 0.32, x + 0.32, y, y + 0.36, z - 0.1, z + 0.3, "choc", { top: "cocoa" });
    bx(inner, x - 0.38, x + 0.38, y + 0.36, y + 0.48, z - 0.2, z + 0.4, "straw", { top: "straw", bottom: true });
    bx(inner, x - 0.38, x + 0.38, y + 0.36, y + 1.02, z - 0.34, z - 0.2, "mag", { top: "magB" });
  }
  const i3 = inner.colors.length;
  // ---- the sour-candy cauldron's pot (its liquid: cauldronLiquid) and the magic-show trunk ----
  inner.part = "cauldron";
  const C = L.cauldron, rim = cauldronRim(L);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.3, fx = C.x + Math.cos(a) * 0.75, fz = C.z + Math.sin(a) * 0.75; stick(inner, [fx, 0, fz], [C.x + Math.cos(a) * 0.55, 0.62, C.z + Math.sin(a) * 0.55], 0.16, "licorice"); }
  lathe(inner, C.x, C.z, [[0.35, 0.45], [0.85, 0.6], [1.12, 1.0], [1.1, 1.38], [rim.r, rim.y], [0.9, rim.y], [0.9, rim.y - 0.17], [0, rim.y - 0.17]], 14, null, { colour: (i) => (i >= 3 ? "cocoaD" : "licorice") }); // (open at the top: a rim ring, the inside wall, the inside floor under the liquid)
  torus(inner, C.x, rim.y, C.z, rim.r, 0.09, 16, 6, "lav");
  glow.part = "candyFire";
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; ball(glow, C.x + Math.cos(a) * 0.32, 0.18, C.z + Math.sin(a) * 0.32, 0.17, 6, k % 2 ? "lampY" : "pepR", { sy: 1.4 }); } // the candy fire under it
  inner.part = "trunk";
  const B = L.propBox;
  bx(inner, B.x - B.w / 2, B.x + B.w / 2, 0, B.h * 0.55, B.z - B.d / 2, B.z + B.d / 2, "mag", { top: "lav" });
  for (let k = 0; k < 4; k++) bx(inner, B.x - B.w / 2 - 0.01, B.x + B.w / 2 + 0.01, 0.1 + k * 0.28, 0.2 + k * 0.28, B.z - B.d / 2 - 0.01, B.z + B.d / 2 + 0.01, "lampY");
  frustum(inner, B.x, B.z, 0.75, 0.75, B.h * 0.55, B.h * 0.55 + 0.08, 12, "licorice", { top: "licorice" }); // a top hat on the trunk
  frustum(inner, B.x, B.z, 0.45, 0.48, B.h * 0.55 + 0.08, B.h, 12, "licorice", { top: "licorice" });
  frustum(inner, B.x, B.z, 0.49, 0.49, B.h * 0.55 + 0.12, B.h * 0.55 + 0.3, 12, "pepR");
  // T165: the house lights dimmed (the room, the curtain, the seats, the props; the stage floor untouched above)
  tintColours(inner, i0, i1, G.room);
  tintColours(inner, i1, i2, G.curtain);
  tintColours(inner, i2, i3, G.room);
  tintColours(inner, i3, inner.colors.length, G.props);
}
// one quad of a see-through cone: corners a0 a1 (near, alpha aNear) and b1 b0 (far, alpha aFar), both faces (the material draws both sides)
function beamQuad(g, a0, a1, b1, b0, rgb, aNear, aFar) {
  const k = g.positions.length / 3, n = [0, 1, 0];
  for (const [p, a] of [[a0, aNear], [a1, aNear], [b1, aFar], [b0, aFar]]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(rgb[0], rgb[1], rgb[2], a); }
  g.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  g.counts[g.part] = (g.counts[g.part] || 0) + 2;
  if (g.trace) g.trace.push(g.part, g.part);
}

// ---------------------------------------------------------------------------------------------------------------------------------------
/** The cauldron's rim: { r, y } (the liquid sits just under it). */
export const cauldronRim = (L) => ({ r: 0.98, y: 1.62 });
/** The liquid: polluted (sour lime green with purple swirls, a lumpy top) or clean (strawberry pink, calm). World coordinates. */
export function cauldronLiquid(L, clean) {
  const C = L.cauldron, rim = cauldronRim(L), g = newGeo({}), n = 16, y = rim.y - 0.1, r = rim.r - 0.04;
  g.part = clean ? "liquidClean" : "liquidPolluted";
  const P = (rr, k, yy) => [C.x + Math.cos((k / n) * TAU) * rr, yy, C.z + Math.sin((k / n) * TAU) * rr];
  for (let k = 0; k < n; k++) {
    const c = clean ? (k % 2 ? "meadow" : "straw") : (k % 4 === 1 ? "magB" : k % 4 === 3 ? "lavB" : "limeB");
    const yc = clean ? y + 0.02 : y + 0.07;
    tri(g, [C.x, yc, C.z], P(r * 0.55, k, clean ? y + 0.01 : y + (k % 2 ? 0.08 : 0.02)), P(r * 0.55, k + 1, clean ? y + 0.01 : y + (k % 2 ? 0.02 : 0.08)), clean ? "marsh" : (k % 2 ? "lime" : "limeB"), UP);
    quad(g, P(r * 0.55, k, clean ? y + 0.01 : y + (k % 2 ? 0.08 : 0.02)), P(r, k, y), P(r, k + 1, y), P(r * 0.55, k + 1, clean ? y + 0.01 : y + (k % 2 ? 0.02 : 0.08)), c, UP);
  }
  g.tris = g.indices.length / 3;
  return g;
}
/** The polluted liquid's bubbles at time t: 6 little balls swelling up and popping on the surface (a fixed vertex count: refilled in place). */
export const BUBBLES = { n: 6, seg: 6, period: 1.6 };
export function bubbleGeometry(L, t = 0) {
  const C = L.cauldron, rim = cauldronRim(L), g = newGeo({});
  g.part = "bubbles";
  for (let i = 0; i < BUBBLES.n; i++) {
    const ph = ((t / BUBBLES.period + i * 0.37) % 1 + 1) % 1, a = i * 2.39 + Math.floor(t / BUBBLES.period + i * 0.37) * 1.3, rr = 0.25 + ((i * 0.31) % 0.5);
    const r = 0.04 + 0.16 * Math.sin(Math.PI * ph) * (ph < 0.92 ? 1 : 0.15);
    ball(g, C.x + Math.cos(a) * rr, rim.y - 0.06 + r * 0.4, C.z + Math.sin(a) * rr, Math.max(0.01, r), BUBBLES.seg, i % 3 === 1 ? "magB" : "lime");
  }
  return g;
}

/** One door leaf in its hinge's frame: x from 0 (the hinge) toward the middle (side -1: +x; side +1: -x), y up from 0.01, z = the door's
 *  thickness round 0 (-z = the outside face): a chocolate bar (raised squares on the outside), gold studs, a ring handle near the middle. */
export function doorLeafGeometry(L, side) {
  const Dr = L.door, g = newGeo({}), w = Dr.hinge, h = Dr.leafH - 0.01, t = Dr.t, dir = side < 0 ? 1 : -1;
  g.part = "doorLeaf";
  const X = (u) => u * dir; // u = 0 at the hinge .. w at the middle
  const xb = (u0, u1) => [Math.min(X(u0), X(u1)), Math.max(X(u0), X(u1))];
  { const [a, b] = xb(0, w); bx(g, a, b, 0.01, h, -t / 2, t / 2, "choc", { top: "cocoa", bottom: true }); }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { // the bar's squares, proud of the outside face
    const u0 = 0.18 + i * ((w - 0.36) / 2) + 0.06, u1 = 0.18 + (i + 1) * ((w - 0.36) / 2) - 0.06, y0 = 0.25 + j * ((h - 0.5) / 4) + 0.06, y1 = 0.25 + (j + 1) * ((h - 0.5) / 4) - 0.06;
    const [a, b] = xb(u0, u1);
    bx(g, a, b, y0, y1, -t / 2 - 0.06, -t / 2, "cocoa", { top: "cocoa", bottom: true });
  }
  for (const y of [0.6, h - 0.6]) for (const u of [0.12, w - 0.12]) ball(g, X(u), y, -t / 2 - 0.03, 0.06, 6, "lampY");
  ball(g, X(w - 0.35), 2.0, -t / 2 - 0.07, 0.11, 8, "lampY"); // the knob
  g.tris = g.indices.length / 3;
  return g;
}
/** The glow ring round a keyhole plaque (world coordinates), shown once its key is in and turned. */
export function plaqueGlowGeometry(hole) {
  const g = newGeo({}), n = 16, r0 = hole.r + 0.07, r1 = hole.r + 0.2, z = hole.z - 0.03;
  g.part = "plaqueGlow";
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU, P = (r, a) => [hole.x + Math.cos(a) * r, hole.y + Math.sin(a) * r, z];
    quad(g, P(r0, a0), P(r1, a0), P(r1, a1), P(r0, a1), "pepW", [0, 0, -1]);
  }
  g.tris = g.indices.length / 3;
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// the smoke rising past the castle walls (the T145 / T153 purple-green look; decoration only)
export function castleSmokePlan(L) {
  const rr = rng(16131), kx = L.hall.x1 + L.hall.wall, kz0 = L.front.z0, kz1 = L.hall.z1 + L.hall.wall, puffs = [], n = L.smokeN || 26;
  const per = 2 * (2 * kx + (kz1 - kz0)), lerp = (a, b) => a + rr() * (b - a);
  for (let k = 0; k < n; k++) {
    let d = ((k + rr() * 0.5) / n) * per, x, z, ox, oz;
    if (d < 2 * kx) { x = -kx + d; z = kz1; ox = 0; oz = 1; }
    else if ((d -= 2 * kx) < kz1 - kz0) { x = kx; z = kz1 - d; ox = 1; oz = 0; }
    else if ((d -= kz1 - kz0) < 2 * kx) { x = kx - d; z = kz0; ox = 0; oz = -1; }
    else { d -= 2 * kx; x = -kx; z = kz0 + d; ox = -1; oz = 0; }
    if (oz < 0 && Math.abs(x) < 9) { x = Math.sign(x || 1) * (9 + rr() * 6); } // (never over the door and the forecourt)
    const out = lerp(1.5, 4);
    puffs.push({ x: x + ox * out, z: z + oz * out, y0: lerp(5, 13), rise: lerp(22, 36), r0: lerp(3.5, 6.5), a0: lerp(0.38, 0.52), life: lerp(11, 16), phase: rr(), sway: rr() * TAU, sprite: Math.floor(rr() * MIST_TEX.sprite.n), col: k % GATE_SMOKE.lilacEvery === 1 ? GATE_SMOKE.lilac : GATE_SMOKE.green, onLow: k % 2 === 0 });
  }
  const indices = [];
  for (let k = 0; k < puffs.length; k++) { const a = 4 * k; indices.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  return { puffs, nVerts: 4 * puffs.length, indices, tris: indices.length / 3 };
}
export const castleSmokeBuffers = (plan) => ({ positions: new Float32Array(plan.nVerts * 3), colors: new Float32Array(plan.nVerts * 4), uvs: new Float32Array(plan.nVerts * 2), normals: new Float32Array(plan.nVerts * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)) });
/** One puff at time t: { x, y, z, r, a }. */
export function castleSmokeAt(p, t) {
  const tt = t / p.life + p.phase, age = tt - Math.floor(tt), env = smooth(age / 0.25) * smooth((1 - age) / 0.4);
  return { x: p.x + 1.8 * Math.sin(TAU * age + p.sway), y: p.y0 + age * p.rise, z: p.z + 1.8 * Math.cos(TAU * age * 0.7 + p.sway), r: p.r0 * (0.6 + 0.7 * age), a: p.a0 * env };
}
/** Fills the smoke buffers (world space, camera-facing: right / up = the camera's unit vectors); low = Graphics Low (only the onLow puffs). */
export function fillCastleSmoke(plan, t, right, up, out, low = false) {
  const Pp = out.positions, C = out.colors, U = out.uvs, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], T = MIST_TEX.sprite;
  for (let k = 0; k < plan.puffs.length; k++) {
    const p = plan.puffs[k], q = castleSmokeAt(p, t), hide = (low && !p.onLow) || q.a <= 0.002, r = hide ? 0 : q.r;
    const u0 = p.sprite / T.n + T.pad, u1 = (p.sprite + 1) / T.n - T.pad, uv = [[u0, T.v0], [u1, T.v0], [u1, T.v1], [u0, T.v1]];
    for (let j = 0; j < 4; j++) {
      const ax = corners[j][0] * r, ay = corners[j][1] * r * 0.8, v = 4 * k + j;
      Pp[v * 3] = q.x + right[0] * ax + up[0] * ay; Pp[v * 3 + 1] = q.y + right[1] * ax + up[1] * ay; Pp[v * 3 + 2] = q.z + right[2] * ax + up[2] * ay;
      C[v * 4] = p.col[0]; C[v * 4 + 1] = p.col[1]; C[v * 4 + 2] = p.col[2]; C[v * 4 + 3] = hide ? 0 : q.a;
      U[v * 2] = uv[j][0]; U[v * 2 + 1] = uv[j][1];
    }
  }
  return out;
}

/** (Shots only) a red warning ring (inner disc alpha 0.35, ring 0.75) and a dark round shadow (alpha 0.5), radius 1, at y 0. */
export function testMarkGeometry() {
  const zone = newGeo({}), dark = newGeo({}), n = 32;
  zone.part = "testZone"; dark.part = "testShadow";
  const P = (r, k) => [Math.cos((k / n) * TAU) * r, 0, Math.sin((k / n) * TAU) * r];
  const push = (g, a, b, c, rgb, al) => { const k0 = g.positions.length / 3; for (const p of [a, c, b]) { g.positions.push(...p); g.normals.push(0, 1, 0); g.colors.push(rgb[0], rgb[1], rgb[2], al); } g.indices.push(k0, k0 + 1, k0 + 2); };
  for (let k = 0; k < n; k++) {
    push(zone, [0, 0, 0], P(0.86, k), P(0.86, k + 1), [0.95, 0.12, 0.14], 0.32);
    push(zone, P(0.86, k), P(1, k), P(1, k + 1), [0.95, 0.12, 0.14], 0.78); push(zone, P(0.86, k), P(1, k + 1), P(0.86, k + 1), [0.95, 0.12, 0.14], 0.78);
    push(dark, [0, 0, 0], P(1, k), P(1, k + 1), [0.08, 0.04, 0.1], 0.5);
  }
  return { zone, dark };
}


// ---------------------------------------------------------------------------------------------------------------------------------------
// T163: the magic ribbon round the moored balloon's basket (after the arrival scene, until the Magic Show is won)
export const RIBBON = { bands: [[0.3, "magB"], [0.76, "mag"]], out: 0.05, t: 0.055, sy: 1.7, wraps: 4, wrapT: 0.07, bow: { rA: 0.26, rB: 0.15, y: 0.76, tail: 0.34 } };
export function balloonRibbonGeometry(plan) {
  const g = newGeo({});
  g.part = "balloonRibbon";
  const K = BALLOON.basket, R = K.ro + K.crustOut + RIBBON.out, Ri = K.ri - 0.04, y0 = plan.y, top = y0 + K.h + 0.06;
  for (const [h, c] of RIBBON.bands) torus(g, plan.x, y0 + h, plan.z, R, RIBBON.t, 28, 4, c, { sy: RIBBON.sy });
  const dirOf = (b) => [Math.sin(b * DEG), 0, Math.cos(b * DEG)], tanOf = (b) => [Math.cos(b * DEG), 0, -Math.sin(b * DEG)];
  const at = (b, r, y) => { const u = dirOf(b); return [plan.x + u[0] * r, y, plan.z + u[2] * r]; };
  // wraps over the rim (from the outside band up, over the rim, down inside): away from the door opening
  for (let k = 0; k < RIBBON.wraps; k++) {
    const b = plan.door + 90 + (k * 180) / (RIBBON.wraps - 1);
    const pts = [at(b, R, y0 + 0.12), at(b, R, top - 0.05), at(b, (R + Ri) / 2, top + 0.04), at(b, Ri, top - 0.05), at(b, Ri, y0 + K.h - 0.45)];
    for (let i = 1; i < pts.length; i++) stick(g, pts[i - 1], pts[i], RIBBON.wrapT, "magB");
  }
  // the bow at the back (opposite the door): two loops in the wall's tangent plane and two tails
  const bb = plan.door + 180, u = dirOf(bb), tg = tanOf(bb), B = RIBBON.bow, c = at(bb, R + 0.05, y0 + B.y), n = 10;
  for (const sd of [-1, 1]) {
    const cx = [c[0] + tg[0] * sd * B.rA, c[1], c[2] + tg[2] * sd * B.rA], P = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; P.push([cx[0] + tg[0] * Math.cos(a) * B.rA + u[0] * 0.03, cx[1] + Math.sin(a) * B.rB, cx[2] + tg[2] * Math.cos(a) * B.rA + u[2] * 0.03]); }
    for (let i = 1; i < P.length; i++) stick(g, P[i - 1], P[i], 0.06, "mag");
    stick(g, c, [c[0] + tg[0] * sd * 0.2 + u[0] * 0.05, c[1] - B.tail, c[2] + tg[2] * sd * 0.2 + u[2] * 0.05], 0.07, "magB");
  }
  ball(g, c[0] + u[0] * 0.04, c[1], c[2] + u[2] * 0.04, 0.08, 6, "magB");
  g.tris = g.indices.length / 3;
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// T166 (owner 2026-12-30): the replay mark on the empty stage after the Magic Show (Magic Puppupping flew away; the interact point there asks
// "Main pertunjukan sulap lagi?"): a gold star inlaid in the middle of the stage floor (a low 5-point star, 3 cm proud, nothing to trip on) and
// a small star floating over it (drawn self-lit, matCastleGlow; castle.js spins and bobs it). floor: world space; star: local to its centre.
export const REPLAY_MARK = { r: 1.05, ri: 0.45, rise: 0.03, ring: [1.25, 1.4], star: { r: 0.42, ri: 0.18, t: 0.12, y: 1.35 } };
function starPoints(cx, cz, R, r, y, rot = 0) { // a 5-point star outline in the x-z plane (counter-clockwise seen from above)
  const P = [];
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5, q = i % 2 ? r : R; P.push([cx + Math.sin(a) * q, y, cz + Math.cos(a) * q]); }
  return P.reverse();
}
export function replayMarkGeometry(spot) {
  const M = REPLAY_MARK, floor = newGeo({}), star = newGeo({});
  floor.part = "replayMark"; star.part = "replayStar";
  const y = spot.y + 0.002;
  extrude(floor, starPoints(spot.x, spot.z, M.r, M.ri, y), [0, M.rise, 0], "lampY", { side: "lemon" });
  // a thin gold ring round it (flat, on the floor)
  const n = 32;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU, P = (a, r) => [spot.x + Math.sin(a) * r, y + 0.01, spot.z + Math.cos(a) * r];
    quad(floor, P(a0, M.ring[0]), P(a1, M.ring[0]), P(a1, M.ring[1]), P(a0, M.ring[1]), "lemon", UP);
  }
  // the floating star: standing upright (in the x-y plane), t thick (local: its centre at the origin)
  const S = M.star, pts = [];
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, q = i % 2 ? S.ri : S.r; pts.push([Math.sin(a) * q, Math.cos(a) * q, -S.t / 2]); }
  extrude(star, pts.reverse(), [0, 0, S.t], "lampY", { side: "lemon" });
  floor.tris = floor.indices.length / 3; star.tris = star.indices.length / 3;
  return { floor, star };
}

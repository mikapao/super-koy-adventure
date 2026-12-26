// T133: greybox meshes of the Dessert Town hub (world/dessert/hubPlan.js assembleHub output). Flat vertex colours in the biome-sheet row-1
// palette (wafer cream, toasted tan, strawberry, mint, cherry) plus frosting white and chocolate for Tier 2 and the drum.
// The top half is pure geometry (hubGeometry, no Babylon calls; tested in Node for the triangle budget). buildHubLook makes the meshes:
// matDessertOpaque (white diffuse, emissive 0.4, vertex colours, like matVillageOpaque) and, T134, matDessertGlaze (the syrup / stream /
// fountain / lamp surfaces with a flow texture; T134b: the cherry is flat opaque), each with the light plugin (seeThrough) at creation and a warm sample; never cloned.
// T134: the builder is kit.js; the dressing (floor bits, plaza props, rim lamps) is hubDecor.js.
// Meshes: the static hub (one merged mesh), the drum's jelly top (breathes, squashes at a launch), the lift's sundae cup (rides the shaft)
// and its two cookie cogs (turn). The rides already have their final silhouettes (simple prisms and frusta).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { seeThrough, warmSample, gateGeometry, shadowReceiver, shadowDecorCaster, naturalMaterial, HIDDEN_LAYER } from "../pieces.js";
import { TRACE } from "./kit.js"; // T143: the hub is built with its part names (the caster parts)
import { aoField, bakeAO, castGeo, splitGeo } from "./ao.js"; // T143: baked AO and the shadow-only prop casters
import { bumpFrom } from "./bump.js"; // T143: the wafer / rock bump maps
import { LOOK_LIGHT } from "./lookLight.js";
import { regularPoly, polar, bearingOf, SLIDE_JOIN } from "./hubPlan.js";
import { PALETTE, shade, newGeo, tri, quad, UP, DOWN, prism, frustum, box, stick, caneStick, canePost, ball, slab, drips, clipPoly, fanTop, appendGeo, frustumOval, KIT, CANE, insetPoly, extrude, tetra, bevelBlock } from "./kit.js";
import { hubDecor, glazeImage, GLAZE } from "./hubDecor.js";
import { hubLandGeometry, hubRiverGeometry, HILLS, BANK } from "./hubLand.js"; // T134c: the landscape to the horizon; T134e: the river
import { hubSkyGeometry, SKY } from "./hubSky.js"; // T134c: the sky dome, clouds and the far range
import { waferImage, waferUV } from "./waferTex.js"; // T134c: the wafer emboss
import { rockImage, ROCK } from "./rockTex.js"; // T134g: the painted bulging rock (river banks, the courtyard's side walls)
import { spongeImage, spongeUV, SPONGE } from "./spongeTex.js"; // T144: the baked chocolate sponge (the cake drum, the column)
import { riverMistPlan, fillMist, mistBuffers, mistExtents, fountainTintGeometry, POOL_TINT, gateSmokePlan, fillGateSmoke, gateSmokeExtents } from "./riverMist.js"; // T145: the polluted river's mist and swirl tint (T146: and the fountain pool's; T153: the unfinished gates' smoke)
import { mistImage } from "./mistTex.js";
import { buildBalloon } from "./balloon.js"; // T154: the giant cotton-candy balloon on Tier 3 (story step 5)
export { newGeo, HILLS, BANK };

// The palette and the flat-shaded builder live in kit.js (T134); DESSERT is the palette (names -> [r, g, b]).
export const DESSERT = PALETTE;
const C = DESSERT;

// ---- the stone gate in dessert colours (pieces.js gateGeometry, recoloured; its buried slabs and loose tiles dropped) ----
let gateCache = null;
function dessertGate() {
  if (gateCache) return gateCache;
  const src = gateGeometry(), out = { positions: [], normals: [], colors: [] };
  const recol = (r, gg, b) => {
    if (gg > r) return shade(C.mint, Math.min(1.25, gg / 0.64)); // the leaf fans -> mint
    const k = r / b, lum = r / 0.8;
    const base = k < 1.3 ? C.frost : k < 1.63 ? C.straw : C.wafer; // pale tiles -> frosting, sand stone -> strawberry, tan -> wafer cream
    return shade(base, Math.min(1.15, Math.max(0.8, lum)));
  };
  for (let t = 0; t < src.indices.length; t += 3) {
    const ids = [src.indices[t], src.indices[t + 1], src.indices[t + 2]];
    if (Math.max(...ids.map((i) => src.positions[i * 3 + 1])) < 0.8) continue; // sunk 0.72 m: everything lower is under the floor
    for (const i of ids) {
      out.positions.push(src.positions[i * 3], src.positions[i * 3 + 1], src.positions[i * 3 + 2]);
      out.normals.push(src.normals[i * 3], src.normals[i * 3 + 1], src.normals[i * 3 + 2]);
      const c = recol(src.colors[i * 4], src.colors[i * 4 + 1], src.colors[i * 4 + 2]);
      out.colors.push(c[0], c[1], c[2]);
    }
  }
  return (gateCache = out);
}
function addGate(g, goal) {
  const src = dessertGate(), c = Math.cos(goal.yaw), s = Math.sin(goal.yaw);
  const k0 = g.positions.length / 3, n = src.positions.length / 3;
  for (let i = 0; i < n; i++) {
    const lx = src.positions[i * 3], ly = src.positions[i * 3 + 1], lz = src.positions[i * 3 + 2];
    g.positions.push(goal.x + lx * c + lz * s, goal.y + ly, goal.z - lx * s + lz * c);
    const nx = src.normals[i * 3], ny = src.normals[i * 3 + 1], nz = src.normals[i * 3 + 2];
    g.normals.push(nx * c + nz * s, ny, -nx * s + nz * c);
    g.colors.push(src.colors[i * 3], src.colors[i * 3 + 1], src.colors[i * 3 + 2], 1);
    if (i % 3 === 2) g.indices.push(k0 + i - 2, k0 + i, k0 + i - 1); // gateGeometry winds its triangles outward-CCW; Babylon (left-handed) wants a, c, b
    if (i % 3 === 2 && g.trace) g.trace.push(g.part); // T142: the audit's part trace
  }
  g.counts[g.part] = (g.counts[g.part] || 0) + n / 3;
}

// T134: the Sundae Lift's candy-cane spiral rail: radius round the shaft axis (outside its corners), rise per turn, segments per turn
export const HELIX = { r: 1.95, pitch: 5, seg: 14 };
const SLIDE_CANE_BAND = 0.8; // T134b: the slide posts' stripe (even on every post; longer than the courtyard canes' 0.45: the posts are up to 11 m tall)

// T134b: the Tier 3 column's dressing (cream stripes at these heights, wafer pilasters, candy studs), the lift's top
// crossbar. (T134c: the horizon hills, HILLS, moved to hubLand.js; T134e: the stream's banks, BANK, too, with the river.)
export const COLUMN = { stripes: [16.2, 21.0], stripeH: 0.55, pilaster: { w: 0.8, out: 0.12 }, studs: [-1.75, 1.75], studY: 23.9, studR: 0.26 };

// ---- T134f: the portal, after the owner's reference (team/art/dessert-portal-gate-ref.webp) ----
// A wafer platform (the embossed waffle top on matDessertWafer like the bridge deck, a toasted rim ring, layered wafer-sheet sides with
// vanilla cream filling lines, a few sprinkles and crumbs) under a grey chiselled stone gate: two square pillars of stacked blocks and 7
// wedge stones (voussoirs) between the T133 ellipses, every block with 45-degree bevels, a few darker chip facets and crack slivers; on every
// arch stone a thick strawberry icing cap, and on both faces an icing tongue with one long drip; pink icing collars round the pillar tops
// with a zig-zag of hanging drips. Every piece is a closed solid (kit.js bevelBlock / extrude / tetra) and the icing stands off the stone
// (never in a stone plane). Size, position and opening as before (the colliders in hubPlan.js are unchanged: pad disc, posts 1.2 x 3.6 m).
export const PORTAL_ARCH = {
  ri: [2.4, 2.0], ro: [3.6, 3.1], half: 0.6, stones: 7, springY: 3.6, bev: 0.07,
  cap: { lift: 0.01, h: 0.2, over: 0.07, end: 0.05, chamfer: 0.08 },                            // per stone, over its top (extrados) face
  tongue: { off: 0.012, t: 0.034, top: 0.05, ends: 0.06, v: 0.3, neck: 0.16, mid: 0.09, bulb: 0.18, margin: 0.05 }, // the icing on the faces
  // the drips: place along the stone's top (0 = its left end; the higher end gives a long drip room) and wanted length (shortened to stay on the stone)
  front: { f: [0.62, 0.64, 0.58, 0.44, 0.42, 0.36, 0.4], len: [0.5, 0.8, 0.52, 0.74, 0.5, 0.78, 0.5] },
  back: { f: [0.66, 0.6, 0.62, 0.56, 0.4, 0.38, 0.34], len: [0.62, 0.5, 0.76, 0.48, 0.72, 0.56, 0.6] },
  post: { x: 3, w: 1.2, blocks: [1.32, 1.15, 1.15], sink: 0.02, bev: 0.06 },                       // blocks from y -0.02 up to the springing
  collar: { y0: 3.26, y1: 3.62, out: 0.08, chamfer: 0.08, drips: [0.5, 0.3, 0.46, 0.34], dOut: 0.06, dIn: 0.012, tuck: 0.05 },
  pad: { ring: 3.5, layers: [[0.12, "toasted"], [0.09, "van"], [0.36, "waferTan"], [0.09, "van"], [0.36, "waferL"], [0.09, "van"], [0.36, "waferTan"], [0.09, "van"], [0.36, "waferL"], [0.09, "van"], [null, "waferTan"]],
    sprinkles: 18, crumbBearings: [40, 140, 215, 250, 290, 325] },
};
// The portal's pieces: writes into g (opaque) and wafer (the pad top); returns the closed pieces (own geos, also appended to g) for the tests.
function portalGeometry(P, g, wafer, counts) {
  const PA = PORTAL_ARCH, parts = { stones: [], caps: [], tongues: [], posts: [], collars: [], collarDrips: [], faces: [] };
  const piece = (list) => { const k = newGeo(counts); k.part = "portal"; list.push(k); return k; };
  // -- the wafer platform: the waffle top (inner disc + a toasted ring, both on the wafer material), wafer sheets with cream filling down the sides
  wafer.part = "portal";
  frustum(wafer, P.x, P.z, PA.pad.ring, PA.pad.ring, P.top, P.top, 12, null, { top: C.waffle, rot: 15 });
  const PR = P.r / Math.cos(Math.PI / 12); // T142: the 12-gon round the round pad collider (its flat sides were 0.15 m inside it: she stood on nothing drawn)
  { const a = regularPoly(PA.pad.ring, 12, 15), b = regularPoly(PR, 12, 15);
    for (let i = 0; i < 12; i++) { const j = (i + 1) % 12; quad(wafer, [P.x + a[i][0], P.top, P.z + a[i][1]], [P.x + a[j][0], P.top, P.z + a[j][1]], [P.x + b[j][0], P.top, P.z + b[j][1]], [P.x + b[i][0], P.top, P.z + b[i][1]], C.waffle2, UP); } }
  { let y = P.top;
    for (const [h, cn] of PA.pad.layers) { const y1 = h === null ? P.bottom : Math.max(P.bottom, y - h); frustum(g, P.x, P.z, PR, PR, y1, y, 12, C[cn], { rot: 15 }); y = y1; } }
  // -- the stone gate: the arch plane frame (u = x, v = y, w toward the camera side, -z)
  const F = { o: [0, 0, P.archZ], U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, -1] }, H = PA.half; // Q corners are world (x, y)
  const E = (r, q) => [r[0] * Math.cos(q), PA.springY + r[1] * Math.sin(q)];
  const inConvex = (Q, p) => Q.every((a, i) => { const b = Q[(i + 1) % Q.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; });
  const toward = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const centre = (Q) => [Q.reduce((s, p) => s + p[0], 0) / Q.length, Q.reduce((s, p) => s + p[1], 0) / Q.length];
  // the pillars: stacked blocks (faces alternate the two greys), a crack on one front and one back face each, chipped bevels
  const PO = PA.post;
  for (const sd of [-1, 1]) {
    let y = P.top - PO.sink;
    PO.blocks.forEach((h, b) => {
      const x0 = P.x + sd * PO.x - PO.w / 2, x1 = x0 + PO.w, Q = [[x0, y], [x1, y], [x1, y + h], [x0, y + h]], ctr = centre(Q);
      const cr = (edge, f) => ({ edge, f, w: 0.035, tip: toward([Q[edge][0] + (Q[(edge + 1) % 4][0] - Q[edge][0]) * f, Q[edge][1] + (Q[(edge + 1) % 4][1] - Q[edge][1]) * f], ctr, 0.62), colour: C.slateK });
      const geo = piece(parts.posts);
      bevelBlock(geo, F, Q, -H, H, PO.bev, { face: b % 2 ? C.slate : C.slateL, side: C.slate, chip: C.slateD,
        chips: [[1], [3], [2]][b].map((e) => (sd < 0 ? e : (e + 2) % 4)), chipsBack: [[0], [1], [3]][b],
        crack: b === 1 ? cr(sd < 0 ? 2 : 3, 0.35) : null, crackBack: b === 0 ? cr(sd < 0 ? 1 : 3, 0.55) : null });
      appendGeo(g, geo);
      y += h;
    });
  }
  // the 7 arch stones: [ia, ib, ob, oa] (counter-clockwise), faces in the two greys (the keystone light), a crack or a chip on most
  const T = PA.tongue;
  for (let k = 0; k < PA.stones; k++) {
    const qa = Math.PI - (k * Math.PI) / PA.stones, qb = Math.PI - ((k + 1) * Math.PI) / PA.stones;
    const Q = [E(PA.ri, qa), E(PA.ri, qb), E(PA.ro, qb), E(PA.ro, qa)].map(([x, y]) => [P.x + x, y]), ctr = centre(Q);
    const cr = (edge, f, k2 = 0.6) => ({ edge, f, w: 0.035, tip: toward(toward(Q[edge], Q[(edge + 1) % 4], f), ctr, k2), colour: C.slateK });
    const geo = piece(parts.stones);
    bevelBlock(geo, F, Q, -H, H, PA.bev, { face: k === 3 || k % 2 === 0 ? C.slateL : C.slate, side: C.slate, chip: C.slateD,
      chips: [[0], [], [1], [3, 0], [], [0], [1]][k], chipsBack: [[], [0], [], [1], [3], [], [0]][k],
      crack: [cr(1, 0.45), null, cr(0, 0.6, 0.5), null, cr(3, 0.5), null, cr(0, 0.35, 0.5)][k],
      crackBack: [null, cr(3, 0.5), null, cr(0, 0.4, 0.5), null, cr(1, 0.55), null][k] });
    appendGeo(g, geo);
    // the icing cap over the stone's top face: a chunky 6-sided section (chamfered top edges) PA.cap.lift off it, past both faces
    const oa = Q[3], ob = Q[2], L = Math.hypot(ob[0] - oa[0], ob[1] - oa[1]), t2 = [(ob[0] - oa[0]) / L, (ob[1] - oa[1]) / L], n2 = [-t2[1], t2[0]];
    { const CP = PA.cap, A = [oa[0] + t2[0] * CP.end, oa[1] + t2[1] * CP.end], len = L - 2 * CP.end, zf = P.archZ - H - CP.over, zb = P.archZ + H + CP.over;
      const sec = [[CP.lift, zf], [CP.lift + 0.55 * CP.h, zf], [CP.lift + CP.h, zf + CP.chamfer], [CP.lift + CP.h, zb - CP.chamfer], [CP.lift + 0.55 * CP.h, zb], [CP.lift, zb]]
        .map(([h, z]) => [A[0] + n2[0] * h, A[1] + n2[1] * h, z]);
      const cap = piece(parts.caps); extrude(cap, sec, [t2[0] * len, t2[1] * len, 0], C.straw); appendGeo(g, cap); }
    // the icing tongue on each face: from under the cap a V down to a neck, then one long drip with a round bulb (kept on the stone's face)
    const Qm = insetPoly(Q, PA.bev + T.margin);
    for (const side of ["front", "back"]) {
      const S = PA[side], at = (f, h) => [oa[0] + t2[0] * f * L + n2[0] * h, oa[1] + t2[1] * f * L + n2[1] * h];
      const T0 = at(T.ends, T.top), T1 = at(1 - T.ends, T.top), c = at(S.f[k], -T.v);
      const outline = (len) => [T0, T1, [c[0] + T.neck / 2, c[1]], [c[0] + T.mid / 2, c[1] - 0.55 * len], [c[0] + T.bulb / 2, c[1] - len + 0.07], [c[0], c[1] - len - 0.03],
        [c[0] - T.bulb / 2, c[1] - len + 0.07], [c[0] - T.mid / 2, c[1] - 0.55 * len], [c[0] - T.neck / 2, c[1]]];
      let len = S.len[k];
      while (len > 0.16 && !outline(len).slice(2).every((p) => inConvex(Qm, p))) len -= 0.02;
      const z = side === "front" ? P.archZ - H - T.off : P.archZ + H + T.off, d = side === "front" ? -T.t : T.t;
      const tg = piece(parts.tongues); extrude(tg, outline(len).map(([x, y]) => [x, y, z]), [0, 0, d], C.straw); appendGeo(g, tg);
      parts.faces.push({ stone: k, side, Q, outline: outline(len), len });
    }
  }
  // the icing collars round the pillar tops (8-sided: chamfered corners) and their zig-zag of hanging drips (closed tetrahedra) on all 4 sides
  const CO = PA.collar;
  for (const sd of [-1, 1]) {
    const cx = P.x + sd * PO.x, cz = P.archZ, hs = PO.w / 2 + CO.out, ch = CO.chamfer;
    const oct = [[hs, -hs + ch], [hs, hs - ch], [hs - ch, hs], [-hs + ch, hs], [-hs, hs - ch], [-hs, -hs + ch], [-hs + ch, -hs], [hs - ch, -hs]];
    const col = piece(parts.collars); extrude(col, oct.map(([a, b]) => [cx + a, CO.y0, cz + b]), [0, CO.y1 - CO.y0, 0], C.straw); appendGeo(g, col);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = -nz, tz = nx, span = hs - ch, n = CO.drips.length, yT = CO.y0 + CO.tuck;
      const pt = (along, out, y) => [cx + nx * out + tx * along, y, cz + nz * out + tz * along];
      for (let j = 0; j < n; j++) {
        const a = -span + (2 * span * j) / n, b = -span + (2 * span * (j + 1)) / n, m = (a + b) / 2;
        const dr = piece(parts.collarDrips);
        tetra(dr, pt(a, PO.w / 2 + CO.dOut, yT), pt(b, PO.w / 2 + CO.dOut, yT), pt(m, PO.w / 2 + CO.dIn, yT), pt(m, PO.w / 2 + CO.dIn, CO.y0 - CO.drips[(j + (nx + nz > 0 ? 0 : 1)) % n]), C.straw);
        appendGeo(g, dr);
      }
    }
  }
  // -- sprinkles on the wafer top (flat, BITS-like 6 mm over it, never overlapping, clear of the pillars) and a few crumbs at the rim
  const crumbs = PA.pad.crumbBearings.map((b, i) => { const p = polar(3.85 + 0.12 * (i % 2), b); return { x: P.x + p.x, z: P.z + p.z, s: 0.2 + 0.04 * (i % 3) }; });
  crumbs.forEach((c, i) => KIT.crumb(g, { x: c.x, y: P.top, z: c.z, s: c.s, h: c.s * 0.5, a: i * 0.9, colour: ["waferTan", "waffle2", "biscuit"][i % 3], top: ["waffle2", "biscuit", "waferTan"][i % 3] }));
  { let seed = 1340, placed = 0; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, took = [];
    for (let tries = 0; placed < PA.pad.sprinkles && tries < 2000; tries++) {
      const r = Math.sqrt(rnd()) * 3.9, a = rnd() * 360, p = polar(r, a), x = P.x + p.x, z = P.z + p.z, L = 0.42;
      if (Math.abs(Math.abs(x - P.x) - PO.x) < PO.w / 2 + 0.3 && Math.abs(z - P.archZ) < PO.w / 2 + 0.3) continue; // a pillar
      if (took.some((q) => Math.hypot(q.x - x, q.z - z) < L + 0.08) || crumbs.some((c) => Math.hypot(c.x - x, c.z - z) < c.s + L / 2 + 0.05)) continue;
      KIT.plane(g, { x, y: P.top + 0.006, z, w: L, d: 0.13, yaw: rnd() * Math.PI, colour: ["straw", "mint", "cherry", "lemon"][placed % 4] });
      took.push({ x, z }); placed++;
    }
    parts.sprinkles = took; parts.crumbs = crumbs; }
  return parts;
}

// ---- T144: the slide's joins to the cake (hubPlan.js SLIDE_JOIN: the canopy deck and the bank; their colliders are there) ----
// The canopy deck: a frosting deck slab (straw sides) from SLIDE_JOIN.deckIn inside the Tier 2 rim (its top SLIDE_JOIN.deckSink under the
// terrace: hidden there) out to the chute's inner edge. The bank: a strawberry bank against the drum along the whole chute, its top
// SLIDE_JOIN.bankTop over the chute from the wall to the chute's inner edge, its chute-side face down to the chute's underside, its
// underside, its drum-side face where it stands over the Tier 2 top and both end caps. Segments every 3 degrees plus the drum's corners and
// the run-out's knee (the wall and the chute are straight lines between them). Part names "slideDeck" / "slideBank" (the structure audit
// checks them; the chute itself is a ride). Returns { deck: { b, rIn, rOut, top }, bank: [{ b, wall, rIn, top, bottom }] } for the tests.
function slideJoins(g, hub, T2) {
  const SL = hub.slide, SJ = SLIDE_JOIN, D = SL.deck, B = SL.bank, rIn = SL.deck.rIn;
  const P = (r, b, y) => { const p = polar(r, b); return [p.x, y, p.z]; };
  const bearings = (b0, b1, step) => {
    const out = new Set([b0, b1]);
    for (let b = b0; b < b1; b += step) out.add(+b.toFixed(9));
    const vs = 360 / T2.n; for (let k = Math.ceil((b0 - T2.rot) / vs); T2.rot + k * vs < b1; k++) out.add(T2.rot + k * vs);
    if (SL.b1 > b0 && SL.b1 < b1) out.add(SL.b1);
    return [...out].sort((a, b) => a - b);
  };
  // the deck
  g.part = "slideDeck";
  const yT = D.y - SJ.deckSink, yB = yT - SJ.deckH, db = bearings(D.b0, D.b1, 1);
  for (let i = 0; i < db.length - 1; i++) {
    const a = db[i], b = db[i + 1], wa = SL.wallR(a) - SJ.deckIn, wb = SL.wallR(b) - SJ.deckIn, out = polar(1, (a + b) / 2);
    quad(g, P(wa, a, yT), P(rIn, a, yT), P(rIn, b, yT), P(wb, b, yT), C.frost, UP);
    quad(g, P(wa, a, yB), P(rIn, a, yB), P(rIn, b, yB), P(wb, b, yB), C.straw, DOWN);
    quad(g, P(rIn, a, yB), P(rIn, b, yB), P(rIn, b, yT), P(rIn, a, yT), C.straw, [out.x, 0, out.z]);
  }
  { const a = D.b0, back = polar(1, a - 90); quad(g, P(SL.wallR(a) - SJ.deckIn, a, yB), P(rIn, a, yB), P(rIn, a, yT), P(SL.wallR(a) - SJ.deckIn, a, yT), C.straw, [back.x, 0, back.z]); }
  // the bank
  g.part = "slideBank";
  const bb = bearings(B.b0, B.b1, 3), bank = [];
  const at = (b) => { const y = SL.yAt(b); return { b, wall: SL.wallR(b), rIn, top: y + B.top, bottom: y - 0.15 }; };
  for (const b of bb) bank.push(at(b));
  for (let i = 0; i < bank.length - 1; i++) {
    const A = bank[i], Z = bank[i + 1], out = polar(1, (A.b + Z.b) / 2);
    quad(g, P(A.wall, A.b, A.top), P(rIn, A.b, A.top), P(rIn, Z.b, Z.top), P(Z.wall, Z.b, Z.top), C.straw, UP);
    quad(g, P(rIn, A.b, A.bottom), P(rIn, Z.b, Z.bottom), P(rIn, Z.b, Z.top), P(rIn, A.b, A.top), C.straw, [out.x, 0, out.z]);
    quad(g, P(A.wall, A.b, A.bottom), P(rIn, A.b, A.bottom), P(rIn, Z.b, Z.bottom), P(Z.wall, Z.b, Z.bottom), C.straw, DOWN);
    if (A.top > T2.top + 1e-6 || Z.top > T2.top + 1e-6) { // over the Tier 2 top: the bank's drum side shows (a little kerb at the rim)
      const lo = T2.top, ta = Math.max(lo, A.top), tz = Math.max(lo, Z.top);
      if (ta > lo + 1e-6 && tz > lo + 1e-6) quad(g, P(A.wall, A.b, lo), P(Z.wall, Z.b, lo), P(Z.wall, Z.b, tz), P(A.wall, A.b, ta), C.straw, [-out.x, 0, -out.z]);
      else tri(g, P(A.wall, A.b, lo), P(Z.wall, Z.b, lo), ta > tz ? P(A.wall, A.b, ta) : P(Z.wall, Z.b, tz), C.straw, [-out.x, 0, -out.z]);
    }
  }
  for (const [E, dir] of [[bank[0], -90], [bank[bank.length - 1], 90]]) { const n = polar(1, E.b + dir); quad(g, P(E.wall, E.b, E.bottom), P(rIn, E.b, E.bottom), P(rIn, E.b, E.top), P(E.wall, E.b, E.top), C.straw, [n.x, 0, n.z]); }
  return { deck: { b0: D.b0, b1: D.b1, rIn, top: yT, bottom: yB }, bank };
}

// ---- T144: the sponge walls ----
// The side faces of a regular polygon's bands (bands [[y0, y1, colour], ...]) on the sponge geo: u = metres round the polygon from its first
// vertex (counter-clockwise, to the right as seen from outside) over a whole number of SPONGE.m repeats (no seam, the same texel size on
// every face), v = y / SPONGE.h (spongeTex.js: one texture spans the whole cake, its layers at their own heights). Each band is recorded in
// `layers` ({ y0, y1, kind: "cream" for the vanilla stripes, else "sponge" }) for spongeImage.
function spongeWall(geo, poly, bands, layers) {
  const n = poly.length, side = Math.hypot(poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]), um = (n * side) / Math.max(1, Math.round((n * side) / SPONGE.m));
  for (const [y0, y1, col] of bands) {
    layers.push({ y0, y1, kind: col === C.van ? "cream" : "sponge" });
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], ex = (b[0] - a[0]) / side, ez = (b[1] - a[1]) / side;
      geo.uvAt = (q) => spongeUV(i * side + (q[0] - a[0]) * ex + (q[2] - a[1]) * ez, q[1], um);
      quad(geo, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col, [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]);
    }
  }
  geo.uvAt = null;
}

// ---- the whole hub ----
// hub = assembleHub(json).hub. Returns { static, glaze, wafer, rock (T134g: the courtyard's rock side walls, rock uvs), cupWafer / ringSponge (T146: the fountain's waffle cup and biscuit ring, merged into the wafer / sponge meshes), jelly, cabin, cogA, cogB, helix, lollies, bits, lamps, pivots, liftTop, portal (T134f: the
// closed gate pieces, the tongue outlines, sprinkles, crumbs), counts, tris }. jelly is
// local to the drum's top centre (x, z = 0, y = 0 at the jelly's foot), cabin local to the cabin floor's top centre, the cogs local to their
// axles (axis = z), helix local to the shaft axis (y = world y). T134: glaze (with uvs) = the glaze material's surfaces; lollies = the
// spinning lollipop discs ({ geo, pivot, yaw, phase, spin }); bits = the floor bits; lamps = the Tier 3 rim lamps (hubDecor.js).
export function hubGeometry(hub) {
  const counts = {};
  const g = newGeo(counts);
  const glaze = newGeo(counts, { uv: true }); // T134: the glaze surfaces (syrup, the stream, the pool and jets, the lamps)
  const wafer = newGeo(counts, { uv: true }); // T134c: the wafer-embossed tops (matDessertWafer): the Tier 1 checker, the bridge deck, the portal pad
  wafer.uvAt = waferUV;
  const rock = newGeo(counts, { uv: true }); // T134g: the painted rock (matDessertRock): the courtyard's side walls (+ the river's rock banks)
  const sponge = newGeo(counts, { uv: true }); // T144: the chocolate sponge (matDessertSponge): the cake drum's and the column's layers
  const T1 = hub.tiers[1], T2 = hub.tiers[2], T3 = hub.tiers[3];

  // Tier 1: the Wafer Courtyard (checker wafer tiles, toasted sides, a strawberry trim band)
  g.part = "tier1"; wafer.part = "tier1";
  const oct = regularPoly(T1.r, T1.n, T1.rot), dodeca = regularPoly(T2.r, T2.n, T2.rot);
  const insideT2 = (x, z) => clipPoly([[x, z]], dodeca).length === 1;
  for (let x = -T1.r; x < T1.r; x += 2) for (let z = -T1.r; z < T1.r; z += 2) {
    if ([[x, z], [x + 2, z], [x + 2, z + 2], [x, z + 2]].every(([a, b]) => insideT2(a, b))) continue; // under the cake drum
    const p = clipPoly([[x, z], [x + 2, z], [x + 2, z + 2], [x, z + 2]], oct);
    if (p.length >= 3) fanTop(wafer, p, T1.top, Math.abs((x + z) / 2) % 2 === 0 ? C.wafer : C.waferL);
  }
  // T134g: the side walls are a sandy rock face (the key art) under the strawberry trim band: u runs round the octagon (counter-clockwise =
  // to the right as seen from outside), a whole number of texture repeats round it (no seam), v = y
  rock.part = "tier1";
  { const n = oct.length, side = Math.hypot(oct[1][0] - oct[0][0], oct[1][1] - oct[0][1]), um = (n * side) / Math.max(1, Math.round((n * side) / ROCK.m));
    for (let i = 0; i < n; i++) {
      const a = oct[i], b = oct[(i + 1) % n], ex = (b[0] - a[0]) / side, ez = (b[1] - a[1]) / side;
      rock.uvAt = (q) => [(i * side + (q[0] - a[0]) * ex + (q[2] - a[1]) * ez) / um, q[1] / um];
      quad(rock, [a[0], T1.bottom, a[1]], [b[0], T1.bottom, b[1]], [b[0], T1.top - 0.35, b[1]], [a[0], T1.top - 0.35, a[1]], C.rockL, [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]);
    }
    rock.uvAt = null; }
  prism(g, oct, T1.top - 0.35, T1.top, null, C.straw);

  // Tier 2: the cake drum (chocolate-cake layers with vanilla cream stripes, a pink frosting band with drips over the edge, the frosting
  // terrace top and a strawberry ring path)
  g.part = "tier2";
  const bands = [[T2.bottom, 3.8, C.cocoa], [3.8, 4.4, C.van], [4.4, 8, C.cocoa], [8, 8.6, C.van], [8.6, T2.top - 0.7, C.cocoa], [T2.top - 0.7, T2.top, C.straw]];
  // T144: the chocolate sponge layers and their cream stripes are on the sponge geo (matDessertSponge: spongeTex.js, uvs round the drum);
  // the frosting band stays on the opaque mesh
  const spongeLayers = [];
  sponge.part = "tier2";
  spongeWall(sponge, dodeca, bands.slice(0, -1), spongeLayers);
  prism(g, dodeca, bands[bands.length - 1][0], bands[bands.length - 1][1], null, bands[bands.length - 1][2]);
  prism(g, dodeca, T2.top, T2.top, C.frost, null);
  dodeca.forEach((a, i) => { const b = dodeca[(i + 1) % dodeca.length], m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; drips(g, a, b, T2.top - 0.7, Math.round(1.5 * T2.r / 5), 1.1, C.straw, m); });
  { const n = 32, r0 = regularPoly(T2.r * 0.8, n, 0), r1 = regularPoly(T2.r * 0.83, n, 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g, [r0[i][0], T2.top + 0.01, r0[i][1]], [r0[j][0], T2.top + 0.01, r0[j][1]], [r1[j][0], T2.top + 0.01, r1[j][1]], [r1[i][0], T2.top + 0.01, r1[i][1]], C.straw, UP); } }

  // Tier 3: the summit column (dark chocolate, a frosting cap with drips) and the cherry
  g.part = "tier3";
  const twelve = regularPoly(T3.r, T3.n, T3.rot);
  // T134b: dark chocolate cake layers with vanilla cream filling stripes (like the drum), wafer pilasters on every face and a row of candy
  // studs between them, under the frosting cap and its drips
  { const capY = T3.top - 1.5, bands = [[T3.bottom, COLUMN.stripes[0], C.cocoaD]];
    COLUMN.stripes.forEach((y, i) => { bands.push([y, y + COLUMN.stripeH, C.van]); bands.push([y + COLUMN.stripeH, i + 1 < COLUMN.stripes.length ? COLUMN.stripes[i + 1] : capY, C.cocoaD]); });
    sponge.part = "tier3"; // T144: the column's sponge layers and cream stripes on the sponge geo too
    spongeWall(sponge, twelve, bands, spongeLayers);
    const a3 = T3.r * Math.cos(Math.PI / T3.n);
    twelve.forEach((a, i) => {
      const b = twelve[(i + 1) % twelve.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ml = Math.hypot(mx, mz), nx = mx / ml, nz = mz / ml, yaw = Math.atan2(nx, nz);
      const P = COLUMN.pilaster, d = P.out + 0.04; // the back face 4 cm inside the column (hidden): never on the column's plane
      box(g, nx * (a3 + P.out - d / 2), (T3.bottom + capY) / 2, nz * (a3 + P.out - d / 2), P.w, capY - T3.bottom, d, yaw, C.waferB, { top: C.waferTan, noBottom: true });
      const tx = -nz, tz = nx; // along the face
      COLUMN.studs.forEach((off, j) => { const sc = [C.straw, C.mint, C.lemon][(i + j) % 3];
        ball(g, nx * a3 + tx * off, COLUMN.studY, nz * a3 + tz * off, COLUMN.studR, 6, sc); });
    }); }
  prism(g, twelve, T3.top - 1.5, T3.top, C.frost, C.frost);
  twelve.forEach((a, i) => { const b = twelve[(i + 1) % twelve.length], m = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]; drips(g, a, b, T3.top - 1.5, Math.round(T3.r / 3), 0.8, C.frost, m); });
  const ch = hub.cherry;
  const cs = ch.r / 1.4; // the cherry landmark scales with its radius (1.4 m = the original size)
  // T134b: the cherry is flat (matDessertOpaque, specular black): no shine, no glint facet; big and red
  ball(g, ch.x, ch.y + 0.9 * ch.r, ch.z, ch.r, 12, C.cherry, { sy: 0.9 });
  stick(g, [ch.x, ch.y + 1.72 * ch.r, ch.z], [ch.x + 0.5 * cs, ch.y + 2.57 * ch.r, ch.z + 0.3 * cs], 0.14 * cs, C.cocoaD);
  ball(g, ch.x + 0.75 * cs, ch.y + 2.46 * ch.r, ch.z + 0.3 * cs, 0.3 * cs, 6, C.mint, { sy: 0.4 });

  // T134e: the chocolate river (water, banks, the waterfall) is hubLand.js hubRiverGeometry; buildHubLook merges it into the glaze, wafer
  // and land meshes (its triangles count in the landscape budget)
  // the south portal (T134f: the owner's reference): the wafer platform and the grey chiselled stone gate with pink icing (portalGeometry)
  g.part = "portal";
  const portal = portalGeometry(hub.portal, g, wafer, counts);

  // the humped waffle + chocolate bridge with chocolate rails, and the welcome arch
  g.part = "bridge"; wafer.part = "bridge";
  const BR = hub.bridge, hw = BR.w / 2, X = { x: 1, z: 0 };
  BR.segs.forEach((s, i) => slab(g, { x: 0, y: s.ya, z: s.za }, { x: 0, y: s.yb, z: s.zb }, X, BR.w, 0.5, i % 2 ? C.waffle : C.waffle2, C.choc, wafer)); // T134c: the deck top is embossed
  // T134d: the two landings (the portal pad -> first plank, last plank -> the courtyard rim): flat deck, 4 mm under the plank / floor tops (no z-fight)
  BR.landings.forEach((l, i) => slab(g, { x: 0, y: -0.009, z: l.za }, { x: 0, y: -0.009, z: l.zb }, X, BR.w, 0.5, i % 2 ? C.waffle : C.waffle2, C.choc, wafer)); // (T142: 9 mm under: at 4 mm they z-fought with the pad / the floor)
  // T134: the waffle grid: two toasted grooves along the deck and one across each plank (1 cm proud of the top)
  BR.segs.forEach((s) => {
    const yz = (z) => s.ya + ((s.yb - s.ya) * (z - s.za)) / (s.zb - s.za) + 0.01;
    for (const gx of [-0.75, 0.75]) quad(g, [gx - 0.07, yz(s.za), s.za], [gx + 0.07, yz(s.za), s.za], [gx + 0.07, yz(s.zb), s.zb], [gx - 0.07, yz(s.zb), s.zb], C.waferTan, UP);
    const zm = (s.za + s.zb) / 2;
    quad(g, [-hw + 0.25, yz(zm - 0.07), zm - 0.07], [hw - 0.25, yz(zm - 0.07), zm - 0.07], [hw - 0.25, yz(zm + 0.07), zm + 0.07], [-hw + 0.25, yz(zm + 0.07), zm + 0.07], C.waferTan, UP);
  });
  for (const sd of [-1, 1]) {
    const x = sd * (hw - 0.1);
    const pts = [BR.segs[0].za, ...BR.segs.map((s) => s.zb)].map((z) => [x, BR.y(z), z]);
    pts.forEach((p) => stick(g, p, [p[0], p[1] + 1.0, p[2]], 0.18, C.cocoaD));
    for (let i = 0; i < pts.length - 1; i++) stick(g, [pts[i][0], pts[i][1] + 1.0, pts[i][2]], [pts[i + 1][0], pts[i + 1][1] + 1.0, pts[i + 1][2]], 0.16, C.choc);
  }
  { const A = hub.arch;
    [-1, 1].forEach((sd) => box(g, sd * A.postX, (hub.stream.y + 4.4) / 2, A.z, 1, 4.4 - hub.stream.y, 1, 0, C.choc));
    const arc = []; for (let i = 0; i <= 8; i++) { const t = i / 8; arc.push([A.postX * (2 * t - 1), 4.4 + 3.0 * Math.sin(Math.PI * t), A.z]); }
    for (let i = 0; i < 8; i++) { stick(g, arc[i], arc[i + 1], 0.85, C.cocoa); stick(g, [arc[i][0], arc[i][1], A.z - 0.45], [arc[i + 1][0], arc[i + 1][1], A.z - 0.45], 0.4, i % 2 ? C.waffle : C.waffle2); }
    ball(g, 0, 7.75, A.z, 0.42, 8, C.cherry); }

  // the Jelly Bounce Drum (static part: the lime gumdrop base, marshmallow bumpers, two up-chevrons) and its macaron step
  g.part = "drum";
  const D = hub.drum;
  frustum(g, D.x, D.z, D.r, D.r - 0.05, 0, 0.2, 10, C.lime);
  for (let i = 0; i < 8; i++) { const p = polar(D.r + 0.14, i * 45 + 22.5); frustum(g, D.x + p.x, D.z + p.z, 0.16, 0.14, 0.02, 0.3, 6, i % 2 ? C.straw : C.stick, { top: i % 2 ? C.straw : C.stick }); }
  for (const [y, col] of [[2.6, C.lime], [3.3, C.stick]]) for (const yaw of [0, Math.PI / 2]) {
    const c = Math.cos(yaw), s = Math.sin(yaw), A = (lx, ly) => [D.x + lx * c, y + ly, D.z - lx * s];
    stick(g, A(-0.55, -0.45), A(0, 0), 0.16, col); stick(g, A(0, 0), A(0.55, -0.45), 0.16, col);
  }
  g.part = "macaron";
  // T142b: the step is two stacked flat macarons (hubPlan MACARON_STACK, each a flat disc collider of its radius): a lower shell, the cream
  // filling a little inset, an upper shell with its flat top 0.01 m over the collider top; no part wider than its collider
  D.macarons.forEach((m, k) => {
    const h = m.top + 0.01 - m.y0, sh = k ? [C.mint, C.pista] : [C.straw, C.straw], rot = 15 * k;
    frustum(g, m.x, m.z, m.r * 0.93, m.r, m.y0 - 0.01, m.y0 + h * 0.4, 14, sh[0], { rot });
    frustum(g, m.x, m.z, m.r * 0.92, m.r * 0.92, m.y0 + h * 0.4, m.y0 + h * 0.6, 14, C.frost, { rot });
    frustum(g, m.x, m.z, m.r, m.r * 0.97, m.y0 + h * 0.6, m.top + 0.01, 14, sh[1], { rot, top: sh[1] });
  });

  // the Chocolate-Bar Drawbridge: a segmented chocolate bar deck, gumdrop towers with cherry finials, licorice chains, wafer-stick rails
  g.part = "drawbridge";
  const DK = hub.deck, F = DK.frame;
  const dp = (s, t = 0, dy = 0) => { const p = F.at(s, t); return { x: p.x, y: F.yAt(s) + dy, z: p.z }; };
  slab(g, dp(DK.lowS), dp(F.sKnee), F.lat, DK.w, 0.3, C.choc, C.cocoaD);
  slab(g, dp(F.sKnee), dp(F.sTop), F.lat, DK.w, 0.3, C.choc, C.cocoaD);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const s0 = DK.lowS + (F.run * (i + 0.08)) / 5, s1 = DK.lowS + (F.run * (i + 0.92)) / 5, t = (j - 1) * (DK.w / 3);
    slab(g, dp(s0, t, 0.025), dp(s1, t, 0.025), F.lat, DK.w / 3 - 0.12, 0.05, C.cocoa, C.cocoa); // (T142b: 0.025 m proud, was 0.05: her feet sank into the bar's pieces on the deck ramp)
  }
  DK.towers.forEach((tw, i) => {
    const col = i ? C.mint : C.straw;
    frustum(g, tw.x, tw.z, tw.r, tw.r * 0.8, tw.y, tw.y + 1.6, 8, col);
    frustum(g, tw.x, tw.z, tw.r * 0.8, 0.12, tw.y + 1.6, tw.y + 2.3, 8, col, { top: col });
    ball(g, tw.x, tw.y + 2.55, tw.z, 0.25, 6, C.cherry);
  });
  DK.towers.forEach((tw, i) => { // licorice chains from the tower tops to the deck's lower corners (visual only; T134: thicker links)
    const end = dp(DK.lowS + 0.1, (i ? 1 : -1) * (DK.w / 2 - 0.05), 0.05), top = [tw.x, tw.y + 2.0, tw.z], n = 8;
    for (let k = 0; k < n; k++) {
      const f0 = k / n, f1 = (k + 1) / n, sag = (f) => -0.6 * Math.sin(Math.PI * f);
      const P0 = [top[0] + (end.x - top[0]) * f0, top[1] + (end.y - top[1]) * f0 + sag(f0), top[2] + (end.z - top[2]) * f0];
      const P1 = [top[0] + (end.x - top[0]) * f1, top[1] + (end.y - top[1]) * f1 + sag(f1), top[2] + (end.z - top[2]) * f1];
      stick(g, P0, P1, 0.22, k % 2 ? C.licRed : C.licorice);
    }
    ball(g, end.x, end.y + 0.05, end.z, 0.2, 6, C.licorice); // the chain's anchor on the deck
  });
  for (const sd of [-1, 1]) {
    const t = sd * (DK.w / 2 + 0.08), posts = [0, 1, 2, 3].map((k) => dp(DK.lowS + 0.1 + ((F.run - 0.2) * k) / 3, t));
    posts.forEach((p) => stick(g, [p.x, p.y, p.z], [p.x, p.y + 0.75, p.z], 0.09, C.waferB));
    stick(g, [posts[0].x, posts[0].y + 0.75, posts[0].z], [posts[3].x, posts[3].y + 0.75, posts[3].z], 0.1, C.waferTan);
  }
  { const a = dp(DK.lowS - 0.05, -DK.w / 2 - 0.1, 0.3), b = dp(DK.lowS - 0.05, DK.w / 2 + 0.1, 0.3); stick(g, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.12, C.waferTan); }

  // the Sundae Lift: candy-cane corner posts, crossed wafer-stick lattice, the gangplank, the opening's pink frame
  g.part = "lift";
  const L = hub.lift, sh = L.shaft;
  const cin = 0.1; // T142: the corner canes and the lattice 0.1 m in from the shaft's outer corners (they reached 0.11-0.13 m out past the wall colliders)
  const corners = [[sh.x0 + cin, sh.z0 + cin], [sh.x1 - cin, sh.z0 + cin], [sh.x1 - cin, sh.z1 - cin], [sh.x0 + cin, sh.z1 - cin]];
  corners.forEach(([x, z]) => caneStick(g, [x, L.y0, z], [x, L.wallTop, z], 0.16, CANE.cols.map((c) => C[c]), 1.5)); // T134b: the strong cane red
  const faces = [ // [corner a, corner b, y from, y to]
    [corners[2], corners[3], L.y0, L.wallTop], [corners[1], corners[2], L.y0, L.wallTop], [corners[3], corners[0], L.y0, L.topTop], [corners[0], corners[1], L.y0 + L.openH, L.wallTop],
  ];
  for (const [a, b, y0, y1] of faces) {
    const n = Math.max(1, Math.round((y1 - y0) / 2.9));
    for (let k = 0; k < n; k++) {
      const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n;
      stick(g, [a[0], ya, a[1]], [b[0], yb, b[1]], 0.09, C.waferB, 3); // T134b: 3-sided (the lift's tris pay for the top crossbar)
      stick(g, [b[0], ya, b[1]], [a[0], yb, a[1]], 0.09, C.waferB, 3);
    }
  }
  for (const y of [L.y0 + L.openH, (L.y0 + L.wallTop) / 2 + 1, L.wallTop]) for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4]; stick(g, [a[0], y, a[1]], [b[0], y, b[1]], 0.12, C.waferTan); }
  { const pl = L.gangplank; box(g, (pl.x0 + pl.x1) / 2, pl.y - 0.106, pl.z, pl.x1 - pl.x0, 0.2, pl.w, 0, C.waferB, { top: C.wafer }); // (T142: 6 mm under the Tier 3 top it overlaps: no shared plane)
    for (const sd of [-1, 1]) stick(g, [pl.x0, pl.y - 0.012, pl.z + sd * pl.w / 2], [pl.x1, pl.y - 0.012, pl.z + sd * pl.w / 2], 0.06, C.straw); } // (T142: <= 0.03 m proud of the gangplank)
  { const y = L.y0 + L.openH, z = sh.z0 + 0.08; stick(g, [sh.x0 + 0.08, L.y0, z], [sh.x0 + 0.08, y, z], 0.14, C.straw); stick(g, [sh.x1 - 0.08, L.y0, z], [sh.x1 - 0.08, y, z], 0.14, C.straw); stick(g, [sh.x0 + 0.08, y, z], [sh.x1 - 0.08, y, z], 0.18, C.straw); } // (T142: on the shaft's line, in from the corners: it stood 0.13 m in her way)
  // T134: the candy-cane spiral rail round the shaft (its own mesh, local to the shaft axis: it turns with the cogs, so its stripes scroll)
  const helix = newGeo(counts); helix.part = "lift";
  { const y0 = L.y0 + L.openH + 0.6, y1 = L.topTop - 0.8, turns = (y1 - y0) / HELIX.pitch, n = Math.round(turns * HELIX.seg);
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns * 2 * Math.PI, p = [HELIX.r * Math.cos(a), y0 + ((y1 - y0) * i) / n, HELIX.r * Math.sin(a)];
      if (prev) stick(helix, prev, p, 0.16, i % 2 ? C.caneR : C.pepW, 3);
      prev = p;
    } }

  // T134b: the cookie cogs on top of the truss sit on a candy-cane crossbar (at their axle height, right behind them) on two short posts
  const cogZ = sh.z1 + 0.08, axleY = L.wallTop + 0.45, COG_HALF = 0.09, barT = 0.16; // (T134: 0.75 over the truss, floating)
  const liftTop = { bar: { x0: sh.x0, x1: sh.x1, y: axleY, z: cogZ - COG_HALF - barT / 2 + 0.005, t: barT },
    cogs: [{ x: L.x - 0.45, y: axleY, z: cogZ, r: 0.7, half: COG_HALF }, { x: L.x + 0.62, y: axleY, z: cogZ, r: 0.48, half: COG_HALF }] };
  { const B = liftTop.bar;
    caneStick(g, [B.x0, B.y, B.z], [B.x1, B.y, B.z], B.t, CANE.cols.map((c) => C[c]), 0.4, 3);
    for (const x of [B.x0, B.x1]) caneStick(g, [x, L.wallTop - 0.06, B.z], [x, B.y + B.t / 2, B.z], B.t, CANE.cols.map((c) => C[c]), 0.4, 3);
    for (const c of liftTop.cogs) ball(g, c.x, c.y, c.z + c.half + 0.05, 0.13, 6, C.caneR, { sy: 1 }); } // the axle caps in front of the cogs

  // the Syrup Spiral Slide: a strawberry-syrup chute with scalloped frosting lips, candy-cane posts, the sugar-cone canopy at the top
  g.part = "slide";
  const SL = hub.slide, sw = SL.w / 2;
  glaze.part = "slide";
  { const kL = GLAZE.k.slide, V = GLAZE.v, DEGR = Math.PI / 180; // u = -(arc length) * k (it flows toward the larger bearing), v across
    glaze.uvAt = (p) => [-bearingOf(p[0], p[2]) * DEGR * SL.r * kL, V.slideA + ((Math.hypot(p[0], p[2]) - (SL.r - sw)) / (2 * sw)) * (V.slideB - V.slideA)]; }
  const chute = [];
  for (let b = SL.b0; b <= SL.b1 + SL.runout + 1e-9; b += 3) chute.push(b);
  if (chute[chute.length - 1] < SL.b1 + SL.runout) chute.push(SL.b1 + SL.runout);
  for (let i = 0; i < chute.length - 1; i++) {
    const b0 = chute[i], b1 = chute[i + 1], y0 = SL.yAt(b0), y1 = SL.yAt(b1);
    const pin = (b, y, r) => { const p = polar(r, b); return [p.x, y, p.z]; };
    const i0 = pin(b0, y0, SL.r - sw), o0 = pin(b0, y0, SL.r + sw), i1 = pin(b1, y1, SL.r - sw), o1 = pin(b1, y1, SL.r + sw);
    quad(glaze, i0, o0, o1, i1, C.syrup, UP); // T134: the syrup is glaze and flows down the chute
    const lift = (p, dy) => [p[0], p[1] + dy, p[2]];
    quad(g, lift(i0, -0.15), lift(o0, -0.15), lift(o1, -0.15), lift(i1, -0.15), C.straw, DOWN);
    const mo = polar(1, (b0 + b1) / 2), outN = [mo.x, 0, mo.z], inN = [-mo.x, 0, -mo.z];
    quad(g, lift(o0, -0.15), lift(o1, -0.15), lift(o1, 0.3), lift(o0, 0.3), C.straw, outN);
    quad(g, lift(o0, 0), lift(o1, 0), lift(o1, 0.3), lift(o0, 0.3), C.straw, inN);
    // (T144: the inner lip is the bank's chute-side face now: slideJoins below)
    const om = pin((b0 + b1) / 2, (y0 + y1) / 2, SL.r + sw);
    tri(g, lift(o0, 0.3), lift(o1, 0.3), lift(om, 0.48), C.frost, outN); // a frosting scallop on the outer lip
  }
  glaze.uvAt = null;
  { // T144: the chute's top end is closed (the hollow between the syrup and its underside)
    const b = SL.b0, y = SL.yAt(b), a = polar(SL.r - sw, b), c = polar(SL.r + sw, b), back = polar(1, b - 90);
    quad(g, [a.x, y - 0.15, a.z], [c.x, y - 0.15, c.z], [c.x, y, c.z], [a.x, y, a.z], C.straw, [back.x, 0, back.z]);
  }
  const joins = slideJoins(g, hub, T2);
  g.part = "slide";
  // T134b: the slide's candy-cane posts: even stripes, the strong cane red, a toasted-wafer plinth at the foot
  for (let b = SL.b0 + 15; b <= SL.b1 - 5; b += 15) { const p = polar(SL.r, b), y = SL.yAt(b) - 0.15; canePost(g, p.x, p.z, 0, y, 0.18, { band: SLIDE_CANE_BAND }); }
  { const cp = SL.canopy; // T144: the posts stand on the canopy deck (they stood in the slot) on their colliders (hubPlan.js canopyPosts)
    SL.canopyPosts.forEach((q) => canePost(g, q.x, q.z, cp.y - 0.02, cp.y + SLIDE_JOIN.postH, q.t));
    frustum(g, cp.x, cp.z, 1.25, 0.05, cp.y + 2.35, cp.y + 3.4, 8, C.waferB, { bottom: C.waferTan, alt: [C.waferB, C.waferTan] });
    ball(g, cp.x, cp.y + 3.6, cp.z, 0.45, 8, C.straw);
    ball(g, cp.x, cp.y + 4.1, cp.z, 0.16, 6, C.cherry); }

  // the 5 spoke gates (dessert colours) and the key pedestals (cherries on top show the key count)
  g.part = "gates";
  hub.gates.forEach((gt) => addGate(g, gt.goal));
  g.part = "pedestals";
  hub.pedestals.forEach((q) => {
    frustum(g, q.x, q.z, q.r, q.r * 0.88, q.y, q.y + q.h, 10, C.cyanD, { top: C.cyan });
    const n = Number(q.label) || 0;
    for (let i = 0; i < n; i++) { const p = polar(n > 1 ? q.r * 0.45 : 0, (i * 360) / n); ball(g, q.x + p.x, q.y + q.h + 0.2, q.z + p.z, 0.2, 6, C.cherry); }
    if (!n) frustum(g, q.x, q.z, q.r * 0.5, q.r * 0.3, q.y + q.h, q.y + q.h + 0.25, 8, C.lav, { top: C.mint }); // the summit key gate's socket
  });

  // -- moving parts (own meshes) --
  const jelly = newGeo(counts); jelly.part = "drum"; // local: the jelly's foot at y 0 (world y 0.2), the drum centre at x = z = 0
  frustum(jelly, 0, 0, D.r - 0.05, D.r - 0.2, 0, D.top - 0.2, 10, C.mag, { top: C.mag });
  frustum(jelly, 0, 0, 1.0, 0.8, D.top - 0.2, D.top - 0.2 + 0.004, 10, null, { top: shade(C.mag, 1.15) });

  const cabin = newGeo(counts); cabin.part = "lift"; // local: the cup floor's top at y 0, the shaft centre at x = z = 0
  const R = L.cupR;
  frustum(cabin, 0, 0, R, R, -0.02, 0, 10, null, { top: C.frost });
  frustum(cabin, 0, 0, R * 0.55, R, -0.32, -0.02, 10, C.straw);
  frustum(cabin, 0, 0, 0.3, R * 0.55, -0.62, -0.32, 8, C.frost);
  frustum(cabin, 0, 0, R + 0.02, R + 0.1, 0, 1.0, 10, C.straw, { alt: [C.straw, C.frost] });
  { const inner = newGeo(counts); inner.part = "lift"; frustum(inner, 0, 0, R - 0.02, R + 0.06, 0, 0.98, 10, C.frost); // inside of the glass: the same frustum, faces turned inward
    for (let i = 0; i < inner.indices.length; i += 3) { const a = inner.indices[i + 1]; inner.indices[i + 1] = inner.indices[i + 2]; inner.indices[i + 2] = a; }
    for (let i = 0; i < inner.normals.length; i++) inner.normals[i] = -inner.normals[i];
    appendGeo(cabin, inner); }
  for (let i = 0; i < 3; i++) { const p = polar(R + 0.04, i * 120 + 30); stick(cabin, [p.x, 1.0, p.z], [p.x * 0.85, 2.35, p.z * 0.85], 0.07, C.stick); }
  ball(cabin, 0, 2.3, 0, 1.05, 12, C.mint, { sy: 0.55, half: true });
  frustum(cabin, 0, 0, 1.05, 1.05, 2.29, 2.3, 10, null, { bottom: shade(C.mint, 0.85) });
  ball(cabin, 0, 2.95, 0, 0.24, 6, C.cherry);
  frustum(cabin, 0, 0, 0.16, 0.05, 1.85, 2.29, 6, C.lemon, { bottom: C.lemon }); // the little bell

  const cog = (r, teeth, col) => { const k = newGeo(counts); k.part = "lift"; const pts = []; for (let i = 0; i < teeth * 2; i++) { const rr = i % 2 ? r * 0.78 : r; const a = (i * Math.PI) / teeth; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length];
      for (const zz of [-0.09, 0.09]) tri(k, [0, 0, zz], [a[0], a[1], zz], [b[0], b[1], zz], col, [0, 0, zz]);
      quad(k, [a[0], a[1], -0.09], [b[0], b[1], -0.09], [b[0], b[1], 0.09], [a[0], a[1], 0.09], shade(col, 0.85), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]); }
    for (const zz of [-0.1, 0.1]) for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 + 0.4, x = r * 0.45 * Math.cos(a), y = r * 0.45 * Math.sin(a); tri(k, [x - 0.07, y - 0.05, zz], [x + 0.07, y - 0.05, zz], [x, y + 0.08, zz], C.cocoaD, [0, 0, zz]); }
    return k; };
  const cogA = cog(0.7, 10, C.biscuit), cogB = cog(0.48, 7, C.waferB);
  // T134: the dressing (floor bits, plaza props, the Tier 3 lamps; hubDecor.js)
  // T146: the fountain's waffle cup (wafer emboss, its own uvs round the cup) and its biscuit ring (the sponge crumb, flat on every face) are
  // their own geos: buildHubLook merges them into the dessert-wafer / dessert-sponge meshes (the floor's planar wafer uvs and the cake walls'
  // sponge rows stay as they are)
  const cupWafer = newGeo(counts, { uv: true }), ringSponge = newGeo(counts, { uv: true });
  // T154: the floor bits keep off the balloon's basket, pegs and ropes (shown from story step 5: no sprinkle under its floor or in its wall)
  const decor = hubDecor(hub.balloon ? { ...hub, pieces: (hub.pieces || []).concat(hub.balloon.keepOff) } : hub, { g, glaze, wafer: cupWafer, sponge: ringSponge, counts });

  const pivots = { helix: { x: L.x, y: 0, z: L.z }, jelly: { x: D.x, y: 0.2, z: D.z }, cabin: { x: L.x, z: L.z }, cogA: { x: liftTop.cogs[0].x, y: axleY, z: cogZ }, cogB: { x: liftTop.cogs[1].x, y: axleY, z: cogZ } };

  const tris = [g, glaze, wafer, rock, sponge, cupWafer, ringSponge, jelly, cabin, cogA, cogB, helix, ...decor.lollies.map((l) => l.geo)].reduce((n, b) => n + b.indices.length / 3, 0);
  return { static: g, glaze, wafer, rock, sponge, cupWafer, ringSponge, spongeLayers, slideJoins: joins, jelly, cabin, cogA, cogB, helix, lollies: decor.lollies, bits: decor.bits, lamps: decor.lamps, pivots, liftTop, portal, counts, tris };
}

// ---- Babylon: the hub's meshes ----
// stage = the hub stage (assembleHub output). Returns { meshes, materials, tris, counts, setJelly(scaleY), setCabin(y), setCogs(angle), dispose() }.
// Two materials, each made once here with the light plugin (seeThrough) at creation and a warm sample, never cloned:
//   matDessertOpaque  flat vertex colours (white diffuse, emissive 0.4): the static hub, the rides, the lollipop discs, the lift's spiral rail;
//   matDessertGlaze   (T134) the same plus a soft shine and the small flow texture (hubDecor.js glazeImage) whose u offset loops: the
//                     chocolate stream, the slide syrup, the fountain pool and jets, the Tier 3 lamps (a brighter emissive: they glow).
//                     T134b: the cherry moved to matDessertOpaque (no specular dot).
//   T134c: matDessertWafer  the opaque look with the wafer emboss texture (waferTex.js) as a multiplier: the Tier 1 checker, the bridge
//                     deck, the portal pad top (T134g: the river's bank tops are rock now);
//          matDessertSky    unlit vertex colours, no fog, no depth write, made first (painted before every hub mesh): the sky dome with the
//                     sun, the low clouds and the far range (hubSky.js), and the drifting clouds (turn slowly); both meshes follow the camera.
//          The landscape (hubLand.js) is one more matDessertOpaque mesh (fogged).
//   T134e: the river (hubLand.js hubRiverGeometry) adds no mesh: its water, streaks, rapids, waterfall and foam ring join dessert-glaze,
//          the banks / valley ribbon / cliff / rocks / bank props join dessert-land.
//   T134g: matDessertRock  the opaque look with the painted bulging-rock texture (rockTex.js) as a multiplier: one mesh dessert-rock = the
//                     courtyard's side walls and the river's rock banks near the bridge (their bank tops were dessert-wafer before).
// The loops (T134) run on the scene's frame clock (onBeforeRenderObservable): the glaze scroll and the lollipop spins; the spiral rail
// turns with the lift's cogs (setCogs). All are transform / texture-offset changes, no mesh is rebuilt.
// ---- T137e: the glow of a finished spoke's gate (an additive, unlit overlay: one shared material, one small mesh per gate) ----
// Local frame of the stone gate (gateGeometry, floor at y 0.72, arch centre (0, 2.8, 0.65), opening 1.0 m radius, pillars out to x 1.57).
// halo: a warm band over both faces of the arch and the pillars that fades into an aura (vertex colours = intensity; black adds nothing),
// a faint film in the opening and a soft pool on the floor in front (the hub side, -z). motes: 10 small diamonds round the arch (a mesh
// that turns slowly about the gate's z axis, centred on the arch centre).
export const GATE_GLOW = { floorY: 0.72, cy: 2.8, cz: 0.65, face: 0.54, rIn: 1.0, rOut: 2.3, tint: [1.0, 0.8, 0.4], poolR: 2.6, motes: 10, seg: 12 };
export function gateGlowGeometry() {
  const G = GATE_GLOW, halo = { positions: [], normals: [], colors: [], indices: [] }, motes = { positions: [], normals: [], colors: [], indices: [] };
  const vtx = (g, p, n, k) => { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(G.tint[0] * k, G.tint[1] * k, G.tint[2] * k, 1); return g.positions.length / 3 - 1; };
  // a quad / triangle with an intensity per corner; the material draws both sides (no culling), so the winding is free
  const poly = (g, pts, ks, n) => { const i = pts.map((p, j) => vtx(g, p, n, ks[j])); for (let j = 1; j < i.length - 1; j++) g.indices.push(i[0], i[j + 1], i[j]); };
  const prof = (r) => (r <= 1.55 ? 0.55 - (0.15 * (r - G.rIn)) / (1.55 - G.rIn) : 0.4 * (1 - (r - 1.55) / (G.rOut - 1.55))); // the band's intensity at distance r from the opening
  const rings = [G.rIn, 1.55, G.rOut];
  for (const sd of [-1, 1]) {
    const z = G.cz + sd * G.face, n = [0, 0, sd];
    for (let i = 0; i < G.seg; i++) { // the arch band + aura: half annulus round the arch centre
      const a0 = (i / G.seg) * Math.PI, a1 = ((i + 1) / G.seg) * Math.PI;
      for (let t = 0; t < 2; t++) {
        const r0 = rings[t], r1 = rings[t + 1], P = (r, a) => [r * Math.cos(a), G.cy + r * Math.sin(a), z];
        poly(halo, [P(r0, a0), P(r1, a0), P(r1, a1), P(r0, a1)], [prof(r0), prof(r1), prof(r1), prof(r0)], n);
      }
    }
    for (const sx of [-1, 1]) for (let t = 0; t < 2; t++) { // the pillars: the same band beside the opening, from the floor up to the arch springing
      const x0 = rings[t], x1 = rings[t + 1];
      poly(halo, [[sx * x0, G.floorY, z], [sx * x1, G.floorY, z], [sx * x1, G.cy, z], [sx * x0, G.cy, z]], [prof(x0) * 0.7, prof(x1) * 0.7, prof(x1), prof(x0)], n); // weaker at the foot
    }
  }
  { // the film in the opening: bottom brighter, top faint
    const z = G.cz, n = [0, 0, 1], r = G.rIn - 0.04;
    poly(halo, [[-r, G.floorY, z], [r, G.floorY, z], [r, G.cy, z], [-r, G.cy, z]], [0.3, 0.3, 0.12, 0.12], n);
    for (let i = 0; i < G.seg; i++) {
      const a0 = (i / G.seg) * Math.PI, a1 = ((i + 1) / G.seg) * Math.PI;
      poly(halo, [[0, G.cy, z], [r * Math.cos(a0), G.cy + r * Math.sin(a0), z], [r * Math.cos(a1), G.cy + r * Math.sin(a1), z]], [0.12, 0.08, 0.08], n);
    }
  }
  { // the pool on the floor in front: a disc fading to nothing at its rim (5 cm over the tier floor; additive, no depth write)
    const y = G.floorY + 0.05, c = [0, y, -0.7], N = 16;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI;
      poly(halo, [c, [c[0] + G.poolR * Math.cos(a0), y, c[2] + G.poolR * Math.sin(a0)], [c[0] + G.poolR * Math.cos(a1), y, c[2] + G.poolR * Math.sin(a1)]], [0.34, 0, 0], [0, 1, 0]);
    }
  }
  // the motes: local to the arch centre; the ring radius stays under 1.8 m (+ a diamond 0.23 m) so a turn never dips into the floor (arch centre 2.08 m over it)
  for (let m = 0; m < G.motes; m++) {
    const a = (m / G.motes) * 2 * Math.PI + (m % 2) * 0.2, rad = 1.45 + 0.3 * ((m * 7) % 5) / 4, zOff = (m % 2 ? 1 : -1) * (0.75 + 0.15 * (m % 3)), sz = 0.1 + 0.05 * (m % 3);
    const c = [rad * Math.cos(a), rad * Math.sin(a), zOff];
    const T = [c[0], c[1] + sz * 1.5, c[2]], B = [c[0], c[1] - sz * 1.5, c[2]], E = [[c[0] + sz, c[1], c[2]], [c[0], c[1], c[2] + sz], [c[0] - sz, c[1], c[2]], [c[0], c[1], c[2] - sz]];
    for (let k = 0; k < 4; k++) { poly(motes, [T, E[k], E[(k + 1) % 4]], [1, 0.75, 0.75], [0, 1, 0]); poly(motes, [B, E[(k + 1) % 4], E[k]], [0.75, 0.75, 1], [0, -1, 0]); }
  }
  return { halo, motes, haloTris: halo.indices.length / 3, moteTris: motes.indices.length / 3 };
}

// T143 natural light: the hub's static, glaze, wafer and rock colours get baked AO (ao.js, over a height field of those four; the geometry
// tests keep the palette colours: the pass runs here); those meshes and the moving rides receive the near shadow; the props of
// LOOK_LIGHT.hub.cast go into shadow-only caster tiles (HIDDEN_LAYER, pieces.js shadowDecorCaster; the stage's decor-caster cap picks the
// nearest), the moving parts (the drum's jelly, the lift cup, the cogs, the spiral rail, the lollipop discs) cast as they are; the wafer
// and rock materials get bump maps of their own height data (bump.js). Every material's self-light follows the stage's naturalLight block.
// T143: a bump (normal) map texture of bump.js (seamless, wraps, mipmapped); one per material, made with it, never cloned
function bumpTex(scene, nm, name) {
  const t = RawTexture.CreateRGBATexture(nm.data, nm.w, nm.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = name; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; t.level = nm.level;
  return t;
}
export function buildHubLook(scene, stage) {
  const traced = TRACE.on;
  TRACE.on = true; // T143
  let geo;
  try { geo = hubGeometry(stage.hub); } finally { TRACE.on = traced; }
  const land = hubLandGeometry(stage.hub); // T134c
  const river = hubRiverGeometry(stage.hub); // T134e: its water / falls join the glaze mesh, the bank tops the wafer mesh, the rest the land
  const hubTris = geo.tris;
  appendGeo(geo.glaze, river.glaze); appendGeo(geo.rock, river.rock); appendGeo(land.geo, river.geo); // T134g: the rock banks join dessert-rock
  appendGeo(geo.wafer, geo.cupWafer); appendGeo(geo.sponge, geo.ringSponge); // T146: the fountain's waffle cup and biscuit ring (no new mesh)
  let aoHub = null; // T154: the field, kept for the balloon's basket
  { // T143: baked AO (on copies of the colours: hubGeometry's own arrays are what the tests read) and the prop casters
    const parts = [geo.static, geo.glaze, geo.wafer, geo.rock, geo.sponge]; // (T144: the sponge walls keep their AO)
    for (const p of parts) p.colors = p.colors.slice();
    const field = aoField(parts), cache = new Map();
    for (const p of parts) bakeAO(p, field, cache);
    aoHub = field;
  }
  const castTiles = splitGeo(castGeo([geo.static, geo.glaze, geo.wafer, geo.rock, geo.sponge], new Set(LOOK_LIGHT.hub.cast)), LOOK_LIGHT.hub.tile);
  const skyCols = Array.isArray(stage.sky) && stage.sky.length === 2 ? stage.sky : ["#F3A6C6", "#FFDCC0"];
  const sky = hubSkyGeometry({ top: skyCols[0], bottom: skyCols[1], haze: (stage.fog && stage.fog.color) || skyCols[1] }); // T134c
  // T134c: matDessertSky first (the lowest material id of the hub: the opaque queue is sorted by material, so the sky is painted before
  // every hub mesh). Unlit vertex colours, no fog, no depth write: whatever is drawn after it covers it.
  const skyMat = new StandardMaterial("matDessertSky", scene);
  skyMat.diffuseColor = Color3.Black();
  skyMat.emissiveColor = Color3.White(); // the vertex colours show as they are
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyMat.fogEnabled = false;
  skyMat.disableDepthWrite = true;
  seeThrough(skyMat); // the light plugin at creation (never cloned)
  const mat = new StandardMaterial("matDessertOpaque", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  // T134c: matDessertWafer = the opaque look with the wafer emboss as a multiplier on the vertex colours (flat shading, no normal map)
  const wImg = waferImage();
  const waferTex = RawTexture.CreateRGBATexture(wImg.data, wImg.w, wImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  waferTex.name = "dessertWaferTex";
  waferTex.wrapU = waferTex.wrapV = Texture.WRAP_ADDRESSMODE;
  waferTex.anisotropicFilteringLevel = 8;
  const waferMat = new StandardMaterial("matDessertWafer", scene);
  waferMat.diffuseTexture = waferTex;
  waferMat.diffuseColor = Color3.White();
  waferMat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  waferMat.specularColor = Color3.Black();
  const waferBump = bumpTex(scene, bumpFrom(wImg, "wafer"), "dessertWaferBump"); // T143: the grooves catch the light
  waferMat.bumpTexture = waferBump;
  seeThrough(waferMat);
  // T134g: matDessertRock = the opaque look with the painted rock as a multiplier on the vertex colours (flat shading, no normal map)
  const rImg = rockImage();
  const rockTex = RawTexture.CreateRGBATexture(rImg.data, rImg.w, rImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  rockTex.name = "dessertRockTex";
  rockTex.wrapU = rockTex.wrapV = Texture.WRAP_ADDRESSMODE;
  rockTex.anisotropicFilteringLevel = 8;
  const rockMat = new StandardMaterial("matDessertRock", scene);
  rockMat.diffuseTexture = rockTex;
  rockMat.diffuseColor = Color3.White();
  rockMat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  rockMat.specularColor = Color3.Black();
  const rockBump = bumpTex(scene, bumpFrom(rImg, "rock"), "dessertRockBump"); // T143: the bulging stones catch the light
  rockMat.bumpTexture = rockBump;
  seeThrough(rockMat); // the light plugin at creation (never cloned)
  // T144: matDessertSponge = the opaque look with the baked chocolate sponge (spongeTex.js) as a multiplier on the vertex colours and its
  // pores as a bump map: the cake drum's and the column's layers and cream stripes (u wraps round the drums, v spans the cake: clamped)
  const sImg = spongeImage(geo.spongeLayers);
  const spongeTex = RawTexture.CreateRGBATexture(sImg.data, sImg.w, sImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  spongeTex.name = "dessertSpongeTex";
  spongeTex.wrapU = Texture.WRAP_ADDRESSMODE; spongeTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  spongeTex.anisotropicFilteringLevel = 8;
  const spongeMat = new StandardMaterial("matDessertSponge", scene);
  spongeMat.diffuseTexture = spongeTex;
  spongeMat.diffuseColor = Color3.White();
  spongeMat.emissiveColor = new Color3(0.4, 0.4, 0.4);
  spongeMat.specularColor = Color3.Black();
  const spongeBump = bumpTex(scene, bumpFrom(sImg, "sponge"), "dessertSpongeBump"); // the pores catch the light
  spongeBump.wrapV = Texture.CLAMP_ADDRESSMODE;
  spongeMat.bumpTexture = spongeBump;
  seeThrough(spongeMat); // the light plugin at creation (never cloned)
  const img = glazeImage();
  const glazeTex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  glazeTex.wrapU = glazeTex.wrapV = Texture.WRAP_ADDRESSMODE;
  glazeTex.anisotropicFilteringLevel = 4;
  glazeTex.uOffset = 0.25; // never the identity matrix (Babylon would pick another shader for that); the loop keeps it off 0
  const glazeMat = new StandardMaterial("matDessertGlaze", scene);
  glazeMat.diffuseTexture = glazeTex;
  glazeMat.diffuseColor = Color3.White();
  glazeMat.emissiveColor = new Color3(0.62, 0.62, 0.62);
  glazeMat.specularColor = new Color3(0.42, 0.4, 0.4);
  glazeMat.specularPower = 28;
  seeThrough(glazeMat);
  const meshOf = (name, gb, frozen, track, material = mat) => {
    const mesh = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = gb.positions; vd.normals = gb.normals; vd.indices = gb.indices;
    if (gb.colors) vd.colors = gb.colors; // (T143: a shadow-only caster tile has none)
    if (gb.uvs) vd.uvs = gb.uvs;
    vd.applyToMesh(mesh, !frozen);
    mesh.material = material;
    mesh.isPickable = false;
    if (track) mesh.metadata = { track: true }; // Mikoy's blob shadow ray lands on it
    // no shadow-map receiver (like the village, T91 pass 2: the map left grey blotches on the big flat tops); Mikoy keeps her blob shadow
    if (frozen) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
    return mesh;
  };
  for (const m of [mat, waferMat, rockMat, spongeMat, glazeMat]) naturalMaterial(m); // T143: their self-light follows the stage's naturalLight block
  const P = geo.pivots;
  const main = meshOf("dessert-hub", geo.static, true, true);
  const glaze = meshOf("dessert-glaze", geo.glaze, true, true, glazeMat);
  const wafer = meshOf("dessert-wafer", geo.wafer, true, true, waferMat); // T134c: the Tier 1 floor, the bridge deck, the portal pad top
  const rockMesh = meshOf("dessert-rock", geo.rock, true, true, rockMat); // T134g: the courtyard's side walls, the rock banks (camera / shadow rays as before)
  const spongeMesh = meshOf("dessert-sponge", geo.sponge, true, true, spongeMat); // T144: the cake drum's and the column's sponge walls
  const landMesh = meshOf("dessert-land", land.geo, true, false); // T134c: the landscape (fogged)
  // T134c: the sky follows the camera (never clipped, the horizon never moves); always drawn, no fog
  const skyMeshes = [["dessert-sky", sky.dome], ["dessert-clouds", sky.drift]].map(([name, gb]) => {
    const m = meshOf(name, gb, false, false, skyMat);
    m.infiniteDistance = true;
    m.alwaysSelectAsActiveMesh = true;
    m.applyFog = false;
    return m;
  });
  const clouds = skyMeshes[1];
  const jelly = meshOf("dessert-jelly", geo.jelly, false, true);
  jelly.position.set(P.jelly.x, P.jelly.y, P.jelly.z);
  const cabin = meshOf("dessert-lift-cup", geo.cabin, false, true);
  cabin.position.set(P.cabin.x, stage.hub.lift.bottomTop, P.cabin.z);
  const cogA = meshOf("dessert-cog-a", geo.cogA, false, false), cogB = meshOf("dessert-cog-b", geo.cogB, false, false);
  cogA.position.set(P.cogA.x, P.cogA.y, P.cogA.z); cogB.position.set(P.cogB.x, P.cogB.y, P.cogB.z);
  const helix = meshOf("dessert-lift-rail", geo.helix, false, false);
  helix.position.set(P.helix.x, P.helix.y, P.helix.z);
  // the lollipop discs: each turns about its own axis (local z), the disc facing along the ring (yaw)
  const lollies = geo.lollies.map((l, i) => {
    const m = meshOf(`dessert-lollipop-${i}`, l.geo, false, false);
    m.position.set(l.pivot.x, l.pivot.y, l.pivot.z);
    m.rotation.set(0, l.yaw, l.phase * 2 * Math.PI);
    return { mesh: m, phase: l.phase, spin: l.spin };
  });
  // T143: the hub's surfaces receive the near shadow; the props cast through shadow-only tiles, the moving parts as they are
  for (const m of [main, glaze, wafer, rockMesh, jelly, cabin]) shadowReceiver(m);
  shadowReceiver(spongeMesh); // T144
  for (const m of [jelly, cabin, cogA, cogB, helix, ...lollies.map((l) => l.mesh)]) shadowDecorCaster(m); // (under the stage's decor-caster cap: a phone draws at most 2)
  const casters = castTiles.map((t, i) => {
    const m = meshOf(`dessert-cast-${i}`, { ...t.geo, colors: null }, true, false);
    m.layerMask = HIDDEN_LAYER; // drawn only into the shadow map
    shadowDecorCaster(m);
    return m;
  });
  const warm = meshOf("dessert-warm", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], indices: [0, 1, 2] }, false, false);
  warm.setEnabled(false);
  warmSample(warm); // warmShaders compiles it (then disposes it)
  const warmG = meshOf("dessert-warm-glaze", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0.5, 0.15, 0.5, 0.15, 0.5, 0.15], indices: [0, 1, 2] }, false, false, glazeMat);
  warmG.setEnabled(false);
  warmSample(warmG);
  const warmW = meshOf("dessert-warm-wafer", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], indices: [0, 1, 2] }, false, false, waferMat);
  warmW.setEnabled(false);
  warmSample(warmW);
  const warmR = meshOf("dessert-warm-rock", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], indices: [0, 1, 2] }, false, false, rockMat);
  warmR.setEnabled(false);
  warmSample(warmR); // T134g
  const warmSp = meshOf("dessert-warm-sponge", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], indices: [0, 1, 2] }, false, false, spongeMat);
  warmSp.setEnabled(false);
  warmSample(warmSp); // T144
  const warmS = meshOf("dessert-warm-sky", { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, -1, 0, 0, -1, 0, 0, -1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], indices: [0, 1, 2] }, false, false, skyMat);
  warmS.applyFog = false;
  warmS.setEnabled(false);
  warmSample(warmS);
  // T137e: the glow of finished spokes' gates: ONE shared additive material (never cloned, the light plugin at creation) and per gate two
  // small meshes (the halo, frozen; the motes, turning). All are built here, before the shader warm-up (which compiles every scene mesh, enabled
  // or not), and only switched on / off later: no shader compile when a gate lights up. The pulse is the material's emissive level (~2 s).
  const glowMat = new StandardMaterial("matDessertGlow", scene);
  glowMat.diffuseColor = Color3.Black();
  glowMat.emissiveColor = new Color3(0.8, 0.8, 0.8);
  glowMat.specularColor = Color3.Black();
  glowMat.disableLighting = true;
  glowMat.backFaceCulling = false;
  glowMat.disableDepthWrite = true;
  glowMat.alpha = 0.999; // blended (the queue and the define stay the same for every glow mesh)
  glowMat.alphaMode = 1; // additive
  seeThrough(glowMat);
  const GG = gateGlowGeometry();
  const gateGlows = stage.hub.gates.map((gt) => {
    const goal = gt.goal;
    const halo = meshOf(`dessert-gate-glow-${gt.id}`, GG.halo, false, false, glowMat);
    halo.position.set(goal.x, goal.y, goal.z); halo.rotation.y = goal.yaw;
    halo.computeWorldMatrix(true); halo.freezeWorldMatrix();
    const motes = meshOf(`dessert-gate-motes-${gt.id}`, GG.motes, false, false, glowMat);
    const c = Math.cos(goal.yaw), sn = Math.sin(goal.yaw), lz = GATE_GLOW.cz;
    motes.position.set(goal.x + lz * sn, goal.y + GATE_GLOW.cy, goal.z + lz * c); motes.rotation.y = goal.yaw;
    halo.setEnabled(false); motes.setEnabled(false);
    return { id: gt.id, halo, motes, on: false, spin: (gt.id.charCodeAt(1) % 3) * 1.3 };
  });
  // T145: the polluted river (riverMist.js): ONE mesh (the swirl tint on the water, the low mist sheet, the rising wisps) with ONE shared
  // material: alpha blended (texture alpha x vertex alpha), unlit vertex colours, fogged, no depth write, no shadows (neither casts nor
  // receives), the light plugin at creation, never cloned. Built here before the shader warm-up (which compiles every scene mesh, enabled or
  // not); "clean" only switches the mesh off (setRiverClean), so the river can change live without a shader compile. Polluted by default.
  const mistImg = mistImage();
  const mistTex = RawTexture.CreateRGBATexture(mistImg.data, mistImg.w, mistImg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  mistTex.name = "dessertMistTex";
  mistTex.wrapU = Texture.WRAP_ADDRESSMODE; mistTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  mistTex.hasAlpha = true;
  const mistMat = new StandardMaterial("matDessertMist", scene);
  mistMat.diffuseTexture = mistTex;
  mistMat.useAlphaFromDiffuseTexture = true;
  mistMat.diffuseColor = Color3.Black();
  mistMat.emissiveColor = Color3.White(); // unlit: texture x vertex colour as they are
  mistMat.specularColor = Color3.Black();
  mistMat.disableLighting = true;
  mistMat.backFaceCulling = false;
  mistMat.disableDepthWrite = true;
  mistMat.transparencyMode = 2; // alpha blend
  seeThrough(mistMat); // the light plugin at creation (never cloned)
  const mistPlan = riverMistPlan(stage.hub), mistBuf = mistBuffers(mistPlan);
  let mistLow = false, mistClean = false, mistClock = 0;
  const camRight = new Vector3(1, 0, 0), camUp = new Vector3(0, 1, 0), rightArr = [1, 0, 0], upArr = [0, 1, 0];
  fillMist(mistPlan, 0, rightArr, upArr, mistBuf, mistLow);
  const mist = new Mesh("dessert-river-mist", scene);
  { const vd = new VertexData();
    vd.positions = mistBuf.positions; vd.normals = mistBuf.normals; vd.colors = mistBuf.colors; vd.uvs = mistBuf.uvs; vd.indices = mistPlan.indices;
    vd.applyToMesh(mist, true); }
  mist.material = mistMat;
  mist.hasVertexAlpha = true;
  mist.isPickable = false;
  { const ex = mistExtents(mistPlan); mist.setBoundingInfo(new BoundingInfo(new Vector3(...ex.min), new Vector3(...ex.max))); }
  mist.computeWorldMatrix(true); mist.freezeWorldMatrix();
  // the puffs face the camera as it is drawn: filled in onBeforeCameraRender (after every onBeforeRender observer has placed the camera)
  const camVecs = (cam) => {
    if (cam) { cam.getDirectionToRef(Vector3.RightReadOnly, camRight); cam.getDirectionToRef(Vector3.UpReadOnly, camUp); }
    rightArr[0] = camRight.x; rightArr[1] = camRight.y; rightArr[2] = camRight.z; upArr[0] = camUp.x; upArr[1] = camUp.y; upArr[2] = camUp.z;
  };
  const mistTick = (cam = scene.activeCamera) => {
    if (!mist.isEnabled(false)) return;
    camVecs(cam);
    fillMist(mistPlan, mistClock, rightArr, upArr, mistBuf, mistLow);
    mist.updateVerticesData("position", mistBuf.positions, false, false);
    mist.updateVerticesData("color", mistBuf.colors, false, false);
    mist.updateVerticesData("uv", mistBuf.uvs, false, false);
  };
  const mistCam = scene.onBeforeCameraRenderObservable.add((cam) => { if (cam === scene.activeCamera) { mistTick(cam); smokeTick(cam); } }); // (T153: and the gates' smoke)
  // T146: the fountain pool's polluted swirl: the river's tint band on the same material (no new shader), its own small mesh (culled with the
  // fountain, not with the river), turning slowly; built here before the shader warm-up and switched with the mist (clean = off)
  const FO = stage.hub.props.fountain, FTG = fountainTintGeometry(FO.scale || 1);
  const poolTint = new Mesh("dessert-fountain-tint", scene);
  { const vd = new VertexData();
    vd.positions = FTG.positions; vd.normals = FTG.normals; vd.colors = FTG.colors; vd.uvs = FTG.uvs; vd.indices = FTG.indices;
    vd.applyToMesh(poolTint, false); }
  poolTint.material = mistMat;
  poolTint.hasVertexAlpha = true;
  poolTint.isPickable = false;
  poolTint.position.set(FO.x, stage.hub.tiers[1].top + FTG.y, FO.z);
  // T153: the pollution smoke on the unfinished spoke gates (riverMist.js gateSmokePlan): ONE more mesh on the same material (no new shader;
  // the same vertex layout as the river's mist: positions, normals, colours with alpha, uvs), all 5 gates in its buffers, refilled per camera
  // like the river's wisps. A gate whose spoke is done folds its puffs (setGlow drives both: smoke exactly where no glow shows); with every
  // gate done the mesh is off. Built here before the shader warm-up; switching is only data / setEnabled: no shader compile.
  const smokePlan = gateSmokePlan(stage.hub), smokeBuf = mistBuffers(smokePlan), smokeOn = smokePlan.gates.map(() => true);
  let smokeLow = false;
  fillGateSmoke(smokePlan, 0, smokeOn, rightArr, upArr, smokeBuf, smokeLow);
  const smoke = new Mesh("dessert-gate-smoke", scene);
  { const vd = new VertexData();
    vd.positions = smokeBuf.positions; vd.normals = smokeBuf.normals; vd.colors = smokeBuf.colors; vd.uvs = smokeBuf.uvs; vd.indices = smokePlan.indices;
    vd.applyToMesh(smoke, true); }
  smoke.material = mistMat;
  smoke.hasVertexAlpha = true;
  smoke.isPickable = false;
  { const ex = gateSmokeExtents(smokePlan); smoke.setBoundingInfo(new BoundingInfo(new Vector3(...ex.min), new Vector3(...ex.max))); }
  smoke.computeWorldMatrix(true); smoke.freezeWorldMatrix();
  const smokingIds = () => (smoke.isEnabled(false) ? smokePlan.gates.filter((g, i) => smokeOn[i]).map((g) => g.id) : []);
  function smokeTick(cam = scene.activeCamera) {
    if (!smoke.isEnabled(false)) return;
    camVecs(cam);
    fillGateSmoke(smokePlan, mistClock, smokeOn, rightArr, upArr, smokeBuf, smokeLow);
    smoke.updateVerticesData("position", smokeBuf.positions, false, false);
    smoke.updateVerticesData("color", smokeBuf.colors, false, false);
    smoke.updateVerticesData("uv", smokeBuf.uvs, false, false);
  }
  // T154: the giant balloon on Tier 3 (balloon.js): 3 meshes on the opaque / glaze materials and its own matDessertCotton, built here before the
  // shader warm-up and hidden; setBalloon(true) at story step 5 only switches them on (main.js applyBalloon; the colliders join the world there)
  // T157: + its take-off meshes (the rising basket without the mooring ropes, the ropes + pegs, the growing flame: hidden until the take-off)
  const balloon = stage.hub.balloon ? buildBalloon(scene, stage.hub.balloon, { opaque: mat, glaze: glazeMat, field: aoHub, takeoff: true }) : null;
  let glowCount = 0;
  const lights = (list) => {
    glowCount = 0; gateGlows.forEach((gl, i) => { gl.on = !!list[i]; gl.halo.setEnabled(gl.on); gl.motes.setEnabled(gl.on); if (gl.on) glowCount++; smokeOn[i] = !gl.on; }); // T153: smoke where no glow
    smoke.setEnabled(smokeOn.some(Boolean)); smokeTick();
  };
  // the loops: one u offset for every glaze surface, the lollipops' spin (7 s a turn, staggered)
  let clock = 0;
  const loop = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    clock += dt;
    mistClock += dt; // T145 (the mist is filled per camera: mistCam)
    if (!mistClean) poolTint.rotation.y = -clock * POOL_TINT.turn; // T146: the pool's swirl turns slowly
    const u = (clock * GLAZE.rate) % 1;
    glazeTex.uOffset = u < 1e-4 ? 1e-4 : u;
    for (const l of lollies) l.mesh.rotation.z = (l.phase + clock / l.spin) * 2 * Math.PI;
    clouds.rotation.y = clock * SKY.driftRate; // T134c: the high clouds drift
    if (balloon) balloon.update(clock); // T154: the envelope's calm sway (only while it is shown)
    if (glowCount) { // T137e: the finished gates pulse (~2 s a breath) and their motes turn about the arch
      const e = 0.62 + 0.3 * Math.sin((clock * 2 * Math.PI) / 2);
      glowMat.emissiveColor.set(e, e, e);
      for (const gl of gateGlows) if (gl.on) gl.motes.rotation.z = clock * 0.22 + gl.spin;
    }
  });
  const meshes = [...skyMeshes, main, glaze, wafer, rockMesh, spongeMesh, landMesh, jelly, cabin, cogA, cogB, helix, ...lollies.map((l) => l.mesh), ...gateGlows.flatMap((g) => [g.halo, g.motes]), ...casters, mist, poolTint, smoke];
  return {
    meshes, materials: [skyMat, mat, waferMat, rockMat, spongeMat, glazeMat, glowMat, mistMat], mistTris: mistPlan.tris, poolTintTris: FTG.tris, smokeTris: smokePlan.tris, balloonTris: balloon ? balloon.tris : 0, casterTris: castTiles.reduce((n, t) => n + t.geo.tris, 0), glowTris: (GG.haloTris + GG.moteTris) * gateGlows.length, tris: hubTris + land.tris + river.tris + sky.tris, hubTris, landTris: land.tris, riverTris: river.tris, skyTris: sky.tris, counts: geo.counts,
    setJelly(sy) { jelly.scaling.y = sy; },
    setCabin(y) { cabin.position.y = y; },
    /** T137e: the gates that glow: list = [bool x 5] in gate order (false = plain). */
    setGlow(list) { lights(Array.isArray(list) ? list : []); },
    /** T137e: which gates glow now (ids of the enabled halos), for tests and the debug hook. */
    glowing() { return gateGlows.filter((g) => g.on && g.halo.isEnabled(false)).map((g) => g.id); },
    /** T153: which gates smoke now (ids: the spokes not done, set with setGlow: exactly the gates that do not glow). */
    smoking() { return smokingIds(); },
    /** T145: the river clean (true: today's chocolate, no mist / tint) or polluted (false, the default); live, no shader compile. */
    setRiverClean(on) { mistClean = on === true; mist.setEnabled(!mistClean); poolTint.setEnabled(!mistClean); if (!mistClean) mistTick(); }, // (T146: the fountain pool's swirl too)
    riverClean() { return mistClean; },
    /** T145: Graphics Low = every other wisp left out. */
    setMistLow(on) { mistLow = on === true; smokeLow = mistLow; mistTick(); smokeTick(); }, // (T153: and fewer gate smoke puffs)
    /** T145: the mist's numbers for tests / the debug hook. */
    mistInfo() { return { on: mist.isEnabled(false), pool: poolTint.isEnabled(false), low: mistLow, tris: mistPlan.tris, wisps: mistPlan.wisps.length, verts: mistPlan.nVerts, material: mistMat.name, clock: mistClock, gateSmoke: { on: smoke.isEnabled(false), gates: smokingIds(), low: smokeLow, tris: smokePlan.tris, puffs: smokePlan.puffs.length, material: smoke.material.name } }; }, // (T153)
    setCogs(a) { cogA.rotation.z = a; cogB.rotation.z = -a * (0.7 / 0.48); helix.rotation.y = -a * 0.6; },
    /** T154: the giant balloon shown (story step 5) or not (no mesh drawn); live, no shader compile. The colliders are main.js's. */
    setBalloon(on) { if (balloon) balloon.setVisible(on === true); },
    balloonOn() { return !!balloon && balloon.visible(); },
    /** T154: the balloon's numbers for tests / the debug hook (null: the stage file has none). */
    balloonInfo() { return balloon ? balloon.info() : null; },
    /** T157: the take-off pose ({ drop, flame, rise }: balloonGeo.js takeoffAt) or null (back on its pegs); live, no shader compile. */
    setBalloonTakeoff(p) { if (balloon) balloon.setTakeoff(p); },
    balloonTakeoffInfo() { return balloon ? balloon.takeoffInfo() : null; },
    balloonMaterial: balloon ? balloon.material : null, // (not in `materials`: the hub's own 8)
    balloonMeshes: balloon ? balloon.meshes : [],
    dispose() {
      scene.onBeforeRenderObservable.remove(loop);
      scene.onBeforeCameraRenderObservable.remove(mistCam); // T145
      meshes.forEach((m) => m.dispose());
      for (const w of [warm, warmG, warmW, warmR, warmSp, warmS]) if (!w.isDisposed()) w.dispose();
      mat.dispose(); glazeMat.dispose(); glowMat.dispose(); glazeTex.dispose(); skyMat.dispose(); waferMat.dispose(); waferTex.dispose(); rockMat.dispose(); rockTex.dispose();
      waferBump.dispose(); rockBump.dispose(); // T143
      spongeMat.dispose(); spongeTex.dispose(); spongeBump.dispose(); // T144
      mistMat.dispose(); mistTex.dispose(); // T145 (the mist mesh is in meshes)
      if (balloon) balloon.dispose(); // T154 (its meshes, matDessertCotton and its two textures)
    },
  };
}

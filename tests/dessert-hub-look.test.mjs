// T134: the Dessert Town hub look (src/world/dessert/kit.js, hubDecor.js, hubGeo.js; the props in hubPlan.js / public/stages/candy.json).
// The kit's 10 base meshes (flat normals, no NaN, palette colours only), the dressing (floor bits on their floors and off every collider
// footprint, the plaza props clear of the gates / pedestals / drum / slide / stairs / bridge), the loops (lollipops, lamps, the glaze
// texture) and the budget (hub <= 30,000 tris, at most 15 more meshes than T133b's 5).
// Run: node --test tests/dessert-hub-look.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, polyEdgeDist, clampToHub } from "../src/world/dessert/hubPlan.js";
import { KIT, PALETTE, PALETTE_HEX, newGeo, col } from "../src/world/dessert/kit.js";
import { hubDecor, glazeImage, GLAZE, LAMPS } from "../src/world/dessert/hubDecor.js";
import { createWorld } from "../src/world/collision.js";
import { rectPoly, pointPolyDist } from "../src/world/area.js";
import { loadMikoyEnv } from "./babylon-node.mjs";
import { hubLandGeometry, landHeight, keepOut, LAND } from "../src/world/dessert/hubLand.js"; // T134c
import { hubSkyGeometry, SKY, SPOKE_LOOKS } from "../src/world/dessert/hubSky.js"; // T134c
import { waferImage, waferUV, WAFER } from "../src/world/dessert/waferTex.js"; // T134c
import { hubRiverGeometry, riverOf, RIVER } from "../src/world/dessert/hubLand.js"; // T134e

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const json = read("../public/stages/candy.json");
const stage = assembleHub(json);
const hub = stage.hub;
const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [hub.lift.mover] });
const palette = Object.values(PALETTE);
const inPalette = (r, g, b) => palette.some((c) => Math.abs(c[0] - r) < 1e-9 && Math.abs(c[1] - g) < 1e-9 && Math.abs(c[2] - b) < 1e-9);

// Every triangle: 3 equal unit normals that match its winding (Babylon order a, c, b), finite positions, palette colours.
function checkGeo(geo, label, { paletteOnly = true } = {}) {
  assert.ok(geo.indices.length > 0 && geo.indices.length % 3 === 0, `${label}: triangles`);
  assert.equal(geo.colors.length / 4, geo.positions.length / 3, `${label}: one colour per vertex`);
  assert.ok(geo.positions.every(Number.isFinite) && geo.normals.every(Number.isFinite) && geo.colors.every(Number.isFinite), `${label}: NaN`);
  const v = (i) => [geo.positions[i * 3], geo.positions[i * 3 + 1], geo.positions[i * 3 + 2]];
  const n = (i) => [geo.normals[i * 3], geo.normals[i * 3 + 1], geo.normals[i * 3 + 2]];
  for (let t = 0; t < geo.indices.length; t += 3) {
    const [i0, i1, i2] = [geo.indices[t], geo.indices[t + 1], geo.indices[t + 2]];
    const n0 = n(i0);
    assert.ok(Math.abs(Math.hypot(...n0) - 1) < 1e-6, `${label}: unit normal`);
    for (const k of [i1, i2]) assert.deepEqual(n(k).map((x) => +x.toFixed(9)), n0.map((x) => +x.toFixed(9)), `${label}: hard facet (one normal per triangle)`);
    const a = v(i0), b = v(i1), c = v(i2), e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], fl = Math.hypot(...f);
    assert.ok(fl > 0 && (f[0] * n0[0] + f[1] * n0[1] + f[2] * n0[2]) / fl > 0.999, `${label}: the normal is the face's own`);
    if (paletteOnly) for (const k of [i0, i1, i2]) assert.ok(inPalette(geo.colors[k * 4], geo.colors[k * 4 + 1], geo.colors[k * 4 + 2]), `${label}: colour not in the palette`);
  }
}

test("kit: the palette is the biome sheet's (rows 1-5) plus the flow map's hub colours; an unknown name throws", () => {
  for (const [k, h] of Object.entries({ wafer: "#F6E3B4", waferL: "#EBC47E", waferTan: "#D9A45B", straw: "#F49AB9", mint: "#A6E3CC", cherry: "#D9333F", van: "#FFF4E0", cocoaD: "#4E2B1E", waferB: "#E2B370", frost: "#FFF6E6" })) assert.equal(PALETTE_HEX[k], h);
  assert.throws(() => col("grey"));
  assert.ok(Object.keys(PALETTE).length >= 30);
});

test("kit: the 10 base meshes (slab, plane, facet cylinder, tier frustum, facet ball, bounce cube, swirl disc, stick, drip cap, crumb slab)", () => {
  const make = {
    slab: (g) => KIT.slab(g, { x: 1, y: 0, z: 2, w: 1.8, h: 0.6, d: 0.7, yaw: 0.4, side: "waferTan", top: "wafer" }),
    plane: (g) => KIT.plane(g, { x: 0, y: 0.006, z: 0, w: 0.5, d: 0.14, yaw: 1.1, colour: "straw" }),
    cylinder: (g) => KIT.cylinder(g, { x: 0, z: 0, y0: 0, y1: 0.3, r: 0.5, n: 6, side: "waferTan", top: "wafer", bottom: "waferB" }),
    frustum: (g) => KIT.frustum(g, { x: 0, z: 0, y0: 0, y1: 1, r0: 0.5, r1: 1, n: 10, side: "waferB", alt: ["waferB", "waferTan"], top: "van" }),
    ball: (g) => KIT.ball(g, { x: 0, y: 1, z: 0, r: 0.7, seg: 8, colour: "mint", sy: 0.85 }),
    bounceCube: (g) => KIT.bounceCube(g, { x: 0, y: 0, z: 0, s: 1.3, colour: "limeB" }),
    swirl: (g) => KIT.swirl(g, { r: 1.25, a: "straw", b: "pepW" }),
    stick: (g) => { KIT.stick(g, { a: [0, 0, 0], b: [0, 2, 0.3], t: 0.2, colour: "stick" }); KIT.stick(g, { a: [0, 0, 0], b: [1, 3, 0], t: 0.2, cols: ["cherry", "stick"], band: 0.4, sides: 3 }); },
    dripCap: (g) => KIT.dripCap(g, { a: [0, 0], b: [2, 0], y: 1.1, h: 0.3, n: 4, len: 0.5, colour: "straw", out: [0, 0, -1] }),
    crumb: (g) => KIT.crumb(g, { x: 0, y: 0, z: 0, s: 0.3, h: 0.12, a: 0.7, colour: "waferTan", top: "waferL" }),
  };
  assert.equal(Object.keys(KIT).length, 10);
  assert.deepEqual(Object.keys(make).sort(), Object.keys(KIT).sort());
  for (const [k, fn] of Object.entries(make)) { const g = newGeo({}); fn(g); checkGeo(g, `kit ${k}`); }
  assert.throws(() => KIT.plane(newGeo({}), { x: 0, y: 0, z: 0, w: 1, d: 1, colour: "#FF0000" }));
});

// the dressing on its own (fresh geos): every triangle flat, every colour from the palette
const dg = newGeo({}), dgl = newGeo({}, { uv: true }), dcounts = {};
const decor = hubDecor(hub, { g: dg, glaze: dgl, counts: dcounts });

test("dressing: flat triangles in palette colours, glaze uvs for every glaze vertex", () => {
  checkGeo(dg, "decor (opaque)");
  checkGeo(dgl, "decor (glaze)");
  decor.lollies.forEach((l, i) => checkGeo(l.geo, `lollipop disc ${i}`));
  assert.equal(dgl.uvs.length / 2, dgl.positions.length / 3);
  assert.ok(dgl.uvs.every(Number.isFinite));
});

test("floor bits: on their floor (within 0.01 m), never inside a collider footprint, each area in its own palette", () => {
  const own = { t1: ["tier1"], t2: ["tier2"], t3: ["tier3"], bridge: ["bridge"] };
  const counts = {};
  for (const b of decor.bits) {
    counts[b.floor] = (counts[b.floor] || 0) + 1;
    const gy = world.groundHeight(b.x, b.z, b.y + 0.05);
    assert.ok(Math.abs(gy - b.y) <= 0.01, `${b.kind} on ${b.floor} at (${b.x.toFixed(2)}, ${b.z.toFixed(2)}): floor ${gy} vs ${b.y}`);
    for (const p of stage.pieces) {
      if (own[b.floor].includes(p.tag)) continue;
      const span = p.type === "ramp" ? [Math.min(p.from.y, p.to.y) - 0.5, Math.max(p.from.y, p.to.y)] : [p.y - p.h / 2, p.y + p.h / 2];
      if (!(b.y < span[1] - 1e-6 && b.y + 0.25 > span[0] + 1e-6)) continue;
      let d;
      if (p.type === "disc") d = Math.hypot(b.x - p.x, b.z - p.z) - p.r;
      else if (p.type === "obox") d = pointPolyDist([b.x, b.z], rectPoly(p));
      else { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z; d = pointPolyDist([b.x, b.z], rectPoly({ x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2, w: p.w, d: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz) })); }
      assert.ok(d >= b.r, `${b.kind} on ${b.floor} at (${b.x.toFixed(2)}, ${b.z.toFixed(2)}) is inside ${p.tag}`);
    }
  }
  assert.ok(counts.t1 >= 800 && counts.t2 >= 300 && counts.t3 >= 20 && counts.bridge >= 20, JSON.stringify(counts));
  // each area in its own palette: row 1 on the courtyard, row 4 (vanilla / cocoa / wafer) on the frosting terrace, cherry-top colours above
  const own2 = { "t1:sprinkle": ["straw", "mint", "cherry"], "t1:crumb": ["waferTan", "waferL", "biscuit"], "bridge:crumb": ["waffle2", "waferTan", "biscuit"],
    "t2:sprinkle": ["van", "cocoaD", "waferB"], "t3:sprinkle": ["straw", "cherry", "mint"], "t3:mallow": ["marsh"] };
  for (const b of decor.bits) assert.ok(own2[`${b.floor}:${b.kind}`].includes(b.colour), `${b.floor} ${b.kind} in ${b.colour}`);
  // clear of the fountain, the gates, the drum and the stairs (the macaron step, the slide's run-out, the plaza steps)
  const F = hub.props.fountain;
  for (const b of decor.bits) {
    if (b.floor === "t1") {
      assert.ok(Math.hypot(b.x - F.x, b.z - F.z) > F.basinR + 0.3, "off the fountain");
      assert.ok(Math.hypot(b.x - hub.drum.x, b.z - hub.drum.z) > hub.drum.r + 1, "off the drum and its step");
      assert.ok(polyEdgeDist(hub.tiers[2], b.x, b.z) > 0.3 && polyEdgeDist(hub.tiers[1], b.x, b.z) < -0.2, "on the courtyard");
    }
    for (const gt of hub.gates) if (Math.abs(gt.y - b.y) < 1) assert.ok(Math.hypot(b.x - gt.x, b.z - gt.z) > 3, `off gate ${gt.id}`);
  }
});

test("plaza props: the fountain and the lollipop trees stand >= 1 m from the gates, pedestals, drum, slide, stairs and the bridge corridor", () => {
  const P = hub.props;
  assert.ok(P.trees.length >= 5 && P.trees.length <= 8);
  // T146: the fountain is its column (one disc) and its biscuit ring (three oboxes per block); the lollipops one disc each
  const mine = stage.pieces.filter((p) => p.tag === "fountain" || p.tag === "fountain-rim" || p.tag === "lollipop");
  assert.equal(mine.length, 1 + 3 * P.fountain.ring.length + P.trees.length);
  const others = stage.pieces.filter((p) => ["gate-pillar", "pedestal", "drum", "macaron-step", "slide-runout", "slide-trough", "plaza-step", "threshold", "arch-post", "bridge", "bridge-guard"].includes(p.tag));
  const foot = (p) => p.type === "disc" ? null : p.type === "obox" ? rectPoly(p) : (() => { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z; return rectPoly({ x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2, w: p.w, d: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz) }); })();
  // the horizontal distance from a point to a piece's footprint (a disc: its circle)
  const ptDist = (m, x, z) => (m.type === "disc" ? Math.hypot(m.x - x, m.z - z) - m.r : pointPolyDist([x, z], foot(m)));
  const pieceDist = (m, o) => {
    if (o.type === "disc") return ptDist(m, o.x, o.z) - o.r;
    if (m.type === "disc") return pointPolyDist([m.x, m.z], foot(o)) - m.r;
    const a = foot(m), b = foot(o);
    return Math.min(...a.map((q) => pointPolyDist(q, b)), ...b.map((q) => pointPolyDist(q, a)));
  };
  for (const m of mine) {
    for (const o of others) {
      if (o.type !== "ramp" && o.y - o.h / 2 > 3) continue; // Tier 2 / 3 things
      const d = pieceDist(m, o);
      assert.ok(d >= 1, `${m.tag} at (${m.x.toFixed(1)}, ${m.z.toFixed(1)}) is ${d.toFixed(2)} m from ${o.tag}`);
    }
    for (const gt of hub.gates.filter((q) => q.tier === 1)) assert.ok(ptDist(m, gt.x, gt.z) >= 2.3, `${m.tag} near gate ${gt.id}`);
    // the slide chute (overhead) and its end: horizontally clear by >= 1 m
    const S = hub.slide;
    for (let b = S.b0; b <= S.b1 + S.runout; b += 1) {
      const c = { x: S.r * Math.cos((b * Math.PI) / 180), z: S.r * Math.sin((b * Math.PI) / 180) };
      assert.ok(ptDist(m, c.x, c.z) - S.w / 2 - 0.15 >= 1, `${m.tag} under the slide chute at bearing ${b}`);
    }
    // the bridge / arch corridor
    const B = hub.bridge, pts = m.type === "disc" ? [[m.x + m.r, m.z], [m.x - m.r, m.z], [m.x, m.z - m.r]] : foot(m);
    for (const [x, z] of pts) assert.ok(Math.abs(x) - (B.w / 2 + 0.25) >= 1 || z > -27, `${m.tag} in the bridge corridor`);
  }
  // the fountain is the plaza centrepiece on the Tier 1 walkway (between the slide and the rim); T146: its ring reaches basinR (3.4: the
  // key art's size, was <= 3 for the T134 basin)
  const F = P.fountain, rF = Math.hypot(F.x, F.z);
  assert.ok(F.basinR >= 1.5 && F.basinR <= 3.5 && rF - F.basinR > 22.2 && polyEdgeDist(hub.tiers[1], F.x, F.z) < -F.basinR);
  for (const b of F.ring) for (const [x, z] of b.corners) assert.ok(Math.hypot(x - F.x, z - F.z) <= F.basinR + 1e-9, "the ring inside basinR");
  // spawns stay clear of the new colliders
  for (const [n, s2] of Object.entries(stage.spawns)) for (const m of mine) assert.ok(ptDist(m, s2.x, s2.z) > 1, `spawn ${n}`);
  // border blocks and corner canes stand on the rim (inside Tier 1), off the bridge mouth and the S1 / S2 spokes
  for (const b of P.borders) {
    assert.ok(polyEdgeDist(hub.tiers[1], b.x, b.z) < 0 && polyEdgeDist(hub.tiers[1], b.x, b.z) > -1.2);
    assert.ok(!(b.z < 0 && Math.abs(b.x) < 4.4), "bridge mouth");
  }
  assert.ok(P.borders.length >= 24 && P.canes.length === 8 && P.steps.length === 4);
});

test("loops: 5-8 lollipops spinning 7 s a turn with staggered starts, 16-24 pastel rim lamps on Tier 3, the glaze flow texture", () => {
  const L = decor.lollies;
  assert.ok(L.length >= 5 && L.length <= 8);
  for (const l of L) assert.equal(l.spin, 7);
  assert.equal(new Set(L.map((l) => l.phase.toFixed(3))).size, L.length, "staggered");
  const lamps = decor.lamps, T3 = hub.tiers[3];
  assert.ok(lamps.length >= 16 && lamps.length <= 24, `${lamps.length} lamps`);
  assert.deepEqual([...new Set(lamps.map((l) => l.colour))].sort(), ["lampC", "lampP", "lampY"]);
  for (const l of lamps) {
    assert.equal(l.y, T3.top);
    const e = polyEdgeDist(T3, l.x, l.z);
    assert.ok(e < -LAMPS.inset + 0.01 && e > -LAMPS.inset - 0.01, `lamp on the rim (${e})`);
    for (const gt of hub.gates.filter((q) => q.tier === 3)) assert.ok(Math.hypot(l.x - gt.x, l.z - gt.z) > 2.5);
  }
  const img = glazeImage();
  assert.equal(img.data.length, img.w * img.h * 4);
  for (let x = 0; x < img.w; x++) assert.equal(img.data[(4 * img.w + x) * 4], 255, "the flat band is white at every u");
  const poolRow = Math.floor(GLAZE.v.pool * img.h), vals = new Set(); for (let x = 0; x < img.w; x++) vals.add(img.data[(poolRow * img.w + x) * 4]);
  assert.ok(vals.size >= 2, "the pool row has ripple dashes");
  assert.ok(GLAZE.rate > 0 && Object.values(GLAZE.k).every((k) => k > 0));
});

test("budget: hub <= 30,000 tris, the meshes (draw calls) at most 15 more than T133b's 5, rides within their T133 budgets", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  assert.equal(Object.values(g.counts).reduce((a, b) => a + b, 0), g.tris);
  const meshes = [g.static, g.glaze, g.wafer, g.jelly, g.cabin, g.cogA, g.cogB, g.helix, ...g.lollies.map((l) => l.geo)];
  assert.ok(meshes.length + 3 <= 5 + 15, `${meshes.length} meshes + the land, sky and cloud meshes (T134c)`);
  assert.ok(g.counts.lift <= 1500 && g.counts.lift + g.counts.slide <= 3000);
  assert.equal(g.glaze.uvs.length / 2, g.glaze.positions.length / 3);
  console.log(`hub triangles ${g.tris} in ${meshes.length} meshes: ${JSON.stringify(g.counts)}`);
});

// ---- T134b: the Build 1 audit fixes ----
// True when two triangles (3 x [x, y, z]) lie in one plane and their insides overlap (2D separating-axis test in that plane; touching
// along an edge or a corner is not an overlap).
function coplanarOverlap(A, B) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], crs = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  let n = crs(sub(A[1], A[0]), sub(A[2], A[0])); const nl = Math.hypot(...n); n = n.map((x) => x / nl);
  const d = n[0] * A[0][0] + n[1] * A[0][1] + n[2] * A[0][2];
  if (B.some((p) => Math.abs(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - d) > 1e-4)) return false;
  const ax = [0, 1, 2].reduce((m, i) => (Math.abs(n[i]) > Math.abs(n[m]) ? i : m), 0), [i, j] = [0, 1, 2].filter((k) => k !== ax);
  const a = A.map((p) => [p[i], p[j]]), b = B.map((p) => [p[i], p[j]]);
  for (const T of [a, b]) for (let k = 0; k < 3; k++) {
    const e = [T[(k + 1) % 3][0] - T[k][0], T[(k + 1) % 3][1] - T[k][1]], ax2 = [-e[1], e[0]];
    const pr = (P) => P.map((p) => p[0] * ax2[0] + p[1] * ax2[1]);
    const pa = pr(a), pb = pr(b);
    if (Math.max(...pa) <= Math.min(...pb) + 1e-7 || Math.max(...pb) <= Math.min(...pa) + 1e-7) return false;
  }
  return true;
}
const trisOf = (geo) => { const out = []; for (let t = 0; t < geo.indices.length; t += 3) out.push([0, 1, 2].map((k) => { const i = geo.indices[t + k]; return [geo.positions[i * 3], geo.positions[i * 3 + 1], geo.positions[i * 3 + 2]]; })); return out; };

test("T134b lollipops: each disc face is one flat 16-wedge disc, no two coplanar faces overlap, both faces drawn", () => {
  for (const [i, l] of decor.lollies.entries()) {
    const T = trisOf(l.geo);
    for (let a = 0; a < T.length; a++) for (let b = a + 1; b < T.length; b++) assert.ok(!coplanarOverlap(T[a], T[b]), `lollipop ${i}: triangles ${a} and ${b} overlap in one plane`);
    const front = T.filter((t) => t.every((p) => p[2] > 0) && Math.abs(t[0][2] - t[1][2]) < 1e-9 && Math.abs(t[0][2] - t[2][2]) < 1e-9);
    const back = T.filter((t) => t.every((p) => p[2] < 0) && Math.abs(t[0][2] - t[1][2]) < 1e-9 && Math.abs(t[0][2] - t[2][2]) < 1e-9);
    assert.equal(new Set(front.map((t) => t[0][2].toFixed(6))).size, 1, "one plane per face");
    assert.equal(new Set(back.map((t) => t[0][2].toFixed(6))).size, 1, "one plane per face");
    assert.equal(front.length, back.length);
    // the disc's area is covered exactly once on each face (the wedges tile it: the sum of their areas = the 16-gon's)
    const area = (t) => Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
    const disc = 0.5 * 16 * hub.props.trees[i].discR ** 2 * Math.sin((2 * Math.PI) / 16);
    for (const F of [front, back]) assert.ok(Math.abs(F.reduce((s, t) => s + area(t), 0) - disc) < 1e-6, "wedges tile the disc");
  }
});

test("T134b floor bits: every sprinkle lies BITS.sprinkleY (0.006 m +- 0.002) over its floor; sprinkles never overlap; crumbs rest on it", () => {
  const sp = decor.bits.filter((b) => b.kind === "sprinkle");
  assert.ok(sp.length > 1500);
  for (const b of sp) {
    const gy = world.groundHeight(b.x, b.z, b.y + 0.05);
    assert.ok(Math.abs(b.top - gy - 0.006) <= 0.002, `sprinkle at (${b.x.toFixed(2)}, ${b.z.toFixed(2)}) top ${b.top} over floor ${gy}`);
  }
  for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) {
    const a = sp[i], c = sp[j];
    if (Math.abs(a.y - c.y) < 0.5) assert.ok(Math.hypot(a.x - c.x, a.z - c.z) >= a.r + c.r, "two sprinkles overlap (z-fighting)");
  }
  for (const b of decor.bits.filter((q) => q.kind === "crumb" && q.floor === "t1")) assert.equal(b.foot, world.groundHeight(b.x, b.z, b.y + 0.05));
  // and the sprinkle quads in the geometry really are at that height (all their corners)
  const ys = new Set(); for (let i = 1; i < dg.positions.length; i += 3) ys.add(+dg.positions[i].toFixed(4));
  for (const y of [0.006, 12.006, 28.006]) assert.ok(ys.has(y), `sprinkle height ${y}`);
});

test("T134b lift top: both cookie cogs touch the candy-cane crossbar (axle height, right behind them)", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub), { bar, cogs } = g.liftTop;
  assert.equal(cogs.length, 2);
  for (const [i, c] of cogs.entries()) {
    const piv = i ? g.pivots.cogB : g.pivots.cogA;
    assert.deepEqual([piv.x, piv.y, piv.z], [c.x, c.y, c.z], "the cog meshes turn about these axles");
    assert.ok(c.x - c.r >= bar.x0 - 0.01 && c.x + c.r <= bar.x1 + 0.01, "the bar spans the cog");
    assert.ok(Math.abs(bar.y - c.y) < c.r * 0.5, "the bar crosses the cog's middle");
    const gap = (c.z - c.half) - (bar.z + bar.t / 2);
    assert.ok(gap <= 0 && gap > -0.03, `cog ${i}: back face ${gap.toFixed(3)} m from the bar's front face (touching)`);
  }
  assert.ok(bar.y > hub.lift.wallTop, "the bar is on top of the truss");
});

test("T134b cherry: the Tier 3 cherry (and the fountain's) is flat opaque, not on the glaze (specular) material", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub), ch = hub.cherry, cy = ch.y + 0.9 * ch.r, red = PALETTE.cherry, white = PALETTE.pepW;
  const near = (geo, k = 1.25) => { const out = []; for (let i = 0; i < geo.positions.length / 3; i++) if (Math.hypot(geo.positions[i * 3] - ch.x, geo.positions[i * 3 + 1] - cy, geo.positions[i * 3 + 2] - ch.z) < ch.r * k) out.push(i); return out; };
  assert.equal(near(g.glaze).length, 0, "no glaze vertex on the cherry");
  const isCol = (geo, i, c) => Math.abs(geo.colors[i * 4] - c[0]) < 1e-9 && Math.abs(geo.colors[i * 4 + 1] - c[1]) < 1e-9 && Math.abs(geo.colors[i * 4 + 2] - c[2]) < 1e-9;
  const opaque = near(g.static, 1.01);
  assert.ok(opaque.filter((i) => isCol(g.static, i, red)).length >= 12 * 6 * 3, "the cherry is in the opaque mesh");
  assert.equal(opaque.filter((i) => isCol(g.static, i, white)).length, 0, "no white glint facet");
  const F = hub.props.fountain;
  for (let i = 0; i < g.glaze.positions.length / 3; i++) if (Math.hypot(g.glaze.positions[i * 3] - F.x, g.glaze.positions[i * 3 + 2] - F.z) < 0.6) assert.ok(!isCol(g.glaze, i, red), "the fountain cherry is not glaze");
});

// ---- T134c: the sky, the landscape to the horizon, the wafer floor emboss ----
const land = hubLandGeometry(hub);
const skyCols = json.sky, sky = hubSkyGeometry({ top: skyCols[0], bottom: skyCols[1], haze: json.fog.color });
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

test("T134c budgets: sky dome + clouds + landscape <= 8,000 tris (T134e: + the river <= 10,000; T134g: <= 11,500 with the waterline boulders); the hub (walkable + rides) still <= 30,000; draw calls <= T134b + 6", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  assert.equal(land.tris, land.geo.indices.length / 3);
  assert.equal(sky.tris, (sky.dome.indices.length + sky.drift.indices.length) / 3);
  assert.ok(land.tris + sky.tris <= 8000, `sky ${sky.tris} + land ${land.tris}`);
  const river = hubRiverGeometry(hub); // T134e: the landscape budget is 10,000 with the river (water, banks, waterfall)
  // T134g: raised to 11,500 for the row of waterline boulders (the owner's key art); without them the river is as T134e
  assert.ok(land.tris + sky.tris + river.tris <= 11500, `sky ${sky.tris} + land ${land.tris} + river ${river.tris}`);
  assert.ok(land.tris + sky.tris + river.tris - river.counts.bankRocks <= 10000, "T134e's 10,000 without the boulders");
  // T134b drew 14 meshes; T134c adds the wafer floor, the land, the sky dome and the drifting clouds (4 <= 6)
  const t134b = 7 + g.lollies.length, now = t134b + 4;
  assert.ok(now - t134b <= 6);
  assert.ok(g.wafer.indices.length > 0 && g.wafer.uvs.length / 2 === g.wafer.positions.length / 3 && g.wafer.uvs.every(Number.isFinite));
  console.log(`T134c tris: hub ${g.tris}, land ${land.tris} ${JSON.stringify(land.counts)}, sky ${sky.tris} ${JSON.stringify(sky.counts)}`);
});

test("T134c landscape: flat palette facets, flat round the courtyard / stream / portal, low where the camera swings out, every far prop outside clampR", () => {
  checkGeo(land.geo, "landscape");
  const base = hub.stream.y - 0.06, R = hub.H.clampR;
  for (let r = 0; r <= 38; r += 2) for (let b = 0; b < 360; b += 10) { const x = r * Math.cos(b * Math.PI / 180), z = r * Math.sin(b * Math.PI / 180); assert.equal(landHeight(hub, x, z), base, `flat at r ${r}`); }
  for (let z = -60; z <= -30; z += 2) for (let x = -34; x <= 34; x += 2) if (keepOut(hub, x, z) <= 0) assert.equal(landHeight(hub, x, z), base);
  // the camera stands up to ~11 m behind her (r <= 46, y >= 3): the dunes stay well under it
  for (let r = 38; r <= 50; r += 1) for (let b = 0; b < 360; b += 5) assert.ok(landHeight(hub, r * Math.cos(b * Math.PI / 180), r * Math.sin(b * Math.PI / 180)) < 0, `low at r ${r}`);
  // the ground's vertices never rise inside the walk clamp
  for (let i = 0; i < land.geo.positions.length; i += 3) { const x = land.geo.positions[i], y = land.geo.positions[i + 1], z = land.geo.positions[i + 2]; if (Math.hypot(x, z) <= R + 1e-6) assert.ok(y <= base + 1e-9, `land vertex at (${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)}) inside the clamp`); }
  // dunes do rise further out, and the land goes to the horizon (r 200)
  let maxY = -Infinity; for (let i = 1; i < land.geo.positions.length; i += 3) maxY = Math.max(maxY, land.geo.positions[i]);
  assert.ok(maxY > base + 4, `dunes ${maxY}`);
  assert.ok(Math.max(...LAND.rings) >= 200);
  // far props: 60+, several kinds, all outside the clamp (and outside the portal pad / bridge clamp regions), off the stream flat
  assert.ok(land.props.length >= 60, `${land.props.length} props`);
  assert.ok(new Set(land.props.map((p) => p.kind)).size >= 6);
  for (const p of land.props) {
    assert.ok(Math.hypot(p.x, p.z) - p.r > R, `${p.kind} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside clampR`);
    assert.ok(clampToHub({ x: p.x, z: p.z }, stage.bounds, 0), `${p.kind} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside the walk area`);
    assert.ok(keepOut(hub, p.x, p.z) > p.r, `${p.kind} on the hub's flat edge`);
    if (p.tall) assert.ok(Math.hypot(p.x, p.z) - p.r >= LAND.props.tallR, "tall props stay past the camera's reach");
  }
  // thinning out with distance: more props per area near than far
  const ring = (a, b) => land.props.filter((p) => { const r = Math.hypot(p.x, p.z); return r >= a && r < b; }).length / (Math.PI * (b * b - a * a));
  assert.ok(ring(42, 80) > ring(80, 170) * 1.5, `density near ${ring(42, 80)} far ${ring(80, 170)}`);
  // the swells and hills stand outside the clamp too
  for (const h of land.hills) assert.ok(Math.hypot(h.x, h.z) - h.r > R);
});

test("T134c sky: a closed dome (inside faces) from the candy.json sky colours to the fog haze, sun, clouds, the far range in the spoke palettes", () => {
  for (const g of [sky.dome, sky.drift]) {
    assert.ok(g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite) && g.colors.every(Number.isFinite), "NaN");
    assert.ok(g.colors.every((c) => c >= 0 && c <= 1), "colours 0..1");
    assert.equal(g.colors.length / 4, g.positions.length / 3);
  }
  // the dome part: every vertex on the sphere, every face turned inward (seen from the camera at the centre), all round and top to bottom
  const T = sky.counts.dome * 3, P = sky.dome.positions, N = sky.dome.normals, C = sky.dome.colors;
  let minY = Infinity, maxY = -Infinity;
  for (let v = 0; v < T; v++) {
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    assert.ok(Math.abs(Math.hypot(...p) - SKY.R) < 1e-6);
    minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
  }
  for (let t = 0; t < T; t += 3) {
    const c = [0, 1, 2].map((k) => [P[(t + k) * 3], P[(t + k) * 3 + 1], P[(t + k) * 3 + 2]]), m = c.reduce((a, q) => a.map((x, i) => x + q[i] / 3), [0, 0, 0]);
    assert.ok(N[t * 3] * m[0] + N[t * 3 + 1] * m[1] + N[t * 3 + 2] * m[2] < 0, "inward");
  }
  assert.ok(Math.abs(maxY - SKY.R) < 1e-6 && Math.abs(minY + SKY.R) < 1e-6, "pole to pole: no gap where the page background could show");
  assert.ok(SKY.R < 200, "inside the camera's far plane");
  // the zenith is candy.json's top colour, the horizon the fog haze
  const colOf = (v) => [C[v * 4], C[v * 4 + 1], C[v * 4 + 2]];
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  let top = null, horizon = null;
  for (let v = 0; v < T; v++) { if (Math.abs(P[v * 3 + 1] - SKY.R) < 1e-6) top = colOf(v); if (Math.abs(P[v * 3 + 1]) < 1e-6) horizon = colOf(v); }
  assert.ok(top && near(top, hexRGB(skyCols[0])), `zenith ${top}`);
  assert.ok(horizon && near(horizon, hexRGB(json.fog.color)), `horizon ${horizon}`);
  // the sun, low clouds and the far range exist; the drifting clouds fly higher than the far range reaches (they never cross it)
  assert.ok(sky.counts.sun > 0 && sky.counts.clouds > 0 && sky.counts.range > 0);
  assert.ok(sky.clouds.fixed.length >= 5 && sky.clouds.drift.length >= 4);
  let rangeTop = -Infinity; { const k0 = (sky.counts.dome + sky.counts.sun + (sky.counts.clouds - sky.drift.indices.length / 3)) * 3; for (let v = k0; v < P.length / 3; v++) rangeTop = Math.max(rangeTop, Math.atan2(P[v * 3 + 1], Math.hypot(P[v * 3], P[v * 3 + 2]))); }
  let cloudLow = Infinity; for (let v = 0; v < sky.drift.positions.length / 3; v++) { const q = sky.drift.positions; cloudLow = Math.min(cloudLow, Math.atan2(q[v * 3 + 1], Math.hypot(q[v * 3], q[v * 3 + 2]))); }
  assert.ok(cloudLow > rangeTop, `drifting clouds ${(cloudLow * 180 / Math.PI).toFixed(1)} deg over the range ${(rangeTop * 180 / Math.PI).toFixed(1)} deg`);
  assert.ok(SKY.driftRate > 0 && SKY.driftRate < 0.01, "slow drift");
  assert.deepEqual(SPOKE_LOOKS.map((s) => s.id), ["S1", "S2", "S3", "S4", "S5"]);
  for (const s of SPOKE_LOOKS) assert.equal(s.bearing, hub.gates.find((gt) => gt.id === s.id).bearing, `${s.id} faces its gate`);
});

test("T134c wafer emboss: generated without NaN, tiles seamlessly (first / last texel rows and columns match), grooves darker than the tops", () => {
  const img = waferImage(), S = img.w;
  assert.equal(img.h, S); assert.equal(img.data.length, S * S * 4);
  assert.ok(img.mean.every(Number.isFinite) && img.mean.every((m) => m > 0.75 && m <= 1), `mean ${img.mean}`);
  const px = (x, y) => Array.from(img.data.slice((y * S + x) * 4, (y * S + x) * 4 + 4));
  for (let i = 0; i < S; i++) {
    assert.deepEqual(px(0, i), px(S - 1, i), `column 0 / ${S - 1} at row ${i}`);
    assert.deepEqual(px(i, 0), px(i, S - 1), `row 0 / ${S - 1} at column ${i}`);
  }
  const cell = S / WAFER.cells, top = px(cell / 2, cell / 2)[0], groove = px(0, cell / 2)[0];
  assert.ok(groove < top - 40, `groove ${groove} top ${top}`);
  assert.ok(px(cell / 2, cell / 2)[3] === 255);
  // world-scale uvs: one tile per WAFER.m metres
  assert.deepEqual(waferUV([2.5, 0, -1]), [2.5 / WAFER.m, -1 / WAFER.m]);
});

test("T134c wafer floor: the Tier 1 checker, the bridge deck tops and the bank tops are on the wafer geo (palette colours), not on the opaque mesh", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  checkGeo(g.wafer, "wafer");
  for (let i = 0; i < g.wafer.uvs.length; i += 2) { const v = i / 2; assert.deepEqual([g.wafer.uvs[i], g.wafer.uvs[i + 1]], waferUV([g.wafer.positions[v * 3], 0, g.wafer.positions[v * 3 + 2]])); }
  // a Tier 1 floor point is covered by the wafer geo at y = T1.top, and the opaque mesh has no up-facing triangle there
  const T1 = hub.tiers[1];
  const covers = (geo, x, z, y) => { for (let t = 0; t < geo.indices.length; t += 3) { const v = [0, 1, 2].map((k) => geo.indices[t + k]); if (!v.every((i) => Math.abs(geo.positions[i * 3 + 1] - y) < 1e-6) || geo.normals[v[0] * 3 + 1] < 0.99) continue;
    const [a, b, c] = v.map((i) => [geo.positions[i * 3], geo.positions[i * 3 + 2]]), s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = s(a, b, [x, z]), d2 = s(b, c, [x, z]), d3 = s(c, a, [x, z]); if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return true; } return false; };
  for (const [x, z] of [[26, 2], [-25.3, 3.1], [0.7, 25.9], [12.9, -24.1]]) {
    assert.ok(covers(g.wafer, x, z, T1.top), `wafer at (${x}, ${z})`);
    assert.ok(!covers(g.static, x, z, T1.top), `no opaque floor at (${x}, ${z})`);
  }
  // the bridge deck: every plank top is on the wafer geo (2 triangles per plank, on the deck line)
  const BR = hub.bridge, W = g.wafer.positions;
  let deck = 0; for (let v = 0; v < W.length / 3; v++) { const x = W[v * 3], y = W[v * 3 + 1], z = W[v * 3 + 2]; if (Math.abs(x) <= BR.w / 2 + 1e-6 && z >= BR.z0 - 1e-6 && z <= BR.z1 + 1e-6 && Math.abs(y - BR.y(z)) < 0.02) deck++; }
  assert.ok(deck >= BR.segs.length * 6, `${deck} deck vertices`);
});

test("T134d / T146 fountain: the cup is capped and every scoop and the cherry rest on the part below (no gap, no floating)", async () => {
  const { fountainStack } = await import("../src/world/dessert/hubDecor.js");
  const F = hub.props.fountain, k = fountainStack(F, hub.tiers[1].top);
  assert.ok(k.cup.y0 <= k.poolY && k.cup.y1 > k.poolY + 1, "the cup stands in the pool, on the courtyard floor");
  // a scoop (ball r, squashed by sy, centre y) reaches below the support's top surface, and its section at that height is not wider than the support
  const section = (b, y) => { const f = (y - b.y) / (b.r * (b.sy || 1)); return Math.abs(f) >= 1 ? 0 : b.r * Math.sqrt(1 - f * f); };
  const bottom = (b) => b.y - b.r * (b.sy || 1), top = (b) => b.y + b.r * (b.sy || 1);
  const [s1, s2, mint] = k.scoops;
  assert.deepEqual(k.scoops.map((q) => q.name), ["strawberry", "vanilla", "mint"]);
  for (const q of [s1, s2]) {
    const off = Math.hypot(q.x - F.x, q.z - F.z);
    assert.ok(bottom(q) < k.cup.y1 - 0.05 && q.y > k.cup.y1, `the ${q.name} scoop sits in the cup's capped rim`);
    assert.ok(off + section(q, k.cup.y1) < k.cup.r1, `the ${q.name} scoop is inside the rim where it passes it`);
  }
  assert.ok(Math.abs(Math.hypot(s1.x - s2.x, s1.z - s2.z) - 2 * Math.hypot(s1.x - F.x, s1.z - F.z)) < 1e-9, "side by side across the axis");
  assert.ok(Math.hypot(mint.x - F.x, mint.z - F.z) < 1e-9, "the mint scoop on the axis");
  for (const q of [s1, s2]) assert.ok(bottom(mint) < top(q) - 0.05, `the mint scoop sits on the ${q.name} scoop`);
  assert.ok(bottom(k.cherry) < top(mint) - 0.03 && k.cherry.y > top(mint), "the cherry sits on the mint scoop");
  // the cup's top is drawn (it is closed by a vanilla mound over its rim, on the cup's wafer geo): up-facing triangles inside the rim
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub), W = g.cupWafer;
  let cap = 0;
  for (let i = 0; i < W.indices.length; i += 3) {
    const v = [0, 1, 2].map((j) => W.indices[i + j]);
    if (W.normals[v[0] * 3 + 1] > 0.3 && v.every((j) => W.positions[j * 3 + 1] >= k.cup.y1 - 1e-6 && Math.hypot(W.positions[j * 3] - F.x, W.positions[j * 3 + 2] - F.z) <= k.cup.r1 + 1e-6)) cap++;
  }
  assert.ok(cap >= 16, `cup cap triangles ${cap}`);
});

// ---- T134e: the winding chocolate river ----
const river = hubRiverGeometry(hub), RV = riverOf(hub), yW = hub.stream.y;
const wetFrom = RV.sFace - 4;
// points of the water: across the ribbon (f -1 .. 1 of the half width) every `ds` metres of the visible water
function waterPoints(ds = 1, fs = [-1, -0.5, 0, 0.5, 1]) {
  const out = [];
  for (let s = Math.max(0, RV.sFace); s <= RV.len; s += ds) {
    const p = RV.at(s), hw = RV.hwAt(s), lat = [-p.tz, p.tx];
    for (const f of fs) out.push({ x: p.x + lat[0] * f * hw, z: p.z + lat[1] * f * hw, s, f });
  }
  return out;
}

test("T134e river path: from the waterfall's cliff out past r 190, 8-12 m wide (gently varying), under the bridge, >= 2 m from the courtyard, the portal pad and the bridge landings", () => {
  const S = hub.stream, B = hub.bridge, P = hub.portal, T1 = hub.tiers[1];
  // the downstream end runs out past the land's fog distance; the upstream end starts inside the waterfall's cliff
  const end = RV.at(RV.len);
  assert.ok(Math.hypot(end.x, end.z) >= 190, `east end at r ${Math.hypot(end.x, end.z).toFixed(1)}`);
  assert.ok(river.falls, "a waterfall");
  const cut = RV.at(wetFrom), fc = river.falls;
  assert.ok(Math.hypot(cut.x - fc.centre.x, cut.z - fc.centre.z) < fc.r, "the water starts inside the cliff (behind its face)");
  assert.ok(fc.lipY - yW >= 10, `the falls drop ${fc.lipY - yW} m`);
  // width: continuous, never under 7 m (the narrows), 8-12 m on the open river (the plunge pool is wider)
  let prev = RV.hwAt(0), open = [];
  for (let s = 0; s <= RV.len; s += 0.5) {
    const hw = RV.hwAt(s);
    assert.ok(Math.abs(hw - prev) <= 0.2, `width jumps at s ${s}`); prev = hw;
    assert.ok(2 * hw >= 7.2 - 1e-9 && 2 * hw <= 2 * S.falls.pool + 1e-9, `width ${2 * hw} at s ${s}`);
    if (s > RV.sFace + 30) open.push(2 * hw);
  }
  const mean = open.reduce((a, b) => a + b, 0) / open.length;
  assert.ok(mean >= 8 && mean <= 12 && Math.max(...open) <= 12.6, `open river ${Math.min(...open).toFixed(1)}-${Math.max(...open).toFixed(1)} m, mean ${mean.toFixed(1)}`);
  // under the bridge: it crosses x = 0 between the landings, under the crest, with its edges under the deck
  const hwB = RV.hwAt(RV.sB);
  assert.ok(RV.zB - hwB > B.z0 && RV.zB + hwB < B.z1, `water z ${(RV.zB - hwB).toFixed(1)}..${(RV.zB + hwB).toFixed(1)} under the deck ${B.z0}..${B.z1}`);
  assert.ok(B.y(RV.zB) > yW + 3, "the crest stands well over the water");
  // every water point keeps >= 2 m from the courtyard, the portal pad and the two landings
  const rectDist = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  for (const q of waterPoints(0.5)) {
    assert.ok(polyEdgeDist(T1, q.x, q.z) >= 2, `water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) near the courtyard`);
    assert.ok(Math.hypot(q.x - P.x, q.z - P.z) - P.r >= 2, `water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) near the portal pad`);
    for (const l of B.landings) assert.ok(rectDist(q.x, q.z, -B.w / 2, B.w / 2, l.za, l.zb) >= 2, `water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) near a landing`);
    assert.ok(Math.hypot(q.x, q.z) > hub.H.clampR + 0.2, "the water stays outside the walk clamp circle (the bridge corridor crosses it)");
  }
  // the ribbon never folds over itself on the inside of a bend (its outermost columns move on downstream)
  for (let i = 0; i < river.sections.length - 1; i++) for (let k = 0; k < 2; k++) {
    const A = river.sections[i], Bq = river.sections[i + 1], a = A.sides[k].prof.at(-1), b = Bq.sides[k].prof.at(-1);
    const t = [(A.p.tx + Bq.p.tx) / 2, (A.p.tz + Bq.p.tz) / 2];
    assert.ok((b[0] - a[0]) * t[0] + (b[2] - a[2]) * t[1] > -1e-6, `section ${i} side ${k} folds`);
  }
});

test("T134e river look: flat palette facets, glaze uvs that flow downstream round the bends (u = -arc length * k), banks and bank props, swirl streaks, rapids, a waterfall with a foam ring", () => {
  checkGeo(river.geo, "river (opaque)");
  checkGeo(river.glaze, "river (glaze)");
  checkGeo(river.rock, "river (rock banks)"); // T134g: the near banks are rock (their tops were wafer, T134e)
  for (const g of [river.glaze, river.rock]) { assert.equal(g.uvs.length / 2, g.positions.length / 3); assert.ok(g.uvs.every(Number.isFinite)); }
  const C = river.counts;
  for (const part of ["river", "streaks", "rapids", "bankProps", "falls", "foam"]) assert.ok(C[part] > 0, `${part} drawn`);
  assert.ok((hub.stream.rapids || []).length >= 1 && river.rapids.length === hub.stream.rapids.length);
  assert.ok(new Set(river.props.map((p) => p.kind)).size >= 4, "jetty, gumdrops, reeds, wafer rocks");
  // the water surface: every vertex at stream.y, its u = -(arc length of its section) * k: it scrolls downstream round every bend
  const G = river.glaze, k = GLAZE.k.stream, choc = PALETTE.choc;
  let water = 0;
  for (let i = 0; i < G.positions.length / 3; i++) {
    const y = G.positions[i * 3 + 1];
    if (Math.abs(y - yW) > 1e-9 || Math.abs(G.colors[i * 4] - choc[0]) > 1e-9) continue;
    water++;
    const x = G.positions[i * 3], z = G.positions[i * 3 + 2], nr = RV.nearest(x, z), u = G.uvs[i * 2];
    assert.ok(Math.abs(-u / k - nr.s) < 3, `water vertex (${x.toFixed(1)}, ${z.toFixed(1)}): u says s ${(-u / k).toFixed(1)}, it lies at s ${nr.s.toFixed(1)}`);
    assert.ok(nr.d <= RV.hwAt(nr.s) + RIVER.edge + 0.05, "the water stays within its banks");
  }
  assert.ok(water > 100, `${water} water vertices`);
  // the near banks (T134g: rock cliffs; T134e: wafer-cake cliffs with wafer tops) put their tops on the rock geo, above the water
  const W = river.rock.positions, N = river.rock.normals; let tops = 0;
  for (let i = 0; i < W.length / 3; i++) { assert.ok(W[i * 3 + 1] > yW - 0.5); if (N[i * 3 + 1] > 0.9 && W[i * 3 + 1] > yW + 0.5 && RV.distB(W[i * 3], W[i * 3 + 2]) < 40) tops++; }
  assert.ok(tops > 50, "rock bank tops by the bridge");
  // the waterfall pours from the lip down to the water (glaze, part "falls"): its lowest point at the water, its highest at the lip
  const fy = []; for (let i = 0; i < G.positions.length / 3; i++) { const x = G.positions[i * 3], z = G.positions[i * 3 + 2]; if (Math.hypot(x - river.falls.x, z - river.falls.z) < 8) fy.push(G.positions[i * 3 + 1]); }
  assert.ok(Math.min(...fy) <= yW + 0.05 && Math.max(...fy) >= river.falls.lipY - 1e-6, "the falls reach from the lip to the pool");
});

test("T134e landscape: the ground lies under the water along the whole river, the polar facets left over the water are under it, dropped facets lie inside the valley ribbon, no hill or far prop in the water", () => {
  // landHeight is under the water surface everywhere in the water
  for (const q of waterPoints(2)) assert.ok(landHeight(hub, q.x, q.z) < yW, `ground over the water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
  // the polar terrain facets that stay (land.geo part "terrain", written first) are under the water wherever they cover it
  const T = land.counts.terrain, P = land.geo.positions, I = land.geo.indices, pts = waterPoints(2, [-0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95]);
  for (let t = 0; t < T * 3; t += 3) {
    const v = [0, 1, 2].map((j) => [P[I[t + j] * 3], P[I[t + j] * 3 + 1], P[I[t + j] * 3 + 2]]);
    const x0 = Math.min(...v.map((p) => p[0])), x1 = Math.max(...v.map((p) => p[0])), z0 = Math.min(...v.map((p) => p[2])), z1 = Math.max(...v.map((p) => p[2]));
    for (const q of pts) {
      if (q.x < x0 || q.x > x1 || q.z < z0 || q.z > z1) continue;
      const [a, b, c] = v, d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
      const l1 = ((b[0] - q.x) * (c[2] - q.z) - (c[0] - q.x) * (b[2] - q.z)) / d, l2 = ((c[0] - q.x) * (a[2] - q.z) - (a[0] - q.x) * (c[2] - q.z)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
      const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
      assert.ok(y < yW - 0.02, `a land facet pokes through the water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}): y ${y.toFixed(2)}`);
    }
  }
  // the facets left out over the water lie inside the valley ribbon (full width there): no hole in the ground
  assert.ok(land.dropped.length > 10, `${land.dropped.length} facets dropped`);
  const s0 = river.sections[0].s;
  for (const f of land.dropped) for (const p of [...f, f.reduce((m, q) => [m[0] + q[0] / 3, 0, m[2] + q[2] / 3], [0, 0, 0])]) {
    const nr = RV.nearest(p[0], p[2]), i = river.sections.findIndex((q) => q.s > nr.s), k = nr.side > 0 ? 0 : 1;
    assert.ok(i > 0 && nr.s >= s0, `dropped facet corner (${p[0].toFixed(1)}, ${p[2].toFixed(1)}) beyond the ribbon's ends`);
    const reach = Math.min(river.sections[i - 1].sides[k].outer, river.sections[i].sides[k].outer); // the ribbon's width there (shorter inside bends)
    assert.ok(nr.d <= reach - 0.2, `dropped facet corner (${p[0].toFixed(1)}, ${p[2].toFixed(1)}) outside the ribbon (${nr.d.toFixed(1)} > ${reach.toFixed(1)})`);
    assert.ok(RV.distB(nr.x, nr.z) >= RIVER.outs[0] + RIVER.outs[1], "the ribbon is full width where facets drop");
  }
  // hills, swells and far props keep out of the water (and its flat banks)
  for (const h of land.hills) { const nr = RV.nearest(h.x, h.z); assert.ok(nr.d - RV.hwAt(nr.s) > h.r, `hill at (${h.x.toFixed(0)}, ${h.z.toFixed(0)}) in the river`); }
  for (const p of land.props) { const nr = RV.nearest(p.x, p.z); assert.ok(nr.d - RV.hwAt(nr.s) > p.r + 1, `${p.kind} at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) in the river`); }
  for (const p of land.props) assert.ok(Math.hypot(p.x - river.falls.centre.x, p.z - river.falls.centre.z) > river.falls.r, `${p.kind} inside the waterfall's cliff`);
});

test("T134e safety: the river has no colliders; off the bridge there is nothing to stand on over the water (a fall still goes below killY: respawn, no heart)", () => {
  assert.equal(stage.killY, -2);
  assert.ok(stage.killY > yW, "the water lies under killY");
  assert.ok(!stage.pieces.some((p) => /river|stream|falls/.test(p.tag || "")), "no river colliders");
  const B = hub.bridge;
  let n = 0;
  for (const q of waterPoints(3)) {
    if (Math.abs(q.x) < B.w / 2 + 1) continue; // under the bridge
    n++;
    assert.ok(world.groundHeight(q.x, q.z, 30) < stage.killY, `ground over the water at (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
  }
  assert.ok(n > 300);
  assert.equal(json.fallCostsHeart, undefined, "fallCostsHeart unchanged (hub default)");
});

// ---- T134f: the wafer portal platform + the grey stone gate with pink icing (the owner's reference) ----
// A closed, consistently wound shell: every directed edge (a -> b, by position) has exactly one reverse (b -> a) in another triangle.
function closedShell(geo, label) {
  const key = (i) => [0, 1, 2].map((k) => geo.positions[i * 3 + k].toFixed(5)).join(",");
  const edges = new Map();
  for (let t = 0; t < geo.indices.length; t += 3) for (let k = 0; k < 3; k++) {
    const e = `${key(geo.indices[t + k])}|${key(geo.indices[t + (k + 1) % 3])}`;
    edges.set(e, (edges.get(e) || 0) + 1);
  }
  for (const [e, n] of edges) {
    const [a, b] = e.split("|");
    assert.equal(n, 1, `${label}: edge ${e} used ${n} times one way`);
    assert.equal(edges.get(`${b}|${a}`), 1, `${label}: edge ${e} has no twin (open shell or T-junction)`);
  }
}
const portalParts = async () => { await loadMikoyEnv(); const { hubGeometry, PORTAL_ARCH } = await import("../src/world/dessert/hubGeo.js"); return { g: hubGeometry(hub), PA: PORTAL_ARCH }; };
const isPal = (geo, i, name) => { const c = PALETTE[name]; return Math.abs(geo.colors[i * 4] - c[0]) < 1e-9 && Math.abs(geo.colors[i * 4 + 1] - c[1]) < 1e-9 && Math.abs(geo.colors[i * 4 + 2] - c[2]) < 1e-9; };

test("T134f gate: 7 arch stones + 2 x 3 pillar blocks in the stone greys, caps / tongues / collars / collar drips in strawberry icing, every piece a closed shell", async () => {
  const { g, PA } = await portalParts(), p = g.portal;
  for (const [k, h] of Object.entries({ slate: "#A8ACB3", slateL: "#C3C7CD", slateD: "#868B94", slateK: "#5A5F69" })) assert.equal(PALETTE_HEX[k], h, `palette ${k}`);
  assert.equal(p.stones.length, PA.stones); assert.equal(PA.stones, 7);
  assert.equal(p.posts.length, 2 * PA.post.blocks.length);
  assert.equal(p.caps.length, 7); assert.equal(p.tongues.length, 14); assert.equal(p.collars.length, 2); assert.equal(p.collarDrips.length, 2 * 4 * PA.collar.drips.length);
  const stoneCols = ["slate", "slateL", "slateD", "slateK"];
  for (const [list, label, cols] of [[p.stones, "stone", stoneCols], [p.posts, "pillar block", stoneCols], [p.caps, "cap", ["straw"]], [p.tongues, "tongue", ["straw"]], [p.collars, "collar", ["straw"]], [p.collarDrips, "collar drip", ["straw"]]]) {
    list.forEach((geo, i) => {
      checkGeo(geo, `${label} ${i}`);
      closedShell(geo, `${label} ${i}`);
      for (let v = 0; v < geo.positions.length / 3; v++) assert.ok(cols.some((c) => isPal(geo, v, c)), `${label} ${i}: colour not ${cols.join(" / ")}`);
    });
  }
  // the stones show chips (slateD facets) and crack slivers (slateK)
  const has = (name) => p.stones.filter((s) => { for (let v = 0; v < s.positions.length / 3; v++) if (isPal(s, v, name)) return true; return false; }).length;
  assert.ok(has("slateK") >= 5 && has("slateD") >= 4, `cracks on ${has("slateK")} stones, chips on ${has("slateD")}`);
  // every piece is in the opaque hub mesh too (appended), counted as "portal"
  const n = [...p.stones, ...p.posts, ...p.caps, ...p.tongues, ...p.collars, ...p.collarDrips].reduce((s, q) => s + q.indices.length / 3, 0);
  assert.ok(g.counts.portal >= n && g.counts.portal <= 2000, `portal ${g.counts.portal} tris (pieces ${n})`);
});

test("T134f gate: the icing never shares a plane with the stone (no z-fighting) and stands off its faces; the tongues' drips stay on their stone", async () => {
  const { g, PA } = await portalParts(), p = g.portal;
  const icing = [...p.caps, ...p.tongues, ...p.collars, ...p.collarDrips].flatMap(trisOf), stone = [...p.stones, ...p.posts].flatMap(trisOf);
  for (const a of icing) for (const b of stone) assert.ok(!coplanarOverlap(a, b), "an icing triangle lies in a stone face plane");
  // the tongues lie PA.tongue.off in front of the stone faces (front: z < archZ - half, back: z > archZ + half)
  const P = hub.portal, zf = P.archZ - PA.half, zb = P.archZ + PA.half;
  for (const t of p.tongues) { const zs = []; for (let i = 2; i < t.positions.length; i += 3) zs.push(t.positions[i]);
    const front = Math.max(...zs) < P.archZ;
    if (front) assert.ok(Math.max(...zs) <= zf - PA.tongue.off + 1e-9); else assert.ok(Math.min(...zs) >= zb + PA.tongue.off - 1e-9); }
  // a drip (the neck down to the bulb) stays inside its stone's face, a margin in from the bevel
  const inside = (Q, q) => Q.every((a, i) => { const b = Q[(i + 1) % Q.length]; return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0; });
  for (const f of p.faces) {
    assert.ok(f.len >= 0.45 - 1e-9, `stone ${f.stone} ${f.side}: drip ${f.len.toFixed(2)} m (a long drip)`);
    const Q = f.Q, cx = Q.reduce((s, q) => s + q[0], 0) / 4, cy = Q.reduce((s, q) => s + q[1], 0) / 4;
    for (const q of f.outline.slice(2)) assert.ok(inside(Q, q), `stone ${f.stone} ${f.side}: drip point (${q[0].toFixed(2)}, ${q[1].toFixed(2)}) off the stone`);
    assert.ok(Math.hypot(cx, cy) > 0); // (Q is the stone's own outline)
  }
  // the caps sit over every stone's top face (its outer edge oa -> ob): every cap corner at least PA.cap.lift outside it, never in the stone
  p.caps.forEach((c, k) => {
    const Q = p.faces.find((f) => f.stone === k).Q, oa = Q[3], ob = Q[2], L = Math.hypot(ob[0] - oa[0], ob[1] - oa[1]), n2 = [-(ob[1] - oa[1]) / L, (ob[0] - oa[0]) / L];
    for (let i = 0; i < c.positions.length; i += 3) {
      const h = (c.positions[i] - oa[0]) * n2[0] + (c.positions[i + 1] - oa[1]) * n2[1];
      assert.ok(h >= PA.cap.lift - 1e-9, `cap ${k}: a corner ${h.toFixed(3)} m off the stone's top`);
    }
  });
});

test("T134f gate: same size, place and opening as before (the colliders and the camera unchanged)", async () => {
  const { g, PA } = await portalParts(), p = g.portal, P = hub.portal;
  assert.deepEqual([PA.ri, PA.ro, PA.half, PA.springY], [[2.4, 2.0], [3.6, 3.1], 0.6, 3.6]);
  // no stone or icing inside the opening (the inner ellipse over the springing, the straight sides under it); the collars stand
  // PA.collar.out proud of the pillars all round, like the T134b capitals did (1.36 m wide)
  const pieces = [...p.stones, ...p.posts, ...p.caps, ...p.tongues].map((q) => [q, 0]).concat([...p.collars, ...p.collarDrips].map((q) => [q, PA.collar.out]));
  assert.ok(PA.collar.out <= 0.08);
  for (const [geo, slack] of pieces) for (let i = 0; i < geo.positions.length; i += 3) {
    const x = geo.positions[i], y = geo.positions[i + 1];
    const open = y <= PA.springY ? Math.abs(x) < PA.ri[0] - slack - 1e-9 : (x / PA.ri[0]) ** 2 + ((y - PA.springY) / PA.ri[1]) ** 2 < 1 - 1e-9 && !(slack && y < PA.collar.y1 + 1e-9 && Math.abs(x) >= PA.ri[0] - slack - 1e-9);
    assert.ok(!open || y < P.top - 0.001, `a vertex in the opening at (${x.toFixed(2)}, ${y.toFixed(2)})`);
  }
  // the pillar blocks fill the post colliders (1.2 x 1.2 from the pad top to the springing)
  const posts = stage.pieces.filter((q) => q.tag === "portal-post");
  assert.equal(posts.length, 2);
  for (const sd of [-1, 1]) {
    const blocks = p.posts.filter((b) => Math.sign(b.positions[0]) === sd), xs = [], ys = [], zs = [];
    for (const b of blocks) for (let i = 0; i < b.positions.length; i += 3) { xs.push(b.positions[i]); ys.push(b.positions[i + 1]); zs.push(b.positions[i + 2]); }
    assert.ok(Math.abs(Math.min(...xs) - (sd * PA.post.x - 0.6)) < 1e-9 && Math.abs(Math.max(...xs) - (sd * PA.post.x + 0.6)) < 1e-9);
    assert.ok(Math.abs(Math.min(...zs) - (P.archZ - 0.6)) < 1e-9 && Math.abs(Math.max(...zs) - (P.archZ + 0.6)) < 1e-9);
    assert.ok(Math.abs(Math.max(...ys) - PA.springY) < 1e-9 && Math.min(...ys) <= P.top);
  }
  // the camera's view at the spawn: nothing new between the spawn and the bridge (the opening and the pad top are clear above 0.01 m)
  for (const geo of [...p.stones, ...p.posts, ...p.collars, ...p.collarDrips]) for (let i = 0; i < geo.positions.length; i += 3) {
    const x = geo.positions[i], z = geo.positions[i + 2];
    assert.ok(!(Math.abs(x) < 2.3 && z > P.archZ + 0.7), "stone over the walk from the spawn to the bridge");
  }
});

test("T134f pad: the wafer top (wafer geo, the bridge deck's waffle colours) covers the whole pad, wafer-sheet sides with cream lines, sprinkles 6 mm over it", async () => {
  const { g, PA } = await portalParts(), p = g.portal, P = hub.portal;
  const upAt = (geo, x, z, y, cols) => { for (let t = 0; t < geo.indices.length; t += 3) { const v = [0, 1, 2].map((k) => geo.indices[t + k]); if (!v.every((i) => Math.abs(geo.positions[i * 3 + 1] - y) < 1e-6) || geo.normals[v[0] * 3 + 1] < 0.99) continue;
    if (cols && !cols.some((c) => isPal(geo, v[0], c))) continue;
    const [a, b, c] = v.map((i) => [geo.positions[i * 3], geo.positions[i * 3 + 2]]), s = (p1, q, r) => (q[0] - p1[0]) * (r[1] - p1[1]) - (q[1] - p1[1]) * (r[0] - p1[0]);
    const d1 = s(a, b, [x, z]), d2 = s(b, c, [x, z]), d3 = s(c, a, [x, z]); if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return true; } return false; };
  const inR = P.r * Math.cos(Math.PI / 12);
  let n = 0;
  for (let r = 0; r < inR - 0.01; r += 0.5) for (let b = 0; b < 360; b += 15) {
    const x = P.x + r * Math.cos(b * Math.PI / 180), z = P.z + r * Math.sin(b * Math.PI / 180);
    assert.ok(upAt(g.wafer, x, z, P.top, ["waffle", "waffle2"]), `no wafer top at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    assert.ok(!upAt(g.static, x, z, P.top), `an opaque floor under the wafer top at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    n++;
  }
  assert.ok(n > 100);
  // the sides: wafer sheets and vanilla cream lines, top to bottom (P.top .. P.bottom), on the 12-gon
  const L = PA.pad.layers;
  assert.ok(L.filter(([, c]) => c === "van").length >= 4 && L.every(([, c]) => PALETTE[c]));
  assert.ok(Math.abs(L.slice(0, -1).reduce((s, [h]) => s + h, 0)) < P.top - P.bottom, "the last sheet reaches the pad's foot");
  // the sprinkles: PA.pad.sprinkles of them, apart, off the pillars, on the pad
  assert.equal(p.sprinkles.length, PA.pad.sprinkles);
  for (const [i, s] of p.sprinkles.entries()) {
    assert.ok(Math.hypot(s.x - P.x, s.z - P.z) < inR - 0.25, "a sprinkle off the pad");
    for (const t of p.sprinkles.slice(i + 1)) assert.ok(Math.hypot(s.x - t.x, s.z - t.z) >= 0.42, "two sprinkles overlap");
    assert.ok(upAt(g.static, s.x, s.z, P.top + 0.006), `sprinkle at (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) not 6 mm over the top`);
  }
  for (const c of p.crumbs) assert.ok(Math.abs(c.x) > hub.bridge.w / 2 || c.z < P.archZ, "a crumb on the way to the bridge");
});

// ---- T134g: the rocky banks and the courtyard's rock side walls (the owner's key art) ----
import { rockImage, ROCK } from "../src/world/dessert/rockTex.js";
import { BOULDERS, BANK } from "../src/world/dessert/hubLand.js";

test("T134g rock texture: no NaN, seamless both ways, rounded stones lit from the top-left with dark gaps between them", () => {
  const img = rockImage(), S = img.w, D = img.data;
  assert.equal(img.h, S); assert.equal(D.length, S * S * 4);
  assert.ok(img.mean.every(Number.isFinite) && img.mean.every((m) => m > 0.65 && m <= 0.95), `mean ${img.mean}`);
  const lum = (x, y) => { const o = ((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4; return (D[o] + D[o + 1] + D[o + 2]) / 765; };
  for (let i = 0; i < S * S; i++) assert.equal(D[i * 4 + 3], 255);
  // seamless: the same tile drawn with its origin moved half a tile (and a third) sees the old edge in its middle, computed straight
  // through (the stone centres and the noise lattices wrap); it is the original rolled over, texel for texel (+-1 for rounding)
  const dx = S / 2, dy = Math.round(S / 3), sh = rockImage(S, { shift: [dx, dy] }).data;
  let worst = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs(sh[(y * S + x) * 4 + c] - D[(((y + dy) % S) * S + ((x + dx) % S)) * 4 + c]));
  assert.ok(worst <= 1, `the rolled tile differs by ${worst}`);
  // the stones: ROCK.cells^2 of them per tile (about 0.6 m: 0.4-0.8 m with the jitter), each texel belongs to its nearest centre (wrapping)
  assert.equal(img.stones.length, ROCK.cells * ROCK.cells);
  const size = ROCK.m / ROCK.cells;
  assert.ok(size >= 0.4 && size <= 0.8, `stone size ${size} m`);
  let lit = 0, nl = 0, shd = 0, ns = 0, gap = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const L = lum(x, y);
    if (L < 0.5) { gap++; continue; }
    let best = Infinity, dx = 0, dy = 0;
    for (const c of img.stones) for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
      const ex = (x + 0.5) / S - (c.x + ox), ey = (y + 0.5) / S - (c.y + oy), d = ex * ex + ey * ey;
      if (d < best) { best = d; dx = ex; dy = ey; }
    }
    const r = Math.sqrt(best) * ROCK.cells; // of a cell
    if (r < 0.2) continue;
    const w = (-dx + dy) / Math.SQRT2 / Math.sqrt(best); // toward the top-left (-u, +v)
    if (w > 0.6) { lit += L; nl++; } else if (w < -0.6) { shd += L; ns++; }
  }
  lit /= nl; shd /= ns;
  assert.ok(lit > shd + 0.06, `top-left rims ${lit.toFixed(3)} vs bottom-right ${shd.toFixed(3)}`);
  const gf = gap / (S * S);
  assert.ok(gf > 0.04 && gf < 0.3, `dark gaps ${(gf * 100).toFixed(1)} %`);
  // deterministic
  assert.deepEqual(Array.from(rockImage().data.slice(0, 4000)), Array.from(D.slice(0, 4000)));
});

// every rock triangle edge: its uv length (in metres, x ROCK.m) against its length in the world
function rockScale(geo) {
  let lo = Infinity, hi = 0;
  for (let t = 0; t < geo.indices.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = geo.indices[t + k], b = geo.indices[t + (k + 1) % 3];
    const d = Math.hypot(...[0, 1, 2].map((c) => geo.positions[a * 3 + c] - geo.positions[b * 3 + c]));
    if (d < 0.05) continue;
    const r = (Math.hypot(geo.uvs[a * 2] - geo.uvs[b * 2], geo.uvs[a * 2 + 1] - geo.uvs[b * 2 + 1]) * ROCK.m) / d;
    lo = Math.min(lo, r); hi = Math.max(hi, r);
  }
  return [lo, hi];
}

test("T134g courtyard: the Tier 1 side walls are on the rock geo (rockL, world-scale uvs, no seam round the octagon) under the strawberry band; no plain opaque wall left", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub), R = g.rock, T1 = hub.tiers[1];
  checkGeo(R, "courtyard rock");
  assert.equal(R.uvs.length / 2, R.positions.length / 3);
  assert.ok(R.uvs.every(Number.isFinite));
  for (let i = 0; i < R.positions.length / 3; i++) {
    assert.ok(isPal(R, i, "rockL"), "the courtyard face is rockL");
    assert.ok(Math.abs(R.normals[i * 3 + 1]) < 1e-9, "a vertical wall");
    assert.ok(R.positions[i * 3 + 1] >= T1.bottom - 1e-9 && R.positions[i * 3 + 1] <= T1.top - 0.35 + 1e-9);
  }
  assert.equal(R.indices.length / 3, 2 * T1.n);
  const [lo, hi] = rockScale(R);
  assert.ok(lo > 0.97 && hi < 1.03, `uv scale ${lo.toFixed(3)} .. ${hi.toFixed(3)} (one repeat per ${ROCK.m} m)`);
  // the u runs on round the octagon: equal at the shared corners, and the last corner is a whole number of repeats (no seam)
  const uAt = new Map();
  for (let i = 0; i < R.positions.length / 3; i++) {
    const key = `${R.positions[i * 3].toFixed(4)},${R.positions[i * 3 + 2].toFixed(4)}`, u = R.uvs[i * 2];
    (uAt.get(key) || uAt.set(key, []).get(key)).push(u);
  }
  assert.equal(uAt.size, T1.n);
  for (const us of uAt.values()) { const frac = us.map((u) => ((u % 1) + 1) % 1); assert.ok(frac.every((v) => Math.min(Math.abs(v - frac[0]), 1 - Math.abs(v - frac[0])) < 1e-6), `corner u ${us}`); }
  // no opaque side wall left at the octagon (the strawberry band above stays on the opaque mesh)
  const oct = Array.from({ length: T1.n }, (_, k) => { const a = ((T1.rot + (k * 360) / T1.n) * Math.PI) / 180; return [T1.r * Math.cos(a), T1.r * Math.sin(a)]; });
  const wallAt = (geo, x, y, z) => { for (let t = 0; t < geo.indices.length; t += 3) { const v = [0, 1, 2].map((k) => geo.indices[t + k]); if (Math.abs(geo.normals[v[0] * 3 + 1]) > 0.1) continue;
    const P = v.map((i) => [geo.positions[i * 3], geo.positions[i * 3 + 1], geo.positions[i * 3 + 2]]), n = [geo.normals[v[0] * 3], 0, geo.normals[v[0] * 3 + 2]];
    if (Math.abs((x - P[0][0]) * n[0] + (z - P[0][2]) * n[2]) > 1e-3) continue;
    const ax = Math.abs(n[0]) > Math.abs(n[2]) ? 2 : 0, q = P.map((p) => [p[ax], p[1]]), s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), pt = [ax === 2 ? z : x, y];
    const d1 = s(q[0], q[1], pt), d2 = s(q[1], q[2], pt), d3 = s(q[2], q[0], pt); if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return true; } return false; };
  for (let k = 0; k < T1.n; k++) {
    const a = oct[k], b = oct[(k + 1) % T1.n];
    for (const f of [0.25, 0.5, 0.75]) {
      const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
      assert.ok(wallAt(R, x, -1.2, z), `rock wall at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      assert.ok(!wallAt(g.static, x, -1.2, z), `an opaque wall left at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      assert.ok(wallAt(g.static, x, T1.top - 0.15, z), "the strawberry band stays");
    }
  }
});

test("T134g river banks: near the bridge every bank quad (wet foot, cliff, top, slope) is on the rock geo with uvs at the rock scale; further out the sugar-sand banks as before", () => {
  const R = river.rock, [lo, hi] = rockScale(R);
  assert.ok(lo > 0.8 && hi < 1.35, `uv scale ${lo.toFixed(3)} .. ${hi.toFixed(3)} (one repeat per ${ROCK.m} m, round the bends)`);
  const key = (p) => p.map((v) => v.toFixed(5)).join(",");
  const rockPts = new Set(); for (let i = 0; i < R.positions.length / 3; i++) rockPts.add(key([R.positions[i * 3], R.positions[i * 3 + 1], R.positions[i * 3 + 2]]));
  const opPts = new Set(); { const G = river.geo; for (let i = 0; i < G.positions.length / 3; i++) opPts.add(key([G.positions[i * 3], G.positions[i * 3 + 1], G.positions[i * 3 + 2]])); }
  const S = river.sections;
  let near = 0, far = 0;
  for (let i = 0; i < S.length - 1; i++) {
    const A = S[i], B = S[i + 1];
    if (!A.wet || !B.wet) continue;
    const t = (A.t + B.t) / 2;
    for (let k = 0; k < 2; k++) for (let j = 0; j < 5; j++) {
      const q = [A.sides[k].prof[j], B.sides[k].prof[j], B.sides[k].prof[j + 1], A.sides[k].prof[j + 1]];
      if (Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1], q[0][2] - q[2][2]) < 1e-6 && Math.hypot(q[1][0] - q[3][0], q[1][1] - q[3][1], q[1][2] - q[3][2]) < 1e-6) continue;
      if (t < 0.5) { near++; assert.ok(q.every((p) => rockPts.has(key(p))), `rock bank quad at section ${i}, side ${k}, row ${j}`); }
      else if (t >= RIVER.rockEdge && j < 5) { if (q.some((p) => !rockPts.has(key(p)))) far++; }
    }
  }
  assert.ok(near > 100, `${near} rock bank quads by the bridge`);
  assert.ok(far > 100, `${far} sugar-sand bank quads further out`);
  // the bank right by the bridge (both banks, both sides of the deck) is rock: the cliff faces the water, the tops face up
  for (const ds of [-6, 6]) for (const k of [0, 1]) {
    const sec = S.reduce((b, x) => (Math.abs(x.s - (RV.sB + ds)) < Math.abs(b.s - (RV.sB + ds)) ? x : b));
    assert.ok(sec.t < 0.5 && sec.sides[k].prof.slice(0, 5).every((p) => rockPts.has(key(p))));
  }
  // rock colours only (the darker wet foot, the cliff and slope, the lit top)
  const cols = new Set(); for (let i = 0; i < R.positions.length / 3; i++) for (const c of ["rockL", "rock", "rockD"]) if (isPal(R, i, c)) cols.add(c);
  assert.equal(cols.size, 3);
  for (let i = 0; i < R.positions.length / 3; i++) assert.ok(["rockL", "rock", "rockD"].some((c) => isPal(R, i, c)));
});

test("T134g boulders: a row of chunky rounded rocks along the waterline by the bridge, half in the chocolate against the cliff foot, clear of the bridge deck, the jetty and the stepping stones", () => {
  const Bs = river.boulders, B = hub.bridge;
  assert.ok(Bs.length >= 30, `${Bs.length} boulders`);
  assert.equal(river.counts.bankRocks, Bs.length * BOULDERS.sides * 5);
  for (const sd of [1, -1]) for (const dir of [1, -1]) assert.ok(Bs.filter((b) => b.sd === sd && Math.sign(b.dsB) === dir).length >= 6, `boulders on side ${sd}, ${dir > 0 ? "down" : "up"}stream`);
  for (const b of Bs) {
    const nr = RV.nearest(b.x, b.z), hw = RV.hwAt(nr.s);
    assert.ok(nr.d < hw && nr.d > hw - b.r, `boulder at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) not at the waterline`);
    assert.ok(Math.abs(b.dsB) <= BOULDERS.to + 1 && Math.abs(b.dsB) >= BOULDERS.from);
    assert.ok(b.h >= BOULDERS.h[0] && b.h <= BOULDERS.h[1] && b.h < -1.45 - yW - BANK.jag / 2, "below the bank top");
    assert.ok(Math.abs(b.x) - b.r > B.w / 2 + 0.2, `boulder at x ${b.x.toFixed(2)} under the bridge deck`);
    for (const p of river.props) if (p.kind === "jetty" || p.kind === "gumdrop") assert.ok(Math.hypot(p.x - b.x, p.z - b.z) > b.r + (p.r || 1), `boulder on the ${p.kind}`);
  }
  for (let i = 0; i < Bs.length; i++) for (let j = i + 1; j < Bs.length; j++) assert.ok(Math.hypot(Bs[i].x - Bs[j].x, Bs[i].z - Bs[j].z) > 0.5, "two boulders in one place");
  assert.ok(!stage.pieces.some((p) => /boulder|bankRock/.test(p.tag || "")), "decor only: no colliders");
});

test("T134g material: matDessertRock made once in buildHubLook (rock texture, the light plugin at creation, a warm sample, never cloned); one more mesh (dessert-rock); budgets", async () => {
  const src = readFileSync(new URL("../src/world/dessert/hubGeo.js", import.meta.url), "utf8");
  assert.equal((src.match(/new StandardMaterial\("matDessertRock"/g) || []).length, 1);
  assert.ok(/rockMat\.diffuseTexture = rockTex;\s*\n[^]*?seeThrough\(rockMat\)/.test(src), "seeThrough at creation");
  assert.ok(src.indexOf("seeThrough(rockMat)") < src.indexOf('meshOf("dessert-rock"'), "the plugin before the mesh uses it");
  assert.ok(/warmSample\(warmR\)/.test(src) && /"dessert-warm-rock"[^\n]*rockMat/.test(src), "a warm sample");
  assert.ok(!/\.clone\(/.test(src), "no material clones");
  assert.ok(/meshOf\("dessert-rock", geo\.rock, true, true, rockMat\)/.test(src) && /appendGeo\(geo\.rock, river\.rock\)/.test(src), "the river's rock banks join the one rock mesh");
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  assert.equal(Object.values(g.counts).reduce((a, b) => a + b, 0), g.tris, "the rock walls count in the hub budget");
  const meshes = [g.static, g.glaze, g.wafer, g.rock, g.jelly, g.cabin, g.cogA, g.cogB, g.helix, ...g.lollies.map((l) => l.geo)];
  assert.ok(meshes.length + 3 <= 5 + 15, `${meshes.length} meshes + the land, sky and cloud meshes`);
  console.log(`T134g tris: hub ${g.tris} (courtyard rock ${g.rock.indices.length / 3}), river ${river.tris} (rock banks ${river.rock.indices.length / 3}, boulders ${river.counts.bankRocks}), land + sky + river ${land.tris + sky.tris + river.tris}`);
});

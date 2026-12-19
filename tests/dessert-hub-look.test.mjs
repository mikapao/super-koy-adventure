// T134: the Dessert Town hub look (src/world/dessert/kit.js, hubDecor.js, hubGeo.js; the props in hubPlan.js / public/stages/candy.json).
// The kit's 10 base meshes (flat normals, no NaN, palette colours only), the dressing (floor bits on their floors and off every collider
// footprint, the plaza props clear of the gates / pedestals / drum / slide / stairs / bridge), the loops (lollipops, lamps, the glaze
// texture) and the budget (hub <= 30,000 tris, at most 15 more meshes than T133b's 5).
// Run: node --test tests/dessert-hub-look.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, polyEdgeDist } from "../src/world/dessert/hubPlan.js";
import { KIT, PALETTE, PALETTE_HEX, newGeo, col } from "../src/world/dessert/kit.js";
import { hubDecor, glazeImage, GLAZE, LAMPS } from "../src/world/dessert/hubDecor.js";
import { createWorld } from "../src/world/collision.js";
import { rectPoly, pointPolyDist } from "../src/world/area.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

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
  const mine = stage.pieces.filter((p) => p.tag === "fountain" || p.tag === "lollipop");
  assert.equal(mine.length, 2 + P.trees.length);
  const others = stage.pieces.filter((p) => ["gate-pillar", "pedestal", "drum", "macaron-step", "slide-runout", "slide-trough", "plaza-step", "threshold", "arch-post", "bridge", "bridge-guard"].includes(p.tag));
  const foot = (p) => p.type === "disc" ? null : p.type === "obox" ? rectPoly(p) : (() => { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z; return rectPoly({ x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2, w: p.w, d: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz) }); })();
  for (const m of mine) {
    for (const o of others) {
      if (o.type !== "ramp" && o.y - o.h / 2 > 3) continue; // Tier 2 / 3 things
      const d = o.type === "disc" ? Math.hypot(m.x - o.x, m.z - o.z) - o.r - m.r : pointPolyDist([m.x, m.z], foot(o)) - m.r;
      assert.ok(d >= 1, `${m.tag} at (${m.x.toFixed(1)}, ${m.z.toFixed(1)}) is ${d.toFixed(2)} m from ${o.tag}`);
    }
    for (const gt of hub.gates.filter((q) => q.tier === 1)) assert.ok(Math.hypot(m.x - gt.x, m.z - gt.z) - m.r >= 2.3, `${m.tag} near gate ${gt.id}`);
    // the slide chute (overhead) and its end: horizontally clear by >= 1 m
    const S = hub.slide;
    for (let b = S.b0; b <= S.b1 + S.runout; b += 1) {
      const c = { x: S.r * Math.cos((b * Math.PI) / 180), z: S.r * Math.sin((b * Math.PI) / 180) };
      assert.ok(Math.hypot(m.x - c.x, m.z - c.z) - m.r - S.w / 2 - 0.15 >= 1, `${m.tag} under the slide chute at bearing ${b}`);
    }
    // the bridge / arch corridor
    const B = hub.bridge;
    assert.ok(Math.abs(m.x) - m.r - (B.w / 2 + 0.25) >= 1 || m.z - m.r > -27, `${m.tag} in the bridge corridor`);
  }
  // the fountain is the plaza centrepiece on the Tier 1 walkway (between the slide and the rim)
  const F = P.fountain, rF = Math.hypot(F.x, F.z);
  assert.ok(F.basinR >= 1.5 && F.basinR <= 3 && rF - F.basinR > 22.2 && polyEdgeDist(hub.tiers[1], F.x, F.z) < -F.basinR);
  // spawns stay clear of the new colliders
  for (const [n, s] of Object.entries(stage.spawns)) for (const m of mine) assert.ok(Math.hypot(m.x - s.x, m.z - s.z) - m.r > 1, `spawn ${n}`);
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
  const meshes = [g.static, g.glaze, g.jelly, g.cabin, g.cogA, g.cogB, g.helix, ...g.lollies.map((l) => l.geo)];
  assert.ok(meshes.length <= 5 + 15, `${meshes.length} meshes`);
  assert.ok(g.counts.lift <= 1500 && g.counts.lift + g.counts.slide <= 3000);
  assert.equal(g.glaze.uvs.length / 2, g.glaze.positions.length / 3);
  console.log(`hub triangles ${g.tris} in ${meshes.length} meshes: ${JSON.stringify(g.counts)}`);
});

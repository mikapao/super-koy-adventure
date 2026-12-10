// T88: the village props, arches and ground paths (src/world/village/propsGeo.js, pure) and their layout in public/stages/village.json.
// Run: node --test tests/village-props.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArea, rectPoly, pointPolyDist } from "../src/world/area.js";
import { areaGlowPools } from "../src/world/village/glow.js";
import { areaPropsGeometry, areaPaths, PLAZA_RING, propsGeometry, newAcc, addLamp, addBarrel, addBench, addFirewood, addSnowman, addSignpost, addWell, addHearth, addBridgeArch, addGateArch, trisOf } from "../src/world/village/propsGeo.js";
import { treeGeometry } from "../src/world/village/treeGeo.js";
import { areaPropsWithCave, caveGeometry, MOUTH } from "../src/world/village/caveGeo.js"; // T107

const json = JSON.parse(readFileSync(new URL("../public/stages/village.json", import.meta.url), "utf8"));
const area = assembleArea(json);
const geo = areaPropsGeometry(area);

function validBuf(b) {
  assert.ok(b.indices.length % 3 === 0);
  assert.equal(b.positions.length, b.normals.length);
  assert.equal(b.positions.length / 3 * 4, b.colors.length);
  for (const i of b.indices) assert.ok(i >= 0 && i < b.positions.length / 3);
  for (const v of b.positions) assert.ok(Number.isFinite(v));
  for (const v of b.normals) assert.ok(Number.isFinite(v));
}
const one = (fn, ...a) => { const acc = newAcc(); fn(acc, { x: 0, z: 0, yaw: 0 }, ...a); return trisOf(acc); };

test("each prop is small: well, hearth, lamp, barrel, bench, firewood, snowman, signpost, arches stay within their triangle budgets", () => {
  const budget = [[addWell, 700], [addHearth, 600], [addLamp, 120], [addBarrel, 150], [addBench, 100], [addFirewood, 200], [addSnowman, 350], [(a, at) => addSignpost(a, at, [{ toX: 0, toZ: 9 }, { toX: 3, toZ: 20 }]), 160], [addBridgeArch, 450], [addGateArch, 450]];
  for (const [fn, max] of budget) { const t = one(fn); assert.ok(t > 20 && t <= max, `${fn.name} ${t} tris (max ${max})`); }
});

test("props: valid buffers in the three shared material groups, all props placed, deterministic", () => {
  for (const k of ["opaque", "snow", "emissive"]) validBuf(geo.props[k]);
  validBuf(geo.paths.snow);
  assert.ok(geo.props.emissive.indices.length > 0, "lanterns and embers glow");
  const again = areaPropsGeometry(area);
  assert.deepEqual(again.props.opaque.positions, geo.props.opaque.positions);
  assert.deepEqual(again.paths.snow.positions, geo.paths.snow.positions);
  for (const k of ["well", "hearth", "bridgeArch", "gateArch", "signpost", "lamp", "barrel", "bench", "firewood", "snowman"]) assert.ok(geo.props.counts[k] > 0, k);
  const lamps = json.area.props.filter((p) => p.type === "lamp").length;
  assert.ok(lamps >= 6 && lamps <= 8, `${lamps} lamps`);
  assert.ok(json.area.props.filter((p) => p.type === "snowman").length >= 2);
});

test("budget: props + paths about 5,500 triangles (max 8,000), the whole village scene stays under 74,000", () => {
  assert.ok(geo.props.tris >= 2500 && geo.props.tris <= 6500, `props ${geo.props.tris}`);
  assert.ok(geo.paths.tris <= 1600, `paths ${geo.paths.tris}`);
  assert.ok(geo.tris <= 8000, `total ${geo.tris}`);
});

test("lamps, signpost and snowmen have small colliders; the walkway clearance (3 m) to buildings and plaza props holds", () => {
  const small = area.props.filter((p) => p.small);
  const count = json.area.props.filter((p) => ["lamp", "signpost", "snowman", "handcart"].includes(p.type)).length;
  assert.equal(small.length, count);
  const colliders = area.pieces.filter((p) => ["lamp", "signpost", "snowman", "handcart"].includes(p.tag));
  assert.equal(colliders.length, count);
  for (const c of colliders) assert.ok(c.r >= 0.25 && c.r <= 0.9, `${c.tag} radius ${c.r}`);
  const solids = [...area.buildings.map((b) => b.poly), ...area.pieces.filter((p) => p.tag === "step").map(rectPoly)];
  for (const p of small) {
    for (const poly of solids) {
      let best = Infinity;
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p.circle.x - a[0]) * dx + (p.circle.z - a[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(p.circle.x - a[0] - dx * u, p.circle.z - a[1] - dz * u)); }
      assert.ok(best - p.circle.r >= 3.0 - 1e-6 && pointPolyDist([p.circle.x, p.circle.z], poly) > 0, `${p.id} ${best - p.circle.r}`);
    }
    for (const n of area.npcSpots) assert.ok(Math.hypot(p.circle.x - n.x, p.circle.z - n.z) - p.circle.r >= 1.5, `${p.id} blocks ${n.id}`);
    assert.ok(Math.hypot(p.circle.x, p.circle.z) <= 30, `${p.id} sits at the edge`);
  }
});

test("clearance check rejects a lamp placed beside a house or on the elder's spot", () => {
  const bad = structuredClone(json);
  const h = area.buildings.find((b) => b.id === "c");
  bad.area.props = [{ type: "lamp", x: h.x + 3.2, z: h.z + 3.2 }];
  assert.throws(() => assembleArea(bad), /lamp0/);
  const elder = structuredClone(json);
  elder.area.props = [{ type: "lamp", x: 0, z: -1.5 }];
  assert.throws(() => assembleArea(elder), /lamp0/);
});

test("the bridge arch: its two posts are solid and stand outside the 4 m deck; the north gate keeps its collision boxes", () => {
  const posts = area.pieces.filter((p) => p.tag === "arch-post");
  assert.equal(posts.length, 2);
  for (const p of posts) { assert.ok(Math.abs(p.x) - p.w / 2 > 2.15, `post at ${p.x} blocks the deck (rails at 2.0..2.3)`); assert.ok(Math.hypot(p.x, p.z) < 32); }
  assert.ok(area.pieces.filter((p) => String(p.tag).startsWith("gate")).length >= 4);
});

test("paths: ring + bridge + hall + gate + one stoop path per house; inside the village, free ends not through buildings", () => {
  const paths = areaPaths(area);
  const names = paths.map((p) => p.name);
  for (const n of ["ring", "bridge", "hall", "gate"]) assert.ok(names.includes(n), n);
  assert.equal(names.filter((n) => n.startsWith("stoop")).length, 5);
  for (const p of paths) for (const [x, z] of p.pts) assert.ok(Math.hypot(x, z) <= 32, `${p.name} leaves the village at ${x},${z}`);
  const hall = area.buildings.find((b) => b.kind === "hall");
  const houses = area.buildings.filter((b) => b.kind === "house");
  // path centre lines stay off the building footprints (the polygons), except at the doors
  for (const p of paths) for (const [x, z] of p.pts) for (const b of [hall, ...houses]) assert.ok(pointPolyDist([x, z], b.poly) > 0 || Math.hypot(x - b.door.x, z - b.door.z) < 2.5, `${p.name} runs through ${b.id} at ${x.toFixed(1)},${z.toFixed(1)}`);
  // each stoop path starts at its door
  houses.forEach((b, i) => { const q = paths.find((p) => p.name === `stoop${i}`); assert.ok(Math.hypot(q.pts[0][0] - b.door.x, q.pts[0][1] - b.door.z) < 0.01); });
  assert.ok(PLAZA_RING.r > 5);
});

test("paths: widths about 2.5 m, vertex colours blend from snow at the edge to #9E958E in the middle, just above the ground", () => {
  const g = geo.paths.snow;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < g.positions.length; i += 3) { minY = Math.min(minY, g.positions[i]); maxY = Math.max(maxY, g.positions[i]); }
  assert.ok(minY >= 0.02 && maxY <= 0.12, `y ${minY}..${maxY}`);
  let dark = 0, light = 0; // T91: dusk snow (blue ~0.78) vs trodden earth (blue ~0.5)
  for (let i = 0; i < g.colors.length; i += 4) { if (g.colors[i + 2] < 0.6) dark++; if (g.colors[i + 2] > 0.7) light++; }
  assert.ok(dark > 100 && light > 100, `dark ${dark} light ${light}`);
  const p = propsGeometry({ list: [{ type: "bench", x: 1, z: 2, yaw: 1 }, { type: "nothing", x: 0, z: 0 }] });
  assert.ok(p.tris > 0 && Object.keys(p.counts).join() === "bench");
  assert.ok(treeGeometry().tris > 0);
});

test("budget: the whole village (terrain, trees, palisade, props) stays under 74,000 triangles (T97: raised from 65,000 for 12 villagers)", async () => {
  const { terrainGeometry, cliffGeometry, mountainGeometry, skyGeometry, riverGeometry } = await import("../src/world/village/terrainGeo.js");
  const { allPinesGeometry } = await import("../src/world/village/treeGeo.js");
  const { palisadeGeometry } = await import("../src/world/village/palisadeGeo.js");
  const { hallGeometry } = await import("../src/world/village/hallGeo.js");
  const { houseGeometry } = await import("../src/world/village/houseGeo.js");
  const pal = palisadeGeometry({ R: 32, bridgeAngle: area.areaBounds.angle, gateAngle: area.areaBounds.gateAngle });
  const houses = area.buildings.filter((b) => b.kind === "house").reduce((n, b) => n + houseGeometry({ variant: b.id, w: b.w, d: b.d }).tris, 0);
  const total = terrainGeometry({ pools: areaGlowPools(area) }).tris + cliffGeometry().tris + mountainGeometry().tris + skyGeometry().tris + riverGeometry().tris
    + allPinesGeometry({ bridgeAngle: area.areaBounds.angle, gateAngle: area.areaBounds.gateAngle }).tris + pal.tris + hallGeometry().tris + houses + areaPropsWithCave(area).tris; // T107: props + the cave and its path
  assert.ok(total <= 74000, `village ${total} tris`);
});

// ---- T107: the cave and the way to it ----
test("cave: valid buffers merged into the shared groups, a small budget, dark mouth 3.5 x 3.6 m, no extra mesh groups", () => {
  const cave = caveGeometry(area), merged = areaPropsWithCave(area);
  for (const k of ["opaque", "snow", "emissive", "wood"]) validBuf(cave.acc[k]);
  validBuf(cave.path.snow);
  assert.ok(cave.tris > 300 && cave.tris <= 1000, `cave ${cave.tris} tris`);
  assert.equal(merged.tris, geo.tris + cave.tris);
  const xs = MOUTH.map((p) => p[0]), ys = MOUTH.map((p) => p[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) >= 3.4 && Math.max(...xs) - Math.min(...xs) <= 3.7);
  assert.ok(Math.max(...ys) >= 3.5 && Math.max(...ys) <= 3.7);
  assert.deepEqual(Object.keys(merged.props).filter((k) => ["opaque", "snow", "emissive", "wood"].includes(k)).sort(), ["emissive", "opaque", "snow", "wood"]);
  assert.deepEqual(caveGeometry(area).acc.opaque.positions, cave.acc.opaque.positions, "deterministic");
});
test("cave: no boulder or pine stands on the 3 m path (centre line x = 0, from the gate to the mouth)", async () => {
  const cave = caveGeometry(area), { pinePlacements } = await import("../src/world/village/treeGeo.js");
  for (const b of cave.items.boulders) assert.ok(Math.abs(b.x) - b.r * 1.25 >= 1.6, `boulder at ${b.x.toFixed(1)},${b.z.toFixed(1)} r ${b.r}`);
  for (const p of pinePlacements()) if (p.z > 33 && Math.abs(p.x) < 14 && p.z < 70) assert.ok(Math.abs(p.x) >= 7.4, `pine at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  const lowest = Math.min(...cave.path.snow.positions.filter((_, i) => i % 3 === 1));
  assert.ok(lowest > 0 && Math.max(...cave.path.snow.positions.filter((_, i) => i % 3 === 0).map(Math.abs)) <= 1.9, "the path ribbon is 3 m wide, just above the level ground");
});
test("terrain: level along the way to the cave (z 34..70, |x| <= 7) and unchanged beside the village", async () => {
  const { terrainHeight } = await import("../src/world/village/terrainGeo.js");
  for (let z = 30; z <= 70; z += 2) for (let x = -7; x <= 7; x += 1.75) assert.ok(Math.abs(terrainHeight(x, z)) < 0.02, `height at ${x},${z}: ${terrainHeight(x, z)}`);
  assert.ok(terrainHeight(40, 40) > 0.3, "the hills are still there");
});

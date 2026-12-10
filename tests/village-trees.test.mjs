// T87: snow pines and the perimeter palisade (src/world/village/treeGeo.js, palisadeGeo.js, pure). Run: node --test tests/village-trees.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { treeGeometry, pinePlacements, allPinesGeometry } from "../src/world/village/treeGeo.js";
import { palisadeGeometry, GAP } from "../src/world/village/palisadeGeo.js";
import { riverZ, riverHalf, terrainHeight } from "../src/world/village/terrainGeo.js";

const bufOk = (g) => {
  assert.equal(g.positions.length, g.normals.length);
  assert.equal(g.positions.length / 3 * 4, g.colors.length);
  assert.ok(g.indices.every((i) => i >= 0 && i < g.positions.length / 3));
  assert.ok(g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite));
};
const angDist = (a, b) => Math.abs((((a - b) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);

test("tree: about 100..200 triangles, valid buffers, a few metres tall", () => {
  const t = treeGeometry();
  assert.ok(t.tris >= 100 && t.tris <= 200, `tris ${t.tris}`);
  bufOk(t.opaque); bufOk(t.snow);
  assert.ok(t.snow.indices.length > 0 && t.opaque.indices.length > 0);
  const maxY = Math.max(...t.opaque.positions.filter((_, i) => i % 3 === 1));
  assert.ok(maxY > 3.5 && maxY < 5.5, `height ${maxY}`);
});

test("pines: 18..22 on the wall (r 32.5..34) and 45..55 outside (r 38..85); deterministic", () => {
  const a = pinePlacements(), b = pinePlacements();
  assert.deepEqual(a, b);
  const per = a.filter((p) => p.ring === "perimeter"), out = a.filter((p) => p.ring === "outer");
  assert.ok(per.length >= 18 && per.length <= 22, `perimeter ${per.length}`);
  assert.ok(out.length >= 45 && out.length <= 55, `outer ${out.length}`);
  for (const p of per) { const r = Math.hypot(p.x, p.z); assert.ok(r >= 32.5 && r <= 34, `r ${r}`); }
  for (const p of out) { const r = Math.hypot(p.x, p.z); assert.ok(r >= 38 && r <= 85, `r ${r}`); }
});

test("pines: never inside r 32, not in the river, the bridge approach or in front of the gate; seated on the terrain", () => {
  for (const p of pinePlacements()) {
    const r = Math.hypot(p.x, p.z), ang = Math.atan2(p.x, p.z);
    assert.ok(r >= 32.5);
    assert.ok(angDist(ang, Math.PI) > 0.12 && !(p.z < -26 && Math.abs(p.x) < 10), "bridge gap");
    assert.ok(angDist(ang, 0) > 0.28 || r >= 60, "gate gap");
    assert.ok(Math.abs(p.z - riverZ(p.x)) > riverHalf(p.x) + 3, "river");
    assert.ok(Math.abs(p.y - (terrainHeight(p.x, p.z) - 0.1)) < 1e-9);
  }
});

test("pines: all merged, two buffers, about 12k triangles or less", () => {
  const all = allPinesGeometry();
  bufOk(all.opaque); bufOk(all.snow);
  assert.equal(all.tris, (all.opaque.indices.length + all.snow.indices.length) / 3);
  assert.ok(all.tris <= 15000, `pine tris ${all.tris}`);
  assert.ok(all.count >= 63 && all.count <= 77);
});

test("palisade: pointed stakes 1.8..2.4 m, open at the bridge and the gate, stays outside r 30, valid buffers", () => {
  const p = palisadeGeometry({ R: 32, bridgeAngle: Math.PI, gateAngle: 0 });
  bufOk(p.opaque); bufOk(p.snow);
  assert.ok(p.stakes > 300 && p.stones > 10 && p.drifts > 40, JSON.stringify([p.stakes, p.stones, p.drifts]));
  const ys = p.opaque.positions.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) <= 2.4 + 0.2, `tallest ${Math.max(...ys)}`); // a 2.4 m stake leans up to 3 degrees
  assert.ok(Math.max(...ys) >= 1.8);
  assert.ok(Math.max(...p.snow.positions.filter((_, i) => i % 3 === 1)) <= 0.95);
  for (const g of [p.opaque, p.snow]) for (let i = 0; i < g.positions.length; i += 3) {
    const x = g.positions[i], z = g.positions[i + 2], r = Math.hypot(x, z);
    assert.ok(r > 30, `r ${r}`);
    const a = Math.atan2(x, z);
    assert.ok(angDist(a, Math.PI) > GAP - 0.03 && angDist(a, 0) > GAP - 0.03, "gap");
  }
});

test("budget: palisade + pines stay well inside the 55,000 triangle village budget", () => {
  const p = palisadeGeometry(), all = allPinesGeometry();
  assert.ok(p.tris + all.tris <= 24000, `${p.tris} + ${all.tris}`);
});

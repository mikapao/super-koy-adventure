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

test("tree (T92): lean 6-sided, 70..130 triangles, valid buffers, a few metres tall", () => {
  const t = treeGeometry();
  assert.ok(t.tris >= 70 && t.tris <= 130, `tris ${t.tris}`);
  bufOk(t.opaque); bufOk(t.snow);
  assert.ok(t.snow.indices.length > 0 && t.opaque.indices.length > 0);
  const maxY = Math.max(...t.opaque.positions.filter((_, i) => i % 3 === 1));
  assert.ok(maxY > 3.5 && maxY < 5.5, `height ${maxY}`);
});

test("pines (T96): huggers 28..32 at r 32.6..34.4, mid woods 16..20 at r 36..75, hillside 6..10 at r 75..105 (T96: thinned for the villagers); deterministic; about 55 without the clearing ring (see bridge.test.mjs)", () => {
  const a = pinePlacements(), b = pinePlacements();
  assert.deepEqual(a, b);
  const per = a.filter((p) => p.ring === "perimeter"), mid = a.filter((p) => p.ring === "mid"), hill = a.filter((p) => p.ring === "hill");
  assert.ok(per.length >= 28 && per.length <= 32, `perimeter ${per.length}`);
  assert.ok(mid.length >= 8 && mid.length <= 20, `mid ${mid.length}`); // T107: 13 (thinned for the cave)
  assert.ok(hill.length >= 2 && hill.length <= 10, `hill ${hill.length}`); // T107: 2
  for (const p of per) { const r = Math.hypot(p.x, p.z); assert.ok(r >= 32.5 && r <= 34.5, `r ${r}`); }
  for (const p of mid) { const r = Math.hypot(p.x, p.z); assert.ok(r >= 36 && r <= 75, `r ${r}`); assert.ok(p.scale >= 0.85 && p.scale <= 1.35 + 1e-9); }
  for (const p of hill) { const r = Math.hypot(p.x, p.z); assert.ok(r >= 75 && r <= 105, `r ${r}`); }
});

test("pines: never inside r 32, not in the river channel, the bridge approach or the north gate; seated on the terrain", () => {
  const spots = pinePlacements();
  for (const p of spots) {
    const r = Math.hypot(p.x, p.z), ang = Math.atan2(p.x, p.z);
    assert.ok(r >= 32.5);
    const hug = p.ring === "perimeter";
    if (p.ring === "cave") { assert.ok(Math.abs(p.x) >= 7.4 && p.z > 36, "T107: the cave pines stand beside the way, 7 m+ from the path"); continue; }
    assert.ok(angDist(ang, Math.PI) > (hug ? 12 : 6.8) * Math.PI / 180 && !(p.z < -26 && Math.abs(p.x) < 10), "bridge gap");
    assert.ok(angDist(ang, 0) > (hug ? 10 : 16) * Math.PI / 180 || r >= 60, "gate gap");
    assert.ok(Math.abs(p.z - riverZ(p.x)) > Math.max(5.5, riverHalf(x0(p)) + 3), "river channel +-5.5 m");
    assert.ok(Math.abs(p.y - (terrainHeight(p.x, p.z) - 0.1)) < 1e-9);
  }
});
const x0 = (p) => p.x;

test("pines: all merged, two buffers, about 4k triangles (T96)", () => {
  const all = allPinesGeometry();
  bufOk(all.opaque); bufOk(all.snow);
  assert.equal(all.tris, (all.opaque.indices.length + all.snow.indices.length) / 3);
  assert.ok(all.tris <= 7000, `pine tris ${all.tris}`);
  assert.ok(all.count >= 48 && all.count <= 58, `count ${all.count}`); // T107: 30 + 13 + 2 + 6 cave pines
});

test("palisade: pointed stakes 1.8..2.4 m, open at the bridge and the gate, stays outside r 30, valid buffers", () => {
  const p = palisadeGeometry({ R: 32, bridgeAngle: Math.PI, gateAngle: 0 });
  bufOk(p.opaque); bufOk(p.snow); bufOk(p.wood); // T93: the stakes and rails are in p.wood
  assert.ok(p.stakes > 300 && p.stones > 10 && p.drifts > 40, JSON.stringify([p.stakes, p.stones, p.drifts]));
  const ys = p.wood.positions.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) <= 2.4 + 0.2, `tallest ${Math.max(...ys)}`); // a 2.4 m stake leans up to 3 degrees
  assert.ok(Math.max(...ys) >= 1.8);
  assert.ok(Math.max(...p.snow.positions.filter((_, i) => i % 3 === 1)) <= 0.95);
  for (const g of [p.opaque, p.snow, p.wood]) for (let i = 0; i < g.positions.length; i += 3) {
    const x = g.positions[i], z = g.positions[i + 2], r = Math.hypot(x, z);
    assert.ok(r > 30, `r ${r}`);
    const a = Math.atan2(x, z);
    assert.ok(angDist(a, Math.PI) > GAP - 0.03 && angDist(a, 0) > GAP - 0.03, "gap");
  }
});

test("budget: palisade + pines stay well inside the 74,000 triangle village budget", () => {
  const p = palisadeGeometry(), all = allPinesGeometry();
  assert.ok(p.tris + all.tris <= 24000, `${p.tris} + ${all.tris}`);
});

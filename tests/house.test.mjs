// T83: the alpine log cabin geometry (src/world/village/houseGeo.js, pure) for the variants a-e: triangle budget, bounding box,
// step heights, valid buffers, three-way material split, door facing +z, the stoop, the window glow, determinism.
// Run: node --test tests/house.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { houseGeometry, HOUSE_VARIANTS, FOUNDATION_H, STEP_RISE } from "../src/world/village/houseGeo.js";

const IDS = ["a", "b", "c", "d", "e"];
const parts = ["opaque", "snow", "emissive"];

test("triangle budget: <= 2,500 per house, every variant", () => {
  for (const v of IDS) {
    const g = houseGeometry({ variant: v });
    assert.ok(g.tris <= 2500, `${v}: ${g.tris} tris`);
    assert.equal(g.tris, parts.reduce((n, k) => n + g[k].indices.length / 3, 0));
    assert.ok(g.tris > 800, `${v}: suspiciously small (${g.tris})`);
  }
});

test("buffers: valid indices, unit normals, RGBA colours in 0..1, no NaN", () => {
  for (const v of IDS) {
    const g = houseGeometry({ variant: v });
    for (const k of parts) {
      const m = g[k], n = m.positions.length / 3;
      assert.ok(n > 0, `${v}.${k} is empty`);
      assert.equal(m.normals.length, m.positions.length);
      assert.equal(m.colors.length, n * 4);
      assert.equal(m.indices.length % 3, 0);
      for (const i of m.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n);
      for (const q of m.positions) assert.ok(Number.isFinite(q));
      for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-4);
      for (const c of m.colors) assert.ok(c >= 0 && c <= 1);
    }
  }
});

test("bounding box: bottom of the foundation at y = 0, centred on the origin, sizes inside the owner's spread, snow overhangs the walls", () => {
  for (const v of IDS) {
    const V = HOUSE_VARIANTS[v], g = houseGeometry({ variant: v });
    assert.ok(V.w >= 5.0 && V.w <= 6.2 && V.d >= 4.4 && V.d <= 5.4, `${v} size ${V.w} x ${V.d}`);
    const { min, max } = g.bounds;
    assert.ok(Math.abs(min[1]) < 1e-6, `${v}: bottom y ${min[1]}`);
    assert.ok(max[1] > 5 && max[1] < 7, `${v}: top y ${max[1]}`);
    // the body (without the woodpile on one side and the stoop on the front) is centred: the back and the +-x extents of the snow
    const snow = g.snow.positions;
    let sx0 = Infinity, sx1 = -Infinity, sz0 = Infinity, sz1 = -Infinity;
    for (let i = 0; i < snow.length; i += 3) { sx0 = Math.min(sx0, snow[i]); sx1 = Math.max(sx1, snow[i]); sz0 = Math.min(sz0, snow[i + 2]); sz1 = Math.max(sz1, snow[i + 2]); }
    assert.ok(sx0 < -V.w / 2 - 0.25 && sx1 > V.w / 2 + 0.25, `${v}: snow overhangs the gables`);
    assert.ok(sz0 < -V.d / 2 - 0.4 && sz1 > V.d / 2 + 0.4, `${v}: snow overhangs the eaves`);
    assert.ok(Math.abs(sx0 + sx1) < 0.4 && Math.abs(sz0 + sz1) < 0.4, `${v}: snow centred`);
    assert.ok(max[2] <= V.d / 2 + 1.5 && min[2] >= -V.d / 2 - 1.0, `${v}: z extent ${min[2]}..${max[2]}`);
  }
});

test("size options override the variant; roofH sets the pitch", () => {
  const a = houseGeometry({ variant: "a" });
  const big = houseGeometry({ variant: "a", w: 6.2, d: 5.4, roofH: 2.6 });
  assert.ok(big.bounds.max[0] > a.bounds.max[0] && big.bounds.max[2] > a.bounds.max[2]);
  assert.ok(big.bounds.max[1] > a.bounds.max[1]);
  assert.equal(big.size.w, 6.2);
});

test("steps: the stoop has two steps of <= 0.15 m (LEDGE), reaching the door sill at 0.30 m, below the 0.45 m foundation", () => {
  const g = houseGeometry({ variant: "a" });
  assert.deepEqual(g.steps, [STEP_RISE, STEP_RISE]);
  for (const s of g.steps) assert.ok(s <= 0.15 + 1e-9);
  assert.ok(FOUNDATION_H === 0.45);
  // the top faces in front of the door (z beyond the wall) sit at y = 0.15 and y = 0.30
  const o = g.opaque, d = HOUSE_VARIANTS.a.d;
  const ys = new Set();
  for (const vi of o.indices) {
    const i = vi * 3;
    if (o.normals[i + 1] > 0.99 && o.positions[i + 2] > d / 2 + 0.2 && o.positions[i + 2] < d / 2 + 1.0 && Math.abs(o.positions[i]) < 1.2 && o.positions[i + 1] < 0.4) ys.add(Math.round(o.positions[i + 1] * 100) / 100);
  }
  assert.deepEqual([...ys].sort(), [0.15, 0.3]);
});

test("door faces +z: a 1.05 m wide, 2.0 m tall door in the middle of the front, windows flank it; amber panes on the emissive part", () => {
  const g = houseGeometry({ variant: "a" }), d = HOUSE_VARIANTS.a.d;
  const e = g.emissive;
  let n = 0, minX = Infinity, maxX = -Infinity;
  const panes = { front: 0, back: 0, side: 0 };
  for (let i = 0; i < e.positions.length; i += 3) {
    const x = e.positions[i], z = e.positions[i + 2];
    if (z > d / 4) { panes.front++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); } else if (z < -d / 4) panes.back++; else panes.side++;
    n++;
    // amber to pale amber (#FFAE42 .. #FFE0A0)
    assert.ok(e.colors[(i / 3) * 4] > 0.95 && e.colors[(i / 3) * 4 + 1] > 0.6 && e.colors[(i / 3) * 4 + 2] < 0.7);
  }
  assert.ok(panes.front > 0 && panes.back > 0 && panes.side > 0, JSON.stringify(panes)); // front windows, back window, one side window
  assert.ok(minX < -1.5 && maxX > 1.5);
  // door slab: dark-brown planks at z ~ d/2 - 0.09 between x = -0.525 and 0.525, from y 0.30 to 2.30
  const o = g.opaque;
  let doorTop = 0, doorBottom = Infinity;
  for (let i = 0; i < o.positions.length; i += 3) {
    const x = o.positions[i], y = o.positions[i + 1], z = o.positions[i + 2];
    if (o.normals[i + 2] > 0.99 && Math.abs(z - (d / 2 - 0.5 * 0.1)) < 0.05 && Math.abs(x) < 0.53 && y > 0.25) { doorTop = Math.max(doorTop, y); doorBottom = Math.min(doorBottom, y); }
  }
  assert.ok(Math.abs(doorBottom - 0.3) < 0.02, `door bottom ${doorBottom}`);
  assert.ok(doorTop - doorBottom >= 1.95 && doorTop - doorBottom <= 2.3, `door height ${doorTop - doorBottom}`);
});

test("one side has a window and the other none; the chimney is on the back slope", () => {
  const g = houseGeometry({ variant: "a" }), V = HOUSE_VARIANTS.a;
  const e = g.emissive;
  const sides = { px: 0, nx: 0 };
  for (let i = 0; i < e.positions.length; i += 3) { const x = e.positions[i]; if (Math.abs(Math.abs(x) - V.w / 2) < 0.3) sides[x > 0 ? "px" : "nx"]++; }
  assert.ok((sides.px > 0) !== (sides.nx > 0), JSON.stringify(sides));
  // chimney: stone above the ridge on the back half, x off-centre
  const o = g.opaque; let top = -Infinity, cx = 0, cz = 0, k = 0;
  for (let i = 0; i < o.positions.length; i += 3) if (o.positions[i + 1] > 5.5) { top = Math.max(top, o.positions[i + 1]); cx += o.positions[i]; cz += o.positions[i + 2]; k++; }
  assert.ok(k > 0 && cz / k < -0.5 && Math.abs(cx / k) > 0.8, `chimney at ${cx / k}, ${cz / k}`);
});

test("variants differ (size, tint, chimney side) and the generator is deterministic", () => {
  const sums = IDS.map((v) => { const g = houseGeometry({ variant: v }); return `${g.size.w}x${g.size.d}`; });
  assert.equal(new Set(sums).size, 5);
  const chim = IDS.map((v) => HOUSE_VARIANTS[v].chimney);
  assert.ok(chim.includes(1) && chim.includes(-1));
  assert.equal(new Set(IDS.map((v) => HOUSE_VARIANTS[v].tint)).size, 3);
  const a = houseGeometry({ variant: "b" }), b = houseGeometry({ variant: "b" });
  assert.deepEqual(a.opaque.positions, b.opaque.positions);
  assert.deepEqual(a.snow.colors, b.snow.colors);
});

test("snow part is white / ice-blue; opaque part has stone, logs and rafters", () => {
  const g = houseGeometry({ variant: "a" });
  for (let i = 0; i < g.snow.colors.length; i += 4) assert.ok(g.snow.colors[i] > 0.7 && g.snow.colors[i + 1] > 0.7 && g.snow.colors[i + 2] > 0.7);
  let stone = 0, wood = 0;
  for (let i = 0; i < g.opaque.colors.length; i += 4) {
    const r = g.opaque.colors[i], gr = g.opaque.colors[i + 1], b = g.opaque.colors[i + 2];
    if (Math.abs(r - gr) < 0.08 && Math.abs(gr - b) < 0.1 && r > 0.3) stone++;
    else if (r > b + 0.1) wood++;
  }
  assert.ok(stone > 100 && wood > 500, `stone ${stone}, wood ${wood}`);
});

test("T84: corner log ends are muted end-grain (no bright orange), round logs have shaded grooves, sill beams frame the floor", () => {
  const g = houseGeometry({ variant: "a" }), V = HOUSE_VARIANTS.a, o = g.opaque;
  // log end caps: vertices past the corner (|x| > w/2 + 0.1) on the log tiers, facing along x
  let caps = 0;
  for (let i = 0; i < o.positions.length; i += 3) {
    if (Math.abs(o.normals[i]) > 0.99 && Math.abs(Math.abs(o.positions[i]) - (V.w / 2 + 0.18)) < 0.02 && o.positions[i + 1] > 0.5 && o.positions[i + 1] < 3) {
      caps++;
      const r = o.colors[i / 3 * 4], gr = o.colors[i / 3 * 4 + 1], b = o.colors[i / 3 * 4 + 2];
      assert.ok(r < 0.85 && gr < 0.7 && r - b < 0.5, `bright end ${r},${gr},${b}`);
    }
  }
  assert.ok(caps > 20, `end caps ${caps}`);
  // sill beams: dark wood at ground level outside the foundation (z behind the back wall)
  let sill = 0;
  for (let i = 0; i < o.positions.length; i += 3) if (o.positions[i + 1] <= 0.101 && o.positions[i + 2] < -(V.d / 2 + 0.3)) sill++;
  assert.ok(sill > 8, `sill vertices ${sill}`);
  // chimney stays clearly above the ridge snow
  assert.ok(g.bounds.max[1] > g.wallTop + 2.4 * 1.0 + 0.1 && g.bounds.max[1] < 6.2, `top ${g.bounds.max[1]}`);
});

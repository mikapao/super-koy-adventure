// T93: the village snowfall (snowGeo.js, pure) and the painted wood texture / UVs (woodTex.js, pure).
// Run: node --test tests/snowfall.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { SNOW, snowLayout, snowMeshData, snowOffset } from "../src/world/village/snowGeo.js";
import { buildPaintedWood, woodUVs, WOOD_M } from "../src/world/village/woodTex.js";

test("snow layout: deterministic, inside the box, split in two halves", () => {
  const a = snowLayout(), b = snowLayout();
  assert.deepEqual(a, b);
  assert.equal(a.length, SNOW.grid[0] * SNOW.grid[1] * SNOW.grid[2]);
  for (const f of a) {
    assert.ok(Math.abs(f.x) <= SNOW.size[0] / 2 && Math.abs(f.z) <= SNOW.size[2] / 2 && f.y >= 0 && f.y < SNOW.size[1]);
    assert.ok(f.size >= SNOW.flake[0] && f.size <= SNOW.flake[1]);
  }
  const p0 = a.filter((f) => f.part === 0).length;
  assert.ok(Math.abs(p0 - a.length / 2) <= a.length * 0.02, `halves ${p0} / ${a.length}`);
});

test("snow meshes: valid buffers, total <= 1500 tris, Low (first mesh) about half", () => {
  const m0 = snowMeshData(0), m1 = snowMeshData(1);
  for (const m of [m0, m1]) {
    assert.equal(m.positions.length, m.normals.length);
    assert.equal(m.positions.length / 3 * 4, m.colors.length);
    assert.ok(m.indices.every((i) => i >= 0 && i < m.positions.length / 3));
    assert.ok(m.positions.every(Number.isFinite));
    for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-6);
  }
  assert.ok(m0.tris + m1.tris <= 1500, `tris ${m0.tris + m1.tris}`);
  assert.ok(m0.tris >= 600 && m0.tris <= 750, `low tris ${m0.tris}`);
  // two stacked copies: the upper half is the lower half moved up by size.y
  const n = m0.positions.length / 3 / 2;
  for (let i = 0; i < n * 3; i += 3) assert.ok(Math.abs(m0.positions[n * 3 + i + 1] - m0.positions[i + 1] - SNOW.size[1]) < 1e-9);
});

test("snow offset: falls 0.6..1.0 m/s, wraps after size.y so the pattern repeats, follows the camera, sways gently", () => {
  assert.ok(SNOW.fall >= 0.6 && SNOW.fall <= 1.0);
  const cam = { x: 5, y: 8, z: -20, heading: 0 };
  const o0 = snowOffset(0, cam), o1 = snowOffset(1, cam);
  assert.ok(Math.abs((o0.y - o1.y) - SNOW.fall) < 1e-9, "falls by `fall` per second");
  const T = SNOW.size[1] / SNOW.fall; // one full wrap
  const a = snowOffset(T - 0.01, cam), b = snowOffset(T + 0.01, cam);
  assert.ok(a.d > SNOW.size[1] - 0.05 && b.d < 0.05, "d wraps");
  assert.ok(Math.abs((a.y + SNOW.size[1]) - b.y) < 0.05, "the mesh jumps up by exactly size.y at the wrap (same picture)");
  for (let t = 0; t < 200; t += 0.7) {
    const o = snowOffset(t, cam);
    assert.ok(o.d >= 0 && o.d < SNOW.size[1]);
    assert.ok(o.y <= cam.y - SNOW.below + 1e-9 && o.y > cam.y - SNOW.below - SNOW.size[1] - 1e-9, "the volume bottom stays at the snow ground, the top above the camera's view");
    assert.ok(Math.abs(o.x - cam.x) <= SNOW.ahead + SNOW.swayX + 1e-9 && Math.abs(o.z - cam.z) <= SNOW.ahead + SNOW.swayZ + 1e-9);
  }
  const moved = snowOffset(0, { ...cam, x: cam.x + 10 });
  assert.ok(Math.abs(moved.x - o0.x - 10) < 1e-9, "follows the camera in x");
  // no hop in x / z between two frames (sway is slow)
  const s0 = snowOffset(3, cam), s1 = snowOffset(3 + 1 / 60, cam);
  assert.ok(Math.hypot(s1.x - s0.x, s1.z - s0.z) < 0.01);
});

test("painted wood texture: 256 px, tileable, warm, mostly bright (a multiplier), has darker knots and streaks", () => {
  const t = buildPaintedWood(256), again = buildPaintedWood(256);
  assert.equal(t.size, 256);
  assert.equal(t.data.length, 256 * 256 * 4);
  assert.deepEqual(Array.from(t.data.slice(0, 4096)), Array.from(again.data.slice(0, 4096)));
  const [r, g, b] = t.mean;
  assert.ok(r > g && g > b, "warm");
  assert.ok(r > 0.6 && r < 1, `mean ${t.mean}`);
  // seamless: the edge columns / rows differ about as much as neighbouring ones
  const lum = (x, y) => { const o = (y * 256 + x) * 4; return t.data[o] + t.data[o + 1] + t.data[o + 2]; };
  let seam = 0, inner = 0;
  for (let i = 0; i < 256; i++) { seam += Math.abs(lum(0, i) - lum(255, i)) + Math.abs(lum(i, 0) - lum(i, 255)); inner += Math.abs(lum(127, i) - lum(128, i)) + Math.abs(lum(i, 127) - lum(i, 128)); }
  assert.ok(seam < inner * 2 + 600, `seam ${seam} vs inner ${inner}`);
  let min = 255, max = 0;
  for (let i = 0; i < 256 * 256; i++) { const v = t.data[i * 4]; min = Math.min(min, v); max = Math.max(max, v); }
  assert.ok(max - min > 80, `contrast ${max - min}`);
});

test("wood UVs: world scale (one repeat per 1.5 m), grain along the long edge of a post, rail and stake face", () => {
  // a vertical post face (0.2 wide, 3 high) in the x-y plane, facing +z; two triangles as a box face makes them
  const g = { positions: [0, 0, 0, 0.2, 0, 0, 0.2, 3, 0, 0, 0, 0, 0.2, 3, 0, 0, 3, 0], normals: Array(6).fill([0, 0, 1]).flat(), indices: [0, 1, 2, 3, 4, 5] };
  const uv = woodUVs(g);
  assert.equal(uv.length, 12);
  assert.ok(Math.abs(Math.abs(uv[4] - uv[0]) - 3 / WOOD_M) < 1e-9, "u runs along the 3 m height"); // vertex 2 (top) vs vertex 0 (foot)
  assert.ok(Math.abs(Math.abs(uv[3] - uv[1]) - 0.2 / WOOD_M) < 1e-9 && Math.abs(uv[2] - uv[0]) < 1e-9, "v across the 0.2 m width, none in u");
  // same texel coordinates for the vertices the two triangles share
  assert.ok(Math.abs(uv[4] - uv[8]) < 1e-9 && Math.abs(uv[5] - uv[9]) < 1e-9, "both triangles agree on the shared corner (0.2, 3)");
  // a horizontal rail (4 m along x, 0.1 high): grain along x
  const r = { positions: [0, 0, 0, 4, 0, 0, 4, 0.1, 0, 0, 0, 0, 4, 0.1, 0, 0, 0.1, 0], normals: Array(6).fill([0, 0, 1]).flat(), indices: [0, 1, 2, 3, 4, 5] };
  const ru = woodUVs(r);
  assert.ok(Math.abs(Math.abs(ru[2] - ru[0]) - 4 / WOOD_M) < 1e-9, "u runs along the rail");
  assert.ok(Math.abs(Math.abs(ru[5] - ru[1]) - 0.1 / WOOD_M) < 1e-9, "v across the rail");
});

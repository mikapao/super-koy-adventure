// T85: the clock-tower town hall geometry (src/world/village/hallGeo.js, pure): triangle budget, valid buffers, three-way material
// split, tower / spire heights, clock and bell colours, glowing windows, step heights <= 0.15 m, obox list, determinism.
// Run: node --test tests/hall.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { hallGeometry, hallColliders, FOUNDATION_H, STEP_RISE } from "../src/world/village/hallGeo.js";

const parts = ["opaque", "snow", "emissive"];
const g = hallGeometry();

test("triangle budget: <= 3,500 and the three parts add up", () => {
  assert.ok(g.tris <= 3500, `${g.tris} tris`);
  assert.ok(g.tris > 1500, `suspiciously small (${g.tris})`);
  assert.equal(g.tris, parts.reduce((n, k) => n + g[k].indices.length / 3, 0));
});

test("buffers: valid indices, unit normals, RGBA colours in 0..1, no NaN", () => {
  for (const k of parts) {
    const m = g[k], n = m.positions.length / 3;
    assert.ok(n > 0, `${k} is empty`);
    assert.equal(m.normals.length, m.positions.length);
    assert.equal(m.colors.length, n * 4);
    assert.equal(m.indices.length % 3, 0);
    for (const i of m.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n);
    for (const q of m.positions) assert.ok(Number.isFinite(q));
    for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-4);
    for (const c of m.colors) assert.ok(c >= 0 && c <= 1);
  }
});

test("size: foundation bottom at y = 0, ~12 x 11 m with eaves, tower body + belfry ~8.5 m, spire tip 11-13 m, about twice the ridge", () => {
  const { min, max } = g.bounds;
  assert.ok(Math.abs(min[1]) < 1e-6);
  assert.equal(g.towerTop, 8.5);
  assert.ok(g.spireTip >= 11 && g.spireTip <= 13 && Math.abs(max[1] - g.spireTip) < 0.3, `tip ${g.spireTip}, max ${max[1]}`);
  assert.ok(g.spireTip / g.ridge > 1.7 && g.spireTip / g.ridge < 2.3);
  assert.ok(max[0] - min[0] > 11.5 && max[0] - min[0] < 14, `width ${max[0] - min[0]}`);
  assert.ok(max[2] > 5.5 && min[2] < -5, `z ${min[2]}..${max[2]}`); // the entrance side (+z) has the porch and stair; the wing goes to the back
});

test("steps: three risers of <= 0.15 m (LEDGE) up to the 0.45 m porch floor, in front of the tower doors", () => {
  assert.ok(FOUNDATION_H === 0.45 && STEP_RISE <= 0.15);
  const steps = g.obox.filter((o) => o.tag === "step").sort((a, b) => b.z - a.z); // outermost (largest z) first
  assert.equal(steps.length, 3);
  let prev = 0;
  for (const s of steps) { const top = s.y + s.h / 2; assert.ok(top - prev <= 0.15 + 1e-9 && top > prev, `riser ${top - prev}`); prev = top; assert.ok(Math.abs(s.y - s.h / 2) < 1e-9); }
  assert.ok(Math.abs(prev - 0.45) < 1e-9);
  for (const s of steps) assert.ok(s.x - s.w / 2 >= 0 - 1e-9 && s.x + s.w / 2 <= 2.2 + 1e-9 && s.z - s.d / 2 >= 4.5 - 1e-9);
  // the top faces in the model sit at y = 0.15, 0.30 and 0.45 on the stair
  const o = g.opaque, ys = new Set();
  for (const vi of o.indices) {
    const i = vi * 3;
    if (o.normals[i + 1] > 0.99 && o.positions[i + 1] < 0.4 && o.positions[i + 2] > 5.05 && o.positions[i + 2] < 5.8 && o.positions[i] > -0.01 && o.positions[i] < 2.21) ys.add(Math.round(o.positions[i + 1] * 100) / 100);
  }
  assert.deepEqual([...ys].sort(), [0.15, 0.3]);
});

test("obox list: main body, back wing, tower, veranda deck and the stair; hallColliders() matches the model's list", () => {
  assert.deepEqual(g.obox, hallColliders());
  const body = g.obox.find((o) => Math.abs(o.w - 11.5) < 1e-9);
  assert.ok(body && body.d === 6 && body.tag === "hall");
  assert.ok(g.obox.some((o) => o.z < -3 && o.d >= 1.9 && o.x > 0)); // wing at the back, on the +x half
  const tower = g.obox.find((o) => o.h >= 8.4);
  assert.ok(tower && tower.x > 0.5 && tower.z > 2.5); // tower at the front-left (+x is left as seen from the front)
  assert.ok(g.obox.some((o) => o.x < -2 && o.z > 3 && Math.abs(o.h - FOUNDATION_H) < 1e-9)); // veranda deck right of the entrance
  for (const o of g.obox) assert.ok(o.w > 0 && o.d > 0 && o.h > 0 && Number.isFinite(o.x + o.y + o.z));
});

test("clock dial is cream (#FFFDF7) on the tower front, the bell is bronze (#B8863B) inside the belfry", () => {
  const o = g.opaque;
  let dial = 0, bell = 0;
  for (let i = 0; i < o.positions.length / 3; i++) {
    const x = o.positions[i * 3], y = o.positions[i * 3 + 1], z = o.positions[i * 3 + 2], r = o.colors[i * 4], gr = o.colors[i * 4 + 1], b = o.colors[i * 4 + 2];
    if (Math.abs(r - 1) < 0.01 && Math.abs(gr - 0.992) < 0.01 && Math.abs(b - 0.969) < 0.01 && Math.abs(z - 4.57) < 0.01 && Math.abs(x - 1.1) < 0.8 && y > 5 && y < 7.1) dial++;
    if (Math.abs(r - 0.72) < 0.1 && Math.abs(gr - 0.53) < 0.1 && Math.abs(b - 0.23) < 0.1 && y > 7.4 && y < 8.5 && Math.abs(x - 1.1) < 0.5 && Math.abs(z - 3) < 0.5) bell++;
  }
  assert.ok(dial >= 24, `dial vertices ${dial}`);
  assert.ok(bell >= 20, `bell vertices ${bell}`);
});

test("snow is white / ice-blue; the spire has thick snow; icicles hang below the eaves; panes are warm amber on the emissive part", () => {
  for (let i = 0; i < g.snow.colors.length; i += 4) assert.ok(g.snow.colors[i] > 0.5 && g.snow.colors[i + 1] > 0.55 && g.snow.colors[i + 2] > 0.6 && g.snow.colors[i + 2] >= g.snow.colors[i]); // shaded undersides stay ice-blue (bluer than red)
  let spire = 0, lowest = Infinity;
  const s = g.snow.positions;
  for (let i = 0; i < s.length; i += 3) { if (s[i + 1] > 9) spire++; lowest = Math.min(lowest, s[i + 1]); }
  assert.ok(spire >= 30, `spire snow vertices ${spire}`);
  assert.ok(lowest > 1.8 && lowest < 3.6, `lowest icicle tip ${lowest}`);
  const e = g.emissive;
  assert.ok(e.positions.length / 3 >= 60); // many panes: ground floor, gables, dormers, tower
  for (let i = 0; i < e.colors.length; i += 4) assert.ok(e.colors[i] > 0.95 && e.colors[i + 1] > 0.6 && e.colors[i + 2] < 0.7);
});

test("the entrance faces +z: two door leaves at the tower foot, the veranda is on the -x side of the entrance", () => {
  const e = g.emissive;
  let front = 0;
  for (let i = 0; i < e.positions.length; i += 3) if (e.positions[i + 2] > 2.9 && e.positions[i + 2] < 3.2) front += e.positions[i] < -1 ? 1 : 0; // front-wall windows right of the entrance
  assert.ok(front >= 4, `front windows on the veranda side ${front}`);
  assert.ok(g.door.z > 4.5 && g.door.z < 5.1 && Math.abs(g.door.x - 1.1) < 1e-9);
});

test("deterministic: the same options give the same geometry", () => {
  const a = hallGeometry(), b = hallGeometry();
  assert.deepEqual(a.opaque.positions, b.opaque.positions);
  assert.deepEqual(a.snow.colors, b.snow.colors);
  assert.notDeepEqual(hallGeometry({ seed: 3 }).snow.positions, a.snow.positions);
});

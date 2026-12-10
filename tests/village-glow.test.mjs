// T91: dusk light pools (glow.js), the pooled ground, the bridge deck tint, the one-mesh shadow caster (shadowGeo.js) and the dusk json values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArea } from "../src/world/area.js";
import { glowAt, applyGlow, areaGlowPools, WARM } from "../src/world/village/glow.js";
import { terrainGeometry, hex } from "../src/world/village/terrainGeo.js";
import { bridgeGeometry } from "../src/world/village/bridgeGeo.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/village.json", import.meta.url), "utf8"));
const area = assembleArea(json);
const pools = areaGlowPools(area);

test("pools: one under each of the 8 lamps, the hall door, the hearth and the bridge arch", () => {
  const lamps = json.area.props.filter((p) => p.type === "lamp");
  assert.equal(lamps.length, 8);
  assert.equal(pools.length, lamps.length + 3);
  for (const l of lamps) assert.ok(glowAt(pools, l.x, l.z) > 0.95, `lamp ${l.x},${l.z}`);
  const door = area.buildings.find((b) => b.kind === "hall").door;
  assert.ok(glowAt(pools, door.x, door.z - 1.2) > 0.9, "hall door");
  assert.ok(glowAt(pools, 0, -34) > 0.5, "bridge: deck near the arch");
  assert.equal(glowAt(pools, 0, 80), 0);
});

test("glow: smooth falloff, amber (#D9A76A family) at the centre, no change outside", () => {
  const p = [{ x: 0, z: 0, r: 4, k: 1 }];
  assert.equal(glowAt(p, 4, 0), 0);
  assert.ok(glowAt(p, 1, 0) > glowAt(p, 2, 0) && glowAt(p, 2, 0) > glowAt(p, 3, 0));
  const snow = hex("#86A0C8"), warm = applyGlow(snow, 1);
  assert.ok(warm[0] > snow[0] && warm[2] < snow[2], "warmer: more red, less blue");
  assert.deepEqual(applyGlow(snow, 0), snow);
  assert.ok(warm[0] > warm[2] && warm[0] - snow[0] > 0.04, "amber: red above blue, redder than the snow"); // the full target is WARM (#D9A76A) scaled to the surface brightness
  assert.ok(WARM === "#D9A76A");
});

test("ground: local detail only under the pools (more triangles than the plain grid, under +3,000) and warm vertices there", () => {
  const plain = terrainGeometry(), pooled = terrainGeometry({ pools });
  assert.ok(pooled.tris > plain.tris && pooled.tris - plain.tris <= 3000, `${plain.tris} -> ${pooled.tris}`);
  const g = pooled.snow, l = pools[0];
  let warm = 0;
  for (let i = 0; i < g.positions.length / 3; i++) {
    if (Math.hypot(g.positions[i * 3] - l.x, g.positions[i * 3 + 2] - l.z) < 1 && g.colors[i * 4] > g.colors[i * 4 + 2]) warm++;
  }
  assert.ok(warm > 6, `${warm} warm vertices at the first lamp`);
});

test("bridge: planks near the lamps are warmer than the far end", () => {
  const b = area.bridge, R = area.areaBounds.radius, a = area.areaBounds.angle;
  const withP = bridgeGeometry({ angle: a, tNear: R, ...b, pools }), without = bridgeGeometry({ angle: a, tNear: R, ...b });
  assert.equal(withP.tris, without.tris);
  const sum = (g, lo, hi) => { let r = 0, bl = 0; for (let i = 0; i < g.positions.length / 3; i++) { const z = g.positions[i * 3 + 2]; if (g.normals[i * 3 + 1] > 0.9 && z < lo && z > hi) { r += g.colors[i * 4] + g.colors[i * 4 + 1] + g.colors[i * 4 + 2]; bl++; } } return r / bl; };
  assert.ok(sum(withP.opaque, -33, -37) > sum(without.opaque, -33, -37), "near end brighter and warmer-toned with pools");
  assert.ok(Math.abs(sum(withP.opaque, -42, -46) - sum(without.opaque, -42, -46)) < 0.02, "far end unchanged");
});

test("dusk json: cool light 0.3-0.4, hemi ground #3B4A6B, fog EXP2 #56698F 0.0052", () => {
  assert.deepEqual(json.fog, { color: "#56698F", density: 0.0052 });
  const l = json.light;
  assert.equal(l.sunColor, "#9BB6E8"); assert.equal(l.sky, "#9BB6E8"); assert.equal(l.ground, "#3B4A6B");
  assert.ok(l.sunIntensity >= 0.3 && l.sunIntensity <= 0.4 && l.hemiIntensity >= 0.3 && l.hemiIntensity <= 0.4);
});

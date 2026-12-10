// T89: the arched plank bridge and the snow clearing before it (src/world/village/bridgeGeo.js, area.js, treeGeo.js). Pure: no Babylon.
// Run: node --test tests/bridge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArea, clampToArea } from "../src/world/area.js";
import { createWorld } from "../src/world/collision.js";
import { bridgeGeometry, deckY } from "../src/world/village/bridgeGeo.js";
import { pinePlacements, allPinesGeometry, clearingDrifts } from "../src/world/village/treeGeo.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const PR = cfg.player.radius;
const area = assembleArea(read("../public/stages/village.json"));
const world = createWorld({ player: cfg.player, pieces: area.pieces });
const B = area.areaBounds, C = area.clearing;
const tOf = (x, z) => x * Math.sin(B.angle) + z * Math.cos(B.angle), latOf = (x, z) => x * Math.cos(B.angle) - z * Math.sin(B.angle);

test("deck arch: ground level on both banks, 1.0 m at the middle, smooth", () => {
  assert.equal(deckY(0), 0); assert.equal(deckY(14), 0);
  assert.ok(Math.abs(deckY(7) - 1.0) < 1e-9);
  for (let t = 0; t < 14; t += 0.5) assert.ok(Math.abs(deckY(t + 0.5) - deckY(t)) < 0.15 + 1e-9, "no big rise");
  const decks = area.pieces.filter((p) => p.type === "ramp");
  assert.ok(decks.length >= 8, "several short ramps");
  for (const r of decks) assert.ok(Math.hypot(r.to.x - r.from.x, r.to.z - r.from.z) <= 1.2 && r.w === 4);
});

// Walks along a line with the real collision and the clamp, returns the trace of heights.
function walkTo(pos, tx, tz, trace) {
  for (let i = 0; i < 2000; i++) {
    const dx = tx - pos.x, dz = tz - pos.z, l = Math.hypot(dx, dz);
    if (l < 0.1) break;
    const before = pos.y;
    world.move(pos, (dx / l) * 4, -1, (dz / l) * 4, 0.02);
    clampToArea(pos, B, PR);
    trace.push({ x: pos.x, y: pos.y, z: pos.z, step: Math.abs(pos.y - before) });
  }
}

test("walk: from the spawn over the arch into the village and back, never snags, never leaves the deck", () => {
  const pos = { x: area.spawn.x, y: area.spawn.y, z: area.spawn.z }, trace = [];
  walkTo(pos, 0, -20, trace);
  assert.ok(Math.abs(pos.z + 20) < 0.3, `reached the village: ${pos.z}`);
  walkTo(pos, area.spawn.x, area.spawn.z, trace);
  assert.ok(Math.abs(pos.z - area.spawn.z) < 0.3, `back at the spawn: ${pos.z}`);
  assert.ok(Math.max(...trace.map((p) => p.step)) <= 0.15, `max step ${Math.max(...trace.map((p) => p.step))}`);
  let crest = 0;
  for (const p of trace) {
    const t = -p.z - 32; // bridge frame: t = -z - R
    if (t >= 0 && t <= 14) { assert.ok(Math.abs(p.y - deckY(t)) < 0.06, `off the deck at t=${t.toFixed(2)}: y ${p.y.toFixed(3)} vs ${deckY(t).toFixed(3)}`); crest = Math.max(crest, p.y); }
  }
  assert.ok(crest >= 0.95, `crest ${crest}`);
});

test("rails hold her at the crest and all along the arch", () => {
  for (const t of [1, 4, 7, 10, 13]) for (const dir of [-1, 1]) {
    const pos = { x: 0, y: deckY(t), z: -(32 + t) };
    for (let i = 0; i < 300; i++) world.move(pos, dir * 4, -1, 0, 0.02);
    assert.ok(Math.abs(pos.x) <= 2.0 - PR + 1e-3, `t=${t} rail ${pos.x}`);
    assert.ok(Math.abs(pos.y - deckY(t)) < 0.03, `t=${t} stays on the deck: ${pos.y}`);
  }
});

test("clearing: 14 x 12 m of snow, the clamp holds her inside from every direction, she can walk all of it", () => {
  assert.equal(C.lat1 - C.lat0, 14); assert.equal(C.t1 - C.t0, 12);
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2, pos = { x: area.spawn.x, y: 0, z: area.spawn.z - 4 };
    for (let i = 0; i < 600; i++) {
      world.move(pos, Math.sin(a) * 4, -1, Math.cos(a) * 4, 0.02);
      clampToArea(pos, B, PR);
      const t = tOf(pos.x, pos.z), lat = latOf(pos.x, pos.z);
      if (t >= 47) assert.ok(Math.abs(lat) <= 7 - PR + 1e-6 && t <= 58 - PR + 1e-6, `leaked to ${pos.x},${pos.z}`); // (a walk north goes over the bridge into the village)
      if (t >= 46) assert.ok(Math.abs(pos.y) < 0.02, "on the flat snow"); // (a walk north climbs the arch)
    }
  }
  for (const [lat, t] of [[-6.6, 46.5], [6.6, 46.5], [-6.6, 57.5], [6.6, 57.5], [0, 57.5]]) { // the corners hold ground
    const pos = { x: Math.cos(B.angle) * lat + Math.sin(B.angle) * t, y: 0, z: -Math.sin(B.angle) * lat + Math.cos(B.angle) * t };
    for (let i = 0; i < 10; i++) world.move(pos, 0, -1, 0, 0.02);
    assert.ok(Math.abs(pos.y) < 0.02, `ground at ${lat},${t}`);
  }
});

test("pines: a ring of 10..14 just outside the clearing, none inside it or in the bridge corridor, the others keep clear", () => {
  const opts = { bridgeAngle: B.angle, gateAngle: B.gateAngle, clearing: C };
  const spots = pinePlacements(opts), ring = spots.filter((p) => p.ring === "clearing");
  assert.ok(ring.length >= 10 && ring.length <= 14, `ring ${ring.length}`);
  const per = spots.filter((p) => p.ring === "perimeter").length;
  assert.ok(per >= 27 && per <= 32, `huggers ${per}`); // T92: spec 28..32 (the clearing ring blocks a spot or two)
  assert.ok(spots.length >= 62 && spots.length <= 74, `trees ${spots.length}`); // T96: 62..74 including the ring (was 120..135: the far pines were thinned for the villagers)
  for (const p of spots) {
    const lat = latOf(p.x, p.z), t = tOf(p.x, p.z);
    // distance from the trunk to the walkable rectangle (the clamp region, in the bridge frame)
    const dLat = Math.max(C.lat0 - lat, lat - C.lat1, 0), dT = Math.max(C.t0 - t, t - C.t1, 0), d = Math.hypot(dLat, dT);
    assert.ok(d > PR + 0.4, `pine at ${p.x.toFixed(1)},${p.z.toFixed(1)} is ${d.toFixed(2)} m from the walkable clearing`);
    assert.ok(!(Math.abs(lat) < 2.5 && t >= 29 && t <= 47), "pine on the bridge");
    if (p.ring === "clearing") assert.ok(1.45 * p.scale <= d + 0.05, `ring pine needles reach into the clearing (${p.scale})`);
    else assert.ok(!(lat > C.lat0 - 3 && lat < C.lat1 + 3 && t > C.t0 - 3 && t < C.t1 + 3), "outer pine beside the clearing");
  }
  assert.ok(ring.every((p) => tOf(p.x, p.z) >= 46.5 && tOf(p.x, p.z) < 61), "ring stays on the three closed sides"); // open toward the bridge (t < 46)
  assert.deepEqual(pinePlacements(opts), spots, "deterministic");
});

test("drifts: low mounds along the edge, outside the walkable clearing, merged into the pine snow buffer", () => {
  const drifts = clearingDrifts(C, B.angle);
  assert.ok(drifts.length >= 12);
  for (const d of drifts) { assert.ok(d.h > 0.25 && d.h < 0.6); }
  const withD = allPinesGeometry({ bridgeAngle: B.angle, gateAngle: B.gateAngle, clearing: C }), without = allPinesGeometry({ bridgeAngle: B.angle, gateAngle: B.gateAngle });
  assert.ok(withD.snow.indices.length > without.snow.indices.length);
  assert.ok(withD.tris - without.tris < 2600, `clearing adds ${withD.tris - without.tris} triangles`);
});

test("bridge model: planks with their own tones and gaps, stringers, posts and rails, valid buffers, within budget", () => {
  const g = bridgeGeometry({ angle: B.angle, tNear: 32, ...area.bridge });
  for (const buf of [g.opaque, g.snow]) {
    assert.equal(buf.positions.length, buf.normals.length);
    assert.equal(buf.positions.length / 3 * 4, buf.colors.length);
    assert.ok(buf.indices.every((i) => i >= 0 && i < buf.positions.length / 3));
    assert.ok(buf.positions.every(Number.isFinite) && buf.normals.every(Number.isFinite));
  }
  assert.ok(g.planks >= 40, `planks ${g.planks}`);
  assert.equal(g.posts.length, 16);
  assert.ok(g.snow.indices.length > 0);
  assert.ok(g.tris < 2000, `tris ${g.tris}`);
  const tones = new Set(); // plank top faces are the brightest colours: count the distinct ones
  for (let i = 0; i < g.opaque.colors.length; i += 4) tones.add(g.opaque.colors[i].toFixed(3));
  assert.ok(tones.size >= 20, `tones ${tones.size}`);
  const ys = g.opaque.positions.filter((_, i) => i % 3 === 1), top = Math.max(...ys);
  assert.ok(top > 1.9 && top < 2.3, `highest point ${top} (crest 1.0 + rail 1.0 + post top)`);
  // it spans the 14 m between the banks and 4 m (+ rails) across, along the bridge axis
  const ts = [], ls = [];
  for (let i = 0; i < g.opaque.positions.length; i += 3) { ts.push(-g.opaque.positions[i + 2]); ls.push(-g.opaque.positions[i]); }
  assert.ok(Math.min(...ts) > 31.8 && Math.max(...ts) < 46.2 && Math.max(...ls) < 2.6 && Math.min(...ls) > -2.6);
});

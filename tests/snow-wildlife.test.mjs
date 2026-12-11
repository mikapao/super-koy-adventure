// T119: the Snow Mountain's enemies (puff, frost), penguins and seals. Pure: no Babylon. Run: node --test tests/snow-wildlife.test.mjs
// Covers: enemy placement (not on the sled lane, a wind deck, a crystal ice bridge, near a snowball crossing / icicle ring / sign post / crystal
// pedestal / checkpoint pad; patrols on solid ground), the two enemy looks (geometry, 4 shots, forest kinds unchanged), animals off the path,
// seals on the ice plate, the penguin and seal behaviour, the triangle budget.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createLine } from "../src/logic/sled.js";
import { inZone } from "../src/logic/wind.js";
import { layoutIcicles, caveSpan } from "../src/logic/icicles.js";
import { closestOnRail } from "../src/logic/rail.js";
import { lakeRings, lakeWeight } from "../src/world/decorSnowPlan.js";
import { createEnemy, damageEnemy, ENEMY_KINDS, SNOW_ENEMY_KINDS } from "../src/logic/enemy.js";
import { ENEMY_LOOKS, SNOW_LOOKS, buildKind, triangleCount } from "../src/actors/enemies/models.js";
import { buildAnimal, triangleCount as animalTris } from "../src/actors/animals/models.js";
import { placeAnimals, isOnPath, isOnRibbon, pathFreeDistance, createWanderer, stepWander, KINDS, SNOW_KINDS } from "../src/logic/animals.js";
import { resolveTheme } from "../src/world/themes.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const world = createWorld({ player: cfg.player, pieces: stage.pieces });
const canStand = (x, z, y) => world.groundHeight(x, z, y) > y - 0.5; // the rule main.js gives the enemies

const polyDist = (pts, x, z) => {
  let b = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][2], dx = pts[i][0] - ax, dz = pts[i][2] - az, l2 = dx * dx + dz * dz;
    const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    b = Math.min(b, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return b;
};
const sledLine = stage.sled.line;
const hazards = [
  ...(stage.snowballs || []).map((b) => ["snowball crossing", b.x, b.z]),
  ...layoutIcicles(rail, caveSpan(rail, stage.checkpoints)).map((i) => ["icicle ring", i.x, i.z]),
  ...(stage.signs || []).map((s) => ["sign post", s.x, s.z]),
  ...(stage.crystals || []).flatMap((c) => c.crystals.map((k) => ["crystal pedestal", k.x, k.z])),
  ...stage.checkpoints.map((c) => ["checkpoint pad", c.x, c.z]),
];
const bridgePieces = (stage.crystals || []).filter((c) => c.bridge).flatMap((c) => c.bridge.segs.flatMap((s) => s.pieces));
function problem(x, y, z, hz = 6) {
  if (polyDist(sledLine, x, z) < stage.sled.width / 2 + 2 && sledLine.some((p) => Math.hypot(p[0] - x, p[2] - z) < stage.sled.width / 2 + 4 && Math.abs(p[1] - y) < 8)) return "on the sled lane";
  for (const zone of stage.wind || []) if (inZone(zone, x, y, z, 1.5)) return "on a wind deck";
  for (const p of bridgePieces) if (Math.hypot(p.x - x, p.z - z) < 3) return "on a crystal ice bridge";
  for (const [k, hx, hzz] of hazards) if (Math.hypot(hx - x, hzz - z) < hz) return `within ${hz} m of a ${k}`;
  return null;
}

test("T119 enemies: 30-40, none on the sled lane, a wind deck or a crystal bridge, none within 6 m of a snowball crossing, icicle ring, sign post, pedestal or pad", () => {
  assert.ok(stage.enemies.length >= 30 && stage.enemies.length <= 40);
  for (const e of stage.enemies) {
    for (const p of [e, ...(e.patrol || [])]) {
      const why = problem(p.x, e.y, p.z);
      assert.equal(why, null, `${e.kind} at ${e.x.toFixed(0)}, ${e.z.toFixed(0)}: ${why}`);
    }
  }
});

test("T119 enemies: every patrol stays on solid ground (the canStand rule), at the enemy's own height", () => {
  for (const e of stage.enemies) {
    assert.ok(canStand(e.x, e.z, e.y), `${e.kind} at ${e.x}, ${e.z} stands on nothing`);
    const P = e.patrol || [];
    assert.equal(P.length, 2, "a two-point patrol");
    for (let k = 0; k <= 8; k++) {
      const x = P[0].x + ((P[1].x - P[0].x) * k) / 8, z = P[0].z + ((P[1].z - P[0].z) * k) / 8;
      assert.ok(canStand(x, z, e.y), `${e.kind} patrol point ${k} at ${x.toFixed(1)}, ${z.toFixed(1)} has no ground`);
      assert.ok(Math.abs(world.groundHeight(x, z, e.y + 0.2) - e.y) < 0.7, `${e.kind} patrol ground is level with it`);
    }
  }
});

test("T119 enemies: they spread over the lake, the climb, the bridges, the crystal landings and the cave", () => {
  const cuts = stage.checkpoints.map((c) => closestOnRail(rail, c).t);
  const seg = (t) => cuts.filter((c) => t >= c).length; // 0 lake, 1 climb, 2 after the sled, 3 bridges, 4 cave
  const per = [0, 0, 0, 0, 0, 0];
  for (const e of stage.enemies) per[seg(closestOnRail(rail, e).t)]++;
  assert.ok(per[0] >= 8, `lake ${per[0]}`);
  assert.ok(per[1] >= 6, `climb ${per[1]}`);
  assert.ok(per[3] >= 8, `bridges ${per[3]}`);
  assert.ok(per[4] >= 4, `cave ${per[4]}`);
});

test("T119 looks: puff and frost are new snow-only kinds (4 shots each); the forest kinds and looks are unchanged", () => {
  assert.deepEqual(Object.keys(ENEMY_KINDS).sort(), ["mushroom", "sprout", "stump"]);
  assert.deepEqual([...ENEMY_LOOKS].sort(), ["mushroom", "sprout", "stump"]);
  assert.deepEqual(Object.keys(SNOW_ENEMY_KINDS).sort(), ["frost", "puff"]);
  assert.deepEqual([...SNOW_LOOKS].sort(), ["frost", "puff"]);
  for (const kind of SNOW_LOOKS) {
    const e = createEnemy({ kind, x: 0, z: 0 });
    assert.equal(e.kind, kind);
    for (let i = 1; i <= 3; i++) { assert.equal(damageEnemy(e, 1), "hit"); assert.equal(e.alive, true); }
    assert.equal(damageEnemy(e, 1), "defeated");
    assert.equal(e.alive, false);
  }
  assert.equal(createEnemy({ kind: "dragon", x: 0, z: 0 }).kind, "mushroom");
});

test("T119 looks: puff and frost geometry is well formed and light (<= 600 triangles)", () => {
  const theme = resolveTheme("snow");
  for (const kind of SNOW_LOOKS) {
    const k = buildKind(kind, theme);
    const parts = { body: k.body, feet: k.feet, ...(k.leaf ? { leaf: k.leaf } : {}) };
    for (const [name, g] of Object.entries(parts)) {
      assert.equal(g.p.length % 9, 0, `${kind} ${name} whole triangles`);
      assert.equal(g.n.length, g.p.length);
      assert.equal(g.c.length, (g.p.length / 3) * 4);
      for (const v of [...g.p, ...g.n, ...g.c]) assert.ok(Number.isFinite(v));
      for (const v of g.c) assert.ok(v >= 0 && v <= 1);
    }
    assert.ok(triangleCount(kind, theme) <= 600, `${kind} ${triangleCount(kind, theme)} triangles`);
  }
  assert.ok(buildKind("puff", theme).leaf, "the puff has a pompom that sways");
});

test("T119 animals: all placed (none dropped), every one off the path, penguins keep a wander area clear of it", () => {
  const defs = stage.animals;
  const placed = placeAnimals(defs, { rail, pieces: stage.pieces });
  assert.equal(placed.length, defs.length, "no animal dropped by placeAnimals");
  for (const a of placed) {
    assert.ok(!isOnPath(a.x, a.z, rail, stage.pieces) && !isOnRibbon(a.x, a.z, stage.pieces), `${a.kind} ${a.id} on the path`);
    if (a.kind === "penguin") {
      assert.ok(pathFreeDistance(a.x, a.z, rail, stage.pieces) >= a.area + 0.15, `penguin ${a.id}: area ${a.area} reaches the path`);
      const free = pathFreeDistance(a.x, a.z, rail, stage.pieces);
      assert.ok(free > 0);
    }
  }
});

test("T119 animals: ribbons count as the path for the snow animals (a point on a wide ribbon is on it although the rail is 3.4+ m away)", () => {
  const rb = stage.pieces.find((p) => p.type === "ribbon" && p.width >= 12);
  const mid = rb.points[Math.floor(rb.points.length / 2)], nxt = rb.points[Math.floor(rb.points.length / 2) + 1];
  const l = Math.hypot(nxt.x - mid.x, nxt.z - mid.z), nx = (nxt.z - mid.z) / l, nz = -(nxt.x - mid.x) / l;
  const x = mid.x + nx * (rb.width / 2 - 1), z = mid.z + nz * (rb.width / 2 - 1);
  assert.ok(isOnRibbon(x, z, [rb]), "1 m inside the ribbon edge");
  assert.ok(!isOnRibbon(mid.x + nx * (rb.width / 2 + 3), mid.z + nz * (rb.width / 2 + 3), [rb]), "3 m beyond the edge");
  assert.equal(placeAnimals([{ kind: "penguin", x, y: 0, z }], { rail: [[-1000, 0, -1000], [-1000, 0, -999]], pieces: [rb] }).length, 0, "a penguin on a ribbon is dropped");
  assert.equal(placeAnimals([{ kind: "bunny", x, y: 0, z }], { rail: [[-1000, 0, -1000], [-1000, 0, -999]], pieces: [rb] }).length, 1, "forest kinds keep the old test");
});

test("T119 seals: 6-10, every one on the ice plate of the lake (right of the path, 4 m or more from its edge) at the ice height; some have an ice hole", () => {
  const cut0 = closestOnRail(rail, stage.checkpoints[0]).t;
  const lake = lakeRings(rail, cut0), R = lake.rings;
  const inQuad = (q, x, z) => { // convex quad test (same sign of the cross products)
    let pos = 0, neg = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x); if (c > 0) pos++; else neg++; }
    return pos === 0 || neg === 0;
  };
  const seals = stage.animals.filter((a) => a.kind === "seal");
  assert.ok(seals.length >= 6 && seals.length <= 10, `seals ${seals.length}`);
  for (const s of seals) {
    let ice = null;
    for (let i = 0; i + 1 < lake.n && ice === null; i++) for (let k = 0; k < 3; k++) {
      const q = [R[k][i], R[k][i + 1], R[k + 1][i + 1], R[k + 1][i]];
      if (inQuad(q, s.x, s.z) && R[0][i].w > 0.95) { ice = q[0].y; break; }
    }
    assert.ok(ice !== null, `seal at ${s.x}, ${s.z} is not on the ice plate`);
    assert.ok(Math.abs(s.y - ice) < 0.05, `seal y ${s.y} is not the ice height ${ice}`);
    const edge = pathFreeDistance(s.x, s.z, rail, stage.pieces) + 0.5; // distance to the path edge
    assert.ok(edge >= 4, `seal ${edge.toFixed(1)} m from the path edge`);
  }
  assert.ok(seals.filter((s) => s.hole).length >= 3, "some seals lie near an ice hole");
  assert.ok(lakeWeight(100, cut0) > 0.95, "the lake is fully frozen along the seals' stretch");
});

test("T119 animals: penguins 25-35 in groups of 2-5, the groups on the lake, near the sled run-out and at the bridge landings", () => {
  const pg = stage.animals.filter((a) => a.kind === "penguin");
  assert.ok(pg.length >= 25 && pg.length <= 35, `penguins ${pg.length}`);
  const groups = new Map();
  for (const a of pg) groups.set(a.group, (groups.get(a.group) || 0) + 1);
  for (const [g, n] of groups) assert.ok(n >= 2 && n <= 5, `group ${g} has ${n}`);
  assert.ok(pg.some((a) => a.ice), "some penguins stand on the lake ice (they belly-slide)");
  const t = (a) => closestOnRail(rail, a).t;
  const sledEnd = closestOnRail(rail, { x: stage.sled.line.at(-1)[0], z: stage.sled.line.at(-1)[2] }).t;
  assert.ok(pg.some((a) => Math.abs(t(a) - sledEnd) < 90), "penguins near the sled run-out");
  for (const zone of stage.wind) { const tz = closestOnRail(rail, zone).t; assert.ok(pg.some((a) => Math.abs(t(a) - tz) < 40), "a group at a bridge landing"); }
  const cave = caveSpan(rail, stage.checkpoints);
  assert.ok(pg.every((a) => t(a) < cave.t0 - 20 || t(a) > cave.t1 + 20), "no penguin inside the cave");
});

test("T119 animals: forest kinds unchanged, snow kinds are separate", () => {
  assert.deepEqual(KINDS, ["bunny", "fawn", "owl", "butterfly", "firefly"]);
  assert.deepEqual(SNOW_KINDS, ["penguin", "seal"]);
});

test("T119 penguin behaviour: stays inside its area, a group waddles together, only an ice group belly-slides, the flippers flap", () => {
  const mk = (x, ice, group) => ({ kind: "penguin", x, z: 0, y: 0, area: 2.5, ice, seed: 5000 + group * 977, hole: false });
  const walkers = [mk(0, false, 3), mk(1.0, false, 3)].map((a) => createWanderer(a, a.seed));
  let slid = 0, flapped = 0, walked = 0, maxOff = 0;
  const away = (w) => Math.hypot(w.x - w.hx, w.z - w.hz);
  for (let i = 0; i < 60 * 120; i++) {
    walkers.forEach((w) => stepWander(w, 1 / 60));
    maxOff = Math.max(maxOff, ...walkers.map(away));
    if (walkers[0].flap > 0.5) flapped++;
    if (walkers[0].phase === "walk") walked++;
    if (walkers[0].slide > 0.1) slid++;
  }
  assert.ok(maxOff <= 2.5 + 1e-6, `left its area: ${maxOff}`);
  assert.ok(walked > 100 && flapped > 10, `walked ${walked}, flapped ${flapped}`);
  assert.equal(slid, 0, "a snow-bank group never slides");
  // a group member walks the same way as its neighbour (same displacement)
  const a = createWanderer(mk(0, false, 7), 5000 + 7 * 977), b = createWanderer(mk(4, false, 7), 5000 + 7 * 977);
  let maxDiff = 0;
  for (let i = 0; i < 60 * 60; i++) { stepWander(a, 1 / 60); stepWander(b, 1 / 60); maxDiff = Math.max(maxDiff, Math.abs(a.x + 4 - b.x), Math.abs(a.z - b.z)); }
  assert.ok(maxDiff < 0.05, `the group drifted apart by ${maxDiff}`);
  const iceW = createWanderer(mk(0, true, 4), 5000 + 4 * 977);
  let iceSlid = 0;
  for (let i = 0; i < 60 * 300; i++) { stepWander(iceW, 1 / 60); if (iceW.slide > 0.5) iceSlid++; assert.ok(Math.hypot(iceW.x, iceW.z) <= 2.5 + 1e-6); }
  assert.ok(iceSlid > 20, `an ice penguin belly-slides now and then (${iceSlid})`);
});

test("T119 seal behaviour: lifts its head, flaps its tail and rolls onto its side now and then; stays where it lies", () => {
  const w = createWanderer({ kind: "seal", x: 3, z: 4, area: 0, seed: 77 }, 77);
  let lift = 0, tail = 0, roll = 0;
  for (let i = 0; i < 60 * 240; i++) {
    stepWander(w, 1 / 60);
    if (w.lift > 0.6) lift++;
    if (Math.abs(w.tail) > 0.3) tail++;
    if (w.roll > 0.6) roll++;
    assert.equal(w.x, 3); assert.equal(w.z, 4);
  }
  assert.ok(lift > 60 && tail > 20 && roll > 60, `lift ${lift}, tail ${tail}, roll ${roll}`);
});

test("T119 models: penguin 0.5-0.65 m tall, seal and ice hole well formed; triangle budget (a busy view stays far below 4,000)", () => {
  for (const [kind, variants] of [["penguin", [0, 1, 2]], ["seal", [0, 1, 2, 3, 4, 5]]]) {
    for (const v of variants) {
      const a = buildAnimal(kind, v);
      let top = -Infinity;
      for (const [name, part] of Object.entries(a.parts)) {
        const g = part.g;
        assert.equal(g.p.length % 9, 0, `${kind}${v} ${name}`);
        assert.equal(g.n.length, g.p.length);
        assert.equal(g.c.length, (g.p.length / 3) * 4);
        for (const val of [...g.p, ...g.n, ...g.c]) assert.ok(Number.isFinite(val));
        for (let i = 1; i < g.p.length; i += 3) top = Math.max(top, g.p[i] + part.at[1]);
      }
      if (kind === "penguin") assert.ok(top >= 0.5 && top <= 0.65, `penguin ${top} m tall`);
    }
  }
  assert.ok(buildAnimal("seal", 3).parts.hole && !buildAnimal("seal", 0).parts.hole, "the ice hole is part of variants 3-5");
  assert.ok(animalTris("penguin") <= 300 && animalTris("seal") <= 400);
  // the busiest view: 5 penguins + 3 seals + 3 enemies (an enemyClearing holds 2-3)
  const theme = resolveTheme("snow");
  const view = 5 * animalTris("penguin") + 3 * (animalTris("seal") + 60) + 2 * triangleCount("puff", theme) + triangleCount("frost", theme);
  assert.ok(view < 4000, `busy view ${view}`);
});

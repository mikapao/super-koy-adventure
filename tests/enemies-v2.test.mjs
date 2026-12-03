// T36 enemy placement checks (src/world/setpieces/natural.js roadsidePatrols and enemyClearing, assembleV2 in
// src/world/assemble.js). Pure: assembler and ribbon geometry only.
// Covers, on public/stages/m2a-test.json: 8-15 enemies per checkpoint segment; all three kinds appear; no enemy on a
// bridge, side ribbon, platform or disc, and none within 4 m of a ribbon end; roadside patrols at least 8 m apart;
// enemyDensity 0 leaves only clearing enemies, 2 adds more; enemyClearing mixes kinds.
// Run: node --test tests/enemies-v2.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, ribbonLocal } from "../src/world/ribbon.js";

const raw = JSON.parse(readFileSync(new URL("../public/stages/m2a-test.json", import.meta.url), "utf8"));
const stage = assembleStage(raw);
const stageAt = (density) => assembleStage({ ...raw, enemyDensity: density });
const KINDS = ["mushroom", "sprout", "stump"];
const MIN_ENEMIES = 8, MAX_ENEMIES = 15, MIN_PATROL_GAP = 8, END_MARGIN = 4;

// Ribbons of an assembled stage, each with its parsed geometry.
function ribbonsOf(s) {
  return s.pieces.filter((p) => p.type === "ribbon").map((def) => ({ def, g: createRibbon(def) })).filter((o) => o.g);
}

// Every ribbon the point (x, z) lies on: arc length s within the ribbon and |t| within half its width.
function standingOn(ribbons, x, z) {
  const hits = [];
  for (const { def, g } of ribbons) {
    const r = ribbonLocal(g, x, z);
    if (!r) continue;
    if (r.s >= 0 && r.s <= g.length && Math.abs(r.t) <= g.hw + 0.01) hits.push({ def, s: r.s, len: g.length, t: r.t });
  }
  return hits;
}

// Checkpoint segment of each enemy: the rail index nearest to the enemy, compared with the nearest rail index of
// each checkpoint. Segment k is the stretch between checkpoint k and k+1 (segment 0 starts at the spawn).
function nearestRailIndex(rail, x, z) {
  let best = 0, bestD = Infinity;
  rail.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
function segmentCounts(s) {
  const cpIdx = s.checkpoints.map((c) => nearestRailIndex(s.rail, c.x, c.z)).sort((a, b) => a - b);
  const counts = new Array(cpIdx.length + 1).fill(0);
  for (const e of s.enemies) {
    const i = nearestRailIndex(s.rail, e.x, e.z);
    counts[cpIdx.filter((c) => c < i).length]++;
  }
  return counts;
}

const ribbons = ribbonsOf(stage);
const isClearing = (hit) => hit.def.clearing === true;

test("m2a-test: assembles with checkpoints, rail and enemies", () => {
  assert.ok(stage.checkpoints.length >= 1, "has checkpoints");
  assert.ok(stage.rail.length > 10, "has rail");
  assert.ok(stage.enemies.length > 0, "has enemies");
  assert.ok(ribbons.length > 0, "has ribbons");
});

test("m2a-test: every checkpoint segment has 8-15 enemies", () => {
  const counts = segmentCounts(stage);
  assert.equal(counts.length, stage.checkpoints.length + 1, "one segment per stretch between checkpoints");
  counts.forEach((n, k) => assert.ok(n >= MIN_ENEMIES && n <= MAX_ENEMIES, `segment ${k} has ${n} enemies`));
});

test("m2a-test: all three enemy kinds appear", () => {
  const kinds = new Set(stage.enemies.map((e) => e.kind));
  for (const k of KINDS) assert.ok(kinds.has(k), `kind ${k} present (kinds: ${[...kinds].join(",")})`);
});

test("m2a-test: every enemy stands on a walkable ribbon", () => {
  stage.enemies.forEach((e, i) => {
    const hits = standingOn(ribbons, e.x, e.z);
    assert.ok(hits.length > 0, `enemy ${i} (${e.kind} at ${e.x},${e.z}) is on no ribbon`);
  });
});

test("m2a-test: no enemy on a bridge, side ribbon, platform or disc", () => {
  const discs = stage.pieces.filter((p) => p.type === "disc");
  stage.enemies.forEach((e, i) => {
    const hits = standingOn(ribbons, e.x, e.z);
    for (const h of hits) {
      assert.ok(!h.def.bridge, `enemy ${i} is on a bridge ribbon`);
      assert.ok(!h.def.side, `enemy ${i} is on a side ribbon`);
      assert.ok(h.def.role !== "platform", `enemy ${i} is on a platform ribbon`);
    }
  });
  stage.enemies.forEach((e, i) => {
    for (const d of discs) {
      assert.ok(Math.hypot(e.x - d.x, e.z - d.z) > d.r, `enemy ${i} is on a disc at ${d.x},${d.z}`);
    }
  });
});

test("m2a-test: no enemy within 4 m of a ribbon end", () => {
  stage.enemies.forEach((e, i) => {
    for (const h of standingOn(ribbons, e.x, e.z)) {
      assert.ok(h.s >= END_MARGIN - 1e-6, `enemy ${i} is ${h.s.toFixed(2)} m from the start of its ribbon`);
      assert.ok(h.len - h.s >= END_MARGIN - 1e-6, `enemy ${i} is ${(h.len - h.s).toFixed(2)} m from the end of its ribbon`);
    }
  });
});

test("m2a-test: roadside patrols are at least 8 m apart", () => {
  const patrols = stage.enemies.filter((e) => e.patrol && !standingOn(ribbons, e.x, e.z).some(isClearing));
  assert.ok(patrols.length > 0, "there are roadside patrols at default density");
  for (let i = 0; i < patrols.length; i++) {
    for (let j = i + 1; j < patrols.length; j++) {
      const d = Math.hypot(patrols[i].x - patrols[j].x, patrols[i].z - patrols[j].z);
      assert.ok(d >= MIN_PATROL_GAP - 1e-6, `patrols ${i} and ${j} are ${d.toFixed(2)} m apart`);
    }
  }
});

test("enemyDensity 0 gives only the clearing enemies", () => {
  const s0 = stageAt(0);
  const expected = raw.sections.filter((x) => x.type === "enemyClearing").reduce((n, x) => n + (x.enemies ?? 2), 0);
  assert.equal(s0.enemies.length, expected, "count equals the enemyClearing enemies");
  const r0 = ribbonsOf(s0);
  for (const e of s0.enemies) assert.ok(standingOn(r0, e.x, e.z).some(isClearing), `enemy at ${e.x},${e.z} is in a clearing`);
});

test("enemyDensity 2 gives more enemies than the default", () => {
  const n1 = stage.enemies.length, n2 = stageAt(2).enemies.length;
  assert.ok(n2 > n1, `density 2 gives ${n2}, default gives ${n1}`);
});

test("enemyClearing mixes kinds (stage default and a 3-enemy clearing)", () => {
  const s0 = stageAt(0);
  for (let i = 0; i + 1 < s0.enemies.length; i += 2) {
    assert.notEqual(s0.enemies[i].kind, s0.enemies[i + 1].kind, `clearing pair ${i / 2} has two kinds`);
  }
  const one = assembleStage({
    id: "clearing-check", name: "clearing check", theme: "forest", version: 2,
    sections: [{ type: "straight", length: 10 }, { type: "enemyClearing", length: 20, enemies: 3 }, { type: "straight", length: 10 }],
    enemyDensity: 0,
  });
  const kinds = one.enemies.map((e) => e.kind);
  assert.equal(new Set(kinds).size, 3, `three enemies, three kinds: ${kinds.join(",")}`);
});

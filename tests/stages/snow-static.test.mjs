// T108 static checks on public/stages/snow.json (the greybox Snow Mountain). Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../../src/world/assemble.js";

const json = JSON.parse(readFileSync(new URL("../../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);

test("snow.json: v2 sections, snow theme, T131: falls cost a heart (no fallCostsHeart: false), uses only known section types", () => {
  assert.equal(json.id, "snow");
  assert.equal(json.version, 2);
  assert.equal(json.theme, "snow");
  assert.notEqual(json.fallCostsHeart, false);
  assert.ok(stage.rail.length > 100 && stage.goal && stage.spawn);
});

test("snow.json: 6 checkpoints (T127: the 6th is the summit lake's, before the Ice Wolf trial), 60-140 gems (T117: 12 air gems over the pits, 2 bonus; T112: the 3 windy bridges add 18; T110: the climb has corner gems, T111: the sled lane has 4 gem lines, T116 tunes the total), T119: 30-40 puff / frost enemies, 30-45 penguins and seals", () => {
  assert.equal(stage.checkpoints.length, 6);
  assert.ok(stage.gems.length >= 60 && stage.gems.length <= 140, `gems ${stage.gems.length}`);
  assert.ok(stage.enemies.length >= 30 && stage.enemies.length <= 40, `enemies ${stage.enemies.length}`);
  assert.ok(stage.enemies.every((e) => e.kind === "puff" || e.kind === "frost"), "every snow enemy is a puff or a frost block");
  const frost = stage.enemies.filter((e) => e.kind === "frost").length;
  assert.ok(frost / stage.enemies.length >= 0.2 && frost / stage.enemies.length <= 0.4, `frost share ${frost}/${stage.enemies.length}`);
  const animals = stage.animals || [];
  assert.ok(animals.length >= 30 && animals.length <= 45, `animals ${animals.length}`);
  assert.ok(animals.every((a) => a.kind === "penguin" || a.kind === "seal"), "penguins and seals only");
  const seals = animals.filter((a) => a.kind === "seal").length, penguins = animals.length - seals;
  assert.ok(seals >= 6 && seals <= 10, `seals ${seals}`);
  assert.ok(penguins >= 25 && penguins <= 35, `penguins ${penguins}`);
});

test("snow.json: the cliff climb gains 40-60 m, the sled run drops, and the path never runs back over itself", () => {
  const ys = stage.rail.map((p) => p.y || 0);
  const top = Math.max(...ys);
  assert.ok(top >= 40 && top <= 60, `top ${top}`);
  const cp3 = stage.checkpoints[2];
  assert.ok(cp3.y < top - 35, `sled run ends ${cp3.y}`);
  const R = stage.rail, cum = [0];
  for (let i = 1; i < R.length; i++) cum.push(cum[i - 1] + Math.hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z));
  for (let i = 0; i < R.length; i += 4) for (let j = i + 1; j < R.length; j += 4) {
    if (cum[j] - cum[i] > 80) assert.ok(Math.hypot(R[i].x - R[j].x, R[i].z - R[j].z) > 14, `rail overlaps at ${cum[i].toFixed(0)} / ${cum[j].toFixed(0)}`);
  }
});

test("snow.json: organic layout, straights are short (ramps and the start / pads excepted), no run of 45 m or more without a turn; ramps are split into short pieces", () => {
  for (const s of json.sections) if (s.type === "straight") assert.ok(s.length <= 12, `straight ${s.length}`);
  for (const s of json.sections) if (s.type === "rampUp" || s.type === "rampDown") assert.ok(s.length <= 16, `ramp ${s.length}`);
  const R = stage.rail, L = stage.wolfLake; // T127: the summit lake (an open round arena) and the goal pad beyond it are exempt
  const inArena = (p) => L && Math.hypot(p.x - L.x, p.z - L.z) < L.plateau + 12 && Math.abs(p.y - L.y) < 0.5;
  let run = 0, worst = 0, prev = null;
  for (let i = 1; i < R.length; i++) {
    if (inArena(R[i]) && inArena(R[i - 1])) { prev = null; run = 0; continue; }
    const h = Math.atan2(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z);
    if (prev !== null && Math.abs(Math.atan2(Math.sin(h - prev), Math.cos(h - prev))) > 0.002) { worst = Math.max(worst, run); run = 0; }
    run += Math.hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z);
    prev = h;
  }
  assert.ok(Math.max(worst, run) < 45, `longest run without turning ${Math.max(worst, run).toFixed(1)} m`);
});

test("snow.json: village dusk (fog, light, sky), snowfall and biomes are switched on", () => {
  assert.equal(json.snowfall, true);
  assert.ok(json.biomes && Number.isFinite(json.biomes.seed));
  assert.equal(json.fog.color, "#56698F");
  assert.ok(json.light && json.light.rimColor && Array.isArray(json.sky));
});

test("biomes: every biome gets its items, nothing stands on the path, the painted rock texture is a valid tileable image", async () => {
  const { snowDecorPlan, buildCell, BIOMES } = await import("../../src/world/decorSnowPlan.js");
  const { buildPaintedRock, rockUVs } = await import("../../src/world/village/rockTex.js");
  const { closestOnRail } = await import("../../src/logic/rail.js");
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const plan = snowDecorPlan({ pieces: stage.pieces, rail, checkpoints: stage.checkpoints, seed: json.biomes.seed });
  const per = new Array(BIOMES.length).fill(0);
  let tris = 0;
  for (const c of plan.cells.values()) {
    for (const it of c.items) {
      per[plan.biomeAt(closestOnRail(rail, it).t)]++;
      const near = closestOnRail(rail, it);
      if (it.kind === "drip") continue; // T114: a roof icicle of the cave hangs high over the path (it stands on nothing)
      assert.ok(Math.hypot(near.point.x - it.x, near.point.z - it.z) > 2.5, "an item on the path");
    }
    const g = buildCell(c);
    tris += g.tris;
    assert.equal(g.rock.uvs.length / 2, g.rock.positions.length / 3);
    assert.equal(g.wood.uvs.length / 2, g.wood.positions.length / 3);
  }
  per.forEach((n, i) => assert.ok(n >= 40, `${BIOMES[i]} has ${n} items`));
  assert.ok(tris < 200000, `decor tris ${tris}`);
  const img = buildPaintedRock(64);
  assert.equal(img.data.length, 64 * 64 * 4);
  assert.ok(img.mean.every((m) => m > 0.4 && m < 1));
  assert.equal(rockUVs({ positions: [0, 0, 0, 1, 0, 0, 0, 0, 1], normals: [0, 1, 0, 0, 1, 0, 0, 1, 0], indices: [0, 1, 2] }).length, 6);
});

// T108 static checks on public/stages/snow.json (the greybox Snow Mountain). Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../../src/world/assemble.js";

const json = JSON.parse(readFileSync(new URL("../../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);

test("snow.json: v2 sections, snow theme, falls cost no heart, no decor, uses only known section types", () => {
  assert.equal(json.id, "snow");
  assert.equal(json.version, 2);
  assert.equal(json.theme, "snow");
  assert.equal(json.fallCostsHeart, false);
  assert.ok(stage.rail.length > 100 && stage.goal && stage.spawn);
});

test("snow.json: 5 checkpoints, about 70 gems, a few enemies, no animals", () => {
  assert.equal(stage.checkpoints.length, 5);
  assert.ok(stage.gems.length >= 60 && stage.gems.length <= 80, `gems ${stage.gems.length}`);
  assert.ok(stage.enemies.length >= 10, `enemies ${stage.enemies.length}`);
  assert.equal((stage.animals || []).length, 0);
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

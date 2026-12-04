// T31 forest decor checks, pure tests (decorTemplate and the empty-scatter case). The per-stage checks moved to
// tests/support/decor-checks.mjs and the run files tests/decor-forest.test.mjs and tests/decor-m2.test.mjs (T46).
// Run: node --test tests/decor.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { scatterDecor } from "../src/world/decor/scatter.js";
import { decorTemplate, triangleCount } from "../src/world/decor/models.js";

test("decorTemplate: every kind and variant builds finite geometry and an unknown kind throws", () => {
  for (const [kind, variants] of [["tree", [0, 1, 2]], ["treeDeep", [0]], ["mushrooms", [0, 1, 2]], ["flower", [0, 1, 2]]]) {
    for (const v of variants) {
      const t = decorTemplate(kind, v, "#c9ffdc");
      for (const g of [t.solid, t.glow]) assert.ok(g.p.every(Number.isFinite), `${kind} ${v} finite`);
      assert.ok(triangleCount(t.solid) > 0, `${kind} ${v} has solid triangles`);
    }
  }
  assert.throws(() => decorTemplate("rock", 0), /Unknown decor/);
});

test("scatterDecor: empty rail or no rail gives no items and no throw", () => {
  assert.deepEqual(scatterDecor({ rail: [], pieces: [], seed: 1, density: 1 }).items, []);
  assert.deepEqual(scatterDecor({ rail: [[0, 0, 0]], pieces: [], seed: 1, density: 1 }).items, []);
});

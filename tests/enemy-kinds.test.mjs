// T29 checks: the three forest enemy kinds (mushroom, sprout, stump).
// Logic: src/logic/enemy.js (ENEMY_KINDS, createEnemy). Geometry: src/actors/enemies/models.js (pure data, no Babylon).
// Visuals, poof colours and hit tint are browser checks (see team/reports/T29-test.md). Run: node --test tests/enemy-kinds.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENEMY_KINDS, createEnemy, damageEnemy } from "../src/logic/enemy.js";
import { ENEMY_LOOKS, buildKind, triangleCount } from "../src/actors/enemies/models.js";
import { resolveTheme } from "../src/world/themes.js";

const theme = resolveTheme("forest");

// ---- logic: HP per kind ----

test("createEnemy({kind:'sprout'}) has 4 HP and kind 'sprout'", () => {
  const e = createEnemy({ kind: "sprout", x: 0, z: 0 });
  assert.equal(e.kind, "sprout");
  assert.equal(e.hp, 4);
});

test("createEnemy({kind:'mushroom'}) has 4 HP", () => {
  const e = createEnemy({ kind: "mushroom", x: 0, z: 0 });
  assert.equal(e.kind, "mushroom");
  assert.equal(e.hp, 4);
});

test("createEnemy({kind:'stump'}) has 4 HP", () => {
  const e = createEnemy({ kind: "stump", x: 0, z: 0 });
  assert.equal(e.kind, "stump");
  assert.equal(e.hp, 4);
});

test("missing kind falls back to mushroom with 4 HP", () => {
  const e = createEnemy({ x: 0, z: 0 });
  assert.equal(e.kind, "mushroom");
  assert.equal(e.hp, 4);
});

test("unknown kind falls back to mushroom with 4 HP", () => {
  const e = createEnemy({ kind: "dragon", x: 0, z: 0 });
  assert.equal(e.kind, "mushroom");
  assert.equal(e.hp, 4);
});

test("prototype-like kind names do not leak through (fall back to mushroom)", () => {
  for (const kind of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    const e = createEnemy({ kind, x: 0, z: 0 });
    assert.equal(e.kind, "mushroom", `kind ${kind}`);
    assert.equal(e.hp, 4, `hp for ${kind}`);
  }
});

test("ENEMY_KINDS has exactly mushroom, sprout and stump", () => {
  assert.deepEqual(Object.keys(ENEMY_KINDS).sort(), ["mushroom", "sprout", "stump"]);
});

test("ENEMY_KINDS hp values are 4 for every kind (T61)", () => {
  assert.equal(ENEMY_KINDS.mushroom.hp, 4);
  assert.equal(ENEMY_KINDS.sprout.hp, 4);
  assert.equal(ENEMY_KINDS.stump.hp, 4);
});

// ---- geometry: models.js ----

test("models.js exports the same three looks as ENEMY_KINDS", () => {
  assert.deepEqual([...ENEMY_LOOKS].sort(), Object.keys(ENEMY_KINDS).sort());
});

for (const kind of ["mushroom", "sprout", "stump"]) {
  test(`${kind}: total triangles (body + 2 feet + leaf) <= 600`, () => {
    const k = buildKind(kind, theme);
    const parts = [k.body, k.feet, k.feet, k.leaf].filter(Boolean);
    const tris = parts.reduce((sum, p) => sum + p.p.length / 9, 0);
    assert.ok(tris > 0, "has triangles");
    assert.ok(tris <= 600, `${kind} has ${tris} triangles`);
    assert.equal(triangleCount(kind, theme), tris, "triangleCount agrees with the arrays");
  });

  test(`${kind}: vertex data is well formed (finite numbers, colours in 0..1)`, () => {
    const k = buildKind(kind, theme);
    const parts = { body: k.body, feet: k.feet };
    if (k.leaf) parts.leaf = k.leaf;
    for (const [name, g] of Object.entries(parts)) {
      const verts = g.p.length / 3;
      assert.equal(g.p.length % 9, 0, `${name} positions are whole triangles`);
      assert.equal(g.n.length, g.p.length, `${name} normals per vertex`);
      assert.equal(g.c.length, verts * 4, `${name} RGBA colour per vertex`);
      for (const arr of [g.p, g.n]) {
        for (const v of arr) assert.ok(Number.isFinite(v), `${name} non-finite position/normal ${v}`);
      }
      for (let i = 0; i < g.c.length; i++) {
        const v = g.c[i];
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${name} colour[${i}] = ${v}`);
      }
    }
  });
}

test("unknown look name builds the mushroom geometry", () => {
  const a = buildKind("dragon", theme);
  const b = buildKind("mushroom", theme);
  assert.equal(a.body.p.length, b.body.p.length);
  assert.deepEqual(a.body.p, b.body.p);
});

test("T61: every kind takes exactly 4 shots (3 hits, the 4th defeats)", () => {
  for (const kind of Object.keys(ENEMY_KINDS)) {
    const e = createEnemy({ kind, x: 0, z: 0 });
    for (let i = 1; i <= 3; i++) { assert.equal(damageEnemy(e, 1), "hit", `${kind} shot ${i}`); assert.equal(e.alive, true); }
    assert.equal(damageEnemy(e, 1), "defeated", `${kind} shot 4`);
    assert.equal(e.alive, false);
  }
});

// T19 checks on src/world/themes.js: named palettes, stage themes, and resolveTheme().
// Pure data and helpers, no Babylon or DOM. Run: node --test tests/themes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { PALETTES, THEMES, resolveTheme } from "../src/world/themes.js";

// Roles from team/02_design.md section 1 (sky is a 2-colour gradient, fog may be null).
const ROLES = [
  "ground", "groundSide", "wall", "platform", "hazard", "sky", "fog",
  "checkpoint", "checkpointLit", "portal", "enemy", "enemyAccent", "gem", "ui",
];
const HEX = /^#[0-9a-f]{6}$/i;

// Every colour value in a theme (sky is an array of 2, fog may be null and is skipped).
function coloursOf(theme) {
  const out = [];
  for (const role of ROLES) {
    const v = theme[role];
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) out.push(...v.map((c) => [`${role}[]`, c]));
    else out.push([role, v]);
  }
  return out;
}

// ---- PALETTES and THEMES data ----

test("themes: PALETTES has the 5 named palettes from the design", () => {
  assert.deepEqual(Object.keys(PALETTES).sort(), ["clawMachine", "fizzyDrink", "neonHearts", "polybius", "sugarRush"]);
  for (const [name, list] of Object.entries(PALETTES)) {
    assert.equal(list.length, 5, `palette ${name} has 5 colours`);
  }
});

test("themes: THEMES has forest, snow and candy (T135: + dessert, the Dessert Town spokes)", () => {
  assert.deepEqual(Object.keys(THEMES).sort(), ["candy", "dessert", "forest", "snow"]);
});

test("themes: each stage theme has every role from the design", () => {
  for (const name of ["forest", "snow", "candy", "dessert"]) {
    const t = THEMES[name];
    for (const role of ROLES) {
      assert.ok(Object.hasOwn(t, role), `${name} has role ${role}`);
    }
    assert.ok(Array.isArray(t.sky) && t.sky.length === 2, `${name} sky is a 2-colour gradient`);
  }
});

test("themes: every hex in PALETTES and THEMES is a valid #rrggbb", () => {
  const bad = [];
  for (const [name, list] of Object.entries(PALETTES)) {
    for (const c of list) if (!HEX.test(c)) bad.push(`PALETTES.${name} = ${c}`);
  }
  for (const [name, t] of Object.entries(THEMES)) {
    for (const [role, c] of coloursOf(t)) if (!HEX.test(c)) bad.push(`THEMES.${name}.${role} = ${c}`);
  }
  assert.deepEqual(bad, [], "invalid hex values");
});

// ---- resolveTheme ----

test("themes: resolveTheme('forest'/'snow'/'candy') returns every design role", () => {
  for (const name of ["forest", "snow", "candy"]) {
    const t = resolveTheme(name);
    for (const role of ROLES) {
      assert.ok(Object.hasOwn(t, role), `resolveTheme("${name}") has ${role}`);
    }
    assert.deepEqual(t, THEMES[name], `resolveTheme("${name}") matches THEMES.${name}`);
  }
});

test("themes: resolveTheme returns a copy, so editing the result does not change THEMES", () => {
  const t = resolveTheme("forest");
  assert.notEqual(t, THEMES.forest);
  t.ground = "#000000";
  assert.equal(THEMES.forest.ground, "#81fa98");
});

test("themes: resolveTheme with an unknown name throws", () => {
  assert.throws(() => resolveTheme("lava"), /Unknown theme "lava"/);
  assert.throws(() => resolveTheme("Forest"), /Unknown theme/, "names are case sensitive");
  assert.throws(() => resolveTheme(""), /Unknown theme/, "empty string is not a name");
});

test("themes: resolveTheme with the old object form keeps its values and fills the rest from forest", () => {
  const old = { sky: ["#111111", "#222222"], ground: "#333333", wall: "#444444", fog: "#555555" };
  const t = resolveTheme(old);
  assert.deepEqual(t.sky, ["#111111", "#222222"]);
  assert.equal(t.ground, "#333333");
  assert.equal(t.wall, "#444444");
  assert.equal(t.fog, "#555555");
  for (const role of ROLES) {
    assert.ok(Object.hasOwn(t, role), `object form resolves ${role}`);
  }
  // Roles not in the object come from forest.
  for (const role of ["groundSide", "platform", "hazard", "checkpoint", "checkpointLit", "portal", "enemy", "enemyAccent", "gem", "ui"]) {
    assert.equal(t[role], THEMES.forest[role], `${role} filled from forest`);
  }
});

test("themes: resolveTheme with the proto.json-style object (sky/ground/wall only) still resolves", () => {
  const t = resolveTheme({ sky: ["#aabbcc", "#ddeeff"], ground: "#112233", wall: "#445566" });
  assert.equal(t.ground, "#112233");
  assert.equal(t.wall, "#445566");
  assert.equal(t.platform, THEMES.forest.platform);
  assert.equal(t.fog, THEMES.forest.fog, "fog stays null when not given");
});

test("themes: resolveTheme with no argument returns forest", () => {
  assert.deepEqual(resolveTheme(), THEMES.forest);
  assert.deepEqual(resolveTheme(undefined), THEMES.forest);
  assert.deepEqual(resolveTheme(null), THEMES.forest);
});

// T48 regression checks: the forest freeze came from cloning a material that carries our unregistered material
// plugins (SeeThroughPlugin / NearShadowPlugin). Babylon's StandardMaterial.clone() re-creates plugins by class name,
// the throw happens inside scene.render(), and the whole game stops drawing.
//
// Rule checked here: no file under src/ calls .clone( on a material. The source check flags a line when the receiver
// looks like a material: a name containing "material" (any case), or a name starting with "mat", optionally followed by
// a call such as edgingMaterial(scene).clone( or flatMaterial(scene, hex).clone(. Mesh and vector clones (mesh.clone,
// Vector3.clone, Color3 .clone) are allowed. Limit: a material in a variable with another name (e.g. `m.clone(`) is not
// caught by the source check; the behaviour check below covers the bridge path.
//
// Run: node --test tests/t48-no-clone.test.mjs
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { loadMikoyEnv } from "./babylon-node.mjs";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const MATERIAL_CLONE = /(?:[Mm]aterial|\bmat)\w*(?:\([^)]*\))?\s*\.clone\(/;

function jsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (/\.m?js$/.test(name)) out.push(p);
  }
  return out;
}

test("source rule: no material .clone( anywhere under src/ (T48)", () => {
  const files = jsFiles(SRC);
  assert.ok(files.length > 20, `expected to scan the src tree, found ${files.length} files`);
  const hits = [];
  for (const f of files) {
    readFileSync(f, "utf8").split(/\r?\n/).forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return; // comments are not calls (a comment may name the rule)
      if (MATERIAL_CLONE.test(line)) hits.push(`${relative(SRC, f)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, [], "material clone found (plugged materials must never be cloned):\n" + hits.join("\n"));
});

test("source rule matcher flags material clones and allows mesh/vector clones (self-check)", () => {
  const bad = [
    "const m = edgingMaterial(scene).clone(\"m-bridge\");",
    "x.material.clone('a')",
    "const mat = flatMaterial(scene, hex); mat.clone(\"b\")",
    "bridgeMaterial(scene).clone(\"x\")",
  ];
  const good = [
    "const c = m.clone(m.name, parent);",
    "const w = templateFor(\"butterfly\", 0).wing.mesh.clone(`animal-${k}`);",
    "mikoy.glow.diffuseColor = GOLD.clone();",
    "const d = sun.direction.clone().normalize();",
  ];
  for (const s of bad) assert.ok(MATERIAL_CLONE.test(s), `should flag: ${s}`);
  for (const s of good) assert.ok(!MATERIAL_CLONE.test(s), `should allow: ${s}`);
});

// ---- behaviour check on a Babylon NullEngine scene ----
// seeThrough() and plugMaterial() only run when window exists (browser). Node tests have no window, so set one here.
if (typeof globalThis.window === "undefined") globalThis.window = globalThis;

let env, pieces, scene, theme, edging, bridgeMesh, bridgeParts;

before(async () => {
  env = await loadMikoyEnv();
  pieces = await import("../src/world/pieces.js");
  const { ribbonParts } = await import("../src/world/chunks.js");
  const { assembleStage } = await import("../src/world/assemble.js");
  const { THEMES } = await import("../src/world/themes.js");
  const { readFileSync: rf } = await import("node:fs");
  theme = THEMES.forest;
  scene = new env.Scene(new env.NullEngine());
  // Attach the see-through plugin to the shared edging material first (the state the owner's game was in).
  edging = pieces.edgingMaterial(scene);
  pieces.seeThrough(edging);
  // A real bridge ribbon from the forest stage (not a made-up part).
  const raw = JSON.parse(rf(new URL("../public/stages/forest.json", import.meta.url), "utf8"));
  const stage = assembleStage(raw);
  const bridgeDef = (stage.pieces || []).find((p) => p.type === "ribbon" && p.bridge);
  bridgeParts = bridgeDef ? ribbonParts(bridgeDef) : [];
});

test("forest stage has a bridge ribbon to build (test precondition)", () => {
  assert.ok(bridgeParts.length > 0, "no bridge ribbon part found in public/stages/forest.json");
  assert.ok(bridgeParts[0].bridge === true);
});

test("seeThrough() plugs the edging material with the SeeThrough plugin (precondition)", () => {
  assert.ok(edging.pluginManager, "edging material has no plugin manager");
  const names = edging.pluginManager._plugins.map((p) => p.name);
  assert.ok(names.includes("SeeThrough"), `plugins on edging: ${names.join(",")}`);
});

test("control: cloning a plugged material throws in this setup (why the rule exists)", () => {
  // Documents the Babylon behaviour behind T48. If Babylon ever registers the plugin classes, this may stop throwing;
  // that would not make the rule wrong, so the check is informational only when it does not throw.
  let threw = null;
  try { edging.clone("control-clone"); } catch (e) { threw = e; }
  if (threw) assert.match(String(threw.message || threw), /SeeThroughPlugin|not found|Instantiate/i);
  else console.log("note: clone of plugged edging did not throw in this environment");
});

test("building a bridge ribbon part with a plugged edging material does not throw (T48)", () => {
  assert.doesNotThrow(() => {
    bridgeMesh = pieces.buildRibbonPart(scene, bridgeParts[0], theme, 0, {});
  });
  assert.ok(Array.isArray(bridgeMesh) && bridgeMesh.length > 0, "buildRibbonPart returned no meshes");
});

test("the bridge mesh material is not the edging material (T48)", () => {
  const withMat = bridgeMesh.filter((m) => m.material);
  assert.ok(withMat.length > 0, "no bridge mesh has a material");
  for (const m of withMat) {
    assert.notStrictEqual(m.material, edging, `mesh ${m.name} uses the plugged edging material`);
  }
});

test("the bridge material is built fresh (not a clone): none of our plugins are attached", () => {
  // Babylon adds its own DetailMap plugin to every StandardMaterial, so only our two plugin names are checked.
  const m = bridgeMesh[bridgeMesh.length - 1].material;
  const names = m.pluginManager ? m.pluginManager._plugins.map((p) => p.name) : [];
  const ours = names.filter((n) => n === "SeeThrough" || n === "NearShadow");
  assert.deepEqual(ours, [], `bridge material has our plugins: ${names.join(",")}`);
});

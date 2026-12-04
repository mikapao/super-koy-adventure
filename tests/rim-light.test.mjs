// Rim light (T22, design section 4): buildLight() in src/world/pieces.js adds a soft "rim" DirectionalLight
// next to the sun. Checked here as parameters on a Babylon NullEngine scene (no rendering, no brightness check).
// Brightness feel and Mikoy's back lighting are browser checks, see the report.
// Run: node --test tests/rim-light.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadMikoyEnv } from "./babylon-node.mjs";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

async function lightsOnScene() {
  const env = await loadMikoyEnv();
  const { buildLight } = await import("../src/world/pieces.js");
  const scene = new env.Scene(new env.NullEngine());
  buildLight(scene, cfg.world);
  return { scene, byName: Object.fromEntries(scene.lights.map((l) => [l.name, l])) };
}

// T42: buildLight now also adds a third light, "sky" (HemisphericLight), so the count is 3 (sun, rim, sky).
test("rim light: buildLight adds a second directional light named rim, next to sun", async () => {
  const { scene, byName } = await lightsOnScene();
  assert.equal(scene.lights.length, 3, `lights=${scene.lights.map((l) => l.name)}`);
  assert.ok(byName.sun && byName.rim, `names=${Object.keys(byName)}`);
  assert.equal(byName.rim.getClassName(), "DirectionalLight");
});

test("rim light: soft (intensity 0.3), white, no specular highlight", async () => {
  const { byName } = await lightsOnScene();
  assert.ok(near(byName.rim.intensity, 0.3), `intensity=${byName.rim.intensity}`);
  assert.equal(byName.rim.diffuse.toHexString().toLowerCase(), "#ffffff");
  assert.equal(byName.rim.specular.toHexString().toLowerCase(), "#000000");
});

test("rim light: direction is (0.2,-0.5,1) normalised, so it comes from behind and above the camera", async () => {
  const { byName } = await lightsOnScene();
  const d = byName.rim.direction;
  const len = Math.hypot(0.2, -0.5, 1);
  assert.ok(near(d.x, 0.2 / len, 1e-5) && near(d.y, -0.5 / len, 1e-5) && near(d.z, 1 / len, 1e-5), JSON.stringify(d));
  assert.ok(d.z > 0 && d.y < 0, "light should travel away from the camera (+z) and downwards");
});

test("rim light: the sun light is unchanged by the rim (intensity 0.9, config colour)", async () => {
  const { byName } = await lightsOnScene();
  assert.ok(near(byName.sun.intensity, 0.9), `sun intensity=${byName.sun.intensity}`);
  assert.equal(byName.sun.diffuse.toHexString().toLowerCase(), cfg.world.lightColor.toLowerCase());
});

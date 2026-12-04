// T42 checks: the "sky" HemisphericLight from buildLight (src/world/pieces.js), the per-theme `light` entries
// (src/world/themes.js), and applyTheme (src/world/stage.js) applying them to the "sun" and "sky" lights.
// Parameters only on a Babylon NullEngine scene (no rendering). Run: node --test tests/t42-sky-light.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadMikoyEnv } from "./babylon-node.mjs";
import { THEMES } from "../src/world/themes.js";

const HEX = /^#[0-9a-f]{6}$/i;
const near = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol;

// applyTheme writes document.body.style.background. Stub it only if no document exists (Node has none).
if (!globalThis.document) globalThis.document = { body: { style: {} } };

async function sceneWithLights() {
  const env = await loadMikoyEnv();
  const { buildLight } = await import("../src/world/pieces.js");
  const cfg = JSON.parse((await import("node:fs")).readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
  const scene = new env.Scene(new env.NullEngine());
  buildLight(scene, cfg.world);
  return { env, scene };
}

// ---- buildLight: the sky light ----

test("t42 sky light: buildLight adds a HemisphericLight named sky pointing up", async () => {
  const { scene } = await sceneWithLights();
  const sky = scene.getLightByName("sky");
  assert.ok(sky, `names=${scene.lights.map((l) => l.name)}`);
  assert.equal(sky.getClassName(), "HemisphericLight");
  assert.ok(near(sky.direction.x, 0) && near(sky.direction.y, 1) && near(sky.direction.z, 0), JSON.stringify(sky.direction));
});

test("t42 sky light: no specular highlight", async () => {
  const { scene } = await sceneWithLights();
  assert.equal(scene.getLightByName("sky").specular.toHexString().toLowerCase(), "#000000");
});

test("t42 sky light: forest sky colour #c9ffdc from above and ground colour #b8c27a from below", async () => {
  const { scene } = await sceneWithLights();
  const sky = scene.getLightByName("sky");
  assert.equal(sky.diffuse.toHexString().toLowerCase(), "#c9ffdc");
  assert.equal(sky.groundColor.toHexString().toLowerCase(), "#b8c27a");
});

test("t42 sky light: default intensity 0.3", async () => {
  const { scene } = await sceneWithLights();
  assert.ok(near(scene.getLightByName("sky").intensity, 0.3), `intensity=${scene.getLightByName("sky").intensity}`);
});

test("t42 sky light: sun and rim are still present with their T22/M1 values", async () => {
  const { scene } = await sceneWithLights();
  assert.ok(near(scene.getLightByName("sun").intensity, 0.9));
  assert.ok(near(scene.getLightByName("rim").intensity, 0.3));
});

// ---- THEMES: each theme has a valid light entry ----

const THEME_NAMES = ["forest", "snow", "candy"];

for (const name of THEME_NAMES) {
  test(`t42 themes: ${name} has a light entry with a finite 3-number sunDir`, () => {
    const light = THEMES[name].light;
    assert.ok(light, `${name} has no light entry`);
    assert.ok(Array.isArray(light.sunDir) && light.sunDir.length === 3, JSON.stringify(light.sunDir));
    for (const v of light.sunDir) assert.ok(Number.isFinite(v), `sunDir value ${v}`);
    assert.ok(Math.hypot(...light.sunDir) > 0.5, "sunDir has a real length");
    assert.ok(light.sunDir[1] < 0, "sun shines downwards (y < 0)");
  });

  test(`t42 themes: ${name} light colours are valid hex (sunColor, sky, ground)`, () => {
    const light = THEMES[name].light;
    for (const key of ["sunColor", "sky", "ground"]) {
      assert.ok(HEX.test(light[key]), `${name}.light.${key}=${light[key]}`);
    }
  });

  test(`t42 themes: ${name} intensities are finite and in a sane range`, () => {
    const light = THEMES[name].light;
    // Sane range (chosen by T42 Tester, not in the design): sun 0 < x <= 1.5, sky 0 <= x <= 1.
    assert.ok(Number.isFinite(light.sunIntensity) && light.sunIntensity > 0 && light.sunIntensity <= 1.5, `sunIntensity=${light.sunIntensity}`);
    assert.ok(Number.isFinite(light.hemiIntensity) && light.hemiIntensity >= 0 && light.hemiIntensity <= 1, `hemiIntensity=${light.hemiIntensity}`);
  });
}

test("t42 themes: forest light values match the T42 coder notes", () => {
  const l = THEMES.forest.light;
  assert.deepEqual(l.sunDir, [-0.55, -0.82, -0.35]);
  assert.equal(l.sunColor, "#ffecc8");
  assert.ok(near(l.sunIntensity, 0.85));
  assert.equal(l.sky, "#c9ffdc");
  assert.equal(l.ground, "#b8c27a");
  assert.ok(near(l.hemiIntensity, 0.3));
});

// ---- applyTheme: pushes theme.light into the "sun" and "sky" lights ----

async function applied(themeName) {
  const { applyTheme } = await import("../src/world/stage.js");
  const { env, scene } = await sceneWithLights();
  applyTheme(THEMES[themeName], scene);
  return { env, scene, sun: scene.getLightByName("sun"), sky: scene.getLightByName("sky"), light: THEMES[themeName].light };
}

for (const name of THEME_NAMES) {
  test(`t42 applyTheme: ${name} sets the sun direction, colour and intensity`, async () => {
    const { sun, light } = await applied(name);
    const len = Math.hypot(...light.sunDir);
    const d = sun.direction;
    assert.ok(
      near(d.x, light.sunDir[0] / len) && near(d.y, light.sunDir[1] / len) && near(d.z, light.sunDir[2] / len),
      `direction=${JSON.stringify(d)}`,
    );
    assert.equal(sun.diffuse.toHexString().toLowerCase(), light.sunColor.toLowerCase());
    assert.ok(near(sun.intensity, light.sunIntensity), `sun intensity=${sun.intensity}`);
  });

  test(`t42 applyTheme: ${name} sets the sky colours and intensity`, async () => {
    const { sky, light } = await applied(name);
    assert.equal(sky.diffuse.toHexString().toLowerCase(), light.sky.toLowerCase());
    assert.equal(sky.groundColor.toHexString().toLowerCase(), light.ground.toLowerCase());
    assert.ok(near(sky.intensity, light.hemiIntensity), `sky intensity=${sky.intensity}`);
  });
}

test("t42 applyTheme: forest sun is lower in the sky than the config sun (less steep, late morning)", async () => {
  const { sun } = await applied("forest");
  const cfg = JSON.parse((await import("node:fs")).readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
  const c = cfg.world.lightDirection;
  const configY = c[1] / Math.hypot(...c); // about -0.894 (steeper)
  // Forest y is about -0.783: closer to the horizon, so its y is greater (less negative) than the config value.
  assert.ok(sun.direction.y > configY, `forest y=${sun.direction.y}, config y=${configY}`);
  assert.ok(near(sun.direction.y, -0.783, 1e-3), `forest y=${sun.direction.y}`);
});

test("t42 applyTheme: a scene without sun or sky lights does not throw", async () => {
  const { applyTheme } = await import("../src/world/stage.js");
  const env = await loadMikoyEnv();
  const scene = new env.Scene(new env.NullEngine());
  assert.doesNotThrow(() => applyTheme(THEMES.forest, scene));
});

test("t42 applyTheme: a theme with no light entry leaves the lights unchanged", async () => {
  const { applyTheme } = await import("../src/world/stage.js");
  const { scene } = await sceneWithLights();
  const sun = scene.getLightByName("sun");
  const before = { dir: sun.direction.clone(), intensity: sun.intensity, colour: sun.diffuse.toHexString() };
  applyTheme({ sky: ["#000000", "#ffffff"], fog: null }, scene);
  assert.equal(sun.intensity, before.intensity);
  assert.equal(sun.diffuse.toHexString(), before.colour);
  assert.ok(near(sun.direction.x, before.dir.x) && near(sun.direction.y, before.dir.y) && near(sun.direction.z, before.dir.z));
});

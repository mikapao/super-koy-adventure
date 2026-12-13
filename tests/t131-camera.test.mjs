// T131 (owner 2026-12-13): after a boss fight the camera is at once the normal follow camera, locked on Mikha (no glide from the fight
// camera's angle). Source check on src/main.js (the camera lives in the Babylon part); the headless run is in team/reports/T131-shots/.
// Run: node --test tests/t131-camera.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const body = (name) => {
  const i = src.indexOf(`async function ${name}(`);
  assert.ok(i >= 0, `${name} exists`);
  const j = src.indexOf("\n  }\n", i);
  return src.slice(i, j);
};

for (const name of ["endWolfFight", "endBossFight"]) {
  test(`${name}: the camera snaps to the follow camera before the first play frame after the end scenes`, () => {
    const b = body(name);
    const play = b.lastIndexOf('setState("playing")'), snap = b.lastIndexOf("snapCamera = true");
    assert.ok(play > 0, "goes back to play");
    assert.ok(snap > 0 && snap < play, "snapCamera = true is set before setState(\"playing\")");
    assert.ok(b.indexOf("story.play", 0) < snap, "after the outro scenes");
  });
}

test("endWolfFight: the fight is marked done before play resumes, so the fight camera is off on the first play frame", () => {
  const b = body("endWolfFight");
  assert.ok(b.indexOf("W.done = true") > 0 && b.indexOf("W.done = true") < b.lastIndexOf('setState("playing")'));
  assert.match(src, /function wolfFighting\(\) \{\s*if \(!wolfRun \|\| wolfRun\.done\) return false;/);
  assert.match(src, /const wolfCamOn = \(\) => wolfFighting\(\);/);
});

test("the follow camera jumps (no smoothing) on a snap", () => {
  const i = src.indexOf("function updateCamera(");
  const u = src.slice(i, src.indexOf("\n  }\n", i));
  assert.match(u, /if \(snapCamera\) \{\s*cam\.position\.copyFrom\(desired\);\s*camLook\.copyFrom\(look\);\s*snapCamera = false;/);
});

test("all hearts lost in a fight: the respawn snaps the camera too (respawnAt sets snapCamera)", () => {
  const i = src.indexOf("function respawnAt(");
  assert.match(src.slice(i, src.indexOf("\n  }\n", i)), /snapCamera = true;/);
});

test("summit lake: the follow camera is straight behind her on the plateau (lateralFollow 1), back to normal 6 m beyond its edge", async () => {
  const { lakeLateralFollow, LAKE_FOLLOW } = await import("../src/logic/camera.js");
  const { cameraTarget } = await import("../src/logic/rail.js");
  const lake = { x: 0, z: 0, plateau: 22 };
  assert.equal(lakeLateralFollow(0.5, { x: 0, z: 0 }, lake), 1);
  assert.equal(lakeLateralFollow(0.5, { x: 21.9, z: 0 }, lake), 1);
  assert.ok(Math.abs(lakeLateralFollow(0.5, { x: 25, z: 0 }, lake) - 0.75) < 1e-9, "half way along the ramp");
  assert.equal(lakeLateralFollow(0.5, { x: 22 + LAKE_FOLLOW.ramp, z: 0 }, lake), 0.5);
  assert.equal(lakeLateralFollow(0.5, { x: 100, z: 0 }, lake), 0.5);
  assert.equal(lakeLateralFollow(0.5, { x: 0, z: 0 }, null), 0.5, "no lake: unchanged");
  // with it, a rail camera over a straight rail along +z keeps her in the middle of the view even 8 m off the rail
  const rail = [[0, 0, -50], [0, 0, 50]], feet = { x: 8, y: 0, z: 0 };
  const spec = { distance: 4, height: 2.2, lookAhead: 2.5, lookHeight: 0.3, lateralFollow: lakeLateralFollow(0.5, feet, lake) };
  const t = cameraTarget(rail, feet, spec);
  const view = Math.atan2(t.lookAt.x - t.position.x, t.lookAt.z - t.position.z), toHer = Math.atan2(feet.x - t.position.x, feet.z - t.position.z);
  assert.ok(Math.abs(view - toHer) < 1e-9, "she is straight ahead of the camera");
});

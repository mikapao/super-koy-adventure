// T06 rail guard (T05 finding): closestOnRail and cameraTarget must not throw on a rail with fewer
// than 2 distinct points, and railPointAt (used inside cameraTarget) interpolates y along a slope.
// Pure logic, no Babylon. Run: node --test tests/rail-guard.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closestOnRail, cameraTarget } from "../src/logic/rail.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const PLAYER = { x: 1, y: 2, z: 3 };
const finite = (v) => Number.isFinite(v);
const allFinite = (o) => Object.values(o).every((v) => finite(v));

// ---- degenerate rails: must not throw ----

test("rail guard: an empty rail does not throw from closestOnRail or cameraTarget", () => {
  let c;
  assert.doesNotThrow(() => { c = closestOnRail([], PLAYER); });
  assert.ok(allFinite(c.point) && finite(c.t), "closestOnRail returns finite numbers");
  assert.deepEqual(c.tangent, { x: 0, y: 0, z: 1 }, "tangent falls back to +z");
  let cam;
  assert.doesNotThrow(() => { cam = cameraTarget([], PLAYER, cfg); });
  assert.ok(allFinite(cam.position) && allFinite(cam.lookAt), "cameraTarget returns finite positions");
});

test("rail guard: a single-point rail does not throw and stays at that point", () => {
  const rail = [[4, 1.5, 6]];
  let c;
  assert.doesNotThrow(() => { c = closestOnRail(rail, PLAYER); });
  assert.deepEqual(c.point, { x: 4, y: 1.5, z: 6 });
  assert.equal(c.t, 0);
  assert.deepEqual(c.tangent, { x: 0, y: 0, z: 1 });
  let cam;
  assert.doesNotThrow(() => { cam = cameraTarget(rail, PLAYER, cfg); });
  assert.ok(allFinite(cam.position) && allFinite(cam.lookAt), "camera positions are finite");
});

test("rail guard: a rail of duplicate points does not throw", () => {
  const rail = [[2, 0, 2], [2, 0, 2], [2, 0, 2]];
  let c, cam;
  assert.doesNotThrow(() => { c = closestOnRail(rail, PLAYER); });
  assert.doesNotThrow(() => { cam = cameraTarget(rail, PLAYER, cfg); });
  assert.ok(allFinite(c.point) && finite(c.t), "closestOnRail finite");
  assert.ok(allFinite(cam.position) && allFinite(cam.lookAt), "cameraTarget finite");
  assert.equal(c.point.x, 2);
  assert.equal(c.point.z, 2);
});

test("rail guard: a rail with a repeated point followed by a real leg still projects onto the leg", () => {
  const rail = [[0, 0, 0], [0, 0, 0], [0, 0, 10]];
  const c = closestOnRail(rail, { x: 1, y: 0, z: 4 });
  assert.ok(Math.abs(c.t - 4) < 1e-9, `t=${c.t}`);
  assert.ok(Math.abs(c.point.z - 4) < 1e-9 && Math.abs(c.point.x) < 1e-9, JSON.stringify(c.point));
});

test("rail guard: a rail that is 2 points but the same place does not divide by zero in cameraTarget", () => {
  const rail = [[0, 0, 0], [0, 0, 0]];
  const cam = cameraTarget(rail, { x: 0, y: 0, z: 0 }, cfg);
  assert.ok(allFinite(cam.position) && allFinite(cam.lookAt));
});

// ---- y interpolation (rail y along a slope) ----

test("rail guard: closestOnRail interpolates y along a sloped leg (halfway up at the midpoint)", () => {
  const rail = [[0, 0, 0], [0, 4, 10]];
  const c = closestOnRail(rail, { x: 0, y: 99, z: 5 });
  assert.ok(Math.abs(c.point.y - 2) < 1e-9, `point.y=${c.point.y}`);
});

test("rail guard: y is interpolated by horizontal arc length, not by the player's y", () => {
  const rail = [[0, 0, 0], [0, 0, 10], [0, 6, 20]];
  const c = closestOnRail(rail, { x: 0, y: -50, z: 15 });
  assert.ok(Math.abs(c.point.y - 3) < 1e-9, `point.y=${c.point.y}`);
});

test("rail guard: cameraTarget on a sloped rail gives finite positions that follow the rail forward", () => {
  // cameraTarget reads the rail's y only through the arc-length walk in railPointAt. Its outputs
  // use the player's y for height, so the observable check is that a slope neither breaks the
  // position nor moves the camera off the rail's xz line.
  const rail = [[0, 0, 0], [0, 0, 10], [0, 4, 30]];
  const cam = cameraTarget(rail, { x: 0, y: 0, z: 18 }, cfg);
  assert.ok(allFinite(cam.position) && allFinite(cam.lookAt), "finite");
  assert.ok(Math.abs(cam.position.x) < 1e-9 && cam.position.z < 18, `camera behind the player on the rail (${JSON.stringify(cam.position)})`);
  assert.ok(cam.lookAt.z > 18, `camera looks forward (${JSON.stringify(cam.lookAt)})`);
});

test("rail guard: the forest rail gives a finite point.y at every arc length from its start to its end", () => {
  const forest = JSON.parse(readFileSync(new URL("../public/stages/forest-greybox.json", import.meta.url), "utf8"));
  const rail = forest.rail.map((p) => [p.x, p.y || 0, p.z]);
  for (let z = 0; z <= 205; z += 0.5) {
    const c = closestOnRail(rail, { x: 0, y: 0, z });
    assert.ok(finite(c.point.y), `point.y not finite at z=${z}`);
  }
  // The ramp at the end climbs from y=0 at x=38 to y=4 at x=56 along z=205.
  const top = closestOnRail(rail, { x: 56, y: 0, z: 205 });
  assert.ok(Math.abs(top.point.y - 4) < 1e-9, `y at ramp top ${top.point.y}`);
});

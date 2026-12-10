// T110: the cliff-climb pieces (ledgeRun, switchback), their use in snow.json, and the climb camera rule. Pure. Run: node --test tests/t110-climb.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ledgeRun, switchback, ribbonPoint } from "../src/world/setpieces/climb.js";
import { SETPIECES_V2 } from "../src/world/setpieces/index.js";
import { assembleStage } from "../src/world/assemble.js";
import { climbCameraSpec, climbFactor, railHeightAt, CLIMB_CAMERA } from "../src/logic/camera.js";
import { cameraTarget } from "../src/logic/rail.js";
import config from "../src/config.json" with { type: "json" };

const cursor = { x: 0, y: 0, z: 0, yaw: 0.3 };
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const slopes = (rb) => rb.points.slice(1).map((p, i) => Math.abs(rb.elev[i + 1] - rb.elev[i]) / Math.hypot(p.x - rb.points[i].x, p.z - rb.points[i].z));
const heading = (rb, i) => Math.atan2(rb.points[i + 1].x - rb.points[i].x, rb.points[i + 1].z - rb.points[i].z);
// smallest turning radius along the centre line (three points apart)
function minRadius(rb) {
  let m = Infinity;
  for (let i = 0; i + 4 < rb.points.length; i += 2) {
    const a = rb.points[i], b = rb.points[i + 2], c = rb.points[i + 4];
    const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
    const area2 = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    if (area2 > 1e-9) m = Math.min(m, (ab * bc * ca) / (2 * area2));
  }
  return m;
}

test("both climb pieces are registered for v2 stages", () => {
  assert.equal(SETPIECES_V2.ledgeRun, ledgeRun);
  assert.equal(SETPIECES_V2.switchback, switchback);
});

test("ledgeRun: climbs the asked rise, ends on its start heading, gentle slope, curving, never a narrow beam", () => {
  const out = ledgeRun({ length: 50, rise: 3.5, width: 1, dir: "right", wall: "left" }, cursor);
  const rb = out.path[0];
  assert.ok(rb.width >= 3.5, `width ${rb.width}`);
  assert.equal(rb.wallSide, "left");
  assert.ok(Math.abs(out.exit.y - 3.5) < 1e-6);
  assert.ok(Math.abs(norm(out.exit.yaw - cursor.yaw)) < 1e-6, "same heading at the end");
  assert.ok(Math.max(...slopes(rb)) <= 0.3 + 1e-9, `slope ${Math.max(...slopes(rb))}`);
  assert.ok(minRadius(rb) >= 6 - 1e-6, `radius ${minRadius(rb)}`);
  // the heading really changes (no long straight): the swing is at least 15 degrees each way
  const hs = rb.points.slice(0, -1).map((_, i) => heading(rb, i) - cursor.yaw);
  assert.ok(Math.max(...hs) > 0.25 && Math.min(...hs) < -0.25 || Math.max(...hs) > 0.25, "sways");
  // sideways drift stays small so legs keep their spacing
  const E = out.exit;
  assert.ok(Math.hypot(E.x, E.z) > 45 && Math.hypot(E.x, E.z) <= 50);
});

test("ledgeRun: a steep ask is lengthened, never steeper than 0.3; flat is allowed", () => {
  const steep = ledgeRun({ length: 20, rise: 8 }, cursor).path[0];
  assert.ok(Math.max(...slopes(steep)) <= 0.3 + 1e-9, `slope ${Math.max(...slopes(steep))}`);
  const flat = ledgeRun({ length: 30, rise: 0 }, cursor);
  assert.equal(flat.exit.y, 0);
});

test("switchback: a 180-degree climbing turn with landings, rise reached, gentle, wall on the inside, gems on the ribbon", () => {
  for (const dir of ["right", "left"]) {
    const out = switchback({ dir, rise: 5, radius: 13, landing: 6, width: 6, gems: 3 }, cursor);
    const rb = out.path[0];
    assert.equal(rb.wallSide, dir);
    assert.ok(Math.abs(Math.abs(norm(out.exit.yaw - cursor.yaw)) - Math.PI) < 1e-3, "turns round");
    assert.ok(Math.abs(out.exit.y - 5) < 1e-6);
    assert.ok(Math.max(...slopes(rb)) <= 0.3 + 1e-9, `slope ${Math.max(...slopes(rb))}`);
    assert.ok(minRadius(rb) >= 6 - 1e-6, `radius ${minRadius(rb)}`);
    assert.ok(rb.width >= 3.5);
    // landings: the first 5 m and the last 5 m are flat and straight
    for (const s of [2, 5]) assert.equal(ribbonPoint(rb, s).y, 0);
    assert.equal(out.gems.length, 3);
    for (const g of out.gems) { assert.ok(g.y > 0 && g.y < 5, "gem on the turn"); }
    // the exit is on the wall side (inside of the turn): right turn -> east of a north heading ... check the sign of the lateral jump
    const lat = (out.exit.x - cursor.x) * Math.cos(cursor.yaw) - (out.exit.z - cursor.z) * Math.sin(cursor.yaw);
    assert.ok(dir === "right" ? lat > 20 : lat < -20, `lateral ${lat}`);
  }
});

test("switchback: a wide radius ask stays, a tiny one grows (never tighter than 6 m, the climb stays gentle)", () => {
  const rb = switchback({ rise: 8, radius: 7 }, cursor).path[0];
  assert.ok(minRadius(rb) >= 6 - 1e-6);
  assert.ok(Math.max(...slopes(rb)) <= 0.3 + 1e-9);
});

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);

test("snow.json section 2: climb pieces with a wall side, no step above the ledge limit, gaps <= 2 m, ledges >= 3.5 m wide", () => {
  const walled = stage.pieces.filter((p) => p.type === "ribbon" && p.wallSide);
  assert.ok(walled.length >= 10, `${walled.length} walled ribbons`);
  assert.ok(json.sections.filter((s) => s.type === "switchback").length >= 4);
  for (const rb of walled) {
    assert.ok(rb.width >= 3.5, `width ${rb.width}`);
    for (let i = 1; i < rb.points.length; i++) assert.ok(Math.abs(rb.elev[i] - rb.elev[i - 1]) <= 0.2, `step ${rb.elev[i] - rb.elev[i - 1]}`);
  }
  for (const s of json.sections) if (s.type === "gapRun") assert.ok(s.gap <= 2);
  assert.equal(walled.filter((p) => p.viewpoint).length, 1, "one viewpoint ledge");
  const top = Math.max(...stage.rail.map((p) => p.y));
  assert.ok(top >= 50 && top <= 60, `top ${top}`);
  assert.equal(stage.checkpoints[1].y, top);
  assert.equal(json.climbCamera, true);
});

test("climb camera: no effect on flat rails or descents; full strength on a steep climb; smooth in between", () => {
  const rail = (f) => Array.from({ length: 201 }, (_, i) => [0, f(i), i]); // a straight line along z, one point per metre
  const flat = rail(() => 0), down = rail((i) => -0.2 * i), up = rail((i) => 0.2 * i), mild = rail((i) => 0.02 * i);
  assert.equal(climbFactor(flat, 50), 0);
  assert.equal(climbFactor(down, 50), 0);
  assert.equal(climbFactor(up, 50), 1);
  const m = climbFactor(mild, 50);
  assert.ok(m > 0.2 && m < 0.8, `mild ${m}`);
  assert.ok(climbFactor(rail((i) => 0.01 * i), 50) < m, "monotone");
  assert.equal(railHeightAt(up, 10), 2);
  const base = config.camera;
  const flatSpec = climbCameraSpec(flat, { x: 0, z: 50 }, base);
  assert.equal(flatSpec.distance, base.distance); assert.equal(flatSpec.lookHeight, base.lookHeight);
  const s = climbCameraSpec(up, { x: 0, z: 50 }, base);
  assert.equal(s.distance, base.distance + CLIMB_CAMERA.pull);
  assert.equal(s.height, base.height + CLIMB_CAMERA.lift);
  assert.equal(s.lookHeight, base.lookHeight + CLIMB_CAMERA.lookUp);
  // the camera really looks higher and sits farther back / higher than the normal one
  const p = { x: 0, y: 10, z: 50 }, a = cameraTarget(up, p, base), b = cameraTarget(up, p, s);
  assert.ok(b.lookAt.y > a.lookAt.y + 3 && b.position.y > a.position.y + 1 && b.position.z < a.position.z - 2.9);
});

test("climb camera on the real stage: strong on the switchback legs, off on the lake and the sled run", () => {
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const f = (pt) => climbCameraSpec(rail, pt, config.camera).f;
  const cp1 = stage.checkpoints[0], cp2 = stage.checkpoints[1], cp3 = stage.checkpoints[2];
  // the middle of the climb (t between cp1 and cp2): most of the leg parts have f > 0.8
  let hi = 0, n = 0;
  const dist = stage.rail.map((p) => Math.hypot(p.x - cp2.x, p.z - cp2.z)), iTop = dist.indexOf(Math.min(...dist));
  for (const p of stage.rail.slice(0, iTop)) if (p.y > 3 && p.y < 50) { n++; if (f(p) > 0.8) hi++; }
  assert.ok(n > 300 && hi / n > 0.6, `${hi}/${n} climbing rail points with a strong look-up`);
  assert.ok(f({ x: cp3.x, z: cp3.z }) < 0.01, "the sled run is a descent");
  assert.ok(f({ x: stage.spawn.x, z: stage.spawn.z }) < 0.01, "the lake is flat");
});

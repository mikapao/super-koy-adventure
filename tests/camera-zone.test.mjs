// T139b: camera zones on rail stages (src/logic/camera.js inCameraZone / cameraZoneAt / stepCameraZone / zoneCameraSpec / blendCameraTargets;
// main.js updateCamera): inside a zone of the stage file the area-style follow camera takes over from the rail camera, blended over
// ZONE_CAMERA.blend s both ways (eased, never a snap), turnable; other stages (no `cameraZones`) are unchanged. Spoke 4's courtyard zone
// covers its floor (and the seals, the terrace), not the bridge or the steps; in it the camera keeps her near the middle of the view on the
// way to every seal; the hand-over from the rail camera on the steps moves the camera smoothly.
// Run: node --test tests/camera-zone.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { inCameraZone, cameraZoneAt, stepCameraZone, zoneCameraSpec, blendCameraTargets, areaCameraTarget, ZONE_CAMERA, AREA_CAMERA, HUB_CAMERA } from "../src/logic/camera.js";
import { cameraTarget } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const DT = 1 / 60;
const RECT = { id: "r", rect: { x: 10, z: 5, w: 4, d: 8, yaw: Math.PI / 2 }, y0: 0, y1: 3, view: 90 }; // (turned: 8 m along x, 4 m along z)
const POLY = { id: "p", poly: [[0, 0], [10, 0], [10, 10], [0, 10]], view: 0 };

test("camera zone: a rect (turned like an obox) or a polygon, with an optional height range; the first zone that holds the point", () => {
  assert.ok(inCameraZone(RECT, { x: 13.9, y: 1, z: 6.9 }), "inside the turned rect");
  assert.ok(!inCameraZone(RECT, { x: 10, y: 1, z: 7.5 }), "outside across it (4 m wide along z)");
  assert.ok(!inCameraZone(RECT, { x: 10, y: 3.5, z: 5 }) && !inCameraZone(RECT, { x: 10, y: -0.1, z: 5 }), "above / below its heights");
  assert.ok(inCameraZone(POLY, { x: 5, y: 99, z: 5 }) && !inCameraZone(POLY, { x: 10.1, y: 0, z: 5 }) && !inCameraZone(POLY, { x: -1, y: 0, z: 5 }));
  assert.ok(!inCameraZone(null, { x: 0, y: 0, z: 0 }) && !inCameraZone(POLY, null) && !inCameraZone({ id: "none" }, { x: 0, y: 0, z: 0 }));
  assert.equal(cameraZoneAt([RECT, POLY], { x: 5, y: 1, z: 5 }), POLY);
  assert.equal(cameraZoneAt([RECT, POLY], { x: 12, y: 1, z: 5 }), RECT);
  assert.equal(cameraZoneAt([], { x: 5, y: 1, z: 5 }), null);
  assert.equal(cameraZoneAt(undefined, { x: 5, y: 1, z: 5 }), null);
});

test("camera zone: the hand-over blends in over ZONE_CAMERA.blend s (eased, small steps, no snap) and back out the same way; a snap jumps; `entered` once", () => {
  assert.ok(ZONE_CAMERA.blend >= 0.4 && ZONE_CAMERA.blend <= 1.0, "about 0.6 s");
  let S = null, t = 0, prevW = 0, maxStep = 0, entered = 0;
  const inP = { x: 5, y: 0, z: 5 }, outP = { x: 20, y: 0, z: 5 };
  S = stepCameraZone(S, [POLY], outP, DT);
  assert.deepEqual([S.zone, S.k, S.w, S.entered], [null, 0, 0, false], "outside: rail camera only");
  while (S.k < 1 && t < 5) { S = stepCameraZone(S, [POLY], inP, DT); t += DT; maxStep = Math.max(maxStep, S.w - prevW); prevW = S.w; if (S.entered) entered++; assert.equal(S.zone, POLY); }
  assert.ok(Math.abs(t - ZONE_CAMERA.blend) < 2 * DT, `in after ${t.toFixed(2)} s`);
  assert.equal(entered, 1, "entered once");
  assert.ok(maxStep < 0.06, `eased: the weight never jumps (largest step ${maxStep.toFixed(3)})`);
  t = 0;
  while (S.k > 0 && t < 5) { S = stepCameraZone(S, [POLY], outP, DT); t += DT; if (S.k > 0) assert.equal(S.zone, POLY, "the zone is kept while it blends out"); }
  assert.ok(Math.abs(t - ZONE_CAMERA.blend) < 2 * DT && S.zone === null && S.w === 0, "out again after the same time, back to the rail camera");
  assert.equal(stepCameraZone(null, [POLY], inP, DT, { snap: true }).w, 1, "a respawn / teleport inside: at once");
  assert.equal(stepCameraZone({ zone: POLY, k: 1, w: 1 }, [POLY], outP, DT, { snap: true }).w, 0, "a respawn outside: at once");
  // a short visit: half in, then out: it turns round where it is (no jump)
  S = null; for (let i = 0; i < 18; i++) S = stepCameraZone(S, [POLY], inP, DT);
  const mid = S.w; S = stepCameraZone(S, [POLY], outP, DT);
  assert.ok(S.w < mid && mid - S.w < 0.06 && S.zone === POLY);
});

test("camera zone: the area spec inside (AREA + HUB + ZONE_CAMERA + the zone's own camera, its view heading or the turned one); a blend of two targets", () => {
  const sp = zoneCameraSpec({ view: 74, camera: { distance: 8 } });
  assert.equal(sp.yaw, 74); assert.equal(sp.distance, 8); assert.equal(sp.height, ZONE_CAMERA.height); assert.equal(sp.fov, HUB_CAMERA.fov); assert.equal(sp.turnDamping, AREA_CAMERA.turnDamping);
  assert.equal(zoneCameraSpec({ view: 74 }, 120).yaw, 120, "turned by hand");
  const a = { position: { x: 0, y: 0, z: 0 }, lookAt: { x: 1, y: 1, z: 1 } }, b = { position: { x: 10, y: 4, z: -2 }, lookAt: { x: 3, y: 3, z: 3 } };
  assert.deepEqual(blendCameraTargets(a, b, 0), a); assert.deepEqual(blendCameraTargets(a, b, 1), b);
  assert.deepEqual(blendCameraTargets(a, b, 0.5), { position: { x: 5, y: 2, z: -1 }, lookAt: { x: 2, y: 2, z: 2 } });
});

test("camera zones: only Spoke 4 and the castle have them (every other stage file is unchanged); main.js hands over and back, the zone camera is turnable", () => {
  const dir = new URL("../public/stages/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const j = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    if (f === "candy-s4.json") assert.equal(j.cameraZones.length, 1, "the courtyard");
    else if (f === "candy-castle.json") assert.deepEqual(j.cameraZones.map((z) => z.id), ["door", "hall"], "T161: the forecourt's door view and the theatre");
    else assert.equal(j.cameraZones, undefined, `${f}: no camera zones`);
  }
  const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  assert.ok(/zoneCam = stepCameraZone\(zoneCam, camZones, feet, dt, \{ snap: snapCamera \}\)/.test(main), "main.js steps the hand-over (a snap jumps)");
  assert.ok(/blendCameraTargets\(\{ position: desired, lookAt: look \}, a, zoneCam\.w\)/.test(main), "it blends the rail and the zone camera");
  assert.ok(/\(zoneCam && zoneCam\.w > 0\)\) camTurnIn \+= turned/.test(main), "turnable in a zone");
  assert.ok(/camZones = stage\.kind !== "area" && stage\.kind !== "hub" && Array\.isArray\(data\.cameraZones\)/.test(main), "rail stages only, from the stage file");
});

// ---- Spoke 4's courtyard ----
const json = read("../public/stages/candy-s4.json");
const stage = assembleStage(json);
const Z = json.cameraZones[0], C = json.ruins.court, F = C.frame;
const W = (u, v, y = C.floorY) => ({ x: F.ox + u * Math.sin(F.yaw) - v * Math.cos(F.yaw), y, z: F.oz + u * Math.cos(F.yaw) + v * Math.sin(F.yaw) });
const RAIL = stage.rail.map((p) => [p.x, p.y, p.z]);

test("S4 courtyard zone: it covers the courtyard's floor, the seals and the terrace at their heights; not the bridge, the steps or the run after the gate", () => {
  assert.equal(Z.id, "court");
  assert.ok(Math.abs(Z.view - (F.yaw * 180) / Math.PI) < 0.1, "it looks along the courtyard");
  for (const [u0, u1, v0, v1] of C.floor) for (const [fu, fv] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9]]) { const u = u0 + (u1 - u0) * fu, v = v0 + (v1 - v0) * fv, p = W(u, v); if (inCameraZone({ poly: C.poly.map(([a, b]) => [a, b]) }, { x: u, y: 0, z: v })) assert.ok(inCameraZone(Z, p), `floor (${u.toFixed(1)}, ${v.toFixed(1)})`); }
  for (const s of json.ruins.seals) assert.ok(inCameraZone(Z, { x: s.x, y: s.top, z: s.z }) && inCameraZone(Z, { x: s.x, y: s.top + 1.6, z: s.z }), `seal ${s.i} (and a jump over it)`);
  const cp = stage.checkpoints[0];
  assert.ok(!inCameraZone(Z, cp), "not on the CP4 bridge");
  for (const p of stage.pieces.filter((q) => q.ruin === "step")) assert.ok(!inCameraZone(Z, { x: p.x, y: p.y + p.h / 2, z: p.z }), "not on the steps");
  assert.ok(!inCameraZone(Z, stage.goal) && !inCameraZone(Z, { x: json.ruins.gate.x, y: json.ruins.gate.y, z: json.ruins.gate.z }), "not at the gate or the end");
});

test("S4 courtyard zone: on the way from the steps to each seal and to the exit the zone camera keeps her near the middle of the view; the hand-over on the steps moves the camera smoothly", () => {
  const spec = zoneCameraSpec(Z), half = cfg.player.height / 2;
  const legs = [...C.lips.map((l) => [W(2, 0), { x: l.x, y: C.floorY, z: l.z }]), ...json.ruins.seals.map((s) => [W(2, 0), { x: s.x, y: s.top, z: s.z }]), [W(2, 0), W(C.exit.u - 0.5, C.exit.v)]];
  for (const [a, b] of legs) {
    let focus = null, worst = 0;
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / (cfg.player.walkSpeed * DT));
    for (let i = 0; i <= n; i++) {
      const f = i / n, p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
      const t = areaCameraTarget(p, focus, spec, DT); focus = t.focus;
      const vx = t.lookAt.x - t.position.x, vz = t.lookAt.z - t.position.z, hx = p.x - t.position.x, hz = p.z - t.position.z;
      worst = Math.max(worst, Math.abs(Math.atan2(vx * hz - vz * hx, vx * hx + vz * hz)) * 180 / Math.PI);
    }
    assert.ok(worst <= 10, `she stays within ${worst.toFixed(1)} degrees of the view's middle`);
  }
  // the hand-over: walking down the steps into the courtyard and on; the blended camera never jumps
  const cum = [0]; for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const zoneAt = (p) => inCameraZone(Z, p);
  let S = null, focus = null, prev = null, maxJump = 0, sawIn = false, sawBlend = false;
  const d0 = cum.findIndex((d, i) => zoneAt({ x: RAIL[i][0], y: RAIL[i][1], z: RAIL[i][2] })), dIn = cum[Math.max(0, d0)];
  for (let d = dIn - 12; d < dIn + 10; d += cfg.player.walkSpeed * DT) {
    let i = 1; while (i < RAIL.length - 1 && cum[i] < d) i++;
    const A = RAIL[i - 1], B = RAIL[i], f = (d - cum[i - 1]) / (cum[i] - cum[i - 1]), p = { x: A[0] + (B[0] - A[0]) * f, y: A[1] + (B[1] - A[1]) * f, z: A[2] + (B[2] - A[2]) * f };
    S = stepCameraZone(S, [Z], p, DT);
    let t = cameraTarget(RAIL, { ...p, y: p.y }, cfg.camera);
    if (S.zone && S.w > 0) { const a = areaCameraTarget(p, focus, zoneCameraSpec(S.zone), DT); focus = a.focus; t = blendCameraTargets(t, a, S.w); sawIn = true; if (S.w < 0.99) sawBlend = true; }
    if (prev) maxJump = Math.max(maxJump, Math.hypot(t.position.x - prev.x, t.position.y - prev.y, t.position.z - prev.z));
    prev = t.position; void half;
  }
  assert.ok(sawIn && sawBlend, "it blended in");
  assert.ok(maxJump < 0.4, `the camera moves at most ${maxJump.toFixed(3)} m a frame during the hand-over`);
});

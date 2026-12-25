// T156: the balloon sky zone in the game (stage candy-sky, kind "flight"; design team/plans/balloon-sky-zone.md 2 / 3; the logic is T155's
// tests/balloon-flight.test.mjs):
//   - logic/camera.js FLIGHT_CAMERA on the phone (844 x 390), 16:9 and 4:3: the whole drawn balloon in view anywhere in its window, every part
//     of the window 4 s ahead in view, the point straight ahead seen over the crown, the castle under the top of the screen at the start; the
//     follow is partial and eased, the arrival view blends in;
//   - world/sky obstacleGeo.js: every obstacle drawing covers its hit shapes (balloonCourse.js localShapes) and is no fatter than them + give
//     (but the candy wrappers along the candy and the cloud puffs round a wall's border); the wall's hole stays open;
//   - castleGeo.js: castlePlace = castleView; the dock deck starts in front of the basket's stop (the glide never passes over it); the smoke;
//   - hints.js: rings only within 3 s, fade in, warmth eases (no flash), the balloon's ring under the basket;
//   - skyGeo.js budgets; look.js in Babylon's NullEngine: 8 new materials (+ the balloon's cotton), never cloned, instanced sources, disposed;
//   - progress.js skyDone + the candy-sky checkpoint, music.js sky.mp3 with the Dessert Town fallback, the sfx, the instructions script,
//     main.js wiring (kind "flight", stick-only HUD, instructions Ulangi / Lanjut, the restart line, the end, dev invincible).
// Run: node --test tests/balloon-sky-zone.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareCourse, localShapes, OBSTACLE, BODY, castleView, toWorld } from "../src/logic/balloonCourse.js";
import { createFlight, startFlight, stepFlight, depthHints, flightPose } from "../src/logic/balloonFlight.js";
import { FLIGHT_CAMERA, flightCameraInit, stepFlightCamera } from "../src/logic/camera.js";
import { candyGeometry, gumballGeometry, blockGeometry, windmillHubGeometry, windmillBladeGeometry, caneGeometry, wallGeometry, gateBarGeometry, swarmGeometry, gemGeometry } from "../src/world/sky/obstacleGeo.js";
import { castlePlace, castleGeometry, dockLocal, smokePlan, smokeBuffers, fillSmoke } from "../src/world/sky/castleGeo.js";
import { skyDomeGeometry, cloudFloorGeometry, puffGeometry, archGeometry, SKYZONE } from "../src/world/sky/skyGeo.js";
import { hintRings, ringBuffers, fillRings, HINTS } from "../src/world/sky/hints.js";
import { createProgress, getSkyDone, setSkyDone, saveCheckpoint, loadCheckpoint, resetDessert, recordGems, bestGems, FLIGHTS } from "../src/logic/progress.js";
import { audioPaths, musicId } from "../src/audio/music.js";
import { EXTRA_SOUNDS } from "../src/audio/sfx.js";
import { stageEntries, SKY_FLIGHT } from "../src/ui/title.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const json = JSON.parse(read("../public/stages/candy-sky.json"));
const course = prepareCourse(json);
const box = (P) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); } return { mn, mx }; };
const boxOf = (geos) => box(geos.flatMap((g) => g.positions));
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// ---- the camera (a pinhole projection of the course frame: x = u, y = v, z = s) ----
function project(cam, look, fovDeg, aspect, p) {
  const f = [look.u - cam.u, look.v - cam.v, look.s - cam.s], fl = Math.hypot(...f); for (let i = 0; i < 3; i++) f[i] /= fl;
  let r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r); r = r.map((x) => x / rl);
  const up = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const d = [p.u - cam.u, p.v - cam.v, p.s - cam.s], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const x = d[0] * r[0] + d[1] * r[1] + d[2] * r[2], y = d[0] * up[0] + d[1] * up[1] + d[2] * up[2], t = Math.tan((fovDeg * Math.PI) / 360);
  return { x: x / (z * t * aspect), y: y / (z * t), z };
}
const CASTLE_TOP = box(castleGeometry(course).geo.positions).mx[1]; // the flags' tips over the castle's centre (scale 1)
const settled = (pose) => { let st = flightCameraInit(pose); for (let i = 0; i < 400; i++) st = stepFlightCamera(st, pose, 1 / 60).state; return stepFlightCamera(st, pose, 1 / 60); };

test("FLIGHT_CAMERA: phone 844 x 390, 16:9, 4:3 - the drawn balloon, the window 4 s ahead and the castle in view; the way ahead over the crown", () => {
  assert.ok(CASTLE_TOP > 50 && CASTLE_TOP < 70);
  const W = course.window, Dw = BODY.drawn, A = 4 * course.speed;
  for (const aspect of [844 / 390, 16 / 9, 4 / 3]) {
    for (const u of [-W.halfW, 0, W.halfW]) for (const v of [-W.halfH, 0, W.halfH]) {
      const pose = { s: 300, u, v }, c = settled(pose), P = (du, dv, ds = 0) => project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: pose.s + ds, u: u + du, v: v + dv });
      // the drawn balloon's silhouette (balloonGeo.js / hubPlan.js BALLOON: basket r 1.5 at its floor, the envelope's widest r 4 at 9.4 m over the
      // floor = 3.4 m over the centre, the crown 7.4 m over it) stays inside the screen
      for (const [du, dv] of [[-1.5, -Dw.down], [1.5, -Dw.down], [-Dw.halfW, 3.4], [Dw.halfW, 3.4], [0, Dw.up]]) { const q = P(du, dv); assert.ok(Math.abs(q.x) < 0.88 && Math.abs(q.y) < 0.88 && q.z > 0, `the drawn balloon at (${u}, ${v}) aspect ${aspect.toFixed(2)}: ${du}, ${dv} -> ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`); }
      for (const wu of [-W.halfW, W.halfW]) for (const wv of [-W.halfH, W.halfH]) { const q = project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: pose.s + A, u: wu, v: wv }); assert.ok(Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98, `window corner ${wu}, ${wv} 4 s ahead (balloon at ${u}, ${v})`); }
      const ahead = P(0, 0, A), crown = P(0, Dw.up);
      assert.ok(ahead.y > crown.y + 0.02, `straight ahead 40 m is seen over the crown (balloon at ${u}, ${v}): ${ahead.y.toFixed(3)} vs ${crown.y.toFixed(3)}`);
      const castle = castlePlace(course, pose.s), top = project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: castle.s, u: castle.u, v: castle.v + CASTLE_TOP * castle.scale });
      assert.ok(top.y < 0.9, `the castle's top under the screen's top at the start (balloon at ${u}, ${v}): ${top.y.toFixed(2)}`);
    }
  }
});

test("FLIGHT_CAMERA: follows the balloon's moves only partly and eased; exactly back m behind; the arrival view blends in", () => {
  let st = flightCameraInit({ s: 0, u: 0, v: 0 }), r;
  r = stepFlightCamera(st, { s: 10, u: 14, v: 12.5 }, 1 / 60); st = r.state;
  assert.ok(r.state.u > 0 && r.state.u < 0.5 * 14 * 0.2, "eased: the first step follows only a little");
  for (let i = 0; i < 600; i++) { r = stepFlightCamera(st, { s: 10, u: 14, v: 12.5 }, 1 / 60); st = r.state; }
  assert.ok(Math.abs(st.u - FLIGHT_CAMERA.follow.u * 14) < 1e-3 && Math.abs(st.v - FLIGHT_CAMERA.follow.v * 12.5) < 1e-3, "settles at the partial follow");
  assert.ok(FLIGHT_CAMERA.follow.u <= 0.65 && FLIGHT_CAMERA.follow.v <= 0.65, "about half");
  assert.equal(r.position.s, 10 - FLIGHT_CAMERA.back);
  let e = r.state;
  for (let i = 0; i < 600; i++) { r = stepFlightCamera(e, { s: 2140, u: 0, v: -2 }, 1 / 60, FLIGHT_CAMERA, 1); e = r.state; }
  assert.ok(e.e > 0.99 && Math.abs(r.lookAt.s - (2140 + FLIGHT_CAMERA.end.ahead)) < 0.1 && r.lookAt.v > r.position.v, "the arrival view: looking up ahead at the castle");
  assert.ok(FLIGHT_CAMERA.maxZ >= (json.castle.far || 520) + 60, "the far plane reaches the castle");
});

// ---- the obstacle drawings vs their hit shapes ----
function hitBox(o) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], put = (p, r = 0) => { for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], p[c] - r); mx[c] = Math.max(mx[c], p[c] + r); } };
  for (const sh of localShapes(o)) {
    if (sh.k === "cap") { const map = (p) => [p[1], p[2], p[0]]; put(map(sh.a), sh.r); put(map(sh.b), sh.r); }
    else for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) put([sh.c[1] + sx * sh.h[1], sh.c[2] + sy * sh.h[2], sh.c[0] + sz * sh.h[0]]);
  }
  return { mn, mx };
}
const drawOf = (o) => {
  const z = o.size;
  switch (o.type) {
    case "candy": return [candyGeometry(z)];
    case "gumball": return [gumballGeometry(z)];
    case "cane": return [caneGeometry(z)];
    case "windmill": return [windmillHubGeometry(z), windmillBladeGeometry(z)];
    case "swarm": return [swarmGeometry(z)];
    default: return [];
  }
};
test("obstacle drawings cover their hit shapes and are at most give (+ a facet) fatter (candy wrappers past the candy's ends only)", () => {
  const g = OBSTACLE.give, tol = 0.25, seen = new Set();
  for (const o of course.obstacles) {
    const key = o.type + JSON.stringify(o.size);
    if (seen.has(key) || !["candy", "gumball", "cane", "windmill", "swarm"].includes(o.type)) continue;
    seen.add(key);
    const G = drawOf(o), d = boxOf(G.flatMap((x) => [x.opaque, x.glaze])), h = hitBox(o);
    if (o.type === "cane" && o.size.axis === "u") { const t = [d.mn[0], d.mx[0]]; d.mn[0] = d.mn[1]; d.mx[0] = d.mx[1]; d.mn[1] = -t[1]; d.mx[1] = -t[0]; } // (look.js turns that bar onto u: rotation.z -90 deg: x' = y, y' = -x)
    for (let c = 0; c < 2; c++) { // u (x) and v (y): the plane the balloon meets them in
      assert.ok(d.mn[c] <= h.mn[c] + 1e-6 && d.mx[c] >= h.mx[c] - 1e-6, `${o.type}: the drawing covers the hit shapes on axis ${c}`);
      const extra = o.type === "candy" && c === 0 ? 3.6 + tol : g + tol; // (the wrapper twists reach 3.4 m past each end of the body)
      assert.ok(d.mn[c] >= h.mn[c] - extra && d.mx[c] <= h.mx[c] + extra, `${o.type}: no fatter than the hit shapes + give on axis ${c} (${d.mn[c].toFixed(2)}..${d.mx[c].toFixed(2)} vs ${h.mn[c].toFixed(2)}..${h.mx[c].toFixed(2)})`);
    }
  }
  assert.ok(seen.size >= 6, "every turning / round type checked");
  // marshmallow block, gate bar: exact boxes
  const bl = box(blockGeometry(5).opaque.positions);
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(bl.mn[c] + 5) < 1e-9 && Math.abs(bl.mx[c] - 5) < 1e-9, "a block is its h (the hit box is h - give)");
  const gate = course.obstacles.find((o) => o.type === "gate"), gb = box(gateBarGeometry(gate.size).opaque.positions);
  assert.ok(Math.abs(gb.mx[0] - gate.size.barW / 2) < 1e-9 && Math.abs(gb.mx[1] - gate.size.h / 2) < 1e-9 && gb.mx[2] <= gate.size.depth / 2 + 0.36, "a chocolate bar: barW x h (its tiles 0.35 m proud)");
});

test("rock-candy walls: the drawn slabs fill the hit boxes and leave the hole open (only the small corner fillets inside it)", () => {
  for (const o of course.obstacles.filter((x) => x.type === "wall")) {
    const G = wallGeometry(o.size), H = o.size.hole, P = G.opaque.positions, fr = 1.6 + 1e-6;
    const hu0 = H.u - H.w / 2, hu1 = H.u + H.w / 2, hv0 = H.v - H.h / 2, hv1 = H.v + H.h / 2;
    for (let i = 0; i < P.length; i += 3) {
      const u = P[i], v = P[i + 1];
      if (u > hu0 + 1e-6 && u < hu1 - 1e-6 && v > hv0 + 1e-6 && v < hv1 - 1e-6) {
        const du = Math.min(u - hu0, hu1 - u), dv = Math.min(v - hv0, hv1 - v);
        assert.ok(du <= fr && dv <= fr, `${o.id}: only corner fillets inside the hole (${u.toFixed(2)}, ${v.toFixed(2)})`);
      }
    }
    const b = box(P);
    assert.ok(b.mn[0] <= -o.size.w / 2 + 1e-6 && b.mx[0] >= o.size.w / 2 - 1e-6 && b.mn[1] <= -o.size.h / 2 + 1e-6 && b.mx[1] >= o.size.h / 2 - 1e-6, `${o.id}: the wall's full size`);
    assert.ok(G.tris < 2600, `${o.id}: ${G.tris} tris`);
  }
});

// ---- the castle, the dock, the smoke ----
test("castlePlace = balloonCourse.js castleView (course frame); real and fog-free from castle.far; the drawing is castle.size tall", () => {
  for (const s of [0, 400, 1000, 1745, 1800, 2145]) {
    const p = castlePlace(course, s), w = castleView(course, s), q = toWorld(course, p.s, p.u, p.v);
    assert.ok(Math.abs(q.x - w.x) + Math.abs(q.y - w.y) + Math.abs(q.z - w.z) < 1e-9 && Math.abs(p.scale - w.scale) < 1e-12, `s ${s}`);
  }
  assert.ok(castlePlace(course, 0).scale < castlePlace(course, 1500).scale && castlePlace(course, 1800).scale === 1, "it grows, real from castle.far");
  const C = castleGeometry(course), b = box(C.geo.positions);
  assert.ok(b.mx[1] - b.mn[1] > 100 && b.mx[1] - b.mn[1] < 125, `about castle.size tall: ${(b.mx[1] - b.mn[1]).toFixed(1)}`);
  assert.ok(C.tris < 4000, `castle + dock ${C.tris} tris`);
});

test("the dock: its deck is at the basket's floor at the stop and starts in front of the basket, so the glide never passes over it (from anywhere in the window)", () => {
  const D = dockLocal(course), K = course.castle, Kb = 1.535; // the basket's outer radius (hubPlan.js BALLOON.basket ro + crustOut)
  const C = castleGeometry(course);
  assert.ok(Math.abs(K.y + D.y - (json.dock.y)) < 1e-9, "deck top = the dock's y (the basket's floor at the stop)");
  const deckS = K.s + C.dock.end; // where the deck begins (course s)
  assert.ok(deckS - json.dock.s >= Kb + 0.1, `the deck starts ${(deckS - json.dock.s).toFixed(2)} m in front of the basket's middle`);
  for (const u0 of [-11, 0, 11]) for (const v0 of [-9.5, 0, 9.5]) {
    const f = createFlight(course); startFlight(f);
    f.s = course.end.glideS - 2; f.u = u0; f.v = v0;
    for (let i = 0; i < 600 && f.phase !== "done"; i++) {
      stepFlight(f, { x: 0, y: 0 }, 1 / 60, { invincible: true });
      const p = flightPose(f), foot = p.v + p.bob - BODY.footBelow + 70;
      if (p.s + Kb > deckS) assert.ok(foot >= json.dock.y - 1e-6, `glide from (${u0}, ${v0}): over the deck the basket's floor is not under it`);
    }
    assert.equal(f.phase, "done");
  }
});

test("smoke: the castle puffs ring the castle, the section-4 wisps stay outside the flight box; Low keeps half; one quad each", () => {
  const P = smokePlan(course), buf = smokeBuffers(P);
  assert.equal(P.castle, 26); assert.equal(P.wisps, 2 * json.decor.smoke.length); assert.equal(P.tris, 2 * (P.castle + P.wisps));
  const W = course.window, boxU = W.halfW + BODY.drawn.halfW + 2, boxV0 = -W.halfH - BODY.drawn.down - 2, boxV1 = W.halfH + BODY.drawn.up + 2;
  for (const t of [0, 3.3, 7.1]) {
    fillSmoke(P, t, { ...castlePlace(course, 1900), size: 110 }, [1, 0, 0], [0, 1, 0], buf, 1900, false);
    P.puffs.forEach((p, k) => {
      if (p.kind !== "wisp" || buf.colors[k * 16 + 3] === 0) return;
      for (let j = 0; j < 4; j++) { const u = buf.positions[(4 * k + j) * 3], v = buf.positions[(4 * k + j) * 3 + 1]; assert.ok(Math.abs(u) > boxU || v < boxV0 || v > boxV1, `wisp ${p.i} quad corner (${u.toFixed(1)}, ${v.toFixed(1)}) outside the flight box`); }
    });
  }
  fillSmoke(P, 1, { ...castlePlace(course, 1900), size: 110 }, [1, 0, 0], [0, 1, 0], buf, 1900, true);
  const shown = P.puffs.filter((p, k) => buf.colors[k * 16 + 3] > 0).length;
  assert.ok(shown <= Math.ceil(P.puffs.length / 2) + 1, `Low: about half (${shown} of ${P.puffs.length})`);
});

// ---- the depth hints ----
test("hint rings: only obstacles within 3 s, at most 4 + the balloon's ring under the basket, fade in, warmth eases (no flash)", () => {
  const gum = course.obstacles.find((o) => o.type === "gumball"), f = createFlight(course); startFlight(f);
  f.s = gum.s - 60; f.u = gum.u; f.v = gum.v;
  const memo = new Map();
  let rings = hintRings(f, depthHints(f, HINTS.secs), memo, 1 / 60);
  assert.ok(rings.filter((r) => r.kind === "obstacle").length === 0, "6 s away: no obstacle ring");
  f.s = gum.s - 25;
  let lastWarm = 0, lastA = 0, lastGlow = 0, maxJump = 0;
  for (let i = 0; i < 60; i++) {
    rings = hintRings(f, depthHints(f, HINTS.secs), memo, 1 / 60);
    const r = rings.find((x) => x.id === gum.id);
    assert.ok(r, "the gumball's ring");
    maxJump = Math.max(maxJump, Math.abs(r.a - lastA), Math.abs(r.a * r.warm - lastGlow)); // what shows: its alpha and its warm glow
    lastWarm = r.warm; lastA = r.a; lastGlow = r.a * r.warm;
  }
  assert.ok(memo.get(gum.id).a < HINTS.alpha + 1e-9, "never brighter than its alpha");
  assert.ok(lastWarm > 0.9, "straight at it: warm");
  assert.ok(maxJump < 0.1, `no flash: per-frame change ${maxJump.toFixed(3)}`);
  const bal = rings.find((x) => x.kind === "balloon");
  assert.ok(bal && Math.abs(bal.v - (f.v - BODY.footBelow - HINTS.under)) < 1e-9 && bal.u === f.u && bal.warm > 0.3, "the balloon's ring under the basket turns warm too");
  assert.ok(rings.filter((r) => r.kind === "obstacle").length <= HINTS.max);
  const B = ringBuffers(); fillRings(rings, B);
  assert.equal(B.positions.length, (HINTS.max + 1) * HINTS.seg * 3 * 3);
  assert.equal(B.tris, (HINTS.max + 1) * HINTS.seg * 4);
});

// ---- budgets ----
test("sky geometry budgets: dome, cloud floor, decoration clouds, arches, gems", () => {
  const dome = skyDomeGeometry(json.look), floor = cloudFloorGeometry(course), arch = archGeometry(18);
  assert.ok(dome.tris < 2000, `dome ${dome.tris}`);
  assert.ok(floor.tris < 6000 && floor.extent.z1 > json.castle.s && floor.extent.z0 < 0, `cloud floor ${floor.tris} tris, under the whole course and the castle`);
  assert.ok(floor.extent.top < 70 - 12.5 - 6 - 20, "far under the balloon's lowest basket");
  for (const k of [0, 1, 2]) assert.ok(puffGeometry(k).tris < 400);
  assert.ok(arch.bands.tris + arch.puffs.tris < 2600 && arch.inner > 14, "an arch, its inside wide enough");
  assert.ok(gemGeometry().tris === 8);
  assert.ok(SKYZONE.floor.uvTile >= 48, "the cloud texture tiles large (no checker seen from above)");
});

// ---- the look in Babylon's NullEngine ----
if (!globalThis.document) globalThis.document = { body: { style: {} } };
test("NullEngine: buildSkyLook = 8 new materials + the balloon's cotton, never cloned; instanced sources; the balloon without its mooring ropes; update + dispose", async () => {
  const env = await loadMikoyEnv();
  const { buildSkyLook } = await import("../src/world/sky/look.js");
  const scene = new env.Scene(new env.NullEngine());
  const m0 = scene.meshes.length;
  const look = buildSkyLook(scene, course);
  const names = scene.materials.map((m) => m.name).sort();
  assert.deepEqual(names, ["matDessertCotton", "matSkyCandy", "matSkyCastle", "matSkyCloud", "matSkyDome", "matSkyGem", "matSkyGlaze", "matSkyGlow", "matSkyMist"].sort());
  assert.equal(scene.materials.indexOf(scene.getMaterialByName("matSkyDome")), 0, "the dome's material first (painted before the far castle)");
  assert.equal(scene.getMaterialByName("matSkyCastle").fogEnabled, false, "the castle without fog");
  assert.equal(scene.getMaterialByName("matSkyGlow").depthFunction, 519, "the hint rings are drawn over everything (ALWAYS)");
  const inst = scene.meshes.filter((m) => m.sourceMesh), src = new Set(inst.map((m) => m.sourceMesh));
  assert.ok(inst.length > 300 && src.size < 30, `instanced: ${inst.length} instances of ${src.size} sources`);
  assert.ok([...src].every((m) => !m.isEnabled(false)), "the sources themselves never draw");
  assert.ok(!scene.meshes.some((m) => /balloon-basket/.test(m.name) && m.getTotalVertices() === 0));
  const f = createFlight(course); startFlight(f);
  for (let i = 0; i < 120; i++) stepFlight(f, { x: 0.3, y: 0 }, 1 / 60, { invincible: true });
  look.update({ f, pose: flightPose(f), T: f.s / course.speed, dt: 1 / 60, camera: null, collected: f.gems.collected, hints: depthHints(f, 3) });
  const info = look.info();
  assert.ok(info.obstacles > 0 && info.obstacles < info.obstacleTotal, `only the next stretch is on: ${info.obstacles} of ${info.obstacleTotal}`);
  assert.ok(look.balloonRoot.position.z === f.s && look.balloonRoot.rotation.z < 0, "the balloon at its pose, leaning into the move");
  look.setBalloonShown(false); look.setBalloonShown(true);
  look.dispose();
  assert.equal(scene.materials.length, 0, "every material disposed");
  assert.equal(scene.meshes.length, m0, "every mesh disposed");
});

// ---- progress, music, sfx, the Stages entry, the script, main.js ----
test("progress: dessert.skyDone (saved only when true), the candy-sky checkpoint with its gems, best gems; the fresh start clears both", () => {
  const st = memStorage(), p = createProgress(st);
  assert.deepEqual(FLIGHTS, ["candy-sky"]);
  assert.equal(getSkyDone(p), false);
  assert.equal(setSkyDone(p, true), true);
  assert.equal(getSkyDone(createProgress(st)), true, "saved");
  assert.ok(saveCheckpoint(p, "candy-sky", 1, [0, 3, 9], 85));
  assert.deepEqual(loadCheckpoint(createProgress(st)), { stage: "candy-sky", index: 1, gems: [0, 3, 9], gemTotal: 85 });
  assert.equal(recordGems(p, "candy-sky", 40), 40); assert.equal(bestGems(createProgress(st), "candy-sky"), 40);
  assert.equal(resetDessert(p), true);
  const q = createProgress(st);
  assert.equal(getSkyDone(q), false); assert.equal(loadCheckpoint(q), null, "a sky checkpoint is Dessert Town's: gone with the fresh start");
  assert.equal(bestGems(q, "candy-sky"), 40, "best gem counts are kept (T147)");
  const old = memStorage(); old.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest"], dessert: { keys: [false, false, false, false, false], done: [false, false, false, false, false], introSeen: true } }));
  assert.equal(getSkyDone(createProgress(old)), false, "old saves: not done");
});

test("music: candy-sky plays audio/candy/sky.mp3, else the Dessert Town track (the json's music.fallback); sfx boing / puff / whoosh are soft", () => {
  assert.equal(musicId("candy-sky"), "candy-sky");
  assert.deepEqual(audioPaths("candy-sky"), { bgm: "/audio/candy/sky.mp3", fallback: "/audio/candy/bgm.mp3", ambience: null });
  assert.equal(json.music.fallback, "candy");
  assert.deepEqual(audioPaths("candy"), { bgm: "/audio/candy/bgm.mp3", ambience: "/audio/candy/ambience.mp3" }, "the hub unchanged");
  for (const n of ["boing", "puff", "whoosh"]) {
    assert.ok(Array.isArray(EXTRA_SOUNDS[n]) && EXTRA_SOUNDS[n].length, n);
    assert.ok(EXTRA_SOUNDS[n].every((x) => x.gain <= 0.35 && x.type !== "sawtooth" && x.type !== "square"), `${n}: soft (no harsh waves)`);
  }
});

test("Stages panel: Dessert Town -> Where ends with Sky flight (candy-sky from its start)", () => {
  const g = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true }).find((x) => x.id === "candy");
  const e = g.entries[g.entries.length - 1];
  assert.deepEqual([e.label, e.kind, e.stage], ["Sky flight", "play", "candy-sky"]);
  assert.deepEqual(SKY_FLIGHT, { id: "candy-sky", name: "Sky flight" });
  assert.match(read("../src/ui/devpanel.js"), /SKY_FLIGHT\.id/, "the dev panel row (Start, CP1-3, End zone)");
});

test("the instructions: public/story/candy-sky-instructions.txt has the two draft narrator lines; story.js instructions() shows Ulangi / Lanjut", () => {
  const t = read("../public/story/candy-sky-instructions.txt"), lines = t.split("\n").filter((l) => /^narrator:/.test(l));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /joystick/); assert.match(lines[1], /permata/);
  for (const l of lines) assert.ok(l.length - 10 <= 140, "at most 140 characters");
  const s = read("../src/ui/story.js");
  assert.match(s, /async instructions\(script, \{ picture = "", again = "Ulangi", go = "Lanjut" \}/);
  assert.match(s, /buttons\(\[again, go\], 1\)/, "the focus (Enter / A) starts on Lanjut");
});

test("main.js wiring: kind flight, stick-only touch, instructions only from the beginning, the 3-2-1, dev invincible, checkpoints saved, the restart line, the dock -> the coming-soon menu -> the hub", () => {
  const src = read("../src/main.js");
  assert.match(src, /if \(data\.kind === "flight"\) \{ await startFlightStage\(/);
  assert.match(src, /hud\.setStickOnly\(true\)/); assert.match(src, /hud\.setStickOnly\(false\)/);
  assert.match(src, /introWanted: cp < 0 && !endZone && !devOpts\.skipStory/);
  assert.match(src, /story\.instructions\(script, \{ picture: SKY_STICK_SVG \}\)/);
  assert.match(src, /stepFlight\(F\.f, i, h, \{ invincible: devOpts\.invincible \}\)/);
  assert.match(src, /saveCheckpoint\(progress, stage\.id, e\.index, f\.gems\.collected/);
  assert.match(src, /const SKY_AGAIN = "Ayo coba lagi, Super Koy!";/);
  assert.match(src, /setSkyDone\(progress, true\)/);
  assert.match(src, /clearScreen\.show\(\{ hasNext: false, gemsFound: found, gemsTotal: total, soon: SKY_SOON, back: "Back to Dessert Town" \}\)/);
  assert.match(src, /if \(stage && stage\.kind === "flight" && stage\.returnTo\) flightToHub\(\)/);
  assert.ok(src.indexOf("player.parent = null") < src.indexOf("if (stage) { stage.dispose();"), "Koy leaves the basket before the look is disposed");
});

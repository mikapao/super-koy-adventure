// T156: the balloon sky zone in the game (stage candy-sky, kind "flight"; design team/plans/balloon-sky-zone.md 2 / 3; the logic is T155's
// tests/balloon-flight.test.mjs):
//   - logic/camera.js FLIGHT_CAMERA on the phone (844 x 390), 16:9 and 4:3: the whole drawn balloon in view anywhere in its window, every part
//     of the window 4 s ahead in view, the castle under the top of the screen at the start; T156b level camera: (almost) no down tilt, a thing
//     at the balloon's height 0-3 s ahead shows at the balloon's own screen height (within a third of its drawn height; T156's camera: over
//     its crown), a thing clear over / under the balloon shows over / under it; the follow is partial and eased, the arrival view blends in;
//   - world/sky obstacleGeo.js: every obstacle drawing covers its hit shapes (balloonCourse.js localShapes) and is no fatter than them + give
//     (but the candy wrappers along the candy and the cloud puffs round a wall's border); the wall's hole stays open;
//   - castleGeo.js: castlePlace = castleView; the dock deck starts in front of the basket's stop (the glide never passes over it); the smoke;
//   - hints.js (T156b): the trail on the balloon's line up to the first hazard, halos on the gems she would get, hazard triangles (at most 3,
//     a soft blink 1/s far -> 3/s near, never a hard step, gone at once when she steers away), the buffers;
//   - skyGeo.js budgets; look.js in Babylon's NullEngine: 8 new materials (+ the balloon's cotton), never cloned, instanced sources, disposed;
//   - progress.js skyDone + the candy-sky checkpoint, music.js sky.mp3 with the Dessert Town fallback, the sfx, the instructions script,
//     main.js wiring (kind "flight", stick-only HUD, instructions Ulangi / Lanjut, the restart line, the end, dev invincible).
// Run: node --test tests/balloon-sky-zone.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareCourse, localShapes, OBSTACLE, BODY, castleView, toWorld } from "../src/logic/balloonCourse.js";
import { createFlight, startFlight, stepFlight, flightPose, flightGuide, blinkRate, GUIDE } from "../src/logic/balloonFlight.js";
import { FLIGHT_CAMERA, flightCameraInit, stepFlightCamera } from "../src/logic/camera.js";
import { candyGeometry, gumballGeometry, blockGeometry, windmillHubGeometry, windmillBladeGeometry, caneGeometry, wallGeometry, gateBarGeometry, swarmGeometry, gemGeometry } from "../src/world/sky/obstacleGeo.js";
import { castlePlace, castleGeometry, dockLocal, smokePlan, smokeBuffers, fillSmoke } from "../src/world/sky/castleGeo.js";
import { skyDomeGeometry, cloudFloorGeometry, puffGeometry, archGeometry, SKYZONE } from "../src/world/sky/skyGeo.js";
import { guideBuffers, fillGuide, triangleAlpha, warningTemplate, GUIDE_LOOK } from "../src/world/sky/hints.js";
import { createProgress, getSkyDone, setSkyDone, saveCheckpoint, loadCheckpoint, resetDessert, recordGems, bestGems, FLIGHTS } from "../src/logic/progress.js";
import { audioPaths, musicId } from "../src/audio/music.js";
import { EXTRA_SOUNDS } from "../src/audio/sfx.js";
import { stageEntries, SKY_FLIGHT } from "../src/ui/title.js";
import { loadMikoyEnv } from "./babylon-node.mjs";
import { balloonPlan } from "../src/world/dessert/hubPlan.js";
const balloonPlanForTest = () => balloonPlan({ balloon: { x: 0, z: 0, door: 90 }, tier3: { top: 0 } });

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

test("FLIGHT_CAMERA: phone 844 x 390, 16:9, 4:3 - the drawn balloon, the window 4 s ahead and the castle in view", () => {
  assert.ok(CASTLE_TOP > 50 && CASTLE_TOP < 70);
  const W = course.window, Dw = BODY.drawn, A = 4 * course.speed;
  for (const aspect of [844 / 390, 16 / 9, 4 / 3]) {
    for (const u of [-W.halfW, 0, W.halfW]) for (const v of [-W.halfH, 0, W.halfH]) {
      const pose = { s: 300, u, v }, c = settled(pose), P = (du, dv, ds = 0) => project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: pose.s + ds, u: u + du, v: v + dv });
      // the drawn balloon's silhouette (balloonGeo.js / hubPlan.js BALLOON: basket r 1.5 at its floor, the envelope's widest r 4 at 9.4 m over the
      // floor = 3.4 m over the centre, the crown 7.4 m over it) stays inside the screen
      for (const [du, dv] of [[-1.5, -Dw.down], [1.5, -Dw.down], [-Dw.halfW, 3.4], [Dw.halfW, 3.4], [0, Dw.up]]) { const q = P(du, dv); assert.ok(Math.abs(q.x) < 0.88 && Math.abs(q.y) < 0.88 && q.z > 0, `the drawn balloon at (${u}, ${v}) aspect ${aspect.toFixed(2)}: ${du}, ${dv} -> ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`); }
      for (const wu of [-W.halfW, W.halfW]) for (const wv of [-W.halfH, W.halfH]) { const q = project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: pose.s + A, u: wu, v: wv }); assert.ok(Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98, `window corner ${wu}, ${wv} 4 s ahead (balloon at ${u}, ${v})`); }
      const castle = castlePlace(course, pose.s), top = project(c.position, c.lookAt, FLIGHT_CAMERA.fov, aspect, { s: castle.s, u: castle.u, v: castle.v + CASTLE_TOP * castle.scale });
      assert.ok(top.y < 0.9, `the castle's top under the screen's top at the start (balloon at ${u}, ${v}): ${top.y.toFixed(2)}`);
    }
  }
});

test("FLIGHT_CAMERA T156b level: no down tilt; a thing at the balloon's height 0-3 s ahead shows at the balloon's screen height, over / under shows over / under", () => {
  const W = course.window, Dw = BODY.drawn, OLD = { ...FLIGHT_CAMERA, fov: 58, back: 28, up: 18, ahead: 20, lookUp: -1, follow: { u: 0.5, v: 0.65 } };
  const tilt = (spec) => (Math.atan2(spec.up - spec.lookUp, spec.back + spec.ahead) * 180) / Math.PI;
  assert.ok(Math.abs(tilt(FLIGHT_CAMERA)) <= 2, `tilt ${tilt(FLIGHT_CAMERA).toFixed(1)} degrees (T156: ${tilt(OLD).toFixed(1)})`);
  const camAt = (spec, pose) => { let st = flightCameraInit(pose, spec); for (let i = 0; i < 400; i++) st = stepFlightCamera(st, pose, 1 / 60, spec).state; return stepFlightCamera(st, pose, 1 / 60, spec); };
  // how far (in the balloon's own drawn heights on screen) a thing at the balloon's height x m ahead shows from the balloon's hit centre
  const offBy = (spec, u, v, x, dv = 0) => {
    const c = camAt(spec, { s: 300, u, v }), P = (du, dvv, ds) => project(c.position, c.lookAt, spec.fov, 844 / 390, { s: 300 + ds, u: u + du, v: v + dvv });
    const h = P(0, Dw.up, 0).y - P(0, -Dw.down, 0).y;
    return (P(0, dv, x).y - P(0, 0, 0).y) / h;
  };
  let worst = 0, worstOld = 0;
  for (const u of [-W.halfW, 0, W.halfW]) for (const v of [-W.halfH, 0, W.halfH]) for (const x of [5, 10, 20, 30]) {
    worst = Math.max(worst, Math.abs(offBy(FLIGHT_CAMERA, u, v, x))); worstOld = Math.max(worstOld, Math.abs(offBy(OLD, u, v, x)));
    // clear over the hit body (its top 5.9 m over the centre) -> over the centre on screen; clear under it -> under
    assert.ok(offBy(FLIGHT_CAMERA, u, v, x, 9) > 0 && offBy(FLIGHT_CAMERA, u, v, x, -9) < 0, `9 m over / under at (${u}, ${v}) ${x} m ahead`);
  }
  assert.ok(worst < 0.36, `at the balloon's height: within ${(worst * 100).toFixed(0)}% of its drawn height from its centre (T156: ${(worstOld * 100).toFixed(0)}%)`);
  assert.ok(worstOld > 0.6, "(T156's camera showed it over the crown)");
  // the hit centre's own line: a thing at the balloon's height beside it (x 0) shows exactly at its height
  for (const v of [-W.halfH, 0, W.halfH]) assert.ok(Math.abs(offBy(FLIGHT_CAMERA, 0, v, 0, 0)) < 1e-9);
});

test("FLIGHT_CAMERA: follows the balloon's moves only partly and eased; exactly back m behind; the arrival view blends in", () => {
  let st = flightCameraInit({ s: 0, u: 0, v: 0 }), r;
  r = stepFlightCamera(st, { s: 10, u: 14, v: 12.5 }, 1 / 60); st = r.state;
  assert.ok(r.state.u > 0 && r.state.u < 0.5 * 14 * 0.2, "eased: the first step follows only a little");
  for (let i = 0; i < 600; i++) { r = stepFlightCamera(st, { s: 10, u: 14, v: 12.5 }, 1 / 60); st = r.state; }
  assert.ok(Math.abs(st.u - FLIGHT_CAMERA.follow.u * 14) < 1e-3 && Math.abs(st.v - FLIGHT_CAMERA.follow.v * 12.5) < 1e-3, "settles at the partial follow");
  assert.ok(FLIGHT_CAMERA.follow.u <= 0.65 && FLIGHT_CAMERA.follow.v < 1, "partial (sideways about half; T156b up-down 0.85: the level camera's height over the balloon stays nearly the same)");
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

// ---- T156b: the flight-path guide, gem halos, hazard triangles (hints.js) ----
const STEP = 1 / 60;
const view = (f, clock, dt = STEP) => ({ dt, clock, T: f.s / course.speed, cam: [f.s - FLIGHT_CAMERA.back, f.u, f.v + FLIGHT_CAMERA.up], right: [1, 0, 0], up: [0, 1, 0], gemBob: () => 0 });
const sparkCentres = (B, n) => { const out = []; for (let k = 0; k < n; k++) { const o = k * 9; if (B.colors[o * 4 + 3] > 0) out.push([B.positions[o * 3 + 2], B.positions[o * 3], B.positions[o * 3 + 1]]); } return out; };

test("guide: the trail runs straight ahead on the balloon's exact line up to the first hazard; it follows a steer at once", () => {
  const gum = course.obstacles.find((o) => o.type === "gumball"), f = createFlight(course); startFlight(f);
  f.s = gum.s - 26; f.u = gum.u; f.v = gum.v;
  const B = guideBuffers(), memo = new Map();
  let g = flightGuide(f), info = fillGuide(f, g, memo, view(f, 1), B);
  assert.ok(g.hit && Math.abs(g.len - 26) < 1e-6, `the trail ends at the gumball's middle (${g.len.toFixed(1)} m)`);
  let pts = sparkCentres(B, GUIDE_LOOK.sparks);
  assert.ok(pts.length >= 10 && info.trail.shown === pts.length, `${pts.length} sparkles`);
  for (const p of pts) assert.ok(p[0] > f.s && p[0] <= f.s + g.len && Math.abs(p[1] - f.u) < 1e-4 && Math.abs(p[2] - f.v) < 1e-4, "on the balloon's line, before the hazard");
  f.u = gum.u + 12; g = flightGuide(f); info = fillGuide(f, g, memo, view(f, 1 + STEP), B);
  pts = sparkCentres(B, GUIDE_LOOK.sparks);
  assert.ok(!g.hazards.some((h) => h.id === gum.id) && pts.every((p) => Math.abs(p[1] - f.u) < 1e-4), "steered: the trail moved with her the same frame, the gumball's triangle gone");
  assert.ok(Math.max(...pts.map((p) => p[0] - f.s)) > g.len - 4, "the trail reaches further now");
  info = fillGuide(f, null, memo, view(f, 2), B);
  assert.equal(sparkCentres(B, GUIDE_LOOK.sparks).length, 0, "no guide (the 3-2-1, the glide): nothing shown");
  assert.equal(info.triangles.length + info.halos.length, 0);
});

test("guide: a gem on the line gets a soft gold halo; a gem aside or collected does not", () => {
  const g0 = course.gems.find((g) => g.s > 300), i = g0.i, f = createFlight(course); startFlight(f);
  f.s = g0.s - 20; f.u = g0.u; f.v = g0.v;
  const B = guideBuffers(), memo = new Map();
  let info;
  for (let k = 0; k < 30; k++) info = fillGuide(f, flightGuide(f), memo, view(f, k * STEP), B);
  assert.ok(info.halos.includes(i), `gem ${i} haloed`);
  f.u = g0.u + 12; for (let k = 0; k < 30; k++) info = fillGuide(f, flightGuide(f), memo, view(f, 1 + k * STEP), B);
  assert.ok(!info.halos.includes(i), "moved aside: the halo fades out");
  f.u = g0.u; f.gems.collected[i] = true;
  info = fillGuide(f, flightGuide(f), memo, view(f, 2), B);
  assert.ok(!info.halos.includes(i), "collected: no halo");
});

test("hazard triangles: at most 3; blink slowly far, fast near (3/s cap), a soft wave (no hard step); gone the frame she steers away", () => {
  const gum = course.obstacles.find((o) => o.type === "gumball"), f = createFlight(course); startFlight(f);
  const B = guideBuffers(), memo = new Map();
  assert.equal(B.triangles, GUIDE.max); assert.equal(GUIDE.max, 3);
  // far: ~3 s before the touch -> about 1 blink/s
  f.s = gum.s - 34; f.u = gum.u; f.v = gum.v;
  let info = fillGuide(f, flightGuide(f), memo, view(f, 0), B), t = info.triangles.find((x) => x.id === gum.id);
  assert.ok(t && t.eta > 2.6 && t.rate < 1.4, `far: eta ${t && t.eta.toFixed(2)}, ${t && t.rate.toFixed(2)} blinks/s`);
  // fly at it (held place, the real flight) and watch the wave: it speeds up, never above 3/s, changes softly frame to frame
  let maxStep = 0, last = t.wave, maxRate = 0, n = 0;
  while (n++ < 400) {
    stepFlight(f, { x: 0, y: 0 }, STEP, { invincible: true });
    const g = flightGuide(f); if (!g.hazards.some((h) => h.id === gum.id)) break;
    info = fillGuide(f, g, memo, view(f, n * STEP), B); t = info.triangles.find((x) => x.id === gum.id);
    maxStep = Math.max(maxStep, Math.abs(t.wave - last)); last = t.wave; maxRate = Math.max(maxRate, t.rate);
    assert.ok(info.triangles.length <= 3);
  }
  assert.ok(maxRate > 2.9 && maxRate <= 3 + 1e-9, `near: ${maxRate.toFixed(2)} blinks/s (the cap)`);
  assert.ok(maxStep <= Math.PI * 3 * STEP + 1e-6, `a soft fade: at most ${maxStep.toFixed(3)} per frame`);
  for (let p = 0; p <= 1; p += 0.01) assert.ok(triangleAlpha(p) >= 0 && triangleAlpha(p) <= 1);
  assert.equal(triangleAlpha(0), 0, "a new triangle fades in from its low point");
  // steer away: gone that frame (no fade-out), the trail clear
  const f2 = createFlight(course); startFlight(f2); f2.s = gum.s - 20; f2.u = gum.u; f2.v = gum.v;
  info = fillGuide(f2, flightGuide(f2), memo, view(f2, 10), B);
  assert.ok(info.triangles.some((x) => x.id === gum.id));
  f2.u = gum.u + 12;
  info = fillGuide(f2, flightGuide(f2), memo, view(f2, 10 + STEP), B);
  assert.ok(!info.triangles.some((x) => x.id === gum.id) && ![...memo.keys()].some((k) => k.includes(gum.id)), "gone at once");
  // readable at 30 m: about the same size on screen near and far (and a bit bigger as the crash comes)
  const tpl = warningTemplate(), Bf = guideBuffers();
  assert.ok(tpl.verts.some((v) => v[6] === "glow") && tpl.indices.length / 3 < 80, `the template: ${tpl.indices.length / 3} tris`);
  const f3 = createFlight(course); startFlight(f3); f3.s = gum.s - 32; f3.u = gum.u; f3.v = gum.v;
  const far = fillGuide(f3, flightGuide(f3), new Map(), view(f3, 0), Bf).triangles[0];
  const tFar = FLIGHT_CAMERA.fov, screen = (tri) => tri.size / (2 * Math.hypot(tri.at[0] - (f3.s - FLIGHT_CAMERA.back), tri.at[1] - f3.u, tri.at[2] - (f3.v + FLIGHT_CAMERA.up)) * Math.tan((tFar * Math.PI) / 360));
  assert.ok(screen(far) > 0.04 && screen(far) < 0.1, `~30 m ahead the triangle is ${(screen(far) * 100).toFixed(0)}% of the screen's height`); // owner 2026-12-25: half the T156b size
});

test("guide buffers: one mesh, fixed slots (26 sparkles, 6 halos, 3 triangles) under 1,200 triangles", () => {
  const B = guideBuffers();
  assert.equal(B.positions.length, B.nv * 3); assert.equal(B.colors.length, B.nv * 4);
  assert.ok(Math.max(...B.indices) < B.nv && B.tris < 1200, `${B.tris} tris, ${B.nv} vertices`);
  assert.deepEqual([B.sparks, B.halos, B.triangles], [GUIDE_LOOK.sparks, GUIDE_LOOK.halos, GUIDE.max]);
  assert.ok(blinkRate(3) <= 1.0001 && blinkRate(0) === 3);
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
  assert.equal(scene.getMaterialByName("matSkyGlow").depthFunction, 519, "the guide + hazard triangles are drawn over everything (ALWAYS)");
  assert.equal(scene.getMeshByName("sky-guide").renderingGroupId, 1, "after the smoke too");
  assert.equal(scene.getMeshByName("sky-hints"), null, "the T156 rings are gone");
  // T156b follow-up: the envelope's skin see-through (vertex alpha, its own matDessertCotton: alpha 1, no clone), the rig solid
  const envM = scene.getMeshByName("dessert-balloon-envelope"), col = envM.getVerticesData("color");
  let skin = 0, solid = 0; for (let i = 3; i < col.length; i += 4) { if (Math.abs(col[i] - 0.5) < 1e-6) skin++; else if (col[i] === 1) solid++; }
  assert.ok(envM.hasVertexAlpha && envM.material.alpha === 1 && skin > 1000 && solid >= 1200 && skin + solid === col.length / 4, `skin ${skin} at 50%, rig ${solid} solid`);
  assert.equal(look.balloon.info().envelopeAlpha, 0.5);
  const inst = scene.meshes.filter((m) => m.sourceMesh), src = new Set(inst.map((m) => m.sourceMesh));
  assert.ok(inst.length > 300 && src.size < 30, `instanced: ${inst.length} instances of ${src.size} sources`);
  assert.ok([...src].every((m) => !m.isEnabled(false)), "the sources themselves never draw");
  assert.ok(!scene.meshes.some((m) => /balloon-basket/.test(m.name) && m.getTotalVertices() === 0));
  const f = createFlight(course); startFlight(f);
  for (let i = 0; i < 120; i++) stepFlight(f, { x: 0.3, y: 0 }, 1 / 60, { invincible: true });
  look.update({ f, pose: flightPose(f), T: f.s / course.speed, dt: 1 / 60, camera: null, collected: f.gems.collected, guide: flightGuide(f) });
  const info = look.info();
  assert.ok(info.obstacles > 0 && info.obstacles < info.obstacleTotal, `only the next stretch is on: ${info.obstacles} of ${info.obstacleTotal}`);
  assert.ok(look.balloonRoot.position.z === f.s && look.balloonRoot.rotation.z < 0, "the balloon at its pose, leaning into the move");
  look.setBalloonShown(false); look.setBalloonShown(true);
  // the hub's balloon (built without envelopeAlpha) stays fully solid, also next to the sky's
  const { buildBalloon } = await import("../src/world/dessert/balloon.js");
  const hubB = buildBalloon(scene, { ...balloonPlanForTest(), moors: [], pegs: [] }, { opaque: scene.getMaterialByName("matSkyCandy"), glaze: scene.getMaterialByName("matSkyGlaze"), shadows: false });
  const hubEnv = hubB.meshes.find((m) => /envelope/.test(m.name)), hc = hubEnv.getVerticesData("color");
  assert.ok(!hubEnv.hasVertexAlpha && hubB.material !== look.balloon.material && hubB.material.alpha === 1 && [...hc].every((x, i) => i % 4 !== 3 || x === 1), "the hub balloon: solid, its own material");
  assert.equal(hubB.info().envelopeAlpha, 1);
  hubB.dispose();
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

test("Stages panel: Dessert Town -> Where has Sky flight (candy-sky from its start) just before Castle (T161), which ends the list", () => {
  const g = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true }).find((x) => x.id === "candy");
  const list = g.entries.filter((x) => x.kind !== "spokes"); // (2026-12-31: "Hub - 5 spokes cleared" comes after the stages)
  const e = list[list.length - 2], last = list[list.length - 1];
  assert.deepEqual([e.label, e.kind, e.stage], ["Sky flight", "play", "candy-sky"]);
  assert.deepEqual([last.label, last.kind, last.stage], ["Castle", "play", "candy-castle"], "T161: the castle ends the list");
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
  assert.match(src, /const guide = f\.phase === "flying" \? F\.FL\.flightGuide\(f\) : null;/, "T156b: the guide only while flying");
  assert.doesNotMatch(src, /depthHints\(/, "T156b: no more depth-hint rings");
  assert.match(src, /mx: st\.x, my: st\.y, mz: st\.z, feetY: -1e6, radius: SKY_SEE\.radius/, "T156b follow-up: passed obstacles between the camera and the balloon dither away");
  assert.match(src, /SEE_THROUGH\.radius = SKY_SEE\.groundRadius/, "the ground stages' see-through radius back on leaving");
  assert.match(src, /saveCheckpoint\(progress, stage\.id, e\.index, f\.gems\.collected/);
  assert.match(src, /const SKY_AGAIN = "Ayo coba lagi, Super Koy!";/);
  assert.match(src, /setSkyDone\(progress, true\)/);
  assert.match(src, /clearScreen\.show\(\{ hasNext: false, gemsFound: found, gemsTotal: total, soon: SKY_SOON, back: "Back to Dessert Town" \}\)/);
  assert.match(src, /if \(stage && stage\.kind === "flight" && stage\.returnTo\) flightToHub\(\)/);
  assert.ok(src.indexOf("player.parent = null") < src.indexOf("if (stage) { stage.dispose();"), "Koy leaves the basket before the look is disposed");
});

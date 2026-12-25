// T155: the balloon sky zone's pure logic (src/logic/balloonFlight.js + balloonCourse.js) and its course file public/stages/candy-sky.json
// (made by team/reports/T155-shots/tools/make-sky.mjs). The full bot runs are tests/stages/balloon-sky.test.mjs.
// T156b: flightGuide (the flight-path guide's hazards / gems), partPoint, blinkRate.
// Run: node --test tests/balloon-flight.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BODY, OBSTACLE, RULES, prepareCourse, validateCourse, balloonCaps, contact, shapesAt, localShapes, obstacleMotion, motionSpeed, gateOpen,
  toWorld, castleView, sectionAt, gemLineAt, obstaclesNear,
} from "../src/logic/balloonCourse.js";
import {
  FLIGHT, createFlight, startFlight, stepFlight, restartFlight, flightPose, depthHints, flightInput, gemsBefore, autopilot, spawnPoint,
  GUIDE, flightGuide, partPoint, blinkRate,
} from "../src/logic/balloonFlight.js";

const JSON_SKY = JSON.parse(readFileSync(new URL("../public/stages/candy-sky.json", import.meta.url), "utf8"));
const DT = 1 / 60;
const DEG = Math.PI / 180;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} vs ${b} (+-${eps})`);

// A small test course: nothing in it unless given.
function mini({ obstacles = [], gems = [], checkpoints = [], end = { glideS: 900, stopS: 925 }, dock = { s: 925, u: 0, v: 0 } } = {}) {
  return prepareCourse({
    kind: "flight", flight: { speed: 10, window: { halfW: 14, halfH: 12.5, soft: 3 }, line: { x: 0, y: 70, z: 0, yaw: 0 } },
    look: { drawDistance: 170 }, start: { s: 0, u: 0, v: 0 }, sections: [{ id: 1, name: "a", s0: 0, s1: 925 }],
    obstacles, gems, checkpoints, end, dock,
  });
}
// a full wall (its hole far outside the window): one bump per wall
const fullWall = (id, s) => ({ id, type: "wall", s, u: 0, v: 0, size: { w: 60, h: 60, depth: 3, hole: { u: 200, v: 0, w: 4, h: 4 } }, motion: { kind: "static" } });
const cpAt = (s) => ({ s, u: 0, v: 0, r: 18, restart: { s: s + FLIGHT.restartAfter, u: 0, v: 0 } });
function run(f, input, secs, opts) {
  const ev = [];
  for (let t = 0; t < secs - 1e-9; t += DT) ev.push(...stepFlight(f, typeof input === "function" ? input(f) : input, DT, opts));
  return ev;
}
const flying = (course, o) => { const f = createFlight(course, o); startFlight(f); return f; };

// ---------------------------------------------------------------- steering ----------------------------------------------------------------

test("steering: full stick reaches 8 m/s in about 0.3 s and stops in about 0.4 s; stick up = up; forward speed constant", () => {
  const f = flying(mini());
  run(f, { x: 1, y: 0 }, 0.15);
  near(f.vu, 4, 0.2, "half way at 0.15 s");
  run(f, { x: 1, y: 0 }, 0.15);
  near(f.vu, FLIGHT.steerMax, 0.15, "full at 0.3 s");
  run(f, { x: 1, y: 0 }, 0.5);
  assert.equal(f.vu, FLIGHT.steerMax, "never faster than full stick");
  run(f, { x: 0, y: 0 }, 0.3);
  assert.ok(f.vu > 1.5 && f.vu < 2.5, `still easing out at 0.3 s (${f.vu})`);
  run(f, { x: 0, y: 0 }, 0.12);
  assert.equal(f.vu, 0, "stopped after 0.4 s");
  const g = flying(mini());
  run(g, { x: 0, y: 1 }, 1);
  assert.ok(g.v > 4 && g.vv > 7.9, "stick up moves the balloon up (never inverted)");
  near(g.s, 10, 1e-6, "forward: 10 m in 1 s whatever the stick");
  const h = flying(mini());
  run(h, { x: 3, y: 4 }, 1);
  near(Math.hypot(h.vu, h.vv), FLIGHT.steerMax, 0.01, "an over-long stick is clamped to length 1");
});

test("steering: turning round brakes first (no snap from +8 to -8)", () => {
  const f = flying(mini());
  run(f, { x: 1, y: 0 }, 0.6);
  stepFlight(f, { x: -1, y: 0 }, DT);
  assert.ok(f.vu > FLIGHT.steerMax - 0.5, "one frame of full left barely changes it");
  run(f, { x: -1, y: 0 }, 0.4);
  assert.ok(f.vu <= 0.2, "stopped after ~0.4 s");
});

test("window: soft edges slow the balloon to a stop at the edge (one edge event), the edge is a hard clamp", () => {
  const C = mini(), f = flying(C);
  let ev = run(f, { x: 1, y: 0 }, 6);
  assert.ok(f.u <= C.window.halfW + 1e-9 && f.u > C.window.halfW - 0.6, `at the right edge (${f.u})`);
  assert.ok(Math.abs(f.vu) < 0.5, "nearly no speed left at the edge");
  assert.equal(ev.filter((e) => e.type === "edge" && e.axis === "u" && e.side === 1).length, 1, "one puff");
  ev = run(f, { x: 1, y: 0 }, 3);
  assert.equal(ev.filter((e) => e.type === "edge").length, 0, "no more puffs while it stays there");
  // half way through the soft band the outward speed is halved
  const g = flying(C);
  g.u = C.window.halfW - C.window.soft / 2;
  g.vu = FLIGHT.steerMax;
  stepFlight(g, { x: 1, y: 0 }, DT);
  near(g.vu, FLIGHT.steerMax / 2, 0.3, "half speed in the middle of the soft band");
  const d = flying(C);
  run(d, { x: 0, y: -1 }, 6);
  assert.ok(d.v >= -C.window.halfH - 1e-9 && d.v < -C.window.halfH + 0.6, "bottom edge");
  const back = flying(C); back.u = C.window.halfW - 0.1;
  run(back, { x: -1, y: 0 }, 0.5);
  assert.ok(back.u < C.window.halfW - 1, "moving inwards from the edge is never slowed");
});

test("feel: lean into sideways moves (12 deg), nose up / down (5 deg), bob only when the stick is let go", () => {
  const f = flying(mini());
  f.u = -13; // (from the far side: full speed for the whole test, never slowed by the soft band)
  run(f, { x: 1, y: 0 }, 1.5);
  near(f.lean, 12 * DEG, 0.3 * DEG, "lean right");
  f.u = 13;
  run(f, { x: -1, y: 0 }, 1.5);
  near(f.lean, -12 * DEG, 0.3 * DEG, "lean left");
  f.v = -12;
  run(f, { x: 0, y: 1 }, 1.5);
  near(f.pitch, 5 * DEG, 0.2 * DEG, "nose up");
  near(f.lean, 0, 0.3 * DEG, "upright when not moving sideways");
  assert.equal(f.bobW, 0, "no bob while steering");
  run(f, { x: 0, y: 0 }, 1.5);
  assert.equal(f.bobW, 1, "bob fades in once let go");
  let maxBob = 0;
  for (let i = 0; i < 300; i++) { stepFlight(f, { x: 0, y: 0 }, DT); maxBob = Math.max(maxBob, Math.abs(flightPose(f).bob)); }
  assert.ok(maxBob > 0.3 && maxBob <= FLIGHT.bobAmp + 1e-9, `gentle bob (${maxBob})`);
  const p = flightPose(f);
  near(p.y - p.foot.y, BODY.footBelow, 1e-9, "foot = basket floor under the hit centre");
  assert.equal(p.yaw, 0);
});

// ---------------------------------------------------------------- hit shapes ----------------------------------------------------------------

test("hit body: basket + envelope capsules at ~70% of the drawing; the 1.6x body for the gap rule", () => {
  assert.equal(BODY.caps.length, 2);
  const env = BODY.caps.find((c) => c.part === "envelope"), bas = BODY.caps.find((c) => c.part === "basket");
  near(env.r * 2, 0.7 * 8, 1e-9, "envelope width 70% of 8 m");
  near(bas.r, 0.7 * 1.5, 1e-9, "basket radius 70% of 1.5 m");
  near(env.b + env.r - (env.a - env.r), 0.7 * 10, 1e-9, "envelope height 70% of 10 m");
  assert.ok(env.b + env.r <= BODY.drawn.up && -(bas.a - bas.r) <= BODY.drawn.down, "inside the drawing");
  assert.ok(bas.b + bas.r > env.a - env.r, "basket + rig capsule reaches into the envelope's capsule: nothing slips between them");
  const caps = balloonCaps(100, 1, 2), big = balloonCaps(100, 1, 2, 0, RULES.gapScale);
  for (const c of caps) { assert.equal(c.a[0], 100); assert.equal(c.a[1], 1); }
  near(big[1].r, env.r * 1.6, 1e-9);
  near(big[1].b[2] - 2, env.b * 1.6, 1e-9, "scaled about the centre");
  const lean = balloonCaps(0, 0, 0, 12 * DEG);
  near(lean[1].b[1], env.b * Math.sin(12 * DEG), 1e-9, "lean tilts the top to +u");
  // a gumball beside the balloon: just clear / just touching
  const C = mini();
  const ball = (u) => ({ id: "g", type: "gumball", s: 0, u, v: 2.4, size: { r: 3 }, motion: { kind: "static" } });
  const hitR = 3 - OBSTACLE.give;
  assert.ok(contact(balloonCaps(0, 0, 0), [ball(env.r + hitR + 0.05)], 0).clear > 0);
  assert.ok(contact(balloonCaps(0, 0, 0), [ball(env.r + hitR - 0.05)], 0).clear < 0);
  void C;
});

test("obstacle shapes: each type's hit shapes are OBSTACLE.give smaller than the drawing", () => {
  const g = OBSTACLE.give;
  const candy = localShapes({ type: "candy", size: { len: 14, r: 2.6, angle: 0 } });
  assert.equal(candy.length, 1); near(candy[0].r, 2.6 - g, 1e-9); near(candy[0].b[1], 7 - 2.6, 1e-9);
  const mal = localShapes({ type: "marshmallow", size: { blocks: [[0, 5, 0, 4], [1, -5, 0, 4]] } });
  assert.equal(mal.length, 2); assert.equal(mal[0].k, "box"); near(mal[0].h[0], 4 - g, 1e-9);
  const wm = localShapes({ type: "windmill", size: { blades: 3, len: 16, bladeR: 1.6, hubR: 2.8, post: 40, postR: 1.2 } });
  assert.equal(wm.length, 5, "hub + post + 3 blades"); assert.equal(wm.filter((s) => s.tag === "turn").length, 3);
  const wall = localShapes({ type: "wall", size: { w: 48, h: 56, depth: 3, hole: { u: 0, v: 0, w: 12, h: 22 } } });
  assert.equal(wall.length, 4);
  const gate = localShapes({ type: "gate", size: { barW: 24, h: 56, depth: 3, open: 13, closed: 3 } });
  assert.equal(gate.length, 2);
  const sw = localShapes({ type: "swarm", size: { R: 13, n: 9, beanLen: 4, beanR: 1.4 } });
  assert.equal(sw.length, 9);
  assert.throws(() => localShapes({ type: "teapot", size: {} }));
});

// ---------------------------------------------------------------- motions ----------------------------------------------------------------

test("motions over time: static, bob, slide, spin, gate, swarm", () => {
  const st = { type: "gumball", s: 50, u: 1, v: 2, size: { r: 3 }, motion: { kind: "static" } };
  assert.deepEqual(shapesAt(st, 0)[0].a, shapesAt(st, 7)[0].a, "static stays");
  const bob = { ...st, motion: { kind: "bob", amp: 4, period: 8, phase: 0 } };
  near(obstacleMotion(bob, 2).dv, 4, 1e-9, "top at a quarter period"); near(obstacleMotion(bob, 6).dv, -4, 1e-9);
  near(shapesAt(bob, 2)[0].a[2], 6, 1e-9);
  near(motionSpeed(bob), (2 * Math.PI * 4) / 8, 1e-9);
  const sl = { type: "cane", s: 0, u: 0, v: 0, size: { len: 50, r: 1.6, axis: "v" }, motion: { kind: "slide", axis: "u", amp: 7, period: 15, phase: 0.25 } };
  near(obstacleMotion(sl, 0).du, 7, 1e-9); near(obstacleMotion(sl, 7.5).du, -7, 1e-9); near(obstacleMotion(sl, 0).dv, 0, 1e-9);
  near(shapesAt(sl, 0)[0].a[1], 7, 1e-9, "the whole bar slides");
  const wm = { type: "windmill", s: 0, u: 0, v: 0, size: { blades: 3, len: 16, bladeR: 1.6, hubR: 2.8, post: 40, postR: 1.2 }, motion: { kind: "spin", rate: 0.2, phase: 0 } };
  const tip0 = shapesAt(wm, 0)[2].b, tip = shapesAt(wm, Math.PI / 2 / 0.2)[2].b; // blade 0 at t: angle 0 -> 90 deg
  near(tip0[1], 16 - 1.6, 1e-9); near(tip0[2], 0, 1e-9);
  near(tip[1], 0, 1e-9); near(tip[2], 16 - 1.6, 1e-9, "blade 0 points up after a quarter turn");
  assert.deepEqual(shapesAt(wm, 0)[1].b, shapesAt(wm, 3)[1].b, "the post does not turn");
  near(motionSpeed(wm), 0.2 * 16, 1e-9);
  const gm = { period: 16, open: 0.6, move: 0.17, phase: 0 };
  assert.equal(gateOpen(gm, 0), 1); assert.equal(gateOpen(gm, 9.5), 1, "open for 60% of the cycle");
  assert.equal(gateOpen(gm, 0.79 * 16 + 0.05), 0, "closed after closing"); near(gateOpen(gm, 16 - 0.001), 1, 1e-3, "opened again by the cycle's end");
  const mid = gateOpen(gm, (0.6 + 0.085) * 16); near(mid, 0.5, 1e-9, "half way closing");
  const gate = { type: "gate", s: 0, u: 0, v: 0, size: { barW: 24, h: 56, depth: 3, open: 13, closed: 3 }, motion: { kind: "gate", ...gm } };
  const open = shapesAt(gate, 0), shut = shapesAt(gate, 0.8 * 16);
  near(open[1].lo[1] - open[0].hi[1], 13 + 2 * OBSTACLE.give, 1e-9, "open hit gap");
  near(shut[1].lo[1] - shut[0].hi[1], 3 + 2 * OBSTACLE.give, 1e-9, "closed hit gap");
  assert.ok(contact(balloonCaps(0, 0, 0), [gate], 0).clear > 0, "the balloon fits the open gate");
  assert.ok(contact(balloonCaps(0, 0, 0), [gate], 0.8 * 16).clear < 0, "but not the closed one");
  const sw = { type: "swarm", s: 0, u: 0, v: 0, size: { R: 13, n: 9, beanLen: 4, beanR: 1.4 }, motion: { kind: "swarm", rate: 0.18, phase: 0 } };
  const b0 = shapesAt(sw, 0)[0], b1 = shapesAt(sw, Math.PI / 0.18)[0];
  near((b0.a[1] + b0.b[1]) / 2, 13, 1e-9); near((b1.a[1] + b1.b[1]) / 2, -13, 1e-9, "bean 0 half way round after pi / rate s");
  assert.ok(contact(balloonCaps(0, 0, 0), [sw], 3).clear > 2, "the ring's middle is wide open");
  const wall = { type: "wall", s: 0, u: 0, v: 0, size: { w: 48, h: 56, depth: 3, hole: { u: -6, v: 3, w: 12, h: 22 } }, motion: { kind: "static" } };
  assert.ok(contact(balloonCaps(0, -6, 3), [wall], 0).clear > 0, "through the hole");
  assert.ok(contact(balloonCaps(0, 6, 3), [wall], 0).clear < 0, "into the wall");
  assert.ok(contact(balloonCaps(10, 6, 3), [wall], 0).clear > 5, "well past the wall");
});

// ---------------------------------------------------------------- bumps, hearts, restarts ----------------------------------------------------------------

test("bump: pushed away, wobble, minus 1 heart, then 1.5 s without damage (blink); the dev switch keeps the hearts", () => {
  const C = mini({ obstacles: [{ id: "ball", type: "gumball", s: 40, u: 3, v: 0, size: { r: 4 }, motion: { kind: "static" } }] });
  const f = flying(C);
  const ev = run(f, { x: 0, y: 0 }, 4);
  const bumps = ev.filter((e) => e.type === "bump");
  assert.equal(bumps.length, 1, "one bump");
  const b = bumps[0];
  assert.equal(b.result, "hurt"); assert.equal(b.hearts, 2); assert.equal(b.damage, 1); assert.equal(b.obstacle, "ball");
  assert.ok(b.dir.u < -0.5, "pushed away from the gumball (it is on the right)");
  assert.ok(f.u < -1, `the push moved the balloon left (${f.u})`);
  assert.ok(f.wobble < 1 && f.wobble >= 0);
  // the no-damage window
  const g = flying(C);
  let t = 0, bumpT = null, blinkSeen = false, wobbleSeen = 0;
  while (t < 6) {
    const e = stepFlight(g, { x: 0, y: 0 }, DT); t += DT;
    if (e.some((x) => x.type === "bump")) bumpT = t;
    if (flightPose(g).blink) blinkSeen = true;
    if (bumpT !== null && t < bumpT + 1) wobbleSeen = Math.max(wobbleSeen, Math.abs(flightPose(g).wobble));
  }
  assert.ok(wobbleSeen > 3 * DEG, `wobbles after the bump (${(wobbleSeen / DEG).toFixed(1)} deg)`);
  assert.ok(blinkSeen, "blinks after the bump");
  near(g.safeUntil - bumpT, FLIGHT.noDamage, DT + 1e-9);
  assert.equal(flightPose(g).blink, false, "blink over");
  // inside the no-damage window, overlapping does nothing
  const h = flying(mini({ obstacles: [{ id: "block", type: "marshmallow", s: 40, u: 0, v: 0, size: { blocks: [[0, 0, 0, 30]] }, motion: { kind: "static" } }] }));
  const hev = run(h, { x: 0, y: 0 }, 3.5 + 1.4);
  const hb = hev.filter((e) => e.type === "bump");
  assert.ok(hb.length >= 2);
  for (let i = 1; i < hb.length; i++) assert.ok(hb[i].at.s - hb[i - 1].at.s >= FLIGHT.noDamage * 10 - 0.2, "bumps at least 1.5 s apart");
  // dev "cannot get hurt"
  const d = flying(C);
  const dev = run(d, { x: 0, y: 0 }, 4, { invincible: true }).filter((e) => e.type === "bump");
  assert.equal(dev.length, 1); assert.equal(dev[0].result, "ignored"); assert.equal(dev[0].damage, 0); assert.equal(d.health.hearts, 3);
  assert.ok(d.u < -1, "still pushed");
});

test("hearts: 3 bumps -> lost -> restart after the last checkpoint, centred, full hearts; collected gems kept", () => {
  const C = mini({
    checkpoints: [cpAt(100)],
    gems: [{ s: 50, u: 0, v: 0 }, { s: 120, u: 0, v: 0 }, { s: 400, u: 0, v: 0 }],
    obstacles: [fullWall("w1", 150), fullWall("w2", 200), fullWall("w3", 250)],
  });
  const f = flying(C);
  const ev = run(f, { x: 0, y: 0 }, 30);
  assert.deepEqual(ev.filter((e) => e.type === "checkpoint").map((e) => e.index), [0]);
  assert.deepEqual(ev.filter((e) => e.type === "bump").map((e) => e.hearts), [2, 1, 0]);
  assert.equal(ev.filter((e) => e.type === "lost").length, 1);
  assert.equal(f.phase, "lost");
  const sLost = f.s;
  assert.deepEqual(run(f, { x: 1, y: 0 }, 1), [], "nothing moves while lost (the caller fades)");
  assert.equal(f.s, sLost);
  assert.deepEqual([...f.gems.collected], [true, true, false]);
  restartFlight(f);
  assert.equal(f.phase, "ready"); assert.equal(f.health.hearts, 3);
  assert.equal(f.s, 100 + FLIGHT.restartAfter); assert.equal(f.u, 0); assert.equal(f.v, 0); assert.equal(f.vu, 0);
  assert.equal(f.gems.found, 2, "gems kept across the restart");
  assert.deepEqual(run(f, { x: 0, y: 0 }, 1), [], "ready: waits for startFlight (the 3-2-1)");
  startFlight(f);
  const again = run(f, { x: 0, y: 0 }, 3);
  assert.equal(again.filter((e) => e.type === "checkpoint").length, 0, "the restart is past the arch");
  assert.equal(again.filter((e) => e.type === "gem").length, 0, "collected gems do not come back");
  // no checkpoint crossed yet: back to the start
  const g = flying(mini({ obstacles: [fullWall("a", 60), fullWall("b", 90), fullWall("c", 120)] }));
  run(g, { x: 0, y: 0 }, 20);
  assert.equal(g.phase, "lost");
  restartFlight(g);
  assert.deepEqual({ s: g.s, u: g.u, v: g.v }, spawnPoint(g.course, -1));
});

test("start after a checkpoint (Continue / dev cp) with its saved gem list", () => {
  const C = mini({ checkpoints: [cpAt(100), cpAt(200)], gems: [{ s: 50, u: 0, v: 0 }, { s: 150, u: 0, v: 0 }, { s: 250, u: 0, v: 0 }] });
  assert.deepEqual(gemsBefore(C, 1), [0, 1]); assert.deepEqual(gemsBefore(C, 0), [0]); assert.deepEqual(gemsBefore(C, -1), []);
  const f = createFlight(C, { cp: 1, collected: gemsBefore(C, 1) });
  assert.equal(f.s, 206); assert.equal(f.cp, 1); assert.equal(f.gems.found, 2);
  startFlight(f);
  run(f, { x: 0, y: 0 }, 6);
  assert.equal(f.gems.found, 3);
});

test("gems: picked up by the balloon's body (about its drawing), not from far away", () => {
  const C = mini({ gems: [{ s: 30, u: 0, v: 0 }, { s: 40, u: 0, v: -6.5 }, { s: 50, u: 3.5, v: 0 }, { s: 60, u: 9, v: 0 }, { s: 70, u: 0, v: 9 }] });
  const f = flying(C);
  const got = run(f, { x: 0, y: 0 }, 8).filter((e) => e.type === "gem").map((e) => e.index);
  assert.deepEqual(got, [0, 1, 2], "centre, under the basket, the envelope's side; not 9 m off, not over the crown");
});

test("end: at glideS the controls let go, the balloon glides to the dock and stops at stopS, then done", () => {
  const C = mini({ end: { glideS: 100, stopS: 125 }, dock: { s: 125, u: 3, v: -2 } });
  const f = flying(C);
  let ev = run(f, { x: -1, y: 1 }, 10 + DT);
  assert.equal(ev.filter((e) => e.type === "glide").length, 1);
  assert.equal(f.phase, "glide");
  const t0 = f.time;
  ev = run(f, { x: -1, y: 1 }, 6);
  const done = ev.filter((e) => e.type === "done");
  assert.equal(done.length, 1);
  assert.equal(f.phase, "done");
  near(f.s, 125, 1e-6); near(f.u, 3, 1e-6, "at the dock, whatever the stick"); near(f.v, -2, 1e-6);
  assert.deepEqual(run(f, { x: 1, y: 1 }, 1), [], "nothing after done");
  void t0;
  // the glide eases: speed falls from 10 m/s to 0, about 2 * 25 / 10 = 5 s
  const g = flying(C);
  run(g, { x: 0, y: 0 }, 10 + DT);
  let t = 0, lastS = g.s, firstV = null, lastV = null;
  while (g.phase === "glide" && t < 10) { stepFlight(g, { x: 0, y: 0 }, DT); t += DT; const v = (g.s - lastS) / DT; if (firstV === null) firstV = v; lastV = v; lastS = g.s; }
  near(t, 5, 0.1, "glide length"); near(firstV, 10, 0.1, "starts at flight speed"); assert.ok(lastV < 0.2, "stops softly");
});

test("depth hints: obstacles within 3 s, where they cross the balloon's plane, overlap yes / no", () => {
  const C = mini({ obstacles: [
    { id: "near", type: "gumball", s: 20, u: 0, v: 0, size: { r: 3 }, motion: { kind: "static" } },
    { id: "bob", type: "gumball", s: 25, u: 12, v: 0, size: { r: 3 }, motion: { kind: "bob", amp: 4, period: 8, phase: 0 } },
    { id: "far", type: "gumball", s: 45, u: 0, v: 0, size: { r: 3 }, motion: { kind: "static" } },
  ] });
  const f = flying(C);
  let h = depthHints(f, 3);
  assert.deepEqual(h.map((x) => x.id), ["near", "bob"], "45 m ahead is more than 3 s");
  const a = h[0], b = h[1];
  near(a.eta, 2, 1e-9); assert.equal(a.overlap, true, "straight ahead: overlap");
  near(b.v, 4 * Math.sin(2 * Math.PI * (2.5 / 8)), 1e-9, "the bobbing gumball where it will be when the balloon gets there");
  assert.equal(b.overlap, false);
  f.u = 9;
  h = depthHints(f, 3);
  assert.equal(h.find((x) => x.id === "near").overlap, false, "moved aside: no overlap");
  assert.equal(h.find((x) => x.id === "bob").overlap, true, "now in the bobbing one's way");
  assert.ok(h[0].near && Number.isFinite(h[0].near.u), "nearest point given");
  f.s = 35; f.u = 0;
  assert.deepEqual(depthHints(f, 3).map((x) => x.id), ["far"], "passed ones drop out (once out of the balloon's reach)");
});

// ---------------------------------------------------------------- T156b: the flight-path guide ----------------------------------------------------------------

// a ghost flight: the balloon held at (u, v) flown straight on for secs (no push, no lean): every obstacle it touches, in touch order
function ghostTouches(course, s0, u, v, secs = GUIDE.secs) {
  const out = [];
  for (let i = 0; i * (course.speed / 60) <= secs * course.speed + 1e-9; i++) {
    const s = s0 + i * (course.speed / 60);
    for (const o of obstaclesNear(course, s)) if (!out.includes(o.id) && contact(balloonCaps(s, u, v), [o], s / course.speed).clear < 0) out.push(o.id);
  }
  return out;
}
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

test("flightGuide: marks exactly the obstacles the held balloon would hit within 3 s (the real course, 600 spots), the first = stepFlight's first bump", () => {
  const C = prepareCourse(JSON_SKY), r = rng(156), all = { ...GUIDE, max: 99 };
  let withHits = 0, checked = 0;
  for (let n = 0; n < 600; n++) {
    const s0 = 30 + r() * 2060, u = (r() * 2 - 1) * 14, v = (r() * 2 - 1) * 12.5;
    if (contact(balloonCaps(s0, u, v), obstaclesNear(C, s0), s0 / C.speed).clear < 0.05) continue; // (not already touching)
    const f = flying(C); f.s = s0; f.u = u; f.v = v;
    const g = flightGuide(f, all), ids = [...new Set(g.hazards.map((h) => h.id))];
    assert.deepEqual(ids.sort(), ghostTouches(C, s0, u, v).sort(), `spot ${s0.toFixed(1)}, ${u.toFixed(1)}, ${v.toFixed(1)}`);
    for (const h of g.hazards) assert.ok(h.eta >= 0 && h.eta <= GUIDE.secs + 1e-9 && Math.abs(h.ds - h.eta * C.speed) < 1e-9);
    // stepFlight (no stick, she holds her place) bumps into the first one, at its time
    let bump = null;
    for (let i = 0; i < 3 * 60 && !bump; i++) for (const e of stepFlight(f, { x: 0, y: 0 }, DT, { invincible: true })) if (e.type === "bump") { bump = { id: e.obstacle, t: i * DT + DT }; break; }
    if (g.hazards.length) { withHits++; assert.ok(bump && bump.id === g.hazards[0].id && Math.abs(bump.t - g.hazards[0].eta) < 0.02, `first bump ${JSON.stringify(bump)} vs ${g.hazards[0].id} at ${g.hazards[0].eta.toFixed(3)}`); }
    else assert.equal(bump, null, "no hazard: no bump in 3 s");
    checked++;
  }
  assert.ok(checked > 400 && withHits > 60, `${checked} spots, ${withHits} with a hazard ahead`);
});

test("flightGuide: steering out of the way clears it; one triangle per spot, the nearest 3; the trail ends at the first hazard", () => {
  const C = mini({ obstacles: [
    { id: "gum", type: "gumball", s: 25, u: 0, v: 0, size: { r: 3 }, motion: { kind: "static" } },
    { id: "mill", type: "windmill", s: 60, u: 30, v: 0, size: { blades: 3, len: 16, bladeR: 1.6, hubR: 2.8, post: 0, postR: 1 }, motion: { kind: "spin", rate: 0.2, phase: 0 } },
    { id: "w1", type: "wall", s: 22, u: -40, v: 0, size: { w: 20, h: 20, depth: 3, hole: { u: 0, v: 0, w: 4, h: 4 } }, motion: { kind: "static" } },
  ] });
  const f = flying(C);
  let g = flightGuide(f);
  assert.deepEqual(g.hazards.map((h) => h.id), ["gum"]);
  const h = g.hazards[0];
  near(h.at[0], 25, 1e-9, "the mark on the gumball's middle (its axis)"); near(h.eta, (25 - Math.sqrt((3 - OBSTACLE.give + 2.8) ** 2 - 1.7 ** 2)) / 10, 0.02, "time to contact (the envelope capsule's foot 1.7 m over the centre)");
  near(g.len, 25, 1e-9, "the trail runs up to the hazard"); assert.equal(g.hit, true);
  f.u = 7; g = flightGuide(f);
  assert.deepEqual(g.hazards, [], "steered out of the way: nothing"); near(g.len, GUIDE.secs * 10, 1e-9, "the full 3 s trail"); assert.equal(g.hit, false);
  // a windmill hub + its blades at one spot: one triangle; a part on the move keeps its mark (partPoint)
  f.s = 30; f.u = 30; f.v = 0; g = flightGuide(f);
  assert.equal(g.hazards.length, 1, `one triangle for the hub spot: ${JSON.stringify(g.hazards.map((x) => [x.part, x.at]))}`);
  const o = C.obstacles.find((x) => x.id === "mill");
  const ang = 0.2 * 5.6; // blade 0's angle when the balloon reaches the windmill (s 56..60)
  f.s = 50; f.u = 30 + 9 * Math.cos(ang); f.v = 9 * Math.sin(ang); g = flightGuide(f); // in a blade's sweep: the blade that will be there
  const bl = g.hazards.find((x) => x.id === "mill");
  assert.ok(bl && bl.part >= 1, "a blade marked");
  const then = partPoint(o, bl.part, bl.local, bl.s / 10);
  for (let k = 0; k < 3; k++) near(then[k], bl.at[k], 1e-9, "partPoint at the touch time = the mark");
  const now = partPoint(o, bl.part, bl.local, f.s / 10), sh = shapesAt(o, f.s / 10)[bl.part];
  const segD = (p, a, b) => { const d = [b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2, t = Math.max(0, Math.min(1, ((p[1] - a[1]) * d[0] + (p[2] - a[2]) * d[1]) / L)); return Math.hypot(p[1] - a[1] - d[0] * t, p[2] - a[2] - d[1] * t); };
  assert.ok(segD(now, sh.a, sh.b) < 1e-6 && Math.hypot(now[1] - then[1], now[2] - then[2]) > 0.5, "now: on the same blade where it is now (it turns)");
  // at most GUIDE.max, nearest first
  const many = mini({ obstacles: [0, 1, 2, 3, 4].map((k) => ({ id: `g${k}`, type: "gumball", s: 12 + k * 5, u: 0, v: 0, size: { r: 3 }, motion: { kind: "static" } })) });
  const fm = flying(many), gm = flightGuide(fm);
  assert.deepEqual(gm.hazards.map((x) => x.id), ["g0", "g1", "g2"]);
});

test("flightGuide gems: the ones she collects if she holds this line, before the first touch (stepFlight agrees)", () => {
  const C = mini({ gems: [{ s: 12, u: 0, v: 0 }, { s: 18, u: 3, v: 1 }, { s: 22, u: 10, v: 0 }, { s: 40, u: 0, v: 0 }, { s: 23, u: 0, v: 0 }, { s: 28, u: 0, v: 0 }], obstacles: [
    { id: "gum", type: "gumball", s: 32, u: 0, v: 0, size: { r: 3 }, motion: { kind: "static" } },
  ] });
  const f = flying(C), g = flightGuide(f);
  assert.deepEqual(g.gems, [0, 1, 4], "on the line (the body's reach), not 10 m aside, not past the touch (s 28: the gumball is hit at ~26.8)");
  const got = [];
  for (let i = 0; i < 120; i++) for (const e of stepFlight(f, { x: 0, y: 0 }, DT, { invincible: true })) { if (e.type === "gem") got.push(e.index); if (e.type === "bump") i = 999; }
  assert.deepEqual(got.sort(), [0, 1, 4]);
  const f2 = flying(C); f2.gems.collected[0] = true; f2.gems.found = 1;
  assert.deepEqual(flightGuide(f2).gems, [1, 4], "collected ones are not marked");
});

test("blinkRate: about 1 blink/s 3 s away, faster as it comes closer, 3/s under 0.8 s and never faster", () => {
  near(blinkRate(3), 1, 1e-9); near(blinkRate(5), 1, 1e-9); near(blinkRate(0.8), 3, 1e-9); near(blinkRate(0), 3, 1e-9); near(blinkRate(-1), 3, 1e-9);
  let last = 0;
  for (let eta = 4; eta >= -0.5; eta -= 0.01) { const r = blinkRate(eta); assert.ok(r >= last - 1e-12 && r <= 3 + 1e-12, `eta ${eta.toFixed(2)}: ${r}`); last = r; }
  assert.ok(blinkRate(NaN) === 1 && blinkRate(Infinity) === 1, "no number: slow");
  assert.equal(GUIDE.fastRate, 3, "the photosensitivity cap");
});

test("input: touch stick, WASD, arrows, pad stick (dead zone) and d-pad all give the same { x, y }, up = up", () => {
  assert.deepEqual(flightInput({}), { x: 0, y: 0 });
  assert.deepEqual(flightInput({ keys: new Set(["KeyW"]) }), { x: 0, y: 1 });
  assert.deepEqual(flightInput({ keys: ["ArrowDown"] }), { x: 0, y: -1 });
  assert.deepEqual(flightInput({ keys: { KeyA: true } }), { x: -1, y: 0 });
  const diag = flightInput({ keys: new Set(["KeyD", "ArrowUp"]) });
  near(diag.x, Math.SQRT1_2, 1e-9); near(diag.y, Math.SQRT1_2, 1e-9);
  assert.deepEqual(flightInput({ stick: { x: 0.5, y: -0.25 } }), { x: 0.5, y: -0.25 });
  assert.deepEqual(flightInput({ pad: { axes: [0.1, -0.1], buttons: [] } }), { x: 0, y: 0 }, "pad dead zone");
  const up = flightInput({ pad: { axes: [0, -1], buttons: [] } });
  near(up.y, 1, 1e-9, "pad stick pushed up (axis 1 < 0) = balloon up");
  assert.deepEqual(flightInput({ pad: { axes: [0, 0], buttons: Object.assign([], { 12: { pressed: true } }) } }), { x: 0, y: 1 });
  assert.deepEqual(flightInput({ pad: { axes: [0, 0], buttons: Object.assign([], { 15: true }) } }), { x: 1, y: 0 });
  const all = flightInput({ keys: ["KeyD"], stick: { x: 1, y: 0 }, pad: { axes: [1, 0], buttons: [] } });
  near(Math.hypot(all.x, all.y), 1, 1e-9, "never longer than 1");
});

// ---------------------------------------------------------------- the course file ----------------------------------------------------------------

const SKY = prepareCourse(JSON_SKY);

test("candy-sky.json: kind flight, back to the hub, 4 sections, 3 checkpoint arches, 70-90 gems (15-25 a section), 3-4 minutes", () => {
  assert.equal(JSON_SKY.id, "candy-sky"); assert.equal(JSON_SKY.kind, "flight");
  assert.equal(JSON_SKY.returnTo.stage, "candy");
  assert.equal(SKY.sections.length, 4);
  assert.equal(SKY.checkpoints.length, 3);
  SKY.checkpoints.forEach((cp, i) => { near(cp.s, SKY.sections[i].s1, 1e-9, "an arch between sections"); assert.equal(cp.restart.u, 0); assert.equal(cp.restart.v, 0); });
  assert.ok(SKY.gems.length >= 70 && SKY.gems.length <= 90, `${SKY.gems.length} gems`);
  for (const sec of SKY.sections) {
    const n = SKY.gems.filter((g) => g.s >= sec.s0 && g.s < sec.s1).length;
    assert.ok(n >= 15 && n <= 25, `${sec.name}: ${n} gems`);
    const secs = (sec.s1 - sec.s0) / SKY.speed;
    assert.ok(secs >= 48 && secs <= 62, `${sec.name}: ${secs} s`);
  }
  const total = SKY.end.glideS / SKY.speed + (2 * (SKY.end.stopS - SKY.end.glideS)) / SKY.speed;
  assert.ok(total >= 180 && total <= 240, `${total} s`);
  for (const t of ["candy", "marshmallow", "windmill", "gumball", "cane", "wall", "gate", "swarm"]) assert.ok(SKY.obstacles.some((o) => o.type === t), t);
  assert.ok(SKY.obstacles.filter((o) => o.type === "swarm").every((o) => o.section === 4), "jelly-bean swarms in section 4");
  assert.ok(SKY.obstacles.filter((o) => o.section === 1).every((o) => o.motion.kind === "static"), "section 1 teaches with still obstacles");
  for (const o of JSON_SKY.obstacles) { const w = toWorld(SKY, o.s, o.u, o.v); near(o.x, w.x, 1e-3); near(o.y, w.y, 1e-3); near(o.z, w.z, 1e-3); }
  for (const g of JSON_SKY.gems) near(g.y, toWorld(SKY, g.s, g.u, g.v).y, 1e-3);
  assert.ok(SKY.look.drawDistance >= 4 * SKY.speed);
  assert.ok(Array.isArray(SKY.look.sky) && SKY.look.fog && SKY.castle && SKY.dock && SKY.decor.clouds.length && SKY.decor.smoke.length);
  assert.ok(SKY.decor.smoke.every((d) => d.s >= SKY.sections[3].s0), "smoke wisps near the castle only");
  assert.equal(sectionAt(SKY, 10).id, 1); assert.equal(sectionAt(SKY, 1700).id, 4);
});

test("castle view: readable from the start, grows all the way, real place when near", () => {
  let lastAng = 0;
  for (let s = 0; s <= SKY.end.stopS; s += 50) {
    const c = castleView(SKY, s), dist = Math.hypot(c.x - toWorld(SKY, s, 0, 0).x, c.y - toWorld(SKY, s, 0, 0).y, c.z - toWorld(SKY, s, 0, 0).z);
    const ang = (SKY.castle.size * c.scale) / dist;
    assert.ok(ang > lastAng, "grows"); lastAng = ang;
    if (s === 0) assert.ok(ang > 0.08, `readable from the start (${ang.toFixed(3)} rad)`);
  }
  const close = castleView(SKY, SKY.end.stopS);
  assert.equal(close.scale, 1);
});

test("validator: the generated course passes", () => {
  const r = validateCourse(SKY, { steerMax: FLIGHT.steerMax });
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
});

const broken = (edit) => { const j = structuredClone(JSON_SKY); edit(j); return validateCourse(prepareCourse(j), { steerMax: FLIGHT.steerMax }); };
const rules = (r) => new Set(r.errors.map((e) => e.rule));

test("validator rejects broken courses (gap, slow, visible, window, reach, opposite, gate, decor, end)", () => {
  // an obstacle moved onto the gem line
  let r = broken((j) => { const o = j.obstacles.find((x) => x.type === "gumball"); const p = gemLineAt(prepareCourse(JSON_SKY), o.s); o.u = p.u; o.v = p.v; o.motion = { kind: "static" }; });
  assert.ok(rules(r).has("gap"), "gap");
  // the gem line squeezed past a candy column: under 1.6x clearance but no real bump
  r = broken((j) => { for (const g of j.gems) if (g.s > 60 && g.s < 95) g.u = 2.5; });
  assert.ok(rules(r).has("gap"), "gap below 1.6x");
  r = broken((j) => { const o = j.obstacles.find((x) => x.motion.kind === "bob"); o.motion.period = 2; });
  assert.ok(rules(r).has("slow"), "fast bob");
  r = broken((j) => { const o = j.obstacles.find((x) => x.type === "windmill"); o.motion.rate = 0.6; });
  assert.ok(rules(r).has("slow"), "fast windmill");
  r = broken((j) => { const o = j.obstacles.find((x) => x.section === 2); o.s = j.checkpoints[0].restart.s + 15; });
  assert.ok(rules(r).has("visible"), "right after a checkpoint restart");
  r = broken((j) => { j.look.drawDistance = 30; });
  assert.ok(rules(r).has("visible"), "draw distance");
  r = broken((j) => { j.gems[5].u = 13.5; });
  assert.ok(rules(r).has("window"), "a gem in the soft band");
  r = broken((j) => { j.gems[3].u = j.gems[2].u + 10; j.gems[3].s = j.gems[2].s + 0.5; });
  assert.ok(rules(r).has("reach"), "a gem jump faster than the stick allows");
  r = broken((j) => { // a zig-zag: 7 m right then 7 m left within 1 s, in the calm stretch
    const base = j.end.glideS - 60;
    j.gems = j.gems.filter((g) => g.s < base - 30 || g.s > base + 40);
    j.gems.push({ s: base - 20, u: 0, v: 0 }, { s: base, u: 7, v: 0 }, { s: base + 10, u: 0, v: 0 }, { s: base + 30, u: 0, v: 0 });
  });
  assert.ok(rules(r).has("opposite"), "opposite big moves");
  r = broken((j) => { const o = j.obstacles.find((x) => x.type === "gate"); o.motion.open = 0.4; });
  assert.ok(rules(r).has("gate"), "gate open too short");
  r = broken((j) => { const o = j.obstacles.find((x) => x.type === "gate"); o.size.open = 6; });
  assert.ok(rules(r).has("gate"), "gate too narrow");
  r = broken((j) => { j.decor.clouds[0].u = 5; });
  assert.ok(rules(r).has("decor"), "a cloud in front of the obstacles");
  r = broken((j) => { const o = j.obstacles[j.obstacles.length - 1]; o.s = j.end.glideS - 5; });
  assert.ok(rules(r).has("end"), "an obstacle in the calm last stretch");
  r = broken((j) => { const o = j.obstacles.find((x) => x.type === "marshmallow"); o.motion = { kind: "spin", rate: 0.1, phase: 0 }; });
  assert.ok(rules(r).has("shape"), "a turning box");
});

test("auto-pilot: rate-limited stick, never longer than 1; it follows the gem line between groups", () => {
  const f = flying(SKY), memo = { dt: DT };
  let maxStep = 0, last = { x: 0, y: 0 }, maxOff = 0;
  for (let i = 0; i < 60 * 40; i++) {
    const s = autopilot(f, memo);
    assert.ok(Math.hypot(s.x, s.y) <= 1 + 1e-9);
    maxStep = Math.max(maxStep, Math.abs(s.x - last.x), Math.abs(s.y - last.y)); last = s;
    stepFlight(f, s, DT);
    if (obstaclesNear(SKY, f.s).length) { const p = gemLineAt(SKY, f.s); maxOff = Math.max(maxOff, Math.hypot(p.u - f.u, p.v - f.v)); }
  }
  assert.ok(maxStep <= 6 * DT + 1e-9, "a thumb, not a teleport");
  assert.ok(maxOff < 1.5, `near the gem line at the obstacles (${maxOff.toFixed(2)} m)`);
  assert.equal(f.bumps, 0);
});

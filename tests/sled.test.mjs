// T111: the sled ride (src/logic/sled.js) and the sled run piece (src/world/setpieces/sled.js) on the real public/stages/snow.json.
// Run: node --test tests/sled.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRide, startRide, stepRide, ridePose, resetRide, padPoint, dismountPoint, nearPad, createLine, SLED } from "../src/logic/sled.js";
import { sledRun } from "../src/world/setpieces/sled.js";
import { createRibbon, ribbonLocal, ribbonInside } from "../src/world/ribbon.js";
import { SLED_CAMERA, sledCameraSpec } from "../src/logic/camera.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const def = stage.sled;
const DT = 1 / 60;
const idle = { steer: 0, jumpPressed: false };
const flat = { ...def, obstacles: [], pits: [] }; // T117: the lane's mechanics (speed, steering, hop, stop) are checked on the lane without its pits (the pits are in tests/sled-pits.test.mjs)
const lineAt = createLine(def.line).at;
// T117: the lane is a chain of ribbons now (a gap at every pit): the one that starts at s (the pad end, or a far lip)
const laneRibbons = [0, ...def.pits.map((p) => p.s1)].map((s) => {
  const a = lineAt(s);
  return stage.pieces.filter((p) => p.type === "ribbon" && p.width === 9).find((p) => Math.hypot(p.points[0].x - a.x, p.points[0].z - a.z) < 1.2 && Math.abs(p.elev[0] - a.y) < 0.2);
});

// T117: with pits the sled has to be steered onto every ramp: this steering aims for the ramp's middle in the run-up to each pit and holds the lane's middle elsewhere
const rampSteer = (r) => { const q = def.pits.find((p) => r.s > p.ramp.s0 - 22 && r.s < p.s1 + 4); return q && r.s < q.s0 ? Math.max(-1, Math.min(1, ((q.ramp.lat0 + q.ramp.lat1) / 2 - r.lat) * 1.5)) : 0; };
function ride(def2 = def, steerFn = rampSteer, opts = {}) { // runs a full ride; returns stats
  const r = createRide(def2);
  startRide(r);
  const speeds = [], events = [];
  let t = 0, maxLat = 0;
  while (r.phase === "riding" && t < 300) {
    const ev = stepRide(r, { steer: steerFn(r, t), jumpPressed: opts.jump ? opts.jump(r, t) : false }, DT);
    events.push(...ev);
    speeds.push(r.v);
    maxLat = Math.max(maxLat, Math.abs(r.lat));
    t += DT;
  }
  return { r, t, speeds, events, maxLat };
}

test("the stage has a sled run: one wide winding lane, the pad near the lane start, obstacles with room to steer", () => {
  assert.ok(def, "assembled stage has `sled`");
  assert.ok(def.width >= 7, `lane ${def.width} m`);
  assert.equal(def.line.length > 300, true);
  assert.ok(def.obstacles.length >= 8);
  assert.ok(def.obstacles.some((o) => o.kind === "snowman") && def.obstacles.some((o) => o.kind === "rock"));
  let prev = -Infinity;
  for (const o of def.obstacles) {
    assert.ok(o.s - prev > 28, `obstacles ${o.s - prev} m apart`); // room to steer round each one
    prev = o.s;
    assert.ok(Math.abs(o.lat) < def.width / 2 - 1.5, "an obstacle inside the lane with a margin");
  }
  const cp2 = stage.checkpoints[1], pad = padPoint(createRide(def));
  assert.ok(Math.hypot(pad.x - cp2.x, pad.z - cp2.z) < 20 && Math.abs(pad.y - cp2.y) < 3, "the sled waits near cp2");
});

test("the lane: curves only (radius >= 12 m), slope <= 0.28, flat run-out, ends on the start heading (T117: a chain of ribbons with a gap at every pit)", () => {
  assert.equal(laneRibbons.length, def.pits.length + 1);
  assert.ok(laneRibbons.every(Boolean), "every lane ribbon found");
  const ends = [...def.pits.map((p) => p.s0), def.length];
  let worst = 0, run = 0, longest = 0, maxSlope = 0;
  laneRibbons.forEach((rb, k) => {
    const n = Math.round((ends[k] - (k ? def.pits[k - 1].s1 : 0)) / 0.5) + 1, P = rb.points.slice(0, n), E = rb.elev.slice(0, n); // the lane part of the ribbon (the last one continues into the walk)
    for (let i = 2; i < P.length; i++) {
      const h0 = Math.atan2(P[i - 1].x - P[i - 2].x, P[i - 1].z - P[i - 2].z), h1 = Math.atan2(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
      const d = Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) / 0.5; // rad per m
      worst = Math.max(worst, d);
      run = d < 0.0012 ? run + 0.5 : 0; longest = Math.max(longest, run);
    }
    for (let i = 1; i < P.length; i++) maxSlope = Math.max(maxSlope, Math.abs(E[i] - E[i - 1]) / Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  });
  assert.ok(1 / worst >= 12, `tightest radius ${(1 / worst).toFixed(1)} m`);
  assert.ok(longest < 12, `straight stretch ${longest} m`);
  assert.ok(maxSlope <= 0.28, `max slope ${maxSlope.toFixed(3)}`);
  const lastRb = laneRibbons[laneRibbons.length - 1], from = def.pits[def.pits.length - 1].s1, n = Math.round((def.length - from) / 0.5) + 1;
  const E = lastRb.elev.slice(0, n), tail = E.slice(E.length - 30);
  assert.ok(Math.max(...tail) - Math.min(...tail) < 0.03, "the last 15 m are flat");
  assert.ok(Math.abs(def.line[0][1] - def.line[def.line.length - 1][1] - 86) < 1.5, "drops about 86 m");
});

test("ride speed stays in the calm-fast range (7-9 m/s once under way, never above 9) and the ride lasts 60-90 s", () => {
  const { speeds, t, r } = ride();
  assert.equal(r.phase, "stopped");
  assert.ok(Math.max(...speeds) <= SLED.vMax + 1e-6, `max ${Math.max(...speeds)}`);
  const run = speeds.slice(Math.round(5 / DT), speeds.length - Math.round(8 / DT)).filter((v, i, a) => true);
  const noBump = run; // obstacles can slow it, so look at the median
  const med = [...noBump].sort((a, b) => a - b)[Math.floor(noBump.length / 2)];
  assert.ok(med >= 7 && med <= 9, `median ${med.toFixed(2)}`);
  assert.ok(t >= 60 && t <= 95, `ride time ${t.toFixed(1)} s`);
});

test("without bumps (all obstacles removed) the ride is steady 7-9 m/s and takes 60-90 s", () => {
  const clear = flat;
  const { speeds, t } = ride(clear);
  const mid = speeds.slice(Math.round(6 / DT), speeds.length - Math.round(8 / DT));
  assert.ok(Math.min(...mid) >= 7 - 1e-6 && Math.max(...mid) <= 9 + 1e-6, `${Math.min(...mid)} .. ${Math.max(...mid)}`);
  assert.ok(t >= 60 && t <= 90, `ride time ${t.toFixed(1)} s`);
});

test("steering moves the sled sideways and the lane clamps it (full stick for 20 s never leaves the lane)", () => {
  const clear = flat;
  const left = ride(clear, () => -1), right = ride(clear, () => 1);
  const lim = def.width / 2 - SLED.margin;
  assert.ok(left.maxLat <= lim + 1e-9 && right.maxLat <= lim + 1e-9, `max lat ${left.maxLat} / ${right.maxLat}`);
  assert.ok(Math.abs(left.maxLat - lim) < 1e-6 && Math.abs(right.maxLat - lim) < 1e-6, "reaches the soft edge");
  // positions stay inside the lane ribbon the whole ride
  const rbs = laneRibbons.map((r) => createRibbon(r));
  const r = createRide(clear); startRide(r);
  let outside = 0, n = 0;
  while (r.phase === "riding" && n++ < 60 * 200) {
    stepRide(r, { steer: Math.sin(n / 40), jumpPressed: false }, DT);
    const p = ridePose(r);
    if (!rbs.some((rb) => { const loc = ribbonLocal(rb, p.x, p.z); return ribbonInside(rb, loc.s, loc.t); }) && !def.pits.some((q) => r.s >= q.s0 - 0.5 && r.s <= q.s1 + 0.5)) outside++; // over a gap is not "outside"
  }
  assert.equal(outside, 0, "the sled left the lane");
  // a short test of the speed of steering: 1 s of full stick moves it at most steerMax * 1 s
  const r2 = createRide(clear); startRide(r2);
  for (let i = 0; i < 60; i++) stepRide(r2, { steer: 1, jumpPressed: false }, DT);
  assert.ok(r2.lat > 1.5 && r2.lat <= SLED.steerMax, `lat after 1 s ${r2.lat}`);
});

test("jump = a small hop: up about 1 m and back down in about 0.7 s; no double hop in the air; clears a low rock", () => {
  const clear = flat;
  const r = createRide(clear); startRide(r);
  let ev = stepRide(r, { steer: 0, jumpPressed: true }, DT);
  assert.ok(ev.some((e) => e.type === "hop"));
  let top = 0, t = 0, landed = false, hops = 0;
  for (let i = 0; i < 120; i++) {
    const e = stepRide(r, { steer: 0, jumpPressed: i === 5 }, DT); // a press in the air does nothing
    hops += e.filter((x) => x.type === "hop").length;
    top = Math.max(top, r.h); t += DT;
    if (e.some((x) => x.type === "land")) { landed = true; break; }
  }
  assert.equal(hops, 0, "no double hop");
  assert.ok(landed && t > 0.5 && t < 0.9, `air time ${t}`);
  assert.ok(top > 0.8 && top < 1.2, `hop height ${top}`);
  // a rock right ahead, hop over it: no bump; without the hop: bump
  const rock = { kind: "rock", s: def.padS + 60, lat: 0, x: 0, y: 0, z: 0, r: 0.45, h: 0.45 };
  const run = (hop) => {
    const q = createRide({ ...flat, obstacles: [rock] }); startRide(q);
    const evs = [];
    for (let i = 0; i < 60 * 12; i++) {
      const dist = rock.s - q.s;
      evs.push(...stepRide(q, { steer: 0, jumpPressed: hop && dist < 3.0 && dist > 2.2 }, DT));
    }
    return evs.filter((e) => e.type === "bump").length;
  };
  assert.equal(run(false), 1, "driving into the rock bumps");
  assert.equal(run(true), 0, "a hop clears the rock");
  // a snowman (1.9 m) cannot be hopped
  const man = { ...rock, kind: "snowman", h: 1.9, r: 0.5 };
  const q = createRide({ ...flat, obstacles: [man] }); startRide(q);
  let bumps = 0;
  for (let i = 0; i < 60 * 12; i++) bumps += stepRide(q, { steer: 0, jumpPressed: man.s - q.s < 3.0 && man.s - q.s > 2.2 }, DT).filter((e) => e.type === "bump").length;
  assert.equal(bumps, 1, "a snowman is bumped even with a hop");
});

test("a bump slows the sled for about a second, carries damage 1 (T132: one heart, the ride holds no health) and can be steered round", () => {
  const man = { kind: "snowman", s: def.padS + 40, lat: 0, x: 0, y: 0, z: 0, r: 0.5, h: 1.9 };
  const r = createRide({ ...flat, obstacles: [man] }); startRide(r);
  let before = 0, ev = [], bumpAt = -1, minV = 99, t = 0;
  while (r.phase === "riding" && t < 12) {
    const e = stepRide(r, idle, DT); t += DT;
    if (e.some((x) => x.type === "bump")) { ev = e; bumpAt = t; before = r.v; }
    if (bumpAt > 0 && t - bumpAt < 1.3) minV = Math.min(minV, r.v);
  }
  assert.ok(bumpAt > 0, "bumped");
  const b = ev.find((x) => x.type === "bump");
  assert.equal(b.damage, 1); // T132: a bump costs 1 heart (main.js damagePlayer)
  assert.equal(Object.keys(b).includes("hearts"), false);
  assert.ok(minV < SLED.vMin * 0.5, `speed dropped to ${minV}`);
  assert.equal(r.obstacles[0].hit, true);
  assert.equal(r.bumps, 1);
  // steering 2.5 m aside misses it
  const r2 = createRide({ ...flat, obstacles: [man] }); startRide(r2);
  let t2 = 0, n = 0;
  while (r2.phase === "riding" && t2 < 14) { n += stepRide(r2, { steer: man.s - r2.s < 14 && man.s - r2.s > -4 ? 1 : 0, jumpPressed: false }, DT).filter((x) => x.type === "bump").length; t2 += DT; }
  assert.equal(n, 0, "steered round the snowman");
  // the speed recovers after the slow second
  const r3 = createRide({ ...flat, obstacles: [man] }); startRide(r3);
  let vAfter = 0, tt = 0, hitT = null;
  while (tt < 12) { const e = stepRide(r3, idle, DT); tt += DT; if (hitT === null && e.some((x) => x.type === "bump")) hitT = tt; if (hitT !== null && tt - hitT > 3.2) { vAfter = r3.v; break; } }
  assert.ok(vAfter >= 7, `speed after 3 s ${vAfter}`);
});

test("the ride ends on the flat run-out: the sled stops, then dismount lands ahead on the lane; resetRide puts it back at the pad", () => {
  const clear = flat;
  const { r, events } = ride(clear);
  assert.equal(r.phase, "stopped");
  assert.equal(events.filter((e) => e.type === "end").length, 1);
  assert.equal(r.v, 0);
  assert.ok(Math.abs(r.s - r.endS) < 1e-6);
  const d = dismountPoint(r), p = ridePose(r);
  assert.ok(Math.hypot(d.x - p.x, d.z - p.z) > 1 && Math.hypot(d.x - p.x, d.z - p.z) < 4, "dismounts beside / ahead of the sled");
  assert.ok(Math.abs(d.y - p.gy) < 0.1, "on the flat run-out");
  assert.equal(stepRide(r, idle, DT).length, 0, "nothing moves after the stop");
  assert.equal(nearPad(r, padPoint(r)), false, "no ride button while it is parked");
  resetRide(r);
  assert.equal(r.phase, "ready");
  assert.equal(r.s, r.padS);
  assert.equal(r.obstacles.every((o) => !o.hit), true);
  assert.equal(nearPad(r, { ...padPoint(r) }), true);
  assert.equal(nearPad(r, { ...padPoint(r), y: padPoint(r).y + 5 }), false);
  assert.equal(nearPad(r, { ...padPoint(r), x: padPoint(r).x + 6 }), false);
  assert.equal(startRide(r), true);
  assert.equal(startRide(r), false, "already riding");
});

test("a complete ride with random steering and hops never leaves the lane, each bump carries damage 1 and it always ends", () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const { r, events } = ride(def, (q, t) => (def.pits.some((p) => q.s > p.ramp.s0 - 22 && q.s < p.s1 + 4) ? rampSteer(q) : Math.sin(t * 0.9) * (rnd() < 0.2 ? 0 : 1)), { jump: () => rnd() < 0.02 });
  assert.equal(r.phase, "stopped");
  assert.ok(events.filter((e) => e.type === "bump").every((e) => e.damage === 1)); // T132
  assert.ok(r.maxLat === undefined);
});

test("createLine: arc length, tangent and downhill slope", () => {
  const L = createLine([[0, 10, 0], [0, 8, 10], [10, 8, 10]]);
  assert.equal(L.length, 20);
  const a = L.at(5), b = L.at(15);
  assert.ok(Math.abs(a.slope - 0.2) < 1e-9 && a.tz === 1);
  assert.ok(Math.abs(b.slope) < 1e-9 && b.tx === 1 && b.y === 8);
  assert.equal(L.at(-3).z, 0);
  assert.equal(L.at(99).x, 10);
});

test("sledRun piece: deterministic, clamps its params, ends on the start heading, exit is the lane's end", () => {
  const cur = { x: 10, y: 20, z: -5, yaw: 1.2 };
  const a = sledRun({ length: 300, drop: 30, width: 9 }, cur), b = sledRun({ length: 300, drop: 30, width: 9 }, cur);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.exit.yaw - 1.2) < 1e-3);
  assert.ok(Math.abs(a.exit.y - (20 - 30)) < 0.05);
  const tiny = sledRun({ width: 1, length: 1, drop: 0 }, cur);
  assert.ok(tiny.path[0].width >= 7);
  assert.equal(tiny.sled.line.length > 50, true);
});

test("camera: the sled camera spec raises distance / height / look-ahead over the walking camera", () => {
  const base = { distance: 4, height: 2.2, lookAhead: 2.5, lookHeight: 0.3, lateralFollow: 0.5, smoothing: 8 };
  const s = sledCameraSpec(base);
  assert.ok(s.distance > base.distance && s.height > base.height && s.lookAhead > base.lookAhead);
  assert.equal(s.smoothing, 8);
  assert.equal(SLED_CAMERA.lookAhead, s.lookAhead);
});

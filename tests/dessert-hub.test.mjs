// T133 / T133b (hub 2x wider): the Dessert Town hub (public/stages/candy.json, src/world/dessert/hubPlan.js, src/logic/hubRides.js, src/world/dessert/hubGeo.js).
// Walkability with the real collision world and controller (portal -> bridge -> Tier 1, the Tier 1 ring, drum -> bounce -> drawbridge ->
// Tier 2, the Tier 2 ring, lift -> Tier 3, the slide's end), the three rides, the spawns, clearances and the triangle budget.
// Run: node --test tests/dessert-hub.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, clampToHub, onDrum, inShaft, polyEdgeDist, polar, atSlideTop } from "../src/world/dessert/hubPlan.js";
import { bounceArc, bounceStart, createLift, stepLift, liftHeight, liftMoverTime, liftBlocked, slidePath, slideSlip, drumSquash, LIFT, BOUNCE } from "../src/logic/hubRides.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { assembleStage } from "../src/world/assemble.js";
import { platformAt } from "../src/logic/movers.js";
import { rectPoly, polyDist, pointPolyDist } from "../src/world/area.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const PR = cfg.player.radius, PH = cfg.player.height;
const json = read("../public/stages/candy.json");
const stage = assembleHub(json);
const hub = stage.hub;
const DT = 1 / 60;
const BODY = 0.3; // her body's round footprint for the "away from colliders" checks of the scripted rides
const newWorld = () => createWorld({ player: cfg.player, pieces: stage.pieces, movers: [hub.lift.mover] });
const finite = (p) => [p.x, p.y, p.z, p.yaw].every(Number.isFinite);

// Walks the controller from `start` through the waypoints ({ x, z }) on the real collision world (no jumps). Fails when stuck. Returns the end
// position, the biggest one-frame rise while grounded, and the lowest feet y.
function walk(world, start, wps, { tol = 0.3, label = "" } = {}) {
  const ctrl = createController(cfg);
  const pos = { x: start.x, y: start.y + 0.02, z: start.z };
  let prevY = pos.y, maxRise = 0, minY = Infinity;
  for (const [i, wp] of wps.entries()) {
    let t = 0;
    while (Math.hypot(wp.x - pos.x, wp.z - pos.z) > tol) {
      const dx = wp.x - pos.x, dz = wp.z - pos.z, d = Math.hypot(dx, dz);
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: dx / d, moveY: dz / d, jumpPressed: false, jumpHeld: false, sprint: false }, DT, g);
      world.move(pos, out.vx, out.vy, out.vz, DT);
      clampToHub(pos, stage.bounds, PR);
      if (g && world.groundedAt(pos)) maxRise = Math.max(maxRise, pos.y - prevY);
      prevY = pos.y; minY = Math.min(minY, pos.y);
      t += DT;
      assert.ok(t < 25, `${label}: stuck before waypoint ${i} (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)}) at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
      assert.ok(pos.y > stage.killY, `${label}: fell at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)})`);
    }
  }
  for (let i = 0; i < 30; i++) { const out = step(ctrl, { moveX: 0, moveY: 0 }, DT, world.groundedAt(pos)); world.move(pos, out.vx, out.vy, out.vz, DT); }
  return { pos, maxRise, minY };
}
const ring = (r, from, to, every = 6, rAt = () => r) => {
  const out = [];
  for (let b = from; b <= to + 1e-9; b += every) { const p = polar(rAt(b), b); out.push(p); }
  return out;
};

// Every solid collider (obox / disc) whose volume the body (round, radius `rad`, feet y .. y + PH) overlaps.
function hits(feet, rad, { skip = () => false } = {}) {
  const out = [];
  for (const p of stage.pieces) {
    if (p.type !== "obox" && p.type !== "disc") continue;
    if (skip(p)) continue;
    const y0 = p.y - p.h / 2, y1 = p.y + p.h / 2;
    if (!(feet.y + PH > y0 + 1e-6 && feet.y < y1 - 1e-6)) continue;
    let d;
    if (p.type === "disc") d = Math.hypot(feet.x - p.x, feet.z - p.z) - p.r;
    else d = pointPolyDist([feet.x, feet.z], rectPoly(p));
    if (d < rad) out.push(p.tag || p.type);
  }
  return out;
}

test("candy.json: a hub stage called Dessert Town (id candy), left alone by the rail assembler", () => {
  assert.equal(json.id, "candy");
  assert.equal(json.kind, "hub");
  assert.equal(json.name, "Dessert Town");
  assert.equal(json.theme, "candy");
  assert.strictEqual(assembleStage(json), json);
  assert.equal(stage.kind, "hub");
  assert.equal(stage.goal, null);
  assert.deepEqual(stage.checkpoints, []);
  assert.equal(stage.killY, -2);
  const title = readFileSync(new URL("../src/ui/title.js", import.meta.url), "utf8");
  assert.match(title, /id: "candy", name: "Dessert Town"/);
  assert.doesNotMatch(title, /Candyland/);
});

test("tiers: walkable tops at y 0 / 12 / 28, solid sides, union of oboxes = the polygons", () => {
  const w = newWorld();
  assert.equal(w.groundHeight(26, 2, 0.05), 0);          // Tier 1 courtyard
  assert.equal(w.groundHeight(0, -16, 12.05), 12);       // Tier 2 terrace
  assert.equal(w.groundHeight(-2, -3, 28.05), 28);       // Tier 3 summit
  assert.equal(w.groundHeight(0, -16, 0.05), 0);         // under the terrace: the courtyard floor
  // a regular polygon vertex is still ground, a point just past a face is not (beyond the footprint)
  const v = polar(31.9, 22.5); assert.equal(w.groundHeight(v.x, v.z, 0.05), 0);
  const f = polar(29.56 + PR + 0.05, 0); assert.equal(w.groundHeight(f.x, f.z, 0.05), -Infinity);
  // the 12 m drum wall blocks a walk straight at it
  const pos = { x: 26, y: 0, z: 0 };
  for (let i = 0; i < 300; i++) w.move(pos, -4, -1, 0, DT);
  assert.ok(pos.x > 19.31 + PR - 0.01 && pos.y === 0, `stopped by the drum wall at x ${pos.x}`);
  assert.ok(polyEdgeDist(hub.tiers[1], 0, 0) < 0 && polyEdgeDist(hub.tiers[1], 0, -32) > 0);
});

test("walk: portal -> over the bridge crest -> Tier 1 courtyard (no step over 0.25 m)", () => {
  const w = newWorld();
  const B = hub.bridge, crestZ = (B.z0 + B.z1) / 2;
  let maxY = -Infinity;
  const r1 = walk(w, stage.spawns.portal, [{ x: 0, z: crestZ }], { label: "to crest" });
  maxY = Math.max(maxY, r1.pos.y);
  assert.ok(Math.abs(r1.pos.y - B.crest) < 0.1, `crest y ${r1.pos.y}`);
  const r2 = walk(w, r1.pos, [{ x: 0, z: B.z1 }, { x: 0, z: -25 }, { x: 8, z: -24 }], { label: "to courtyard" });
  assert.ok(Math.abs(r2.pos.y) < 0.01, `courtyard y ${r2.pos.y}`);
  assert.ok(Math.max(r1.maxRise, r2.maxRise) <= 0.25, `rise ${r1.maxRise} / ${r2.maxRise}`);
  assert.ok(r2.minY > -0.05);
});

test("walk: the Tier 1 ring all the way round at r 25 (inside the drum and the fountain only), never blocked by the slide or a gate", () => {
  const w = newWorld();
  const norm = (b) => ((b % 360) + 360) % 360;
  // inside the drum (r 25, bearing -117) and, T134, inside the Grand Sundae Fountain (bearing 38: under the high slide chute; T146: its
  // biscuit ring reaches 3.4 m from its centre at r 26.1, so the detour runs at r 22.1)
  const rAt = (b) => { const n = norm(b); if (n >= 226 && n <= 260) return 21.4; if (n >= 24 && n <= 52) return 22.1; return 25; };
  const wps = ring(25, -90, 270, 4, rAt);
  const start = { x: wps[0].x, y: 0, z: wps[0].z };
  const r = walk(w, start, wps, { label: "tier 1 ring" });
  assert.ok(r.maxRise <= 0.25, `rise ${r.maxRise}`);
  assert.ok(r.minY > -0.05 && Math.abs(r.pos.y) < 0.2);
  // the ring at r 25 itself is free of the slide (r <= 22.2) and the gate pillars
  for (const p of ring(25, 0, 359, 1)) {
    const h = hits({ x: p.x, y: 0.01, z: p.z }, 0.2, { skip: (q) => q.tag === "drum" || q.tag === "pedestal" || q.tag === "tier1" || q.tag === "fountain" || q.tag === "fountain-rim" });
    assert.deepEqual(h, [], `r 25 at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) touches ${h}`);
  }
});

// The bounce: she walks onto the drum (macaron step), stands 0.15 s, rides the arc, lands on the deck, walks up to Tier 2.
function bounceRun(w) {
  const r1 = walk(w, { x: hub.drum.x + 5, y: 0, z: hub.drum.z }, [{ x: hub.drum.x + 1.2, z: hub.drum.z }], { tol: 0.2, label: "to the drum" });
  assert.ok(onDrum(hub, r1.pos, PR), `on the drum ${JSON.stringify(r1.pos)}`);
  assert.ok(r1.maxRise <= 0.25, `macaron step rise ${r1.maxRise}`);
  return r1;
}

test("walk: drum (macaron step) -> scripted arc -> drawbridge deck -> Tier 2", () => {
  const w = newWorld();
  const r1 = bounceRun(w);
  const start = bounceStart(hub.bounce, r1.pos);
  let p = null;
  for (let t = 0; !(p && p.done); t += DT) p = bounceArc(hub.bounce, t, start);
  const land = { x: p.x, y: p.y, z: p.z };
  assert.ok(Math.abs(w.groundHeight(land.x, land.z, land.y + 0.05) - land.y) < 0.05, "lands on the deck");
  const r2 = walk(w, land, [stage.spawns.t2, { x: -5, z: -13 }], { label: "deck to tier 2" });
  assert.ok(Math.abs(r2.pos.y - 12) < 0.01, `tier 2 y ${r2.pos.y}`);
  assert.ok(r2.minY >= land.y - 0.05, "never slid back down");
});

test("walk: the Tier 2 ring (round the summit column, past the pedestal and outside the lift shaft)", () => {
  const w = newWorld();
  // the terrace between the column (r 12) and the wall (r 19.3): in at r 14 past the pedestal, south of the lift shaft, round its east side, then r 15.5
  const wps = [...[[14.0, -75], [14.0, -62], [13.7, -50], [14.0, -40]].map(([r, b]) => polar(r, b)),
    { x: hub.lift.x, z: hub.lift.shaft.z0 - 1.0 }, { x: hub.lift.shaft.x1 + 1.5, z: hub.lift.shaft.z0 - 1.0 }, { x: hub.lift.shaft.x1 + 1.5, z: -1.5 }, ...ring(15.5, 6, 290, 8)];
  const start = { x: wps[0].x, y: 12, z: wps[0].z };
  const r = walk(w, start, wps, { label: "tier 2 ring" });
  assert.ok(r.minY > 11.95 && Math.abs(r.pos.y - 12) < 0.2 && r.maxRise <= 0.25, `y ${r.minY}..${r.pos.y}, rise ${r.maxRise}`);
});

test("walk: into the Sundae Lift's cup -> ride (input locked) -> out over the gangplank onto Tier 3", () => {
  const w = newWorld();
  const L = createLift(hub.lift);
  const r1 = walk(w, { x: hub.lift.x, y: 12, z: hub.lift.z - 2.8 }, [{ x: hub.lift.x, z: hub.lift.z }], { tol: 0.15, label: "into the cup" });
  assert.ok(w.onMover(r1.pos), "standing in the cup");
  const pos = r1.pos;
  const ctrl = createController(cfg);
  let started = false, arrived = false, t = 0;
  while (!arrived) {
    const ev = stepLift(L, DT, { inCup: w.onMover(pos), level: pos.y > hub.lift.split ? "top" : "bottom", blocked: false });
    if (ev.some((e) => e.type === "start" && e.rider)) started = true;
    if (ev.some((e) => e.type === "arrive")) arrived = true;
    w.update(liftMoverTime(L), pos);
    const out = step(ctrl, { moveX: 0, moveY: 0 }, DT, w.groundedAt(pos));
    w.move(pos, out.vx, out.vy, out.vz, DT);
    assert.ok(finite({ ...pos, yaw: 0 }));
    if (L.phase === "moving") {
      assert.ok(Math.abs(pos.y - liftHeight(L)) < 0.06, `riding the cup: feet ${pos.y} vs cup ${liftHeight(L)}`);
      assert.deepEqual(hits(pos, BODY, { skip: (q) => q.tag === "lift-wall" && false }), [], "nothing solid in her way in the shaft");
    }
    t += DT;
    assert.ok(t < 10, "the lift never arrived");
  }
  assert.ok(started && Math.abs(t - (LIFT.dwell + LIFT.ride)) < 0.1, `ride time ${t}`);
  assert.equal(L.phase, "top");
  assert.ok(Math.abs(pos.y - 28) < 0.01, `top y ${pos.y}`);
  // standing on in the cup does not send it straight back down (she steps out first)
  for (let i = 0; i < 90; i++) assert.deepEqual(stepLift(L, DT, { inCup: true, level: "top" }), []);
  const r2 = walk(w, pos, [stage.spawns.t3, { x: 5, z: -2 }], { label: "out onto tier 3" });
  assert.ok(Math.abs(r2.pos.y - 28) < 0.01 && r2.maxRise <= 0.25, `tier 3 y ${r2.pos.y}`);
});

test("the slide's end point stands on Tier 1, outside the drum, the run-out keeps r <= 22.2 and the Tier 1 walkway free", () => {
  const w = newWorld(), e = hub.slide.end;
  assert.ok(Math.abs(w.groundHeight(e.x, e.z, 0.05)) < 0.05);
  assert.ok(polyEdgeDist(hub.tiers[2], e.x, e.z) > PR + 0.02 && polyEdgeDist(hub.tiers[1], e.x, e.z) < -2);
  for (const p of stage.pieces.filter((q) => q.tag === "slide-runout" || q.tag === "slide-trough")) {
    const poly = p.type === "obox" ? rectPoly(p) : null;
    const far = poly ? Math.max(...poly.map((q) => Math.hypot(q[0], q[1]))) : Math.max(Math.hypot(p.from.x, p.from.z), Math.hypot(p.to.x, p.to.z)) + p.w / 2;
    assert.ok(far <= 22.3, `${p.tag} reaches r ${far.toFixed(2)}`);
  }
  for (const p of hub.slide.pts) assert.ok(Math.hypot(p[0], p[2]) <= 22.2 - hub.slide.w / 2 + 1e-6);
});

test("bounce arc: starts on the drum, ends on the deck, no NaN, apex ~11, clears the deck edge from any start on the drum, away from colliders", () => {
  const w = newWorld(), B = hub.bounce, F = hub.deck.frame, DK = hub.deck;
  const sOf = (p) => ((p.x - hub.drum.x) * F.n.x + (p.z - hub.drum.z) * F.n.z);
  const tOf = (p) => ((p.x - hub.drum.x) * F.lat.x + (p.z - hub.drum.z) * F.lat.z);
  for (let gx = -2; gx <= 2; gx += 0.5) for (let gz = -2; gz <= 2; gz += 0.5) {
    if (Math.hypot(gx, gz) > hub.drum.r + PR) continue;
    const start = bounceStart(B, { x: hub.drum.x + gx, y: hub.drum.top, z: hub.drum.z + gz });
    assert.ok(Math.abs(w.groundHeight(start.x, start.z, start.y + 0.05) - start.y) < 0.05, "starts on the drum top");
    let apex = -Infinity, end = null, edgeY = -Infinity, prevS = -Infinity;
    for (let t = 0; t <= B.time + 1e-9; t += DT / 2) {
      const p = bounceArc(B, t, start);
      assert.ok(finite(p), `NaN at t ${t}`);
      apex = Math.max(apex, p.y);
      const s = sOf(p), lat = tOf(p);
      if (prevS < DK.lowS && s >= DK.lowS) edgeY = p.y; // (the last) crossing of the deck's lower edge, inward (its lip is 0.3 m high)
      prevS = s;
      if (p.u > 0.02 && p.u < 0.985) { // while scripted: never inside the deck slab (0.3 m thick), nothing solid in the way
        if (s >= DK.lowS - BODY && s <= F.sTop && Math.abs(lat) < DK.w / 2 + BODY) {
          const dy = F.yAt(Math.max(DK.lowS, s));
          assert.ok(p.y >= dy - 0.01 || p.y + PH <= dy - 0.3, `through the deck at u ${p.u.toFixed(2)} (s ${s.toFixed(2)}, y ${p.y.toFixed(2)}, deck ${dy.toFixed(2)})`);
        }
        const h = hits(p, BODY, { skip: (q) => q.tag === "drum" && p.u < 0.1 });
        assert.deepEqual(h, [], `the arc touches ${h} at u ${p.u.toFixed(2)}`);
      }
    }
    end = bounceArc(B, B.time, start);
    assert.ok(Math.abs(apex - B.apex) < 0.05, `apex ${apex}`);
    assert.ok(edgeY >= DK.y0 + 0.3 + 0.1, `crosses the deck's lower edge at feet y ${edgeY.toFixed(2)}`);
    assert.ok(end.done && Math.abs(w.groundHeight(end.x, end.z, end.y + 0.05) - end.y) < 0.05, "ends on the deck");
    assert.ok(Math.abs(sOf(end) - (DK.lowS + DK.landIn)) < 1e-6, "0.6 m in from the deck's lower end");
  }
  assert.ok(Math.abs(B.land.y - 10.19) < 0.05, `land y ${B.land.y}`);
  assert.ok(hub.deck.frame.slopeDeg <= 25 && hub.deck.frame.slopeDeg > 15, `deck slope ${hub.deck.frame.slopeDeg}`);
  assert.ok(B.time > 1.0 && B.time < 1.2);
  assert.equal(drumSquash(BOUNCE.squashIn), BOUNCE.squash);
  assert.equal(drumSquash(5), 1);
});

test("lift: starts and ends on ground, the platform follows liftHeight, the bob is small, an empty cabin waits over her and comes when called", () => {
  const w = newWorld(), L = createLift(hub.lift), m = hub.lift.mover;
  assert.ok(Math.abs(platformAt(m, liftMoverTime(L)).y - hub.lift.bottomTop) < 1e-9);
  assert.ok(hub.lift.bottomTop - 12 <= 0.15, "the cup floor is a walkable step from Tier 2");
  stepLift(L, LIFT.dwell + 0.01, { inCup: true, level: "bottom" });
  assert.equal(L.phase, "moving");
  let maxBob = 0;
  for (let t = 0; t < LIFT.ride + 0.1; t += DT) {
    stepLift(L, DT, { inCup: true });
    const y = liftHeight(L);
    assert.ok(Number.isFinite(y) && Math.abs(platformAt(m, liftMoverTime(L)).y - y) < 1e-6);
    maxBob = Math.max(maxBob, Math.abs(L.bob));
  }
  assert.ok(maxBob <= LIFT.bob + 1e-9 && maxBob > 0.01);
  assert.equal(L.phase, "top");
  assert.equal(liftHeight(L), 28);
  assert.equal(w.groundHeight(hub.lift.x - 1.2, hub.lift.z, 28.05), 28, "the gangplank");
  // she is down on Tier 2, the cup at the top: it comes to her, but waits while she stands in the shaft under it
  const under = { x: hub.lift.x, y: 12, z: hub.lift.z };
  assert.ok(inShaft(hub, under, PR));
  stepLift(L, DT, { inCup: false, level: "bottom", blocked: false });
  assert.equal(L.phase, "moving");
  for (let t = 0; t < 3.5; t += DT) stepLift(L, DT, { level: "bottom" });
  const before = L.t;
  const blocked = liftBlocked(L, under, true, PH);
  assert.ok(blocked, "the cabin close over her head blocks");
  for (let i = 0; i < 60; i++) stepLift(L, DT, { level: "bottom", blocked: liftBlocked(L, under, true, PH) });
  assert.equal(L.t, before, "it waited");
  for (let i = 0; i < 120; i++) stepLift(L, DT, { level: "bottom", blocked: false });
  assert.equal(L.phase, "bottom");
});

test("slide: starts on Tier 2, ends on Tier 1, about 5 s, eased, no NaN, away from colliders, at least 2 m under the drawbridge", () => {
  const w = newWorld(), S = hub.slide, F = hub.deck.frame, DK = hub.deck;
  const a = slidePath(S, 0), b = slidePath(S, S.time);
  assert.ok(Math.abs(w.groundHeight(a.x, a.z, a.y + 0.05) - 12) < 0.05, "starts on the Tier 2 floor");
  assert.ok(Math.abs(w.groundHeight(b.x, b.z, b.y + 0.05) - 0) < 0.05 && Math.abs(b.y) < 0.01, "ends on Tier 1");
  assert.ok(b.done && S.time >= 4.5 && S.time <= 5.5);
  let prev = a, maxStep = 0;
  for (let t = 0; t <= S.time + 1e-9; t += DT) {
    const p = slidePath(S, t);
    assert.ok(finite(p), `NaN at ${t}`);
    const step2 = Math.hypot(p.x - prev.x, p.z - prev.z);
    maxStep = Math.max(maxStep, step2);
    if (t < 0.15) assert.ok(step2 < 0.05, "eases in");
    prev = p;
    const h = hits(p, BODY, { skip: (q) => q.tag === "slide-trough" });
    assert.deepEqual(h, [], `the slide touches ${h} at t ${t.toFixed(2)} (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
    const s = (p.x - hub.drum.x) * F.n.x + (p.z - hub.drum.z) * F.n.z, lat = (p.x - hub.drum.x) * F.lat.x + (p.z - hub.drum.z) * F.lat.z;
    if (s > DK.lowS - 1 && s < F.sTop + 1 && Math.abs(lat) < DK.w / 2 + 1) assert.ok(F.yAt(Math.max(DK.lowS, Math.min(F.sTop, s))) - (p.y + PH) >= 2, "2 m under the drawbridge");
  }
  assert.ok(maxStep < 0.4, `top speed ${maxStep * 60} m/s`);
  const last = slidePath(S, S.time - DT);
  assert.ok(Math.hypot(b.x - last.x, b.z - last.z) < 0.05, "eases out");
});

test("spawns: every spawn stands on ground (groundHeight within 0.05 m) and is not inside anything", () => {
  const w = newWorld();
  const names = Object.keys(stage.spawns);
  assert.deepEqual(names.sort(), ["gate1", "gate2", "gate3", "gate4", "gate5", "portal", "t2", "t3"]);
  for (const n of names) {
    const s = stage.spawns[n];
    assert.ok(Math.abs(w.groundHeight(s.x, s.z, s.y + 0.05) - s.y) <= 0.05, `${n} at ${JSON.stringify(s)}`);
    assert.deepEqual(hits({ ...s, y: s.y + 0.01 }, PR), [], `${n} is inside something`);
    assert.ok(Number.isFinite(s.yaw));
  }
  assert.equal(stage.spawn, stage.spawns.portal);
  assert.deepEqual([stage.spawns.portal.x, stage.spawns.portal.y, stage.spawns.portal.z, stage.spawns.portal.yaw], [0, 0, -51.6, 0]);
  // the gate spawns face the hub centre, 2 m in front of their gate
  hub.gates.forEach((g, i) => {
    const s = stage.spawns[`gate${i + 1}`];
    assert.ok(Math.abs(Math.hypot(s.x - g.x, s.z - g.z) - 2) < 1e-9);
    assert.ok(Math.sin(s.yaw) * -s.x + Math.cos(s.yaw) * -s.z > 0 || (s.x === 0 && s.z === 0));
  });
});

test("clearance >= 0.6 m between the gates, pedestals, drum, lift and the slide run-out", () => {
  const items = [];
  const pillars = stage.pieces.filter((p) => p.tag === "gate-pillar");
  assert.equal(pillars.length, 10);
  pillars.forEach((p, i) => items.push({ id: `gate${Math.floor(i / 2) + 1} pillar ${i % 2}`, y: p.y - p.h / 2, poly: rectPoly(p) }));
  hub.pedestals.forEach((q) => items.push({ id: `pedestal ${q.id}`, y: q.y, c: { x: q.x, z: q.z, r: q.r } }));
  items.push({ id: "drum", y: 0, c: { x: hub.drum.x, z: hub.drum.z, r: hub.drum.r } });
  const L = hub.lift.shaft, liftPoly = [[L.x0, L.z0], [L.x1, L.z0], [L.x1, L.z1], [L.x0, L.z1]];
  items.push({ id: "lift (tier 2)", y: 12, poly: liftPoly }, { id: "lift (tier 3)", y: 28, poly: liftPoly });
  stage.pieces.filter((p) => p.tag === "slide-runout").forEach((p, i) => {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
    items.push({ id: `slide run-out ${i}`, y: 0, poly: rectPoly({ x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2, w: p.w, d: len, yaw: Math.atan2(dx, dz) }) });
  });
  items.push({ id: "slide end", y: 0, c: { ...hub.slide.end, r: hub.slide.w / 2 } });
  // T134: the plaza props (the fountain basin, the lollipop trunks)
  items.push({ id: "fountain", y: 0, c: { x: hub.props.fountain.x, z: hub.props.fountain.z, r: hub.props.fountain.basinR } });
  hub.props.trees.forEach((t, i) => items.push({ id: `lollipop ${i}`, y: 0, c: { x: t.x, z: t.z, r: t.r } }));
  const dist = (a, b) => {
    if (a.c && b.c) return Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z) - a.c.r - b.c.r;
    if (a.c) return pointPolyDist([a.c.x, a.c.z], b.poly) - a.c.r;
    if (b.c) return pointPolyDist([b.c.x, b.c.z], a.poly) - b.c.r;
    return polyDist(a.poly, b.poly);
  };
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (Math.abs(a.y - b.y) > 2) continue; // different tiers
    if (a.id.startsWith("slide") && b.id.startsWith("slide")) continue;
    if (a.id.startsWith("lift") && b.id.startsWith("lift")) continue;
    if (a.id.startsWith("gate") && b.id.startsWith("gate") && a.id.slice(0, 5) === b.id.slice(0, 5)) continue; // one gate's own two pillars
    const d = dist(a, b);
    assert.ok(d >= 0.6, `${a.id} and ${b.id} are ${d.toFixed(2)} m apart`);
  }
});

test("clampToHub: inside stays, the bridge corridor and the portal pad are inside, far points come back to the nearest edge", () => {
  const B = stage.bounds;
  for (const p of [{ x: 0, z: 0 }, { x: 12, z: 5 }, { x: 0, z: -40 }, { x: 1.5, z: -45 }, { x: 3, z: -55 }, { x: 24, z: 20 }]) { const q = { ...p }; assert.equal(clampToHub(q, B, PR), false); assert.deepEqual(q, p); }
  const far = { x: 60, z: 0 }; assert.equal(clampToHub(far, B, PR), true); assert.ok(Math.abs(far.x - (35 - PR)) < 1e-9);
  const side = { x: 5, z: -45 }; assert.equal(clampToHub(side, B, PR), true); assert.ok(Math.abs(side.x - (hub.bridge.w / 2 + 0.25 - PR)) < 1e-9);
  // falls: off Tier 1 there is no ground before killY; off Tier 2 / 3 the tier below catches her
  const w = newWorld();
  assert.equal(w.groundHeight(0, -31.7, 0), -Infinity);
  assert.equal(w.groundHeight(0, -19.9, 11), 0);
  assert.equal(w.groundHeight(0, -11.9, 27), 12);
});

test("triangle budget: hub <= 30,000, each ride <= 1,500, lift + slide <= 3,000 (hubGeometry, flat triangles)", async () => {
  await loadMikoyEnv(); // hubGeo.js imports Babylon (its mesh builder); the hook resolves the deep imports in Node
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  const c = g.counts, sum = Object.values(c).reduce((a, b) => a + b, 0);
  assert.equal(sum, g.tris);
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  const rides = { drum: c.drum + c.macaron, drawbridge: c.drawbridge, lift: c.lift, slide: c.slide };
  for (const [k, n] of Object.entries(rides)) assert.ok(n > 50 && n <= 1500, `${k} ${n}`);
  assert.ok(c.lift + c.slide <= 3000, `lift + slide ${c.lift + c.slide}`);
  for (const b of [g.static, g.jelly, g.cabin, g.cogA, g.cogB]) {
    assert.ok(b.positions.every(Number.isFinite) && b.colors.length / 4 === b.positions.length / 3 && b.indices.length % 3 === 0);
  }
  console.log(`hub triangles ${g.tris}: ${JSON.stringify(c)}`);
});

// ---- T134d: owner phone bugs ----

test("T134d bridge join: every walkable point from the portal pad over the bridge to the courtyard lies over drawn floor (no gap >= 0.05 m)", () => {
  const w = newWorld(), B = hub.bridge, P = hub.portal, T1 = hub.tiers[1];
  const drawn = (x, z) => {
    if (B.segs.some((s) => z >= s.za - 1e-9 && z <= s.zb + 1e-9)) return true;                 // a bridge plank (deck slabs, drawn in hubGeo.js)
    if (B.landings.some((l) => z >= l.za - 1e-9 && z <= l.zb + 1e-9)) return true;           // the two landing slabs
    if (polyEdgeDist(T1, x, z) <= 0.0) return true;                                            // the Tier 1 wafer floor
    return Math.hypot(x - P.x, z - P.z) <= P.r * Math.cos(Math.PI / 12) - 1e-9;              // the portal pad (12-gon inradius)
  };
  let walkable = 0;
  for (let z = B.z0 - 2; z <= -inradiusOf(T1) + 2; z += 0.05) for (let x = -B.w / 2; x <= B.w / 2 + 1e-9; x += 0.1) {
    const y = B.y(z), g = w.groundHeight(x, z, y + 0.35);
    if (!(g > y - 0.3 && g < y + 0.3) || g < -0.3) continue; // nothing to stand on here (the stream)
    walkable++;
    assert.ok(drawn(x, z), `walkable but undrawn at (${x.toFixed(2)}, ${z.toFixed(2)}), floor y ${g.toFixed(2)}`);
  }
  assert.ok(walkable > 1000);
  // and no gap between the drawn parts: the landings run into the first / last plank and the courtyard rim
  assert.ok(B.landings[0].zb >= B.segs[0].za - 1e-9 && B.landings[1].za <= B.segs[B.segs.length - 1].zb + 1e-9);
  assert.ok(B.landings[1].zb >= -inradiusOf(T1) + 0.04);
});
const inradiusOf = (t) => t.r * Math.cos(Math.PI / t.n);

test("T134d slide: walking up the chute from the run-out never falls through and always ends back on Tier 1 (down-only: she slips back)", () => {
  const w = newWorld(), S = hub.slide;
  for (const lateral of [0, 0.4, -0.4]) { // up the middle and along both edges
    const ctrl = createController(cfg);
    const e = polar(S.r + lateral, S.b1 + S.runout - 0.5);
    const pos = { x: e.x, y: S.yAt(S.b1 + S.runout - 0.5) + 0.02, z: e.z };
    let minRel = Infinity, maxRel = -Infinity, maxB = -Infinity, minB = Infinity;
    for (let i = 0; i < 60 * 40; i++) { // 40 s of pushing uphill (toward the smaller bearing) with the slip applied as in main.js
      const b = bearingOfXZ(pos.x, pos.z), tx = Math.sin(b * Math.PI / 180), tz = -Math.cos(b * Math.PI / 180); // uphill tangent
      const grounded = w.groundedAt(pos);
      const out = step(ctrl, { moveX: tx, moveY: tz, jumpPressed: i % 97 === 0, jumpHeld: false, sprint: false }, DT, grounded, null, grounded ? slideSlip(S, pos, cfg.player.walkSpeed) : null);
      w.move(pos, out.vx, out.vy, out.vz, DT);
      const bb = bearingOfXZ(pos.x, pos.z);
      if (Math.hypot(pos.x, pos.z) > S.r - S.w / 2 - 0.3 && Math.hypot(pos.x, pos.z) < S.r + S.w / 2 + 0.3 && bb >= S.b0) {
        const rel = pos.y - S.yAt(bb);
        minRel = Math.min(minRel, rel); maxRel = Math.max(maxRel, rel);
        minB = Math.min(minB, bb); maxB = Math.max(maxB, bb);
      }
      assert.ok(pos.y > stage.killY, `fell through at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
    }
    assert.ok(minRel > -0.15, `lateral ${lateral}: below the chute by ${minRel}`);
    assert.ok(maxRel < 1.5, `lateral ${lateral}: above the chute by ${maxRel}`);
    assert.ok(minB > S.b1 + S.runout - 12, `lateral ${lateral}: she climbed to bearing ${minB} (the run-out starts at ${S.b1 + S.runout})`);
    assert.ok(pos.y < 0.2 && Math.abs(w.groundHeight(pos.x, pos.z, pos.y + 0.1) - pos.y) < 0.2, `ends on Tier 1, y ${pos.y}`);
  }
});
const bearingOfXZ = (x, z) => Math.atan2(z, x) * 180 / Math.PI;

test("T134d slide: no part of the chute is undrawn walk-on ground: the surface runs unbroken from the top to the floor, with slip on it", () => {
  const w = newWorld(), S = hub.slide;
  for (let b = S.b0 + 0.5; b < S.b1 + S.runout - 0.2; b += 0.37) for (const lat of [-0.5, 0, 0.5]) {
    const p = polar(S.r + lat, b), y = S.yAt(b);
    const g = w.groundHeight(p.x, p.z, y + 0.1);
    assert.ok(Math.abs(g - y) < 0.12, `bearing ${b.toFixed(1)} lat ${lat}: surface ${g.toFixed(3)}, chute ${y.toFixed(3)}`);
    const sl = slideSlip(S, { x: p.x, y: y + 0.02, z: p.z }, 4);
    if (y > 0.1) assert.ok(sl && Math.hypot(sl.x, sl.z) > 4, `slip at bearing ${b.toFixed(1)}`);
  }
  assert.equal(slideSlip(S, { x: 0, y: 0, z: 0 }, 4), null);
  assert.equal(slideSlip(S, { ...polar(S.r, 30), y: 0.5 }, 4), null, "not when she is far below the chute");
  const top = hub.slide.start, rim = polar(19.0, S.b0);
  assert.ok(atSlideTop(hub, { x: top.x, y: top.y, z: top.z }), "the button shows at the start spot");
  assert.ok(atSlideTop(hub, { x: rim.x, y: 12, z: rim.z }), "and at the rim in front of the canopy");
  assert.ok(!atSlideTop(hub, { x: rim.x, y: 0, z: rim.z }), "not from the floor below");
});

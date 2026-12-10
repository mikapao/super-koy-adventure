// T96: the village NPCs' patrol logic (src/logic/npcPatrol.js) and their routes in public/stages/village.json. Run: node --test tests/npc-patrol.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { assembleArea } from "../src/world/area.js";
import { NPC_TYPES } from "../src/world/village/npcGeo.js";
import { parseCast, parseScript } from "../src/logic/story.js";
import {
  NPC, wrapAngle, angleDiff, turnToward, faceYaw, createPatrol, stepPatrol, mustYield, pushOut, nearestWithin, blendPose, routeProblems, routeGap,
} from "../src/logic/npcPatrol.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/village.json", import.meta.url), "utf8"));
const area = assembleArea(json);
const routes = Object.fromEntries(Object.entries(json.npcRoutes).map(([id, r]) => [id, { id, ...r }]));
const KEYS = Object.keys(routes);
const typeOf = (k) => k.replace(/_\d+$/, "");
const SPEED = { elder_man: 0.9, elder_woman: 1.0, adult_man: 1.3, adult_woman: 1.2, child: 1.7 };
const COUNT = { elder_man: 1, elder_woman: 1, adult_man: 3, adult_woman: 3, child: 4 }; // T97: 12 villagers
const DT = 1 / 60;
const run = (s, route, secs, ctxOf = () => ({})) => { for (let t = 0; t < secs; t += DT) stepPatrol(s, route, DT, ctxOf(t)); return s; };
// distance from a point to the closed polyline of a route
const segD = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, u = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0; return Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u); };
const lineD = (p, r) => Math.min(...r.points.map((a, i) => segD(p, a, r.points[(i + 1) % r.points.length])));

test("village.json: 12 closed routes (elder man 1, elder woman 1, woodcutter 3, adult woman 3, child 4), the owner's speeds, the elder's 2.5 s pause and the child's 1.5 s pauses", () => {
  const want = NPC_TYPES.flatMap((t) => Array.from({ length: COUNT[t] }, (_, i) => (i === 0 ? t : `${t}_${i + 1}`)));
  assert.equal(want.length, 12);
  assert.deepEqual([...KEYS].sort(), want.sort());
  for (const k of KEYS) { assert.equal(routes[k].closed, true, k); assert.equal(routes[k].speed, SPEED[typeOf(k)], k); assert.ok(routes[k].points.length >= 4, k); }
  assert.equal(routes.elder_man.isKeyStoryNpc, true);
  assert.deepEqual(routes.elder_man.points.filter((p) => p.pause).map((p) => p.pause), [2.5]);
  assert.ok(routes.child.points.filter((p) => p.pause === 1.5).length >= 2);
  for (const k of KEYS) if (k !== "elder_man") assert.ok(!routes[k].isKeyStoryNpc, k);
});

test("routes: every segment keeps >= 1.5 m from the buildings, hall steps, props, mounds, arches and the r = 32 edge", () => {
  for (const k of KEYS) assert.deepEqual(routeProblems(routes[k], area, 1.5), [], k);
});

test("routeProblems really sees an obstacle: a route through the hall, off the edge or not closed is reported", () => {
  const bad = { id: "bad", speed: 1, closed: true, points: [{ x: -7, z: 7 }, { x: 7, z: 7 }, { x: 7, z: 20 }] };
  assert.ok(routeProblems(bad, area).some((m) => /building hall/.test(m)));
  assert.ok(routeProblems({ id: "edge", speed: 1, closed: true, points: [{ x: 0, z: 20 }, { x: 31, z: 0 }, { x: 0, z: -20 }] }, area).some((m) => /edge/.test(m)));
  assert.ok(routeProblems({ ...routes.child, closed: false }, area).some((m) => /closed/.test(m)));
});

test("routes keep apart: at least 1.2 m between any two loops", () => {
  for (let i = 0; i < KEYS.length; i++) for (let k = i + 1; k < KEYS.length; k++) {
    const g = routeGap(routes[KEYS[i]], routes[KEYS[k]]);
    assert.ok(g >= 1.2, `${KEYS[i]} / ${KEYS[k]} ${g.toFixed(2)} m`);
  }
});

test("angles: wrap, shortest turn, turnToward never exceeds the step and takes the short way round", () => {
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9);
  assert.ok(Math.abs(angleDiff(0.1, -0.1) + 0.2) < 1e-9);
  assert.ok(Math.abs(angleDiff(3.0, -3.0) - (2 * Math.PI - 6)) < 1e-9, "across the +-pi seam the short way is positive");
  assert.ok(Math.abs(turnToward(0, 1, 0.25) - 0.25) < 1e-9);
  assert.ok(Math.abs(turnToward(0, 0.1, 0.25) - 0.1) < 1e-9);
  assert.ok(turnToward(3.0, -3.0, 0.1) > 3.0 || turnToward(3.0, -3.0, 0.1) < -3.0, "turns up through pi, not back through 0");
});

test("face-target maths: yaw 0 looks +z, +x is yaw pi/2; a talking villager turns to Mikoy at 5 rad/s and ends facing her", () => {
  assert.equal(faceYaw({ x: 0, z: 0 }, { x: 0, z: 3 }), 0);
  assert.ok(Math.abs(faceYaw({ x: 0, z: 0 }, { x: 2, z: 0 }) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(Math.abs(faceYaw({ x: 1, z: 1 }, { x: 1, z: -4 })) - Math.PI) < 1e-9);
  const r = routes.adult_man, s = createPatrol(r);
  run(s, r, 3);
  const me = { x: s.x - 1.5, z: s.z + 0.4 };
  const before = s.yaw;
  let maxStep = 0, last = s.yaw;
  for (let t = 0; t < 2; t += DT) { stepPatrol(s, r, DT, { player: me, talk: true, pr: 0.35 }); maxStep = Math.max(maxStep, Math.abs(angleDiff(last, s.yaw))); last = s.yaw; }
  assert.ok(maxStep <= NPC.turnRate * DT + 1e-9, `turned ${maxStep} in one step`);
  assert.ok(Math.abs(angleDiff(s.yaw, faceYaw(s, me))) < 1e-6, `faces her (${before} -> ${s.yaw})`);
  assert.equal(s.state, "talk");
  assert.ok(s.speed === 0, "stopped");
});

test("loop wrap: after the last waypoint it goes on to the first; laps count; it stays on its line and visits every waypoint", () => {
  for (const t of KEYS) {
    const r = routes[t], s = createPatrol(r), seen = new Set();
    let far = 0;
    const len = r.points.reduce((n, a, i) => n + Math.hypot(r.points[(i + 1) % r.points.length].x - a.x, r.points[(i + 1) % r.points.length].z - a.z), 0);
    const pauses = r.points.reduce((n, a) => n + (a.pause || 0), 0);
    const secs = ((len / r.speed) + pauses) * 2.3 + 6; // a bit over two laps (turns are slower than the straight run)
    for (let tt = 0; tt < secs; tt += DT) {
      stepPatrol(s, r, DT, {});
      seen.add(s.next);
      far = Math.max(far, lineD(s, r));
    }
    assert.ok(s.laps >= 2, `${t}: laps ${s.laps}`);
    assert.equal(seen.size, r.points.length, `${t} visits every waypoint`);
    assert.ok(far < 0.6, `${t} strays ${far.toFixed(2)} m from its line (clearance is 1.5 m)`);
    assert.ok(s.speed <= r.speed + 1e-9);
  }
  // wrap: with the next index on the last point, reaching it sends it to index 0
  const r = routes.child, s = createPatrol(r);
  s.next = r.points.length - 1; s.x = r.points[s.next].x - 0.1; s.z = r.points[s.next].z; s.pause = 0;
  stepPatrol(s, r, DT, {});
  assert.equal(s.next, 0);
});

test("turn rate: never more than 5 rad/s", () => {
  for (const t of KEYS) {
    const r = routes[t], s = createPatrol(r);
    let last = s.yaw, worst = 0;
    for (let tt = 0; tt < 60; tt += DT) { stepPatrol(s, r, DT, {}); worst = Math.max(worst, Math.abs(angleDiff(last, s.yaw))); last = s.yaw; }
    assert.ok(worst <= NPC.turnRate * DT + 1e-9, `${t} ${worst}`);
  }
});

test("pause: the elder stands still for 2.5 s at the pause waypoint, then walks on", () => {
  const r = routes.elder_man, s = createPatrol(r);
  const pi = r.points.findIndex((p) => p.pause);
  let timer = 0, bestTimer = 0, still = 0, bestStill = 0, at = null;
  for (let tt = 0; tt < 40; tt += DT) {
    stepPatrol(s, r, DT, {});
    const here = Math.hypot(s.x - r.points[pi].x, s.z - r.points[pi].z) < NPC.arrive + 0.05;
    if (s.pause > 0 && here) { timer += DT; at = at || { x: s.x, z: s.z }; } else { bestTimer = Math.max(bestTimer, timer); timer = 0; }
    if (s.speed < 0.01 && s.pause > 0) still += DT; else { bestStill = Math.max(bestStill, still); still = 0; }
  }
  assert.ok(bestTimer >= 2.45 && bestTimer <= 2.6, `paused ${bestTimer.toFixed(2)} s`);
  assert.ok(bestStill >= 2.2, `standing still ${bestStill.toFixed(2)} s`);
  assert.ok(at && Math.hypot(at.x - r.points[pi].x, at.z - r.points[pi].z) < NPC.arrive + 0.05);
  assert.ok(s.laps >= 1);
});

test("yield: Mikoy 1.1 m ahead stops the villager (decelerating, never through her), it waits, and walks on when she leaves", () => {
  const r = routes.child, s = createPatrol(r);
  run(s, r, 1.2); // up to its walking speed
  assert.ok(s.speed > 1.0);
  const me = { x: s.x + Math.sin(s.yaw) * 1.1, z: s.z + Math.cos(s.yaw) * 1.1 };
  const x0 = s.x, z0 = s.z;
  let stoppedAt = null, prev = s.speed, monotone = true;
  for (let tt = 0; tt < 2; tt += DT) {
    stepPatrol(s, r, DT, { player: me, pr: 0.35 });
    if (s.speed > prev + 1e-9) monotone = false;
    prev = s.speed;
    if (stoppedAt == null && s.speed < 0.01) stoppedAt = tt;
    assert.ok(Math.hypot(me.x - s.x, me.z - s.z) > NPC.radius + 0.35, "never touches her");
  }
  assert.ok(monotone, "smooth deceleration");
  assert.ok(stoppedAt != null && stoppedAt < 0.6, `stopped after ${stoppedAt}`);
  assert.equal(s.state, "idle");
  assert.ok(Math.hypot(s.x - x0, s.z - z0) < 0.45, "stops within about 0.4 m");
  const held = { x: s.x, z: s.z };
  run(s, r, 1, () => ({ player: me, pr: 0.35 }));
  assert.ok(Math.hypot(s.x - held.x, s.z - held.z) < 1e-9, "waits while she stands there");
  run(s, r, 1.5, () => ({ player: { x: 50, z: 50 }, pr: 0.35 }));
  assert.ok(s.speed > 1.0 && Math.hypot(s.x - held.x, s.z - held.z) > 1, "resumes after she is gone");
});

test("yield zone: 1.15 m ahead yes, 1.2 m no, behind no (beyond the touch distance), always when touching from any side", () => {
  const s = { x: 0, z: 0, yaw: 0 }; // looking +z
  assert.equal(mustYield(s, { x: 0, z: 1.1 }, 0.35), true);
  assert.equal(mustYield(s, { x: 0, z: 1.2 }, 0.35), false);
  assert.equal(mustYield(s, { x: 0, z: -1.1 }, 0.35), false);
  assert.equal(mustYield(s, { x: 1.1, z: 0 }, 0.35), false, "beside, out of the cone");
  assert.equal(mustYield(s, { x: 0.8, z: 0 }, 0.35), true, "touching distance from the side");
  assert.equal(mustYield(s, { x: 0, z: -0.8 }, 0.35), true, "touching distance from behind");
  assert.equal(mustYield(s, null), false);
});

test("collision circle: Mikoy (0.35) is pushed out of a 0.32 m villager circle, never into it; outside is untouched; the villager does not move", () => {
  const npc = { x: 2, z: 3 }, pos = { x: 2.3, z: 3 };
  assert.equal(pushOut(pos, 0.35, [npc]), true);
  assert.ok(Math.abs(Math.hypot(pos.x - 2, pos.z - 3) - 0.67) < 1e-9);
  assert.ok(pos.x > 2 && Math.abs(pos.z - 3) < 1e-9);
  const free = { x: 4, z: 3 };
  assert.equal(pushOut(free, 0.35, [npc]), false);
  assert.deepEqual(free, { x: 4, z: 3 });
  const onTop = { x: 2, z: 3 };
  pushOut(onTop, 0.35, [npc]);
  assert.ok(Math.hypot(onTop.x - 2, onTop.z - 3) >= 0.67 - 1e-9);
  assert.deepEqual(npc, { x: 2, z: 3 });
  // walking into a villager that walks toward her: she ends up outside the circle, it stops (yield), so they never overlap
  const r = routes.adult_man, s = createPatrol(r);
  const me = { x: s.x + Math.sin(s.yaw) * 6, z: s.z + Math.cos(s.yaw) * 6 };
  for (let tt = 0; tt < 8; tt += DT) {
    me.x -= Math.sin(s.yaw) * 1.5 * DT; me.z -= Math.cos(s.yaw) * 1.5 * DT; // she walks straight at it
    pushOut(me, 0.35, [s]);
    stepPatrol(s, r, DT, { player: me, pr: 0.35 });
    assert.ok(Math.hypot(me.x - s.x, me.z - s.z) >= NPC.radius + 0.35 - 1e-9, "never overlap");
  }
  assert.equal(s.speed, 0, "the villager is waiting");
});

test("Talk range: nearest villager within 2.2 m, none beyond", () => {
  const list = [{ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 2, z: 1 }];
  assert.ok(Math.abs(nearestWithin({ x: -1.9, z: 0 }, list).dist - 1.9) < 1e-9);
  assert.equal(nearestWithin({ x: -1.9, z: 0 }, list).index, 0);
  assert.equal(nearestWithin({ x: 1.9, z: 0 }, list).index, 2, "the nearer one wins");
  assert.equal(nearestWithin({ x: 3.6, z: 0 }, list.slice(0, 1)), null);
  assert.equal(nearestWithin({ x: 2.3, z: 0 }, [{ x: 0, z: 0 }]), null);
  assert.equal(nearestWithin({ x: 2.1, z: 1.0 }, list).index, 2);
  assert.equal(NPC.talkDist, 2.2);
});

test("blendPose: w 0 = a, w 1 = b, halfway between", () => {
  const a = { rootY: 0, torso: [0, 0, 0], head: [0.2, 0, 0] }, b = { rootY: 1, torso: [1, 1, 1], head: [0, 0, 0] };
  assert.deepEqual(blendPose(a, b, 0), a);
  assert.deepEqual(blendPose(a, b, 1), b);
  assert.deepEqual(blendPose(a, b, 0.5), { rootY: 0.5, torso: [0.5, 0.5, 0.5], head: [0.1, 0, 0] });
});

test("dialog scripts: public/story/village-<type>[-<n>].txt exists for every one of the 12 villagers, parses with the cast, lines fit the box", () => {
  const dir = new URL("../public/story/", import.meta.url);
  const cast = parseCast(readFileSync(new URL("cast.txt", dir), "utf8"));
  assert.deepEqual(cast.errors, []);
  for (const k of KEYS) {
    const t = typeOf(k), n = k === t ? 1 : Number(k.slice(t.length + 1));
    const file = new URL(n === 1 ? `village-${t}.txt` : `village-${t}-${n}.txt`, dir);
    assert.ok(existsSync(file), t);
    const res = parseScript(readFileSync(file, "utf8"), cast.cast);
    assert.deepEqual(res.errors, [], t);
    const says = res.steps.filter((s) => s.type === "say");
    assert.ok(says.length >= 1 && says.length <= 4, t);
    for (const sy of says) { assert.equal(sy.who, t, `${t}: the speaker is the villager`); assert.ok(sy.text.length <= 140); }
    assert.ok(cast.cast[t], `${t} is in cast.txt`);
  }
});

// T116: rolling snowballs on the cliff climb (logic/snowballs.js, setpieces/climb.js ledgeRun `snowball`) and the two wooden sign posts
// (setpieces/wind.js signPost, world/signs.js). Pure + Node only. Run: node --test tests/snowballs.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { closestOnRail } from "../src/logic/rail.js";
import { createHealth, hit as hitHealth, isInvulnerable } from "../src/logic/health.js";
import { SNOW, SNOW_PERIOD, snowballAt, createSnowballRun, stepSnowballs, hitSnowball, snowballTouches, anySnowballTouches } from "../src/logic/snowballs.js";
import { loadStory } from "../src/ui/story.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const DT = 1 / 60, P = { radius: cfg.player.radius, height: cfg.player.height };
const def = { id: "t", x: 0, y: 5, z: 0, yaw: 0, hw: 2.5, wall: 1, phase: 0 };

test("cycle: roll 2 s, then exactly 2 s without a ball on the ledge (T120: a ball rolls every 4 s), the warning wobble is the last second of those 2 s", () => {
  assert.equal(SNOW.safe, 2); assert.equal(SNOW.roll, 2); assert.equal(SNOW.warn, 1);
  assert.equal(SNOW_PERIOD, 4);
  const rolls = []; let prev = "quiet";
  for (let t = 0; t < 40; t += 0.005) {
    const ph = snowballAt(def, t).phase;
    if (ph === "roll" && prev !== "roll") rolls.push({ start: t });
    if (ph !== "roll" && prev === "roll") rolls[rolls.length - 1].end = t;
    prev = ph;
  }
  assert.ok(rolls.length >= 6);
  for (let i = 1; i < rolls.length - 1; i++) assert.ok(Math.abs(rolls[i + 1].start - rolls[i].end - 2) < 0.011, `gap ${rolls[i + 1].start - rolls[i].end}`);
  for (const r of rolls.slice(0, -1)) assert.ok(Math.abs(r.end - r.start - 2) < 0.011);
  // the ball is on the path (touching it) only while it rolls; it wobbles on the wall side during the last second before each roll
  const t0 = Math.round(rolls[2].start / SNOW_PERIOD) * SNOW_PERIOD; // the scan step is 5 ms: use the exact start
  assert.equal(snowballAt(def, t0 - 0.5).phase, "warn");
  assert.equal(snowballAt(def, t0 - 1.01).phase, "quiet");
  assert.equal(snowballAt(def, t0 - 0.5).key, snowballAt(def, t0 + 0.5).key, "the warning belongs to the roll that follows");
  const half = def.hw + SNOW.radius;
  assert.ok(Math.abs(snowballAt(def, t0 - 0.5).lat - def.wall * half) < 1e-9, "it waits on the wall side");
  assert.ok(Math.abs(snowballAt(def, t0 + 0.0001).lat - def.wall * half) < 0.01);
  assert.ok(Math.abs(snowballAt(def, t0 + 1.9999).lat + def.wall * half) < 0.01, "and leaves on the drop side");
  assert.ok(snowballAt(def, t0 + 2.3).lat * def.wall < -half, "then drops off beyond the far edge");
  assert.equal(snowballAt(def, t0 + 2.3).phase, "fall");
  // quiet for the rest of the quiet time (before the wobble): off the ledge entirely
  for (let t = t0 + 2.7; t < t0 + 2.95; t += 0.05) assert.equal(snowballAt(def, t).phase, "quiet");
  // phase shifts the cycle
  assert.equal(snowballAt({ ...def, phase: 3 }, 0).phase, snowballAt(def, 3).phase);
});

test("geometry: it rolls straight across the ledge, at the ledge's heading", () => {
  const d = { ...def, x: 10, z: 4, yaw: Math.PI / 2, wall: -1 }; // heading +x, wall on the left, so it comes from the left (-z) edge... lat < 0 = left = +z side
  const a = snowballAt(d, 0.0001), b = snowballAt(d, 1), c = snowballAt(d, 1.9999);
  assert.ok(Math.abs(b.x - 10) < 0.01 && Math.abs(b.z - 4) < 0.01, "the middle of the roll is on the centre line");
  assert.ok(Math.abs(a.x - 10) < 0.01 && Math.abs(c.x - 10) < 0.01, "across, not along");
  assert.ok(Math.abs(Math.abs(a.z - 4) - (d.hw + SNOW.radius)) < 0.02 && Math.sign(a.z - 4) === -Math.sign(c.z - 4));
  assert.ok(Math.abs(b.y - (d.y + SNOW.radius)) < 1e-9);
});

test("hit: inside the ball = hit, outside = no hit, a jump over it clears it; only while it rolls", () => {
  const run = createSnowballRun([def]), b = run.balls[0];
  stepSnowballs(run, 0.5 + 1); // mid-roll (roll starts at t = 0 for phase 0): centre of the ledge at t = 1
  stepSnowballs(run, 1);
  assert.equal(b.phase, "roll");
  const feet = (dx, dy = 0, dz = 0) => ({ x: b.x + dx, y: def.y + dy, z: b.z + dz });
  assert.ok(snowballTouches(b, feet(0), P), "right in it");
  assert.ok(snowballTouches(b, feet(SNOW.radius + 0.1), P), "just inside the reach");
  assert.ok(!snowballTouches(b, feet(SNOW.radius + P.radius + 0.1), P), "beside it");
  assert.ok(!snowballTouches(b, feet(0, SNOW.radius * SNOW.hitTop + 0.05), P), "feet above the ball clear it"); // owner 2026-12-11: the 6x ball (r 1.27) is too tall to jump over: wait for it to pass
  assert.ok(!snowballTouches(b, feet(0, -4), P), "far below");
  assert.ok(anySnowballTouches(run, feet(0), P));
  // warning / falling / quiet: no touch
  for (const t of [-0.5, 2.3, 2.8]) { stepSnowballs(run, t + 6 * 10); const bb = run.balls[0]; assert.ok(!snowballTouches(bb, { x: bb.x, y: def.y, z: bb.z }, P), `phase ${bb.phase}`); }
  // the standing player on the centre line is hit once while it passes; the heart goes through the normal rule (invulnerable window)
  const health = createHealth(); let hits = 0;
  const spot = { x: def.x, y: def.y, z: def.z };
  for (let t = 0; t < 8; t += DT) {
    stepSnowballs(run, t);
    if (anySnowballTouches(run, spot, P) && hitHealth(health, t) === "hurt") hits++;
  }
  assert.equal(hits, 2, "one hit per roll (1.5 s of invulnerable time covers the rest of that roll)");
  assert.equal(health.hearts, 1);
});

test("shot: a magic shot bursts the ball, the next one comes on the normal cycle", () => {
  const run = createSnowballRun([def]), b = run.balls[0];
  stepSnowballs(run, 0.9);
  assert.ok(b.alive && b.shown);
  assert.equal(hitSnowball(b), "defeated");
  assert.ok(!b.alive && !b.shown);
  for (let t = 0.9; t < 2.99; t += DT) { stepSnowballs(run, t); assert.ok(!b.alive && !snowballTouches(b, { x: b.x, y: def.y, z: b.z }, P), `still burst at ${t.toFixed(2)}`); }
  assert.equal(hitSnowball(b), "ignored");
  stepSnowballs(run, 3.5); // the warning of the next roll (starts at 4)
  assert.ok(b.alive && b.phase === "warn");
  stepSnowballs(run, 5);
  assert.ok(snowballTouches(b, { x: b.x, y: def.y, z: b.z }, P), "the next one rolls normally");
  // a ball shot in its warning does not roll at all, the following one does
  const run2 = createSnowballRun([def]), c = run2.balls[0];
  stepSnowballs(run2, 3.5); assert.equal(c.phase, "warn"); assert.equal(hitSnowball(c), "defeated");
  for (let t = 3.5; t < 6; t += DT) { stepSnowballs(run2, t); assert.ok(!snowballTouches(c, { x: c.x, y: def.y, z: c.z }, P)); }
  stepSnowballs(run2, 7.5); assert.ok(c.alive && c.phase === "warn");
  // events: warn then roll, once each per cycle
  const run3 = createSnowballRun([def]), ev = [];
  for (let t = 0; t < 9; t += DT) ev.push(...stepSnowballs(run3, t).map((e) => e.type));
  assert.deepEqual(ev, ["roll", "warn", "roll", "warn", "roll"].slice(0, ev.length));
  assert.ok(ev.length >= 4);
});

test("stage: 4 crossings on the climb ledges, none on switchbacks or checkpoint pads, >= 8 m from every gem, cycles out of step", () => {
  const balls = stage.snowballs;
  assert.equal(balls.length, 4);
  assert.equal(new Set(balls.map((b) => b.id)).size, 4);
  assert.equal(new Set(balls.map((b) => b.phase)).size, 4, "not in step");
  const cp = stage.checkpoints.map((c) => closestOnRail(RAIL, c).t);
  for (const b of balls) {
    assert.ok(b.hw >= 1.75 && b.hw <= 3, "on a 5 m ledge");
    assert.ok(b.wall === 1 || b.wall === -1);
    for (const g of stage.gems) assert.ok(Math.hypot(g.x - b.x, g.z - b.z) >= 8 || Math.abs(g.y - b.y) > 3, `gem ${g.x},${g.z} is ${Math.hypot(g.x - b.x, g.z - b.z).toFixed(1)} m from ${b.id}`);
    for (const c of stage.checkpoints) assert.ok(Math.hypot(c.x - b.x, c.z - b.z) > 15, "far from a checkpoint pad");
    // the crossing's centre is on the walkable ledge
    const w = createWorld({ player: cfg.player, pieces: stage.pieces });
    assert.ok(Math.abs(w.groundHeight(b.x, b.z, b.y + 1) - b.y) < 0.2, "the crossing is on the ledge floor");
    // the ledge floor is walkable up to both edges of the crossing (a ball start / end spot lies outside it by the radius)
    const sw = (l) => ({ x: b.x + Math.cos(b.yaw) * l, z: b.z - Math.sin(b.yaw) * l });
    for (const l of [-b.hw + 0.3, 0, b.hw - 0.3]) assert.ok(isFinite(w.groundHeight(sw(l).x, sw(l).z, b.y + 1)) && w.groundHeight(sw(l).x, sw(l).z, b.y + 1) > b.y - 0.3, `ledge lat ${l}`);
  }
  assert.ok(cp.length >= 4);
});

test("stage: two sign posts (wind, crystal) assembled with solid, invisible colliders off the path centre and away from gems", () => {
  assert.deepEqual(stage.signs.map((s) => s.script).sort(), ["snow-sign-crystal", "snow-sign-sled", "snow-sign-wind"]); // T120: the third post is beside the sled (checked in its own test)
  const signs = ["snow-sign-wind", "snow-sign-crystal"].map((n) => stage.signs.find((s) => s.script === n));
  for (const s of signs) {
    const at = closestOnRail(RAIL, s).point;
    assert.ok(Math.hypot(at.x - s.x, at.z - s.z) >= 1.8 && Math.hypot(at.x - s.x, at.z - s.z) <= 3.2, `the post is beside the path (${Math.hypot(at.x - s.x, at.z - s.z).toFixed(2)} m from the centre line)`);
    for (const g of stage.gems) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) >= 1.5, "not on a gem");
    const d = stage.pieces.find((p) => p.type === "disc" && p.sign && Math.hypot(p.x - s.x, p.z - s.z) < 1e-3);
    assert.ok(d && d.barrier && d.r >= 0.3, "an invisible solid disc collider (barrier: not drawn by the stage chunks)");
    // solid: walking into it pushes her out
    const w = createWorld({ player: cfg.player, pieces: stage.pieces });
    const pos = { x: s.x - 1.5 * Math.sin(s.yaw), y: s.y, z: s.z - 1.5 * Math.cos(s.yaw) };
    for (let i = 0; i < 90; i++) w.move(pos, 3 * Math.sin(s.yaw), 0, 3 * Math.cos(s.yaw), DT);
    assert.ok(Math.hypot(pos.x - s.x, pos.z - s.z) >= d.r + cfg.player.radius - 0.02, "solid");
    assert.ok(w.groundHeight(s.x, s.z, s.y + 1) < s.y + 2, "nothing to climb on");
  }
  // the wind post is on the landing just before the first wind bridge, the crystal post before the first crystal bridge
  const z0 = stage.wind[0], f = [Math.sin(z0.yaw), Math.cos(z0.yaw)];
  const along = (signs[0].x - z0.x) * f[0] + (signs[0].z - z0.z) * f[1];
  assert.ok(along < -z0.hl && along > -z0.hl - 9, `wind post ${along.toFixed(1)} m from the deck centre`);
  const c0 = stage.crystals[0], cf = [Math.sin(c0.yaw), Math.cos(c0.yaw)];
  const ca = (signs[1].x - c0.x) * cf[0] + (signs[1].z - c0.z) * cf[1];
  assert.ok(ca < 0 && ca > -9, `crystal post ${ca.toFixed(1)} m before the crystal row`);
  assert.ok(Math.abs(signs[1].y - c0.y) < 0.01, "same floor as the crystal row");
});

test("sign scripts: the exact owner lines, narrator, a dummy scene line, the checker is happy", async () => {
  const want = {
    "snow-sign-wind": "Awas jatuh! Hati hati angin kencang bisa membuat kamu jatuh dari tebing & jembatan.",
    "snow-sign-crystal": "Aktifkan batu kristal sesuai urutan menyala",
    "snow-sign-sled": "Naik kereta salju untuk turun gunung!",
  };
  for (const [name, line] of Object.entries(want)) {
    const text = readFileSync(new URL(`../public/story/${name}.txt`, import.meta.url), "utf8");
    assert.ok(text.includes(`narrator: ${line}`), name);
    assert.ok(/^\[scene forest_scene01\]/m.test(text), "dummy scene line");
    assert.equal(text.split("\n").filter((l) => /^narrator:/.test(l)).length, name === "snow-sign-sled" ? 2 : 1);
  }
  assert.equal(typeof loadStory, "function");
});

test("signs: nearest post within reach, the merged mesh geometry is small and valid", async () => {
  const nodeModule = await import("node:module");
  const { resolve } = await import("./babylon-resolve-hook.mjs");
  if (typeof nodeModule.registerHooks === "function") nodeModule.registerHooks({ resolve }); else nodeModule.register("./babylon-resolve-hook.mjs", import.meta.url);
  const { signsGeometry, nearestSign } = await import("../src/world/signs.js");
  const signs = ["snow-sign-wind", "snow-sign-crystal"].map((n) => stage.signs.find((s) => s.script === n));
  assert.equal(nearestSign(signs, { x: signs[0].x + 1.2, y: signs[0].y, z: signs[0].z }).index, 0);
  assert.equal(nearestSign(signs, { x: signs[1].x, y: signs[1].y, z: signs[1].z + 1.5 }).index, 1);
  assert.equal(nearestSign(signs, { x: signs[0].x + 30, y: signs[0].y, z: signs[0].z }), null);
  assert.equal(nearestSign(signs, { x: signs[0].x, y: signs[0].y + 30, z: signs[0].z }), null, "not from far above");
  const g = signsGeometry(signs);
  assert.ok(g.tris > 100 && g.tris < 600, `${g.tris} tris for two posts`);
  assert.equal(g.positions.length / 3 * 2, g.uvs.length);
  assert.ok(g.positions.every(Number.isFinite) && g.uvs.every(Number.isFinite) && g.normals.every(Number.isFinite));
  assert.equal(g.colors.length / 4, g.positions.length / 3);
});

test("T120 sled post: beside the waiting sled before the barrier, solid, clear of the sled button; script has the second line", () => {
  const sg = stage.signs.find((x) => x.script === "snow-sign-sled"), pad = stage.sled.pad, bar = stage.sled.barrier;
  assert.ok(sg, "the sled post exists");
  const dPad = Math.hypot(sg.x - pad.x, sg.z - pad.z), dBar = Math.hypot(sg.x - bar.x, sg.z - bar.z);
  assert.ok(dPad > 3.8 && dPad < 6, `${dPad.toFixed(2)} m from the sled`);
  assert.ok(dBar < 4.5, `${dBar.toFixed(2)} m from the barrier`);
  assert.ok(dPad - 2.4 > 1.5, "the post's talk reach (2.4 m) leaves most of the sled's button reach (2.8 m) alone");
  const d = stage.pieces.find((p) => p.type === "disc" && p.sign && Math.hypot(p.x - sg.x, p.z - sg.z) < 1e-3);
  assert.ok(d && d.barrier, "invisible solid disc");
  const text = readFileSync(new URL("../public/story/snow-sign-sled.txt", import.meta.url), "utf8");
  assert.ok(text.includes("narrator: Arahkan keretamu ke papan lompat supaya bisa terbang melewati jurang."));
});

test("T120 lane level: faint in the quiet time, strong in the wobble and the roll, back to faint after, faint when burst; lane geometry is flat and valid", async () => {
  const { snowballWarnLevel, LANE } = await import("../src/logic/snowballs.js");
  const lv = (t, popped) => snowballWarnLevel(def, t, popped);
  assert.ok(Math.abs(lv(2.9) - LANE.base) < 1e-9, "quiet = faint");
  assert.ok(Math.abs(lv(2.85) - LANE.base) < 1e-9);
  assert.ok(lv(3.0) < lv(3.5) && lv(3.5) >= LANE.lo - 1e-9, "rising in the wobble");
  for (let t = 3.4; t < 6; t += 0.01) assert.ok(lv(t) >= LANE.lo - 1e-9 && lv(t) <= 1 + 1e-9, `strong at ${t.toFixed(2)}`);
  for (let t = -1; t < 40; t += 0.013) { const v = lv(t); assert.ok(v >= LANE.base - 1e-9 && v <= 1 + 1e-9); }
  assert.ok(Math.abs(lv(3.7, true) - LANE.base) < 1e-9, "a burst ball: the lane stays faint");
  assert.ok(lv(6.3) < lv(6.0) && Math.abs(lv(6.95) - LANE.base) < 1e-9, "fades after the roll");
  const nodeModule = await import("node:module");
  const { resolve } = await import("./babylon-resolve-hook.mjs");
  if (typeof nodeModule.registerHooks === "function") nodeModule.registerHooks({ resolve }); else nodeModule.register("./babylon-resolve-hook.mjs", import.meta.url);
  const { laneGeometry } = await import("../src/actors/snowballs.js");
  for (const b of stage.snowballs) {
    const g = laneGeometry(b);
    assert.ok(g.tris > 10 && g.tris < 60);
    assert.ok(g.positions.every(Number.isFinite) && g.indices.every((i) => i >= 0 && i < g.positions.length / 3));
    for (let i = 0; i < g.positions.length; i += 3) assert.ok(Math.abs(g.positions[i]) <= b.hw && Math.abs(g.positions[i + 2]) <= SNOW.radius + 1e-6 && g.positions[i + 1] - g.positions[i + 2] * b.slope > 0.02 && g.positions[i + 1] - g.positions[i + 2] * b.slope < 0.1, "a few cm above the sloping floor");
    for (let i = 0; i < g.indices.length; i += 3) { // every triangle faces up under the game's winding (emitted p0, p2, p1 for a +y cross product)
      const P = (k) => [g.positions[g.indices[i + k] * 3], g.positions[g.indices[i + k] * 3 + 2]];
      const [a, bb, c] = [P(0), P(1), P(2)], cross = (bb[1] - a[1]) * (c[0] - a[0]) - (bb[0] - a[0]) * (c[1] - a[1]);
      assert.ok(cross <= 0, "winding");
    }
  }
});
